const assert=require('node:assert/strict'),fs=require('node:fs');
const host={};for(const f of ['neuro-pista-track.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync('output/'+f,'utf8'))(host);
const player={id:1,player:true,progress:0,speed:2,bestLap:30},other={id:2,progress:20,speed:2,bestLap:30.2},far={id:3,progress:800,speed:2,bestLap:35};
const cars=[player,other,far],review=host.createNeuroDrivingReview(cars);review.update(4);
for(const p of [10,20,30]){player.progress=p;review.update(5);}
assert.equal(player.drivingReview.overtakes,1);
for(const p of [22,20,21,25,30]){player.progress=p;review.update(6);}
assert.equal(player.drivingReview.overtakes,1,'No duplicate around the crossing');
player.progress=0;other.pitState='entry';review.update(7);player.progress=40;review.update(8);other.pitState=null;review.update(9);assert.equal(player.drivingReview.overtakes,1,'Pit passes excluded');
player.progress=0;review.update(10);player.progress=100;review.update(11);assert.equal(player.drivingReview.overtakes,1,'Teleport excluded');
review.update(12);assert.equal(player.drivingReview.rivalId,2);far.bestLap=30;review.update(13);assert.equal(player.drivingReview.rivalId,2,'Rival remains fixed');assert.equal(player.drivingReview.rivalGap,20);
player.wallContact=true;for(let i=0;i<100;i++)review.update(14+i/60);assert.equal(player.drivingReview.incidents,1);
player.wallContact=false;review.update(18);player.offRoad=true;review.update(19);assert.equal(player.drivingReview.incidents,2);
player.offRoad=false;review.update(21);review.incident(player,22);assert.equal(player.drivingReview.incidents,3);
player.speed=3;review.update(23);assert.equal(player.drivingReview.topSpeed,162);
player.done=true;review.update(24);const frozen=JSON.stringify(player.drivingReview);player.speed=10;player.wallContact=true;review.update(30);assert.equal(JSON.stringify(player.drivingReview),frozen);
const q={id:1,player:true,progress:0,speed:1};const qualifying=host.createNeuroDrivingReview([q,{id:2,progress:10,speed:1}],true);qualifying.update(15);q.progress=30;qualifying.update(16);assert.equal(q.drivingReview.rivalId,null);assert.equal(q.drivingReview.overtakes,0);
const track=host.createNeuroTrack('serra'),race=host.createNeuroRace(track);for(let i=0;i<300;i++)race.step({up:true});assert(race.cars[0].drivingReview.topSpeed>0);assert.equal(host.createNeuroRace(track).cars[0].drivingReview.topSpeed,0,'New session resets stats');
const net=host.createNeuroRace(track,'normal',{online:true,humans:[1,2]});assert(net.cars[0].drivingReview&&net.cars[1].drivingReview,'Every online player is tracked');
console.log('OK: passes, jitter, pit lanes, teleports, incidents, fixed rival, finish freeze, qualifying and session reset.');
