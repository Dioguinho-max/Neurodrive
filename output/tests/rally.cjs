'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api={};
for(const file of ['neuro-pista-track.js','neurodrive-rally.js','neurodrive-tuning.js','neurodrive-race-engine.js'])
  new Function('window',fs.readFileSync(path.join(__dirname,'..',file),'utf8'))(api);
const track=api.createNeuroTrack('rally'),race=api.createNeuroRace(track,'normal',{mode:'rally'});
const c=race.cars[0];
assert.equal(race.cars.length,1);
assert.equal(race.laps,1);
const heights=api.NeuroRally.crests.map(()=>0);
let ticks=0,off=0;
while(race.phase!=='finished' && ticks++<36000){
  const n=track.nearest(c.x,c.y),p=track.pointAt(n.progress+70);
  const angle=Math.atan2(p.y-c.y,p.x-c.x)-c.angle;
  api.NeuroRally.crests.forEach((s,i)=>{if(Math.abs(c.progress-s)<300)heights[i]=Math.max(heights[i],c.rally.air)});
  if(n.distance>track.widthAt(n.progress))off++;
  race.step({steering:Math.max(-1,Math.min(1,Math.atan2(Math.sin(angle),Math.cos(angle))*1.9)),accelerate:c.speed<2.1});
}
assert.equal(race.phase,'finished');
assert.equal(c.rally.penalty,0);
assert.ok(Math.abs(race.elapsed-360)<25);
assert.equal(heights.length,7);
assert.ok(heights.every(height=>height>1 && height<25));
// Synthetic touchdown on flat ground, without changing the jump speed penalty.
function touchdown(suspension,vy){
 const model={x:0,y:0,speed:2,progress:0,rally:{...api.NeuroRally.setup({suspension}),air:.01,vy}};
 const samples=[];
 for(let i=0;i<27;i++){
   api.NeuroRally.vertical({heightAt:()=>0,length:100},model);
   assert.equal(model.rally.air,0);
   samples.push(model.rally.compression);
 }
 assert(samples[0]>0 && samples[1]>samples[0] && samples[2]>samples[1]);
 assert(samples.slice(3).every((v,i)=>v>=0 && v<=samples[i+2]));
 assert.equal(samples.at(-1),0);
 return {peak:samples[2],speed:model.speed};
}
const stockLanding=touchdown(false,-.6),raisedLanding=touchdown(true,-.6);
assert(stockLanding.peak>.6 && raisedLanding.peak>stockLanding.peak);
assert(raisedLanding.speed>stockLanding.speed && touchdown(false,-.13).peak<stockLanding.peak);
const {mud,crowds}=api.NeuroRally.course(track);
function probe(point,options={},wetness=1){
  const car={...point,wetness,rally:api.NeuroRally.setup({tyres:true,suspension:true,...options}),speed:2};
  api.NeuroRally.drive(track,car);
  return car;
}
const deep=track.pointAt(mud[0].start+90,15*mud[0].side);
const dry=probe(deep,{},0),damp=probe(deep,{},.4);
assert.equal(dry.rally.surface,'dirt');
assert.equal(dry.rally.pull,0);
assert(dry.rally.grip>damp.rally.grip&&damp.rally.grip>probe(deep).rally.grip);
assert(dry.speed>damp.speed&&damp.speed>probe(deep).speed);
for(const z of mud){
 const point=track.pointAt(z.start+90,15*z.side);
 assert.equal(probe(point,{},0).rally.surface,'dirt');
 assert.equal(probe(point).rally.surface,'bog');
}
const drySide=probe(track.pointAt(mud[0].start+90,-15*mud[0].side));
assert.equal(drySide.rally.surface,'mud');
assert.equal(probe(deep).rally.surface,'bog');
assert.ok(probe(deep).speed<drySide.speed);
assert.ok(probe(deep,{suspension:false}).speed<probe(deep).speed);
assert.ok(probe(deep,{tyres:false}).rally.grip<probe(deep).rally.grip);
assert.equal(mud.length,24);
console.log('OK: dry road, gradual wet grip loss and rain-only bogs.');
const stopped=probe(crowds[0][2]);
assert.equal(stopped.rally.penalty,15);
assert.equal(stopped.speed,0);
api.NeuroRally.drive(track,stopped);
assert.equal(stopped.rally.penalty,15);
for(const s of api.NeuroRally.crests){
  const slow={speed:.85,rally:api.NeuroRally.setup()};
  for(let progress=s-140;progress<s+140;progress+=slow.speed){
    Object.assign(slow,track.pointAt(progress),{progress});
    api.NeuroRally.vertical(track,slow);
    assert.equal(slow.rally.air,0);
  }
}
console.log('Rali OK:',race.elapsed.toFixed(2),'s, 7 saltos, barro, acerto e penalidade.');

