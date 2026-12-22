const assert=require('node:assert/strict');
const fs=require('node:fs');
const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
function open(){
  const host={};
  for(const name of ['neuro-pista-track','neurodrive-race-engine','neurodrive-journey'])
    new Function('window','localStorage',fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'))(host,storage);
  return host;
}
const host=open(),game=host.NeuroJourney;
function run(api,place=1){
  const e=api.start();e.rivalId=2;
  const car={finishTime:42,place};
  api.finish(e,car,[car,{id:2}]);
  return api.start().profile;
}
assert(!game.decision('answer',0));
run(game);
assert(game.decision('answer',2));
assert(!game.decision('answer',0));
assert(game.decision('negotiate',1));
const resumed=open().NeuroJourney;
assert.equal(resumed.start().profile.remaining,2);
const second=run(resumed);
assert.equal(second.history.at(-1).pressBonus,3);
assert.equal(second.history.at(-1).bonus,24);
assert.equal(second.remaining,1);
assert.equal(run(resumed).sponsor,-1);
function pair(gap,life=1,brake=false){
 const track=host.createNeuroTrack('veloz');
 const race=host.createNeuroRace(track,'normal',{laps:5});
 for(let i=0;i<180;i++)race.step();
 const [a,b,...others]=race.cars;
 for(const car of others)car.done=true;
 Object.assign(a,track.pointAt(80),{speed:2,tyreLife:life});
 Object.assign(b,track.pointAt(80,gap),{speed:2});
 if(brake)b.done=true;
 for(let i=0;i<(brake?30:1);i++)race.step({brake});
 return a;
}
assert(!pair(12).progressionIncident);
assert(pair(7).progressionIncident);
assert(pair(12,.2,true).speed>pair(12,1,true).speed);
console.log('OK: side clearance, worn braking, interviews, career rivals and contract expiry.');