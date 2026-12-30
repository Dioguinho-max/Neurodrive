const assert=require('node:assert/strict'),fs=require('node:fs'),host={};
for(const file of ['neuro-pista-track.js','neurodrive-tuning.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync('output/'+file,'utf8'))(host);
for(const trackId of host.NeuroTracks.filter(t=>!t.driftOnly).map(t=>t.id)){
 const times=[];
 for(const difficulty of ['easy','normal','hard']){
  const race=host.createNeuroRace(host.createNeuroTrack(trackId),difficulty,{session:'qualifying',pitStart:true});race.cars[0].done=true;
  for(let tick=0;tick<18300&&race.phase!=='finished';tick++){
   race.step();
   for(const car of race.cars.slice(1))if(car.pitExit)assert(car.speed*54<=60.01,'Pit limiter stays active at every difficulty');
  }
  const ai=race.cars.slice(1);assert(ai.every(c=>c.done&&c.bestLap>0),'All bots finish timed qualifying laps');
  times.push(ai.reduce((total,c)=>total+c.bestLap,0)/ai.length);
 }
 assert(times[1]<times[0]-.25,trackId+': Normal qualifying must be faster than Easy');
 assert(times[2]<times[1]-.25,trackId+': Hard qualifying must be faster than Normal');
 console.log(trackId+': Easy / Normal / Hard = '+times.map(t=>t.toFixed(2)).join(' / ')+' s');
}
console.log('OK: actual pit-start qualifying respects difficulty and pit speed limit.');
