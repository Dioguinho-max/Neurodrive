const assert = require('node:assert/strict');
const { once } = require('node:events');
const { PGlite } = require('@electric-sql/pglite');
const { WebSocket } = require('ws');
const { CloudStore } = require('../../server/cloud-store.cjs');
const { createCloudServer } = require('../../server/cloud.cjs');

// PostgreSQL real via WASM; conexão única enfileirada como um pool de tamanho 1.
class TestPool {
  constructor() { this.db = new PGlite(); this.tail = Promise.resolve(); }
  async lock() { let release; const previous = this.tail; this.tail = new Promise((resolve) => { release = resolve; }); await previous; return release; }
  async execute(sql, params) {
    const result = params ? await this.db.query(sql, params) : (await this.db.exec(sql)).at(-1);
    return { ...result, rowCount: result.rowCount ?? (result.rows?.length || result.affectedRows || 0) };
  }
  async query(sql, params) { const release = await this.lock(); try { return await this.execute(sql, params); } finally { release(); } }
  async connect() { const release = await this.lock(); return { query: this.execute.bind(this), release }; }
}
function messages(ws) {
  const pending = [], queued = [];
  ws.on('message', (raw) => {
    const value = JSON.parse(raw);
    const index = pending.findIndex((entry) => entry.test(value));
    if (index < 0) queued.push(value);
    else { const item = pending.splice(index, 1)[0]; clearTimeout(item.timer); item.resolve(value); }
  });
  return (test) => {
    const index = queued.findIndex(test);
    if (index >= 0) return Promise.resolve(queued.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const item = { test, resolve, timer: setTimeout(() => reject(new Error('Mensagem online não recebida')), 10000) };
      pending.push(item);
    });
  };
}
(async () => {
  const pool = new TestPool(); const store = new CloudStore(pool);
  let server, a, b, inputs;
  try {
    await store.init();
    await pool.query(`CREATE ROLE anon; CREATE ROLE authenticated;
      GRANT USAGE ON SCHEMA neurodrive TO anon, authenticated;
      GRANT SELECT ON ALL TABLES IN SCHEMA neurodrive TO anon, authenticated;
      GRANT USAGE ON ALL SEQUENCES IN SCHEMA neurodrive TO anon, authenticated`);
    await store.init();
    assert.deepEqual((await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='neurodrive' AND NOT rowsecurity")).rows, []);
    for (const role of ['anon','authenticated']) {
      const check = await pool.query(`SELECT has_schema_privilege($1::name,'neurodrive','USAGE') AS access,
        has_table_privilege($1::name,'neurodrive.players','SELECT') AS readable,
        has_sequence_privilege($1::name,'neurodrive.players_id_seq','USAGE') AS sequence_access`, [role]);
      assert.deepEqual(check.rows[0], {access:false, readable:false, sequence_access:false});
    }
    const legacy = await store.create('legacy_pilot', 'hash', 'salt');
    assert.deepEqual(Object.keys(await store.find('legacy_pilot')), ['id']);
    await pool.query('INSERT INTO neurodrive.sessions VALUES($1,$2,0)', ['expired',legacy.id]);
    await assert.rejects(store.changePassword(legacy.id,'new','new-salt','salt','expired','next'), {status:401});
    assert.equal((await store.passwordCredentials(legacy.id)).salt, 'salt');
    await store.saveDrift(legacy.id, {track:'arena',score:800,combo:400,setup:'stable'});
    await store.saveDrift(legacy.id, {track:'arena',score:600,combo:400,setup:'loose'});
    assert.equal((await store.driftBoard(legacy.id,'arena')).me.score,800);
    await store.saveDrift(legacy.id, {track:'arena',score:1000,combo:600,setup:'loose'});
    const driftBoard = await store.driftBoard(legacy.id,'arena');
    assert.equal(driftBoard.rows.length,1);
    assert.equal(driftBoard.rows[0].setup,'loose');
    assert.equal(driftBoard.me.position,1);
    assert.equal((await store.driftBoard(legacy.id,'serra')).rows.length,0);
    await pool.query('INSERT INTO neurodrive.results(id,player_id,reward,place,finished) VALUES($1,$2,0,1,123456)', ['legacy',legacy.id]);
    await store.init(); await store.init();
    const history=(await store.profile(legacy.id)).achievements;
    assert.equal(history.length,2);assert(history.every(item=>item.achieved===123456));
    assert(!history.some(item=>item.code==='record_holder'),'Do not infer old circuit records');
    server = createCloudServer({ store, frontendOrigin: 'https://game.example', backendOrigin: 'https://api.example' });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    async function api(route, data, cookie = '', origin = 'https://game.example') {
      const response = await fetch(base + '/api/' + route, { method: data ? 'POST' : 'GET', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' }, ...(data ? { body: JSON.stringify(data) } : {}) });
      return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }
    const mechanic=await store.create('mechanic','hash','salt');
    assert((await store.profile(mechanic.id)).createdAt>0);
    const summary={key:'serra-easy',updates:8,values:'n'.repeat(64)};
    await store.saveBotTraining(mechanic.id,summary);
    assert.equal((await store.profile(mechanic.id)).workshop.botPaceV1[summary.key],summary.values);
    await Promise.all([store.workshop(mechanic.id,{part:'ecu-sport'}),store.workshop(mechanic.id,{part:'ecu-sport'})]);
    assert.equal((await store.profile(mechanic.id)).coins,50);
    await store.workshop(mechanic.id,{part:'ecu-stock'});
    await store.workshop(mechanic.id,{part:'ecu-sport'});
    assert.equal((await store.profile(mechanic.id)).coins,50);
    await assert.rejects(store.workshop(mechanic.id,{part:'turbo',price:0}),e=>e.status===409);
    const changes=await Promise.allSettled([0,1].map(()=>store.workshop(mechanic.id,{service:'water',revision:0})));
    assert.equal(changes.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(changes.find(x=>x.status==='rejected').reason.status,409);
    await assert.rejects(store.workshop(mechanic.id,{service:'mix',revision:0}),{status:409});
    assert.equal((await store.profile(mechanic.id)).coins,45);
    assert.equal((await store.profile(mechanic.id)).workshop.botPaceV1[summary.key],summary.values);
    const shopper=await store.create('paint_test','hash','salt');
    await Promise.all([store.buy(shopper.id,'rubi',true),store.buy(shopper.id,'rubi',true)]);
    await assert.rejects(store.buy(shopper.id,'drift-gold-exclusive',true),{status:403});
    await assert.rejects(store.buy(shopper.id,'champion-exclusive',false),{status:403});
    const paint=await store.profile(shopper.id);
    assert.equal(paint.coins,300);
    assert.equal(paint.equipped,'rubi');
    assert.equal(paint.owned.filter(item=>item==='rubi').length,1);
    const driverDesign={"name":"Piloto","number":18,"skinTone":"#bd805e","eyes":"#61371d","hairColor":"#311d1b","haircut":"sweep","wear":"helmet","graphic":"bolt","helmet":"#ffc452","suit":"#17b88c","visor":"#142b46","style":"spin"};
    const registration = await api('register', { ...{ username: 'player_one', password: 'SenhaSegura_123' },driverDesign });
    assert.equal(registration.status, 200);
    const ca = registration.cookie;
    assert.deepEqual(registration.data.player.driverDesign,driverDesign);
    assert.equal((await api('driver-design',driverDesign)).status,401);
    assert.equal((await api('driver-design',{...driverDesign,graphic:'invalid'},ca)).status,400);
    const updatedLook={...driverDesign,number:44,style:'jump'};
    assert.deepEqual((await api('driver-design',{...updatedLook,rep:999},ca)).data.player.driverDesign,updatedLook);
    const cosmetic={number:27,rim:'#BBAAFF',decal:'apex'};
    assert.equal((await api('customization',cosmetic)).status,401);
    const painted=await api('customization',cosmetic,ca);
    assert.equal(painted.status,200);
    assert.deepEqual(painted.data.player.customization,{...cosmetic,rim:'#bbaaff'});
    assert.equal((await api('customization',{...cosmetic,number:100},ca)).status,400);
    assert.equal((await api('customization',{...cosmetic,rim:'url(bad)'},ca)).status,400);
    assert.equal((await api('customization',{...cosmetic,decal:'unknown'},ca)).status,400);
    assert.deepEqual((await api('me',null,ca)).data.player.customization,{...cosmetic,rim:'#bbaaff'});

    const emptyBoard = await api('records?track=veloz');
    assert.equal(emptyBoard.status, 200);
    assert.equal(emptyBoard.data.total, 0);
    assert.equal((await api('records?track=unknown')).status, 400);
    assert.equal((await api('records', {milliseconds:1}, ca)).status, 404, 'Client cannot submit leaderboard times');
    assert.equal((await api('profile', { nickname: 'Novo Piloto', number: 44 }, ca)).status, 200);
    assert.equal((await api('me', undefined, ca)).data.player.nickname, 'Novo Piloto');
    assert.equal((await api('profile', { nickname: 'Novo Piloto', number: -1 }, ca)).status, 400);
    assert.equal((await api('profile', { nickname: 'Novo Piloto', number: 1 })).status, 401);
    assert.equal((await api('avatar', { avatar: 'https://external.example/photo.jpg' }, ca)).status, 400);
    assert.equal((await api('pilot?name=%40PLAYER_ONE', undefined, ca)).data.pilot.username.toLowerCase(),'player_one');
    assert.equal((await api('pilot?name=123456789012345678901', undefined, ca)).status,400);
    assert.equal((await api('pilot?name=absent_name', undefined, ca)).status,404);
    const publicProfile = (await api('pilot?name=player_one', undefined, ca)).data.pilot;
    assert.equal(publicProfile.nickname, 'Novo Piloto');
    assert.equal(publicProfile.owned, undefined);
    assert.equal(publicProfile.coins, undefined);
    const cb = (await api('register', { username: 'player_two', password: 'SenhaSegura_456' })).cookie;
    const recordOne=(await store.find('player_one')).id,recordTwo=(await store.find('player_two')).id;
    const contenders=await Promise.all([recordOne,recordTwo].map(playerId=>store.saveRecord(playerId,{track:'veloz',milliseconds:40000,achieved:Date.now(),skin:'original'})));
    assert.equal(contenders.filter(item=>item.circuit).length,1,'Equal concurrent times produce one circuit celebration');
    assert.equal(await store.saveRecord(recordOne,{track:'veloz',milliseconds:40000,achieved:Date.now(),skin:'original'}),null,'Retry cannot duplicate celebration');
    assert.equal((await api('register', { username: 'PLAYER_ONE', password: 'SenhaSegura_123' })).status, 409);
    assert.equal((await api('buy', { skin: 'rubi' }, ca, 'https://bad.example')).status, 403);
    assert.equal((await api('equip', { skin: 'ouro' }, ca)).status, 403);
    const buy = await Promise.all([api('buy', { skin: 'rubi' }, ca), api('buy', { skin: 'rubi' }, ca)]);
    assert(buy.every((value) => value.status === 200));
    assert.equal((await api('me', null, ca)).data.player.coins, 300);
    assert.equal((await api('races/finish', { reward: 90000 }, ca)).status, 409, 'Cliente não pode enviar uma chegada para ganhar moedas');
    const id = (await store.find('player_one')).id;
    const awards = await Promise.all([store.award(id, 'server-race', 3, 1), store.award(id, 'server-race', 3, 1)]);
    assert.deepEqual(awards, [238, 238]);
    assert.equal((await store.profile(id)).coins, 538);
    assert.equal((await store.profile(id)).stats.races, 1);
    const medalsBefore=(await store.profile(id)).achievements;
    assert.equal(medalsBefore.filter(item=>item.code==='first_win').length,1);
    assert.equal(medalsBefore.filter(item=>item.code==='first_podium').length,1);
    const cup = await Promise.all([store.award(id, 'cup-one', 3, 1, 'tournament'), store.award(id, 'cup-one', 3, 1, 'tournament')]);
    assert.deepEqual(cup, [238, 238], 'Premiação do torneio deve ser idempotente');
    assert.equal((await store.profile(id)).coins, 776);
    assert.equal(await store.award(id, 'cup-two', 3, 2, 'tournament'), 203);
    assert.equal(await store.award(id, 'cup-three', 3, 3, 'tournament'), 182, 'Mesma tabela para os torneios');
    for(let i=0;i<4;i++)await store.award(id,'cap-'+i,20,1,'race',{difficulty:'hard'});
    assert.equal(await store.award(id, 'cup-four', 3, 1, 'tournament', { track: 'veloz', bestLap: 45.125, pole: true }), 0);
    await store.award(id, 'cup-four', 3, 1, 'tournament', { track: 'veloz', bestLap: 1, pole: true });
    const savedPilot = await store.profile(id);
    assert.equal(savedPilot.stats.poles, 1, 'Retry does not duplicate pole');
    assert.equal(savedPilot.bestLaps.find(lap => lap.track === 'veloz').time, 45.125);
    assert.equal(savedPilot.stats.podiums, savedPilot.stats.races);
    a = new WebSocket(base.replace('http', 'ws') + '/online', { origin: 'https://game.example' });
    const ma = messages(a); await once(a, 'open');
    a.send(JSON.stringify({ type: 'auth', ticket: (await api('online-ticket', {}, ca)).data.ticket }));
    await ma((m) => m.type === 'auth');
    a.send(JSON.stringify({ type: 'ping', time: 123 }));
    assert.equal((await ma((m) => m.type === 'pong')).time, 123);
    a.send(JSON.stringify({ type: 'create', track: 'serra', laps: 1, mode: 'tournament', reward: 99999 }));
    const room = await ma((m) => m.type === 'lobby');
    assert.equal(room.mode, 'tournament');
    assert.equal(room.laps, 3, 'Servidor determina a distância do torneio');
    a.send(JSON.stringify({ type: 'start' }));
    assert((await ma((m) => m.type === 'error')).message.includes('dois'));
    b = new WebSocket(base.replace('http', 'ws') + '/online', { origin: 'https://game.example' });
    const mb = messages(b); await once(b, 'open');
    b.send(JSON.stringify({ type: 'auth', ticket: (await api('online-ticket', {}, cb)).data.ticket }));
    await mb((m) => m.type === 'auth');
    b.send(JSON.stringify({ type: 'join', code: room.code }));
    await mb((m) => m.type === 'lobby' && m.players.length === 2);
    b.send(JSON.stringify({ type: 'start' }));
    a.send(JSON.stringify({ type: 'ready', ready: true })); b.send(JSON.stringify({ type: 'ready', ready: true }));
    await ma((m) => m.type === 'lobby' && m.players.length === 2 && m.players.every((p) => p.ready));
    a.send(JSON.stringify({ type: 'start' }));
    const state = await ma((m) => m.type === 'state');
    assert.equal(state.cars.filter((car) => car.player).length, 2);
    inputs = setInterval(() => a.send(JSON.stringify({ type: 'input', accelerate: true, x: 999999, completedLaps: 50 })), 40);
    const moving = await ma((m) => m.type === 'state' && m.phase === 'racing' && m.cars[0].speed > 0.1);
    assert(moving.cars[0].x < 10000 && moving.cars[0].completedLaps === 0);
    assert.equal(moving.cars[1].speed, 0);
    b.close(); await once(b, 'close');
    await ma((m) => m.type === 'state' && m.cars[1].disconnected);
    clearInterval(inputs); inputs = null;
    const unused = (await api('online-ticket', {}, ca)).data.ticket;
    assert.ok(unused);
    const oldSalt = (await store.passwordCredentials(id)).salt;
    const changed = await api('password', { currentPassword: 'SenhaSegura_123', password: 'SenhaNova_45678' }, ca);
    assert.equal(changed.status, 200);
    await assert.rejects(store.newSession('late',id,'old',oldSalt), {status:401});
    b = new WebSocket(base.replace('http', 'ws') + '/online', { origin: 'https://game.example' });
    await once(b, 'open');
    const closed = once(b, 'close', {signal:AbortSignal.timeout(3000)});
    b.send(JSON.stringify({type:'auth',ticket:unused}));
    assert.equal((await closed)[0], 1008);
    assert.equal((await api('me', null, ca)).status, 401);
    assert.equal((await api('me', null, changed.cookie)).status, 200);
    assert.equal((await api('login', { username: 'player_one', password: 'SenhaSegura_123' })).status, 401);
    const revoked = (await api('online-ticket', {}, changed.cookie)).data.ticket;
    assert.ok(revoked);
    await pool.query('DELETE FROM neurodrive.sessions WHERE player_id=$1', [id]);
    b = new WebSocket(base.replace('http', 'ws') + '/online', { origin: 'https://game.example' });
    await once(b, 'open');
    const denied = once(b, 'close', {signal:AbortSignal.timeout(3000)});
    b.send(JSON.stringify({type:'auth',ticket:revoked}));
    assert.equal((await denied)[0], 1008);
    await pool.query('CREATE ROLE anonymous_test; SET ROLE anonymous_test');
    await assert.rejects(pool.query('SELECT * FROM neurodrive.players'), /permission denied/);
    await pool.query('RESET ROLE');
    console.log('OK: PostgreSQL, transações, sessões, troca de senha, isolamento do schema e corrida autoritativa com dois clientes WebSocket.');
  } finally {
    clearInterval(inputs); a?.terminate(); b?.terminate();
    if (server) { server.shutdownOnline(); await new Promise((resolve) => server.close(resolve)); }
    await pool.db.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
