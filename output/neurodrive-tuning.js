/* Shared workshop definitions. No client-provided numeric performance values. */
(() => {
 const parts=[
 {id:'sportSuspension-stock',slot:'sportSuspension',name:'Original',price:0},
 {category:'handling', id:'coilover', slot:'sportSuspension', name:'Suspensão de pista', price:600, detail:'+10% de aderência nas curvas de asfalto.'},
 {id:'brakes-stock',slot:'brakes',name:'Original',price:0},
 {category:'handling', id:'vented', slot:'brakes', name:'Freios ventilados', price:350, detail:'+6% de força de frenagem.'},
 {id:'flywheel-stock',slot:'flywheel',name:'Original',price:0},
 {category:'handling', id:'light', slot:'flywheel', name:'Volante de motor aliviado', price:500, detail:'+7% de força na aceleração.'},
 {id:'gears-stock',slot:'gears',name:'Original',price:0},
 {category:'handling', id:'long', slot:'gears', name:'Câmbio longo', price:650, detail:'+10 km/h de limite no asfalto. Marchas mais longas.'},
 {id:'diff-stock',slot:'diff',name:'Original',price:0},
 {category:'handling', id:'lsd', slot:'diff', name:'Diferencial de drift', price:450, detail:'Traseira 18% mais solta no modo Drift.'},

 {id:'road-suspension',slot:'rallySuspension',name:'Suspensão original',price:0},
 {id:'road-tyres',slot:'rallyTyres',name:'Pneus originais',price:0},
 {id:'road-gears',slot:'rallyGears',name:'Relação original',price:0},
 {id:'rally-suspension',slot:'rallySuspension',name:'Suspensão elevada',price:450,detail:'Menos resistência no barro e pousos mais suaves.'},
 {id:'rally-tyres',slot:'rallyTyres',name:'Pneus de terra',price:350,detail:'Mais aderência em curvas e atoleiros'},
 {id:'rally-short',slot:'rallyGears',name:'Câmbio de rali',price:550,detail:'Retomadas mais rápidas sem encurtar a sexta marcha.'},
 {id:'stock',slot:'induction',name:'Aspirado original',price:0,detail:'Resposta linear e previsível.'},
 {id:'turbo',slot:'induction',name:'Turbo de rua',price:900,detail:'Até +24% de força em alta; pressão sobe gradualmente. +15 km/h de limite.'},
 {id:'supercharger',slot:'induction',name:'Supercharger',price:900,detail:'+15% de força com resposta imediata; +8 km/h de limite.'},
 {id:'ecu-stock',slot:'ecu',name:'ECU original',price:0,detail:'Mapeamento de fábrica.'},
 {id:'ecu-sport',slot:'ecu',name:'ECU esportiva',price:450,detail:'+6% de força e +3 km/h de limite.'},
 {id:'exhaust-stock',slot:'exhaust',name:'Escapamento original',price:0,detail:'Conjunto de fábrica.'},
 {id:'exhaust-sport',slot:'exhaust',name:'Escapamento esportivo',price:300,detail:'+3% de força e +2 km/h de limite.'},
 {id:'cooling-stock',slot:'cooling',name:'Arrefecimento original',price:0,detail:'Conjunto de fábrica.'},
 {id:'intercooler',slot:'cooling',name:'Intercooler de competição',price:650,detail:'+5% de força e +2 km/h com turbo ou supercharger. Sem ganho no aspirado.'},
 {id:'cam-stock',slot:'cam',name:'Comando original',price:0,detail:'Conjunto de fábrica.'},
 {id:'cam-sport',slot:'cam',name:'Comando esportivo',price:550,detail:'Até +8% de força acima de 3500 rpm e +4 km/h de limite.'},
 {id:'fuel-stock',slot:'fuel',name:'Injeção original',price:0,detail:'Conjunto de fábrica.'},
 {id:'fuel-sport',slot:'fuel',name:'Injeção esportiva',price:400,detail:'+4% de força e +2 km/h de limite.'}
 ];
 const defaults={sportSuspension:'sportSuspension-stock',brakes:'brakes-stock',flywheel:'flywheel-stock',gears:'gears-stock',diff:'diff-stock',rallySuspension:'road-suspension',rallyTyres:'road-tyres',rallyGears:'road-gears',induction:'stock',ecu:'ecu-stock',exhaust:'exhaust-stock',cooling:'cooling-stock',cam:'cam-stock',fuel:'fuel-stock'};
 const normalize=value=>Object.fromEntries(Object.entries(defaults).map(([slot,id])=>[slot,parts.some(p=>p.slot===slot&&p.id===value?.[slot])?value[slot]:id]));
 const cache=new WeakMap();
 window.NeuroTuning={parts,defaults,normalize,
  spec(base,value,rally=false){
   const t=value||defaults,corner=!rally&&t.sportSuspension==='coilover',long=!rally&&t.gears==='long';
   const key=Number(corner)+2*long+4*(t.brakes==='vented')+8*(t.flywheel==='light')+16*(t.diff==='lsd')+':'+(t.induction==='turbo'?'turbo':t.induction==='supercharger'?'supercharger':'stock')+':'+(t.ecu==='ecu-sport')+':'+(t.exhaust==='exhaust-sport')+':'+(t.cooling==='intercooler')+':'+(t.cam==='cam-sport')+':'+(t.fuel==='fuel-sport');
   let variants=cache.get(base);if(!variants){variants=new Map();cache.set(base,variants);}
   if(!variants.has(key))variants.set(key,{...base,
    grip:base.grip*(corner?1.10:1),
    brake:base.brake*(t.brakes==='vented'?1.06:1),
    rear:base.rear*(t.diff==='lsd'?.82:1),
    speed:base.speed+(long?10:0)+(t.induction==='turbo'?15:t.induction==='supercharger'?8:0)+(t.ecu==='ecu-sport'?3:0)+(t.exhaust==='exhaust-sport'?2:0)+(t.cooling==='intercooler'&&['turbo','supercharger'].includes(t.induction)?2:0)+(t.cam==='cam-sport'?4:0)+(t.fuel==='fuel-sport'?2:0),
    power:base.power*(t.flywheel==='light'?1.07:1)*(1+(t.ecu==='ecu-sport'?.06:0)+(t.exhaust==='exhaust-sport'?.03:0)+(t.cooling==='intercooler'&&['turbo','supercharger'].includes(t.induction)?.05:0)+(t.fuel==='fuel-sport'?.04:0))});
   return variants.get(key);
  },
  force(car,pedal){
   const type=car.tuning?.induction,cam=car.tuning?.cam==='cam-sport'?1+.08*Math.max(0,Math.min(1,((car.rpm||900)-3500)/3000)):1;
   if(type!=='turbo'){car.boost=0;return cam*(type==='supercharger'?1.15:1);}
   const target=type==='turbo'?Math.max(0,Math.min(1,((car.rpm||900)-2600)/3600))*Math.max(0,pedal):0;
   car.boost=(car.boost||0)+(target-(car.boost||0))*(target>(car.boost||0)?.025:.12);
   return cam*(1+.24*car.boost);
  }
 };
})();
