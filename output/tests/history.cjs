const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname,'../neurodrive-history.js'),'utf8');
const saved = new Map();
const db = {transaction() {
  return {objectStore() {
    const tx=this;
    return {put(row) { saved.set(row.id,row); queueMicrotask(()=>tx.oncomplete()); }};
  }};
}};
const host = {indexedDB:{open() {
  const req = {result:db};
  queueMicrotask(()=>req.onsuccess());
  return req;
}}};
new Function('window','document',source)(host,{getElementById:()=>null});
(async()=>{
  const player={id:2,name:'Ana',bestLap:25,finishTime:83,drivingReview:{topSpeed:169,incidents:0,overtakes:1}};
  const winner={id:1,name:'Luna',finishTime:82};
  const race={raceId:'test',laps:3};
  const entry={owner:'ana',track:'Serra Verde',mode:'single',online:true,player,ranking:[winner,player],race};
  await host.NeuroHistory.record(entry);
  await host.NeuroHistory.record(entry);
  assert.equal(saved.size,1);
  player.name='Outro';
  player.drivingReview.topSpeed=0;
  const event=[...saved.values()][0];
  assert.equal(event.owner,'ana');
  assert.equal(event.rows[1].self,true);
  assert.equal(event.rows[1].name,'Ana');
  assert.equal(event.review.topSpeed,169);
  await host.NeuroHistory.record({...entry,mode:'drift',online:false,owner:null,race:{drift:true,driftScore:{total:1024,best:411}}});
  const drift=[...saved.values()][1];
  assert.equal(drift.owner,'');
  assert.equal(drift.points,1024);
  assert.equal(drift.combo,411);
  assert.equal(drift.rows.length,1);
  console.log('OK: classificação, pilotagem, Drift e duplicidade online.');
})().catch(error=>{console.error(error);process.exitCode=1});
