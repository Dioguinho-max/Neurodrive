// Execute: node output/tests/smoke.cjs
// Usa a geometria real do Three.js; substitui apenas WebGL e DOM.
// Não substitui uma verificação visual em um navegador com GPU.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../vendor/three.min.js');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

function setup(with3D) {
  const html = read('neuro-pista.html');
  const context2D = new Proxy({}, { get: () => () => {} });
  const elements = Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map((match) => [match[1], {
    value: '0', checked: true, hidden: false, clientWidth: 680, clientHeight: 420,
    width: 680, height: 420, textContent: '', handlers: {},
    getContext: () => context2D,
    addEventListener(name, handler) { this.handlers[name] = handler; },
    setPointerCapture() {},
    setCustomValidity(message) { this.validationMessage = message; },
    reportValidity() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 680, height: 380 }; },
  }]));
  elements['np-camera'].value = 'overview';
  const root = {
    querySelector(selector) {
      assert(elements[selector.slice(1)], `Elemento ausente: ${selector}`);
      return elements[selector.slice(1)];
    },
    appendChild() {},
  };
  let lastRender;
  let frame;
  let clock = 0;
  class Renderer {
    constructor() { this.shadowMap = {}; }
    setPixelRatio() {}
    setSize() {}
    render(scene, camera) { lastRender = { scene, camera }; }
  }
  const sandbox = {
    performance: { now: () => clock },
    Date: { now: () => clock },
    document: { getElementById: () => root, createElement: () => ({ style: {}, remove() {}, getContext: () => context2D }) },
    window: { THREE: with3D ? { ...THREE, WebGLRenderer: Renderer } : undefined, devicePixelRatio: 1, addEventListener() {} },
    getComputedStyle: () => ({ color: 'rgb(100, 100, 100)' }),
    ResizeObserver: class { observe() {} },
    requestAnimationFrame(callback) { frame = callback; },
    console: { warn() {} },
  };
  vm.createContext(sandbox);
  vm.runInContext(read('neuro-pista-track.js'), sandbox);
  vm.runInContext(read('neuro-pista-3d.js'), sandbox);
  vm.runInContext(read('neuro-pista.js'), sandbox);
  return { elements, track: sandbox.window.NeuroTrack, render: () => lastRender, advance: (time) => frame(time),
    setTime: (time) => { clock = time; },
    raceRenderer: () => sandbox.window.createNeuroTrack3D((id) => elements[`np-${id}`], { track: sandbox.window.NeuroTrack, racePresentation: true }) };
}

// O pós-prova move somente a apresentação, preservando o estado autoritativo.
const ending = setup(true);
const endingRenderer = ending.raceRenderer();
const finisher = { ...ending.track.start, speed: 2, maxSpeed: 3.2, steering: 0, alive: true,
  done: false, inputs: [0, 0, 0, 0, 0], activations: [[], [], [0, 0]] };
