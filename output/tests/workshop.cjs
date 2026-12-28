'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{once}=require('node:events');
const api={};for(const file of ['neuro-pista-track.js','neurodrive-tuning.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync(path.join(__dirname,'..',file),'utf8'))(api);
const workshop=require('../../server/workshop.cjs'),economy=require('../../server/economy.cjs');
assert.throws(()=>workshop.select({}, {part:'turbo',price:0},500),e=>e.status===409);
assert.throws(()=>workshop.select({}, {part:'__proto__'},5000),e=>e.status===400);
for(const part of workshop.parts.filter(p=>p.price&&(p.category==='handling'||p.slot.startsWith('rally')))){
 assert.throws(()=>workshop.select({}, {part:part.id},part.price-1),e=>e.status===409);
 const purchase=workshop.select({}, {part:part.id},part.price);
 assert.equal(purchase.price,part.price);
 assert.equal(purchase.workshop.equipped[part.slot],part.id);
 const reset=workshop.select(purchase.workshop,{part:workshop.defaults[part.slot]},0);
 assert.equal(workshop.select(reset.workshop,{part:part.id},0).price,0);
}
const bought=workshop.select({}, {part:'turbo'},1000);assert.equal(bought.price,900);
assert.equal(workshop.select(bought.workshop,{part:'turbo'},0).price,0);
const swapped=workshop.select(bought.workshop,{part:'supercharger'},1000);
assert.equal(swapped.workshop.equipped.induction,'supercharger');assert(swapped.workshop.owned.includes('turbo'));
new Function('window',fs.readFileSync(path.join(__dirname,'..','neurodrive-dyno.js'),'utf8'))(api);
const sweep=api.NeuroDyno.sweep;
function pull(parts,manual=false){
 const run=api.createNeuroDynoRun(parts,manual);
 for(let i=0;i<3600;i++){
   if(manual&&run.car.limiter)run.shift(1);
   run.step(1);if(run.firstCutSeconds!==null)break;
 }
 assert.equal(run.car.gear,6);
 assert(run.car.limiter&&run.seconds<60);
 const first=run.firstCutSeconds;
 assert.equal(first,run.seconds);
 const peaks=new Set();
 for(let i=0;i<3700;i++){run.step(1);peaks.add(run.car.rpm);}
 assert(peaks.has(8000)&&peaks.has(7880));
 run.step(0);assert(!run.car.limiter);
 for(let i=0;i<60;i++)run.step(0);
 assert(run.car.rpm<7800);
 for(let i=0;i<200;i++)run.step(1);
 assert(run.car.limiter&&run.firstCutSeconds===first);
 run.step(0,1);assert(!run.car.limiter);
 return first;
}
assert(pull({induction:'turbo'})<pull({}));
pull({},true);
const manual=api.createNeuroDynoRun({},true);
for(let i=0;i<60;i++)manual.step();
assert.equal(manual.seconds,0);
assert.equal(manual.car.rpm,900);
for(let i=0;i<200;i++)manual.step(1);
const peak=manual.car.rpm;
for(let i=0;i<30;i++)manual.step(0);
assert(manual.car.rpm<peak && manual.car.throttle===0);
for(let i=0;i<30;i++)manual.step(1);
assert(manual.car.rpm>peak-100);
assert.equal(manual.car.gear,1);
assert(manual.shift(1));
assert(!manual.shift(1));
for(let i=0;i<120;i++)manual.step(1);
assert(!manual.shift(-1));
assert(!api.createNeuroDynoRun({}).shift(1));
const stock=sweep(),turbo=sweep({induction:'turbo'});
assert.deepEqual(stock,sweep({cooling:'intercooler'}));
assert.equal(stock[0].rpm,1000);
assert.equal(stock.at(-1).rpm,8000);
assert.equal(stock[40].torque,turbo[40].torque);
assert(turbo.at(-1).power>stock.at(-1).power*1.2);
assert.deepEqual(stock,sweep());
const base={speed:205,power:1};
assert.equal(workshop.spec(base,{cooling:'intercooler'}).power,1);
assert.equal(workshop.spec(base,{induction:'turbo',cooling:'intercooler'}).power,1.05);
assert.equal(workshop.spec(base,{fuel:'fuel-sport'}).power,1.04);
assert.equal(workshop.force({rpm:7000,tuning:{cam:'cam-sport'}},1),1.08);
assert.equal(workshop.force({rpm:2000,tuning:{cam:'cam-sport'}},1),1);
const straight={length:1e8,halfWidth:100,contains:()=>true,nearest:(x,y)=>({x,y:0,tx:1,ty:0,distance:Math.abs(y),progress:x})};
const results={};
for(const type of ['stock','turbo','supercharger']){
 const c=api.createNeuroRace(api.createNeuroTrack('veloz'),'normal',{tuning:{induction:type}}).cars[0];
 Object.assign(c,{x:0,y:0,angle:0,launchTicks:0});
 for(let i=0;i<6000;i++)api.predictNeuroCar(straight,c,{accelerate:true});
 results[type]=c.speed*54;
 assert(Math.abs(results[type]-(type==='turbo'?220:type==='supercharger'?213:205))<1);
}

for(const type of ['turbo','supercharger']){
 const track=api.createNeuroTrack('serra'),race=api.createNeuroRace(track,'normal',{tuning:{induction:type,ecu:'ecu-sport',exhaust:'exhaust-sport'}});
 race.cars.slice(1).forEach(c=>c.done=true);for(let i=0;i<180;i++)race.step({});
 for(let i=0;i<400;i++){const input={accelerate:true,steering:i>200?.2:0};const predicted={...race.cars[0]};api.predictNeuroCar(track,predicted,input);race.step(input);for(const key of ['x','y','speed','rpm','boost'])assert(Math.abs(predicted[key]-race.cars[0][key])<1e-8,'Tuned prediction matches '+key);}
}
const lag={rpm:7000,tuning:{induction:'turbo'}};
assert(api.NeuroTuning.force(lag,1)<1.01);
for(let i=0;i<180;i++)api.NeuroTuning.force(lag,1);
assert(lag.boost>.95);for(let i=0;i<90;i++)api.NeuroTuning.force(lag,0);assert(lag.boost<.01);
for(const mode of ['race','survival','overtake','drift','lap-challenge','drift-challenge','sprint','tournament']){
 const values=['easy','normal','hard'].map(difficulty=>economy.reward({mode,difficulty}));
 assert(values[0]>0&&values[0]<values[1]&&values[1]<values[2]);
}
(async()=>{
 let now=Date.now();const server=require('../../server/server.cjs').createApp({database:':memory:',clock:()=>now});
 server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;let cookie;
 async function request(route,body){
  const r=await fetch(base+'/api/'+route,{method:body?'POST':'GET',headers:{Origin:base,Cookie:cookie||'','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,...await r.json()};
 }
 try{
  const created=await request('register',{username:'workshop_driver',password:'Password_12345'});
  assert.equal(created.player.createdAt,now);
  assert.equal((await request('workshop',{part:'turbo'})).status,409);
  const pair=await Promise.all([request('workshop',{part:'ecu-sport'}),request('workshop',{part:'ecu-sport'})]);
  assert(pair.every(r=>r.status===200&&r.player.coins===50),'Concurrent purchases charge once');
  assert.equal((await request('workshop',{part:'ecu-stock'})).player.coins,50);
  assert.equal((await request('workshop',{part:'ecu-sport'})).player.workshop.equipped.ecu,'ecu-sport');
  assert.equal((await request('workshop',{service:'oil'})).status,409);
  assert.equal((await request('workshop',{service:'water',part:'turbo'})).status,400);
  const water=await request('workshop',{service:'water',revision:0});
  assert.equal((await request('workshop',{service:'water'})).status,409);
  assert.equal((await request('workshop',{service:'mix',revision:0})).status,409);
  assert.equal((await request('me')).player.coins,45);
  assert.equal(water.player.coins,45);assert.equal(water.player.workshop.condition.fluid,'water');
  assert.equal((await request('workshop',{part:'ecu-stock'})).player.workshop.condition.fluid,'water');
  assert.equal((await request('workshop',{service:'mix'})).player.coins,20);
  assert.equal((await request('workshop',{service:'crank'})).status,409);
  now+=1800001;const old=(await request('me')).player;assert(old.serverNow-old.createdAt>1800000);
  console.log('OK: authenticated workshop, atomic purchases, equipment switching, account timestamps, engine performance and difficulty rewards.');
 }finally{await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
