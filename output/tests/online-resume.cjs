'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events'),{createRequire}=require('node:module'),{WebSocket}=require('ws'),{DatabaseSync}=require('node:sqlite');
const filename=path.resolve(__dirname,'../../server/online.cjs'),mod={exports:{}};
let tick,clock=0,current;
new Function('require','module','__dirname','setInterval','clearInterval','performance',fs.readFileSync(filename,'utf8')+'\nmodule.exports.engine=engine;')(createRequire(filename),mod,path.dirname(filename),(fn,ms)=>{tick=()=>{clock+=ms;fn()};return 1},()=>{},{now:()=>clock});
const create=mod.exports.engine.createNeuroRace;mod.exports.engine.createNeuroRace=(...args)=>(current=create(...args));
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE inventory(player_id TEXT,skin TEXT,PRIMARY KEY(player_id,skin));');
const saved=require('../../server/championship.cjs').local(db);
const store={...saved,profile:async id=>({username:id,equipped:'original'}),award:async()=>0};
let server,online;const clients=[];
async function boot(){server=http.createServer();online=mod.exports.attachOnline(server,{origin:'http://test',store});server.listen(0,'127.0.0.1');await once(server,'listening');}
async function close(){clients.splice(0).forEach(ws=>ws.terminate());online.close();await new Promise(r=>server.close(r));}
async function connect(id){
 const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/online',{origin:'http://test'}),queue=[];clients.push(ws);ws.on('message',raw=>queue.push(JSON.parse(raw)));
 const peer={send:data=>ws.send(JSON.stringify(data)),async next(test){for(let i=0;i<300;i++){const index=queue.findIndex(test);if(index>=0)return queue.splice(index,1)[0];await new Promise(r=>setTimeout(r,5))}throw Error('Missing message '+test)}};
 await once(ws,'open');peer.send({type:'auth',ticket:online.issue(id)});await peer.next(m=>m.type==='auth');return peer;
}
async function advance(n){for(let i=0;i<n;i++){tick();if(i%15===0)await new Promise(r=>setImmediate(r));}}
(async()=>{try{
 await boot();let a=await connect('host'),b=await connect('friend');
 a.send({type:'create',mode:'championship',track:'serra',calendar:['serra','costa','boreal'],laps:1});
 let room=await a.next(m=>m.type==='lobby');assert(room.championship.saved);
 b.send({type:'join',code:room.code});await a.next(m=>m.type==='lobby'&&m.players.length===2);
 a.send({type:'ready',ready:true});b.send({type:'ready',ready:true});await a.next(m=>m.type==='lobby'&&m.players.every(p=>p.ready));
 a.send({type:'start'});await a.next(m=>m.type==='state');
 current.endQualifying();await advance(603);await a.next(m=>m.stage==='race');
 await advance(185);current.cars.forEach((c,i)=>Object.assign(c,{done:true,place:i+1,finishTime:100+i}));
 await advance(9);await a.next(m=>m.phase==='finished');
 const cup=saved.listChampionships('host')[0];assert.equal(cup.round,1);assert(cup.scored);assert.equal(cup.scores[0].points,25);
 await close();await boot();a=await connect('host');b=await connect('friend');
 b.send({type:'championships'});assert.equal((await b.next(m=>m.type==='championships')).items.length,0);
 b.send({type:'resume-championship',id:cup.id});await b.next(m=>m.type==='error');
 a.send({type:'championships'});assert.equal((await a.next(m=>m.type==='championships')).items.length,1);
 a.send({type:'resume-championship',id:cup.id});room=await a.next(m=>m.type==='lobby');
 assert.equal(room.track,'costa');assert.equal(room.championship.round,2);assert.equal(room.championship.standings[0].points,25);assert(room.championship.saved);
 const outsider=await connect('outsider');outsider.send({type:'join',code:room.code});await outsider.next(m=>m.type==='error');
 b.send({type:'join',code:room.code});await a.next(m=>m.type==='lobby'&&m.players.length===2);
 a.send({type:'ready',ready:true});b.send({type:'ready',ready:true});await a.next(m=>m.type==='lobby'&&m.players.every(p=>p.ready));a.send({type:'start'});await a.next(m=>m.type==='state');
 await close();await boot();a=await connect('host');a.send({type:'resume-championship',id:cup.id});room=await a.next(m=>m.type==='lobby');
 assert.equal(room.championship.round,2,'Interrupted round restarts without skipping');assert.equal(room.championship.standings[0].points,25,'Completed results survive');
 console.log('OK: server restart, persisted rounds/calendar/results, creator-only resume, roster lock and interrupted round recovery.');
}finally{if(server?.listening)await close();db.close();}})().catch(e=>{console.error(e);process.exitCode=1});
