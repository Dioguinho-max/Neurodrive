'use strict';
const decals=['neurodrive','apex','pulso','vertex','nova','none'];
module.exports = data => {
  if(!data || !Number.isInteger(data.number) || data.number<0 || data.number>99 ||
     typeof data.rim!=='string' || !/^#[0-9a-f]{6}$/i.test(data.rim) || !decals.includes(data.decal))
    throw Object.assign(new Error('Personalizacao invalida.'),{status:400});
  return {number:data.number,rim:data.rim.toLowerCase(),decal:data.decal};
};
