(() => {
  const get = id => document.getElementById(id);
  const root = get('menu-race-screen');
  if (!root) return;
  const t = (pt, en) => window.NeuroI18n?.language === 'en-US' ? en : pt;
  const localize = text => window.NeuroI18n?.t(text) || text;
  const menu = get('race-menu');
  const track = get('menu-track');
  const preview = get('circuit-preview');
  const play = get('race-menu-play');
  const create = (tag, className) => {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  };
  const choose = create('section', 'setup-stage');
  const configure = create('section', 'setup-stage');
  const help = [...root.querySelectorAll('details.menu-help')];
  const [cupRules, localTimes, qualifyingRules] = help;
  const modeList = root.querySelector('.mode-shortcuts');
  const categories=create('div','mode-categories');
  categories.setAttribute('role','group');
  categories.translate=false;
  const groups=[
    ['Corridas','Races',['race','endurance','online']],
    ['Especiais','Specials',['drift','rally','drag']],
    ['Progresso','Progress',['journey','championship','challenges']]
  ].map(([pt,en,ids])=>{
    const button=create('button','btn');
    button.type='button';
    const cards=ids.map(id=>id==='online'?modeList.querySelector('a'):get('mode-shortcut-'+id));
    button.onclick=()=>{
      const selected=cards.find(c=>c.getAttribute('aria-pressed')==='true');
      if(selected)selected.focus();else cards[0].click();
    };
    categories.append(button);
    return {pt,en,button,cards};
  });
  function selectGroup(mode){
    const id=['overtake','survival','defense'].includes(mode)?'challenges':mode==='single'?'race':mode;
    categories.setAttribute('aria-label',t('Categorias','Categories'));
    for(const {pt,en,button,cards} of groups){
      const active=cards.includes(get('mode-shortcut-'+id));
      button.textContent=t(pt,en);
      button.setAttribute('aria-pressed',String(active));
      button.title=cards.map(card=>localize(card.querySelector('strong').textContent)).join(' · ');
      for(const card of cards)card.hidden=!active;
    }
  }
  const circuitField = track.closest('label');
  circuitField.classList.add('setup-track');
  choose.append(root.querySelector('.mode-icon-defs'), categories, modeList, get('challenge-options'),
    get('menu-mode'), get('journey-panel'), circuitField, get('rally-route'), preview);
  choose.append(get('presentation-entry'));
  const warning = get('race-menu-restart-note');
  configure.append(...root.children);
  configure.append(...help, warning);

  const steps = create('div', 'setup-step-tabs');
  steps.setAttribute('role', 'group');
  steps.translate = false;
  const tabs = [choose, configure].map((stage, index) => {
    const tab = create('button', 'btn');
    tab.type = 'button';
    stage.id = 'setup-stage-' + index;
    tab.setAttribute('aria-controls', stage.id);
    tab.onclick = () => show(index, true);
    steps.append(tab);
    return tab;
  });
  const next = create('button', 'btn btn-primary setup-continue');
  next.onclick = () => show(1, true);
  const back = create('button', 'btn setup-back');
  back.onclick = () => show(0, true);
  const summary = create('strong', 'setup-summary');
  summary.translate = next.translate = back.translate = false;
  summary.setAttribute('aria-live', 'polite');
  const footer = create('div', 'setup-actions');
  const launch = create('div', 'setup-actions');
  footer.append(summary, next);
  launch.append(back, play);
  choose.append(footer);
  configure.append(launch);
  root.append(steps, choose, configure);
  let step = 0;

  function show(index, focus = false) {
    step = index;
    menu.dataset.step = String(index);
    choose.hidden = step !== 0;
    configure.hidden = step !== 1;
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(step === i)));
    if (step) configure.prepend(summary);
    else footer.prepend(summary);
    refresh();
    if (focus) {
      tabs[step].focus({preventScroll:true});
      const nav = menu.querySelector('.menu-pages');
      menu.scrollTop = 0;
      menu.scrollTop = Math.max(0, nav.getBoundingClientRect().top - menu.getBoundingClientRect().top - 10);
    }
  }

  function refresh() {
    const mode = get('menu-mode').value;
    selectGroup(mode);
    const rally = mode === 'rally', cup = mode === 'championship';
    const card = get('mode-shortcut-' + (mode === 'single' ? 'race' : mode));
    const name = localize(card.querySelector('strong').textContent);
    const circuit = rally ? 'Trilha da Mata Alta' : localize(track.selectedOptions[0]?.textContent || '');
    summary.textContent = name + ' · ' + circuit;
    tabs[0].textContent = t('1. Modo e pista', '1. Mode and track');
    tabs[1].textContent = t('2. Configurar', '2. Set up');
    next.textContent = t('Continuar →', 'Continue →');
    back.textContent = t('← Voltar', '← Back');
    steps.setAttribute('aria-label', t('Preparar partida', 'Set up event'));
    get('menu-period').closest('label').hidden=mode==='endurance';
    cupRules.hidden = !cup;
    localTimes.hidden = !(cup || mode === 'single');
    qualifyingRules.hidden = !(cup || mode === 'single' || mode === 'endurance' || (rally && get('rally-format').value === 'bots'));
    for (const id of ['menu-weather','menu-difficulty','menu-laps']) {
      const field = get(id);
      field.closest('label').hidden = field.disabled;
    }
  }

  // Use the existing selects for saving settings and launching the event.
  for (const id of ['menu-weather','menu-difficulty']) {
    const select = get(id);
    const group = create('div', 'setup-choice-cards');
    select.after(group);
    select.classList.add('setup-native-select');
    const buttons = [...select.options].map(option => {
      const b = create('button', 'btn');
      b.type = 'button';
      b.onclick = () => {
        if (select.disabled) return;
        select.value = option.value;
        select.dispatchEvent(new Event('change', {bubbles:true}));
      };
      group.append(b);
      return [option, b];
    });
    const update = () => {
      for (const [option, b] of buttons) {
        b.textContent = option.value === 'changing' ? t('Variável','Changing') : localize(option.textContent);
        b.setAttribute('aria-pressed', String(select.value === option.value));
        b.disabled = select.disabled;
      }
    };
    new MutationObserver(update).observe(select, {attributes:true, attributeFilter:['disabled']});
    select.addEventListener('change', update);
    window.addEventListener('neurodrive:language', update);
    update();
  }
  // Return from the rally workshop to the event being configured.
  const returnToRally = create('button', 'btn');
  returnToRally.hidden = true;
  returnToRally.translate = false;
  get('garage-panel').before(returnToRally);
  get('rally-garage').addEventListener('click', () => {
    returnToRally.textContent = t('← Voltar ao rali','← Back to rally');
    returnToRally.hidden = false;
  });
  returnToRally.onclick = () => get('menu-page-race').click();
  new MutationObserver(() => {
    if (menu.dataset.page !== 'store') returnToRally.hidden = true;
  }).observe(menu, {attributes:true, attributeFilter:['data-page']});

  root.addEventListener('click', event => {
    if (event.target.closest('.mode-shortcut, #challenge-options')) refresh();
  });
  root.addEventListener('change', refresh);
  get('menu-new-event').addEventListener('click', () => show(0));
  get('menu-page-race').addEventListener('click', () => show(step, true));
  menu.addEventListener('close', () => show(0));
  window.addEventListener('neurodrive:language', refresh);
  show(0);
})();