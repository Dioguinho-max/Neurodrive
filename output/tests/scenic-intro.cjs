const assert=require('node:assert/strict'),fs=require('node:fs'),THREE=require('../vendor/three.min.js');let scene,camera;
class Renderer{constructor(){this.shadowMap={}}setPixelRatio(){}setSize(){}render(s,c){scene=s;camera=c;}}
const host={THREE:{...THREE,WebGLRenderer:Renderer},devicePixelRatio:1},document={createElement:()=>({getContext:()=>null})};
for(const f of ['neuro-pista-track.js','neurodrive-race-engine.js','neuro-pista-3d.js'])new Function('window','document',fs.readFileSync('output/'+f,'utf8'))(host,document);
for(const id of ['costa','canion']){
 const track=host.createNeuroTrack(id),race=host.createNeuroRace(track),nodes=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,{value:'chase',clientWidth:1280,clientHeight:720,addEventListener(){}});return nodes.get(id)};
 const view=host.createNeuroTrack3D(get,{track,racePresentation:true,quality:'high'});
 view.setIntro(.15);view.update(race.cars,race.cars[0],false);
 for(const p of track.points){const distance=camera.position.distanceTo(new THREE.Vector3(p.x,track.heightAt(p.x,p.y),p.y));assert(distance<scene.fog.near,'Circuit must remain clear throughout overview');assert(distance<camera.far);}
 view.setIntro(null);view.update(race.cars,race.cars[0],false);assert.equal(scene.fog.near,1700,'Gameplay atmosphere restored');
 const count=()=>{let n=0;scene.traverseVisible(o=>{if(o.isMesh)n++});return n};const high=count();view.setQuality('performance');view.update(race.cars,race.cars[0],false);assert(count()<high);
 assert(scene.getObjectByName(id==='costa'?'coast-ocean':'desert-distant-ridges').visible,'Landmark remains in performance mode');
}
console.log('OK: clear aerial overview, restored driving fog, scenic landmarks and quality reduction.');
