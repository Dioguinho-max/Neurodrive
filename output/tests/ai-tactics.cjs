const assert=require('node:assert/strict'),fs=require('node:fs'),host={};
new Function('window',fs.readFileSync('output/neuro-pista-track.js','utf8'))(host);
// Expose the real decision routine only within this test harness.
const source=fs.readFileSync('output/neurodrive-race-engine.js','utf8').replace('cars, laps, pointAt, step, standings, qualifying, requestPit, drift, driftScore,','decide: aiDecision, cars, laps, pointAt, step, standings, qualifying, requestPit, drift, driftScore,');
new Function('window',source)(host);
const race=host.createNeuroRace(host.createNeuroTrack('veloz'),'hard'),bot=race.cars[2],player=race.cars[0];
for(const c of race.cars)c.done=true;bot.done=player.done=false;
assert.equal(player.aiPower,1,'No human power change');assert(bot.aiPower>1.4,'Hard has increased power');
function setup(ahead){for(const c of [bot,player])Object.assign(c,race.pointAt(200+(c===player?ahead:0)),{progress:200+(c===player?ahead:0),speed:2.5,cooldown:0,offRoad:false,wallContact:false,pitExit:false,pitState:null});bot.targetLane=bot.racingLane=0;bot.tacticTicks=0;bot.defendCooldown=0;}
setup(55);player.speed=2;race.decide(bot);assert.equal(bot.aiTactic,'attack');assert(Math.abs(bot.targetLane)>10);
setup(-60);player.speed=3;race.decide(bot);assert.equal(bot.aiTactic,'defend');assert(bot.defendCooldown>0);
bot.tacticTicks=0;race.decide(bot);assert.notEqual(bot.aiTactic,'defend','No repeated weaving during defense cooldown');
setup(110);player.speed=2.6;race.decide(bot);assert.equal(bot.aiTactic,'tow');
setup(55);bot.offRoad=true;const command=race.decide(bot);assert.equal(bot.aiTactic,'recover');assert(command[1]<0,'Overcommitment costs speed through normal braking');
setup(55);player.pitState='service';race.decide(bot);assert.notEqual(bot.aiTactic,'attack','No attack on cars being serviced');
console.log('OK: attack, defense cooldown, slipstream, recovery, pit exclusion and unchanged human power.');
