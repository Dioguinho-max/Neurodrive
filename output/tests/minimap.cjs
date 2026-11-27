const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
function setup(mobile = false, saved = null) {
  let now = 0, redraws = 0, staticDraws = 0;
  const calls = [], store = new Map(saved === null ? [] : [['neurodrive-minimap', saved]]);
  class Element {
    constructor(tag) { this.style = {}; this.tag = tag; this.children = []; this.events = {}; this.hidden = false; this.checked = false; }
    append(...nodes) { this.children.push(...nodes); }
    appendChild(node) { this.children.push(node); return node; }
    setAttribute(key, value) { this[key] = value; }
    addEventListener(key, fn) { this.events[key] = fn; }
    removeEventListener(key) { delete this.events[key]; }
    remove() {}
    getContext() { return new Proxy({}, { get: (_, key) => (...args) => { calls.push([key, ...args]); if (key === 'drawImage') redraws++; if (key === 'stroke') staticDraws++; }, set: () => true }); }
  }
  const host = new Element('main'), toggle = new Element('input');
  const document = { hidden: false, createElement: tag => new Element(tag) };
  const window = { matchMedia: () => ({ matches: mobile }), addEventListener() {}, removeEventListener() {} };
  new Function('window', fs.readFileSync(path.join(__dirname, '../neuro-pista-track.js'), 'utf8'))(window);
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  new Function('window', 'document', 'localStorage', 'performance', fs.readFileSync(path.join(__dirname, '../neurodrive-minimap.js'), 'utf8'))(window, document, storage, { now: () => now });
  const map = window.createNeuroMinimap(host, toggle), panel = host.children[0];
  const cars = [{ id: 1, x: 0, y: 0, angle: 0 }, { id: 2, x: 20, y: 10, angle: 1 }];
  return { map, panel, toggle, cars, document, calls, store, tick: t => { now = t; }, redraws: () => redraws, staticDraws: () => staticDraws };
}
const desktop = setup();
desktop.map.update('serra', desktop.cars, 1, true);
assert.equal(desktop.panel.hidden, false); assert.equal(desktop.redraws(), 1);
const base = desktop.staticDraws();
desktop.tick(50); desktop.map.update('serra', desktop.cars, 1, true); assert.equal(desktop.redraws(), 1);
desktop.tick(100); desktop.map.update('serra', desktop.cars, 1, true); assert.equal(desktop.redraws(), 2); assert.equal(desktop.staticDraws(), base, 'Cached geometry is not redrawn');
desktop.tick(200); desktop.map.update('urbano', desktop.cars, 1, true); assert(desktop.staticDraws() > base + 2);
desktop.map.update('urbano', desktop.cars, 1, false); assert(desktop.panel.hidden, 'Hidden during menus and intros');
desktop.document.hidden = true; desktop.map.update('urbano', desktop.cars, 1, true); assert(desktop.panel.hidden);
const mobile = setup(true); mobile.map.update('veloz', mobile.cars, 1, true); assert.equal(mobile.panel.hidden, false);
assert.equal(setup(true, 'false').toggle.checked, false, 'An explicit opt-out is preserved');
mobile.toggle.checked = true; mobile.toggle.events.change(); mobile.map.update('veloz', mobile.cars, 1, true);
assert.equal(mobile.panel.hidden, false); assert.equal(mobile.store.get('neurodrive-minimap'), 'true');
assert.equal(setup(true, 'true').toggle.checked, true, 'Mobile preference survives reload');
mobile.toggle.checked = false; mobile.toggle.events.change(); assert(mobile.panel.hidden);
console.log('OK: cached circuits, 10Hz, track changes, menu/visibility hiding and saved mobile opt-in.');

const smooth=setup();smooth.map.update('serra',smooth.cars,1,true);
const arrow=smooth.panel.children[0].children[1],left=arrow.style.left;
smooth.cars[0].x+=20;smooth.cars[0].angle=Math.PI;smooth.tick(16);smooth.map.update('serra',smooth.cars,1,true);
assert.notEqual(arrow.style.left,left,'Player moves every render frame, independently of rival refresh');
assert(arrow.style.transform.includes(Math.PI+'rad'));
assert.equal(smooth.redraws(),1,'Rivals remain throttled');
smooth.cars[0].angle=-Math.PI+.01;smooth.tick(32);smooth.map.update('serra',smooth.cars,1,true);assert(arrow.style.transform.includes((-Math.PI+.01)+'rad'));
smooth.cars[0].x=NaN;smooth.map.update('serra',smooth.cars,1,true);assert(arrow.hidden);
smooth.map.dispose();assert.equal(smooth.toggle.events.change,undefined);
console.log('OK: frame-accurate player marker, angle wrap, invalid positions and cleanup.');
