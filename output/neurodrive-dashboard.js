(() => {
  const get = id => document.getElementById(id);
  const menu = get('race-menu');
  const tabs = menu.querySelector('.menu-pages');
  const header = document.createElement('header');
  header.className = 'dash-top';
  const profile = document.createElement('div');
  profile.className = 'dash-profile';
  const service = get('menu-service-alert');
  const notification = document.createElement('button');
  notification.className = 'dash-alert';
  notification.type = 'button';
  notification.textContent = '!';
  notification.onclick = () => service.click();
  function notify() {
    notification.hidden = service.hidden;
    notification.title = service.querySelector('span').innerText;
    notification.setAttribute('aria-label', notification.title);
  }
  new MutationObserver(notify).observe(service, {attributes:true, attributeFilter:['hidden'], childList:true, characterData:true, subtree:true});
  notify();
  profile.append(notification, get('home-pilot'));
  header.append(get('race-menu-title'), tabs, profile);
  menu.prepend(header);
  const hero = menu.querySelector('.menu-hero');
  const footer = menu.querySelector('.menu-garage-footer');
  const bottom = document.createElement('footer');
  bottom.className = 'dash-bottom';
  bottom.append(footer.querySelector('.version-notice'), hero.querySelector('.legal-links'));
  menu.append(bottom);
  const download = document.createElement('a');
  download.className = 'nd-download';
  download.href = 'download.html';
  download.translate = false;
  const labelDownload = () => {
    download.textContent = window.NeuroI18n?.language === 'en-US' ? '↓ Download game' : '↓ Baixar jogo';
  };
  labelDownload();
  window.addEventListener('neurodrive:language', labelDownload);
  if (!window.chrome?.webview && !navigator.userAgent.includes('Electron/')) footer.append(download);

  // Keep the original translated help node and its visibility state on rotation.
  const driftHelp = get('drift-help');
  const instructions = document.createElement('details');
  instructions.className = 'drift-instructions';
  const heading = document.createElement('summary');
  heading.translate = false;
  const labelHelp = () => heading.textContent = window.NeuroI18n?.language === 'en-US' ? 'Drift controls' : 'Como fazer Drift';
  instructions.append(heading);
  labelHelp();
  window.addEventListener('neurodrive:language', labelHelp);
  const phone = matchMedia('(max-width:720px), (max-width:1000px) and (max-height:500px), (max-width:1000px) and (pointer:coarse)');
  function fitInstructions() {
    if (phone.matches) {
      driftHelp.before(instructions);
      instructions.append(driftHelp);
    } else if (instructions.isConnected) {
      instructions.replaceWith(driftHelp);
    }
  }
  fitInstructions();
  phone.addEventListener('change', fitInstructions);
  const quality = get('race-quality');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function setting(id, pt, en, fallback) {
    const label = document.createElement('label');
    label.className = 'form-label dash-setting';
    label.translate = false;
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = id;
    const caption = document.createElement('span');
    const language = () => caption.textContent = window.NeuroI18n?.language === 'en-US' ? en : pt;
    language();
    window.addEventListener('neurodrive:language', language);
    label.append(box, caption);
    quality.closest('label').after(label);
    let saved;
    try { saved = localStorage.getItem(id); } catch {}
    box.checked = saved == null ? fallback : saved === 'true';
    box.onchange = () => {
      try { localStorage.setItem(id, String(box.checked)); } catch {}
    };
    return box;
  }
  const sounds = setting('menu-sfx', 'Sons de navegação', 'Navigation sounds', true);
  const lite = setting('dashboard-lite', 'Menu leve · prévias estáticas', 'Lightweight menu · still previews',
    navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4);
  function refresh() {
    const value = String(lite.checked || reduced.matches);
    if (menu.dataset.lite === value) return;
    menu.dataset.lite = value;
    window.NeuroHome?.refresh(true);
    window.dispatchEvent(new Event('dashboard-preview'));
  }
  lite.addEventListener('change', refresh);
  reduced.addEventListener('change', refresh);
  refresh();

  let audio, lastTone = -Infinity;
  function tone(press) {
    if (!sounds.checked || !window.AudioContext || !menu.open || document.hidden) return;
    const now = performance.now();
    if (!press && now - lastTone < 95) return;
    try {
      if (!audio && navigator.userActivation?.hasBeenActive) audio = new AudioContext();
      if (!audio) return;
      if (audio.state === 'suspended' && press) audio.resume().catch(() => {});
      if (audio.state !== 'running') return;
      lastTone = now;
      const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.setValueAtTime(press ? 570 : 390, t);
      osc.frequency.exponentialRampToValueAtTime(press ? 810 : 490, t + .04);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(press ? .035 : .018, t + .004);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .073);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + .08);
    } catch { /* Audio is optional. */ }
  }
  menu.addEventListener('pointerover', e => {
    const b = e.target.closest('button:enabled,a');
    if (e.pointerType === 'mouse' && b && !b.contains(e.relatedTarget)) tone(false);
  });
  menu.addEventListener('focusin', e => {
    if (e.target.matches('.gamepad-focus,:focus-visible')) tone(false);
  });
  const effects = new WeakMap();
  function slide(node, direction) {
    if (!node || !menu.open || menu.dataset.lite === 'true' || !node.animate) return;
    effects.get(node)?.cancel();
    effects.set(node, node.animate([{transform:'translateX('+direction*44+'px)',opacity:.38},
      {transform:'translateX(0)',opacity:1}], {duration:280,easing:'cubic-bezier(.2,.75,.25,1)'}));
  }
  let page = menu.dataset.page, step = menu.dataset.step;
  const index = p => [...tabs.children].indexOf(get('menu-page-'+p));
  new MutationObserver(() => {
    const next = menu.dataset.page, stage = menu.dataset.step;
    if (next !== 'pause' && page !== 'pause') {
      if (page !== next) slide(menu.querySelector('.menu-content'), index(next) > index(page) ? 1 : -1);
      else if (stage !== step) slide(get('setup-stage-'+stage), stage === '1' ? 1 : -1);
    }
    if (step !== stage) window.NeuroHome?.refresh();
    page = next;
    step = stage;
  }).observe(menu, {attributes:true,attributeFilter:['data-page','data-step']});
  menu.addEventListener('click', e => {
    if (e.target.closest('button,a,summary')) tone(true);
    const category = e.target.closest('.mode-categories button');
    if (category) slide(menu.querySelector('.mode-shortcuts'), category === category.parentElement.firstChild ? -1 : 1);
    const card = e.target.closest('.mode-shortcut');
    if (card) window.NeuroHome?.pan([...menu.querySelectorAll('.mode-shortcut:not([hidden])')].indexOf(card));
  }, true);
})();