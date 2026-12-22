// Sample the simulation, never the framebuffer. Downsample very long events in place.
window.createNeuroReplay = () => {
  const fields=['x','y','angle','speed','steering','bodyRoll','brake','brakeHeat','throttle','rpm',
    'lineDrying','wetness','rainIntensity','storm','lightning','lights','pitTimer','pitDuration','progress','crowd','darkness'];
  const states=[null,'entry','service','exit'];
  const stride=fields.length+6, frames=[];
  let step=6,ticks=0,actors=[];
  function reset(){frames.length=0;actors=[];ticks=0;step=6;}
  function record(race){
    if(race.qualifying||race.phase==='countdown')return;
    if(ticks++%step && race.phase!=='finished')return;
    if(frames.length===18000){
      for(let i=0;i<9000;i++)frames[i]=frames[2*i];
      frames.length=9000;step*=2;
    }
    if(!actors.length)actors=race.cars.map(c=>({...c,activations:[[],[],[0,0]],rally:c.rally?{...c.rally}:null}));
    const data=new Float32Array(1+stride*actors.length);
    data[0]=race.elapsed;
    race.cars.forEach((c,i)=>{
      let offset=1+i*stride;
      for(const key of fields)data[offset++]=key==='darkness'?(c.darkness??Number(!!c.night)):c[key]||0;
      data[offset++]=c.rally?.air||0;
      data[offset++]=c.rally?.pitch||0;
      data[offset++]=states.indexOf(c.pitState);
      data[offset++]=c.tyreCompound==='wet';
      data[offset++]=c.sliding;
      data[offset++]=c.eliminated;
    });
    frames.push(data);
  }
  function sample(time){
    const at=Math.min(frames.length-2,Math.floor(Math.max(0,time-frames[0][0])*60/step));
    const a=frames[at],b=frames[at+1];
    const fraction=Math.min(1,Math.max(0,(time-a[0])/(b[0]-a[0]||1)));
    actors.forEach((car,i)=>{
      let k=1+i*stride;
      const u=Math.hypot(b[k]-a[k],b[k+1]-a[k+1])>step*6?Number(fraction>=.5):fraction;
      for(const key of fields){
        let d=b[k]-a[k];
        if(key==='angle')d=Math.atan2(Math.sin(d),Math.cos(d));
        car[key]=a[k]+d*u;k++;
      }
      car.lights=Math.round(car.lights);car.night=car.darkness>.48;
      if(car.rally){
        car.rally.air=a[k]+(b[k]-a[k])*u;
        car.rally.pitch=a[k+1]+(b[k+1]-a[k+1])*u;
      }
      const nearest=u<.5?a:b;
      car.pitState=states[nearest[k+2]]||null;
      car.tyreCompound=nearest[k+3]?'wet':'dry';
      car.sliding=!!nearest[k+4];car.eliminated=!!nearest[k+5];
      car.activations[2][1]=car.brake>0?-car.brake:car.throttle;
    });
    return actors;
  }
  return {reset,record,sample,get duration(){return frames.length>1?frames.at(-1)[0]:0;}};
};