const assert=require('node:assert/strict'),fs=require('node:fs');
let requests=0,voices=0;
const element=()=>({children:[],append(...nodes){this.children.push(...nodes);},setAttribute(){}});
const buttons={'race-pit-request':{click(){requests++;}},'race-pit-compound':{}};
const host=element(),doc={createElement:element,getElementById:id=>buttons[id]};
const api={createNeuroRadioAudio:()=>({play(){voices++;},stop(){}})};
for(const f of ['neuro-pista-track','neurodrive-radio','neurodrive-race-engine'])
  new Function('window','document',fs.readFileSync(require.resolve('../'+f+'.js'),'utf8'))(api,doc);
const radio=api.createNeuroRadio(host),panel=host.children[0];
for(const {id} of api.NeuroTracks.filter(t=>!t.driftOnly)){
  const track=api.createNeuroTrack(id),length=track.length;
  for(const laps of [5,10,20]){
    const race=api.createNeuroRace(track,'normal',{laps});
    const car=race.cars[0],state={key:race,track,phase:'racing',laps};
    const stint=Math.ceil(laps/(laps===5?2:laps===10?3:4));
    const distance=stint*length-2200;
    Object.assign(car,{progress:distance,tyreDistance:distance,tyreLife:1-.7*distance/(stint*length)});
    const plan=api.neuroPitCall(car,state);
    assert(plan && plan.seconds>=9 && plan.reason==='tyres',id+' '+laps);
    assert(!api.neuroPitCall({...car,progress:(laps-.4)*length},state));
    assert(!api.neuroPitCall({...car,pitRequested:true},state));
    assert(!api.neuroPitCall(car,{...state,qualifying:true}));
    assert(!api.neuroPitCall({...car,tyreLife:1,tyreDistance:0},state));
    assert.equal(api.neuroPitCall({...car,fuelLevel:.08},state).reason,'fuel');
  }
}
const track=api.createNeuroTrack('costa'),state={key:1,track,phase:'racing',laps:5};
const car={progress:track.length-1900,tyreCompound:'dry',wetness:.65,tyreWearEnabled:true,tyreLife:1};
radio.update(car,state);radio.update(car,state);
assert.equal(voices,1);
assert.equal(radio.accept(),true);
assert.equal(buttons['race-pit-compound'].value,'wet');
assert.equal(radio.accept(),false);
radio.update(car,state);assert(panel.hidden);
state.key=2;radio.update(car,state);panel.children[3].onclick();assert(!radio.accept());
state.key=3;car.progress=track.length-600;radio.update(car,state);
assert(!radio.accept(),'no late call');
assert.equal(requests,1);
console.log('OK: 7 circuits x 5/10/20 laps, wear, fuel, rain, acceptance, dismissal, no late or duplicate calls.');
