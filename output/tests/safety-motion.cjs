const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api={};new Function('window',fs.readFileSync(path.join(__dirname,'../neuro-pista-3d.js'),'utf8'))(api);
for(const hz of [30,60,144]){
 const sample=api.createNeuroSafetyMotion(),steps=[];let snapshot=0,last=null;
 for(let frame=0;frame<hz*4;frame++){
  const now=frame*1000/hz;
  while((snapshot+1)*50+((snapshot+1)%2?8:0)<=now)snapshot++;
  const time=snapshot*.05,car={x:time*90,y:0,angle:0,speed:1.5,rpm:3000,steering:0};
  const out=sample(car,time,now);
  assert.equal(car.x,time*90,'rendering cannot alter server position');
  if(now>500&&last!==null)steps.push(out.x-last);
  last=out.x;
 }
 const mean=steps.reduce((a,b)=>a+b,0)/steps.length;
 const jitter=Math.sqrt(steps.reduce((a,b)=>a+(b-mean)**2,0)/steps.length);
 assert.ok(Math.abs(mean-90/hz)<.05);assert.ok(jitter<mean*.12,'smooth motion between irregular 20Hz snapshots at '+hz+'FPS');
 console.log(hz+' FPS: motion jitter '+jitter.toFixed(4));
}
const sample=api.createNeuroSafetyMotion(),car={x:0,y:0,angle:3.13,speed:0,rpm:900,steering:0};
sample(car,0,0);sample({...car,angle:-3.13},.05,50);
const turn=sample({...car,angle:-3.13},.05,115);assert.ok(Math.abs(turn.angle)>3,'short rotation across PI');
const reset=sample({...car,x:400},0,5000,true);assert.equal(reset.x,400);
console.log('OK: timestamps, irregular snapshots, angle wrap, reset and authoritative state preserved.');
