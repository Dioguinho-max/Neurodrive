/* Local best-lap replay. Visual only: never added to the physics population. */
(() => {
  'use strict';
  const KEY='neurodrive-ghost-v1', PREF='neurodrive-show-ghost';
  function create(storage) {
    try { storage ||= window.localStorage; } catch {}
    let records={}, enabled=false, session=null, key='', lap=-1, samples=[], last=-1, invalid=false;
    const valid=r=>r&&Number.isFinite(r.time)&&r.time>0&&r.time<=360&&Array.isArray(r.samples)&&r.samples.length>=2&&r.samples.length<=3602
      &&r.samples.every((p,i)=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=r.time+.1&&(!i||p[0]>r.samples[i-1][0])&&Math.abs(p[1])<20000&&Math.abs(p[2])<20000);
    try { enabled=storage.getItem(PREF)==='on';const data=JSON.parse(storage.getItem(KEY)||'{}');for(const [k,v] of Object.entries(data).slice(-12))if(valid(v))records[k]=v; } catch {}
    const sample=(car,t)=>[Math.round(t*1000)/1000,Math.round(car.x*100)/100,Math.round(car.y*100)/100,Math.round(car.angle*10000)/10000];
    function begin(race,track) {
      session=race;const c=race.cars[0];key=[track.id,c.vehicle||'balanced',c.weatherMode||'dry'].join(':');
      lap=c.completedLaps;samples=[];last=-1;invalid=false;
      if(c.recordLapStarted)samples=[sample(c,0)];
    }
    function step(race,track) {
      if(session!==race)begin(race,track);
      if(race.drift)return;
      const c=race.cars[0], t=race.elapsed-c.lapStart;
      if(c.completedLaps!==lap){
        const end=c.recordLap;
        if(!invalid&&end?.lap===c.completedLaps&&samples.length>=2){
          const duration=end.milliseconds/1000;
          if(duration<=360&&(!records[key]||duration<records[key].time)){
            const path=samples.filter(p=>p[0]<duration);path.push(sample(c,duration));
            const next={time:duration,samples:path};
            if(valid(next)){delete records[key];records[key]=next;
              const keys=Object.keys(records);while(keys.length>12)delete records[keys.shift()];
              try{storage.setItem(KEY,JSON.stringify(records));}catch{}
            }
          }
        }
        lap=c.completedLaps;samples=[sample(c,0)];last=0;invalid=false;
      }
      invalid ||= !!(c.invalidLap||c.recordLapInvalid||c.pitState||c.pitExit||c.cooldown||c.safetyControlled);
      if(c.recordLapStarted&&!invalid&&race.phase==='racing'&&t>=0&&t<=360&&(last<0||t-last>=.1)){
        if(!samples.length)samples.push(sample(c,t));else if(t>samples.at(-1)[0])samples.push(sample(c,t));
        last=t;
      }
    }
    function pose(race,track) {
      if(session!==race)begin(race,track);
      const c=race.cars[0], record=records[key], t=race.elapsed-c.lapStart;
      if(!enabled||!record||race.drift||race.phase!=='racing'||!c.recordLapStarted||c.done||c.pitState||c.pitExit||c.cooldown||c.safetyControlled||t<0||t>record.time)return null;
      const points=record.samples;let lo=0,hi=points.length-1;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(points[mid][0]<=t)lo=mid;else hi=mid;}
      const a=points[lo],b=points[hi],u=Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0])));
      return {x:a[1]+(b[1]-a[1])*u,y:a[2]+(b[2]-a[2])*u,angle:a[3]+Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]))*u};
    }
    return {step,pose,get enabled(){return enabled;},setEnabled(value){enabled=!!value;try{storage.setItem(PREF,enabled?'on':'off');}catch{}},best:()=>records[key]||null};
  }
  window.createNeuroGhost=create;
})();