endingRenderer.update([finisher], finisher, false);
assert.equal(ending.render().scene.children.filter((object) => object.name.startsWith('starting-grid-slot-')).length, 6);
const engineers = ending.render().scene.children.filter(object => object.userData.pitEngineer);
for (const width of [1100, 390]) {
  const canvas = ending.elements['np-track-3d'];
  const oldWidth = canvas.clientWidth;
  canvas.clientWidth = width;
  endingRenderer.setIntro(0.2);
  endingRenderer.update([finisher], finisher, false);
  const view = ending.render().camera;
  assert.equal(view.near, 10, 'Vista aérea usa maior precisão de profundidade');
  view.updateMatrixWorld(true);
  for (const point of ending.track.points) {
    const projected = new THREE.Vector3(point.x, ending.track.heightAt(point.x, point.y), point.y).project(view);
    assert(Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && projected.z < 1, 'Apresentação enquadra todo o traçado');
  }
  canvas.clientWidth = oldWidth;
}
endingRenderer.setIntro(.4);
endingRenderer.update([finisher], finisher, false);
const flybyStart = ending.render().camera.position.clone();
endingRenderer.setIntro(.65);
endingRenderer.update([finisher], finisher, false);
const flybyEnd = ending.render().camera.position;
assert(flybyEnd.distanceTo(flybyStart) > 10, 'Flyover moves along the track');
assert(flybyEnd.y > ending.track.heightAt(flybyEnd.x, flybyEnd.z) + 40, 'Flyover clears the terrain');
assert([flybyEnd.x, flybyEnd.y, flybyEnd.z].every(Number.isFinite));
for (const pitExit of [false, true]) {
  finisher.pitExit = pitExit;
  endingRenderer.setIntro(.75); endingRenderer.update([finisher], finisher, false);
  const startDistance = Math.hypot(ending.render().camera.position.x-finisher.x, ending.render().camera.position.z-finisher.y);
  endingRenderer.setIntro(.99); endingRenderer.update([finisher], finisher, false);
  const eye = ending.render().camera.position;
  assert(Math.hypot(eye.x-finisher.x,eye.z-finisher.y) < startDistance - 25, 'Final shot approaches the car');
  assert(eye.y >= ending.track.heightAt(eye.x,eye.z) + 5, 'Closeup stays above terrain');
}
finisher.pitExit = false;
endingRenderer.setIntro(null);
endingRenderer.setCockpit(true);
endingRenderer.update([finisher], finisher, false);
assert(ending.render().camera.view.enabled, 'Cockpit frames the transparent windshield');
assert(Math.hypot(ending.render().camera.position.x - finisher.x, ending.render().camera.position.z - finisher.y) < 3, 'Cockpit stays inside the car');
endingRenderer.setCockpit(false);
endingRenderer.update([finisher], finisher, false);
assert(!ending.render().camera.view.enabled, 'Normal view restores projection');
assert.equal(ending.render().camera.near, .5, 'Pilotagem restaura a visão de objetos próximos');
assert.equal(engineers.length, 12, 'Duas estações em cada um dos seis boxes');
for (let bay = 0; bay < 6; bay++) {
  const team = engineers.filter(object => object.userData.bay === bay);
  assert.equal(team.length, 2);
  assert(team[0].position.distanceTo(team[1].position) > 1, 'Estações não se sobrepõem');
}
finisher.done = true; finisher.speed = 0;
const frozenResult = JSON.stringify(finisher);
endingRenderer.update([finisher], finisher, false, finisher, true);
const visualCar = ending.render().scene.children.find((object) => object.isGroup && object.children.some(part=>part.userData.wheelPivot));
const finishPosition = visualCar.position.clone();
ending.setTime(1000);
endingRenderer.update([finisher], finisher, false, finisher, true);
assert(visualCar.position.distanceTo(finishPosition) > 1);
assert.equal(JSON.stringify(finisher), frozenResult);
ending.setTime(6000); endingRenderer.update([finisher], finisher, false, finisher, true);
const stoppedPosition = visualCar.position.clone();
ending.setTime(8000); endingRenderer.update([finisher], finisher, false, finisher, true);
assert(visualCar.position.equals(stoppedPosition));
finisher.done = false;
endingRenderer.update([finisher], finisher, false);
assert(Math.abs(visualCar.position.x - finisher.x) < 1e-6);
console.log('OK: grid de seis vagas, desaceleração visual, parada e reinício sem modificar resultados.');

// Carroceria inclina sem levantar os pneus nem alterar o estado da corrida.
finisher.bodyRoll = .08;
const suspensionSnapshot = JSON.stringify(finisher);
const restingRoll = visualCar.rotation.x;
ending.setTime(8100); endingRenderer.update([finisher], finisher, false);
const rolled = visualCar.rotation.x;
assert(rolled - restingRoll > .01);
assert(rolled - restingRoll < .08, 'Carroceria se aproxima gradualmente da inclinação, sem salto');
visualCar.updateMatrixWorld(true);
const suspensionWheels = visualCar.children.filter(part => part.userData.wheelPivot);
assert.equal(suspensionWheels.length, 4);
const struts = visualCar.children.filter(part => part.userData.suspension);
assert.equal(struts.length, 4, 'Quatro conjuntos de mola e amortecedor');
assert(struts.every(strut => strut.children.some(part => part.userData.suspensionSpring)));
for (const pivot of suspensionWheels) {
  const center = pivot.getWorldPosition(new THREE.Vector3());
  assert(Math.abs(center.y - ending.track.heightAt(center.x, center.z) - .15 - 1.65) < .2, 'Pneu permanece no terreno');
  assert(pivot.rotation.x < 0, 'Roda compensa a inclinação da carroceria');
}
assert.equal(JSON.stringify(finisher), suspensionSnapshot);
endingRenderer.update([finisher], finisher, false);
assert.equal(visualCar.rotation.x, rolled, 'Sem tempo decorrido não há animação adicional');
finisher.bodyRoll = -.08;
for (let step = 1; step <= 10; step++) { ending.setTime(8100 + step * 100); endingRenderer.update([finisher], finisher, false); }
assert(visualCar.rotation.x < rolled, 'Transferência de peso acompanha a inversão da curva');
console.log('OK: inclinação, contato dos quatro pneus, pausa e estado autoritativo preservado.');
for (let sample = 0; sample < 12; sample++) {
  const point = ending.track.offset(Math.floor(sample * ending.track.points.length / 12), sample % 2 ? ending.track.halfWidth - 5 : 0);
  Object.assign(finisher, { x: point.x, y: point.y, angle: point.angle, bodyRoll: sample % 2 ? .08 : -.08 });
  ending.setTime(10000 + sample * 100);
  endingRenderer.update([finisher], finisher, false);
  visualCar.updateMatrixWorld(true);
  for (const pivot of suspensionWheels) {
    const tire = pivot.children[0], positions = tire.geometry.attributes.position;
    let contactGap = Infinity;
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const world = new THREE.Vector3().fromBufferAttribute(positions, vertex).applyMatrix4(tire.matrixWorld);
      const gap = world.y - ending.track.heightAt(world.x, world.z) - .15;
      assert(gap > -.05, 'Banda de rodagem não atravessa o relevo');
      contactGap = Math.min(contactGap, gap);
    }
    assert(contactGap < .2, 'Pneu continua apoiado, sem flutuar');
  }
}
console.log('OK: contato dos pneus em doze trechos e bordas da pista.');

