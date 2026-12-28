'use strict';
module.exports = function createRewards(db, clock = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS races (
    id TEXT PRIMARY KEY, player_id INTEGER NOT NULL REFERENCES players(id),
    track TEXT NOT NULL, laps INTEGER NOT NULL, started INTEGER NOT NULL,
    claimed INTEGER, reward INTEGER, place INTEGER
  ); CREATE INDEX IF NOT EXISTS races_player ON races(player_id);`);
  if (!db.prepare('PRAGMA table_info(races)').all().some(column => column.name === 'bonus')) {
    db.exec('ALTER TABLE races ADD COLUMN bonus INTEGER NOT NULL DEFAULT 0 CHECK(bonus BETWEEN 0 AND reward)');
  }
  const progression = require('./progression.cjs').local(db);
  const economy = require('./economy.cjs');
  return {
    // Only server simulations call this method. No HTTP result is trusted.
    award(id, raceId, laps, place, mode, performance = {}) {
      const ticket = 'lan:' + raceId + ':' + id;
      db.exec('BEGIN IMMEDIATE');
      try {
        const prior = db.prepare('SELECT reward FROM races WHERE id=?').get(ticket);
        if (prior) { db.exec('COMMIT'); return prior.reward; }
        const now = clock();
        const day = Math.floor(now / 86400000) * 86400000;
        const paid = db.prepare('SELECT COALESCE(SUM(reward-bonus),0) AS total FROM races WHERE player_id=? AND claimed>=?').get(id, day).total;
        const base = economy.reward({mode, laps, place, difficulty: performance.difficulty, score: performance.score});
        const reward = Math.max(0, Math.min(economy.DAILY_LIMIT - paid, base));
        const bonus = progression.award(id, place, performance, now);
        db.prepare('INSERT INTO races(id,player_id,track,laps,started,claimed,reward,place,bonus) VALUES(?,?,?,?,?,?,?,?,?)')
          .run(ticket, id, performance.track, laps, now, now, reward + bonus, place, bonus);
        db.prepare('UPDATE players SET coins=coins+? WHERE id=?').run(reward, id);
        db.exec('COMMIT');
        return reward + bonus;
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    },
    progression,
    achievements(id) {
      return ['first_win','first_podium'].flatMap(code => {
        const row=db.prepare(`SELECT min(claimed) AS achieved FROM races WHERE player_id=? AND claimed IS NOT NULL AND ${code==='first_win'?'place=1':'place BETWEEN 1 AND 3'}`).get(id);
        return row.achieved===null?[]:[{code,achieved:row.achieved,track:null,season:null}];
      }).sort((a,b)=>a.achieved-b.achieved);
    },
    stats(id) {
      return db.prepare('SELECT COUNT(*) AS races, COALESCE(SUM(place=1),0) AS wins, COALESCE(SUM(place<=3),0) AS podiums, NULL AS poles FROM races WHERE player_id=? AND claimed IS NOT NULL').get(id);
    },
  };
};
