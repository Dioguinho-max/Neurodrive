const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const THREE = require('../vendor/three.min.js');
let scene, camera, clock=0;
class Renderer {
  constructor() { this.shadowMap = {}; }
  setPixelRatio() {}
  setSize() {}
  render(value, view) { scene = value; camera = view; }
  dispose() {}
}
const host = { THREE: { ...THREE, WebGLRenderer: Renderer }, devicePixelRatio: 1, performance:{now:()=>clock} };
const document = { createElement: () => ({ getContext: () => null }) };
for (const file of ['neuro-pista-track.js', 'neurodrive-race-engine.js', 'neuro-pista-3d.js']) {
  new Function('window', 'document', fs.readFileSync(path.join(__dirname, '..', file), 'utf8'))(host, document);
}
const elements = Object.fromEntries(['track-3d', 'camera', 'rotate', 'zoom-in', 'zoom-out', 'camera-reset'].map((id) =>
  [id, { value: 'chase', clientWidth: 1280, clientHeight: 720, addEventListener() {}, removeEventListener() {} }]));
const renderer = host.createNeuroTrack3D((id) => elements[id], { speedEffects: true });
const race = host.createNeuroRace(host.NeuroTrack);
const player = race.cars[0];
player.skin = { color: '#d83d52', accent: '#fff1dc' };
renderer.update(race.cars, player, false);
const models = scene.children.filter((object) => object.isGroup && object.children.some(part=>part.userData.wheelPivot));
assert.equal(models[0].children[0].material.color.getHexString(), 'd83d52');
assert.equal(models[0].children[3].visible, true);
assert.equal(models[0].children[3].material.color.getHexString(), 'fff1dc');
for(const model of models){
  const [body,,,stripe]=model.children;
  body.geometry.computeBoundingBox();
  const top=body.position.y+body.geometry.boundingBox.max.y;
  assert(stripe.visible && stripe.position.y>top && stripe.position.y-top<.05);
}
assert.equal(models[1].children[0].material.color.getHexString(), race.cars[1].skin.color.slice(1));
player.skin.customization={number:42,rim:'#aa2244',decal:'apex'};
renderer.update(race.cars,player,false);
const rims=group=>{const parts=[];group.traverse(p=>{if(p.userData.rimColor)parts.push(p)});return parts;};
assert(rims(models[0]).length>0);
assert(rims(models[0]).every(p=>p.material.color.getHexString()==='aa2244'));
assert(rims(models[1]).every(p=>p.material.color.getHexString()==='c5ced8'),'Customization must not leak to opponents');
const catalog = require('../../server/catalog.cjs');
assert.equal(new Set(catalog.map((skin) => skin.id)).size, catalog.length);
for (const skin of catalog) {
  player.skin = skin;
  renderer.update(race.cars, player, false);
  const paint = models[0].children[0].material;
  assert.equal(paint.color.getHexString(), skin.color.slice(1), skin.name);
  assert.equal(models[0].children[3].material.color.getHexString(), skin.accent.slice(1), skin.name);
  assert.equal(paint.roughness, skin.finish === 'matte' ? 0.82 : skin.finish === 'metallic' ? 0.27 : 0.4);
}
player.skin = catalog.find((skin) => skin.finish === 'matte');
renderer.setQuality('ultra');
renderer.update(race.cars, player, false);
assert.equal(models[0].children[0].material.clearcoat, 0.08, 'Pintura fosca permanece fosca em ultra');
player.skin = null;
renderer.update(race.cars, player, false);
assert.equal(models[0].children[0].material.color.getHexString(), '48e6a4');
assert.equal(models[0].children[3].visible, true);
assert.equal(models[0].children[3].material.color.getHexString(), '163d33');
const lowSpeedFov = camera.fov;
player.speed = player.maxSpeed;
for (let i = 0; i < 60; i++) { clock+=1000/60; renderer.update(race.cars, player, false); }
assert(camera.fov > lowSpeedFov + 15, 'Campo de visão deve aumentar em alta velocidade');
assert(camera.position.y > host.NeuroTrack.heightAt(camera.position.x, camera.position.z), 'Câmera deve permanecer acima do terreno');
const beforeBrake = camera.position.clone();
const beforeBrakeRotation = camera.quaternion.clone();
const groundedPosition = models[0].position.clone();
for (const pedal of [-1, 0, -1, 1]) {
  player.activations[2][1] = pedal;
  renderer.update(race.cars, player, false);
  assert(camera.position.distanceTo(beforeBrake) < 1e-8, 'Acionar ou soltar freio não desloca a câmera instantaneamente');
  assert(camera.quaternion.angleTo(beforeBrakeRotation) < 1e-6, 'Freio não dá solavanco no enquadramento');
  assert(models[0].position.distanceTo(groundedPosition) < 1e-8, 'Carro continua apoiado no terreno');
}
const preview = renderer.createPreview({ clientWidth: 700, clientHeight: 330 });
preview.setSkin(catalog.find((skin) => skin.id === 'rubi'));
const previewModel = scene.children.find((object) => object.isGroup && object.children.some(part=>part.userData.wheelPivot));
assert.equal(previewModel.children[0].material.color.getHexString(), 'd83d52');
assert.equal(models[0].children[0].material.color.getHexString(), '48e6a4', 'Experimentar não equipa a pintura');
assert(previewModel.children[0].geometry !== models[0].children[0].geometry, 'Geometria da vitrine pode ser descartada sem afetar a corrida');
assert.deepEqual([...previewModel.children[0].geometry.attributes.position.array], [...models[0].children[0].geometry.attributes.position.array]);
const pivot=previewModel.children.find(p=>p.userData.wheelPivot);
const center=pivot.position.y+previewModel.position.y;
const casting = () => rims(pivot).find(p => p.userData.wheelFace);
const original = casting().geometry;
assert.equal(original.name, 'stock');
const disc = pivot.children.find(p => p.geometry?.parameters?.radiusTop === .82);
assert(Math.abs(casting().position.z) > Math.abs(disc.position.z) + disc.geometry.parameters.height/2);
const validate = require('../../server/customization.cjs');
const designs = new Set([original]);
for (const wheels of ['split','mesh','star','turbine','fork']) {
  const customization = validate({number:23, rim:'#ffd254', decal:'pulso', wheels});
  preview.setSkin({...catalog[0],customization});
  assert.equal(casting().geometry.name,wheels);
  assert.equal(casting().material.color.getHexString(),'ffd254');
  assert(rims(previewModel).filter(p => p.userData.wheelFace).every(p => p.geometry === casting().geometry));
  designs.add(casting().geometry);
}
assert.equal(designs.size,6);
preview.setSkin({...catalog[0],customization:{wheels:'mesh',spoiler:'gt',suspension:'low',skirts:'sport',bumper:'race'}});
assert.equal(casting().geometry.name,'mesh');
assert(previewModel.position.y<0 && previewModel.children[5].position.y>6);
assert(Math.abs(pivot.position.y+previewModel.position.y-center)<1e-6);
assert(previewModel.children[6].scale.x>1);
assert(previewModel.children.find(p=>p.userData.skirt).scale.z>1);
preview.setSkin(catalog[0]);
assert.equal(casting().geometry,original);
assert.equal(previewModel.position.y,0);
assert.equal(previewModel.children[5].position.y,5);
const initialCamera = camera.position.clone();
preview.rotate(0.5, 0.2);
assert(camera.position.distanceTo(initialCamera) > 1);
preview.setSkin(catalog.find((skin) => skin.finish === 'matte'));
assert.equal(previewModel.children[0].material.roughness, 0.82);
preview.reset(); preview.dispose();
player.speed = 0;
player.pitState = 'service'; player.pitTimer = 240;
renderer.update(race.cars, player, false);
const crew = models[0].children.find(part => part.userData.pitCrew);
assert(crew?.visible, 'Mecânicos aparecem durante o atendimento');
assert.equal(crew.children.filter(part => part.userData.tyreAssistant).length, 4, 'Um auxiliar entrega cada roda');
assert.equal(crew.children.filter(part => part.userData.deliveryWheel && part.visible).length, 4, 'Rodas entregues durante a troca');
assert(models[0].position.y > groundedPosition.y + .8, 'Macaco levanta o carro');
const wheels = models[0].children.filter(part => part.userData.wheelPivot);
assert.equal(wheels.length, 4);
for (const pivot of wheels) {
  assert.equal(pivot.children[0].geometry.parameters.radiusTop, 1.65);
  assert.equal(pivot.children[0].visible, false, 'Pneu sai durante a troca');
}
player.pitState = 'exit'; player.pitTimer = 0;
renderer.update(race.cars, player, false);
assert.equal(crew.visible, false);
assert(Math.abs(models[0].position.y - groundedPosition.y) < 1e-8);
assert(wheels.every(pivot => pivot.children[0].visible && Math.abs(pivot.position.z) === 4));
renderer.update(race.cars, player, false);
const realCars=race.cars.length;
renderer.setGhost({x:player.x+5,y:player.y,angle:player.angle});
renderer.update(race.cars,player,false);
const ghostModel=scene.children.find(o=>o.isGroup&&o.children.some(p=>p.material?.opacity===.28));
assert(ghostModel?.visible,'Ghost is rendered separately');
assert.equal(race.cars.length,realCars,'Ghost cannot collide or enter standings');
renderer.setGhost(null);assert.equal(ghostModel.visible,false);
renderer.dispose();
console.log('OK: pintura e faixas no jogador, IA inalterada e retorno à pintura padrão.');