const widths=track.segments.map(p=>track.widthAt(p.start));
assert.ok(Math.min(...widths)>=36 && Math.max(...widths)>49);
for(const s of [2200,4200,6000]){
  for(const d of [-2,2]){
    const p=track.pointAt(s,track.widthAt(s)+d);
    assert.equal(track.contains(p.x,p.y),d<0);
  }
}
function corner(lever){
  const event=api.createNeuroRace(track,'normal',{mode:'rally'});
  const car=event.cars[0];
  while(event.phase==='countdown')event.step({});
  car.speed=1.8;
  for(let i=0;i<22;i++) event.step({steering:1,handbrake:lever});
  return car;
}
const regular=corner(false),slide=corner(true);
assert(regular.rally.slip===0 && slide.rally.slip>.15 && slide.speed<regular.speed);
assert(probe(deep).speed>1.99);
console.log('OK: largura variável e drift com e sem freio de mão.');

const workshop=require('../../server/workshop.cjs');
let account={};
for(const part of ['rally-tyres','rally-suspension','rally-short','turbo']){
  const purchase=workshop.select(account,{part},2000);
  assert(purchase.price>0);
  account=purchase.workshop;
  assert.equal(workshop.select(account,{part},0).price,0);
}
function straight(tuning){
  const race=api.createNeuroRace(track,'normal',{mode:'rally',tuning});
  const car=race.cars[0];
  let to100=0;
  // Standardize the road under the test car to isolate the transmission.
  for(let tick=0;tick<2400;tick++){
    Object.assign(car,track.start);
    api.predictNeuroCar(track,car,{accelerate:true});
    if(!to100 && car.speed*54>=100)to100=tick;
    assert(!car.limiter);
  }
  assert.equal(car.gear,6);
  assert.equal(Math.round(car.speed*54),195);
  return {to100,setup:car.rally};
}
const stock=straight(),prepared=straight(account.equipped);
assert(prepared.to100<stock.to100);
assert(!stock.setup.short&&!stock.setup.tyres&&!stock.setup.suspension);
assert(prepared.setup.short&&prepared.setup.tyres&&prepared.setup.suspension);
console.log('195 km/h, 0-100 ticks:',stock.to100,prepared.to100);

const driftCar=api.createNeuroRace(track,'normal',{mode:'rally'}).cars[0];
driftCar.speed=2;
for(let frame=0;frame<128;frame++){
  const previous=driftCar.rally.slip||0;
  Object.assign(driftCar,track.start);
  api.predictNeuroCar(track,driftCar,{steering:frame<28?1:-1,handbrake:frame<28});
  assert(Math.abs(driftCar.rally.slip-previous)<=.01201);
  if(frame>=28)assert(driftCar.rally.slip>=0);
  if(frame===27)assert(driftCar.rally.slip>.15);
}
assert(Math.abs(driftCar.rally.slip)<.002);
console.log('OK: amortecimento na entrada, contravolante e saída do drift.');

// Exercise both weather transitions with the actual track geometry and a headless renderer.
const THREE=require('../vendor/three.min.js');
let now=0,scene;
class Renderer{
 constructor(){this.shadowMap={};}
 setPixelRatio(){} setSize(){}
 render(s){scene=s;}
}
const document={createElement:()=>({getContext:()=>null})};
api.THREE={...THREE,WebGLRenderer:Renderer};
api.devicePixelRatio=1;
new Function('window','document','performance','Date',fs.readFileSync(path.join(__dirname,'../neuro-pista-3d.js'),'utf8'))(api,document,{now:()=>now},{now:()=>now});
const nodes={};
const view=api.createNeuroTrack3D(id=>nodes[id]??={value:'chase',clientWidth:800,clientHeight:450,addEventListener(){}},{track,racePresentation:true,quality:'performance'});
const session=api.createNeuroRace(track,'normal',{mode:'rally'}),driver=session.cars[0];
Object.assign(driver,deep,{speed:2});
function render(wetness){
 now+=800;
 driver.wetness=driver.rainIntensity=wetness;
 api.NeuroRally.drive(track,driver);
 view.update(session.cars,driver,false);
}
render(0);
const rallyWheels=[];
scene.traverse(mesh=>{if(mesh.userData.raceWheel)rallyWheels.push(mesh);});
assert(rallyWheels.length>=4);
for(const wheel of rallyWheels){
 assert.equal(wheel.geometry.name,'rally-knobby-tire');
 const p=wheel.geometry.attributes.position;
 assert(p.count>700);
 for(let i=0;i<p.count;i++)assert(Math.hypot(p.getX(i),p.getY(i))<=1.65001);
}
const signs=scene.getObjectByName('rally-mud-signs'),dust=scene.getObjectByName('rally-dirt-dust');
const road=scene.children.find(m=>m.geometry?.attributes.color && m.geometry.attributes.position.count>track.points.length*6);
const dryColors=road.geometry.attributes.color.array.slice();
assert(!signs.visible&&dust.visible);
render(1);
assert(signs.visible&&!dust.visible);
assert(dryColors.some((v,i)=>v!==road.geometry.attributes.color.array[i]));
render(0);
assert(!signs.visible&&dust.visible);
assert.deepEqual(road.geometry.attributes.color.array,dryColors);
console.log('OK: mud colors, road signs and tire dust follow weather changes.');
