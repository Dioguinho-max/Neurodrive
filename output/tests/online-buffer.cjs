const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = {};
new Function('window', fs.readFileSync(path.join(__dirname, '../neurodrive-online-buffer.js'), 'utf8'))(api);
const buffer = api.createOnlineBuffer();
const state = (x, angle = 0) => ({ cars: [{ id: 1, x, y: 0, angle, speed: 2, rpm: 4000, steering: 0, bodyRoll: 0 }] });
assert.deepEqual(buffer.sample(0), []);
// Irregular arrivals, including two updates arriving in a burst.
const arrivals = [0, 48, 112, 130, 205, 208, 310];
let index = 0, lastX = 0;
for (let now = 0; now <= 420; now += 5) {
  while (index < arrivals.length && arrivals[index] <= now) {
    buffer.push(state(index * 6), arrivals[index++]);
  }
  const car = buffer.sample(now)[0];
  assert(car.x >= lastX, 'Jitter must not rewind a moving car');
  assert(car.x <= 36, 'Do not extrapolate through walls when packets stop');
  lastX = car.x;
}
assert.equal(lastX, 36);
buffer.clear();
assert.deepEqual(buffer.sample(500), []);
buffer.push(state(0, Math.PI - 0.1), 0);
buffer.push(state(2, -Math.PI + 0.1), 50);
assert(Math.abs(buffer.sample(100)[0].angle - Math.PI) < 1e-8, 'Interpolate across angle wrap by the short path');
buffer.push(state(500), 100);
assert.equal(buffer.sample(175)[0].x, 500, 'Recovery must snap instead of crossing the track');
console.log('OK: jitter, burst arrivals, stalled connection, angle wrap, recovery and reset.');

buffer.clear();
for(const sign of [1,-1]){
  const frame=state(0);
  Object.assign(frame.cars[0],{driftMode:true,driftHeading:sign*(Math.PI-.05)});
  buffer.push(frame,sign===1?0:100);
}
assert(Math.abs(buffer.sample(125)[0].driftHeading-Math.PI)<1e-6);

buffer.clear();
for(const time of [0,100]){
  const frame=state(0);
  frame.cars[0].rally={air:time?0:1,compression:time ? .7 : 0};
  buffer.push(frame,time);
}
const landing=buffer.sample(125)[0].rally;
assert.equal(landing.air,.5);assert.equal(landing.compression,.35);

// A pair on parallel straights should not appear to pass each other just
// because the display rate differs from the server's 60 Hz physics.
new Function('window', fs.readFileSync(path.join(__dirname, '../neurodrive-prediction.js'), 'utf8'))(api);
api.predictNeuroCar = (_, car) => { car.x += car.speed; };
function sideBySide(hz, delays) {
  const motion = api.createOnlineBuffer(), prediction = api.createOnlinePrediction({});
  let packet = 0, previous, min = Infinity, max = -Infinity;
  for (let i = 0; i < hz * 6; i++) {
    const now = i * 1000 / hz;
    while (packet * 50 + delays[packet % delays.length] <= now) {
      const arrival = packet * 50 + delays[packet % delays.length];
      const car = { ...state(packet * 9).cars[0], speed: 3 };
      const frame = { simTick: packet * 3, phase: 'racing', cars: [car, { ...car, id: 2, y: 11 }] };
      const frameAt = motion.push(frame, arrival);
      prediction.receive(car, 'racing', arrival, 0, frameAt);
      packet++;
    }
    const other = motion.sample(now)[1], player = prediction.sample(now);
    if (now >= 2000) {
      const gap = player.x - other.x;
      const step = other.x - previous;
      assert(Math.abs(step - 180 / hz) < .12, 'Constant pace despite burst delivery at ' + hz + ' Hz: ' + step);
      min = Math.min(min, gap);
      max = Math.max(max, gap);
    }
    previous = other.x;
  }
  assert(max - min < 1, 'Unstable relative position: ' + (max - min));
  console.log('OK: ' + hz + ' Hz, maximum change in relative spacing ' + (max - min).toFixed(3));
  const stopped = motion.sample(7000)[1].x;
  assert.equal(motion.sample(8000)[1].x, stopped);
  motion.push({ ...state(400), simTick: 0 }, 8100);
  assert.equal(motion.sample(8100)[0].x, 400);
}
for (const hz of [60, 75, 144]) {
  sideBySide(hz, [0, 13, 1, 29, 2, 9, 0, 16]);
  sideBySide(hz, [0, 13, 1, 50, 0, 9, 0, 16]);
}
