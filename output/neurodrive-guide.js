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
  function label() { trigger.textContent = t('ⓘ  Guia rápido','ⓘ  Quick tour'); }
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
    <section>
      <div aria-live="polite">
        <small></small>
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
    if (!nav.contains(target)) {
      const y = Math.max(top, (top + space - box.height) / 2);
      menu.scrollTop += box.top - y;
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

  function show(i) {
    index = i;
    const [element, title, tip, page] = steps[i];
    if (page != null && tabs[page].getAttribute('aria-pressed') !== 'true') tabs[page].click();
    target = element;
    guide.querySelector('small').textContent = 'NEURODRIVE   /   '+(i+1)+'  /  '+steps.length;
    guide.querySelector('h2').textContent = title;
    guide.querySelector('p').textContent = tip;
    back.disabled = !i;
    next.textContent = i === steps.length-1 ? t('Concluir','Finish') : t('Próximo →','Next →');
    next.focus({preventScroll:true});
    position();
  }
  trigger.onclick = () => {
    stage = tabs.findIndex(tab => tab.getAttribute('aria-pressed') === 'true');
    scroll = menu.scrollTop;
    if (stage !== 0) tabs[0].click();
    steps = [
      ['#menu-page-account',t('Seu piloto','Your driver'),t('Entre na conta para guardar moedas, conquistas e pinturas.','Sign in to save coins, achievements and liveries.')],
      ['#menu-page-store',t('Prepare o carro','Build your car'),t('Troque os aros, instale peças e teste o motor no dinamômetro.','Choose rims, fit upgrades and test the engine on the dyno.')],
      ['#menu-page-settings',t('Ajuste a pilotagem','Driving preferences'),t('Confira os controles e ajuste o som e os gráficos para seu dispositivo.','Check controls and adjust sound and graphics for your device.')],
      ['#menu-page-records',t('Compare suas voltas','Compare your laps'),t('Escolha uma pista para conferir os melhores tempos e sua posição.','Pick a track to see lap records and your position.')],
      ['.mode-categories',t('Escolha uma categoria','Choose a category'),t('Corridas inclui o online. Em Especiais ficam Drift e Rali. Em Progresso você encontra a carreira.','Races includes online play. Find Drift and Rally in Specials, or Career in Progress.'),0],
      ['.circuit-picker-controls button:last-child',t('Escolha o circuito','Pick a circuit'),t('Use as setas para ver cada pista. A que aparece na prévia é a selecionada.','Use the arrows to browse tracks. The one in the preview is selected.'),0],
      ['.setup-continue',t('Prepare a prova','Set up the event'),t('Continuar abre as opções do modo escolhido. Você ainda pode voltar e mudar a pista.','Continue opens the options for your event. You can still go back and change tracks.'),0],
      ['#race-menu-play',t('Hora de largar','Ready to race'),t('Revise as opções e use este botão para começar. Concluir o guia mantém suas escolhas.','Review the settings and press this button to start. Finishing the tour keeps your selections.'),1]
    ].map(([selector,...rest]) => [menu.querySelector(selector),...rest])
      .filter(([el,,,page]) => el && (page === 1 || el.offsetWidth));
    back.textContent = t('Voltar','Back');
    skip.textContent = t('Pular','Skip');
    guide.showModal();
    show(0);
  };
  function finish() {
    if (!guide.open) return;
    guide.close();
    if (!menu.open) return;
    if (tabs[stage]?.getAttribute('aria-pressed') === 'false') tabs[stage].click();
    trigger.focus({preventScroll:true});
    menu.scrollTop = scroll;
  }
  skip.onclick = finish;
  back.onclick = () => show(index-1);
  next.onclick = () => index+1 === steps.length ? finish() : show(index+1);
  guide.oncancel = event => { event.preventDefault(); finish(); };
  guide.onkeydown = event => {
    if (event.key === 'ArrowRight') next.click();
    if (event.key === 'ArrowLeft') back.click();
  };
  menu.addEventListener('close',finish);
  const resize = new ResizeObserver(position);
  resize.observe(guide);
  resize.observe(card);
  guide.addEventListener('wheel',event => event.preventDefault(),{passive:false});
})();