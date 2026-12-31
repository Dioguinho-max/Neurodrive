(() => {
  'use strict';
  const seen = new Set();
  const account = () => window.NeuroGarage?.getPlayer?.();
  const t = (pt,en) => window.NeuroI18n?.language === 'en-US' ? en : pt;
  const get = id => document.getElementById(id);
  const review = get('menu-driving-guide');
  function label() { review.textContent = t('Guia de pilotagem','Driving guide'); }
  label();
  window.addEventListener('neurodrive:language',label);

  const dialog = document.createElement('dialog');
  dialog.id = 'driving-guide';
  dialog.translate = false;
  dialog.setAttribute('aria-labelledby','driving-title');
  dialog.setAttribute('aria-describedby','driving-tip');
  dialog.innerHTML = `
    <div class="guide-ring"></div>
    <section>
      <header><small></small><b></b></header>
      <progress></progress>
      <div aria-live="polite"><h2 id="driving-title"></h2><p id="driving-tip"></p></div>
      <div class="driving-keys" aria-hidden="true"></div>
      <footer><button type="button"></button><button type="button"></button><button type="button" autofocus></button></footer>
    </section>`;
  document.body.append(dialog);
  const card = dialog.querySelector('section');
  const ring = dialog.querySelector('.guide-ring');
  const progress = dialog.querySelector('progress');
  const [skip,back,next] = dialog.querySelectorAll('button');
  let steps, index, onFinish, owner;

  function position() {
    if (!dialog.open) return;
    const {width:w,height:h} = dialog.getBoundingClientRect();
    const {width:cw,height:ch} = card.getBoundingClientRect();
    const r = steps[index].target?.getBoundingClientRect();
    const visible = r && r.width && r.height && r.bottom>0 && r.right>0 && r.left<w && r.top<h;
    ring.hidden = !visible;
    let x=(w-cw)/2, y=(h-ch)/2;
    if (visible) {
      Object.assign(ring.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
      const candidates = [
        [x,r.bottom+18], [x,r.top-ch-18], [r.right+18,y], [r.left-cw-18,y]
      ];
      const fit = candidates.find(([a,b])=>a>=8 && b>=8 && a+cw<=w-8 && b+ch<=h-8);
      if (fit) [x,y]=fit;
      else ring.hidden=true;
    }
    dialog.classList.toggle('no-target',ring.hidden);
    card.style.left=x+'px';
    card.style.top=y+'px';
  }

  function show() {
    const step=steps[index];
    dialog.querySelector('small').textContent=t('GUIA DE PILOTAGEM','DRIVING GUIDE');
    dialog.querySelector('b').textContent=(index+1)+' / '+steps.length;
    progress.max=steps.length;
    progress.value=index+1;
    get('driving-title').textContent=step.title;
    get('driving-tip').textContent=step.tip;
    const keys=dialog.querySelector('.driving-keys');
    keys.replaceChildren();
    for (const label of step.keys) {
      const key=document.createElement('kbd');
      key.textContent=label;
      keys.append(key);
    }
    back.disabled=index===0;
    back.textContent=t('Voltar','Back');
    skip.textContent=t('Pular','Skip');
    next.textContent=index===steps.length-1?t('Concluir','Finish'):t('Próximo','Next');
    card.scrollTop=0;
    position();
    next.focus({preventScroll:true});
  }

  function finish() {
    if (!dialog.open) return;
    dialog.close();
    if (owner && account()?.username===owner) {
      seen.add(owner);
      // A failed save must never block the grid. A later visit can retry.
      window.NeuroGarage.completeTutorial().catch(()=>seen.delete(owner));
    }
    onFinish();
  }
  skip.onclick=finish;
  back.onclick=()=>{if(index>0){index--;show();}};
  next.onclick=()=>{if(index+1===steps.length)finish();else {index++;show();}};
  dialog.oncancel=e=>{e.preventDefault();finish();};
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      if(!e.repeat)(e.key==='ArrowRight'?next:back).click();
    }
  };
  const resize=new ResizeObserver(position);
  resize.observe(dialog);
  resize.observe(card);

  function open(race,manual,done) {
    const player=account();
    if(dialog.open || (!manual && (!player?.username || player.tutorialComplete || seen.has(player.username))))return false;
    owner=manual?null:player.username;
    onFinish=done;
    steps=[];
    index=0;
    const add=(selector,title,tip,optional=false,keys=[])=>{
      const target=selector && document.querySelector('#neuro-race '+selector);
      if(optional && !target?.getClientRects().length)return;
      steps.push({target,title,tip,keys});
    };
    const pad=Array.from(navigator.getGamepads?.()||[]).some(p=>p?.connected && p.mapping==='standard');
    const touch=!pad && !!document.querySelector('#neuro-race .touch-pedals')?.getClientRects().length;
    const car=race.cars[0];
    if(race.qualifying){
      add('.drive-session',t('Conquiste seu lugar no grid','Earn your grid spot'),race.rallyStage
        ?t('A saída dos boxes é automática. Sua volta cronometrada define a posição de largada.','Pit exit is automatic. Your timed lap sets your starting position.')
        :t('O carro sai dos boxes sozinho. Aqueça os pneus na primeira volta. A melhor das duas tentativas seguintes define sua posição.','The car leaves the pits automatically. Warm up on lap one. Your best time over the next two laps sets your grid spot.'));
    }else if(!manual){
      add('#race-banner',t('Prepare a largada','Get ready to race'),t('O relógio está parado durante o guia. Quando as luzes se apagarem, acelere.','The clock is stopped during the guide. Accelerate when the lights go out.'));
    }
    add(touch?'.touch-pedals':null,t('Acelere e freie','Accelerate and brake'),pad
      ?t('RT/R2 acelera e LT/L2 freia. Reduza a velocidade antes da curva.','RT/R2 accelerates and LT/L2 brakes. Slow down before turning.')
      :touch?t('O pedal alto acelera e o menor freia. Freie antes da curva e volte a acelerar na saída.','The tall pedal accelerates and the shorter one brakes. Brake before a bend and accelerate on exit.')
      :t('W ou ↑ acelera. S ou ↓ freia. Reduza antes da curva e volte a acelerar na saída.','W or ↑ accelerates. S or ↓ brakes. Slow down before a bend and accelerate on exit.'),false,touch?[]:pad?['RT / R2','LT / L2']:['W  ↑','S  ↓']);
    add(touch?'.touch-arrows':null,t('Faça a curva','Take the corner'),pad
      ?t('Vire com o analógico esquerdo. Volte ao centro aos poucos na saída.','Steer with the left stick. Ease it back to center on exit.')
      :touch?t('Use o polegar esquerdo para virar. Mantenha o direito nos pedais para acelerar e virar ao mesmo tempo.','Steer with your left thumb. Keep your right thumb on the pedals to steer and accelerate together.')
      :t('Use A e D ou ← e →. Em alta velocidade, dê toques curtos para corrigir a direção.','Use A and D or ← and →. At high speed, tap to make small corrections.'),false,touch?[]:pad?['◀  L  ▶']:['A  ←','D  →']);
    add('#race-instruments',t('Velocidade e marchas','Speed and gears'),car.manual
      ?t('Troque antes da faixa vermelha. Para subir e reduzir, use ','Shift before the red zone. To shift up and down, use ')+(pad?'RB/R1 · LB/L1':touch?'+ / −':'E / Q')+'.'
      :t('O número maior mostra os km/h. O arco indica o giro do motor. No automático, o carro troca as marchas sozinho.','The large number shows km/h. The arc tracks engine rpm. Automatic transmission shifts for you.'));
    add('.race-minimap',t('Antecipe as curvas','Look ahead'),t('A seta verde é você. Os pontos brancos são os outros pilotos. Procure a próxima curva antes de frear.','The green arrow is you. White dots are other drivers. Look for the next bend before braking.'),true);
    add('.race-tower',t('Acompanhe a disputa','Follow the field'),race.qualifying
      ?t('Sua linha aparece em verde. Compare sua melhor volta válida com os tempos dos rivais.','Your row is green. Compare your best valid lap with the other drivers’ times.')
      :t('Sua linha aparece em verde. Os intervalos mostram a diferença entre os carros nos pontos de controle.','Your row is green. Gaps show the time between cars at checkpoints.'),true);
    add('#race-fluids',t('Cuide do carro','Watch the car'),t('Confira óleo, combustível e arrefecimento. Se um indicador baixar, planeje a parada com a equipe.','Check oil, fuel and coolant. If a level drops, plan a stop with your crew.'),true);
    if(!race.drag&&!race.drift&&!race.survival&&!race.timedChallenge&&!race.rally){
      add('#race-pit-panel',t('Ouça o chefe de equipe','Listen to your crew'),t('Na corrida, a equipe pode sugerir uma parada. Aceite pelo aviso para preparar os boxes. Na entrada, o piloto automático assume.','In the race, your crew may suggest a stop. Accept the prompt to prepare the pit crew. The car takes over on pit entry.'),false,[t('Exemplo · Aceitar','Example · Accept'),pad?'X / □':touch?t('Toque','Tap'):'B']);
    }
    add('#race-menu-open',t('Pausa e ajuda','Pause and help'),race.drag?t('Abra a pausa para rever o guia ou ajustar o jogo.','Pause to revisit the guide or change settings.'):t('Abra a pausa para rever este guia, ajustar o jogo ou reposicionar o carro caso fique preso.','Pause to revisit this guide, change settings or recover a stuck car.'));
    dialog.showModal();
    show();
    return true;
  }
  window.NeuroRaceGuide={open,get active(){return dialog.open;}};
})();
