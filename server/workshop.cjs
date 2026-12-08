'use strict';
const fs=require('node:fs'),path=require('node:path'),api={};
new Function('window',fs.readFileSync(path.join(__dirname,'../output/neurodrive-tuning.js'),'utf8'))(api);
const tuning=api.NeuroTuning;
const fail=(status,message)=>Object.assign(new Error(message),{status});
function select(state,data,coins){
 const part=tuning.parts.find(p=>p.id===data?.part);
 if(!part)throw fail(400,'Peça inválida.');
 const owned=[...new Set([...(state?.owned||[]),...Object.values(tuning.defaults)])];
 const price=owned.includes(part.id)?0:part.price;
 if(price>coins)throw fail(409,'Moedas insuficientes.');
 if(!owned.includes(part.id))owned.push(part.id);
 return {price,workshop:{owned,equipped:{...tuning.normalize(state?.equipped),[part.slot]:part.id}}};
}
module.exports={...tuning,select};
