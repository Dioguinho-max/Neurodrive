const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { CloudStore, createPool } = require('./cloud-store.cjs');
const { attachOnline } = require('./online.cjs');
const catalog = require('./catalog.cjs');
const pilot = require('./pilot.cjs');
const { startupConfig, startupMessage } = require('./startup-config.cjs');
const scrypt = promisify(crypto.scrypt);
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const derive = (password, salt) => scrypt(password, salt, 64, { N: 32768, maxmem: 67108864 });
const validPassword = (s) => typeof s === 'string' && s.length >= 10 && s.length <= 128;

function createCloudServer({ store, frontendOrigin, backendOrigin, avatarStorage = pilot.storage() }) {
  const front = new URL(frontendOrigin).origin;
  const backend = new URL(backendOrigin).origin;
  const secure = front.startsWith('https:');
  const cookie = (value, age) => `nd_session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure ? '; Secure' : ''}`;
  const root = fs.realpathSync(path.join(__dirname, '../output'));
  let authBusy = 0;
  const drift = require('./drift.cjs').createDriftService(store);
  const solo=require('./solo.cjs')(store);
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
    const token = /(?:^|;\s*)nd_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || '';
    async function session(id, verifiedSalt) {
      const value = crypto.randomBytes(32).toString('hex');
      await store.newSession(hash(value), id, hash(token), verifiedSalt);
      res.setHeader('Set-Cookie', cookie(value, 604800));
    }
    try {
      const url = new URL(req.url, backend);
      if (url.pathname === '/health') return json(200, { ok: true });
      if (url.pathname === '/api/records' && req.method === 'GET') {
        const filters = require('./records.cjs').filters(url.searchParams);
        return json(200, await store.records(await store.session(hash(token)), filters));
      }
      if (url.pathname === '/api/config' && req.method === 'GET') return json(200, { online: true, localRewards: false, websocketUrl: backend.replace(/^http/, 'ws') + '/online' });
      if (url.pathname === '/api/catalog' && req.method === 'GET') return json(200, { skins: catalog });
      if (!url.pathname.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(req.method)) throw fail(405, 'Método inválido.');
        const name = decodeURIComponent(url.pathname === '/' ? '/corrida.html' : url.pathname);
        const target = path.resolve(root, '.' + name);
        let real;
        try { real = fs.realpathSync(target); } catch { throw fail(404, 'Arquivo não encontrado.'); }
        const types = { '.wav': 'audio/wav', '.svg': 'image/svg+xml', '.png': 'image/png', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };
        if (!real.startsWith(root + path.sep) || name.includes('/tests/') || !types[path.extname(real)] || !fs.statSync(real).isFile()) throw fail(404, 'Arquivo não encontrado.');
        const type = types[path.extname(real)];
        res.writeHead(200, { 'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache' });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(real).on('error', () => res.destroy()).pipe(res); return;
      }
      const avatarRequest = url.pathname === '/api/avatar';
      if (avatarRequest && !await store.session(hash(token))) throw fail(401, 'Entre na sua conta.');
      let data = {};
      if (req.method === 'POST') {
        if (req.headers.origin !== front) throw fail(403, 'Origem não permitida.');
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415, 'Envie JSON.');
        const chunks = []; let bytes = 0;
        const limit = url.pathname === '/api/solo/finish' ? 1600000 : url.pathname === '/api/drift/finish' ? 1000000 : avatarRequest ? 280000 : 4096;
        for await (const chunk of req) { bytes += chunk.length; if (bytes > limit) throw fail(413, 'Pedido muito grande.'); chunks.push(chunk); }
        try { data = JSON.parse(Buffer.concat(chunks)); } catch { throw fail(400, 'JSON inválido.'); }
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw fail(400, 'Dados inválidos.');
      } else if (req.method !== 'GET') throw fail(405, 'Método inválido.');
      if (req.method === 'POST' && ['/api/login', '/api/register'].includes(url.pathname)) {
        if (authBusy >= 8) throw fail(503, 'Servidor ocupado. Tente novamente.');
        const username = typeof data.username === 'string' ? data.username.trim() : '';
        if (!/^[a-zA-Z0-9_]{3,20}$/.test(username) || !validPassword(data.password)) throw fail(400, 'Nome de 3–20 letras, números ou _; senha de 10–128 caracteres.');
        authBusy++;
        let player, verifiedSalt;
        try {
          await store.limit(hash(username.toLowerCase()));
          if (url.pathname === '/api/register') {
            const salt = crypto.randomBytes(16).toString('hex');
            verifiedSalt = salt;
            player = await store.create(username, (await derive(data.password, salt)).toString('hex'), salt, data.driverDesign === undefined ? null : pilot.design(data.driverDesign));
          } else {
            player = await store.loginCredentials(username);
            verifiedSalt = player?.salt;
            const candidate = await derive(data.password, player?.salt || 'unknown-user-padding');
            if (!crypto.timingSafeEqual(candidate, Buffer.from(player?.password_hash || '00'.repeat(64), 'hex')) || !player) throw fail(401, 'Nome ou senha incorretos.');
          }
        } finally { authBusy--; }
        await session(player.id, verifiedSalt);
        return json(200, { player: await store.profile(player.id) });
      }
      const id = await store.session(hash(token));
      if (!id) throw fail(401, 'Entre na sua conta para continuar.');
      if (req.method === 'GET' && url.pathname === '/api/drift/board') {
        const track = url.searchParams.get('track');
        if (!require('./drift.cjs').tracks.includes(track)) throw fail(400, 'Circuito inválido.');
        return json(200, await store.driftBoard(id, track));
      }
      if(req.method==='POST'&&url.pathname==='/api/solo/start')return json(200,solo.start(id,data,await store.profile(id)));
      if(req.method==='POST'&&url.pathname==='/api/solo/finish')return json(200,solo.submit(id,data));
      if(req.method==='POST'&&url.pathname==='/api/solo/result')return json(200,solo.result(id,data));
      if (req.method === 'POST' && url.pathname === '/api/drift/start') {
        await store.limit(hash('drift:' + id));
        return json(200, drift.start(id, data,await store.profile(id)));
      }
      if (req.method === 'POST' && url.pathname === '/api/drift/finish') return json(200, await drift.finish(id, data));
      if (req.method === 'GET' && url.pathname === '/api/me') return json(200, { player: await store.profile(id) });
      if (req.method === 'GET' && url.pathname === '/api/pilot') {
        const target = await store.find((url.searchParams.get('name') || '').slice(0, 20));
        if (!target) throw fail(404, 'Piloto nao encontrado.');
        return json(200, { pilot: pilot.publicPilot(await store.profile(target.id)) });
      }
      if (req.method !== 'POST') throw fail(404, 'Rota não encontrada.');
      if (url.pathname === '/api/online-ticket') return json(200, { ticket: online.issue(id, hash(token)) });
      if (url.pathname === '/api/logout') {
        await store.logout(hash(token)); online.disconnect(id); res.setHeader('Set-Cookie', cookie('', 0)); return json(200, { ok: true });
      }
      if (url.pathname === '/api/tutorial/complete') {
        await store.completeTutorial(id);
      } else if (url.pathname === '/api/workshop') {
        await store.workshop(id,data);
      } else if (url.pathname === '/api/driver-design') {
        await store.limit(hash('profile:' + id));
        await store.updateDesign(id, pilot.design(data));
      } else if (url.pathname === '/api/customization') {
        await store.limit(hash('customization:' + id));
        await store.updateCustomization(id, require('./customization.cjs')(data));
      } else if (url.pathname === '/api/profile') {
        await store.limit(hash('profile:' + id));
        await store.updatePilot(id, pilot.details(data));
      } else if (url.pathname === '/api/avatar') {
        await store.limit(hash('avatar:' + id));
        const bytes = pilot.avatar(data.avatar);
        if (bytes) await store.updateAvatar(id, await avatarStorage.upload(id, bytes));
        else { await avatarStorage.remove(id); await store.updateAvatar(id, null); }
      } else if (url.pathname === '/api/password') {
        if (!validPassword(data.password) || !validPassword(data.currentPassword)) throw fail(400, 'Senhas devem ter de 10 a 128 caracteres.');
        if (authBusy >= 8) throw fail(503, 'Servidor ocupado. Tente novamente.');
        authBusy++;
        try {
          await store.limit(hash('password:' + id));
          const user = await store.passwordCredentials(id);
          if (!user || !crypto.timingSafeEqual(await derive(data.currentPassword, user.salt), Buffer.from(user.password_hash, 'hex'))) throw fail(401, 'Senha atual incorreta.');
          const salt = crypto.randomBytes(16).toString('hex');
          const value = crypto.randomBytes(32).toString('hex');
          await store.changePassword(id, (await derive(data.password, salt)).toString('hex'), salt, user.salt, hash(token), hash(value));
          online.disconnect(id);
          res.setHeader('Set-Cookie', cookie(value, 604800));
        } finally { authBusy--; }
      } else if (url.pathname === '/api/bonus') await store.bonus(id);
      else if (['/api/buy', '/api/equip'].includes(url.pathname)) await store.buy(id, data.skin, url.pathname === '/api/buy');
      else if (url.pathname.startsWith('/api/races/')) throw fail(409, 'Na versão online, somente corridas calculadas pelo servidor concedem moedas.');
      else throw fail(404, 'Rota não encontrada.');
      return json(200, { player: await store.profile(id) });
    } catch (error) {
      if (!res.headersSent) json(error.status || 500, { error: error.status ? error.message : 'Servidor indisponível. Tente novamente.' });
      else res.destroy();
      if (!error.status) console.error('Backend:', error.code || error.name);
    }
  });
  const online = attachOnline(server, { origin: front, store });
  server.requestTimeout = 10000; server.headersTimeout = 10000;
  server.on('close', () => online.close());
  server.shutdownOnline = () => online.close();
  return server;
}
module.exports = { createCloudServer };
if (require.main === module) {
  let pool;
  let stage = 'configuração';
  (async () => {
    const config = startupConfig(process.env);
    stage = 'conexão PostgreSQL e criação do esquema';
    console.log('Configuração validada. Conectando ao PostgreSQL…');
    pool = createPool();
    const store = new CloudStore(pool); await store.init();
    stage = 'inicialização HTTP';
    const server = createCloudServer({ store, ...config });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(config.port, '0.0.0.0', resolve); });
    console.log('NeuroDrive cloud pronto.');
    const stop = () => { server.shutdownOnline(); server.close(() => pool.end().then(() => process.exit(0))); };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  })().catch(async (error) => {
    console.error(`Falha ao iniciar cloud [${stage}]: ${startupMessage(error)}`);
    if (pool) await pool.end().catch(() => {});
    process.exitCode = 1;
  });
}
