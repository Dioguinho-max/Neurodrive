const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),host={};
for(const name of ['neuro-pista-track','neurodrive-race-engine'])
 new Function('window',fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'))(host);
const race=host.createNeuroRace(host.NeuroTrack,'normal',{night:true,humans:[1,2]});
assert(race.cars.every(c=>c.night&&c.lights===2));
const [a,b,...others]=race.cars;others.forEach(c=>c.done=true);
for(let i=0;i<181;i++)race.step({});
Object.assign(a,host.NeuroTrack.pointAt(200),{speed:2.9});
Object.assign(b,host.NeuroTrack.pointAt(215),{speed:.2});
race.step({});
assert.equal(a.damage.front,2);assert.equal(b.damage.rear,2);
const next=host.createNeuroRace(host.NeuroTrack,'normal',{});
assert(next.cars.every(c=>!c.damage&&!c.night&&c.lights===0));
console.log('OK: night defaults, directional impact and clean next session.');
