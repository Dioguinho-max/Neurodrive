const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
function node() {
  return { value: '', children: [], attributes: {}, style: { setProperty() {} },
    setAttribute(key, value) { this.attributes[key] = value; },
    append(...items) { this.children.push(...items); }, replaceChildren() { this.children = []; } };
}
function setup(protocol, fetcher) {
  const elements = Object.fromEntries([...read('corrida.html').matchAll(/id="([^"]+)"/g)].map((match) => [match[1], node()]));
  const host = { location: { protocol } };
  new Function('window', 'document', 'fetch', read('neurodrive-garage.js'))(host, {
    getElementById: (id) => elements[id], createElement: node, addEventListener() {},
  }, fetcher);
  return { elements, host };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
(async () => {
  const offline = setup('file:', () => { throw new Error('Não deve acessar API em file:'); });
  assert(offline.elements['garage-auth-fields'].disabled);
  assert(offline.elements['garage-status'].textContent.includes('Modo visitante'));
  const skins = require('../../server/catalog.cjs');
  let player = null, expired = false;
  const { elements: ui, host } = setup('http:', async (url, options) => {
    const route = url.split('/').pop();
    let status = 200;
    const data = options.body && JSON.parse(options.body);
    if (route === 'config') return { ok: true, status: 200, json: async () => ({ localRewards: true, online: false }) };
    if (url.endsWith('races/start')) return { ok: true, status: 200, json: async () => ({ ticket: 'ticket-teste' }) };
    if (url.endsWith('races/finish')) {
      player = { ...player, coins: 370 };
      return { ok: true, status: 200, json: async () => ({ player, reward: 70 }) };
    }
    if (route === 'register') player = { username: data.username, coins: 500, owned: ['original'], equipped: 'original', nextBonusAt: 0 };
    if (route === 'buy') {
      player = { ...player, coins: 300, owned: ['original', 'rubi'], equipped: data.skin };
    }
    if (route === 'workshop') {
      player = {...player,coins:365,workshop:{condition:{fluid:'water',revision:1}}};
      return {ok:false,status:409,json:async()=>({error:'Este serviço já está em dia.'})};
    }
    if (route === 'logout') player = null;
    if ((route === 'me' && !player) || expired) status = 401;
    return { ok: status === 200, status, json: async () => status !== 200 ? { error: 'Sessão expirada' }
      : route === 'catalog' ? { skins } : { player } };
  });
  await tick();
  assert.equal(ui['garage-skins'].children.length, skins.length);
  ui['race-menu-resume'].hidden = false;
  host.NeuroGarage.showPage('pause');
  assert.equal(ui['menu-pause-screen'].hidden, false);
  assert.equal(ui['menu-race-screen'].hidden, true);
  ui['menu-page-race'].onclick();
  assert.equal(ui['menu-race-screen'].hidden, false, 'Nova disputa usa o painel atual de configuração');
  assert.equal(ui['menu-pause-screen'].hidden, true);
  assert.equal(ui['race-menu'].attributes['data-state'], 'home');
  assert.equal(ui['menu-back-pause'].hidden, false, 'Permite voltar sem perder a corrida');
  ui['menu-page-settings'].onclick();
  assert.equal(ui['menu-driving-settings'].hidden, false);
  assert.equal(ui['menu-race-screen'].hidden, true);
  assert.equal(ui['garage-panel'].hidden, true);
  ui['menu-page-account'].onclick();
  assert.equal(ui['menu-driving-settings'].hidden, true);
  assert.equal(ui['menu-pause-screen'].hidden, true, 'Ações da corrida não invadem a conta');
  ui['menu-page-race'].onclick();
  const preview = ui['garage-skins'].children.find(card=>card.children[1].textContent===skins.find(s=>s.id==='rubi').name).children[0];
  const views = preview.children[2].children;
  assert.equal(preview.attributes['data-view'], 'perspective');
  views[1].onclick();
  assert.equal(preview.attributes['data-view'], 'overhead');
  assert.equal(views[0].attributes['aria-pressed'], 'false');
  assert.equal(views[1].attributes['aria-pressed'], 'true');
  views[0].onclick();
  assert.equal(preview.attributes['data-view'], 'perspective');
  assert(ui['garage-skins'].children.find(card=>card.children[1].textContent===skins.find(s=>s.id==='rubi').name).children[3].disabled);
  ui['garage-username'].value = 'piloto';
  ui['garage-password'].value = 'SenhaTeste_12345';
  ui['garage-confirm'].value = 'SenhaTeste_12345';
  ui['garage-auth'].onsubmit({ preventDefault() {}, submitter: { value: 'register' } });
  await tick();
  assert.equal(ui['garage-name'].textContent, 'piloto');
  assert.equal(ui['garage-password'].value, '');
  assert.equal(host.NeuroGarage.getSkin().id, 'original');
  ui['garage-skins'].children.find(card=>card.children[1].textContent===skins.find(s=>s.id==='rubi').name).children[3].onclick();
  await tick();
  assert.equal(host.NeuroGarage.getSkin().id, 'rubi');
  assert.equal(ui['garage-balance'].textContent, 300);
  assert.equal(ui['garage-skins'].children.find(card=>card.children[1].textContent===skins.find(s=>s.id==='rubi').name).children[3].textContent, 'Equipada');
  ui['menu-page-store'].onclick();
  let viewed = null, disposed = 0;
  host.NeuroGarage.setPreviewFactory(() => ({ setSkin(skin) { viewed = skin.id; }, dispose() { disposed++; } }));
  ui['garage-skins'].children.find(card=>card.children[1].textContent===skins.find(s=>s.id==='ouro').name).children[0].children[2].children[2].onclick();
  assert.equal(viewed, 'ouro', 'Pode experimentar pintura ainda não comprada');
  ui['garage-compare'].onclick();
  assert.equal(viewed, 'rubi', 'Compara com a pintura equipada sem comprar');
  assert.equal(host.NeuroGarage.getSkin().id, 'rubi');
  ui['garage-compare'].onclick();
  assert.equal(viewed, 'ouro', 'Retorna à seleção preservando a comparação');
  assert.equal(host.NeuroGarage.getSkin().id, 'rubi', 'Prévia não altera inventário nem skin equipada');
  ui['menu-page-account'].onclick();
  assert.equal(disposed, 1, 'Libera WebGL ao sair da loja');
  ui['menu-page-store'].onclick();
  assert.equal(ui['garage-store-screen'].hidden, false);
  assert.equal(ui['menu-race-screen'].hidden, true);
  ui['garage-filter'].value = 'owned';
  ui['garage-filter'].onchange();
  assert.equal(ui['garage-skins'].children.length, 2);
  host.NeuroGarage.beginRace({ track: 'serra', laps: 1 });
  await host.NeuroGarage.finishRace({ elapsed: 60, completedLaps: 1, place: 2 });
  assert(ui['race-reward'].textContent.includes('+70 moedas'));
  assert.equal(ui['garage-balance'].textContent, 370);
  let act;
  host.NeuroWorkshop = {render(profile, action){ act = action; }};
  await host.NeuroGarage.refresh();
  assert.equal(await act('workshop',{service:'water',revision:0}),false);
  assert.equal(ui['garage-balance'].textContent,365);
  assert.equal(host.NeuroGarage.getPlayer().workshop.condition.revision,1);
  expired = true;
  ui['garage-bonus'].onclick();
  await tick();
  assert.equal(host.NeuroGarage.getSkin(), null);
  assert.equal(ui['garage-auth'].hidden, false);
  console.log('OK: modo visitante, cadastro, compra, aplicação da skin e sessão expirada na interface.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
