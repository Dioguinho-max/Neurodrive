const assert=require('node:assert/strict'),fs=require('node:fs');
const api={};
for(const f of ['neuro-pista-track','neurodrive-race-engine'])
  new Function('window',fs.readFileSync(require.resolve('../'+f+'.js'),'utf8'))(api);
for(const {id} of api.NeuroTracks.filter(t=>!t.driftOnly)){
  const track=api.createNeuroTrack(id),pit=track.pit;
  const race=api.createNeuroRace(track,'normal',{online:true,humans:[1,2],laps:20});
  for(let i=0;i<180;i++)race.step({});
  const [car,passing]=race.cars;
  race.cars.slice(2).forEach(c=>c.done=true);
  const place=(c,s,lane,speed)=>Object.assign(c,track.pointAt(s,lane),{speed,progress:s});
  place(car,21,0,2);
  place(passing,21,16,2.8);
  assert(race.requestPit(1));
  for(let i=0;i<1600 && !(car.pitState==='exit' && car.pitTrackProgress>=700);i++){
    if(i===50)place(passing,1400,0,0);
    race.step({});
    if(i<35)assert(track.nearest(car.x,car.y).distance<1,id+' hold line while being passed on the pit side');
    if(car.pitState==='entry' && car.pitTrackProgress>195)assert(track.nearest(car.x,car.y).distance>pit.exitLane-2,id);
  }
  assert.equal(car.pitState,'exit');
  place(passing,600,pit.exitLane,3.4);
  let waited=false;
  for(let i=0;i<300 && car.pitState;i++){
    race.step({2:{accelerate:true}});
    if(!car.speed && track.nearest(car.x,car.y).distance>track.halfWidth)waited=true;
    assert(Math.hypot(car.x-passing.x,car.y-passing.y)>18,id+' unsafe merge');
  }
  assert(waited,id+' should yield to faster traffic');
  assert.equal(car.pitState,null,id+' should release after traffic');
  assert(Math.abs(track.nearest(car.x,car.y).distance-pit.exitLane)<1,id+' release on pit side');
}
console.log('OK: pit entry, yielding and side release on all circuits.');

{
  const t=api.createNeuroTrack('costa');
  const r=api.createNeuroRace(t,'normal',{laps:20,online:true,humans:[1,2,3,4,5,6]});
  for(let i=0;i<180;i++)r.step({});
  const [returning,...field]=r.cars;
  function place(c,s,lane=0,speed=1){
    Object.assign(c,t.pointAt(s,lane),{speed,progress:17*t.length+s,completedLaps:17,checkpoint:204});
  }
  place(returning,21);
  field.forEach((c,i)=>place(c,1800+i*90,0,0));
  assert(r.requestPit(1));
  for(let i=0;i<1600 && !(returning.pitState==='exit' && returning.pitTrackProgress>799);i++)r.step({});
  assert.equal(returning.pitState,'exit');
  // Leave a slot behind the front four, in front of the last car.
  field.forEach((c,i)=>place(c,t.pit.exit+(i===4?-74:70*(4-i))));
  assert(r.safety.deploy(true));
  let smallest=Infinity;
  for(let i=0;i<360;i++){
    r.step({});
    for(const a of r.cars)for(const b of r.cars)if(a!==b)
      smallest=Math.min(smallest,Math.hypot(a.x-b.x,a.y-b.y));
    if(i===14)assert(returning.throttle>0,'returning driver should follow the car ahead, not wait for the last car');
  }
  assert(smallest>18,'queue contact '+smallest);
  assert(r.cars.every(c=>c.speed>.5 && !c.pitState),'all six should keep moving');
  console.log('OK: lap 18/20, six drivers, pit release into a Safety Car queue.');
}
