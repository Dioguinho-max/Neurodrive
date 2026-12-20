const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {once}=require('node:events'),{createRequire}=require('node:module'),{WebSocket}=require('ws');
const filename=path.resolve(__dirname,'../../server/online.cjs'),mod={exports:{}};let timer,now=0,current;
new Function('require','module','__dirname','setInterval','clearInterval','performance',fs.readFileSync(filename,'utf8')+'\nmodule.exports.engine=engine;')(createRequire(filename),mod,path.dirname(filename),(fn,ms)=>{timer=()=>{now+=ms;fn();};return 1;},()=>{},{now:()=>now});
const create=mod.exports.engine.createNeuroRace;mod.exports.engine.createNeuroRace=(...args)=>(current=create(...args));
(async()=>{
 const server=http.createServer(),clients=[];let awards=0,records=0;
 const online=mod.exports.attachOnline(server,{origin:'http://test',store:{profile:async id=>({username:id,workshop:{equipped:{induction:id==='a'?'turbo':'stock'}}}),award:async()=>{awards++;},saveRecord:async()=>{records++;}}});
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening');
  async function connect(id){const ws=new WebSocket(`ws://127.0.0.1:${server.address().port}/online`,{origin:'http://test'}),queue=[];clients.push(ws);
   ws.on('message',raw=>{queue.push(JSON.parse(raw));if(queue.length>100)queue.shift();});
   const peer={send:data=>ws.send(JSON.stringify(data)),next:async test=>{for(let i=0;i<300;i++){const index=queue.findIndex(test);if(index>=0)return queue.splice(index,1)[0];await new Promise(r=>setTimeout(r,5));}throw Error('Missing '+test);}};
   await once(ws,'open');peer.send({type:'auth',ticket:online.issue(id)});await peer.next(m=>m.type==='auth');return peer;
  }
  const a=await connect('a'),b=await connect('b');
  async function advance(n){for(let i=0;i<n;i++){timer();if(i%50===0)await new Promise(r=>setImmediate(r));}}
  for(const mode of ['drag','sprint','lap-challenge','drift-challenge','survival']){
   const track=mode==='sprint'||mode==='drag'?'urbano':'serra';
   a.send({type:'create',mode,track,laps:3,weather:'rain',night:true});const lobby=await a.next(m=>m.type==='lobby'&&m.mode===mode&&!m.reset);assert.equal(lobby.mode,mode);assert.equal(lobby.weather,'dry');assert.equal(lobby.track,track);
   b.send({type:'join',code:lobby.code});await a.next(m=>m.type==='lobby'&&m.mode===mode&&m.code===lobby.code&&m.players.length===2);
   a.send({type:'ready',ready:true,vehicle:'drift'});b.send({type:'ready',ready:true});await a.next(m=>m.type==='lobby'&&m.mode===mode&&m.code===lobby.code&&m.players.every(p=>p.ready));
   a.send({type:'start'});const initial=await a.next(m=>m.type==='state'&&m.mode===mode&&m.stage==='race');assert(initial.cars.every(c=>c.night&&c.lights===2));assert.equal(initial.cars.length,mode==='survival'?6:2);if(mode==='survival'){assert.equal(initial.survival.next,45);assert.equal(initial.survival.remaining,6);}assert.equal(initial.cars[0].tuning.induction,'turbo');assert.equal(initial.cars[1].tuning.induction,'stock');assert(initial.cars.every(c=>c.sectorTiming),'Authoritative sector timing included in snapshots');
   a.send({type:'input',score:99999999,handbrake:true,lights:3});await new Promise(r=>setImmediate(r));
   if(mode==='drag'){
    await advance(181);
    for(const p of [a,b])p.send({type:'input',accelerate:true});
    await new Promise(r=>setTimeout(r,20));
    await advance(1100);
   }
   else if(mode==='sprint'){await advance(185);assert.equal(current.cars[0].lights,3);assert.equal(current.cars[1].lights,2);current.cars.filter(c=>c.player).forEach((c,i)=>Object.assign(c,{done:true,finishTime:50+i,place:i+1}));await advance(6);}
   else await advance(mode==='survival'?10200:7390);
   await advance(8);const result=await a.next(m=>m.type==='state'&&m.mode===mode&&m.phase==='finished'&&m.cars.every(c=>!c.rewardPending));assert.equal(result.sessionStandings.length,2);if(mode==='survival'){assert.equal(result.cars.filter(c=>c.eliminated).length,5);assert.equal(result.survival.remaining,1);assert.equal(awards,2);assert.equal(records,0);}assert(result.cars.every(c=>!c.rewardPending));
   if(mode==='drag'){
    assert(result.cars.every(c=>c.progress===1608&&c.finishTime>0&&c.reaction!=null));
    assert.equal(result.cars[0].place,1);
   }
   if(mode==='drift-challenge')assert(result.cars.every(c=>c.challengeScore===0),'Forged scores ignored');
   b.send({type:'rematch',track:'serra'});await b.next(m=>m.type==='error');
   a.send({type:'rematch',track:'serra'});const rematch=await a.next(m=>m.type==='lobby'&&m.mode===mode&&m.reset);assert.equal(rematch.code,lobby.code);assert.deepEqual(rematch.sessionStandings,result.sessionStandings);assert(rematch.players.every(p=>!p.ready));
   a.send({type:'leave'});b.send({type:'leave'});await a.next(m=>m.type==='left');await b.next(m=>m.type==='left');
  }
  let completedCircuits=0;
  for(const circuit of ['urbano','costa','canion']){
  a.send({type:'create',mode:'race',track:circuit,laps:1});const urban=await a.next(m=>m.type==='lobby'&&m.mode==='race'&&m.track===circuit);
  b.send({type:'join',code:urban.code});await a.next(m=>m.type==='lobby'&&m.code===urban.code&&m.players.length===2);
  a.send({type:'ready',ready:true});b.send({type:'ready',ready:true});await a.next(m=>m.type==='lobby'&&m.code===urban.code&&m.players.every(p=>p.ready));
  a.send({type:'start'});await a.next(m=>m.type==='state'&&m.stage==='qualifying');
  current.endQualifying();await advance(610);await a.next(m=>m.type==='state'&&m.stage==='race'&&m.mode==='race');
  current.cars.forEach((c,i)=>Object.assign(c,{done:true,finishTime:50+i,place:i+1}));await advance(185);
  const finished=await a.next(m=>m.type==='state'&&m.mode==='race'&&m.phase==='finished');assert(finished.cars.filter(c=>c.player).every(c=>!c.rewardPending));
  a.send({type:'rematch',track:circuit});await a.next(m=>m.type==='lobby'&&m.mode==='race'&&m.reset&&m.track===circuit);
  assert.equal(awards,2+(++completedCircuits)*2,'Official circuits grant rewards to both players');assert.equal(records,0);
  a.send({type:'leave'});b.send({type:'leave'});await a.next(m=>m.type==='left');await b.next(m=>m.type==='left');
  }
  console.log('OK: real WebSocket challenges, two players, fixed rules, server scores, no coin/record farming and owner-only rematch retaining standings.');
 }finally{clients.forEach(ws=>ws.terminate());online.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
