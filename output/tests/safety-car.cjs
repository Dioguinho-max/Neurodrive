const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api={};for(const f of ['neuro-pista-track.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync(path.join(__dirname,'..',f),'utf8'))(api);
function auto(track,c){const near=track.nearest(c.x,c.y),p=track.pointAt(near.progress+32+Math.abs(c.speed)*13),a=Math.atan2(p.y-c.y,p.x-c.x)-c.angle;return {steering:Math.max(-1,Math.min(1,Math.atan2(Math.sin(a),Math.cos(a))*2.3)),throttle:Math.max(0,Math.min(1,(140/54-c.speed)*2.5)),braking:Math.max(0,Math.min(1,(c.speed-140/54)*3)),noReverse:true};}
for(const id of ['veloz','serra','tecnico','urbano','costa','canion']){
 const t=api.createNeuroTrack(id),r=api.createNeuroRace(t,'hard',{laps:10,safetyCar:true});
 assert.equal(r.safety.deploy(),false,'no countdown deployment');
 for(let i=0;i<2340;i++)r.step(auto(t,r.cars[0]));
 // Deterministic incident fixture, away from the start and final lap.
 r.cars.forEach((c,i)=>Object.assign(c,t.pointAt(t.length*.4-i*70),{progress:t.length*.4-i*70,speed:80/54,cooldown:0,done:false,pitState:null,pitExit:false}));
 if(id==='veloz')r.cars[5].progress-=t.length; // A lapped car must follow the physical queue, not chase a whole lap.
 assert.equal(r.safety.deploy(),true,id);assert.equal(r.safety.deploy(),false);
 const phases=new Set();let steps=0;
 for(;steps<24000&&r.safety.active;steps++){
   const heading=r.safetyCar.car.angle,speed=r.safetyCar.car.speed;
   phases.add(r.safetyCar.phase);r.step({accelerate:true,right:true});
   if(r.safety.active){assert.ok(Math.abs(Math.atan2(Math.sin(r.safetyCar.car.angle-heading),Math.cos(r.safetyCar.car.angle-heading)))<=.035001,'gradual steering '+id+' '+r.safetyCar.phase+' '+heading+' -> '+r.safetyCar.car.angle);assert.ok(Math.abs(r.safetyCar.car.speed-speed)<.2,'no instantaneous launch or stop');}
   assert.equal(r.cars.filter(c=>c.player).length,1,'identity must not change');
   for(const c of r.cars)assert.ok(Number.isFinite(c.x)&&Number.isFinite(c.speed));
 }
 assert.ok(steps<24000,'bounded neutralization '+id);
 assert.ok(phases.has('returning')&&phases.has('restart'),'complete cycle '+id+JSON.stringify([...phases]));
 assert.equal(r.safetyCar.signal,'green');assert.equal(r.safety.deploy(),false,'cooldown');
 assert.ok(r.cars.every(c=>!c.safetyControlled));assert.equal(r.cars.length,6,'SC excluded from standings');
 assert.ok(r.cars[0].recordLapInvalid,'neutralized lap cannot be competitive record');
 console.log(id,[...phases].join(' -> '),Math.round(steps/60)+'s');
}
for(const options of [{laps:1},{laps:2},{laps:10,session:'qualifying'},{laps:10,mode:'drift'},{laps:10,safetyCar:false}]){
 const t=api.createNeuroTrack('veloz'),r=api.createNeuroRace(t,'normal',options);
 for(let i=0;i<2340;i++)r.step(auto(t,r.cars[0]));
 assert.equal(r.safety.deploy(),false,'disabled session '+JSON.stringify(options));
}
console.log('Safety Car: cycle, limits, identity and records OK');

function incidentFixture(options={}){
 const t=api.createNeuroTrack('veloz'),r=api.createNeuroRace(t,'normal',{laps:5,...options});
 for(let i=0;i<2340;i++)r.step(auto(t,r.cars[0]));
 r.cars.forEach((c,i)=>Object.assign(c,t.pointAt(t.length*.4-i*65),{progress:t.length*.4-i*65,speed:0,impact:0,cooldown:0,done:false,pitState:null,pitExit:false}));
 return {t,r};
}
{
 const {r}=incidentFixture();r.cars[0].impact=1;r.step();assert.equal(r.safety.active,false,'isolated accident must not neutralize race');
 r.cars[1].impact=1;r.step();assert.equal(r.safety.active,true,'nearby second severe incident triggers SC');
 assert.equal(r.safetyCar.deployments,1);
}
{
 const {r,t}=incidentFixture();r.cars[0].progress=t.length*4.1;r.cars[0].impact=r.cars[1].impact=1;r.step();assert.equal(r.safety.active,false,'final lap protected');
}
console.log('Automatic incident gate: isolated incident ignored, pileup accepted, last lap protected');

// Real stationary multiplayer cars: no forced impacts or automatic bot recovery.
for(const count of [1,2,3]){
 const {r}=incidentFixture({online:true,humans:[1,2,3,4,5,6]});
 r.cars.forEach((c,i)=>{if(i>=count)c.done=true;});
 for(let i=0;i<120;i++)r.step({});
 assert.equal(r.safety.active,false,'short queue must not trigger');
 for(let i=0;i<65;i++)r.step({});
 assert.equal(r.safety.active,count>=3,'persistent obstruction with '+count+' cars');
}
{
 const {r}=incidentFixture({online:true,humans:[1,2,3,4,5,6]});
 for(let i=0;i<120;i++)r.step({});
 r.cars.slice(2).forEach(c=>c.done=true);r.step({});
 r.cars.slice(2).forEach(c=>c.done=false);
 for(let i=0;i<120;i++)r.step({});
 assert.equal(r.safety.active,false,'clearing the blockage resets its timer');
}
{
 const t=api.createNeuroTrack('veloz'),r=api.createNeuroRace(t,'normal',{laps:3});
 assert.equal(r.safety.deploy(true),false,'test cannot skip countdown');
 for(let i=0;i<180;i++)r.step({});
 assert.equal(r.safety.deploy(),false,'natural activation still guarded');
 assert.equal(r.safety.deploy(true),true,'test bypasses accident and initial delay');
 assert.equal(r.safety.deploy(true),false,'no duplicate activation');
}
console.log('Safety Car: persistent blockage, transient queue and manual test OK');

{
 const {r,t}=incidentFixture();assert.ok(r.safety.deploy(true));
 for(let i=0;i<12000&&!['forming','pacing'].includes(r.safetyCar.phase);i++)r.step({accelerate:true});
 assert.ok(['forming','pacing'].includes(r.safetyCar.phase));
 const car=r.cars[0],sc=r.safetyCar.car;
 // Force a nose-to-bumper approach at high speed; the SC must retain its own path.
 Object.assign(car,{x:sc.x-Math.cos(sc.angle)*26,y:sc.y-Math.sin(sc.angle)*26,angle:sc.angle,progress:sc.progress-26,speed:205/54});
 const before=sc.progress;r.step({accelerate:true});
 assert.ok(Math.hypot(car.x-sc.x,car.y-sc.y)>=32,'no overlap with Safety Car');
 assert.ok(Math.abs(sc.progress-before-sc.speed)<1e-6,'contact cannot push Safety Car');
 assert.ok(car.speed<=sc.speed,'closing speed is removed');
 // Swept guard prevents a correction/large motion from skipping across the car.
 const previous=r.cars.map(c=>({x:c.x,y:c.y}));
 previous[0]={x:sc.x-Math.cos(sc.angle)*70,y:sc.y-Math.sin(sc.angle)*70};
 car.x=sc.x+Math.cos(sc.angle)*70;car.y=sc.y+Math.sin(sc.angle)*70;
 r.safety.constrain(previous);
 assert.ok((car.x-sc.x)*Math.cos(sc.angle)+(car.y-sc.y)*Math.sin(sc.angle)<-30,'cannot tunnel through SC');
 console.log('Safety Car: close approach, no pushing and swept collision OK');
}
