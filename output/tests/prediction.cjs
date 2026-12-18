const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = {};
for (const file of ['neuro-pista-track.js', 'neurodrive-race-engine.js', 'neurodrive-prediction.js']) {
  new Function('window', fs.readFileSync(path.join(__dirname, '..', file), 'utf8'))(api);
}
for (const analog of [false, true]) for (const manual of [false, true]) {
  const track = api.createNeuroTrack('serra');
  const race = api.createNeuroRace(track, 'normal', { transmission: manual ? 'manual' : 'auto' });
  race.cars.slice(1).forEach((car) => { car.done = true; });
  for (let i = 0; i < 180; i++) race.step();
  for (let i = 0; i < 600; i++) {
    const input = { accelerate: i < 450, brake: i >= 450, right: i > 200 && i < 320, shiftUp: i === 150 || i === 300, shiftDown: i === 500 };
    if (analog) Object.assign(input, { accelerate: false, brake: false, right: false, throttle: i < 450 ? .65 : 0, braking: i >= 450 ? .4 : 0, steering: i > 200 && i < 320 ? .32 : 0 });
    const predicted = structuredClone(race.cars[0]);
    api.predictNeuroCar(track, predicted, input);
    race.step(input);
    for (const key of ['x', 'y', 'angle', 'speed', 'rpm', 'gear', 'steering', 'brake', 'bodyRoll']) {
      assert(Math.abs(predicted[key] - race.cars[0][key]) < 1e-9, `${key} must match server physics (frame ${i}, manual=${manual})`);
    }
  }
}
const track = api.createNeuroTrack('veloz');
const source = api.createNeuroRace(track).cars[0];
const predictor = api.createOnlinePrediction(track);
predictor.input({ accelerate: true }, 0);
predictor.receive(source, 'racing', 0, 120);
const start = predictor.sample(0), moved = predictor.sample(70);
assert(moved.speed > start.speed, 'Local throttle responds before another server snapshot');
assert.equal(source.speed, 0, 'Prediction must not mutate authoritative data');
predictor.input({ brake: true }, 80);
const braking = predictor.sample(130);
assert(braking.brake > 0, 'Brake responds before another snapshot');
const stopped = predictor.sample(200), later = predictor.sample(5000);
assert.equal(stopped.x, later.x, 'Stop extrapolating during a prolonged network outage');
predictor.receive({ ...source, x: source.x + 150, cooldown: 30 }, 'racing', 5100, 120);
assert.equal(predictor.sample(5100).x, source.x + 150, 'Recovery must snap without crossing the track');
predictor.receive({ ...source, done: true, speed: 0 }, 'finished', 5200, 120);
assert.equal(predictor.sample(5300).speed, 0, 'Server finish overrides prediction');
predictor.receive({ ...source, pitState: 'service', pitTimer: 240, speed: 0 }, 'racing', 5400, 120);
predictor.input({ accelerate: true, left: true }, 5400);
assert.equal(predictor.sample(5500).speed, 0, 'Piloto não acelera durante a troca');
assert.equal(predictor.sample(5500).x, source.x, 'Servidor controla o atendimento');
console.log('OK: identical driving physics, instant input, braking, no authoritative mutation, outage limit, recovery and finish.');

// Compare cached prediction with full replay, including a command change between snapshots.
const originalPredict = api.predictNeuroCar;
let cachedSteps = 0, replaySteps = 0;
api.predictNeuroCar = (...args) => { cachedSteps++; return originalPredict(...args); };
const cached = api.createOnlinePrediction(track);
cached.input({ accelerate: true }, 0);
cached.receive(source, 'racing', 0, 120);
let changed = false;
for (let now = 0; now <= 200; now += 1000 / 144) {
  if (!changed && now >= 100) { cached.input({ brake: true }, 100); changed = true; }
  const actual = cached.sample(now), replay = { ...source };
  for (let time = -60 + 1000 / 60; time <= now; time += 1000 / 60) {
    originalPredict(track, replay, time >= 100 ? { brake: true } : { accelerate: true }); replaySteps++;
  }
  for (const key of ['x','y','angle','speed','rpm','brake','gear','tyreLife'])
    assert(Math.abs(actual[key] - replay[key]) < 1e-9, `Cached prediction must match replay: ${key}`);
}
assert(cachedSteps < replaySteps / 4, 'Render frames must not replay already simulated physics');
const before = cachedSteps; cached.sample(5000); const capped = cachedSteps; cached.sample(6000);
assert.equal(cachedSteps, capped, 'No continuing work during a stalled connection');
assert(capped - before <= 1);
api.predictNeuroCar = originalPredict;
console.log(`OK: cached prediction ${cachedSteps} physics steps vs ${replaySteps} full replay steps in the same 200ms scenario.`);

for(const circuit of api.NeuroTracks)for(const mode of circuit.driftOnly?['drift']:['race','drift']){
  const track=api.createNeuroTrack(circuit.id);
  const race=api.createNeuroRace(track,'normal',{mode});
  const car=race.cars[0];
  car.speed=1.5;
  const steer=steering=>api.predictNeuroCar(track,car,{steering});
  steer(1);
  const initial=car.steering;
  steer(1);
  if(mode==='drift'){
    assert(initial>0 && car.steering-initial>initial);
  }else{
    assert.equal(initial,.034-.01*1.5/(205/54),'Classic steering on '+circuit.id);
    assert(Math.abs(car.steering-2*initial)<.0001);
  }
  const previous=car.steering;
  steer(-1);
  assert(car.steering<previous);
  for(let i=0;i<24;i++)steer(0);
  assert.equal(car.steering,0);
}
console.log('OK: classic circuit steering, progressive drift steering, countersteer and centering on all standard tracks.');
