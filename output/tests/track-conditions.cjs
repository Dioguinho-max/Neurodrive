const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const host={};
for(const name of ['neuro-pista-track','neurodrive-tuning','neurodrive-race-engine'])
 new Function('window',fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'))(host);
const track=host.NeuroTrack, tuning=host.NeuroTuning;
const spec=value=>tuning.spec(host.NeuroVehicles.balanced,tuning.normalize(value));
assert(spec({finalDrive:'finalDrive2'}).speed>spec({}).speed);
assert(spec({exhaust:'headers'}).power>spec({}).power);
function force(induction,rpm){
 const car={tuning:{induction},rpm};
 for(let i=0;i<500;i++)tuning.force(car,1);
 return tuning.force(car,1);
}
assert(force('turbo-small',2800)>force('turbo-large',2800));
assert(force('turbo-large',7800)>force('turbo',7800));
function sample(weather,brakes,tyreCompound){
 const race=host.createNeuroRace(track,'normal',{weather,tuning:{brakes}});
 const [car,...others]=race.cars;others.forEach(c=>c.done=true);
 for(let i=0;i<181;i++)race.step({});
 const p=host.neuroPuddles(track)[0];
 for(let i=0;i<125;i++){
  Object.assign(car,{x:p.x,y:p.y,angle:p.angle,speed:3,brake:1,tyreCompound});
  race.step({brake:true});
 }
 return car;
}
const dry=sample('dry'),vented=sample('dry','vented');
assert(dry.brakeHeat>vented.brakeHeat&&dry.brakeWear>vented.brakeWear);
assert.equal(dry.aquaplane,0);
assert(sample('rain',null,'dry').aquaplane>sample('rain',null,'wet').aquaplane);
console.log('OK: thermal brake model, aquaplaning and workshop upgrades.');
