'use strict';
const fs=require('node:fs'),path=require('node:path'),api={};
new Function('window',fs.readFileSync(path.join(__dirname,'../output/neurodrive-tuning.js'),'utf8'))(api);
new Function('window',fs.readFileSync(path.join(__dirname,'../output/neurodrive-maintenance.js'),'utf8'))(api);
const tuning=api.NeuroTuning;
function record(state,condition,training){
 // Generated only by solo-worker or the authoritative room. Never take a client policy.
 if(training && training.updates>0 && /^[a-z0-9-]{1,40}-(easy|normal|hard)$/.test(training.key)
    && /^[a-y]{64}$/.test(training.values) && state.botPaceV1?.[training.key]===training.seed){
   state={...state,botPaceV1:{...state.botPaceV1,[training.key]:training.values}};
 }
 if(!condition)return state;
 if((state.condition?.revision||0)!==condition.revision)return state;
 return {...state,condition:{...api.NeuroMaintenance.state(condition),revision:condition.revision+1}};
}
const fail=(status,message)=>Object.assign(new Error(message),{status});
function select(state,data,coins){
 if(data?.service!==undefined){
   if(typeof data.service!=='string'||data.part!==undefined)throw fail(400,'Serviço inválido.');
   const before=api.NeuroMaintenance.state(state?.condition);
   const job=api.NeuroMaintenance.service(before,data.service);
   const fluid=data.service==='water'||data.service==='mix';
   const complete=fluid?before.fluid===data.service&&before.coolant===100:before[data.service]===100;
   if(complete)throw fail(409,'Este serviço já está em dia.');
   if(data.revision!==undefined&&data.revision!==before.revision)throw fail(409,'A manutenção mudou. Atualize a garagem.');
   if(job.price>coins)throw fail(409,'Moedas insuficientes.');
   return {price:job.price,workshop:{...state,condition:job.state}};
 }
 const part=tuning.parts.find(p=>p.id===data?.part);
 if(!part)throw fail(400,'Peça inválida.');
 const owned=[...new Set([...(state?.owned||[]),...Object.values(tuning.defaults)])];
 const price=owned.includes(part.id)?0:part.price;
 if(price>coins)throw fail(409,'Moedas insuficientes.');
 if(!owned.includes(part.id))owned.push(part.id);
 return {price,workshop:{...state,owned,equipped:{...tuning.normalize(state?.equipped),[part.slot]:part.id}}};
}
module.exports={...tuning,select,record};
