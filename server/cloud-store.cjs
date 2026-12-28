const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const catalog = require('./catalog.cjs');
const progression = require('./progression.cjs');
const { databaseUrl } = require('./startup-config.cjs');
const fail = (status, message) => Object.assign(new Error(message), { status });
function createPool(env = process.env) {
  const url = databaseUrl(env);
  // Mantém a validação TLS; parâmetros da URL não podem sobrescrever o SSL.
  for (const name of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) url.searchParams.delete(name);
  return new Pool({ connectionString: url.toString(), max: 5, connectionTimeoutMillis: 10000,
    ssl: { rejectUnauthorized: true, ...(env.DATABASE_CA?.trim()
      ? { ca: env.DATABASE_CA.trim().replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n') } : {}) } });
}
class CloudStore {
  constructor(pool) { this.pool = pool; }
  async init() { await this.pool.query(fs.readFileSync(path.join(__dirname, 'cloud-schema.sql'), 'utf8')); }
  async saveRecord(id, record) { return this.transaction(db => require('./records.cjs').save(db, id, record)); }
  async records(id, filters) { return require('./records.cjs').board(this.pool, id, filters); }
  async saveChampionship(owner,state){
    if(String(state.owner)!==String(owner))throw new Error('Championship owner mismatch');
    await this.transaction(async db=>{
      const saved=await db.query('INSERT INTO neurodrive.championships VALUES($1,$2,$3::jsonb,$4) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,updated=EXCLUDED.updated WHERE neurodrive.championships.owner=EXCLUDED.owner RETURNING id',[state.id,String(owner),JSON.stringify(state),Date.now()]);
      if(!saved.rows.length)throw new Error('Championship owner mismatch');
      for(const id of require('./championship.cjs').winners(state))await db.query("INSERT INTO neurodrive.inventory VALUES($1,'champion-exclusive') ON CONFLICT DO NOTHING",[id]);
    });
  }
  async listChampionships(owner){return (await this.pool.query('SELECT state FROM neurodrive.championships WHERE owner=$1 ORDER BY updated DESC LIMIT 20',[String(owner)])).rows.map(r=>r.state);}
  async loadChampionship(owner,id){return (await this.pool.query('SELECT state FROM neurodrive.championships WHERE id=$1 AND owner=$2',[id,String(owner)])).rows[0]?.state||null;}
  async saveDrift(id, result) {
    if (result.score <= 0) return;
    return this.transaction(async db => {
      await db.query(`INSERT INTO neurodrive.drift_records(player_id,track,score,combo,setup,achieved) VALUES($1,$2,$3,$4,$5,$6)
        ON CONFLICT(player_id,track) DO UPDATE SET score=EXCLUDED.score,combo=EXCLUDED.combo,setup=EXCLUDED.setup,achieved=EXCLUDED.achieved
        WHERE EXCLUDED.score > neurodrive.drift_records.score`, [id, result.track, result.score, result.combo, result.setup, Date.now()]);
      if(result.score>=require('./championship.cjs').gold[result.track])await db.query("INSERT INTO neurodrive.inventory VALUES($1,'drift-gold-exclusive') ON CONFLICT DO NOTHING",[id]);
    });
  }
  async driftBoard(id, track) {
    const rows = (await this.pool.query(`WITH ranked AS (SELECT r.player_id,COALESCE(NULLIF(p.nickname,''),p.username) AS name,r.score,r.setup,
      rank() OVER(ORDER BY r.score DESC,r.achieved,r.player_id)::int AS position
      FROM neurodrive.drift_records r JOIN neurodrive.players p ON p.id=r.player_id WHERE r.track=$1)
      SELECT * FROM ranked WHERE position<=20 OR player_id=$2 ORDER BY position`, [track, id])).rows;
    const me = rows.find(row => String(row.player_id) === String(id));
    return { rows: rows.filter(row => row.position <= 20).map(({ player_id, ...row }) => ({ ...row, me: String(player_id) === String(id) })), me: me ? { position: me.position, score: me.score } : null };
  }
  async transaction(fn) {
    const client = await this.pool.connect();
    try { await client.query('BEGIN'); const result = await fn(client); await client.query('COMMIT'); return result; }
    catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  async find(username) { return (await this.pool.query('SELECT id FROM neurodrive.players WHERE lower(username)=lower($1)', [username])).rows[0]; }
  async loginCredentials(username) {
    return (await this.pool.query('SELECT id,password_hash,salt FROM neurodrive.players WHERE lower(username)=lower($1)', [username])).rows[0];
  }
  async passwordCredentials(id) {
    return (await this.pool.query('SELECT password_hash,salt FROM neurodrive.players WHERE id=$1', [id])).rows[0];
  }
  async create(username, passwordHash, salt, look = null) {
    try {
      return await this.transaction(async (db) => {
        const user = (await db.query('INSERT INTO neurodrive.players(username,password_hash,salt,created_at,driver_design,nickname,driver_number) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id', [username, passwordHash, salt, Date.now(),look ? JSON.stringify(look) : null,look?.name ?? null,look?.number ?? 0])).rows[0];
        await db.query("INSERT INTO neurodrive.inventory VALUES($1,'original')", [user.id]);
        return user;
      });
    } catch (err) { if (err.code === '23505') throw fail(409, 'Esse nome já está em uso.'); throw err; }
  }
  async profile(id) {
    const player = (await this.pool.query('SELECT username, nickname, driver_number, avatar, coins, equipped, last_bonus, tutorial_complete, customization,created_at,workshop,driver_design FROM neurodrive.players WHERE id=$1', [id])).rows[0];
    if (!player) throw fail(401, 'Conta não encontrada.');
    const owned = (await this.pool.query('SELECT skin FROM neurodrive.inventory WHERE player_id=$1', [id])).rows.map((row) => row.skin);
    const stats = (await this.pool.query('SELECT count(*)::int AS races, count(*) FILTER(WHERE place=1)::int AS wins, count(*) FILTER(WHERE place<=3)::int AS podiums, count(*) FILTER(WHERE pole)::int AS poles FROM neurodrive.results WHERE player_id=$1', [id])).rows[0];
    const bestLaps = (await this.pool.query('SELECT track, min(best_lap) AS time FROM neurodrive.results WHERE player_id=$1 AND best_lap>0 AND track IS NOT NULL GROUP BY track', [id])).rows;
    const achievements = (await this.pool.query('SELECT code,achieved,track,season FROM neurodrive.achievements WHERE player_id=$1 ORDER BY achieved,code', [id])).rows.map(row => ({ ...row, achieved: Number(row.achieved) }));
    return { driverDesign:player.driver_design || null,createdAt:Number(player.created_at),serverNow:Date.now(),workshop:player.workshop||{}, customization: player.customization || {}, tutorialComplete: player.tutorial_complete === true, username: player.username, nickname: player.nickname || player.username, number: player.driver_number, avatar: player.avatar, coins: player.coins, equipped: player.equipped, owned, stats, bestLaps,
      achievements, progression: progression.list((await this.pool.query('SELECT code,progress,achieved FROM neurodrive.progression WHERE player_id=$1', [id])).rows), nextBonusAt: Number(player.last_bonus) ? Number(player.last_bonus) + 86400000 : 0 };
  }
  saveBotTraining(id,training){
    return this.saveCondition(id,null,training);
  }
  async saveCondition(id,condition,training){
    await this.transaction(async db=>{
      const row=(await db.query('SELECT workshop FROM neurodrive.players WHERE id=$1 FOR UPDATE',[id])).rows[0];
      const next=require('./workshop.cjs').record(row.workshop||{},condition,training);
      await db.query('UPDATE neurodrive.players SET workshop=$1::jsonb WHERE id=$2',[JSON.stringify(next),id]);
    });
  }
  async workshop(id,data){
    await this.transaction(async db=>{
      const row=(await db.query('SELECT coins,workshop FROM neurodrive.players WHERE id=$1 FOR UPDATE',[id])).rows[0];
      const change=require('./workshop.cjs').select(row.workshop,data,row.coins);
      await db.query('UPDATE neurodrive.players SET coins=coins-$1,workshop=$2::jsonb WHERE id=$3',[change.price,JSON.stringify(change.workshop),id]);
    });
  }
  async updateCustomization(id, data) {
    await this.pool.query('UPDATE neurodrive.players SET customization=$1::jsonb WHERE id=$2', [JSON.stringify(data),id]);
  }
  async updateDesign(id, look) {
    await this.pool.query('UPDATE neurodrive.players SET driver_design=$1::jsonb,nickname=$2,driver_number=$3 WHERE id=$4',[JSON.stringify(look),look.name,look.number,id]);
  }
  async updatePilot(id, data) {
    await this.pool.query('UPDATE neurodrive.players SET nickname=$1,driver_number=$2 WHERE id=$3', [data.nickname, data.number, id]);
  }
  async completeTutorial(id) { await this.pool.query('UPDATE neurodrive.players SET tutorial_complete=TRUE WHERE id=$1', [id]); }
  async updateAvatar(id, url) { await this.pool.query('UPDATE neurodrive.players SET avatar=$1 WHERE id=$2', [url, id]); }
  async session(tokenHash) { return (await this.pool.query('SELECT player_id FROM neurodrive.sessions WHERE token_hash=$1 AND expires>$2', [tokenHash, Date.now()])).rows[0]?.player_id; }
  async newSession(tokenHash, id, oldHash, verifiedSalt) {
    await this.transaction(async (db) => {
      // Serialize session creation with password changes after the asynchronous password check.
      const match = await db.query('SELECT id FROM neurodrive.players WHERE id=$1 AND salt=$2 FOR UPDATE', [id, verifiedSalt]);
      if (!match.rows.length) throw fail(401, 'Entre novamente.');
      await db.query('DELETE FROM neurodrive.sessions WHERE token_hash=$1 OR expires<=$2', [oldHash, Date.now()]);
      await db.query('INSERT INTO neurodrive.sessions VALUES($1,$2,$3)', [tokenHash, id, Date.now() + 604800000]);
    });
  }
  async logout(tokenHash) { await this.pool.query('DELETE FROM neurodrive.sessions WHERE token_hash=$1', [tokenHash]); }
  async changePassword(id, passwordHash, salt, verifiedSalt, currentTokenHash, nextTokenHash) {
    await this.transaction(async (db) => {
      const changed = await db.query('UPDATE neurodrive.players SET password_hash=$1,salt=$2 WHERE id=$3 AND salt=$4 RETURNING id',
        [passwordHash, salt, id, verifiedSalt]);
      if (!changed.rows.length) throw fail(401, 'Entre novamente.');
      const current = await db.query('SELECT player_id FROM neurodrive.sessions WHERE token_hash=$1 AND player_id=$2 AND expires>$3 FOR UPDATE',
        [currentTokenHash, id, Date.now()]);
      if (!current.rows.length) throw fail(401, 'Entre novamente.');
      await db.query('DELETE FROM neurodrive.sessions WHERE player_id=$1', [id]);
      await db.query('INSERT INTO neurodrive.sessions VALUES($1,$2,$3)', [nextTokenHash, id, Date.now() + 604800000]);
    });
  }
  async limit(key) {
    const now = Date.now();
    const row = (await this.pool.query(`INSERT INTO neurodrive.auth_limits VALUES($1,1,$2)
      ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN neurodrive.auth_limits.expires<$3 THEN 1 ELSE neurodrive.auth_limits.attempts+1 END,
      expires=CASE WHEN neurodrive.auth_limits.expires<$3 THEN $2 ELSE neurodrive.auth_limits.expires END RETURNING attempts`, [key, now + 900000, now])).rows[0];
    if (row.attempts > 20) throw fail(429, 'Muitas tentativas. Aguarde 15 minutos.');
    await this.pool.query('DELETE FROM neurodrive.auth_limits WHERE expires<$1', [now]);
  }
  async buy(id, skinId, purchase) {
    const skin = catalog.find((item) => item.id === skinId);
    if (!skin) throw fail(400, 'Skin inválida.');
    await this.transaction(async (db) => {
      const player = (await db.query('SELECT coins FROM neurodrive.players WHERE id=$1 FOR UPDATE', [id])).rows[0];
      const owned = (await db.query('SELECT skin FROM neurodrive.inventory WHERE player_id=$1 AND skin=$2', [id, skin.id])).rowCount;
      if (!owned) {
        if (skin.exclusive) throw fail(403, 'Desbloqueie essa pintura nos desafios de progressão.');
        if (!purchase) throw fail(403, 'Compre essa skin antes de equipar.');
        if (player.coins < skin.price) throw fail(409, 'Moedas insuficientes.');
        await db.query('UPDATE neurodrive.players SET coins=coins-$1 WHERE id=$2', [skin.price, id]);
        await db.query('INSERT INTO neurodrive.inventory VALUES($1,$2)', [id, skin.id]);
      }
      await db.query('UPDATE neurodrive.players SET equipped=$1 WHERE id=$2', [skin.id, id]);
    });
  }
  async bonus(id) {
    const row = await this.pool.query('UPDATE neurodrive.players SET coins=coins+100,last_bonus=$1 WHERE id=$2 AND last_bonus<=$3', [Date.now(), id, Date.now() - 86400000]);
    if (!row.rowCount) throw fail(409, 'Bônus já resgatado. Aguarde 24 horas.');
  }
  async award(id, raceId, laps, place, mode = 'race', performance = {}) {
    return this.transaction(async (db) => {
      await db.query('SELECT id FROM neurodrive.players WHERE id=$1 FOR UPDATE', [id]);
      const existing = (await db.query('SELECT reward FROM neurodrive.results WHERE id=$1 AND player_id=$2', [raceId, id])).rows[0];
      if (existing) return existing.reward;
      const now = Date.now();
      const paid = (await db.query('SELECT COALESCE(sum(reward-bonus),0)::int AS total FROM neurodrive.results WHERE player_id=$1 AND finished>=$2', [id, Math.floor(now / 86400000) * 86400000])).rows[0].total;
      const economy=require('./economy.cjs');
      const reward=Math.max(0,Math.min(economy.DAILY_LIMIT-paid,economy.reward({mode,laps,place,difficulty:performance.difficulty,score:performance.score})));
      await db.query('INSERT INTO neurodrive.results(id,player_id,reward,place,finished,track,best_lap,pole) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [raceId, id, reward, place, now, performance.track || null, Number.isFinite(performance.bestLap) && performance.bestLap > 0 ? performance.bestLap : null, performance.pole === true]);
      await db.query('UPDATE neurodrive.players SET coins=coins+$1 WHERE id=$2', [reward, id]);
      for (const code of [place === 1 && 'first_win', place >= 1 && place <= 3 && 'first_podium'].filter(Boolean)) {
        await db.query('INSERT INTO neurodrive.achievements(player_id,code,achieved,track) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [id,code,now,performance.track||null]);
      }
      let bonus = 0;
      const goals = progression.advance((await db.query('SELECT code,progress,achieved FROM neurodrive.progression WHERE player_id=$1', [id])).rows, place, performance, now);
      for (const goal of goals) {
        await db.query('INSERT INTO neurodrive.progression VALUES($1,$2,$3,$4) ON CONFLICT(player_id,code) DO UPDATE SET progress=EXCLUDED.progress,achieved=EXCLUDED.achieved', [id,goal.code,goal.progress,goal.achieved]);
        if (!goal.unlocked) continue;
        bonus += goal.coins;
        if (goal.skin) await db.query('INSERT INTO neurodrive.inventory VALUES($1,$2) ON CONFLICT DO NOTHING', [id,goal.skin]);
      }
      if (bonus) {
        await db.query('UPDATE neurodrive.players SET coins=coins+$1 WHERE id=$2', [bonus,id]);
        await db.query('UPDATE neurodrive.results SET reward=reward+$1,bonus=$1 WHERE id=$2 AND player_id=$3', [bonus,raceId,id]);
      }
      return reward + bonus;
    });
  }
}
module.exports = { CloudStore, createPool };
