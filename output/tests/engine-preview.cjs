const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),THREE=require('../vendor/three.min.js');
let now=0,next=0,reduced=false;const callbacks=new Map(),host={matchMedia:()=>({matches:reduced})};
new Function('window','performance','requestAnimationFrame','cancelAnimationFrame',fs.readFileSync(path.join(__dirname,'../neurodrive-engine-preview.js'),'utf8'))(host,{now:()=>now},cb=>{callbacks.set(++next,cb);return next;},id=>callbacks.delete(id));
const model=new THREE.Group(),shape=new THREE.Shape();shape.moveTo(-8,-1.6);shape.lineTo(8,-1.6);shape.lineTo(8,1.6);shape.lineTo(-8,1.6);shape.closePath();
for(let i=0;i<4;i++)model.add(new THREE.Mesh(new THREE.BoxGeometry(16,3,7.8),new THREE.MeshStandardMaterial({color:'#48e6a4'})));
const geometry=model.children[0].geometry,preview=host.createNeuroEnginePreview(THREE,model,shape,()=>{});
const bay=model.getObjectByName('workshop-engine-bay'),part=id=>model.getObjectByName('engine-part-'+id),load={induction:'stock',ecu:'ecu-stock',exhaust:'exhaust-stock'};
function tick(ms){now+=ms;for(const [id,cb]of [...callbacks]){callbacks.delete(id);cb(now);}}
assert(!bay.visible);preview.open(true);assert(!model.children[0].visible);tick(1600);assert.equal(callbacks.size,0);
preview.set({...load,induction:'turbo'});tick(375);assert(part('stock').position.y>0);assert(!part('turbo').visible);tick(1100);assert(part('turbo').visible);assert(part('turbo').position.y>0);tick(1400);assert.equal(part('turbo').position.y,0);assert(!part('stock').visible);
preview.set({...load,induction:'supercharger'});tick(200);preview.set({...load,induction:'turbo',exhaust:'exhaust-sport'});tick(2700);
assert(part('turbo').visible);assert(!part('supercharger').visible);assert(part('exhaust-sport').visible);assert.equal(callbacks.size,0);
preview.open(false);assert(model.children[0].visible);assert(!bay.visible);assert.equal(model.children[0].geometry,geometry);
reduced=true;preview.open(true);preview.set({...load,ecu:'ecu-sport'});assert.equal(callbacks.size,0);assert(part('ecu-sport').visible);
for(const [slot,id] of [['cam','cam-sport'],['fuel','fuel-sport'],['cooling','intercooler']]){
 preview.set({[slot]:id});assert(part(id).visible);assert(preview.clonePart(id).children.length);
}
reduced=false;
preview.set(load,true);preview.set({...load,induction:'turbo'});tick(450);
preview.set({...load,induction:'turbo'});assert(part('stock').position.y>0);tick(2300);assert(part('turbo').visible);
new Function('window',fs.readFileSync(path.join(__dirname,'../neurodrive-tuning.js'),'utf8'))(host);
for(const {slot,id,price,category} of host.NeuroTuning.parts){
 if(!price||!(category==='handling'||slot.startsWith('rally')))continue;
 const stock=host.NeuroTuning.defaults[slot];
 assert(preview.clonePart(id).children.length);
 preview.focus(slot);preview.set({[slot]:id});tick(850);
 assert(part(stock).visible&&part(stock).position.z>0);
 tick(900);assert(part(id).visible&&part(id).position.z>0);
 tick(1000);assert.equal(part(id).position.z,0);
 preview.set({[slot]:stock});tick(2700);assert(part(stock).visible);
 preview.focus();assert(!part(stock).visible);
}
let disposed=0;bay.traverse(p=>{p.geometry?.addEventListener('dispose',()=>disposed++);});
preview.dispose();assert(disposed>20);assert.equal(callbacks.size,0);assert(!model.getObjectByName('workshop-engine-bay'));
console.log('OK: workshop animation ordering, rapid changes, reduced motion, source isolation and disposal.');
