const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const host={};for(const f of ['neuro-pista-track.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync(path.join(__dirname,'..',f),'utf8'))(host);
const track=host.createNeuroTrack('veloz');
function start(){const r=host.createNeuroRace(track,'easy',{mode:'overtake',session:'qualifying',pitStart:true});assert(!r.qualifying);assert.equal(r.standings().at(-1).id,1);assert(r.cars.every(c=>!c.tyreWearEnabled&&!c.pitExit));for(let i=0;i<181;i++)r.step({});return r;}
let race=start();
assert.equal(race.phase,'racing');assert.equal(race.overtake.target,3);
for(let i=0;i<5500&&race.phase!=='finished';i++)race.step({});
assert.equal(race.phase,'finished');assert(!race.overtake.success);assert(race.elapsed>=90&&race.elapsed<90.1);
race=start();
race.cars.forEach((c,i)=>Object.assign(c,race.pointAt(i<3?500-i*80:100-i*20),{progress:i<3?500-i*80:100-i*20,speed:0,checkpoint:0}));
race.step({});assert(race.overtake.success);assert.equal(race.phase,'finished');
const normal=host.createNeuroRace(track,'normal',{laps:1});assert.equal(normal.overtake,null);assert.equal(normal.laps,1);
console.log('OK: challenge last-place grid, no qualifying/pits, 90-second failure, successful passing and normal races unchanged.');

function defense(){
 const race=host.createNeuroRace(track,'easy',{mode:'defense',session:'qualifying',pitStart:true,grid:[6,5,4,3,2,1]});
 assert(!race.qualifying&&race.standings()[0].id===1);
 assert(race.cars.every(c=>!c.tyreWearEnabled&&!c.pitExit));
 while(race.phase==='countdown')race.step({});
 return race;
}
const hold=defense();
function advance(leading){
 hold.cars.forEach((car,i)=>{
  const progress=i===0?(leading?900:790):900-i*60;
  Object.assign(car,hold.pointAt(progress),{progress,speed:1,checkpoint:0,angle:hold.pointAt(progress).angle});
 });
 hold.step({accelerate:true});
}
advance(true);assert.equal(hold.defense.leadTicks,1);
advance(false);assert.equal(hold.defense.leadTicks,1);
for(let i=1;i<45*60;i++)advance(true);
assert(hold.defense.success);assert.equal(hold.phase,'finished');
const idle=defense();
for(let i=0;i<3605&&idle.phase!=='finished';i++)idle.step({});
assert.equal(idle.phase,'finished');assert(!idle.defense.success);
assert.equal(idle.defense.leadTicks,0);
console.log('OK: defense grid, cumulative lead, retaking first, timeout and no idle win.');
