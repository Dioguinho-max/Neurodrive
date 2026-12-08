/* Shared workshop definitions. No client-provided numeric performance values. */
(() => {
 const parts=[
 {id:'stock',slot:'induction',name:'Aspirado original',price:0,detail:'Resposta linear e previsível.'},
 {id:'turbo',slot:'induction',name:'Turbo de rua',price:900,detail:'Até +24% de força em alta; pressão sobe gradualmente. +15 km/h de limite.'},
 {id:'supercharger',slot:'induction',name:'Supercharger',price:900,detail:'+15% de força com resposta imediata; +8 km/h de limite.'},
 {id:'ecu-stock',slot:'ecu',name:'ECU original',price:0,detail:'Mapeamento de fábrica.'},
 {id:'ecu-sport',slot:'ecu',name:'ECU esportiva',price:450,detail:'+6% de força e +3 km/h de limite.'},
 {id:'exhaust-stock',slot:'exhaust',name:'Escapamento original',price:0,detail:'Conjunto de fábrica.'},
 {id:'exhaust-sport',slot:'exhaust',name:'Escapamento esportivo',price:300,detail:'+3% de força e +2 km/h de limite.'}
 ];
 const defaults={induction:'stock',ecu:'ecu-stock',exhaust:'exhaust-stock'};
 const normalize=value=>Object.fromEntries(Object.entries(defaults).map(([slot,id])=>[slot,parts.some(p=>p.slot===slot&&p.id===value?.[slot])?value[slot]:id]));
 const cache=new WeakMap();
 window.NeuroTuning={parts,defaults,normalize,
  spec(base,value){
   const t=value||defaults,key=(t.induction==='turbo'?'turbo':t.induction==='supercharger'?'supercharger':'stock')+':'+(t.ecu==='ecu-sport')+':'+(t.exhaust==='exhaust-sport');
   let variants=cache.get(base);if(!variants){variants=new Map();cache.set(base,variants);}
   if(!variants.has(key))variants.set(key,{...base,
    speed:base.speed+(t.induction==='turbo'?15:t.induction==='supercharger'?8:0)+(t.ecu==='ecu-sport'?3:0)+(t.exhaust==='exhaust-sport'?2:0),
    power:base.power*(1+(t.ecu==='ecu-sport'?.06:0)+(t.exhaust==='exhaust-sport'?.03:0))});
   return variants.get(key);
  },
  force(car,pedal){
   const type=car.tuning?.induction;
   if(type!=='turbo'){car.boost=0;return type==='supercharger'?1.15:1;}
   const target=type==='turbo'?Math.max(0,Math.min(1,((car.rpm||900)-2600)/3600))*Math.max(0,pedal):0;
   car.boost=(car.boost||0)+(target-(car.boost||0))*(target>(car.boost||0)?.025:.12);
   return type==='turbo'?1+.24*car.boost:type==='supercharger'?1.15:1;
  }
 };
})();
