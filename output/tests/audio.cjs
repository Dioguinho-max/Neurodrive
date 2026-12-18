const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const host = {};
for (const file of ['neuro-pista-track.js', 'neurodrive-race-engine.js']) new Function('window', read(file))(host);
const session = host.createNeuroRace(host.NeuroTrack);
const player = session.cars[0];
const startX = player.x, startY = player.y;
for (let tick = 0; tick < 100; tick++) session.step({ accelerate: true });
assert.equal(player.speed, 0);
assert.equal(player.x, startX);
assert.equal(player.y, startY);
assert.equal(player.gear, 1);
assert(player.rpm >= 7900 && player.rpm <= 8000 && player.limiter);
const launchRpm = player.rpm;
for (let tick = 0; tick < 30; tick++) session.step();
assert(launchRpm - player.rpm >= 2700 && !player.limiter);
for (let tick = 0; tick < 50; tick++) session.step({ accelerate: true });
session.step({ accelerate: true });
assert.equal(player.gear, 1, 'Giro livre na largada não deve pular marchas');
assert(player.speed > 0 && player.speed < 0.1);

session.cars.slice(1).forEach((car) => { car.done = true; });
let changes = 0;
for (let tick = 0; tick < 2000 && player.gear < 6; tick++) {
  Object.assign(player, session.pointAt(player.progress));
  const previous = { gear: player.gear, rpm: player.rpm, limiter: player.limiter };
  session.step({ accelerate: true });
  if (player.gear > previous.gear) {
    assert(previous.rpm >= 7980 && previous.rpm <= 8000 && previous.limiter, 'Troca só após atingir o corte');
    assert(player.rpm < previous.rpm);
    assert(player.shiftTicks > 0);
    changes++;
  }
}
assert.equal(changes, 5);

