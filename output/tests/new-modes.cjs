const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const host={},store=new Map(),storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
for(const name of ['neuro-pista-track','neurodrive-tuning','neurodrive-race-engine','neurodrive-journey'])
 new Function('window','localStorage',fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'))(host,storage);
const track=host.createNeuroTrack('urbano');
function run(early,manual){
 const race=host.createNeuroRace(track,'normal',{mode:'drag',laps:1,transmission:manual?'manual':'automatic'});
 const car=race.cars[0];
 for(let i=0;i<180;i++)race.step({accelerate:early});
 assert.equal(car.progress,0);
 for(let i=0;i<2701&&race.phase!=='finished';i++){
  race.step({accelerate:true,shiftUp:manual&&car.rpm>7350&&!car.shiftTicks});
 }
 assert.equal(race.phase,'finished');
 assert.equal(car.progress,1608);
 assert.equal(car.x,798);
 assert(car.trapSpeed>100);
 assert(!car.drivingReview);
 assert.match(host.neuroDragLabel(car,Infinity),/km\/h/);
 assert(car.finishTime<30);
 assert.equal(race.requestPit(1),false);
 if(manual)assert(car.perfectShifts>2);
 return car;
}
const clean=run(false,false),early=run(true,false),manual=run(false,true);
assert(clean.reaction<.02&&early.reaction>=.5);
assert(early.finishTime>clean.finishTime+.43);
const race=host.createNeuroRace(track,'normal',{endurance:true,laps:20});
for(let i=0;i<181;i++)race.step({});
const car=race.cars[0];car.progress=track.length*10;
race.step({});assert(car.night&&car.darkness>.99&&car.lights===2);
car.progress=track.length*19;
race.step({});assert(!car.night&&car.darkness<.05&&car.lights===0);
const journey=host.NeuroJourney;
assert.deepEqual(journey.start().tuning,{});
const rookie=journey.start();
Object.assign(rookie.profile,{graphic:'bolt',haircut:'curl',hairColor:'#211403',skinTone:'#a26d49',eyes:'#665544',wear:'face'});
journey.finish(rookie,{place:6,finishTime:11});
function reloadJourney(){
 new Function('window','localStorage',fs.readFileSync(path.join(__dirname,'../neurodrive-journey.js'),'utf8'))(host,storage);
 return host.NeuroJourney.start().profile;
}
assert.deepEqual(reloadJourney(),rookie.profile);
const first=journey.start();journey.finish(first,{place:6,finishTime:10});
assert.equal(journey.start().profile.stage,0);
for(let i=0;i<7;i++){
 const entry=journey.start();assert.equal(entry.profile.stage,i);
 journey.finish(entry,{place:1,finishTime:10});
 journey.finish(entry,{place:1,finishTime:10});
}
assert.equal(journey.start().profile.season,2);
assert.equal(journey.start().profile.wins,7);
host.NeuroGarage={getPlayer:()=>({username:'another'})};
assert.equal(journey.start().profile.rep,0);
host.NeuroGarage.getPlayer=()=>({username:'another',nickname:'Ana',number:32,driverDesign:{suit:'#ff0000'}});
const entry=journey.start();
assert.equal(entry.profile.name,'Ana');
assert.equal(entry.profile.number,32);
assert.equal(entry.profile.suit,'#ff0000');
journey.finish(entry,{place:1,finishTime:100});
assert.equal(reloadJourney().stage,1);
assert.equal(reloadJourney().suit,'#ff0000');
console.log('OK: 402 m, reaction, jump start, shifts, endurance and career progression.');
