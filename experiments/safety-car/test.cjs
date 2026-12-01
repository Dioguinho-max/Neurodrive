const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),api={};
const root=path.resolve(__dirname,'../..');
for(const f of ['neuro-pista-track.js','neurodrive-race-engine.js'])new Function('window',fs.readFileSync(path.join(root,'output',f),'utf8'))(api);
new Function('window',fs.readFileSync(path.join(__dirname,'controller.js'),'utf8'))(api);
for(const id of ['veloz','serra','urbano','costa','canion','tecnico']){
 const test=api.createSafetyCarTest(api,api.createNeuroTrack(id));assert(!test.deploy(),'Countdown cannot deploy');
 for(let i=0;i<450;i++)test.step({},true);
 assert(test.deploy());assert(!test.deploy(),'Repeated deployment rejected');
 const phases=new Set();let ended=false,minGap=Infinity,close=0;
 for(let tick=0;tick<24000;tick++){
  test.step({},true);phases.add(test.phase);
  assert.equal(test.race.cars.filter(c=>c.player).length,1,'Temporary control always restored');
  for(const c of test.race.cars)assert(Number.isFinite(c.x+c.y+c.speed+c.progress));
  if(test.phase==='pacing'){close++;assert(test.sc.speed*54<=80.01);test.recall();}
  if(['pacing','returning'].includes(test.phase)){
   const cars=test.order.map(id=>test.race.cars.find(c=>c.id===id));
   for(let i=1;i<cars.length;i++){const gap=cars[i-1].progress-cars[i].progress;minGap=Math.min(minGap,gap);assert(gap>16,'Queue cannot overtake or overlap');}
  }
  if(test.phase==='green'){ended=true;break;}
 }
 console.log(id,JSON.stringify({phases:[...phases],elapsed:test.race.elapsed,minGap,close,order:test.order}));
 assert(ended,'Cycle must finish and release racing');for(const p of ['forming','pacing','returning','restart'])assert(phases.has(p),p);
 assert(!test.sc.visible,'SC parked before green');assert(test.deploy(),'Second deployment works');
}
console.log('OK: full neutralization/return/restart cycle on every racing circuit.');
