const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),host={};
for(const name of ['neuro-pista-track','neurodrive-race-engine'])
 new Function('window',fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'))(host);
const race=host.createNeuroRace(host.NeuroTrack,'normal',{night:true,humans:[1,2]});
assert(race.cars.every(c=>c.night&&c.lights===2));
const [a,b,...others]=race.cars;others.forEach(c=>c.done=true);
for(let i=0;i<181;i++)race.step({});
Object.assign(a,host.NeuroTrack.pointAt(200),{speed:2.9});
Object.assign(b,host.NeuroTrack.pointAt(215),{speed:.2});
race.step({});
assert.equal(a.damage.front,2);assert.equal(b.damage.rear,2);
const next=host.createNeuroRace(host.NeuroTrack,'normal',{});
assert(next.cars.every(c=>!c.damage&&!c.night&&c.lights===0));
console.log('OK: night defaults, directional impact and clean next session.');

const T = require('../vendor/three.min.js');
const scene = new T.Scene();
const code = fs.readFileSync(path.join(__dirname, '..', 'neurodrive-night.js'), 'utf8');
new Function('window', 'document', code)(host, {getElementById: () => null});
const update = host.createNeuroLighting(T, scene, host.NeuroTrack, new T.HemisphereLight(), new T.DirectionalLight(), []);
const beam = scene.children.find(node => node.isSpotLight);
assert.equal(beam.intensity, 0);
for (const lights of [0, 1, 2, 3, 0, 3, 2, 1, 0]) {
  a.lights = lights;
  update(a, false, 0);
  const visible = [];
  scene.traverseVisible(node => { if (node.isSpotLight) visible.push(node); });
  assert.deepEqual(visible, [beam]);
  assert.equal(beam.intensity, [0, 0, 1450, 3100][lights] * .35);
  if (lights >= 2) assert.equal(beam.distance, lights === 3 ? 285 : 155);
}
console.log('OK: switching headlights keeps the visible light count stable.');
