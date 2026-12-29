(() => {
  const menu = document.getElementById('race-menu');
  const root = document.getElementById('menu-race-screen');
  const tabs = [...root.querySelectorAll('.setup-step-tabs button')];
  const t = (pt, en) => window.NeuroI18n?.language === 'en-US' ? en : pt;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'menu-guide-start';
  trigger.translate = false;
  trigger.setAttribute('aria-haspopup','dialog');
  function label() { trigger.textContent = t('ⓘ  Guia completo','ⓘ  Full tour'); }
  label();
  window.addEventListener('neurodrive:language', label);
  root.prepend(trigger);

  const guide = document.createElement('dialog');
  guide.id = 'menu-guide';
  guide.translate = false;
  guide.setAttribute('aria-labelledby','guide-title');
  guide.setAttribute('aria-describedby','guide-tip');
  guide.innerHTML = `
    <div class="guide-ring"></div>
    <div hidden class="guide-example"></div>
    <section>
      <header><select></select><small></small></header>
      <div aria-live="polite">
        <h2 id="guide-title"></h2>
        <p id="guide-tip"></p>
      </div>
      <footer><button type="button"></button><button type="button"></button><button type="button" autofocus></button></footer>
    </section>`;
  document.body.append(guide);
  const ring = guide.querySelector('.guide-ring');
  const card = guide.querySelector('section');
  const [skip, back, next] = guide.querySelectorAll('button');
  const nav = menu.querySelector('.menu-pages');
  let steps, index, stage, scroll, target;

  function position() {
    if (!guide.open || !target) return;
    const {width, height} = guide.getBoundingClientRect();
    const gap = 16;
    const header = nav.getBoundingClientRect();
    const top = Math.max(8, Math.min(header.bottom, header.height + 24) + 8);
    const box = target.getBoundingClientRect();
    const space = height - card.offsetHeight - gap - 10;
    if (target !== demo && !nav.contains(target)) {
      const y = Math.max(top, (top + space - box.height) / 2);
      if (Math.abs(box.top-y)>1) menu.scrollTop += box.top - y;
    }
    const r = target.getBoundingClientRect();
    Object.assign(ring.style, {left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    const x = Math.max(8, Math.min(width-card.offsetWidth-8, r.left+(r.width-card.offsetWidth)/2));
    const below = height-r.bottom, above = r.top;
    const y = below >= card.offsetHeight+gap+6 || below > above
      ? Math.min(height-card.offsetHeight-6, r.bottom+gap)
      : Math.max(6, r.top-gap-card.offsetHeight);
    card.style.left = x+'px';
    card.style.top = y+'px';
  }

  const get = id => document.getElementById(id);
  const chapter = guide.querySelector('select');
  const demo = guide.querySelector('.guide-example');
  const meter = guide.querySelector('small');
  const mode = get('menu-mode');
  const track = get('menu-track');
  const laps = get('menu-laps');
  let saved;

  // Each chapter routes to a menu page. Examples never send inputs to the race or server.
  function itinerary() {
    const list = [];
    chapter.replaceChildren();
    chapter.setAttribute('aria-label',t('Capítulo','Chapter'));
    function part(name, page, entries) {
      if (list.at(-1)?.name !== name) chapter.add(new Option(name, list.length));
      const start = chapter.lastElementChild.value;
      // Chapters can combine live controls and simulated events.
      for (const [selector,title,tip,choice,tab=0] of entries) {
        list.push({name,start,page,selector,title,tip,choice,tab});
      }
    }
    const signedIn = !!window.NeuroGarage?.getPlayer?.();
    part(t("Piloto","Driver"),"account",[
      ["#menu-page-account", t("Seu piloto","Your driver"),
        t("Entre para guardar suas moedas, pinturas e conquistas na conta. Você também pode jogar como visitante.","Sign in to save coins, liveries and achievements. You can also play as a guest.")],
      ["#auth-register-mode, #account-tab-career", t("Seu perfil","Your profile"),
        t("Crie seu piloto em 3D junto com a conta. Em Piloto → Carreira, altere o visual e escolha contratos e patrocínios.","Create a 3D driver when signing up. In Driver → Career, change your look and manage teams and sponsors.")],
      ...signedIn ? [
        ["#driver-apply",t("Visual do piloto","Driver appearance"),
          t("Gire a prévia 3D e ajuste o macacão, o capacete e a comemoração. Salve para usar em outro dispositivo.","Rotate the 3D preview and choose your suit, helmet and celebration. Save to use them on another device."),"career"],
        ["#driver-computer",t("Equipes e parcerias","Teams and partners"),
          t("No computador, veja gráficos, leia propostas antes de assinar e confira as multas da carreira.","Open the computer to view charts, read offers before signing and check career fines."),"career"],
        ["#account-tab-achievements", t("Metas e recompensas","Goals and rewards"),
        t("Confira suas medalhas e acompanhe o progresso dos desafios para desbloquear recompensas.","Check medals and follow challenge progress to unlock rewards.")]] : [],
    ]);
    part(t("Garagem","Garage"),"store",[
      ["#workshop-tab-paint", t("Escolha sua pintura","Pick a livery"),
        t("Use a prévia 3D para girar o carro. Compare a pintura com a atual antes de gastar moedas.","Rotate your car in the 3D preview. Compare liveries before spending coins."), "paint"],
      ["#garage-wheels", t("Aros e carroceria","Wheels and bodywork"),
        t("Escolha o desenho e a cor dos aros. Ajuste também aerofólio, para-choques e suspensão.","Choose a rim design and color. You can also customize the wing, bumpers and suspension."), "style"],
      ["#garage-listen", t("Ouça o escapamento","Preview the exhaust"),
        t("Teste o ronco antes de salvar o visual. As opções desta aba não mudam o desempenho.","Listen before saving. This tab changes appearance and sound without affecting performance."), "style"],
      ["#workshop-tab-engine", t("Prepare o motor","Tune your engine"),
        t("Compare as peças antes de comprar. Turbo e compressor mudam a entrega de potência. Há peças próprias para rali.","Compare parts before buying. Turbo and supercharger change power delivery. Look for rally upgrades too."), "engine"],
      ["#workshop-tab-dyno", t("Teste na oficina","Test on the dyno"),
        t("Escolha câmbio automático ou manual. Acelere e compare as curvas de torque e potência.","Select automatic or manual gears. Accelerate to compare torque and power curves."), "dyno"],
      ["#workshop-tab-service", t("Evite uma quebra","Prevent breakdowns"),
        t("Confira óleo, arrefecimento e desgaste das peças. Faça a manutenção antes de uma prova longa.","Check oil, coolant and worn parts. Service your car before a long event."), "service"],
    ]);
    part(t("Ajustes","Settings"),"settings",[
      ["#race-transmission", t("Câmbio","Transmission"),
        t("Comece no automático. No manual, E sobe a marcha e Q reduz. No celular, use os botões + e −.","Start with automatic gears. In manual, E shifts up and Q down. On mobile use + and −.")],
      ["#race-quality", t("Gráficos e FPS","Graphics and FPS"),
        t("Se a imagem travar, teste Muito leve e 960 × 540. Ative o contador de FPS para comparar.","If the game stutters, try Very low and 960 × 540. Enable the FPS counter to compare.")],
      ["#show-minimap", t("Leia a pista","Read the course"),
        t("O minimapa ajuda a antecipar curvas. No solo, ative o fantasma para comparar sua melhor volta limpa.","Use the minimap to anticipate turns. Enable the solo ghost to compare with your best clean lap.")],
      ["#radio-test", t("Rádio da equipe","Team radio"),
        t("Ative a voz da equipe, ajuste o volume e ouça uma amostra antes da prova.","Enable team voice, adjust its volume and listen to a sample before the event.")],
      ["#np-camera", t("Seu ponto de vista","Your viewpoint"),
        t("Teste a terceira pessoa, a visão da pista ou a câmera orbital.","Try chase, track or orbital views.")],
    ]);
    part(t("Modos","Modes"),"race",[
      [".mode-categories", t("Onde jogar","Where to play"),
        t("Alterne entre Corridas, Especiais e Progresso. Vamos passar pelas três categorias.","Switch between Races, Specials and Progress. We’ll visit all three."), "single"],
      ["#mode-shortcut-race strong", t("Corrida","Race"),
        t("A classificação define o grid. Aqueça os pneus e faça uma volta rápida antes da corrida.","Qualifying sets the grid. Warm up your tires and set a fast lap before the race."), "single"],
      ["#mode-shortcut-endurance strong", t("Endurance","Endurance"),
        t("Prepare-se para muitas voltas, mudanças de luz e paradas para combustível e manutenção.","Plan for long stints, changing light, fuel stops and maintenance."), "endurance"],
      ["#mode-shortcut-drift strong", t("Drift","Drift"),
        t("Use o freio de mão para iniciar a derrapagem. Conecte curvas e endireite o carro para guardar os pontos.","Use the handbrake to start sliding. Link turns and straighten out to bank your points."), "drift"],
      ["#mode-shortcut-rally strong", t("Rali","Rally"),
        t("Escolha o formato, horário e clima. Na chuva, antecipe os atoleiros e freie antes das curvas.","Pick a format, time and weather. Watch for mud in the rain and brake before turns."), "rally"],
      ["#mode-shortcut-drag strong", t("Arrancada","Drag racing"),
        t("Espere o verde e acerte as trocas de marcha nos 402 metros.","Wait for green and time your shifts over 402 meters."), "drag"],
      ["#mode-shortcut-journey strong", t("Carreira","Career"),
        t("Cumpra a meta de cada etapa e ganhe reputação. Gerencie as propostas em Piloto → Carreira.","Meet stage goals to earn reputation. Review offers in Driver → Career."), "journey"],
      ["#mode-shortcut-championship strong", t("Copa","Cup"),
        t("Monte um calendário de duas a sete etapas. Use as setas para mudar a ordem das pistas.","Build a schedule of two to seven rounds. Use the arrows to reorder tracks."), "championship"],
      ["#mode-shortcut-challenges strong", t("Desafios","Challenges"),
        t("Ganhe posições na ultrapassagem, proteja sua colocação na defesa ou evite a eliminação na sobrevivência.","Gain places in Overtake, protect your position in Defense or avoid elimination in Survival."), "overtake"],
    ]);
    part(t("Preparação","Setup"),"race",[
      [".circuit-picker-controls button:last-child", t("Escolha o circuito","Pick a circuit"),
        t("As setas mudam a pista. Confira o traçado e a distância na prévia.","Use the arrows to change tracks. Check the layout and distance in the preview."), "single"],
      [".setup-continue", t("Monte o grid","Set up the grid"),
        t("Continuar abre as configurações. As opções dependem do modo escolhido.","Continue opens setup. Available options depend on the event."), "single"],
      ["#menu-weather + .setup-choice-cards button", t("Clima e horário","Weather and time"),
        t("Com clima variável, a aderência muda durante a prova. Prepare pneus de chuva quando a pista molhar.","In changing weather, grip varies during the event. Prepare wet tires as the track gets wet."), "single", 1],
      ["#menu-difficulty + .setup-choice-cards button", t("Ritmo dos rivais","Opponent pace"),
        t("A dificuldade vale para a classificação e a corrida. Comece no fácil para conhecer a pista.","Difficulty affects qualifying and racing. Start on Easy to learn the track."), "single", 1],
      ["#menu-laps", t("Duração","Race length"),
        t("Escolha quantas voltas correr. Provas longas exigem mais atenção ao desgaste.","Choose your lap count. Longer events require more attention to wear."), "single", 1],
      ["#race-menu-play", t("Largada","Start the event"),
        t("Este botão inicia a sessão. Neste guia vamos ver uma demonstração sem entrar na pista.","This starts your session. The tour will show examples without starting an event."), "single", 1],
    ]);
    part(t("Na pista","On track"),"demo",[
      ["←   ↑   ↓   →", t("Pilotagem","Driving"),
        t("Use WASD ou as setas para dirigir. No celular, segure um pedal e vire com o outro polegar.","Drive with WASD or arrows. On mobile, hold a pedal and steer with the other thumb.")],
      ["104 km/h    4    5 300 rpm", t("Velocímetro","Instruments"),
        t("Acompanhe velocidade, marcha e rotação. No manual, suba a marcha antes de atingir o limite.","Watch speed, gear and rpm. In manual, shift up before hitting the limiter.")],
      ["fluids", t("Saúde do carro","Vehicle health"),
        t("Da esquerda para a direita, óleo, combustível e arrefecimento. Planeje sua parada antes que faltem.","From left to right, oil, fuel and coolant. Plan a stop before running low.")],
      ["S2    −0.325 s", t("Tempos por setor","Sector times"),
        t("O tempo negativo indica que você foi mais rápido que a referência naquele trecho.","A negative time means you were faster than the reference through that sector.")],
      ["Seco  32%   →   Chuva|Dry  32%   →   Wet", t("Pneus e boxes","Tires and pit stops"),
        t("Em 3 voltas, o rádio sugere a parada. Aceite com B ou toque em Aceitar. Nas provas longas, use também o painel.","In 3-lap races, press B or tap Accept when the team suggests a stop. Longer races also have a pit panel.")],
      ["PIT    •    60 km/h", t("Parada estratégica","Pit strategy"),
        t("A equipe troca pneus e cuida de reparos e abastecimento quando disponíveis. Quebras graves podem encerrar a corrida.","The crew changes tires and handles repairs and fuel where available. Serious failures can end your race.")],
      ["🟡    SAFETY CAR    🟢", t("Bandeira amarela","Yellow flag"),
        t("Reduza e siga a fila atrás do Safety Car. Espere os painéis verdes para voltar a disputar posições.","Slow down and follow the safety car queue. Wait for green boards before racing again.")],
      ["Esc    •    P    •    R", t("Pausa e recuperação","Pause and recovery"),
        t("No solo, Esc abre o menu e P pausa. Se ficar preso, use R para reposicionar. A volta pode ser invalidada.","In solo, Esc opens the menu and P pauses. Press R if stuck. Recovering can invalidate a lap.")],
      ["2º      🏆      3º", t("Depois da chegada","After the finish"),
        t("Confira o pódio e os resultados. Quando disponível, abra o replay para rever suas manobras.","Review the podium and results. When available, open the replay to review your moves.")],
    ]);
    part(t("Online","Online"),"race",[
      [".mode-shortcuts a strong", t("Jogue com amigos","Race with friends"),
        t("Online abre o multiplayer para 2 a 6 jogadores. A sessão continua mesmo com o menu aberto.","Online opens multiplayer for 2–6 drivers. The session continues while the menu is open."), "single"],
    ]);
    part(t("Online","Online"),"demo",[
      ["+  Criar sala|+  Create room", t("Hospede uma prova","Host an event"),
        t("Conecte-se, escolha o modo, a pista e as regras. Envie o convite por link, código ou QR Code.","Connect and choose the mode, track and rules. Share a link, code or QR code.")],
      ["A  7  F  2  N  9", t("Entre por código","Join by code"),
        t("Escolha “Tenho um código” e digite os seis caracteres do anfitrião. O código acima é só um exemplo.","Choose “I have a code” and enter the host’s six characters. This code is only an example.")],
      ["✓  Pronto|✓  Ready", t("Confirme a participação","Ready up"),
        t("Todos devem confirmar. O anfitrião inicia a disputa. Depois da chegada, acompanhe os amigos ou combine uma revanche.","Each driver confirms and the host starts. After finishing, watch friends or arrange a rematch.")],
    ]);
    part(t("Recordes","Records"),"records",[
      ["#records-track", t("Mural de recordes","Lap records"),
        t("Compare as melhores voltas por circuito. As marcas competitivas são validadas pelo servidor.","Compare best laps by track. Competitive times are validated by the server.")],
      ["#records-season", t("Sua próxima meta","Your next goal"),
        t("Compare a temporada com o histórico. Concluir volta ao menu com o modo e a pista que você escolheu.","Compare season and all-time records. Finish to return to your original mode and track.")],
    ]);
    return list;
  }

  function example(value) {
    demo.replaceChildren();
    demo.dataset.label = t('EXEMPLO','EXAMPLE');
    if (value === 'fluids') {
      for (const [id,level] of [['oil',76],['fuel',32],['coolant',95]]) {
        const icon = get('race-'+id).querySelector('svg').cloneNode(true);
        demo.append(icon,level+'%');
      }
    } else {
      const [pt,en=pt] = value.split('|');
      demo.textContent = t(pt,en);
    }
    demo.hidden = false;
    return demo;
  }

  function selectMode(value) {
    if (mode.value !== value) get('mode-shortcut-'+(value === 'single' ? 'race' : value)).click();
  }
  function route(step) {
    demo.hidden = true;
    if (step.page === 'demo') return example(step.selector);
    if (menu.dataset.page !== step.page) get('menu-page-'+step.page).click();
    if (step.page === 'race') {
      selectMode(step.choice);
      if (tabs[step.tab].getAttribute('aria-pressed') !== 'true') tabs[step.tab].click();
    }
    if (step.page === 'account' && step.choice === 'career') window.NeuroAccount.show('career');
    if (step.page === 'store') {
      const tab = get('workshop-tab-'+step.choice);
      if (tab.getAttribute('aria-pressed') !== 'true') tab.click();
    }
    const el = [...menu.querySelectorAll(step.selector)].find(node => node.offsetWidth);
    return el || get('menu-page-'+step.page);
  }

  function show(i) {
    index = i;
    const step = steps[i];
    target = route(step);
    chapter.value = step.start;
    meter.textContent = (i+1)+' / '+steps.length;
    guide.querySelector('h2').textContent = step.title;
    guide.querySelector('p').textContent = step.tip;
    back.disabled = !i;
    next.textContent = i === steps.length-1 ? t('Concluir','Finish') : t('Próximo →','Next →');
    next.focus({preventScroll:true});
    position();
    requestAnimationFrame(position);
  }
  chapter.onchange = () => show(Number(chapter.value));
  trigger.onclick = () => {
    stage = tabs.findIndex(tab => tab.getAttribute('aria-pressed') === 'true');
    scroll = menu.scrollTop;
    saved = {accountTab:menu.querySelector('.account-tabs [aria-selected=true]'),mode:mode.value,track:track.value,laps:laps.value,workshop:menu.querySelector('.workshop-nav [aria-pressed=true]')};
    steps = itinerary();
    back.textContent = t('Voltar','Back');
    skip.textContent = t('Pular','Skip');
    guide.showModal();
    menu.addEventListener('scroll',position);
    show(0);
  };
  function finish() {
    if (!guide.open) return;
    menu.removeEventListener('scroll',position);
    guide.close();
    if (saved.accountTab?.getAttribute('aria-selected') === 'false') saved.accountTab.click();
    if (saved.workshop?.getAttribute('aria-pressed') === 'false') saved.workshop.click();
    selectMode(saved.mode);
    for (const [field,value] of [[track,saved.track],[laps,saved.laps]]) {
      if (field.value === value) continue;
      field.value = value;
      field.dispatchEvent(new Event('change',{bubbles:true}));
    }
    if (!menu.open) return;
    if (menu.dataset.page !== 'race') get('menu-page-race').click();
    if (tabs[stage]?.getAttribute('aria-pressed') === 'false') tabs[stage].click();
    trigger.focus({preventScroll:true});
    menu.scrollTop = scroll;
  }
  skip.onclick = finish;
  back.onclick = () => show(index-1);
  next.onclick = () => index+1 === steps.length ? finish() : show(index+1);
  guide.oncancel = event => { event.preventDefault(); finish(); };
  guide.onkeydown = event => {
    if (event.target === chapter) return;
    if (event.key === 'ArrowRight') next.click();
    if (event.key === 'ArrowLeft') back.click();
  };
  menu.addEventListener('close',finish);
  const resize = new ResizeObserver(position);
  resize.observe(guide);
  resize.observe(card);
  guide.addEventListener('wheel',event => event.preventDefault(),{passive:false});
})();