const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const THREE=require('../vendor/three.min.js');
let camera,now=0;
class Renderer{constructor(){this.shadowMap={}}setPixelRatio(){}setSize(){}render(s,c){camera=c;c.updateMatrixWorld(true)}}
const host={THREE:{...THREE,WebGLRenderer:Renderer},devicePixelRatio:1,performance:{now:()=>now}};
const document={createElement:()=>({getContext:()=>null})};
for(const file of ['neuro-pista-track.js','neurodrive-race-engine.js','neuro-pista-3d.js'])new Function('window','document','performance',fs.readFileSync(path.join(__dirname,'..',file),'utf8'))(host,document,{now:()=>now});
for(const spec of host.NeuroTracks){
 const track=host.createNeuroTrack(spec.id),race=host.createNeuroRace(track),nodes=new Map(),handlers={};
 const get=id=>{if(!nodes.has(id))nodes.set(id,{value:'chase',clientWidth:800,clientHeight:450,setPointerCapture(){},addEventListener(type,fn){handlers[type]=fn}});return nodes.get(id)};
 const view=host.createNeuroTrack3D(get,{track,racePresentation:true,quality:'performance'}),car=race.cars[0];
 Object.assign(car,track.pointAt(track.length*.4),{speed:0,pitExit:false,pitState:null});
 view.update(race.cars,car,false);const initial=camera.position.clone();
 const pointer=(id,x,y=100,type='mouse')=>({pointerId:id,clientX:x,clientY:y,pointerType:type,button:0});
 handlers.pointerdown(pointer(1,0));
 for(let i=1;i<=32;i++){
   handlers.pointermove(pointer(1,i*50));
   const p=new THREE.Vector3(car.x,track.heightAt(car.x,car.y)+3,car.y).project(camera);
   assert(Math.abs(p.x)<.02&&Math.abs(p.y)<.95&&p.z<1,`${spec.id}: car must remain visible at orbit step ${i}: ${p.toArray()}`);
 }
 assert(camera.position.distanceTo(initial)<.001,'Two complete turns return to starting position');
 handlers.pointermove(pointer(1,1650));const moved=camera.position.clone();
 handlers.pointerdown(pointer(2,10));handlers.pointerup(pointer(2,10));handlers.pointermove(pointer(1,1700));
 assert(camera.position.distanceTo(moved)>1,'Another pointer cannot interrupt the active drag');
 handlers.pointerup(pointer(1,1700));handlers.dblclick({preventDefault(){}});assert(camera.position.distanceTo(initial)<.001);
 handlers.pointerdown(pointer(3,0));handlers.pointermove(pointer(3,200,140));handlers.pointercancel(pointer(3,200));
 for(const time of [100,250]){now=time;handlers.pointerdown(pointer(4,100,100,'touch'));handlers.pointerup(pointer(4,100,100,'touch'));}
 assert(camera.position.distanceTo(initial)<.001,'Double tap recenters yaw, pitch and zoom');
 car.angle+=.45;now+=16;view.update(race.cars,car,false);
 const heading=Math.atan2(car.y-camera.position.z,car.x-camera.position.x);
 assert(Math.cos(heading-car.angle)>.99999,'Classic chase camera follows turn immediately');
 get('camera-reset').onclick();assert.equal(get('camera').value,'chase');
}
console.log('OK: full 720-degree orbit, car framing on all circuits, mouse/touch recentering and pointer isolation.');
