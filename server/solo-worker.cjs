'use strict';
const {parentPort,workerData}=require('node:worker_threads'),fs=require('node:fs'),path=require('node:path'),engine={};
for(const file of ['neuro-pista-track.js','neurodrive-tuning.js','neurodrive-maintenance.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync(path.join(__dirname,'../output',file),'utf8'))(engine);
try{
 const {config,bytes}=workerData,race=engine.createNeuroRace(engine.createNeuroTrack(config.track),config.difficulty,config);
 for(let i=0;i<bytes.length;i+=5){
  if(race.phase==='finished')throw Error('extra');
  const signed=bytes[i]>127?bytes[i]-256:bytes[i],flags=bytes[i+3],manual=bytes[i+4];
  if(signed===-128||flags>127||manual>1)throw Error('input');
  if(race.cars[0].manual!==!!manual)race.setTransmission(manual?'manual':'automatic');
  if(flags&16)race.recoverPlayer();
  if(flags&32)race.requestPit(1,'dry');else if(flags&64)race.requestPit(1,'wet');
  race.step({steering:signed/127,throttle:bytes[i+1]/255,braking:bytes[i+2]/255,
   handbrake:!!(flags&1),shiftUp:!!(flags&2),shiftDown:!!(flags&4),noReverse:!!(flags&8)});
 }
 const c=race.cars[0];
 if(race.phase!=='finished'||!c.done||!Number.isInteger(c.place))throw Error('unfinished');
 parentPort.postMessage({training:race.botTraining(),condition:c.condition,engineFailure:c.engineFailure,participated:c.progress>100&&c.driveTicks>120,place:c.place,elapsed:race.elapsed,clean:c.progressionTicks>0&&!c.progressionIncident,
  rain:c.progressionTicks>0&&(c.progressionRainTicks||0)/c.progressionTicks>=.25});
}catch{parentPort.postMessage({error:true});}
