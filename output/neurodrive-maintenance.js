/* Shared by the garage, the solo replay worker and the online server. */
(() => {
  'use strict';
  // name, English name, cost, wear per lap, requires engine teardown
  const parts={
    oil:['Óleo','Oil',15,3.2],air:['Filtro de ar','Air filter',22,1.9],
    oilFilter:['Filtro de óleo','Oil filter',20,2.1],fuelFilter:['Filtro de combustível','Fuel filter',24,1.6],
    plugs:['Velas','Spark plugs',35,1.4],wires:['Cabos de vela','Plug leads',28,1.15],
    pump:['Bomba de água','Water pump',45,1.05],belt:['Correia','Drive belt',30,1.3],
    rings:['Anéis de pistão','Piston rings',75,.86,true],gasket:['Junta do cabeçote','Head gasket',65,.92,true],
    piston:['Pistões','Pistons',100,.57,true],crank:['Virabrequim','Crankshaft',120,.48,true],
    head:['Cabeçote','Cylinder head',110,.62,true],coolant:['Arrefecimento','Coolant',25,.85]
  };
  const lowOil = 25, lowCoolant = 35, criticalLevel = 15;
  const keys=Object.keys(parts);
  const clamp=v=>Math.min(100,Math.max(0,v));
  function state(data){
    const s={fluid:data?.fluid==='water'?'water':'mix',revision:data?.revision||0};
    for(const k of keys)s[k]=Number.isFinite(data?.[k])?clamp(data[k]):100;
    return s;
  }
  // Read-only dashboard snapshot for sessions without mechanical wear.
  function fluidLevels(data) {
    const { oil, coolant } = state(data);
    return { oil, coolant };
  }
  function service(data,id){
    const s=state(data);
    if(id==='water'||id==='mix'){
      s.fluid=id;s.coolant=100;
    }else if(Object.hasOwn(parts,id)&&id!=='coolant')s[id]=100;
    else throw Object.assign(Error('Serviço inválido.'),{status:400});
    s.revision++;
    return {state:s,price:id==='water'?5:id==='mix'?25:parts[id][2]};
  }
  function attach(car,data){
    car.condition=state(data);car.temperature=82;car.enginePower=1;
  }
  function update(car,laps){
    const s=car.condition;
    if(!s)return;
    const load=.7+.3*car.throttle+(car.limiter?.6:0);
    const wear=laps*load;
    for(const k of keys)s[k]=clamp(s[k]-parts[k][3]*wear);
    car.smoking=s.rings<25;
    if(car.smoking)s.oil=clamp(s.oil-14*laps);
    if(s.oilFilter<20)s.oil=clamp(s.oil-5*laps);
    if(s.gasket<25)s.coolant=clamp(s.coolant-24*laps);
    const weak=s.pump<20||s.belt<20;
    const water=s.fluid==='water';
    if(water)s.coolant=clamp(s.coolant-14*laps);
    const target=89+(s.head<20?10:0)+(water?14:0)+car.throttle*5+(weak?28:0)+Math.max(0,50-s.coolant)*1.4;
    car.temperature+=(target-car.temperature)*Math.min(1,laps*3+.0005);
    if(car.temperature>=115){
      s.coolant=clamp(s.coolant-12*laps);
      s.gasket=clamp(s.gasket-6*laps);
      s.head=clamp(s.head-(car.temperature>=130?65:12)*laps);
    }
    if(s.oil<criticalLevel){
      s.crank=clamp(s.crank-40*laps);
      s.piston=clamp(s.piston-52*laps);
    }
    const bad=keys.find(k=>parts[k][4]&&s[k]<=0);
    car.engineFault=bad|| (car.temperature>=115?'heat':s.oil<lowOil?'oil':s.coolant<lowCoolant?'coolant':keys.find(k=>s[k]<25));
    car.enginePower=(s.piston<20?.82:1)*(s.crank<20?.88:1)*(s.air<20?.78:1)*(s.fuelFilter<20&&car.rpm>4500?.7:1)*
      (s.plugs<20&&Math.sin(car.driveTicks*.16)>.25?.55:1)*(s.wires<20&&car.throttle>.7?.8:1)*
      (car.temperature>=115?.57:1)*(s.oil<criticalLevel?.65:1)*(car.smoking?.84:1);
    if(bad)car.engineFailure=bad;
  }
  function repair(car){
    const s=car.condition;
    if(!s)return;
    for(const k of keys)if(!parts[k][4]&&(s[k]<25||k==='oil'||k==='coolant'))s[k]=100;
    car.temperature=82;update(car,0);
  }
  const english=()=>window.NeuroI18n?.language?.startsWith('en');
  const name=k=>k==='heat'?(english()?'Overheating':'Superaquecimento'):parts[k]?.[english()?1:0]||'';
  function status(car){
    const en=english();
    const warning=car.engineFault?name(car.engineFault)+' · ':'';
    return warning+Math.round(car.temperature)+' °C · '+(en?'Oil ':'Óleo ')+Math.ceil(car.condition.oil)+'% · '+(en?'Coolant ':'Fluido ')+Math.ceil(car.condition.coolant)+'%';
  }
  function due(data){
    const s=state(data);
    return keys.filter(k=>s[k]<=20).sort((a,b)=>s[a]-s[b]);
  }
  window.NeuroMaintenance={fluidLevels,lowOil,lowCoolant,criticalLevel,parts,due,state,service,attach,update,repair,name,status};
})();