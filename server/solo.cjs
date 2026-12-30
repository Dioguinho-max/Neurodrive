'use strict';
const crypto=require('node:crypto'),path=require('node:path'),{Worker}=require('node:worker_threads');
const fail=(status,message)=>Object.assign(new Error(message),{status});
module.exports=function createSolo(store,clock=Date.now){
 const sessions=new Map();let busy=0;
 return {
 start(id,data,profile){
  if(!data||!['race','survival','overtake','defense'].includes(data.mode)||!['easy','normal','hard'].includes(data.difficulty)
   ||!['serra','veloz','tecnico','urbano','costa','canion','boreal'].includes(data.track)
   ||data.vehicle!=='balanced'||!['dry','rain','changing'].includes(data.weather)
   ||![1,3,5,10,20,50].includes(data.laps))throw fail(400,'Configuração inválida.');
  for(const [key,s]of sessions)if(clock()-s.at>7200000)sessions.delete(key);
  if(sessions.size>=256&&!sessions.has(String(id)))throw fail(503,'Tente novamente mais tarde.');
  const tuning=require('./workshop.cjs').normalize(profile?.workshop?.equipped);
  const supplied=require('./workshop.cjs').normalize(data.tuning);
  if(JSON.stringify(tuning)!==JSON.stringify(supplied))throw fail(409,'A oficina mudou. Atualize sua conta antes de iniciar.');
  const config={maintenance:data.mode==='race'?(profile?.workshop?.condition||{}):null,mode:data.mode,track:data.track,difficulty:data.difficulty,laps:data.laps,vehicle:data.vehicle,
   weather:data.mode==='survival'?'dry':data.weather,tuning,transmission:data.transmission==='manual'?'manual':'automatic',
   grid:Array.isArray(data.grid)?[...new Set(data.grid.filter(n=>Number.isInteger(n)&&n>=1&&n<=6))]:[]};
  // Only the server profile can seed the authoritative replay.
  config.botBuildSeed=Number.isInteger(data.botBuildSeed) ? data.botBuildSeed >>> 0 : 0;
  config.botSeed=profile?.workshop?.botPaceV1?.[config.track+'-'+config.difficulty];
  const attempt={token:crypto.randomBytes(24).toString('hex'),at:clock(),config};
  sessions.set(String(id),attempt);return {ticket:attempt.token};
 },
 submit(id,data){
  const s=sessions.get(String(id));if(!s||s.token!==data?.ticket||clock()-s.at>7200000)throw fail(409,'Tentativa expirada.');
  if(s.result)return s.result;
  if(!s.pending){s.failure=null;this.finish(id,data).catch(error=>{s.failure={status:error.status||500,message:error.status?error.message:'Falha ao salvar. Tente novamente.'};});}
  return {pending:true};
 },
 result(id,data){
  const s=sessions.get(String(id));if(!s||s.token!==data?.ticket||clock()-s.at>7200000)throw fail(409,'Tentativa expirada.');
  if(s.failure)throw fail(s.failure.status,s.failure.message);
  return s.result||{pending:true};
 },
 async finish(id,data){
  const s=sessions.get(String(id));
  if(!s||s.token!==data?.ticket||clock()-s.at>7200000)throw fail(409,'Tentativa expirada. Inicie outra disputa.');
  if(s.result)return s.result;
  if(s.pending)throw fail(409,'A recompensa está sendo validada.');
  if(busy>=2)throw fail(503,'Validação ocupada. Tente novamente.');
  if(typeof data.frames!=='string'||data.frames.length>1440000||!/^[A-Za-z0-9+/]*={0,2}$/.test(data.frames))throw fail(400,'Comandos inválidos.');
  const bytes=Buffer.from(data.frames,'base64'),ticks=bytes.length/5;
  if(!Number.isInteger(ticks)||ticks<181||ticks>216000||ticks/60>(clock()-s.at)/1000+5)throw fail(400,'Duração inválida.');
  if(!s.validated&&(s.attempts||0)>=3)throw fail(409,'Tentativa inválida. Inicie outra disputa.');
  s.attempts=(s.attempts||0)+1;s.pending=true;busy++;
  try{
   const result=s.validated||await new Promise((resolve,reject)=>{
    const w=new Worker(path.join(__dirname,'solo-worker.cjs'),{workerData:{config:s.config,bytes},resourceLimits:{maxOldGenerationSizeMb:128}});
    const timeout=setTimeout(()=>{w.terminate();reject(fail(503,'Validação demorou. Tente novamente.'));},60000);
    w.once('message',r=>{clearTimeout(timeout);resolve(r);});w.once('error',()=>{clearTimeout(timeout);reject(fail(400,'Falha na validação.'));});
    w.once('exit',code=>{clearTimeout(timeout);if(code!==0)reject(fail(400,'Validação interrompida.'));});
   });
   if(result.error)throw fail(400,'A disputa não foi concluída com comandos válidos.');
   if(clock()-s.at>7200000)throw fail(409,'Tentativa expirada.');
   // A storage retry must use the same verified finish, even if different inputs arrive.
   s.validated=result;
   if(result.condition&&!s.conditionSaved){
    await store.saveCondition?.(id,result.condition,result.participated&&!result.engineFailure?result.training:null);
    s.conditionSaved=true;
   }
   if(result.engineFailure)return s.result={reward:0,reason:'Abandono por falha mecânica.'};
   if(!result.participated)return s.result={reward:0,reason:'Participe ativamente para ganhar moedas.'};
   const reward=await store.award(id,'solo:'+s.token,s.config.mode==='race'?s.config.laps:1,result.place,s.config.mode,
    {...result,difficulty:s.config.difficulty,track:s.config.track,progression:s.config.mode==='race'});
   return s.result={reward};
  }finally{s.pending=false;busy--;}
 }
 };
};
