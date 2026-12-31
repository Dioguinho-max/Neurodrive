/* Interface da corrida. O motor de regras também pode ser testado sem navegador. */
(() => {
  'use strict';
  const get = (id) => document.getElementById(id);
  const fpsDisplay = window.createNeuroFPS?.(get('show-fps'), get('game-fps'));
  const updateHUD = window.createRaceHUD(get);
  const drivingReviewUI = window.createNeuroReviewUI?.(get('neuro-race'), get('race-results-improvement'));
  const ghost = window.createNeuroGhost?.();
  if (get('show-ghost') && ghost) { get('show-ghost').checked=ghost.enabled;get('show-ghost').onchange=()=>ghost.setEnabled(get('show-ghost').checked); }
  const minimap = window.createNeuroMinimap?.(get('neuro-race'), get('show-minimap'));
  const teamRadio = window.createNeuroRadio?.(get('neuro-race'));
  const updateSignals = window.createRaceSignals(get);
  // Ferramentas de inspeção são opt-in e não aparecem para o jogador.
  get('race-developer').hidden = !new URLSearchParams(window.location?.search || '').has('dev');
  const audio = window.createNeuroAudio?.();
  function unlockAudio() {
    audio?.unlock().then((ready) => {
      get('race-audio-status').textContent = ready === false ? 'Áudio indisponível; o jogo continua sem som.' : '';
    });
  }
  get('race-sound').onchange = () => {
    audio?.setEnabled(get('race-sound').checked);
    if (get('race-sound').checked) unlockAudio();
  };
  get('race-volume').oninput = () => audio?.setVolume(Number(get('race-volume').value) / 100);
  let track = window.NeuroTrack;
  let race = window.createNeuroRace(track, 'normal', { session: 'qualifying' });
  const replay=window.createNeuroReplay?.();
  let playback=null;
  function exitReplay(){
    audio?.silence();
    playback=null;
    get('neuro-race').classList?.remove('replaying');
    get('replay-controls').hidden=true;
    get('race-results').showModal();
    get('watch-replay').focus();
  }
  get('watch-replay').onclick=()=>{
    if(!replay?.duration)return;
    get('race-results-stay').onclick();
    get('race-results').close();
    playback={time:0,rate:1,paused:false,camera:1,driver:0};
    get('replay-driver').hidden=race.cars.length<2;
    get('replay-driver').textContent='↻ '+race.cars[0].name;
    get('neuro-race').classList?.add('replaying');
    get('replay-controls').hidden=false;
    get('replay-seek').max=replay.duration;
    get('replay-camera').textContent='TV';
    get('replay-pause').textContent='Ⅱ';
    get('replay-speed').textContent='1×';
    get('replay-back').textContent=window.NeuroI18n?.language?.startsWith('en')?'Results':'Resultados';
    get('replay-pause').focus();
  };
  get('replay-back').onclick=exitReplay;
  get('replay-seek').oninput=e=>{playback.time=Number(e.target.value);};
  get('replay-speed').onclick=()=>{
    playback.rate=playback.rate===1?.5:playback.rate===.5?.25:1;
    get('replay-speed').textContent=playback.rate+'×';
  };
  get('replay-driver').onclick=()=>{
    playback.driver=(playback.driver+1)%race.cars.length;
    get('replay-driver').textContent='↻ '+race.cars[playback.driver].name;
  };
  get('replay-camera').onclick=()=>{
    playback.camera=playback.camera%3+1;
    get('replay-camera').textContent=(window.NeuroI18n?.language==='en-US'?['TV','Front','Aerial']:['TV','Frente','Aérea'])[playback.camera-1];
  };
  get('replay-pause').onclick=()=>{
    if(playback.time>=replay.duration)playback.time=0;
    playback.paused=!playback.paused;
    get('replay-pause').textContent=playback.paused?'▶':'Ⅱ';
  };
  let qualifyingGrid = null;
  let botBuildSeed;
  let sessionDifficulty = 'normal';
  let renderer, survivalWatch=null, soloReward=null;
  async function claimSolo(){
    const attempt=soloReward;if(!attempt)return;
    get("race-reward").textContent="Validando recompensa…";
    get("race-reward-retry").hidden=true;
    try{const result=await attempt.finish();if(attempt!==soloReward)return;get("race-reward").textContent=result.reward?"+"+result.reward+" moedas!":result.reason||"Limite diário de moedas atingido.";}
    catch(error){if(attempt!==soloReward)return;get("race-reward").textContent=error.message;get("race-reward-retry").hidden=error.retryable===false;}
  }
  function cycleSurvivor(direction){
    const cars=race.standings().filter(c=>!c.done&&!c.eliminated);
    if(!cars.length)return;
    const index=cars.findIndex(c=>c.id===survivalWatch);
    survivalWatch=cars[(Math.max(0,index)+direction+cars.length)%cars.length].id;
  }
  get('survival-prev').onclick=()=>cycleSurvivor(-1);
  get('survival-next').onclick=()=>cycleSurvivor(1);
  const intro = window.createNeuroIntro?.(get, progress => renderer?.setIntro?.(progress), () => { clearInput(); accumulator = 0; }, () => audio);
  window.bindNeuroQuality(get('race-quality'), (quality) => renderer?.setQuality(quality), get('race-resolution'), value => renderer?.setResolution(value));
  let started = false;
  let paused = false;
  const easterEgg = window.createNeuroEasterEgg?.(get('neuro-race'), () => started && !paused && !intro?.active && race.phase === 'racing' && !race.cars[0].done && race.cars[0].pitState !== 'service');
  let accumulator = 0;
  let previousTime = null;
  let lastTimingUpdate = -1;
  let lastTimingPhase = '';
  let resultsPresented = false;
  let historySession;
  function saveHistory(ranking) {
    if (!started || race.qualifying) return;
    window.NeuroHistory?.record({...historySession, track:track.name, player:race.cars[0], ranking, race});
  }
  let driftVisualMultiplier = 1;
  let driftVisualTotal = 0;
  const returnLabel = seconds => (window.NeuroI18n?.language==='en-US'?'Menu in ':'Menu em ')+seconds+' s';
  let resultsReturnRemaining = null;
  let resultsReturnScheduled = false;
  function returnToMenu() {
    resultsReturnRemaining = null;
    get('race-results-return').hidden = true;
    openMenu();
    window.NeuroGarage?.showPage('race');
    get('mode-shortcut-race').focus({ preventScroll: true });
  }
  let finale = null;
  function clearFinale() {
    finale = null;
    get('race-finale').hidden = true;
    renderer?.setFinishCamera?.(false);
    renderer?.setCeremony?.(null);
  }
  function updateFinale(ranking) {
    const player = race.cars[0];
    const waiting = started && race.qualifying && player.done && race.phase !== 'finished';
    if (!finale && !waiting) { get('race-finale').hidden = true; return; }
    const overlay = get('race-finale');
    overlay.hidden = false;
    overlay.setAttribute('data-stage', waiting ? 'waiting' : 'finished');
    overlay.setAttribute('data-ceremony', String(!race.qualifying && Boolean(finale)));
    get('race-banner').textContent = '';
    get('finale-eyebrow').textContent = `${track.name} · ${race.qualifying ? 'CLASSIFICAÇÃO' : 'BANDEIRADA FINAL'}`;
    const position = ranking.indexOf(player) + 1;
    if (waiting) {
      const remaining = race.cars.filter((car) => !car.done).length;
      get('finale-title').textContent = 'Suas voltas estão registradas';
      get('finale-detail').textContent = `${player.bestLap === null ? 'Sem volta válida' : `Melhor volta ${timeLabel(player.bestLap)}`} · ${remaining} pilotos em pista. Acompanhe os últimos tempos ou encerre a sessão.`;
      get('finale-skip').textContent = 'Encerrar classificação e definir grid';
      get('finale-progress-fill').style.width = '0%';
    } else {
      const reveal = finale.elapsed >= 2200;
      get('finale-title').textContent = race.qualifying
        ? reveal ? (player.bestLap === null ? 'Grid definido' : position === 1 ? 'POLE POSITION' : `Você larga em ${position}º`) : 'Bandeira quadriculada'
        : reveal ? (player.place === 1 ? 'VITÓRIA!' : `${player.place}º LUGAR`) : 'Linha de chegada cruzada';
      get('finale-detail').textContent = race.qualifying
        ? `${player.bestLap === null ? 'Sem volta válida · largada no fim do grid' : `Melhor volta · ${timeLabel(player.bestLap)}`} · Prepare-se para a corrida`
        : `${race.laps} ${race.laps===1?'volta':'voltas'} · Tempo final ${timeLabel(player.finishTime ?? race.elapsed)} · ${player.place <= 3 ? 'Seu lugar no pódio está garantido' : 'Cada disputa conta. A próxima largada espera por você'}`;
      get('finale-skip').textContent = race.qualifying ? 'Ver grid de largada' : 'Ver pódio e resultados';
      const duration = race.qualifying ? 6000 : 12000;
      if (!race.qualifying) {
        get('finale-title').textContent = finale.elapsed < 5000 ? 'Chegada ao pódio' : 'Os três melhores';
        get('finale-detail').textContent = ranking.slice(0, 3).map((car, i) => `${i + 1}º ${car.pilot?.name||car.name}`).join(' · ');
      }
      get('finale-progress-fill').style.width = `${Math.min(100, finale.elapsed / duration * 100)}%`;
      if (finale.elapsed >= duration && !get('race-menu').open) showResults();
    }
  }
  get('finale-skip').onclick = () => {
    if (race.qualifying && race.phase !== 'finished') get('race-end-qualifying').onclick();
    else showResults();
  };
  const career = window.createNeuroCareer();
  const driftCareer = window.createNeuroDriftCareer();
  let driftResult = null;
  let driftOnline = null;
  let driftOnlineSubmitted = false;
  try {
    const savedSetup = window.localStorage?.getItem('neurodrive-drift-setup');
    if (['stable', 'loose'].includes(savedSetup)) get('drift-setup').value = savedSetup;
  } catch {}
  get('drift-setup').onchange = () => {
    try { window.localStorage?.setItem('neurodrive-drift-setup', get('drift-setup').value); } catch {}
  };
  get('drift-board-refresh').onclick = async () => {
    const selectedTrack = get('menu-track').value;
    get('drift-board-status').textContent = 'Buscando ranking…';
    get('drift-board-list').textContent = '';
    try {
      const board = await window.NeuroDriftOnline.board(selectedTrack);
      if (selectedTrack !== get('menu-track').value) return;
      for (const row of board.rows) {
        const item = document.createElement('li');
        item.textContent = `${row.position}. ${row.name} — ${row.score.toLocaleString()} pts`;
        item.setAttribute('translate', 'no');
        if (row.me) item.style.color = '#99f0c8';
        get('drift-board-list').appendChild(item);
      }
      get('drift-board-status').textContent = board.me ? `Sua posição: ${board.me.position} · ${board.me.score} pts` : 'Complete um desafio conectado para entrar no ranking.';
    } catch (error) { get('drift-board-status').textContent = error.message; }
  };

  const challengeModes=['overtake','survival','defense'];
  const timedMode=()=>['overtake','defense'].includes(get('menu-mode').value);
  function updateDriftGoals() {
    window.NeuroChampionshipSetup?.refresh();
    get('drift-menu-goals').hidden = get('menu-mode').value !== 'drift';
    const isRally = get('menu-mode').value === 'rally';
    if(get('rally-setup')){
      get('menu-race-screen').setAttribute('data-rally',String(isRally));
      get('mode-shortcut-rally').setAttribute('aria-pressed',String(isRally));
      get('rally-setup').hidden=get('rally-route').hidden=!isRally;
      if(isRally){
        const line=get('rally-route').querySelector('polyline');
        if(!line.hasAttribute('points')) line.setAttribute('points',window.createNeuroTrack('rally').points.map(p=>p.x+','+p.y).join(' '));
      }
    }
    const isDrift = get('menu-mode').value === 'drift';
    get('drift-setup-panel').hidden = !isDrift;
    get('drift-arena-option').hidden = !isDrift;
    get('drift-arena-option').disabled = !isDrift;
    if (!isDrift && get('menu-track').value === 'arena') get('menu-track').value = 'serra';
    const event=get('menu-mode').value;
    get('menu-track').disabled=['championship','drag','journey'].includes(event);
    for(const key of ['drag','journey','endurance'])get('mode-shortcut-'+key).setAttribute('aria-pressed',String(event===key));
    get('journey-panel').hidden=event!=='journey';
    get('drag-guide').hidden=get('drag-gear-label').hidden=event!=='drag';
    get('endurance-guide').hidden=event!=='endurance';
    if(event==='journey')window.NeuroJourney?.show();
    if(event==='drag')get('menu-track').value='urbano';
    const mode=get('menu-mode').value, challenges=challengeModes.includes(mode);
    get('challenge-options').hidden=!challenges;
    get('mode-shortcut-challenges').setAttribute('aria-pressed',String(challenges));
    get('mode-shortcut-challenges').setAttribute('aria-expanded',String(challenges));
    get('defense-help').hidden=mode!=='defense';
    for(const id of challengeModes)get('mode-shortcut-'+id).setAttribute('aria-pressed',String(mode===id));
    get('mode-shortcut-race').setAttribute('aria-pressed', String(get('menu-mode').value === 'single'));
    get('mode-shortcut-championship').setAttribute('aria-pressed', String(get('menu-mode').value === 'championship'));
    get('mode-shortcut-drift').setAttribute('aria-pressed', String(isDrift));
    const bots=isRally && get('rally-format').value==='bots';
    if(isRally){
      const setup=window.NeuroGarage?.getPlayer?.()?.workshop?.equipped;
      const names=window.NeuroTuning?.parts.filter(p=>p.slot.startsWith('rally')&&p.price&&setup?.[p.slot]===p.id).map(p=>window.NeuroI18n?.t(p.name)||p.name);
      get('rally-installed').textContent=names?.length ? names.join(' · ') : 'Acerto original';
      for(const id of ['rally-level','rally-distance','rally-rules']) get(id).hidden=!bots;
    }
    get('race-menu-play').textContent = bots ? 'Iniciar classificação' : isRally ? 'Iniciar rali' : isDrift ? 'Iniciar Drift' : challengeModes.includes(get('menu-mode').value)?'Iniciar desafio':'Iniciar classificação';
    if(event==='journey'||event==='drag')get('race-menu-play').textContent=event==='drag'?'Iniciar arrancada':'Disputar etapa';
    window.updateNeuroCircuitPreview?.(get);
    get('drift-board-list').textContent = '';
    get('drift-board-status').textContent = '';
    const id = get('menu-track').value;
    const targets = driftCareer.goals[id] || driftCareer.goals.serra;
    get('drift-menu-targets').textContent = targets.map((value, i) =>
      `${['Bronze', 'Prata', 'Ouro'][i]} · ${value.toLocaleString()} pontos`).join('   /   ');
    const best = driftCareer.records[id];
    get('drift-menu-record').textContent = best
      ? `Seu recorde: ${best.score.toLocaleString()} pontos · ${driftCareer.status(id, best.score).medal}`
      : 'Seu primeiro recorde começa aqui. Complete o desafio!';
  }
  let sessionBestBefore = career.records[track.id] ?? null;
  let championship = null;
  let recordNoticeUntil = 0;
  const announcedLaps = new Map();
  const heldKeys = new Set();
  const touches = new Map();
  const keyActions = {
    KeyW: 'accelerate', ArrowUp: 'accelerate',
    KeyS: 'brake', ArrowDown: 'brake',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyE: 'shiftUp', KeyQ: 'shiftDown',
    Space: 'handbrake',
  };

  function timeLabel(time) {
    const minutes = Math.floor(time / 60);
    return `${minutes}:${(time % 60).toFixed(2).padStart(5, '0')}`;
  }

  function clearInput() {
    heldKeys.clear();
    touches.clear();
    document.querySelectorAll('[data-drive]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
  }

  function refreshTiming(ranking) {
    // Dez atualizações por segundo bastam para leitura, sem recriar a tabela a 60 Hz.
    const timingPhase = `${race.phase}/${paused}`;
    if (lastTimingPhase === timingPhase && race.elapsed - lastTimingUpdate < 0.1) return;
    lastTimingPhase = timingPhase;
    lastTimingUpdate = race.elapsed;
    const leader = ranking[0];
    const tower = [];
    get('race-tower-title').textContent = race.qualifying ? 'CLASSIFICAÇÃO · MELHOR VOLTA' : `CORRIDA · ${race.laps} VOLTAS`;
    if(race.survival)get('race-tower-title').textContent='Sobrevivência';
    if(race.defense)get('race-tower-title').textContent='Defesa da ponta';
    if(race.overtake)get('race-tower-title').textContent='Desafio de ultrapassagem';
    get('race-timing-note').textContent = race.qualifying
      ? 'Diferença para a melhor volta da sessão. Aquecimento e voltas inválidas não entram no melhor tempo.'
      : 'Diferença medida na passagem pelo último checkpoint comum com o líder; na chegada, usa o tempo final. — indica dados insuficientes. Tempo total para em cada chegada.';
    get('race-ranking').innerHTML = ranking.map((car, index) => {
      let difference = '—';
      if (race.qualifying) {
        if (car.bestLap !== null && leader.bestLap !== null) difference = index === 0 ? 'Pole' : `+${(car.bestLap - leader.bestLap).toFixed(2)} s`;
      } else if (index === 0) difference = 'Líder';
      else if (car.done && leader.done) difference = `+${(car.finishTime - leader.finishTime).toFixed(2)} s`;
      else {
        const checkpoint = Math.min(car.checkpoint, leader.checkpoint);
        if (checkpoint > 0 && Number.isFinite(car.checkpointTimes[checkpoint]) && Number.isFinite(leader.checkpointTimes[checkpoint])) {
          const gap = car.checkpointTimes[checkpoint] - leader.checkpointTimes[checkpoint];
          difference = gap >= 0 ? `+${gap.toFixed(2)} s` : '—';
        }
      }
      const last = car.lastLap === null ? '—' : timeLabel(car.lastLap);
      const best = car.bestLap === null ? '—' : timeLabel(car.bestLap);
      const towerTime = car.engineFailure ? "DNF" : car.eliminated ? 'Eliminado' : race.qualifying ? best : index === 0 ? timeLabel(car.finishTime ?? race.elapsed) : difference;
      tower.push(`<li data-player="${car.player}"><span>${index + 1}</span><strong>${car.name}</strong><span class="tower-time">${towerTime}</span></li>`);
      const state = car.engineFailure ? "DNF · "+window.NeuroMaintenance.name(car.engineFailure) : car.eliminated ? 'Eliminado' : car.done ? 'Concluído' : !started ? 'Aguardando' : paused ? 'Pausado' : race.phase === 'countdown' ? 'Largada'
        : race.phase === 'finished' ? 'Em pista ao encerrar' : car.cooldown ? 'Reposicionando' : car.invalidLap ? 'Volta inválida' : 'Em pista';
      return `<tr data-player="${car.player}"><td>${index + 1}</td><th scope="row">${car.name}</th>
        <td>${car.done&&!car.engineFailure ? race.laps : Math.max(1, Math.min(race.laps, car.completedLaps + 1))} / ${race.laps}</td>
        <td>${last}${car.lastLapKind && car.lastLapKind !== 'válida' ? `<span class="lap-note">${car.lastLapKind}</span>` : ''}</td>
        <td>${best}</td><td>${timeLabel(car.finishTime ?? race.elapsed)}</td><td>${difference}</td><td>${state}</td></tr>`;
    }).join('');
    get('race-tower-list').innerHTML = tower.join('');
    const updates = ranking.filter((car) => car.completedLaps > (announcedLaps.get(car.id) || 0));
    if (updates.length) {
      get('race-timing-announcement').textContent = updates.map((car) =>
        `${car.name}: volta ${car.completedLaps}, ${timeLabel(car.lastLap)}, ${car.lastLapKind}.`).join(' ');
      updates.forEach((car) => announcedLaps.set(car.id, car.completedLaps));
    }
  }

  function showResults() {
    if (!started || race.phase !== 'finished') return;
    get('race-menu').close();
    clearFinale();
    clearInput();
    window.NeuroResults?.reset();
    const outcome=get('event-outcome'),driver=race.cars[0];
    outcome.hidden=!race.drag&&!race.journey;
    if(race.journey)outcome.textContent=[race.journey.profile.name,race.journey.summary,race.journey.sponsor].filter(Boolean).join(' · ');
    if(race.drag)outcome.textContent=window.neuroDragLabel?.(driver,race.elapsed)||'402 m';
    get('watch-replay').hidden=!replay?.duration||race.qualifying;
    get('overtake-retry').hidden=!race.drag&&!race.rally&&!race.timedChallenge&&!race.survival;
    get('drift-result-medal').hidden = !race.drift;
    get('drift-online-status').hidden = !race.drift;
    get('race-results').setAttribute('data-drift', String(Boolean(race.drift)));
    get('race-results').setAttribute('data-survival',String(Boolean(race.survival)));
    get('race-results-stay').hidden = true;
    get('race-results-improvement').hidden = Boolean(race.drift);
    if(race.rally){
      const en=window.NeuroI18n?.language==='en-US';
      const raw=race.cars[0].finishTime??race.elapsed;
      get('race-results-stage').textContent=track.name+' · '+(en?'Rally':'Rali');
      get('race-results-title').textContent=timeLabel(raw+race.rally.penalty);
      get('race-results-note').textContent=(en?'Stage time ':'Tempo de pista ')+timeLabel(raw)+(en?' · Penalties +':' · Penalidades +')+race.rally.penalty+' s';
    }
    if(race.overtake){
      get('race-results-stage').textContent=track.name+' · Desafio de ultrapassagem';
      get('race-results-title').textContent=race.overtake.success?'Objetivo alcançado!':'Tente mais uma vez';
      get('race-results-note').textContent=race.cars[0].place+'º lugar · '+timeLabel(race.elapsed)+' · Meta: terceiro lugar em 90 segundos.';
    }
    if(race.defense){
      const en=window.NeuroI18n?.language==='en-US';
      get('race-results-stage').textContent=track.name+' · '+(en?'Defend the lead':'Defesa da ponta');
      get('race-results-title').textContent=race.defense.success?'Objetivo alcançado!':'Tente mais uma vez';
      get('race-results-note').textContent=(en?'Time in the lead':'Tempo na liderança')+' · '+(Math.floor(race.defense.leadTicks/6)/10).toFixed(1)+' / '+race.defense.goal+' s';
    }
    if(race.timedChallenge||race.rally){
      get('race-results-improvement').hidden=true;
      for(const id of ['race-results-table','race-podium','race-results-continue','championship-next','championship-results','race-results-return'])get(id).hidden=true;
      get('race-results-close').textContent='Voltar ao menu';
      if(!get('race-results').open)get('race-results').showModal();
      return;
    }
    if (race.drift) {
      if (driftOnline && !driftOnlineSubmitted) {
        driftOnlineSubmitted = true;
        const attempt = driftOnline;
        get('drift-online-status').textContent = 'Validando pontuação no servidor…';
        attempt.finish().then(result => {
          if(result.rewardSkin||result.reward)window.NeuroGarage?.refresh?.();
          if (attempt === driftOnline) get('drift-online-status').textContent = `Pontuação validada: ${result.score} pts · +${result.reward||0} moedas`;
        }).catch(error => {
          if (attempt === driftOnline) { get('drift-online-status').textContent = error.message; get('race-reward-retry').hidden=false; } });
      }
      driftResult ??= driftCareer.record(track.id, race.driftScore.total, race.driftScore.best);
      const award = driftCareer.status(track.id, race.driftScore.total);
      get('drift-result-medal').setAttribute('data-level', String(award.level));
      const format = value => value.toLocaleString('pt-BR');
      const total = race.driftScore.total;
      const recordTitle = driftResult.improved ? driftResult.previous ? 'Novo recorde pessoal' : 'Primeiro recorde' : 'Seu recorde local';
      get('drift-result-medal').innerHTML = `<div class="drift-award-heading"><span class="drift-award-icon" aria-hidden="true">${['◇', '🥉', '🥈', '🥇'][award.level]}</span><div><small>DESAFIO CONCLUÍDO</small><h3>${award.level ? `${award.medal} conquistado!` : 'Cada curva conta'}</h3><p>${award.next ? `Faltam ${format(award.target - total)} pontos para ${award.next}.` : 'Você conquistou todas as metas desta pista.'}</p></div></div>
        <div class="drift-result-targets">${driftCareer.goals[track.id].map((target, i) => `<div data-earned="${total >= target}"><span>${total >= target ? '✓ ' : ''}${['Bronze', 'Prata', 'Ouro'][i]}</span><strong>${format(target)}</strong></div>`).join('')}</div>
        <div class="drift-result-stats"><div><small>MELHOR COMBO</small><strong>${format(race.driftScore.best)} <small>pts</small></strong></div><div><small>${recordTitle}</small><strong>${format(driftCareer.records[track.id]?.score || 0)} <small>pts</small></strong><span>${driftResult.improved ? `${driftResult.previous ? `+${format(total - driftResult.previous)} pontos · ` : ''}${driftResult.persisted ? 'Salvo neste navegador' : 'Não foi possível salvar no navegador'}` : 'Supere sua marca na próxima tentativa'}</span></div></div>`;
      get('race-results-stage').textContent = `${track.name} · Desafio Drift`;
      get('race-results-title').textContent = `${format(total)} pontos`;
      get('race-results-note').textContent = 'Dois minutos. Cada combo fez a diferença.';
      get('race-results-improvement').textContent = '';
      for (const id of ['race-results-table', 'race-podium', 'race-results-continue', 'championship-next', 'championship-results', 'race-results-return']) get(id).hidden = true;
      get('race-results-close').textContent = 'Voltar ao menu';
      if (!get('race-results').open) get('race-results').showModal();
      return;
    }
    const ranking = race.standings();
    if(race.survival){
      get('race-results-stage').textContent=track.name+' · '+(window.NeuroI18n?.t('Sobrevivência')||'Sobrevivência');
      get('race-results-title').textContent=ranking[0].name+' · '+(window.NeuroI18n?.t('Vencedor')||'Vencedor');
      get('race-results-note').textContent='O último sobrevivente venceu. Confira sua recompensa abaixo.';
      get('race-results-improvement').hidden=true;
      get('race-podium').innerHTML=ranking.map(c=>'<div class="survival-result-row" data-place="'+c.place+'"><strong>'+c.place+'º</strong><b>'+String(c.name).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]))+'</b><span>'+timeLabel(c.eliminatedAt??c.finishTime)+'</span></div>').join('');
      get('race-podium').hidden=false;
      for(const id of ['race-results-table','race-results-continue','championship-next','championship-results','race-results-return'])get(id).hidden=true;
      get('race-results-close').textContent='Voltar ao menu';
      if(!get('race-results').open)get('race-results').showModal();return;
    }
    get('race-results-stage').textContent = `${track.name} · ${race.qualifying ? 'Classificação encerrada' : `🏁 Bandeirada · ${race.cars[0].place}º lugar`}`;
    get('race-results-title').textContent = race.qualifying ? 'Grid de largada definido' : 'Os três primeiros';
    get('race-results-note').textContent = race.qualifying
      ? 'A melhor volta válida de cada piloto define a ordem da largada. Pilotos sem tempo ficam no fim do grid.'
      : 'Resultado ao encerrar a prova do jogador. Quem ainda estava em pista é ordenado pelo progresso e não recebe um tempo de chegada.';
    get('race-results-improvement').textContent = window.NeuroAchievements?.improvement(sessionBestBefore === null ? null : Math.round(sessionBestBefore * 1000), race.cars[0].bestLap === null ? null : Math.round(race.cars[0].bestLap * 1000)) || '';
    get('race-results-rows').innerHTML = get('race-ranking').innerHTML;
    get('race-results-table').hidden = !race.qualifying;
    get('race-podium').hidden = race.qualifying;
    if(race.drag){
      get('race-results-title').textContent='402 m · '+(driver.finishTime==null?'DNF':driver.finishTime.toFixed(3)+' s');
      get('race-results-stage').textContent=track.name+' · '+(driver.place?driver.place+'º':'DNF');
      get('race-results-note').textContent=ranking.map(c=>c.name+' · '+(c.finishTime==null?'DNF':c.finishTime.toFixed(3)+' s')).join('    /    ');
      get('race-results-improvement').hidden=true;
      get('race-podium').hidden=true;
    }
    get('race-podium').innerHTML = race.qualifying||race.drag ? '' : [1, 0, 2].map((index) => {
      const car = ranking[index];
      return `<div class="podium-place" data-place="${index + 1}"><strong>${index + 1}º</strong>${car.name}<span>${car.done ? timeLabel(car.finishTime) : 'Em pista'}</span></div>`;
    }).join('');
    get('race-results-continue').hidden = !!race.drag;
    get('race-results-continue').textContent = race.qualifying ? 'Ir para a corrida' : 'Ver classificação completa';
    get('race-results-close').textContent = race.qualifying ? 'Voltar à pista' : 'Voltar ao menu';
    if (!race.qualifying && !resultsReturnScheduled) {
      resultsReturnScheduled = true;
      resultsReturnRemaining = 10000;
      get('race-results-return').textContent = returnLabel(10);
    }
    get('race-results-return').hidden = resultsReturnRemaining === null;
    get('race-results-stay').hidden = resultsReturnRemaining === null;
    if(race.cars[0].engineFailure){
      get('race-results-stage').textContent=track.name+' · DNF';
      get('race-results-title').textContent=window.NeuroI18n?.t('Abandono por falha mecânica.')||'Abandono por falha mecânica.';
      get('race-results-note').textContent=window.NeuroMaintenance.name(race.cars[0].engineFailure)+' · '+(window.NeuroI18n?.language?.startsWith('en')?'Return to Garage → Maintenance':'Volte à Garagem → Manutenção');
      get('race-podium').hidden=true;get('race-results-table').hidden=false;
      get('race-results-continue').hidden=true;
    }
    get('championship-next').hidden = !championship || race.qualifying || championship.stage >= championship.tracks.length - 1;
    get('championship-results').hidden = !championship || race.qualifying;
    if (championship && !race.qualifying) {
      const standings = championship.standings();
      const title = championship.stage === championship.tracks.length - 1 ? `Campeão: ${standings[0].name}` : `Campeonato · etapa ${championship.stage + 1} de ${championship.tracks.length}`;
      get('championship-results').innerHTML = `<h3>${title}</h3><ol>${standings.map((entry) => `<li>${entry.name} — ${entry.points} pontos · ${entry.wins} vitórias</li>`).join('')}</ol><p>Empates: vitórias, depois ordem inicial dos pilotos.</p>`;
    }
    window.NeuroResults?.setup(race,ranking,track);
    if (!get('race-results').open) get('race-results').showModal();
  }

  get('overtake-retry').onclick=()=>startSession(false);
  get('championship-next').onclick = () => {
    if (!championship || race.qualifying || race.phase !== 'finished' || championship.stage >= championship.tracks.length - 1) return;
    const series = championship;
    series.stage++;
    get('race-track').value = series.tracks[series.stage];
    get('race-track').onchange();
    championship = series;
    startSession(true);
  };
  get('race-results-close').onclick = () => { if (race.qualifying) get('race-results').close(); else returnToMenu(); };
  get('race-results-stay').onclick = () => {
    resultsReturnRemaining = null;
    get('race-results-return').hidden = true;
    get('race-results-stay').hidden = true;
  };
  get('race-results').oncancel = (event) => {
    if (!race.qualifying) { event.preventDefault(); returnToMenu(); }
  };
  get('race-results-continue').onclick = () => {
    if (race.qualifying) {
      get('race-results').close();
      startSession(false);
    } else {
      get('race-podium').hidden = true;
      get('race-results-table').hidden = false;
      get('race-results-title').textContent = 'Classificação de todos os pilotos';
      if (resultsReturnRemaining !== null) resultsReturnRemaining = 10000;
      get('race-results-continue').hidden = true;
      get('race-results-close').focus();
    }
  };

  function setPause(value) {
    if (!started || race.phase === 'finished') return;
    paused = value;
    if (paused) audio?.silence();
    else unlockAudio();
    accumulator = 0;
    clearInput();
    get('race-pause').textContent = paused ? 'Continuar (P)' : 'Pausar (P)';
  }

  function openMenu() {
    if (window.NeuroRaceGuide?.active) return;
    if (race.phase === 'finished' && !race.qualifying) {
      started = false;
      paused = false;
      clearFinale();
    }
    minimap?.hide();
    intro?.finish();
    resultsReturnRemaining = null;
    get('race-results-return').hidden = true;
    get('race-menu').setAttribute('data-state', started ? 'pause' : 'home');
    get('menu-state-title').textContent = started ? 'PAUSA · RESPIRE. VOLTE MAIS FORTE.' : 'SEU PRÓXIMO DESAFIO COMEÇA AQUI';
    setPause(true);
    window.updateNeuroPauseSummary?.(race,track);
    clearInput();
    audio?.silence();
    get('race-results').close();
    for (const name of ['track', 'difficulty', 'laps']) get(`menu-${name}`).value = get(`race-${name}`).value;
    updateDriftGoals();
    get('race-menu-resume').hidden = !started;
    get('pause-title').textContent = 'Pausado';
    window.NeuroGarage?.showPage(started && race.phase !== 'finished' ? 'pause' : 'race');
    if (race.phase === 'finished') get('menu-back-pause').hidden = true;
    get('race-menu-resume').textContent = race.phase === 'finished' && race.qualifying ? 'Ir para a corrida' : 'Continuar sessão';
    get('race-menu-restart-note').hidden = !started;
    get('race-menu-status').textContent = !renderer ? 'Não foi possível iniciar o 3D. Use um navegador com WebGL ou explore o Laboratório de IA.'
      : started && race.phase !== 'finished' ? `${track.name} · Sessão pausada — seu progresso está salvo nesta página` : '';
    get('race-menu-play').disabled = !renderer;
    get('menu-records').textContent = 'Recordes deste navegador: ' + window.NeuroTracks.filter(circuit => !circuit.driftOnly).map((circuit) =>
      `${circuit.name}: ${career.records[circuit.id] ? timeLabel(career.records[circuit.id]) : 'sem volta registrada'}`).join(' · ');
    get('menu-end-qualifying').hidden = !started || !race.qualifying || race.phase === 'finished';
    get('menu-recover').hidden = !started || race.drag || race.phase !== 'racing' || race.cars[0].done || race.cars[0].pitExit || Boolean(race.cars[0].pitState);
    if (!get('race-menu').open) get('race-menu').showModal();
    get(started ? 'race-menu-resume' : 'menu-page-race').focus({ preventScroll: true });
    get('race-menu').scrollTop = 0;
  }

  function resumeFromMenu() {
    if (!started) return;
    if (race.qualifying && race.phase === 'finished') return startSession(false);
    get('race-menu').close();
    setPause(false);
    refresh();
    get('race-menu-open').focus();
  }
  get('race-menu-open').onclick = openMenu;
  get('menu-new-event').onclick = () => {
    get('menu-state-title').textContent = 'ESCOLHA SEU PRÓXIMO DESAFIO';
    window.NeuroGarage?.showPage('race');
    get('mode-shortcut-race').focus({ preventScroll: true });
  };
  get('menu-pause-settings').onclick = () => {
    window.NeuroGarage?.showPage('settings');
    get('menu-page-settings').focus({ preventScroll: true });
  };
  get('menu-back-pause').onclick = openMenu;
  get('menu-end-qualifying').onclick = () => {
    get('race-menu').close();
    get('race-end-qualifying').onclick();
  };
  get('menu-recover').onclick = () => {
    resumeFromMenu();
    race.recoverPlayer();
  };
  get('race-menu-resume').onclick = resumeFromMenu;
  let previousLaps=null;
  get('menu-mode').onchange = () => {
    const event=get('menu-mode').value,laps=get('menu-laps');
    if(event==='endurance'){
      previousLaps??=laps.value;
      if(!['20','50'].includes(laps.value))laps.value='20';
    }else if(previousLaps!==null){laps.value=previousLaps;previousLaps=null;}
    for(const option of laps.options||[])option.disabled=event==='endurance'&&Number(option.value)<20;
    const survival=get('menu-mode').value==='survival';
    get('survival-help').hidden=!survival;
    const timed=timedMode();
    const drift = get('menu-mode').value === 'drift';
    if((timed||survival)&&get('menu-track').value==='arena')get('menu-track').value='serra';
    if (drift) get('menu-track').value = 'arena';
    get('drift-help').hidden = !drift;
    updateDriftGoals();
    for (const id of ['menu-laps', 'menu-weather', 'menu-difficulty']) get(id).disabled = (event==='journey'&&id!=='menu-weather')||(event==='drag'&&id!=='menu-difficulty')||drift || ((timed||survival)&&id==='menu-laps')||(survival&&id==='menu-weather');
  };
  get('menu-track').onchange = updateDriftGoals;
  if(get('rally-garage')) get('rally-garage').onclick=()=>{
    window.NeuroGarage?.showPage('store');
    get('workshop-tab-engine').click();
    document.getElementById('workshop-rally-tab')?.click();
  };
  get('menu-page-race')?.addEventListener?.('click',()=>{if(get('menu-mode').value==='rally')updateDriftGoals();});
  if(get('rally-format')) get('rally-format').onchange=updateDriftGoals;
  if(get('mode-shortcut-rally')) get('mode-shortcut-rally').onclick=()=>{
    get('menu-mode').value='rally';
    get('menu-mode').onchange();
    get('rally-route').scrollIntoView({block:'nearest'});
  };
  get('mode-shortcut-challenges').onclick=()=>{
    if(!challengeModes.includes(get('menu-mode').value)){
      get('menu-mode').value='overtake';
      get('menu-mode').onchange();
    }
    get('challenge-options').scrollIntoView?.({block:'nearest'});
  };
  for (const [id, mode] of [['mode-shortcut-journey','journey'],['mode-shortcut-drag','drag'],['mode-shortcut-endurance','endurance'],['mode-shortcut-race', 'single'], ['mode-shortcut-drift', 'drift'], ['mode-shortcut-championship', 'championship'], ['mode-shortcut-overtake','overtake'],['mode-shortcut-survival','survival'],['mode-shortcut-defense','defense']]) {
    get(id).onclick = () => {
      get('menu-mode').value = mode;
      get('menu-mode').onchange();
    };
  }
  get('race-menu').oncancel = (event) => {
    event.preventDefault();
    if(started && paused && get('race-menu').dataset.page==='settings')openMenu();
    else resumeFromMenu();
  };
  get('race-menu-play').onclick = () => {
    if (!renderer) return;
    for (const name of ['track', 'difficulty', 'laps']) get(`race-${name}`).value = get(`menu-${name}`).value;
    const series = get('menu-mode').value === 'championship' ? career.championship(window.NeuroChampionshipSetup?.tracks()) : null;
    if (series) get('race-track').value = series.tracks[0];
    if(get('menu-mode').value==='endurance'&&get('race-laps').value!=='50')get('race-laps').value='20';
    if(get('menu-mode').value==='journey'){
      const event=window.NeuroJourney.start();
      get('race-track').value=event.track;
      get('race-laps').value=String(event.laps);
      get('race-difficulty').value=event.difficulty;
    }
    if(get('menu-mode').value==='drag'){
      get('race-track').value='urbano';get('race-laps').value='1';
    }
    get('race-track').onchange();
    championship = series;
    if (renderer) startSession(true);
    else openMenu();
  };
  if(get('presentation-play'))get('presentation-play').onclick=async()=>{
    const button=get('presentation-play');
    if(!renderer||button.disabled)return;
    button.disabled=true;
    try{
      if(!await window.NeuroPresentation?.instructions())return;
      get('menu-mode').value='single';get('menu-mode').onchange();
      for(const [name,value]of [['track','veloz'],['difficulty','easy'],['laps','1']]){
        get(`menu-${name}`).value=value;get(`race-${name}`).value=value;
      }
      get('menu-weather').value='dry';get('race-transmission').value='automatic';
      championship=null;qualifyingGrid=null;sessionDifficulty='easy';
      get('race-track').onchange();
      if(renderer){startSession(false,true);get('race-transmission').onchange();}
    }finally{button.disabled=!renderer;}
  };
  if(get('presentation-help'))get('presentation-help').onclick=()=>window.NeuroPresentation?.instructions(true);

  function refresh() {
    get('neuro-race').setAttribute('data-overtake',String(!!race.timedChallenge));
    get('neuro-race').setAttribute('data-rally',String(!!race.rally));
    if(get('overtake-hud')){
      const hud=get('overtake-hud');
      const penalty=race.rallyStage && race.cars[0].rally?.notice>0;
      hud.setAttribute('data-rally',String(!!penalty));
      hud.hidden=(!penalty&&!race.timedChallenge)||!started||paused||intro?.active||race.phase==='finished';
      if(penalty){
        const car=race.cars[0],en=window.NeuroI18n?.language==='en-US';
        const message=car.rally.competitive && car.cooldown ?
          (en?'Penalty ':'Penalidade ')+Math.ceil(car.cooldown/60)+' s' :
          (en?'Spectator contact +15 s':'Contato com o público +15 s');
        if(hud.textContent!==message) hud.textContent=message;
      }
      if(race.defense){
        const d=race.defense,en=window.NeuroI18n?.language==='en-US';
        const label=d.leading?(en?'Leading':'Liderando'):(en?'Take the lead':'Assuma a ponta');
        hud.textContent=label+' · '+Math.floor(d.leadTicks/60)+'/'+d.goal+' s · '+Math.max(0,Math.ceil(d.limit-race.elapsed))+(en?' s left':' s restantes');
      }
      if(race.overtake)get('overtake-hud').textContent=Math.max(0,Math.ceil(90-race.elapsed))+' s · '+(race.standings().findIndex(c=>c.id===race.cars[0].id)+1)+'º → 3º';
    }
    const player = race.cars[0];
    if (started && !race.survival && !race.drift && !race.rallyStage && career.record(track.id, player.bestLap)) recordNoticeUntil = Date.now() + 10000;
    const recordNotice = Date.now() < recordNoticeUntil ? `Novo recorde pessoal! ${timeLabel(career.records[track.id])}` : '';
    if (get('race-personal-best').textContent !== recordNotice) get('race-personal-best').textContent = recordNotice;
    player.skin = window.NeuroGarage?.getSkin() || null;
    const ranking = race.standings();
    const survivors = race.survival ? ranking.filter(c => !c.done && !c.eliminated) : [];
    const watching=started&&race.survival&&player.eliminated&&race.phase==='racing';
    if(watching&&!survivors.some(c=>c.id===survivalWatch))survivalWatch=survivors[0]?.id;
    const spectator = watching ? survivors.find(c=>c.id===survivalWatch)||player : started && race.qualifying && player.done && race.phase !== 'finished'
      ? race.cars.find((car) => !car.done && !car.pitExit) || player : player;
    get('survival-watch').hidden=!watching||paused||get('race-menu').open;
    if (watching && get('survival-pilot').textContent !== spectator.name) get('survival-pilot').textContent = spectator.name;
    if (watching) get('survival-prev').disabled=get('survival-next').disabled=survivors.length<2;
    window.updateNeuroSurvival?.(get,race,player.id,started&&!paused&&!intro?.active&&!finale&&!get('race-menu').open);
    if (finale && !race.qualifying) renderer?.setCeremony?.(race.standings(), finale.elapsed);
    easterEgg?.update(renderer);
    renderer?.setGhost?.(!race.survival && started && !paused && !intro?.active && !finale && spectator===player ? ghost?.pose(race,track) : null);
    renderer?.update(race.cars, player, false, spectator, race.phase === 'finished', race.safetyCar);
    window.updateNeuroSafetyHUD?.(get('neuro-race'),race.safetyCar,started&&!paused&&!intro?.active&&!finale&&!get('race-menu').open&&race.phase==='racing',player);
    drivingReviewUI?.update(race.drift || race.survival ? null : player, race.cars, race.qualifying, started && !paused && !intro?.active && !finale && !get('race-menu').open && race.phase === 'racing', race.phase === 'finished', ranking);
    updateHUD(watching?spectator:player, ranking.indexOf(watching?spectator:player) + 1, ranking.length, race.laps, race.elapsed, race.phase, race.qualifying);
    minimap?.update(track, race.cars.filter(c=>!c.eliminated), watching?spectator.id:player.id, started && !paused && !intro?.active && !finale && !get('race-menu').open && !get('race-results').open && race.phase !== 'finished');
    teamRadio?.update(player, { key:race, track, phase:race.phase, laps:race.laps, qualifying:race.qualifying, drift:race.drag||race.drift||!!race.survival, elapsed:race.elapsed }, started && !paused && !intro?.active && !document.hidden);
    get('race-laps').disabled = started && !race.qualifying && race.phase !== 'finished';
    audio?.update(watching?spectator:player, race, started && !paused);
    get('neuro-race').classList?.toggle('rally-mode',Boolean(race.rallyStage));
    get('neuro-race').classList?.toggle('drift-mode', Boolean(race.drift));
    get('drift-hud').hidden = !started || !race.drift || paused || Boolean(intro?.active) || race.phase !== 'racing';
    if (race.drift) {
      const score = race.driftScore, left = Math.max(0, Math.ceil(120 - race.elapsed));
      get('drift-clock').textContent = `DRIFT · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      get('drift-points').textContent = `${score.total.toLocaleString()} guardados`;
      if (score.total > driftVisualTotal && !get('drift-hud').hidden
        && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        get('drift-points').animate?.([
          { transform: 'scale(1)', color: '#f5d88c' },
          { transform: 'scale(1.12)', color: '#ffffff' },
          { transform: 'scale(1)', color: '#f5d88c' },
        ], { duration: 650 });
      }
      driftVisualTotal = score.total;
      const goal = driftCareer.status(track.id, score.total);
      get('drift-goal-label').textContent = goal.next
        ? `${goal.level ? goal.medal + ' · ' : ''}${goal.next}: ${Math.max(0, goal.target - score.total).toLocaleString()} restantes`
        : 'Ouro conquistado!';
      driftCareer.goals[track.id].forEach((target, i, targets) => {
        const previous = i ? targets[i - 1] : 0;
        get(`drift-target-${i}`).textContent = target.toLocaleString('pt-BR');
        get(`drift-step-${i}`).setAttribute('data-earned', String(score.total >= target));
        get(`drift-meter-${i}`).value = Math.max(0, Math.min(100, (score.total - previous) / (target - previous) * 100));
      });
      get('drift-personal-record').textContent = `Recorde local: ${(driftCareer.records[track.id]?.score || 0).toLocaleString()} pontos`;
      get('drift-chain-score').textContent = `+${Math.floor(score.combo).toLocaleString()}`;
      get('drift-multiplier').textContent = `×${score.multiplier}`;
      const progress = score.multiplier >= 8 ? 1 : (score.chain % 3) / 3;
      get('drift-progress-fill').style.transform = `scaleX(${progress})`;
      get('drift-progress').setAttribute('aria-valuenow', String(Math.round(progress * 100)));
      get('drift-next').textContent = score.multiplier >= 8 ? 'MULTIPLICADOR MÁXIMO' : `PRÓXIMO ×${score.multiplier + 1}`;
      get('drift-hud').setAttribute('data-active', String(score.active && !paused && !intro?.active));
      if (score.multiplier > driftVisualMultiplier && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        get('drift-multiplier').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 420 });
      }
      driftVisualMultiplier = score.multiplier;
      get('drift-combo').textContent = score.combo > 0
        ? player.handbrake > .2 ? 'Solte o freio de mão e controle no acelerador' : score.active ? 'DRIFT · mantenha o controle!' : 'Endireite para guardar o combo'
        : player.wallContact || player.offRoad ? 'Combo perdido · volte ao asfalto' : 'Acelere e conecte as curvas!';
      get('race-session').textContent = `${track.name} · Desafio Drift · 2 minutos`;
      get('race-banner').textContent = paused ? 'Pausado' : race.phase === 'countdown' ? String(race.countdown) : '';
      get('race-next').disabled = true; get('race-end-qualifying').disabled = true;
      get('race-recover').disabled = race.drag||!started || race.phase === 'finished';
      get('race-next').hidden = true;
      if (race.phase === 'finished' && !resultsPresented) {
        resultsPresented = true;
        saveHistory(ranking);
        clearInput(); showResults();
      }
      return;
    }
    get('race-speed-lines').style.opacity = String(Math.max(0, player.speed / player.maxSpeed - 0.55) * 0.5);
    const qualifying = race.qualifying;
    const rankingTitle = qualifying ? 'Melhores voltas · ordem do grid' : 'Classificação da corrida';
    if (get('race-ranking-title').textContent !== rankingTitle) get('race-ranking-title').textContent = rankingTitle;
    const playerBest = player.bestLap === null ? 'sem tempo válido' : timeLabel(player.bestLap);
    const phaseLabel = qualifying ? 'Classificação' : 'Corrida';
    const lapLabel = race.rallyStage ? '1 / 1' : player.completedLaps === 0 ? 'aquecimento' : `tentativa ${Math.min(2, player.completedLaps)}/2`;
    let sessionLabel = `${track.name} · ${(track.length / 4000).toFixed(2)} km · ${phaseLabel}`
      + (qualifying ? ` · ${lapLabel} · melhor: ${playerBest}${player.invalidLap ? ' · VOLTA INVALIDADA' : ''}` : ` · ${race.laps} ${race.laps===1?'volta':'voltas'}`);
    if(race.drag)sessionLabel=track.name+' · 402 m';
    if(race.endurance)sessionLabel='Endurance · '+sessionLabel;
    if(race.journey)sessionLabel=(race.cars[0].pilot.name||'Estreante')+' · '+sessionLabel;
    if(race.survival) sessionLabel = track.name+' · '+(window.NeuroI18n?.t('Sobrevivência')||'Sobrevivência');
    if(race.defense) sessionLabel = track.name+' · '+(window.NeuroI18n?.t('Defesa da ponta')||'Defesa da ponta');
    if(race.overtake) sessionLabel = track.name+' · Desafio de ultrapassagem · 90 segundos';
    if (get('race-session').textContent !== sessionLabel) get('race-session').textContent = sessionLabel;
    const banner = !started ? 'Pronto para largar?' : paused ? 'Pausado'
      : player.pitExit ? (player.pitWait > 0 ? 'Aguardando liberação dos boxes' : 'Saída automática dos boxes · limite 60 km/h')
      : player.pitReleasedAt !== undefined && race.elapsed - player.pitReleasedAt < 3 ? (race.rallyStage ? 'Você está no controle · tentativa cronometrada' : 'Você está no controle · volta de aquecimento')
      : race.phase === 'countdown' ? String(race.countdown)
      : race.phase === 'finished' ? (qualifying ? 'Grid definido · pronto para a corrida' : `${player.place}º lugar · ${timeLabel(player.finishTime)}`)
      : qualifying && player.done ? 'Aguardando os tempos dos adversários…'
      : player.cooldown ? (player.rally?.notice ? '' : 'Retornando à pista…') : race.elapsed < 1 ? 'VAI!' : '';
    const signaling = !player.engineFailure && !player.eliminated && started && !paused && !player.pitExit && (race.phase === 'countdown' || player.done && player.place);
    if (!(race.drag&&race.elapsed<1&&race.phase==='racing'&&!paused) && !signaling && get('race-banner').textContent !== banner) get('race-banner').textContent = banner;
    if(race.endurance)window.NeuroLights?.sync(player);
    const dragHud=get('drag-timing');
    dragHud.hidden=!race.drag||paused||intro?.active||race.phase!=='racing';
    if(!dragHud.hidden)dragHud.textContent=window.neuroDragLabel?.(player,race.elapsed)||'402 m';
    updateSignals(player, race, !player.eliminated && started && !paused && !player.pitExit);
    refreshTiming(ranking);
    get('race-end-qualifying').disabled = !started || !qualifying || race.phase === 'finished';
    get('race-recover').disabled = race.drag || !started || player.eliminated || player.pitExit || player.pitState || race.phase === 'finished';
    get('race-next').disabled = !qualifying || race.phase !== 'finished';
    if (qualifying && race.phase === 'finished') qualifyingGrid = race.gridOrder();
    get('race-next').hidden = !started || get('race-next').disabled || !resultsPresented || !!finale;
    if (race.phase === 'finished') {
      get('race-pause').disabled = true;
      get('race-recover').disabled = true;
      if (!resultsPresented) {
        resultsPresented = true;
        saveHistory(ranking);
        if(race.journey)window.NeuroJourney.finish(race.journey,player,race.standings());
        if(soloReward)claimSolo();
        if(race.drag||race.rally||race.timedChallenge){clearInput();showResults();return;}
        if (!qualifying && championship) championship.score(ranking);
        if(player.engineFailure){showResults();return;}
        if (!race.drag&&!race.journey&&!qualifying&&!race.survival&&!window.createNeuroSoloReward) window.NeuroGarage?.finishRace({ elapsed: race.elapsed, completedLaps: player.completedLaps, place: player.place });
        clearInput();
        finale = { elapsed: 0 };
        renderer?.setFinishCamera?.(true);
      }
    }
    updateFinale(ranking);
  }

  let guidePending = false;
  function showDrivingGuide(review) {
    const guide = window.NeuroRaceGuide;
    if (!guide || !started || race.phase === 'finished') return false;
    if (review) resumeFromMenu();
    else refresh();
    const opened = guide.open(race, review, () => {
      clearInput();
      previousTime = null;
      if (review || paused || document.hidden) openMenu();
      else unlockAudio();
    });
    if (opened) {
      accumulator = 0;
      clearInput();
      audio?.silence();
    }
    return opened;
  }
  if (get('menu-driving-guide')) get('menu-driving-guide').onclick = () => showDrivingGuide(true);
  function startSession(qualifying, presentation = false) {
    driftOnline = null;
    driftOnlineSubmitted = false;
    get('drift-online-status').textContent = '';
    driftResult = null;
    get('drift-result-medal').hidden = true;
    driftVisualMultiplier = 1;
    driftVisualTotal = 0;
    const survival=get('menu-mode').value==='survival';
    get('survival-help').hidden=!survival;
    const timed=timedMode();
    const drift = get('menu-mode').value === 'drift';
    const eventMode=get('menu-mode').value;
    const journey=eventMode==='journey'?window.NeuroJourney.start():null;
    const drag=eventMode==='drag',endurance=eventMode==='endurance';
    if(drag||journey){
      qualifying=false;championship=null;
      qualifyingGrid=journey?[2,3,4,5,6,1]:null;
      sessionDifficulty=journey?.difficulty||get('race-difficulty').value;
    }
    survivalWatch=null;
    const rally=track.theme==='rally';
    const rallyBots=rally && get('rally-format').value==='bots';
    if(survival||timed||(rally&&!rallyBots)){qualifying=false;championship=null;qualifyingGrid=null;sessionDifficulty=get('race-difficulty').value;}
    if (drift) { qualifying = false; championship = null; qualifyingGrid = null; }
    easterEgg?.reset();
    intro?.finish();
    sessionBestBefore = career.records[track.id] ?? null;
    resultsReturnRemaining = null;
    resultsReturnScheduled = false;
    get('race-results-return').hidden = true;
    clearFinale();
    recordNoticeUntil = 0;
    get('race-menu').close();
    unlockAudio();
    get('race-results').close();
    resultsPresented = false;
    if (qualifying) {
      sessionDifficulty = get('race-difficulty').value;
      qualifyingGrid = null;
    }
    const workshop = window.NeuroGarage?.getPlayer?.()?.workshop;
    if (qualifying || !qualifyingGrid || journey) botBuildSeed = Math.floor(Math.random()*0x100000000);
    const raceOptions = {
      botBuildSeed,
      maintenance:!presentation&&!qualifying&&!drift&&!timed&&!survival?(workshop?.condition||{}):null,
      night:get('menu-period')?.value==='night',vehicle:'balanced', tuning:workshop?.equipped,
      mode: survival ? 'survival' : timed ? get('menu-mode').value : drift ? 'drift' : 'race',
      driftSetup: get('drift-setup').value === 'loose' ? 'loose' : 'stable',
      session: qualifying ? 'qualifying' : 'race', grid: qualifyingGrid, laps: Number(get('race-laps').value),
      transmission: get('race-transmission').value, pitStart: qualifying, weather: survival?'dry':get('menu-weather').value,
    };
    if(rallyBots) sessionDifficulty=get('rally-difficulty').value;
    if(rally) Object.assign(raceOptions,{mode:rallyBots?'race':'rally',weather:get('rally-weather').value==='rain'?'rain':'dry',
      night:get('rally-period').value==='night',maintenance:null,laps:rallyBots?Number(get('rally-laps').value):1});
    if(drag)Object.assign(raceOptions,{mode:'drag',laps:1,weather:'dry',maintenance:null,transmission:get('drag-gear').value});
    if(journey)Object.assign(raceOptions,{tuning:journey.tuning,laps:journey.laps,maintenance:null});
    if(endurance)Object.assign(raceOptions,{endurance:true,night:false});
    replay?.reset();
    // The policy stays out of the start request. The server reads its own copy.
    const botSeed = workshop?.botPaceV1?.[track.id + '-' + sessionDifficulty];
    race = window.createNeuroRace(track,sessionDifficulty,{...raceOptions,botSeed});
    guidePending = !!window.NeuroRaceGuide && !drag && !drift && !survival && !timed && !!window.NeuroGarage?.getPlayer?.()?.username;
    historySession = {owner:window.NeuroGarage?.getPlayer?.()?.username, mode:eventMode};
    if(journey){
      race.journey=journey;
      const rival=race.cars[1+journey.profile.stage%5];
      journey.rivalId=rival.id;
      rival.name=journey.rival.name;
      rival.tuning={...rival.tuning,...journey.rival.kit};
      race.cars[0].pilot={...journey.profile,sponsorName:journey.sponsor};
    }
    document.querySelectorAll('.race-shift').forEach(b=>b.hidden=!race.cars[0].manual);
    if (!race.cars[0].condition) {
      race.cars[0].fluidLevels = window.NeuroMaintenance?.fluidLevels(workshop?.condition);
    }
    window.NeuroLights?.start(race.cars[0]);
    soloReward=!drag&&!journey&&!rally&&!presentation&&!qualifying&&!drift?window.createNeuroSoloReward?.(race,{...raceOptions,track:track.id,difficulty:sessionDifficulty,laps:Number(get('race-laps').value)})||null:null;
    get('race-reward-retry').onclick=()=>{if(soloReward)claimSolo();else if(driftOnline){driftOnlineSubmitted=false;get('race-reward-retry').hidden=true;showResults();}};
    if (drift && !track.experimental) driftOnline = window.NeuroDriftOnline?.start(race, track.id, race.cars[0].driftSetup);
    get('race-reward').textContent = qualifying ? 'A classificação define o grid. As moedas são concedidas na corrida.' : '';
    get('race-reward-retry').hidden = true;
    window.NeuroGarage?.beginRace(drag || journey || rally || window.createNeuroSoloReward || presentation || qualifying || drift || timed || survival || track.experimental ? null : { track: track.id, laps: race.laps });
    get('race-pit-compound').value = race.cars[0].tyreCompound;
    started = true;
    paused = false;
    accumulator = 0;
    lastTimingUpdate = -1;
    announcedLaps.clear();
    clearInput();
    get('race-start').textContent = 'Reiniciar classificação';
    get('race-pause').textContent = 'Pausar (P)';
    get('race-pause').disabled = false;
    get('race-recover').disabled = false;
    intro?.start(track, qualifying, race.cars[0].weatherMode, drift||drag||race.rally?[]:race.cars.map(c=>({...c,self:c===race.cars[0]})));
    refresh();
  }
  get('race-start').onclick = () => startSession(true);
  get('race-transmission').onchange = () => {
    race.setTransmission(get('race-transmission').value);
    document.querySelectorAll('.race-shift').forEach((button) => { button.hidden = get('race-transmission').value !== 'manual'; });
    try { window.localStorage?.setItem('neurodrive-transmission', get('race-transmission').value); } catch {}
  };
  try {
    const saved = window.localStorage?.getItem('neurodrive-transmission');
    if (['manual', 'automatic'].includes(saved)) get('race-transmission').value = saved;
  } catch {}
  get('race-transmission').onchange();
  get('race-end-qualifying').onclick = () => {
    race.endQualifying();
    paused = false;
    clearInput();
    refresh();
  };
  get('race-next').onclick = () => {
    if (started && race.qualifying && race.phase === 'finished') startSession(false);
  };
  get('race-track').onchange = () => {
    resultsReturnRemaining = null;
    resultsReturnScheduled = false;
    get('race-results-return').hidden = true;
    clearFinale();
    championship = null;
    recordNoticeUntil = 0;
    get('race-results').close();
    resultsPresented = false;
    track = window.createNeuroTrack(get('menu-mode').value==='rally' ? 'rally' : get('race-track').value);
    race = window.createNeuroRace(track, get('race-difficulty').value, { session: 'qualifying' });
    started = false;
    paused = false;
    qualifyingGrid = null;
    accumulator = 0;
    lastTimingUpdate = -1;
    announcedLaps.clear();
    clearInput();
    get('race-start').textContent = 'Iniciar classificação';
    get('race-pause').disabled = true;
    get('race-recover').disabled = true;
    initializeRenderer();
    refresh();
  };
  get('race-pause').onclick = () => { if (paused) resumeFromMenu(); else openMenu(); refresh(); };
  get('race-pit-request').onclick = () => { if (started && !paused) race.requestPit(1, get('race-pit-compound').value); };
  get('race-recover').onclick = () => { if (!paused && !race.drag) race.recoverPlayer(); };

  get('race-safety-test').onclick = () => { if(started&&!paused&&!intro?.active&&race.phase==='racing')race.safety.deploy(true); };

  window.addEventListener('keydown', (event) => {
    if(window.NeuroRaceGuide?.active) return;
    if(playback){if(event.code==='Escape'){event.preventDefault();exitReplay();}return;}
    easterEgg?.keydown(event);
    if (intro?.active) return;
    if (get('race-menu').open && get('race-menu').dataset.page==='pause' && event.code==='KeyP' && !event.repeat) {
      event.preventDefault(); resumeFromMenu(); return;
    }
    if (get('race-menu').open || get('race-results').open) return;
    if (event.code === 'Escape' && !event.repeat) { event.preventDefault(); openMenu(); return; }
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target?.tagName)) return;
    if(event.ctrlKey&&event.code==='KeyD'&&started){event.preventDefault();if(!event.repeat)get('race-safety-test').onclick();return;}
    if (keyActions[event.code] && started) {
      event.preventDefault();
      if (!paused) heldKeys.add(event.code);
      if (!event.repeat) unlockAudio();
    }
    if (event.repeat) return;
    if (event.code === 'KeyP' && !event.repeat) get('race-pause').onclick();
    if (event.code === 'KeyB' && !event.repeat && started && !paused && !teamRadio?.accept?.()) race.requestPit(1, get('race-pit-compound').value);
    if (event.code === 'KeyR' && started && !paused) race.recoverPlayer();
  });
  window.addEventListener('keyup', (event) => heldKeys.delete(event.code));
  window.addEventListener('blur', () => setPause(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });

  document.querySelectorAll('[data-drive]').forEach((button) => {
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('pointerdown', (event) => {
      if (!started || paused) return;
      unlockAudio();
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touches.set(event.pointerId, button.dataset.drive);
      button.setAttribute('aria-pressed', 'true');
    });
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    const release = (event) => {
      touches.delete(event.pointerId);
      button.setAttribute('aria-pressed', String([...touches.values()].includes(button.dataset.drive)));
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });

  function initializeRenderer() {
    window.NeuroGarage?.setPreviewFactory?.(null);
    renderer?.dispose?.();
    renderer = null;
    try {
    renderer = window.createNeuroTrack3D((id) => get(`np-${id}`), {
      track,
      racePresentation: true,
      resolution: Number(get('race-resolution').value), quality: get('race-quality').value,
      speedEffects: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    });
    get('race-start').disabled = false;
    window.NeuroGarage?.setPreviewFactory?.((canvas) => renderer.createPreview(canvas));
  } catch (error) {
    get('race-message').textContent = 'Não foi possível iniciar o 3D. Use um navegador com WebGL ou abra o Laboratório para a versão 2D.';
    get('race-start').disabled = true;
    console.warn(error);
    }
  }
  initializeRenderer();

  const gamepad = window.createNeuroGamepad?.({
    menu: openMenu,
    back: (dialog) => {
      const back = get('menu-back-pause');
      if (dialog === get('race-menu') && !back.hidden) back.click();
      else dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    },
    pit: () => teamRadio?.accept?.() || get('race-pit-request').click(),
    recover: () => get('menu-recover').click(),
    disconnect: () => { if (started) openMenu(); },
  });
  const sectorHUD=window.createNeuroSectorHUD?.(get('neuro-race'));
  const feedback=window.createNeuroDrivingFeedback?.('race',audio,()=>gamepad?.pad());
  let menuIdle = false;
  function frame(time) {
    const delta = previousTime === null ? 0 : Math.min(time - previousTime, 100);
    previousTime = time;
    if(playback){
      if(!playback.paused&&!document.hidden)playback.time=Math.min(replay.duration,playback.time+delta*playback.rate/1000);
      if(playback.time>=replay.duration){playback.paused=true;get('replay-pause').textContent='▶';}
      get('replay-seek').value=playback.time;
      const cars=replay.sample(playback.time);
      const target=cars[playback.driver];
      for(const c of cars)c.broadcast=c===target?playback.camera:0;
      renderer.update(cars,target,false,target);
      audio?.update(target,{phase:'racing'},!playback.paused&&!document.hidden);
      requestAnimationFrame(frame);
      return;
    }
    // Let the first frame clear the HUD and feedback, then leave the GPU to the menu previews.
    const covered = get('race-menu').open && (!started || paused || race.phase === 'finished');
    if (covered && menuIdle) {
      requestAnimationFrame(frame);
      return;
    }
    menuIdle = covered;
    if (window.NeuroRaceGuide?.active) { requestAnimationFrame(frame); return; }
    const presenting = intro?.active;
    intro?.tick(delta);
    if (guidePending && !intro?.active && !paused && started && !document.hidden) {
      guidePending = false;
      if (showDrivingGuide(false)) { requestAnimationFrame(frame); return; }
    }
    if (resultsReturnRemaining !== null && get('race-results').open && !document.hidden) {
      resultsReturnRemaining -= Math.max(0, delta);
      get('race-results-return').textContent = returnLabel(Math.max(0, Math.ceil(resultsReturnRemaining / 1000)));
      if (resultsReturnRemaining <= 0) returnToMenu();
    }
    if (finale && !get('race-menu').open && !document.hidden) finale.elapsed += Math.max(0, delta);
    if (started && !paused && !presenting && race.phase !== 'finished') {
      accumulator += delta;
      const input = { ...gamepad?.input() };
      heldKeys.forEach((key) => { input[keyActions[key]] = true; });
      touches.forEach((action) => { input[action] = true; });
      while (accumulator >= 1000 / 60) {
        race.step(input);
        replay?.record(race);
        if(!race.survival)ghost?.step(race,track);
        accumulator -= 1000 / 60;
      }
    }
    sectorHUD?.(race.cars[0],race.cars,!race.drag&&started&&!paused&&!presenting&&!race.rallyStage&&!race.drift&&!race.survival&&race.phase==='racing'&&!race.cars[0].done,time);
    feedback?.update(race.cars[0],race.cars,started&&!paused&&!presenting&&race.phase==='racing',time);
    refresh();
    fpsDisplay?.tick(time, started && !paused);
    requestAnimationFrame(frame);
  }

  refresh();
  openMenu();
  if (window.location?.hash === '#online-account') {
    window.NeuroGarage?.showPage('account');
    const link = document.createElement('a');
    link.className = 'btn online-return';
    link.href = 'online.html' + window.location.search;
    link.textContent = '← Voltar ao multiplayer';
    get('garage-login-screen').prepend(link);
  }
  window.NeuroBoot?.ready();
  requestAnimationFrame(frame);
})();
