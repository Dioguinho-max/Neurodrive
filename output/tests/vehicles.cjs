const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api={};
for(const file of ['neuro-pista-track.js','neurodrive-tuning.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync(path.join(__dirname,'..',file),'utf8'))(api);
const straight={length:1e8,halfWidth:100,contains:()=>true,nearest:(x,y)=>({x,y:0,tx:1,ty:0,distance:Math.abs(y),progress:x})};
const kits={stock:{},corner:{sportSuspension:'coilover',flywheel:'light',brakes:'vented'},fast:{gears:'long'},drift:{diff:'lsd'}};
function car(id='stock'){
 const c=api.createNeuroRace(api.createNeuroTrack('veloz'),'normal',{tuning:kits[id]}).cars[0];
 return Object.assign(c,{x:0,y:0,angle:0,driftHeading:0,launchTicks:0});
}
const results={};
for(const id of Object.keys(kits)){
 const c=car(id);
 for(let i=0;i<900;i++)api.predictNeuroCar(straight,c,{accelerate:true});
 const acceleration=c.speed;
 for(let i=0;i<5000;i++)api.predictNeuroCar(straight,c,{accelerate:true});
 results[id]={acceleration,top:c.speed*54};
 assert(c.speed*54<=api.NeuroTuning.spec(api.NeuroVehicles.balanced,kits[id]).speed+.001);
 assert(c.speed*54>api.NeuroTuning.spec(api.NeuroVehicles.balanced,kits[id]).speed-1,'Must reach intended top speed');
}
assert(results.corner.acceleration>results.fast.acceleration,'Light flywheel improves acceleration');
assert(results.fast.top>results.corner.top+9,'Long gears increase top speed');
function corner(id){const c=car(id);Object.assign(c,{speed:3.3,steering:.7,gear:6});api.predictNeuroCar(straight,c,{right:true});return c;}
assert(Math.abs(corner('corner').angle)>Math.abs(corner('fast').angle),'Track suspension holds tighter fast corners');
for(const legacy of ['agile','drift','power'])assert.equal(api.neuroVehicleId(legacy),'balanced');
const base=api.NeuroVehicles.balanced;
const combo={...kits.corner,...kits.fast,...kits.drift,induction:'turbo'};
const spec=api.NeuroTuning.spec(base,combo);
assert.equal(spec.brake,1.06);assert.equal(spec.speed,230);assert.equal(spec.rear,.82);
assert.equal(api.NeuroTuning.spec(base,combo,true).grip,1);
assert.equal(api.NeuroTuning.spec(base,combo,true).speed,220);
const follower=Object.assign(car(),{speed:3,gear:5}),leader=Object.assign(car(),{x:60,speed:3,gear:5});
assert(api.neuroDraftTarget(follower,[follower,leader])>.8);
for(const patch of [{y:35},{angle:Math.PI},{pitState:'service'},{done:true},{disconnected:true},{offRoad:true},{x:-60},{x:400}]){
 assert.equal(api.neuroDraftTarget(follower,[follower,{...leader,...patch}]),0,JSON.stringify(patch));
}
const solo={...follower},tow={...follower};
for(let i=0;i<180;i++){tow.draftTarget=1;api.predictNeuroCar(straight,tow,{accelerate:true});api.predictNeuroCar(straight,solo,{accelerate:true});}
assert(tow.speed>solo.speed,'Reduced drag increases speed gradually');
const before=tow.slipstream;tow.draftTarget=0;api.predictNeuroCar(straight,tow,{});assert(tow.slipstream<before&&tow.slipstream>0);
for(let i=0;i<30;i++)api.predictNeuroCar(straight,tow,{});assert.equal(tow.slipstream,0);
assert.equal(api.neuroVehicleId('__proto__'),'balanced');
assert.equal(api.neuroVehicleId(999),'balanced');
for(const vehicle of Object.keys(kits)){
 const track=api.createNeuroTrack('serra'),race=api.createNeuroRace(track,'normal',{tuning:kits[vehicle],transmission:'manual'});
 race.cars.slice(1).forEach(c=>c.done=true);for(let i=0;i<180;i++)race.step();
 for(let i=0;i<400;i++){
  const input={accelerate:true,steering:i>200?.25:0,shiftUp:i%100===0};
  const predicted={...race.cars[0]};api.predictNeuroCar(track,predicted,input);race.step(input);
  for(const key of ['x','y','speed','angle','gear','rpm'])assert.equal(predicted[key],race.cars[0][key],vehicle+': '+key);
 }
}
console.log('OK: workshop setups, drafting geometry, progressive gain/loss and identical prediction.',results);

function turn(tuning,brake=false){
 const c=Object.assign(car(),{speed:2.8,steering:.36,tuning});
 api.predictNeuroCar(straight,c,{right:true,brake});
 return c;
}
const plain=turn({}),quick=turn({rack:'quick-rack'});
assert(Math.abs((quick.steering-.36)/(plain.steering-.36)-1.15)<1e-6);
assert(Math.abs(plain.gripUsage/turn({antiRoll:'sport-bar'}).gripUsage-1.04)<1e-6);
const controller={brakeControl:'trail-brake'};
assert.equal(turn(controller).gripUsage,plain.gripUsage);
assert(turn(controller,true).gripUsage<turn({},true).gripUsage);
