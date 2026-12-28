const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const { WebSocket } = require('ws');
const filename = path.resolve(__dirname, '../../server/online.cjs');
const moduleMock = { exports: {} };
let tick, simulatedNow = 0;
new Function('require', 'module', '__dirname', 'setInterval', 'clearInterval', 'performance',
  fs.readFileSync(filename, 'utf8') + '\nmodule.exports.engine = engine;')(
  createRequire(filename), moduleMock, path.dirname(filename), (fn, ms) => { tick = () => { simulatedNow += ms; fn(); }; return 1; }, () => {}, { now: () => simulatedNow });
const { attachOnline, engine } = moduleMock.exports;
const createRace = engine.createNeuroRace, races = [];
engine.createNeuroRace = (...args) => { const race = createRace(...args); races.push(race); return race; };
function inbox(ws) {
  const queue = [], waiting = [];
  ws.on('message', raw => { const msg = JSON.parse(raw); const i = waiting.findIndex(item => item.test(msg));
    if (i < 0) queue.push(msg); else { const item = waiting.splice(i, 1)[0]; clearTimeout(item.timer); item.resolve(msg); }
  });
  return test => { const i = queue.findIndex(test); if (i >= 0) return Promise.resolve(queue.splice(i, 1)[0]);
    return new Promise((resolve, reject) => { const item = { test, resolve }; item.timer = setTimeout(() => reject(new Error('Missing online stage: ' + test.toString())), 3000); waiting.push(item); }); };
}
(async () => {
  const server = http.createServer(), awards = [], records = [];
  const conditions=[],training=[];
  let releaseAward;
  const online = attachOnline(server, { origin: 'http://test', store: {
    saveBotTraining:async(id,summary)=>training.push([id,summary]),
    saveCondition:async(id,s)=>conditions.push([id,s]),
    profile: async id => ({ workshop:{condition:{oil:81},equipped:id==='a'?{rallyTyres:'rally-tyres',sportSuspension:'coilover',induction:'turbo'}:{}},username: `Pilot_${id}`, equipped: 'original', customization:{number:27,rim:'#aabbcc',decal:'apex'} }),
    award: async (...args) => { awards.push(args); return new Promise(resolve => { releaseAward = resolve; }); },
    saveRecord: async (...args) => { records.push(args); return {previous:47000,milliseconds:45000,improvement:2000,circuit:true,track:'serra',season:'beta-1'}; },
  } });
  let a, b;
  try {
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    async function connect(id) {
      const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/online`, { origin: 'http://test' });
      const next = inbox(ws); await once(ws, 'open'); ws.send(JSON.stringify({ type: 'auth', ticket: online.issue(id) }));
      await next(m => m.type === 'auth'); return { ws, next, send: data => ws.send(JSON.stringify(data)) };
    }
    a = await connect('a'); b = await connect('b');
    const rally=process.argv.includes('--rally');
    a.send({ type: 'create', track: rally?'rally':'serra', laps: rally?3:5, night:rally, weather: rally?'rain':'changing' }); const room = await a.next(m => m.type === 'lobby');
    assert.equal(room.weather,rally?'rain':'changing');
    b.send({ type: 'join', code: room.code }); await b.next(m => m.type === 'lobby');
    b.send({ type: 'preparing', loading: true });
    await a.next(m => m.type === 'lobby' && m.players.some(p => p.loading));
    a.send({ type: 'start' }); await a.next(m => m.type === 'error');
    a.send({ type: 'ready', ready: true }); b.send({ type: 'ready', ready: true });
    await a.next(m => m.type === 'lobby' && m.players.length === 2 && m.players.every(p => p.ready));
    a.send({ type: 'start' }); const first = await a.next(m => m.type === 'state');
    b.send({type:'safety-test'});assert.match((await b.next(m=>m.type==='error')).message,/dono/);
    a.send({type:'safety-test'});assert.match((await a.next(m=>m.type==='error')).message,/indispon/);
    assert(first.cars.filter(car=>car.player).every(car=>car.skin.customization.number===27),'Saved cosmetic configuration reaches every online car');
    assert.equal(first.cars.filter(c=>c.player&&c.tuning.sportSuspension==='coilover').length,1);
    assert.deepEqual(first.cars[0].fluidLevels, {oil:81,coolant:100});
    assert.equal(first.cars[0].condition, undefined);
    assert.equal(first.simTick, 0);
    assert.equal(first.stage, 'qualifying'); assert(first.cars.every(car => car.pitExit));
    assert(first.cars.every(car => car.weatherMode === room.weather && car.wetness === (rally?1:0)));
    if(rally){
      assert.equal(first.laps,1);assert.equal(first.cars.filter(c=>c.player&&c.rally.tyres).length,1);
      assert(first.cars.every(c=>c.rally.competitive && c.night));
      races[0].cars.forEach((car,i)=>{car.bestLap=350-i;car.done=true;});
      races[0].endQualifying();
      for(let i=0;i<603;i++){tick();if(i%15===0)await new Promise(resolve=>setImmediate(resolve));}
      const grid=await a.next(m=>m.stage==='waiting');
      assert.equal(grid.grid[0].id,6);
      for(const peer of [a,b]){
        const start=await peer.next(m=>m.stage==='race');
        assert(start.cars.every(c=>c.weatherMode==='rain'&&c.wetness===1&&c.tyreCompound==='wet'));
        assert.equal(start.track,'rally');assert.equal(start.cars.filter(c=>c.player&&c.rally.tyres&&c.tuning.induction==='turbo').length,1);
        assert.equal(start.laps,3);
        assert(start.cars.every(c=>c.night && c.rally && !c.pitExit));
        assert.equal(start.cars[5].progress,0);
      }
      console.log('OK: Rali online, dois pilotos, chuva, noite, classificação, grid e corrida.');
      return;
    }
    assert.equal(first.laps, 3); assert(first.cars.every(car => !car.rewardPending));
    b.send({ type: 'rematch' }); assert.match((await b.next(m => m.type === 'error')).message, /dono/);
    a.send({ type: 'rematch' }); assert.match((await a.next(m => m.type === 'error')).message, /terminarem/);
    races[0].cars.forEach((car, index) => { car.bestLap = 50 - index; car.finishTime = 100; car.done = true; });
    races[0].cars[0].recordLap = {lap:2,milliseconds:45000};
    races[0].endQualifying(); for (let i = 0; i < 3; i++) tick();
    const waiting = await a.next(m => m.stage === 'waiting');
    assert.equal(waiting.simTick, 3);
    assert.equal(waiting.phase, 'waiting'); assert.equal(waiting.waiting, 10);
    assert.deepEqual(waiting.grid.map(car => car.id), [6, 5, 4, 3, 2, 1]);
    assert.equal(awards.length, 0, 'ClassificaÃ§Ã£o nunca concede moedas');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(records.length,1,'Clean qualifying lap saved once');
    assert.equal(records[0][1].milliseconds,45000);
    const notice=await a.next(message=>message.type==='record');
    assert.equal(notice.summary.previous,47000);assert.equal(notice.summary.milliseconds,45000);
    assert.equal(notice.circuit,true);assert.equal(notice.stage,'qualifying');
    b.ws.close(); await once(b.ws, 'close'); await new Promise(resolve => setImmediate(resolve));
    for (let i = 0; i < 603; i++) { tick(); if (i % 15 === 0) await new Promise(resolve => setImmediate(resolve)); }
    const race = await a.next(m => m.stage === 'race');
    assert.equal(race.phase, 'countdown'); assert.equal(race.laps, 5);
    assert(race.cars.every(car => car.weatherMode === 'changing'), 'Clima da sala continua na corrida');
    assert.equal(race.cars.find(car => car.id === 6).progress, 0, 'Pole usa melhor volta');
    assert.equal(race.cars[0].progress, -150, 'Jogador conserva identidade no novo grid');
    assert(race.cars[1].disconnected && race.cars[1].done, 'DesconexÃ£o nÃ£o reaparece na largada');
    assert.equal(race.cars[0].condition.oil,81);
    assert.equal(race.cars[0].completedLaps, 0); assert.equal(race.cars[0].tyreLife, 1);
    assert.equal(race.safetyCar.signal,'off');assert.equal(race.safetyCar.car.id,0);
    const live=races[1],track=engine.createNeuroTrack('serra');
    for(let i=0;i<2340;i++)live.step({});
    live.cars.filter(c=>!c.disconnected).forEach((c,i)=>Object.assign(c,track.pointAt(track.length*.4-i*65),{progress:track.length*.4-i*65,speed:80/54,done:false,cooldown:0,pitState:null}));
    a.send({type:'safety-test'});await a.next(m=>m.type==='state'&&m.safetyCar?.signal==='yellow');
    for(let i=0;i<6;i++){tick();await new Promise(resolve=>setImmediate(resolve));}
    const neutralized=await a.next(m=>m.type==='state'&&m.safetyCar?.signal==='yellow'&&m.cars.find(c=>c.id===1)?.safetyControlled);
    assert.equal(neutralized.cars.length,6,'Safety Car is not a seventh competitor');
    assert.ok(neutralized.cars.find(c=>c.id===1).safetyControlled);
    assert.equal(neutralized.safetyCar.car.safetyVehicle,true);
    assert.equal(training.length,0);
    Object.assign(races[1].cars[0], { done: true, finishTime: 120, place: 1 });
    for (let i = 0; i < 185; i++) { tick(); if (i % 15 === 0) await new Promise(resolve => setImmediate(resolve)); }
    await a.next(m => m.stage === 'race' && m.phase === 'finished');
    a.send({ type: 'rematch' }); assert.match((await a.next(m => m.type === 'error')).message, /recompensas/);
    releaseAward(70);
    await new Promise(resolve => setImmediate(resolve)); tick();
    assert.equal(training.length,1);
    assert.equal(training[0][0],'a');
    assert.deepEqual(training[0][1],live.botTraining());
    assert.equal(conditions.length,1);assert.equal(conditions[0][0],'a');
    assert.equal(awards.length, 1); assert.equal(awards[0][0], 'a'); assert.equal(awards[0][2], 5);
    a.send({ type: 'rematch', track: 'invalid' }); assert.match((await a.next(m => m.type === 'error')).message, /inválido/);
    a.send({ type: 'rematch', track: 'veloz' });
    const again = await a.next(m => m.type === 'lobby' && m.reset);
    assert.equal(again.code, room.code); assert.equal(again.track, 'veloz'); assert.equal(again.laps,5);
    assert(again.players.every(p => !p.ready && !p.loading));
    assert.equal(awards.length,1,'Rematch does not issue duplicate rewards');
    b = await connect('b'); b.send({type:'join',code:room.code});
    await b.next(m=>m.type==='lobby' && m.players.length===2);
    a.send({type:'leave'}); await a.next(m=>m.type==='left');
    const promoted=await b.next(m=>m.type==='lobby' && m.owner==='b'); assert.equal(promoted.players.length,1);
    a.send({type:'join',code:room.code}); await a.next(m=>m.type==='lobby' && m.players.length===2);
    a.send({type:'ready',ready:true}); b.send({type:'ready',ready:true});
    await b.next(m=>m.type==='lobby' && m.players.every(p=>p.ready));
    b.send({type:'start'}); const restarted=await b.next(m=>m.type==='state' && m.raceId!==first.raceId);
    assert.equal(restarted.track,'veloz');assert.equal(restarted.stage,'qualifying');
    assert(restarted.cars.every(c=>!c.done && c.completedLaps===0 && !c.rewardPending));
    console.log('OK: preparing status, owner authorization, reward barrier, same room rematch, track switch and owner transfer.');
    console.log('OK: classificaÃ§Ã£o sem moedas, espera, grid por tempo, desconexÃ£o, corrida e recompensa Ãºnica.');
  } finally { a?.ws.terminate(); b?.ws.terminate(); online.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });

