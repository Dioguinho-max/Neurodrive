/* Mesmo painel de pilotagem nos modos local e online. */
(() => {
  'use strict';
  window.createNeuroDriftCareer = () => {
    const key = 'neurodrive-drift-records-v1';
    const goals = { arena: [800, 2400, 5500], serra: [600, 1800, 4000], veloz: [500, 1500, 3500], tecnico: [800, 2200, 5000], urbano: [700, 2000, 4500], costa: [600, 1800, 4000], boreal: [700, 2100, 4600], canion: [800, 2200, 5000] };
    const names = ['Bronze', 'Prata', 'Ouro'], records = {};
    try {
      const data = JSON.parse(window.localStorage?.getItem(key) || '{}');
      for (const id of Object.keys(goals)) {
        const item = data?.[id];
        if (Number.isSafeInteger(item?.score) && item.score > 0
          && Number.isSafeInteger(item.bestCombo) && item.bestCombo >= 0 && item.bestCombo <= item.score) {
          records[id] = { score: item.score, bestCombo: item.bestCombo,
            date: typeof item.date === 'string' && Number.isFinite(Date.parse(item.date)) ? item.date : null };
        }
      }
    } catch {}
    return {
      goals, records,
      status(id, score) {
        const thresholds = goals[id] || goals.serra;
        const total = Number.isFinite(score) ? Math.max(0, score) : 0;
        const level = thresholds.filter(value => total >= value).length;
        return { level, medal: level ? names[level - 1] : 'Sem medalha',
          next: level < 3 ? names[level] : null, target: thresholds[Math.min(level, 2)] };
      },
      record(id, score, bestCombo) {
        const previous = records[id]?.score || 0;
        if (!Object.hasOwn(goals, id) || !Number.isSafeInteger(score) || score <= previous
          || !Number.isSafeInteger(bestCombo) || bestCombo < 0 || bestCombo > score) return { improved: false, previous };
        records[id] = { score, bestCombo, date: new Date().toISOString() };
        let persisted = false;
        try { if (window.localStorage) { window.localStorage.setItem(key, JSON.stringify(records)); persisted = true; } } catch {}
        return { improved: true, previous, persisted };
      },
    };
  };
  window.createNeuroCareer = () => {
    const key = 'neurodrive-personal-laps-v1';
    let records = {};
    try {
      const saved = JSON.parse(window.localStorage?.getItem(key) || '{}');
      for (const id of ['serra', 'veloz', 'tecnico', 'urbano', 'costa', 'canion', 'boreal']) if (Number.isFinite(saved?.[id]) && saved[id] > 0) records[id] = saved[id];
    } catch {}
    return {
      records,
      record(track, time) {
        if (!['serra', 'veloz', 'tecnico', 'urbano', 'costa', 'canion', 'boreal'].includes(track) || !Number.isFinite(time) || time <= 0 || records[track] <= time) return false;
        records[track] = time;
        try { window.localStorage?.setItem(key, JSON.stringify(records)); } catch {}
        return true;
      },
      championship(selectedTracks) {
        const allowed = ['serra','veloz','tecnico','urbano','costa','canion','boreal'];
        const chosen = Array.isArray(selectedTracks) ? selectedTracks.filter(id => allowed.includes(id)).slice(0,7) : [];
        const tracks = chosen.length >= 2 ? chosen : ['serra','veloz','tecnico'];
        const totals = new Map(), scored = new Set();
        return { stage: 0, tracks,
          score(ranking) {
            if (scored.has(this.stage)) return;
            scored.add(this.stage);
            ranking.forEach((car, index) => {
              const entry = totals.get(car.id) || { id: car.id, name: car.name, points: 0, wins: 0 };
              if(!car.engineFailure)entry.points += [25, 18, 15, 12, 10, 8][index] || 0;
              if (!car.engineFailure&&index === 0) entry.wins++;
              totals.set(car.id, entry);
            });
          },
          standings: () => [...totals.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.id - b.id),
        };
      },
    };
  };
  // Preferência do dispositivo compartilhada pelos modos local e online.
  window.bindNeuroQuality = (select, apply, resolution, resize) => {
    const levels = ['minimal','performance','high','ultra'];
    const sizes = ['540','720','1080','1440'];
    const read = (key, allowed, fallback) => {
      try {
        const value = window.localStorage?.getItem(key);
        if (allowed.includes(value)) return value;
      } catch {}
      return fallback;
    };
    function bind(node, key, allowed, fallback, update) {
      node.value = read(key, allowed, fallback);
      node.onchange = () => {
        if (!allowed.includes(node.value)) node.value = fallback;
        try { window.localStorage?.setItem(key, node.value); } catch {}
        update(node.value);
      };
    }
    bind(select, 'neurodrive-graphics', levels, 'performance', value => {
      if (resolution) {
        try { window.localStorage?.setItem('neurodrive-resolution',resolution.value); } catch {}
      }
      apply(value);
    });
    if (resolution) bind(resolution, 'neurodrive-resolution', sizes,
      sizes[levels.indexOf(select.value)], value => resize(Number(value)));
  };
  window.createRaceSignals = (get) => (car, race, active = true) => {
    if (!active) return;
    const banner = get('race-banner');
    const markup = (html) => { if (banner.innerHTML !== html) banner.innerHTML = html; };
    if (race.phase === 'countdown') {
      const count = race.startLights || Math.min(5, Math.max(1, 6 - race.countdown));
      markup(`<span class="start-lights" aria-label="${count} de 5 luzes acesas">${Array.from({ length: 5 }, (_, i) => `<i class="start-light${i < count ? ' lit' : ''}" aria-hidden="true"></i>`).join('')}</span>`);
    } else if (car.done && !car.disconnected && car.place) {
      markup(`<span class="finish-signal"><span class="chequered-flag" aria-hidden="true"></span> BANDEIRADA · ${Number(car.place)}º LUGAR</span>`);
    } else if (race.phase === 'racing' && race.elapsed < 1) {
      if(car.drag)markup('<span class="start-lights" aria-label="GO">'+ '<i class="start-light" style="background:#5dffa3;box-shadow:0 0 18px #58ffad"></i>'.repeat(5)+'</span>');
      else banner.textContent = 'VAI!';
    }
  };
  window.createRaceHUD = (get) => {
    // Both race modes share this HUD. Avoid waking layout and translation observers
    // when a gauge or a pit control still shows the same value.
    function text(node, value) {
      if (node.textContent !== value) node.textContent = value;
    }
    function attr(node, key, value) {
      if (node.getAttribute?.(key) !== value) node.setAttribute(key, value);
    }
    function disabled(node, value) {
      if (node.disabled !== value) node.disabled = value;
    }
    const fluids = get('race-fluids');
    function gauge(id) {
      const node = get(id), value = get(id + '-value');
      let previous;
      return (level, warning, name) => {
        const percent = Math.max(0, Math.min(100, Math.floor(level))) + '%';
        const label = name + ' ' + percent;
        if (label === previous) return;
        previous = label;
        text(value, percent);
        node.style?.setProperty?.('--level',percent);
        attr(node, 'aria-label', label);
        attr(node, 'data-level', level < (window.NeuroMaintenance?.criticalLevel ?? 15) ? 'critical' : level < warning ? 'low' : 'normal');
      };
    }
    const oil = gauge('race-oil'), coolant = gauge('race-coolant');
    const fuelNode=get('race-fuel'),fuelGauge=gauge('race-fuel');
    const fullLevels = window.NeuroMaintenance?.fluidLevels();
    function updateFluids(condition) {
      const available = Number.isFinite(condition?.oil) && Number.isFinite(condition?.coolant);
      if (fluids.hidden === available) fluids.hidden = !available;
      if (!available) return;
      const maintenance = window.NeuroMaintenance;
      oil(condition.oil, maintenance.lowOil, maintenance.name('oil'));
      coolant(condition.coolant, maintenance.lowCoolant, maintenance.name('coolant'));
    }
    const temperature = get('pit-temperature');
    const choice = get('race-pit-compound');
    const tyreButtons = [['dry', get('pit-tyre-dry')], ['wet', get('pit-tyre-wet')]];
    function syncTyres() {
      for (const [value, button] of tyreButtons) if (button) {
        disabled(button, Boolean(choice?.disabled));
        attr(button, 'aria-pressed', String((choice?.value || 'dry') === value));
      }
    }
    for (const [value, button] of tyreButtons) if (button) button.onclick = () => {
      if (!choice || choice.disabled) return;
      choice.value = value; syncTyres();
    };
    return (car, position, total, laps, elapsed, phase = 'racing', qualifying = false) => {
    updateFluids(car.condition ?? car.fluidLevels ?? fullLevels);
    if(fuelNode){
      const active=Number.isFinite(car.fuelLevel);
      if(fuelNode.hidden===active)fuelNode.hidden=!active;
      if(active)fuelGauge(car.fuelLevel*100,28,window.NeuroI18n?.language?.startsWith('en')?'Fuel':'Combustível');
    }
    const panel = get('race-pit-panel');
    if (panel) {
      const hidden = Boolean((laps === 3 && !qualifying) || (!car.tyreWearEnabled && !car.condition && !(car.fuelLevel<.28)) || car.done || phase === 'finished');
      if (panel.hidden !== hidden) panel.hidden = hidden;
      attr(panel, 'data-pit-active', String(Boolean(car.pitState || car.pitRequested)));
      const life = Math.ceil((car.tyreLife ?? 1) * 100);
      attr(panel, 'data-condition', car.tyreBurst ? 'burst' : life <= 10 ? 'critical' : life <= 30 ? 'worn' : 'normal');
      text(get('race-tyres'), car.tyreBurst ? 'PNEU ESTOURADO' : `${car.tyreCompound === 'wet' ? 'Chuva' : 'Seco'} · ${life}%`);
      const compound = get('race-pit-compound');
      if (compound) disabled(compound, Boolean(car.pitState || car.pitRequested));
      syncTyres();
      const rain = get('weather-rain');
      if (rain) { rain.style.opacity = String(car.rainIntensity || 0); attr(rain, 'data-active', String(Boolean(car.rainIntensity))); }
      window.NeuroWeather?.update(car.rainIntensity, car.speed);
      const meter = get('race-tyre-life');
      if (Number(meter.value) !== life) meter.value = life;
      const en=window.NeuroI18n?.language?.startsWith('en');
      if(temperature){
        const hot=car.temperature>=115;
        const show=Number.isFinite(car.temperature) && !!car.condition;
        if(temperature.hidden===show)temperature.hidden=!show;
        if(show){
          text(temperature,Math.round(car.temperature)+' °C');
          attr(temperature,'data-hot',String(hot));
        }
      }
      attr(panel,'data-engine-warning',String(!!car.engineFault));
      const next=(car.pitCompound||compound?.value)==='wet'?(en?'Wet':'Chuva'):(en?'Dry':'Seco');
      let status = '';
      if(car.pitState==='service') status=(en?'Service · ':'Serviço · ')+Math.ceil(car.pitTimer/60)+' s';
      else if(car.pitState) status=en?'Autopilot · 60 km/h':'Piloto automático · 60 km/h';
      else if(car.pitRequested) status=(en?'Confirmed · ':'Confirmado · ')+next;
      else if(car.tyreBurst) status=en?'Pit now':'Entre nos boxes';
      else if(car.engineFault) status=window.NeuroMaintenance.name(car.engineFault)+(en?' · Pit now':' · Vá aos boxes');
      else if(life<=10) status=en?'Change tires now':'Troque os pneus agora';
      else if(life<=30) status=en?'Reduced grip':'Aderência reduzida';
      if(car.fuelLevel<.28 && !car.pitState && !car.pitRequested && !car.engineFault && !car.tyreBurst && life>10){
        status=window.NeuroI18n?.language?.startsWith('en')?'Low fuel · pit to refuel':'Pouco combustível · reabasteça nos boxes';
      }
      text(get('race-pit-status'), status);
      const button = get('race-pit-request');
      disabled(button, phase !== 'racing' || Boolean(car.pitState || car.cooldown || car.done));
      text(button, car.pitState ? 'Equipe trabalhando' : car.pitRequested ? 'Cancelar parada (B)' : 'Chamar boxes (B)');
      window.NeuroMobilePit?.update(car, phase);
      window.updateNeuroPitStrategy?.(panel,car,compound?.value);
    }
    const rpm = Math.max(0, Math.min(8000, Number(car.rpm) || 0));
    attr(get('race-rpm-fill'), 'stroke-dashoffset', String(100 - rpm / 80));
    attr(get('race-instruments'), 'data-redline', String(rpm >= 7500));
    text(get('race-rpm'), `${Math.round(rpm / 100) * 100} rpm`);
    text(get('race-gear'), car.gear === 0 ? 'R' : String(car.gear || 1));
    const drafting=phase==='racing' && !car.done && !car.pitState && !car.pitExit && !car.offRoad && car.slipstream>.2;
    attr(get('race-instruments'), 'data-drafting',String(drafting));
    text(get('race-drive-mode'), drafting ? (window.NeuroI18n?.t('Vácuo') || 'Vácuo') : car.manual ? 'MANUAL' : 'AUTO');
    text(get('race-speed'), String(Math.round(Math.abs(car.speed) * 54)));
    text(get('race-position'), `${position} / ${total}`);
    text(get('race-lap'), `${Math.max(1, Math.min(laps, car.completedLaps + 1))} / ${laps}`);
    text(get('race-time'), `${Math.floor(elapsed / 60)}:${(elapsed % 60).toFixed(2).padStart(5, '0')}`);
    };
  };
})();
