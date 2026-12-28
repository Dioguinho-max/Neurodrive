'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api={};for(const file of ['neuro-pista-track.js','neurodrive-tuning.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync(path.join(__dirname,'..',file),'utf8'))(api);
(async()=>{
 let saved,lastFrames,training;
 let now=100000,awards=0,last,submitted,refresh=0;
 const service=require('../../server/solo.cjs')({saveCondition:async(id,value,learned)=>{saved=value;training=learned;},award:async(...args)=>{awards++;last=args;return 180;}},()=>now);
 const player={username:'tester',workshop:{equipped:{induction:'turbo',ecu:'ecu-stock',exhaust:'exhaust-stock'}}};
 player.workshop.botPaceV1={'veloz-hard':'q'.repeat(64)};
 const host={NeuroGarage:{getPlayer:()=>player,refresh:async()=>refresh++}};
 const fetch=async(url,options)=>{
  assert(!options.body.includes('botSeed')&&!options.body.includes('botPaceV1'));
  submitted=JSON.parse(options.body);if(submitted.frames)lastFrames=submitted.frames;
  try{const data=url.endsWith('/start')?service.start(1,submitted,player):url.endsWith('/result')?service.result(1,submitted):service.submit(1,submitted);return {ok:true,json:async()=>data};}
  catch(e){return {ok:false,json:async()=>({error:e.message})};}
 };
 new Function('window','fetch','btoa',fs.readFileSync(path.join(__dirname,'../neurodrive-solo-rewards.js'),'utf8'))(host,fetch,btoa);
 for(const mode of ['survival','overtake','defense','race']){
  const config={track:'veloz',difficulty:'hard',mode,laps:1,weather:'dry',vehicle:'balanced',tuning:player.workshop.equipped};
  const track=api.createNeuroTrack('veloz'),race=api.createNeuroRace(track,'hard',{...config,botSeed:player.workshop.botPaceV1['veloz-hard']});
  const recorder=host.createNeuroSoloReward(race,config);
  let ticks=0;
  while(race.phase!=='finished'&&ticks<15000){
   if(mode==='race'){const c=race.cars[0],n=track.nearest(c.x,c.y),p=track.pointAt(n.progress+70),angle=Math.atan2(p.y-c.y,p.x-c.x)-c.angle;race.step({steering:Math.max(-1,Math.min(1,Math.atan2(Math.sin(angle),Math.cos(angle))*1.9)),throttle:c.speed<1.5?.65:0,braking:c.speed>1.6?.4:0});}
   else race.step({accelerate:ticks<1500,steering:0});ticks++;
  }
  assert.equal(race.phase,'finished');now+=ticks/60*1000;
  if(mode==='race')assert(!training,'training must wait for the finish');
  const result=await recorder.finish();assert.equal(result.reward,180);
  if(mode==='race'){
   assert(training?.updates>0);
   assert.deepEqual(training,race.botTraining());
   assert(!('botSeed' in submitted));
  }
  assert.equal(last[5].difficulty,'hard');assert.equal(last[3],race.cars[0].place);
  assert.deepEqual(await recorder.finish(),result);assert.deepEqual(await service.finish(1,submitted),result);
  await assert.rejects(service.finish(2,submitted),/expirada/);
 }
 assert.equal(awards,4);assert.equal(refresh,4);
 // A transient write failure must not charge wear twice or change the verified result.
 let writes=0,payments=0;
 const retry=require('../../server/solo.cjs')({
  saveCondition:async()=>{writes++;},
  award:async(...args)=>{assert.equal(args[3],last[3]);if(++payments===1)throw Error('temporary');return 180;}
 },()=>now);
 const replay=retry.start(1,{mode:'race',track:'veloz',difficulty:'hard',laps:1,vehicle:'balanced',weather:'dry',tuning:player.workshop.equipped},player);
 now+=600000;
 await assert.rejects(retry.finish(1,{...replay,frames:lastFrames}),/temporary/);
 assert.equal((await retry.finish(1,{...replay,frames:Buffer.alloc(905).toString('base64')})).reward,180);
 assert.equal(writes,1);
 assert.equal(payments,2);
 assert(saved.oil<100&&saved.piston<100);
 const broken={...player,workshop:{...player.workshop,condition:{piston:0}}};
 const failure=service.start(1,{mode:'race',track:'veloz',difficulty:'normal',laps:1,vehicle:'balanced',weather:'dry',tuning:player.workshop.equipped},broken);
 const retired=await service.finish(1,{ticket:failure.ticket,frames:Buffer.alloc(181*5).toString('base64')});
 assert.equal(retired.reward,0);assert.equal(saved.piston,0);
 const config={track:'veloz',difficulty:'normal',mode:'survival',laps:1,weather:'dry',vehicle:'balanced',tuning:player.workshop.equipped};
 const session=service.start(1,config,player);
 await assert.rejects(service.finish(1,{ticket:session.ticket,frames:Buffer.alloc(905).toString('base64')}),/Duração|concluída/);
 assert.throws(()=>service.start(1,{...config,tuning:{}},player),/oficina/);
 assert.equal(awards,4,'Invalid input never awards currency');
 console.log('OK: solo client controls replay identically with tuning; difficulty and placements come from server; retries and identities are protected.');
})().catch(e=>{console.error(e);process.exitCode=1});
