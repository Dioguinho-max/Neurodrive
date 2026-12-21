const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../neurodrive-journey.js'),'utf8');
const data=new Map();
const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
function open(){
  const host={};
  new Function('window','localStorage',source)(host,storage);
  return host.NeuroJourney;
}
let game=open();
const status=()=>game.start().profile;
function race(place,incidents){
  const event=game.start(),car={place,finishTime:32,bestLap:31.42,drivingReview:{incidents,topSpeed:180,overtakes:3}};
  const result=game.finish(event,car);
  assert.equal(game.finish(event,car),result);
  return status().history.at(-1);
}
assert(!game.decision('sign',1));
race(6,0);
assert.deepEqual(status().mail,[]);
race(1,0);
assert.deepEqual(status().mail,[0,1,2]);
assert(game.decision('decline',0));
assert(!game.decision('sign',0));
assert(game.decision('sign',1));
assert(!game.decision('sign',2));
assert(game.decision('team',0));
assert(!game.decision('team',2));
game=open();
assert.equal(status().remaining,3);
assert.equal(game.start().sponsor,'Pulso Racing');
assert.equal(race(1,0).bonus,18);
assert.equal(race(1,2).bonus,0);
const last=race(1,3);
assert(status().mail.includes(3));
assert.equal(last.fine,8);
assert.equal(last.points,27);
assert.equal(status().sponsor,-1);
assert.equal(status().history.length,5);
assert.equal(status().history[1].speed,180);
assert.equal(status().history[1].lap,31.42);
assert(game.decision('sign',2));
assert.equal(race(2,1).bonus,0);
assert.equal(race(3,0).bonus,6);
for(let i=0;i<30;i++)race(5,0);
game=open();
assert.equal(status().history.length,30);
console.log('OK: contracts, offers, exclusive terms, bonuses, fines, expiry and race history.');
