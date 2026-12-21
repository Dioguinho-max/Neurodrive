'use strict';
const decals=['neurodrive','apex','pulso','vertex','nova','none'];
const choices={"spoiler":["lip","gt"],"wheels":["split","mesh","star","turbine","fork"],"skirts":["sport","race"],"bumper":["sport","race"],"suspension":["low","high"],"sound":["sport","race"]};
module.exports = data => {
  if(!data || !Number.isInteger(data.number) || data.number<0 || data.number>99 ||
     typeof data.rim!=='string' || !/^#[0-9a-f]{6}$/i.test(data.rim) || !decals.includes(data.decal))
    throw Object.assign(new Error('Personalizacao invalida.'),{status:400});
  const result={number:data.number,rim:data.rim.toLowerCase(),decal:data.decal};
  for(const [key,options] of Object.entries(choices)){
    if(data[key]===undefined || data[key]==='stock')continue;
    if(!options.includes(data[key]))throw Object.assign(new Error('Personalizacao invalida.'),{status:400});
    result[key]=data[key];
  }
  return result;
};
