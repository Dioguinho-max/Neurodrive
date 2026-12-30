'use strict';
const assert = require('node:assert/strict');
const api={};for(const f of ['neuro-pista-track','neurodrive-rally','neurodrive-tuning','neurodrive-race-engine']) new Function('window',require('fs').readFileSync(require('node:path').join(__dirname,'..',f+'.js'),'utf8'))(api);

for (const id of ['serra','urbano','rally']) {
  const track = api.createNeuroTrack(id);
  for (const difficulty of ['easy','normal','hard']) {
    function launch(online) {
      const race = api.createNeuroRace(track,difficulty,{mode:'race',online,humans:[1],botBuildSeed:33});
      const [player,bot] = race.cars;
      player.tuning = {...bot.tuning};
      if (player.rally) Object.assign(player.rally, api.NeuroRally.installed(player.tuning));
      for (const car of race.cars.slice(2)) car.cooldown = 10000;
      const power = bot.aiPower;
      const input = {accelerate:true};
      const speeds = [];
      for (let tick=-179;tick<=240;tick++) {
        race.step(online ? {1:input} : input);
        if (tick<=6) assert.equal(bot.speed,0);
        if (tick===20) assert(bot.speed>0);
        if (tick===120) assert(bot.speed<=player.speed+.05, id+' launch bonus too early');
        if (tick===240) assert(bot.speed<player.speed*1.12, id+' launch surge');
        assert.equal(bot.aiPower,power);
        speeds.push(bot.speed);
      }
      return speeds;
    }
    assert.deepEqual(launch(true),launch(false));
  }
}
console.log('OK: matched cars, reaction time, gradual AI launch and solo/online parity.');
