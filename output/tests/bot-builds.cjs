'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = {};
for (const file of ['neuro-pista-track','neurodrive-rally','neurodrive-tuning','neurodrive-race-engine']) {
  new Function('window',fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'))(api);
}
for (const [id, target, tolerance] of [
  ['serra',30,1.5], ['veloz',18,1], ['tecnico',27,1.5], ['urbano',32,2],
  ['costa',26.5,1.5], ['canion',32,2], ['boreal',29,1.5], ['rally',240,7]
]) {
  const track = api.createNeuroTrack(id);
  const builds = race => race.cars.slice(1).map(c=>c.tuning);
  let previous;
  for (const botBuildSeed of [33, 0xefa431a2]) {
    const options = {mode:'race', laps:3, botBuildSeed, tuning:{exhaust:'headers'}};
    const race = api.createNeuroRace(track,'normal',options);
    const qualifying = api.createNeuroRace(track,'normal',{...options,session:'qualifying',pitStart:true});
    const online = api.createNeuroRace(track,'normal',{...options,online:true,humans:[1,2]});
    assert.deepEqual(builds(race),builds(qualifying));
    assert.deepEqual(builds(online).slice(1),builds(race).slice(1));
    assert.deepEqual(online.cars[1].tuning,api.NeuroTuning.normalize(options.tuning));
    assert.equal(online.cars[1].aiGrip,1);
    assert.equal(online.cars[1].aiPower,1);
    assert(new Set(builds(race).map(t=>JSON.stringify(t))).size>1);
    if(previous) assert.notDeepEqual(builds(race),previous);
    previous=builds(race);
    const bots=race.cars.slice(1), laps=[];
    race.cars[0].cooldown=100000;
    let samples=0, walls=0, off=0;
    for(let tick=0;tick<60000 && bots.some(c=>!c.done);tick++){
      race.step();
      for(const car of bots){
        if(!car.done){samples++; if(car.wallContact) walls++; if(car.offRoad) off++;}
        if(car.completedLaps>1) laps[(car.completedLaps-2)*5+car.id-2]=car.lastLap;
      }
    }
    assert(bots.every(c=>c.done && c.completedLaps===3));
    assert.equal(laps.filter(t=>t>0).length,10);
    const mean=laps.reduce((a,b)=>a+b,0)/laps.length;
    console.log(id,botBuildSeed,'mean flying lap',mean.toFixed(3),'s, wall contacts',walls,'off road',off/samples);
    assert(Math.abs(mean-target)<tolerance);
    assert(walls/samples<.002 && off/samples<.03);
  }
}