ending.elements['np-camera'].value = 'chase';
finisher.tyreCompound = 'dry';
endingRenderer.update([finisher], finisher, false);
endingRenderer.update([finisher], finisher, false);
for (const pivot of suspensionWheels) {
  const bands = pivot.children[0].children.filter(part => part.userData.tyreBand);
  assert.equal(bands.length, 2);
  assert(bands.every(band => band.material.color.getHexString() === '48db86'));
}
finisher.tyreCompound = 'wet'; finisher.pitState = 'service'; finisher.pitTimer = 264;
endingRenderer.update([finisher], finisher, false);
endingRenderer.update([finisher], finisher, false);
assert(suspensionWheels.every(pivot => !pivot.children[0].visible), 'Rodas retiradas durante o serviço');
assert(struts.every(strut => strut.visible && strut.scale.y > 0), 'Suspensão permanece visível sem a roda');
for (const pivot of suspensionWheels) {
  assert(pivot.children[0].children.filter(part => part.userData.tyreBand).every(band => band.material.color.getHexString() === '57b8ed'));
}
finisher.pitState = null;
console.log('OK: faixas dos compostos e suspensão visível durante a troca.');

// Rain spray uses a bounded pool and only emits on moving wet asphalt.
const rainView = setup(true), rainRenderer = rainView.raceRenderer();
const rainCar = { ...rainView.track.start, speed: 2, wetness: 0, alive: true, inputs: [], activations: [[], [], [0, 0]] };
rainRenderer.update([rainCar], rainCar, false);
const waterMesh = rainView.render().scene.getObjectByName('tire-water-spray');
const liveDrops = () => { let total = 0; const matrix = new THREE.Matrix4(); for (let i = 0; i < waterMesh.count; i++) { waterMesh.getMatrixAt(i, matrix); if (new THREE.Vector3().setFromMatrixScale(matrix).length() > .001) total++; } return total; };
rainView.setTime(200); rainCar.x += 2; rainRenderer.update([rainCar], rainCar, false);
assert.equal(liveDrops(), 0, 'Dry asphalt produces no water');
rainCar.wetness = 1; rainView.setTime(400); rainCar.x += 2; rainRenderer.update([rainCar], rainCar, false);
assert.equal(liveDrops(), 2, 'One discreet trail per rear tire');
rainView.setTime(1000); rainCar.speed = 0; rainRenderer.update([rainCar], rainCar, false);
assert.equal(liveDrops(), 0, 'Spray expires and stopped cars emit nothing');
rainCar.speed = 2; rainCar.offRoad = true; rainView.setTime(1200); rainCar.x += 2; rainRenderer.update([rainCar], rainCar, false);
assert.equal(liveDrops(), 0, 'Grass does not emit asphalt spray');
assert.equal(waterMesh.count, 192);
rainCar.offRoad = false; rainCar.speed = 3; rainCar.brake = 1;
rainView.setTime(1400); rainCar.x += 5; rainRenderer.update([rainCar], rainCar, false);
assert.equal(liveDrops(), 12, 'Wet heavy braking sprays from four tires');
const drySmoke = rainView.render().scene.getObjectByName('tire-dry-smoke');
const dryMarks = rainView.render().scene.getObjectByName('tire-dry-marks');
for (const mesh of [drySmoke, dryMarks]) {
  const matrix = new THREE.Matrix4(); mesh.getMatrixAt(0, matrix);
  assert.equal(new THREE.Vector3().setFromMatrixScale(matrix).length(), 0, 'Wet braking has no dry smoke or skid marks');
}
rainView.setTime(2200); rainCar.speed = 0; rainRenderer.update([rainCar], rainCar, false);
assert.equal(liveDrops(), 0, 'Heavy spray expires');
rainCar.wetness = 0; rainCar.speed = 3;
rainView.setTime(2400); rainCar.x += 5; rainRenderer.update([rainCar], rainCar, false);
const dryMatrix = new THREE.Matrix4(); dryMarks.getMatrixAt(0, dryMatrix);
assert(new THREE.Vector3().setFromMatrixScale(dryMatrix).length() > 0, 'Dry braking retains skid marks');
assert.equal(liveDrops(), 0, 'Dry braking emits no water');
assert.equal(waterMesh.visible, false, 'Expired spray does not submit an empty draw');
const sprayVersion = waterMesh.instanceMatrix.version;
rainCar.speed = 0;
rainView.setTime(4000); rainRenderer.update([rainCar], rainCar, false);
assert.equal(waterMesh.instanceMatrix.version, sprayVersion, 'Expired particles do not upload matrices');
assert.equal(drySmoke.visible, false, 'Smoke expires before its skid mark');
assert.equal(dryMarks.visible, true, 'Shared emission keeps the longer skid lifetime');
rainView.setTime(15000); rainRenderer.update([rainCar], rainCar, false);
assert.equal(dryMarks.visible, false, 'Skid marks eventually expire');
rainCar.speed = 2; rainCar.wetness = 1; rainCar.brake = 0; rainCar.x += 2;
rainView.setTime(15200); rainRenderer.update([rainCar], rainCar, false);
assert.equal(waterMesh.visible, true, 'New spray reactivates the reused pool');
rainRenderer.setQuality('performance');
rainCar.wetness = 0; rainCar.driftMode = true; rainCar.sliding = true;
rainCar.speed = 1.5; rainCar.brake = 0;
rainView.setTime(16000); rainCar.x += 5; rainRenderer.update([rainCar], rainCar, false);
assert.equal(dryMarks.visible, true, 'Drift leaves tire marks without braking');
assert.equal(drySmoke.visible, true, 'Performance mode retains lightweight drift smoke');
assert.equal(drySmoke.count, 48, 'Smoke stays in the fixed-size pool');
console.log('OK: subtle rain spray, drift smoke, wetness, movement, expiration and bounded particle pool.');

