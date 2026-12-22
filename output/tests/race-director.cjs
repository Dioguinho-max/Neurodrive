const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const api={};
for(const script of ['neuro-pista-track','neurodrive-race-engine','neurodrive-replay']){
  new Function('window',fs.readFileSync(path.join(__dirname,'..',script+'.js'),'utf8'))(api);
}
const track=api.createNeuroTrack('serra');
function start(options={}){
  const race=api.createNeuroRace(track,'normal',{laps:4,online:true,humans:[1,2,3,4,5,6],safetyCar:false,grid:[2,1],...options});
  for(let i=0;i<180;i++)race.step({});
  assert.equal(race.cars[0].gridSlot,2);
  return race;
}
const race=start({weather:'rain'});
const [one,two]=race.cars;
function at(c,s,speed=0,lane=0){
  Object.assign(c,track.pointAt(s,lane),{progress:s,speed});
}
for(let i=0;i<800;i++){
  race.cars.forEach((c,j)=>at(c,400+i*2+j*55,2,j===1?track.halfWidth*.8:0));
  race.step({});
}
assert(one.lineDrying>.02 && one.lineGrip>two.lineGrip);
at(one,2100,2);at(two,2160);
race.step({});
assert.equal(one.flag,'yellow');
at(two,2050,3);two.progress+=track.length;
race.step({});
assert.equal(one.flag,'blue');
race.cars.forEach((c,i)=>at(c,2200+i*21));
one.impact=.8;
race.step({});
assert.equal(one.flag,'red');
const frozen=race.elapsed;
for(let i=0;i<240;i++)race.step({});
assert.equal(race.elapsed,frozen);
race.step({});
assert.equal(one.flag,'green');
const limits=start();
const driver=limits.cars[0];
for(let strike=1;strike<=3;strike++){
  for(let i=0;i<36;i++){
    at(driver,500,2);driver.offRoad=true;driver.wallContact=false;limits.step({});
  }
  at(driver,500,2);driver.offRoad=false;limits.step({});
  assert.equal(driver.flag,'review');
  for(let i=0;i<93;i++){at(driver,500,2);limits.step({});}
  assert.equal(driver.flag,strike===3?'penalty':'limit'+strike);
}
assert.equal(driver.trackPenalties,1);
assert(driver.speed<2);
console.log('OK: grid, traffic drying, local yellow, lapping, stoppage, restart and track limits.');
