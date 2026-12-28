'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = {};
for (const file of ['neuro-pista-track.js','neurodrive-race-engine.js']) {
  new Function('window',fs.readFileSync(path.join(__dirname,'..',file),'utf8'))(api);
}
const track = api.createNeuroTrack('serra');
const neutral = 'm'.repeat(32);
function run(options) {
  const race = api.createNeuroRace(track,'normal',{laps:3,...options});
  race.cars[0].cooldown = 100000;
  assert.equal(race.botTraining(),null);
  for(let tick=0;tick<3700;tick++) race.step();
  return {policy:race.botTraining(), progress:race.cars.slice(1).map(c=>c.progress)};
}
const first = run({});
const dry = first.policy;
assert.equal(dry.key,'serra-normal');
assert(dry.updates>0);
assert.match(dry.values,/^[a-y]{64}$/);
assert.notEqual(dry.values.slice(0,32),neutral);
assert.equal(dry.values.slice(32),neutral);
assert.deepEqual(run({}),first,'deterministic replay');
const next = run({botSeed:dry.values});
assert.notDeepEqual(next.progress,first.progress,'stored policy changes driving');
assert.equal(next.policy.seed,dry.values);
const rain = run({weather:'rain',botSeed:dry.values}).policy;
assert.equal(rain.values.slice(0,32),dry.values.slice(0,32));
assert.notEqual(rain.values.slice(32),neutral);
assert.equal(run({session:'qualifying',botSeed:dry.values}).policy,null);
assert.equal(run({botLearning:false}).policy,null);
const {record} = require('../../server/workshop.cjs');
const state = record({owned:['test']},null,dry);
assert.equal(state.botPaceV1[dry.key],dry.values);
assert.deepEqual(state.owned,['test']);
const newer = record(state,null,rain);
assert.equal(record(newer,null,next.policy),newer,'stale results cannot overwrite a newer policy');
assert.equal(record(state,null,{...rain,values:'bad'}),state);
console.log('OK: bot learning, deterministic replay, wet/dry isolation, persistence and stale results',dry.updates,dry.values);