// Run rendering regressions without the longer neuroevolution endurance test.
if (process.argv.includes('--render-only')) process.exit(0);
const app = setup(true);
const ui = app.elements;
assert.equal(ui['np-track'].hidden, true);
assert.equal(ui['np-track-3d'].hidden, false);
const cars = app.render().scene.children.filter((object) => object.isGroup && object.children.some(part=>part.userData.wheelPivot));
assert.equal(cars.length, 40);
assert(cars.every((car) => car.children.filter((part) => part.userData.wheelPivot).length === 4));
assert(!app.render().scene.children.some((object) => object.geometry?.type === 'RingGeometry'));
assert(Number.isFinite(cars[0].position.y));
function checkWheels() {
  for (const car of cars) {
    car.updateMatrixWorld(true);
    for (const pivot of car.children.filter((part) => part.userData.wheelPivot)) {
      const tire = pivot.children[0], positions = tire.geometry.attributes.position;
      let contactGap = Infinity;
      for (let vertex = 0; vertex < positions.count; vertex++) {
        const point = new THREE.Vector3().fromBufferAttribute(positions, vertex).applyMatrix4(tire.matrixWorld);
        const gap = point.y - app.track.heightAt(point.x, point.z) - .15;
        assert(gap > -.05, 'Tire must not cross the terrain');
        contactGap = Math.min(contactGap, gap);
      }
      assert(contactGap < .2, 'Tire must remain on the ground');
    }
  }
}
checkWheels();
const heights = app.track.points.map((point) => app.track.heightAt(point.x, point.y));
assert(Math.max(...heights) - Math.min(...heights) > 20);
assert(cars[0].rotation.toArray().slice(0, 3).every(Number.isFinite));

