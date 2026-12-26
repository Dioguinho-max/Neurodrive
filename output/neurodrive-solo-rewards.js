/* Quantized controls are replayed on the server; no claimed place/score is trusted. */
(() => {
 window.createNeuroSoloReward=(race,config)=>{
  if(!window.NeuroGarage?.getPlayer?.())return null;
  const owner=window.NeuroGarage.getPlayer().username;
  const request=async(route,data)=>{
    const r=await fetch('/api/solo/'+route,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const value=await r.json().catch(()=>null);
    if(!r.ok || !value || typeof value!=='object')throw Error(value?.error||'Recompensa indisponível. Tente novamente.');
    return value;
  };
  const ready=request('start',config).catch(()=>null);
  const bytes=new Uint8Array(1080000);let length=0,extra=false,recover=false,pit=0;
  const step=race.step,originalRecover=race.recoverPlayer,originalPit=race.requestPit;
  race.recoverPlayer=()=>{recover=true;};
  race.requestPit=(id,compound)=>{if(id!==1)return originalPit(id,compound);pit=compound==='wet'?64:32;return true;};
  const quant=(v,scale,min=0)=>Math.round(Math.max(min,Math.min(1,Number.isFinite(v)?v:0))*scale);
  race.step=(input={})=>{
   if(race.phase==='finished')return;
   const steer=quant(input.left||input.right?Number(!!input.right)-Number(!!input.left):input.steering,127,-1);
   const throttle=quant(input.accelerate?1:input.throttle,255),brake=quant(input.brake?1:input.braking,255);
   const flags=(input.handbrake?1:0)|(input.shiftUp?2:0)|(input.shiftDown?4:0)|(input.noReverse?8:0)|(recover?16:0)|pit;
   if(length+5<=bytes.length){bytes.set([steer&255,throttle,brake,flags,Number(!!race.cars[0].manual)],length);length+=5;}else extra=true;
   if(recover)originalRecover();if(pit)originalPit(1,pit===64?'wet':'dry');recover=false;pit=0;
   step({steering:steer/127,throttle:throttle/255,braking:brake/255,handbrake:!!(flags&1),shiftUp:!!(flags&2),shiftDown:!!(flags&4),noReverse:!!(flags&8)});
  };
  let result,pending;
  return {async finish(){
   if(result)return result;if(pending)return pending;
   pending=(async()=>{
    if(extra)throw Error('Disputa longa demais para validar a recompensa.');
    if(window.NeuroGarage?.getPlayer?.()?.username!==owner)throw Error('Entre na conta usada na largada.');
    const session=await ready;if(!session?.ticket)throw Object.assign(Error(window.NeuroI18n?.language==='en-US'
      ? 'The server could not register the start. No reward for this race.'
      : 'O servidor não registrou a largada. Esta prova ficou sem recompensa.'),{retryable:false});
    let binary='';for(let i=0;i<length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,Math.min(length,i+8192)));
    let response=await request('finish',{ticket:session.ticket,frames:btoa(binary)});
    for(let i=0;response.pending&&i<35;i++){await new Promise(resolve=>setTimeout(resolve,2000));response=await request('result',{ticket:session.ticket});}
    if(response.pending)throw Error('Validação em andamento. Tente conferir novamente.');
    result=response;
    await window.NeuroGarage.refresh();return result;
   })();try{return await pending;}finally{pending=null;}
  }};
 };
})();
