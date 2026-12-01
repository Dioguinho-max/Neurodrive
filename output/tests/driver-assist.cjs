const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api={};new Function('window',fs.readFileSync(path.join(__dirname,'../neurodrive-driver-assist.js'),'utf8'))(api);
const tyre={tyreWearEnabled:true,tyreWearRate:.15,tyreCompound:'dry',wetness:0};
const dry=api.NeuroPitStrategy(tyre,'dry'),wet=api.NeuroPitStrategy(tyre,'wet');assert.equal(dry.recommended,'dry');assert.ok(wet.high<=dry.high,'Wet tyres wear faster on dry track');
assert.equal(api.NeuroPitStrategy({...tyre,wetness:.6},'dry').recommended,'wet');assert.equal(api.NeuroPitStrategy({...tyre,tyreWearEnabled:false},'dry').enabled,false);
assert.ok(api.NeuroPitStrategy({...tyre,tyreWearRate:.3},'dry').high<dry.high,'Wear setting changes duration');
assert.equal(tyre.tyreCompound,'dry','Advice never changes the chosen tyre');
const review=fs.readFileSync(path.join(__dirname,'../neurodrive-review.js'),'utf8');assert.ok(!review.includes("className='race-rival'"),'No rival overlay');
console.log('OK: tyre estimates and advice without automatic selection.');

assert.equal(api.neuroNearbyCars,undefined);assert.equal(api.updateNeuroTrafficHUD,undefined);
