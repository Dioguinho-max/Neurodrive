const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../../server/server.cjs');
let now = Date.UTC(2026, 9, 3, 12);
const server = createApp({ database: ':memory:', clock: () => now });
(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie;
  async function post(route, body, session = cookie) {
    const response = await fetch(base + '/api/' + route, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json', Cookie: session || '' }, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  try {
    cookie = (await post('register', { username: 'reward_test', password: 'SenhaTeste_12345' })).cookie;
    for (const route of ['races/start', 'races/finish']) {
      assert.equal((await post(route, { track:'serra', laps:10, place:1 })).status, 409);
    }
    const config = {track:'serra',mode:'race',vehicle:'balanced',laps:1,difficulty:'normal',weather:'dry'};
    const {ticket} = (await post('solo/start',config)).data;
    assert.ok(ticket);
    const another = await post('register', {username:'other_test',password:'SenhaTeste_12345'}, '');
    assert.equal((await post('solo/finish',{ticket},another.cookie)).status,409);
    await post('solo/finish',{ticket,place:1,elapsed:900,completedLaps:1});
    assert.equal((await post('solo/result',{ticket})).status,400);
    now += 7200001;
    assert.equal((await post('solo/finish',{ticket})).status,409);

    const db = new (require('node:sqlite').DatabaseSync)(':memory:');
    db.exec('CREATE TABLE players(id INTEGER PRIMARY KEY,coins INTEGER); INSERT INTO players VALUES(1,0),(2,0); CREATE TABLE inventory(player_id INTEGER,skin TEXT,PRIMARY KEY(player_id,skin))');
    const ledger = require('../../server/rewards.cjs')(db,()=>now);
    const pay = (key,id=1) => ledger.award(id,key,20,1,'race',{track:'serra',difficulty:'hard',progression:true,clean:true,rain:true});
    assert.equal(pay('first'),950);
    assert.equal(pay('first'),950);
    assert.equal(pay('first',2),950);
    assert.equal(pay('second'),600);
    assert.equal(pay('third'),850);
    assert.equal(pay('fourth'),600);
    assert.equal(pay('fifth'),600);
    assert.equal(pay('sixth'),0);
    assert.equal(db.prepare('SELECT coins FROM players WHERE id=1').get().coins,3600);
    now += 86400000;
    assert.equal(pay('first'),950);
    assert.equal(pay('next-day'),600);
    assert.equal(db.prepare('SELECT coins FROM players WHERE id=1').get().coins,4200);
    db.close();
    console.log('OK: verified results only, account isolation, single payout, daily limit and separate bonuses.');
  } finally { await new Promise((resolve) => server.close(resolve)); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