ui['np-play'].onclick();
for (let i = 1; i <= 90; i++) app.advance(i * 17);
assert(cars.some((car) => car.position.z !== app.track.start.y));
checkWheels();
assert(cars.some((car) => car.children.some((part) => part.isGroup && Math.abs(part.children[0].rotation.z) > 0.01)));
ui['np-play'].onclick();
assert.equal(ui['np-inspect'].hidden, false);
assert.equal((ui['np-terms'].innerHTML.match(/<tr>/g) || []).length, 7);
ui['np-play'].onclick();
ui['np-network'].onclick({ clientX: 340, clientY: 170 });
assert.equal(ui['np-neuron'].value, '2');
assert.equal(ui['np-inspect'].hidden, false);
assert(ui['np-sum'].textContent.includes('tanh'));
for (let neuron = 0; neuron < 8; neuron++) {
  ui['np-neuron'].value = String(neuron);
  ui['np-neuron'].onchange();
  assert(!ui['np-sum'].textContent.includes('NaN'));
  assert.equal((ui['np-terms'].innerHTML.match(/<tr>/g) || []).length, 7);
}
assert(Number.isFinite(ui['np-steering-meter'].value));
assert(Number.isFinite(ui['np-pedal-meter'].value));

const before = app.render().camera.position.clone();
ui['np-rotate'].onclick();
assert(!before.equals(app.render().camera.position));
ui['np-camera'].value = 'follow';
ui['np-camera'].onchange();
assert(app.render().camera.position.toArray().every(Number.isFinite));
ui['np-sensors'].checked = false;
ui['np-sensors'].onchange();
assert.equal(app.render().scene.children.find((object) => object.isLineSegments).visible, false);
ui['np-camera-reset'].onclick();
assert.equal(ui['np-camera'].value, 'overview');
ui['np-track-3d'].handlers.pointerdown({ clientX: 10, clientY: 10, pointerId: 1 });
ui['np-track-3d'].handlers.pointermove({ clientX: 80, clientY: 30, pointerId: 1 });
ui['np-track-3d'].handlers.pointerup({ pointerId: 1, pointerType: 'mouse' });
ui['np-track-3d'].handlers.wheel({ deltaY: -100, preventDefault() {} });
assert(app.render().camera.position.toArray().every(Number.isFinite));

const fallback = setup(false);
assert(fallback.elements['np-3d-status'].textContent.includes('2D'));
fallback.elements['np-step'].onclick();
assert(fallback.elements['np-announce'].textContent.includes('Passo 1'));
console.log('OK: 40 modelos, movimento, pausa, inspeção, câmeras, sensores e fallback 2D.');
if (process.argv.includes('--ui-only')) process.exit(0);

// O traçado é maior que o oval original e os sensores usam a mesma geometria.
assert(app.track.length > 3000);
assert(app.track.points.every((point) => app.track.contains(point.x, point.y, 9)));
for (let index = 0; index < app.track.points.length; index += 10) {
  const outside = app.track.offset(index, app.track.halfWidth + 8);
  assert(!app.track.contains(outside.x, outside.y));
}

for (const count of [1, 10, 100, 2]) {
  ui['np-count'].value = String(count);
  ui['np-apply-count'].onclick();
  const visible = app.render().scene.children.filter((object) => object.isGroup && object.children.some(part=>part.userData.wheelPivot) && object.visible);
  assert.equal(visible.length, count);
  assert(ui['np-stats'].textContent.includes(`/${count}`));
  // Inclui várias gerações para verificar populações menores que a elite.
  for (let step = 0; step < 400; step++) ui['np-step'].onclick();
}
ui['np-count'].value = '101';
ui['np-apply-count'].onclick();
assert(ui['np-count'].validationMessage);
assert(ui['np-stats'].textContent.includes('/2'));

ui['np-target'].value = '2';
ui['np-target'].onchange();
ui['np-camera'].value = 'chase';
ui['np-camera'].onchange();
const selectedCar = app.render().scene.children.filter((object) => object.isGroup && object.children.some(part=>part.userData.wheelPivot))[1];
const camera = app.render().camera;
const heading = new THREE.Vector3(Math.cos(-selectedCar.rotation.y), 0, Math.sin(-selectedCar.rotation.y));
assert(camera.position.clone().sub(selectedCar.position).dot(heading) < 0, 'Camera precisa estar atras do carro');
assert(camera.position.y > selectedCar.position.y);
assert(camera.position.distanceTo(selectedCar.position) < 100);
console.log(`OK: circuito de ${(app.track.length * 0.25).toFixed(0)} m, populações 1–100, seleção e terceira pessoa.`);
