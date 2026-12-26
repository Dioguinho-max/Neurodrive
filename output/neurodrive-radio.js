/* Team messages: one at a time, based on actual session/player state. */
(() => {
  const openings = {
    "boreal": "Pico Boreal. Cuidado nas descidas.",
    "canion": "Cânion Rubro. Freie antes de entrar na curva.",
    "costa": "Costa Aurora. Boa corrida, estamos com você!",
    "urbano": "Distrito Neon. Atenção na saída do túnel.",
    "serra": "Serra Verde. Cuidado com as mudanças de relevo.",
    "veloz": "Autódromo Veloz. Aproveite o vácuo na reta.",
    "tecnico": "Vale Técnico. Capriche na saída das curvas.",
    "rally": "Mata Alta. Solte o acelerador antes dos saltos."
  };
  const calls = {
    "fuel": "Pouco combustível. Vamos parar nesta volta?",
    "service": "Precisamos de reparos. Vamos parar nesta volta?",
    "tyres": "Vamos trocar os pneus nesta volta?",
    "wet": "Vamos colocar pneus de chuva nesta volta?",
    "dry": "Vamos colocar pneus de pista seca nesta volta?"
  };
  // Distance is in simulation units. Use the maximum approach speed so a
  // driver accelerating out of a bend still has time to make the decision.
  window.neuroPitCall=(car,state)=>{
    const track=state.track;
    if(!track?.pit || state.qualifying || state.drift || state.phase!=='racing' ||
       car.done || car.disconnected || car.cooldown || car.pitRequested || car.pitExit ||
       car.pitState || car.engineFailure || car.progress<0 || !Number.isFinite(car.progress))return null;
    const lap=Math.floor(car.progress/track.length);
    if(lap>=state.laps-1)return null;
    const distance=(lap+1)*track.length+track.pit.entry-car.progress;
    const seconds=distance/(60*Math.max(205/54,car.speed||0));
    if(seconds>11 || seconds<1.5)return null;
    const fraction=distance/track.length;
    const finalStint=lap+2===state.laps;
    const horizon=fraction+(finalStint?1-track.pit.entry/track.length:1);
    const life=car.tyreLife??1;
    const run=car.tyreDistance/track.length;
    const wear=Math.max((car.tyreWearRate||0)*1.08,run>.2?(1-life)/run:0);
    const fuelRisk=Number.isFinite(car.fuelLevel) && car.fuelLevel-horizon*1.07/car.tankLaps < (finalStint?.025:.065);
    const tyreRisk=car.tyreWearEnabled && life-wear*horizon < (finalStint?.06:.18);
    const wet=car.wetness||0;
    const compound=wet>.35 || (wet>.2 && car.rainIntensity>.5)?'wet':
      wet<.12 && !(car.rainIntensity>.1)?'dry':car.tyreCompound;
    const critical=window.NeuroMaintenance?.criticalLevel??15;
    const fluids=car.condition || car.fluidLevels;
    const service=car.engineFault || car.temperature>=110 || fluids &&
      (fluids.oil<critical || fluids.coolant<critical);
    const reason=service?'service':car.tyreBurst?'tyres':fuelRisk?'fuel':tyreRisk?'tyres':
      car.tyreWearEnabled && compound!==car.tyreCompound?'weather':null;
    if(!reason || !(car.tyreWearEnabled || fluids || car.fuelLevel<.28))return null;
    return {reason,compound,key:'call:'+lap+':'+(car.pitStops||0),seconds};
  };
  window.createNeuroRadio = (host) => {
    if (!host) return null;
    const audio = window.createNeuroRadioAudio?.();
    const panel = document.createElement('aside');
    panel.className = 'team-radio'; panel.hidden = true;
    panel.setAttribute('role', 'status'); panel.setAttribute('aria-live', 'polite');
    panel.setAttribute('aria-atomic', 'true');
    const label = document.createElement('strong'), text = document.createElement('span');
    label.textContent = 'RÁDIO DA EQUIPE'; panel.append(label, text); host.append(panel);
    let session, seen = new Set(), until = 0, next = 0, active = null;
    let offer=null, confirmed=false;
    function hideConfirmation(){
      if(!confirmed)return;
      confirmed=false;
      skip.hidden=panel.hidden=true;
    }
    function decline(){
      if(!confirmed)return closeOffer();
      hideConfirmation();
      document.getElementById('race-pit-request').click();
    }
    const accept=document.createElement('button'),skip=document.createElement('button');
    accept.type=skip.type='button';
    accept.hidden=skip.hidden=true;
    panel.append(accept,skip);
    function closeOffer(){
      if(!offer)return;
      offer=null;accept.hidden=skip.hidden=true;panel.hidden=true;
      audio?.stop();
    }
    function confirm(){
      if(!offer || panel.hidden)return false;
      const request=document.getElementById('race-pit-request');
      if(!request || request.disabled)return false;
      document.getElementById('race-pit-compound').value=offer.compound;
      closeOffer();
      request.click();
      return true;
    }
    for(const [button,fn] of [[accept,confirm],[skip,decline]]){
      button.onpointerdown=e=>{if(e.pointerType==='touch'||e.pointerType==='pen'){e.preventDefault();fn();}};
      button.onclick=e=>{
        if(e?.pointerType!=='touch' && e?.pointerType!=='pen')fn();
      };
    }
    function suggest(car,state,now){
      const call=window.neuroPitCall(car,state);
      if(offer && offer.key!==call?.key)closeOffer();
      if(!call || (!offer && (seen.has(call.key) || call.seconds<5)))return false;
      if(!offer){
        seen.add(call.key);active=null;next=now+12000;
        audio?.play(calls[call.reason==='weather'?call.compound:call.reason]);
      }
      const en=window.NeuroI18n?.language==='en-US';
      if(!offer || offer.reason!==call.reason || offer.compound!==call.compound || offer.en!==en){
        const reasons=en?{fuel:'Fuel',service:'Repairs',tyres:'Tires',weather:'Weather'}:
          {fuel:'Combustível',service:'Reparo',tyres:'Pneus',weather:'Clima'};
        const tyre=call.compound==='wet'?(en?'Wet':'Chuva'):(en?'Dry':'Seco');
        text.textContent=(en?'Pit this lap':'Box nesta volta')+' · '+reasons[call.reason]+' · '+tyre;
        accept.textContent=en?'Accept (B)':'Aceitar (B)';
        skip.textContent=en?'Skip':'Agora não';
        offer={...call,en};
      }
      panel.hidden=accept.hidden=skip.hidden=false;
      return true;
    }
    return {
      accept:confirm,
      update(car, state, visible = true, now = performance.now()) {
        if (session !== state.key) { hideConfirmation();closeOffer(); audio?.stop(); session = state.key; seen = new Set(); until = 0; next = 0; active = null; }
        if (!car || state.phase !== 'racing' || car.done || state.drift || !visible) { if(offer && !visible)seen.delete(offer.key); hideConfirmation();closeOffer();if(active)audio?.stop(); panel.hidden = true; active = null; return; }
        if (state.laps===3 && !state.qualifying && car.pitRequested && !car.pitState) {
          if(!confirmed){
            closeOffer();active=null;audio?.stop();
            const en=window.NeuroI18n?.language==='en-US';
            text.textContent=en?'Pit stop confirmed':'Parada confirmada';
            skip.textContent=en?'Cancel (B)':'Cancelar (B)';
            confirmed=true;skip.hidden=panel.hidden=false;
          }
          return;
        }
        hideConfirmation();
        if(suggest(car,state,now))return;
        const tyres = `:${car.pitStops || 0}`;
        const critical = window.NeuroMaintenance?.criticalLevel ?? 15;
        const fluids = car.condition || car.fluidLevels;
        const canWarn = fluids && !car.pitState && !car.pitRequested && !car.engineFailure;
        const opening = openings[state.track?.id];
        const onTrack = !car.pitState && !car.pitExit && !car.pitRequested && !car.cooldown;
        const candidates = [
          ['puncture' + tyres, onTrack && car.tyreBurst, 'Pneu furado. Reduza e entre nos boxes.', 3],
          ['oil' + tyres, canWarn && fluids.oil < critical, 'Óleo em nível crítico. Entre nos boxes.', 3],
          ['coolant' + tyres, canWarn && fluids.coolant < critical, 'Líquido de arrefecimento em nível crítico. Entre nos boxes.', 3],
          ['worn' + tyres, car.tyreWearEnabled && car.tyreLife <= .25 && !car.pitState && !car.pitRequested, 'Pneus no limite. Planeje uma parada.', 2],
          ['wet', car.tyreCompound === 'dry' && car.wetness > .35 && !car.pitState && !car.pitRequested, 'Pista molhada. Considere pneus de chuva.', 2],
          ['opening', opening && onTrack && !car.completedLaps && state.elapsed>=2 && state.elapsed<15, opening, 1],
          ['last-lap', !state.qualifying && state.laps > 1 && car.completedLaps === state.laps - 1, 'Última volta. Mantenha o ritmo!', 1],
          ['forecast', car.weatherMode === 'changing' && state.elapsed >= 20 && state.elapsed < 35 && car.rainIntensity < .01, 'Chuva prevista em breve. Prepare sua estratégia.', 1],
          ['rain', car.rainIntensity > .15 && car.rainIntensity < .65 && car.weatherMode === 'changing' && state.elapsed < 90, 'A chuva começou. Cuidado nas frenagens.', 1],
        ];
        const candidate = candidates.find(([key, condition]) => condition && !seen.has(key));
        if (candidate && (now >= next || candidate[3] === 3 && active?.priority !== 3 || candidate[0] === 'last-lap' && !active)) {
          seen.add(candidate[0]); text.textContent = candidate[2];
          audio?.play(candidate[2]);
          active = { key:candidate[0], priority:candidate[3] }; until = now + 5500; next = now + (candidate[0]==='opening' ? 6500 : 12000);
        }
        // A short trigger window should not cut a spoken announcement in half.
        if (active && (now >= until || active.priority > 1 &&
            !candidates.some(([key, condition]) => key === active.key && condition))) {
          audio?.stop(); active = null;
        }
        panel.hidden = !active;
      },
      hide() { hideConfirmation();closeOffer(); audio?.stop(); panel.hidden = true; active = null; },
    };
  };
})();
