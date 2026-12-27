// One snapshot per finished race. Opening history never re-runs rewards or scoring.
(() => {
  const panel = document.getElementById('menu-history-screen');
  const memory = new Map();
  let database;
  function open() {
    if (!database) database = new Promise((resolve, reject) => {
      const request = window.indexedDB.open('neurodrive-history', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('races', {keyPath:'id'});
        store.createIndex('byPilot', ['owner', 'at', 'id']);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return database;
  }

  function snapshot({owner, mode, track, player, ranking, race, online}) {
    const solo = race.drift || race.rally;
    const at = Date.now();
    const id = online && race.raceId ? 'online-' + race.raceId + '-' + player.id
      : window.crypto?.randomUUID?.() || at + '-' + Math.random();
    return {
      id, at, owner:owner || '', mode, track, online:!!online, laps:race.laps,
      review:player.drivingReview && {
        topSpeed:player.drivingReview.topSpeed, overtakes:player.drivingReview.overtakes, incidents:player.drivingReview.incidents
      },
      points:race.drift ? Math.floor(race.driftScore.total) : null,
      combo:race.drift ? Math.floor(race.driftScore.best) : null,
      penalty:race.rally?.penalty,
      success:(race.overtake || race.defense)?.success,
      rows:(solo ? [player] : ranking).map(car => ({
        self:car.id === player.id, name:car.name, best:car.challengeBest ?? car.bestLap,
        time:car.finishTime ?? (solo ? race.elapsed : null), score:car.challengeScore,
        laps:car.completedLaps, eliminated:!!car.eliminated, dnf:!!(car.engineFailure || car.disconnected)
      }))
    };
  }
  async function record(data) {
    const event = snapshot(data);
    try {
      const db = await open();
      await new Promise((resolve,reject) => {
        const tx = db.transaction('races','readwrite');
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
        tx.objectStore('races').put(event);
      });
    } catch {
      memory.set(event.id,event);
    }
  }

  const labels = {
    single:['Corrida','Race'], championship:['Copa','Cup'], journey:['Carreira','Career'],
    survival:['Sobrevivência','Survival'], overtake:['Ultrapassagem','Overtaking'],
    defense:['Defesa da ponta','Defend the lead'], drag:['Arrancada','Drag race'],
    rally:['Rali','Rally'], sprint:['Corrida curta','Sprint'], tournament:['Copa Neuro','Neuro Cup'],
    'lap-challenge':['Melhor volta','Best lap'], 'drift-challenge':['Duelo de Drift','Drift duel'],
    drift:['Drift','Drift'], endurance:['Endurance','Endurance']
  };
  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function clock(value) {
    if (!Number.isFinite(value)) return '—';
    const ms = Math.round(value*1000);
    return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
  }
  function card(event, en) {
    const t = (pt,english) => en ? english : pt;
    const date = new Date(event.at).toLocaleString(t('pt-BR','en-US'),{dateStyle:'short',timeStyle:'short'});
    const mode = (labels[event.mode] || labels.single)[Number(en)];
    const item = node('details'), heading = node('summary'), title = node('span');
    const me = event.rows.find(row => row.self);
    const place = event.rows.indexOf(me)+1;
    function result(row) {
      if (row.dnf) return 'DNF';
      if (row.eliminated) return t('Eliminado','Eliminated');
      if (event.mode === 'drift-challenge') return (row.score ?? 0)+' pts';
      if (event.mode === 'lap-challenge') return clock(row.best);
      if (event.points != null) return event.points+' pts';
      if (event.penalty != null) return clock(row.time+event.penalty);
      return clock(row.time);
    }
    const mark = me.dnf ? 'DNF' : event.success != null ? (event.success ? t('Sucesso','Success') : t('Falhou','Failed'))
      : event.rows.length === 1 || event.mode === 'drift-challenge' ? result(me) : 'P'+place;
    title.append(node('strong',event.track),node('small',mode+(event.online?' · Online':' · Solo')+' · '+date));
    const stat = node('span',null,'history-stat');
    stat.append(node('small',t('Melhor volta','Best lap')),node('b',clock(me.best)));
    heading.append(node('b',mark,'history-place'),title,stat);
    item.append(heading);
    if (event.review) {
      const {topSpeed,overtakes,incidents} = event.review;
      item.append(node('p',[
        t('Velocidade máxima','Top speed')+' '+topSpeed+' km/h',
        t('Ultrapassagens','Overtakes')+' '+overtakes,
        t('Incidentes','Incidents')+' '+incidents
      ].join(' · ')));
    }
    if (event.combo != null) item.append(node('p',t('Melhor combo','Best combo')+' · '+event.combo+' pts'));
    if (event.penalty != null) item.append(node('p',t('Penalidades','Penalties')+' · +'+event.penalty+' s'));
    const table = node('table');
    const header = table.createTHead().insertRow();
    for (const name of ['#',t('Piloto','Driver'),t('Voltas','Laps'),t('Melhor volta','Best lap'),t('Resultado','Result')]) header.append(node('th',name));
    const body = table.createTBody();
    event.rows.forEach((row,i) => {
      const tr = body.insertRow();
      if (row.self) tr.className='history-self';
      for (const value of [i+1,row.self?t('Você','You'):row.name,row.laps ?? '—',clock(row.best),result(row)]) tr.append(node('td',value));
    });
    const wrap = node('div',null,'history-table');
    wrap.append(table);
    item.append(wrap);
    return item;
  }

  let generation=0;
  async function show(username) {
    if (!panel) return;
    const current=++generation, owner=username || '';
    const en=window.NeuroI18n?.language==='en-US';
    const t=(pt,english)=>en?english:pt;
    const list=node('div',null,'history-list');
    const more=node('button',t('Mostrar mais','Show more'),'btn');
    more.type='button';more.hidden=true;
    const note=node('p',t('Corridas salvas neste dispositivo','Races saved on this device')+' · '+(username||t('Visitante','Guest')));
    panel.replaceChildren(node('h2',t('Histórico de corridas','Race history')),note,list,more);
    let before=[owner,Infinity], db;
    try { db=await open(); } catch {}
    const local=[...memory.values()].filter(e=>e.owner===owner).reverse();
    if (!db || local.length) note.append(t(' · Armazenamento indisponível. Alguns resultados são temporários.',' · Storage unavailable. Some results are temporary.'));
    function load() {
      if (current!==generation) return;
      more.hidden=true;
      function finish() {
        if (!list.childElementCount) list.append(node('p',t('Complete uma corrida para ver o resultado aqui.','Finish a race to see your results here.')));
      }
      if (!db) return finish();
      const range=IDBKeyRange.bound([owner],before,false,true);
      const request=db.transaction('races').objectStore('races').index('byPilot').openCursor(range,'prev');
      let count=0;
      request.onsuccess=()=>{
        if (current!==generation) return;
        const cursor=request.result;
        if (!cursor) return finish();
        if (count===10) { more.hidden=false; return; }
        list.append(card(cursor.value,en));
        before=cursor.key;
        count++;
        cursor.continue();
      };
      request.onerror=()=>{note.textContent=t('Não foi possível ler o histórico.','Unable to read history.');};
    }
    local.forEach(e=>list.append(card(e,en)));
    more.onclick=load;
    load();
  }
  window.NeuroHistory={record,show};
  if (panel) window.addEventListener('neurodrive:language',()=>{
    if (!panel.hidden) show(window.NeuroGarage?.getPlayer()?.username);
  });
})();