const filters = [], oscillators = [], gains = [], buffers = [];
let contexts = 0;
function parameter() {
  return { value: 0, setTargetAtTime(value, time, smoothing) { this.value = value; this.smoothing = smoothing; },
    setValueAtTime(value) { this.value = value; this.lastAttack = value; }, linearRampToValueAtTime(value) { this.value = value; },
    exponentialRampToValueAtTime(value) { this.value = value; }, cancelScheduledValues() {} };
}
function node() { return { connect() {}, disconnect() {} }; }
class FakeAudioContext {
  constructor() { contexts++; this.currentTime = 1; this.state = 'running'; this.destination = node(); }
  resume() { return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { const result = { ...node(), gain: parameter() }; gains.push(result); return result; }
  createDynamicsCompressor() { return node(); }
  createBiquadFilter() { const f={ ...node(), frequency: parameter(), Q: parameter() };filters.push(f);return f; }
  get sampleRate() { return 44100; }
  createBuffer() { return { getChannelData: () => new Float32Array(44100) }; }
  createBufferSource() { const source = { ...node(), start(at) { this.started = true; this.startedAt = at; }, stop(at) { this.stopped = true; this.stoppedAt = at; } }; buffers.push(source); return source; }
  createPeriodicWave(real, imaginary) { return { real, imaginary }; }
  createOscillator() { const result = { ...node(), frequency: parameter(), start(at) { this.startedAt = at; }, stop(at) { this.stoppedAt = at; }, setPeriodicWave(wave) { this.wave = wave; } }; oscillators.push(result); return result; }
}
host.AudioContext = FakeAudioContext;
new Function('window', read('neurodrive-audio.js'))(host);
(async () => {
  const audio = host.createNeuroAudio();
  assert.equal(contexts, 0, 'Não deve tocar antes de um gesto do usuário');
  assert.equal(await audio.unlock(), true);
  await audio.unlock();
  assert.equal(contexts, 1);
  const race = { phase: 'countdown', countdown: 3 };
  const car = { rpm: 8000, throttle: 1, limiter: true, shiftTicks: 0 };
  audio.update(car, race, true);
  assert(Math.abs(oscillators[0].frequency.value - 8000 / 60) < 0.001);
  assert.equal(oscillators[0].type, 'triangle');
  assert(oscillators[1].wave);
  assert(Math.abs(oscillators[1].frequency.value - 8000 / 30) < 0.001);
  for (const count of [2, 1, 0]) { race.countdown = count; if (!count) race.phase = 'racing'; audio.update(car, race, true); }
  assert.equal(oscillators.length, 6, 'Dois osciladores de motor e quatro bipes');
  const stockWave=oscillators[1].wave;
  car.skin={customization:{sound:'sport'}};
  audio.update(car,race,true);
  const sportWave=oscillators[1].wave;
  assert.notDeepEqual(sportWave,stockWave);
  car.skin.customization.sound='race';
  audio.update(car,race,true);
  assert.notDeepEqual(oscillators[1].wave,sportWave);
  delete car.skin;
  audio.update(car,race,true);
  assert.equal(oscillators[1].wave,stockWave);
  const beforeLights = oscillators.length;
  for (let stage = 1; stage <= 5; stage++) {
    for (let snapshot = 0; snapshot < 3; snapshot++) {
      audio.update(car, { phase: 'countdown', startLights: stage, countdown: 3 }, true);
    }
  }
  audio.update(car, { phase: 'racing', elapsed: 0 }, true);
  assert.equal(oscillators.length - beforeLights, 6, 'Cinco luzes e sinal de largada, sem repetir bipes em snapshots online');
  const channels = gains.length;
  Object.assign(car, { speed: 3, gripUsage: 1.6, impact: 0.8, activations: [[], [], [1, -1]] });
  audio.update(car, { phase: 'racing' }, true);
  assert.equal(gains.length, channels, 'Curva fechada e frenagem forte não criam efeitos extras');
  assert.equal(buffers.length, 0, 'Dry driving has no rain source');
  car.rainIntensity = 0.5;
  audio.update(car, { phase: 'racing' }, true);
  assert.equal(buffers.length, 1); assert(buffers[0].loop && buffers[0].started);
  const rainGain = gains.at(-1);
  assert.equal(rainGain.gain.value, 0.0075);
  assert.equal(rainGain.gain.smoothing, 0.8, "Rain fades gradually");
  car.rainIntensity = 1; audio.update(car, race, true);
  assert.equal(rainGain.gain.value, 0.015);
  assert(rainGain.gain.value < gains[1].gain.value, 'Rain stays below engine gain');
  audio.update(car, race, false); assert.equal(rainGain.gain.value, 0);
  car.rainIntensity = 0; audio.update(car, race, true);
  assert.equal(rainGain.gain.value, 0); assert.equal(buffers.length, 1, 'Reuse rain source');
  car.rainIntensity = 1;
  audio.setEnabled(false);
  audio.update(car, race, true);
  assert.equal(gains[0].gain.value, 0);
  assert.equal(rainGain.gain.value, 0, "Mute silences rain too");
  audio.setEnabled(true);
  audio.setVolume(0.5);
  audio.update(car, race, true);
  assert.equal(gains[0].gain.value, 0.5);
  audio.update(car, race, false);
  assert.equal(gains[0].gain.value, 0);
  const introStart = oscillators.length;
  await audio.playIntro('overview', 'dry');
  assert(oscillators.slice(introStart).every(voice => voice.type === 'sine'), 'Warm menu-style bass and arpeggio, without harsh sawtooth lead');
  assert(buffers.length > 1, 'Drum percussion is scheduled');
  const openingVoices = oscillators.length;
  assert(oscillators.slice(introStart).every(voice => voice.startedAt >= 1 && voice.startedAt < 3.4), 'First bar ends at camera cut');
  audio.update(car, {phase:'finished'}, false);
  assert.equal(gains[0].gain.value, .5, 'Intro can play during online waiting');
  await audio.playIntro('forecast', 'rain');
  assert(oscillators.length > openingVoices, 'Forecast continues the arrangement');
  assert(oscillators.slice(openingVoices).every(voice => voice.stoppedAt <= 6.45), 'Final chord ends before presentation finishes');
  audio.stopIntro();
  for (const voice of oscillators.slice(introStart)) assert.equal(voice.stoppedAt, 1.12, 'Skip stops scheduled voices');
  for (const voice of buffers.slice(1)) assert.equal(voice.stoppedAt, 1.12, 'Skip also stops drums');
  const afterIntro = oscillators.length;
  audio.setEnabled(false); await audio.playIntro('overview');
  assert.equal(oscillators.length, afterIntro, 'Muted intro creates no voices');
  audio.setEnabled(true);
  const lateIntro = audio.playIntro('overview'); audio.stopIntro(); await lateIntro;
  assert.equal(oscillators.length, afterIntro, 'Skipping while unlock resolves prevents late audio');
  const beforePass = buffers.length;
  audio.playPass(-1,.5); audio.playPass(1,1); audio.playPass(1,1);
  assert.equal(buffers.length,beforePass+2,'Passing sounds have a bounded voice pool');
  assert.equal(buffers.at(-1).stoppedAt,1.28,'Passing sound ends quickly');
  audio.setEnabled(false);audio.playPass(1,1);
  assert.equal(buffers.length,beforePass+2,'Mute prevents passing sounds');
  assert(buffers.slice(beforePass).every(source=>source.stopped));
  audio.setEnabled(true);
  Object.assign(car,{tuning:{induction:'turbo'},rpm:6000,boost:.8,throttle:1});
  audio.update(car,race,true);
  const rotor=oscillators.at(-1),drive=gains.at(-1).gain,whistle=gains.at(-3).gain;
  const band=filters.at(-2),valve=filters.at(-1),peak=band.frequency.value;
  assert(whistle.value>0 && drive.value===0);
  car.boost=.4;audio.update(car,race,true);assert(band.frequency.value<peak);
  car.throttle=0;audio.update(car,race,true);assert(valve.frequency.lastAttack>1200);
  car.tuning.induction='supercharger';car.throttle=1;audio.update(car,race,true);
  assert.equal(whistle.value,0);assert(rotor.wave && drive.value>0);
  const pitch=rotor.frequency.value;
  car.rpm=3000;audio.update(car,race,true);assert.equal(rotor.frequency.value,pitch/2);
  car.throttle=0;audio.update(car,race,true);assert.equal(drive.value,0);
  audio.silence();assert(gains.slice(-4).every(g=>g.gain.value===0));
  const beforeLanding=buffers.length;
  car.rally={landingTicks:1,landingForce:.72};
  audio.update(car,race,false);assert.equal(buffers.length,beforeLanding);
  for(let i=1;i<=8;i++){car.rally.landingTicks=i;audio.update(car,race,true);}
  assert.equal(buffers.length,beforeLanding+1,'Only one sound per landing');
  audio.dispose();
  assert(buffers[0].stopped);
  console.log('OK: giro parado, alívio do acelerador, cinco trocas no corte, áudio por gesto, bipes, volume e silêncio na pausa.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
