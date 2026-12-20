const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const host={};
for(const name of ['neuro-pista-track','neurodrive-race-engine','neurodrive-replay'])
 new Function('window',fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'))(host);
const track=host.NeuroTrack, race=host.createNeuroRace(track,'normal',{laps:5});
const [car,...others]=race.cars;others.forEach(c=>c.done=true);
const replay=host.createNeuroReplay();
for(let i=0;i<300;i++){race.step({accelerate:true});replay.record(race);}
assert(car.fuelLevel<1&&car.fuelLevel>.9);
assert(replay.duration>1);
const first=replay.sample(0)[0].x,last=replay.sample(replay.duration)[0];
assert.notEqual(first,last.x);
last.speed=999;
assert.notEqual(car.speed,last.speed);
replay.reset();assert.equal(replay.duration,0);
assert.equal(host.createNeuroRace(track,'normal',{session:'qualifying'}).cars[0].fuelLevel,undefined);
const full={...car,gear:1,shiftTicks:0,brake:0,speed:.2,fuelLevel:1},light={...car,gear:1,shiftTicks:0,brake:0,speed:.2,fuelLevel:.15};
for(const c of [full,light])host.predictNeuroCar(track,c,{accelerate:true});
assert(light.speed>full.speed);
console.log('OK: fuel mass and consumption, replay isolation and reset.');
