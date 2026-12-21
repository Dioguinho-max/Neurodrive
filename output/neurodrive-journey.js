(() => {
  const get=id=>document.getElementById(id);
  const en=()=>window.NeuroI18n?.language?.startsWith('en');
  const t=(pt,eng)=>en()?eng:pt;
  const calendar=['veloz','serra','costa','tecnico','canion','boreal','urbano'];
  const goals=[5,4,4,3,3,2,1];
  const teams=[
    {name:'Aurora GP',kit:{sportSuspension:'coilover',brakes:'vented'},pt:'Curvas e frenagem',en:'Cornering and braking'},
    {name:'Neon Motorsport',kit:{induction:'turbo-small',flywheel:'light'},pt:'Aceleração e retomada',en:'Acceleration and response'},
    {name:'Boreal Racing',kit:{induction:'turbo',cooling:'intercooler',brakes:'vented'},pt:'Turbo e intercooler',en:'Turbo and intercooler'}
  ];
  const defaults={skinTone:'#bd805e',eyes:'#61371d',hairColor:'#311d1b',haircut:'sweep',wear:'face',graphic:'apex',stage:0,season:1,rep:0,wins:0,team:-1,sponsor:-1,helmet:'#ffc452',suit:'#17b88c',visor:'#142b46',number:7,style:'jump',name:''};
  const key=()=> 'neurodrive-driver-v1:'+ (window.NeuroGarage?.getPlayer?.()?.username||'guest');
  const validColor=value=>/^#[a-f0-9]{6}$/i.test(value);
  let storageKey,state,volatile=false;
  function load(){
    const player = window.NeuroGarage?.getPlayer?.();
    function syncLook() {
      if (player?.driverDesign) Object.assign(state,player.driverDesign,{name:player.nickname,number:player.number});
    }
    if(storageKey===key()) { syncLook(); return; }
    storageKey=key();volatile=false;
    let data;
    try{data=JSON.parse(localStorage.getItem(storageKey));}catch{}
    state={...defaults,name:player?.nickname || '',number:player?.number ?? defaults.number};
    for(const k of ['stage','season','rep','wins','number','team','sponsor'])
      if(Number.isSafeInteger(data?.[k])&&data[k]>=0)state[k]=data[k];
    if(state.stage>=calendar.length)state.stage=0;
    if(!teams[state.team])state.team=-1;
    if(!partners[state.sponsor])state.sponsor=-1;
    restoreDesk(data);
    if(typeof data?.name==='string')state.name=data.name.slice(0,24);
    for(const k of ['helmet','suit','visor','skinTone','hairColor','eyes'])if(validColor(data?.[k]))state[k]=data[k];
    if(['sweep','short','curl','long','bare'].includes(data?.haircut))state.haircut=data.haircut;
    if(['bolt','stripe','apex'].includes(data?.graphic))state.graphic=data.graphic;
    if(data?.wear==='helmet')state.wear='helmet';
    if(['jump','salute','spin'].includes(data?.style))state.style=data.style;
    syncLook();
  }
  function save(k,s){
    try{localStorage.setItem(k,JSON.stringify(s));}catch{volatile=true;}
  }
  function portrait(look) {
    const preview=get('driver-portrait');
    window.previewNeuroDriver?.({...look,sponsorName:context==='register'?'':sponsors()[state.sponsor]});
    for(const k of ['helmet','suit','visor'])preview.style.setProperty('--'+k,look[k]);
    get('driver-bib').textContent=look.number;
    get('driver-label').textContent=look.name||t('Estreante','Rookie');
  }
  function draw(){
    get('driver-contract').textContent=(teams[state.team]?.name||t('Independente','Independent'))+' · '+(sponsors()[state.sponsor]||t('Sem patrocínio','Unsigned'));
    get('driver-stats').textContent=t('Temporada ','Season ')+state.season+'   /   '+state.rep+' REP   /   '+state.wins+(state.wins===1?t(' vitória',' win'):t(' vitórias',' wins'));
    get('driver-next').textContent=t('Etapa ','Round ')+(state.stage+1)+'/7 · '+[...get('menu-track').options].find(o=>o.value===calendar[state.stage])?.textContent;
    const event=start();
    const distance=event.laps===1?t('1 volta','1 lap'):t('3 voltas','3 laps');
    const level={easy:t('Fácil','Easy'),normal:'Normal',hard:t('Difícil','Hard')}[event.difficulty];
    get('driver-goal').textContent=distance+' · '+level+' · '+(goals[state.stage]===1?t('Vença a final para conquistar o título!','Win the final to claim the title!'):t('Largue em último e termine no top ','Start last and finish in the top ')+goals[state.stage]+t(' para avançar.',' to advance.'));
    get('driver-save').textContent=volatile?t('Sem armazenamento. Progresso apenas nesta aba.','Storage unavailable. Progress only in this tab.'):t('Progresso e contratos salvos neste dispositivo.','Progress and contracts are saved on this device.');
    get('driver-progress').value=state.stage;
    get('journey-manage').textContent=t('Gerenciar piloto e contratos','Manage driver and contracts')+(state.mail.length?' · '+state.mail.length+(state.mail.length===1?t(' proposta',' offer'):t(' propostas',' offers')):'')+' →';
    get('driver-career-stats').textContent=get('driver-stats').textContent;
  }
  const partners=[
    {name:'APEX Motors',duration:4,reward:8,fine:3,goal:3,rep:40,pt:'Pódio',en:'Podium'},
    {name:'Pulso Racing',duration:3,reward:18,fine:8,goal:1,pt:'Vitória',en:'Win'},
    {name:'Vertex',duration:2,reward:6,fine:2,goal:5,clean:true,pt:'Top 5 sem incidentes',en:'Clean top 5'},
    {name:'Nova',duration:5,reward:12,fine:5,goal:2,rep:100,pt:'Top 2',en:'Top 2'}
  ];
  function sponsors(){return partners.map(p=>p.name);}
  function invite(s,row) {
    const old=s.mail.length;
    partners.forEach((p,i)=>{
      if(i===s.sponsor || s.mail.includes(i))return;
      const eligible=row ? row.place && (p.rep ? s.rep>=p.rep && row.place<=p.goal :
        row.place<=p.goal && (!p.clean || row.incidents===0)) :
        (p.rep ? s.rep>=p.rep : i===1 && s.wins>0);
      if(eligible)s.mail.push(i);
    });
    return s.mail.length-old;
  }
  function restoreDesk(data) {
    state.history=Array.isArray(data?.history)?data.history.filter(r=>r && calendar.includes(r.track)).slice(-30):[];
    state.remaining=state.sponsor<0?0:Math.min(partners[state.sponsor].duration,
      Number.isInteger(data?.remaining)&&data.remaining>0?data.remaining:partners[state.sponsor].duration);
    state.mail=Array.isArray(data?.mail)?[...new Set(data.mail.filter(i=>Number.isInteger(i)&&partners[i]&&i!==state.sponsor))]:[];
    if(!Array.isArray(data?.mail))invite(state);
  }
  function decision(action,i) {
    if(!Number.isInteger(i)||key()!==storageKey)return false;
    if(action==='team'){
      if(!teams[i]||state.rep<(i===2?100:20))return false;
      state.team=i;
    }else{
      if(!state.mail.includes(i))return false;
      if(action==='sign'){
        if(state.sponsor!==-1)return false;
        state.sponsor=i;
        state.remaining=partners[i].duration;
      }else if(action!=='decline')return false;
      state.mail=state.mail.filter(id=>id!==i);
    }
    save(storageKey,state);
    return true;
  }
  function offers(){
    const button=get('driver-computer');
    const count=state.mail.length;
    button.querySelector('strong').textContent=t('Computador do piloto','Driver computer');
    button.querySelector('small').textContent=t('Desempenho • Contratos • Comissários','Performance • Contracts • Stewards');
    get('driver-offer-count').textContent=count?count+(count===1?t(' proposta',' offer'):t(' propostas',' offers')):t('Abrir →','Open →');
    button.onclick=()=>window.openDriverDesk({
      state,partners,teams,t,calendar,
      choose(action,i){
        if(!decision(action,i))return false;
        draw();portrait(draft);offers();
        return true;
      }
    });
  }
  const fields = ['name','number','graphic','wear','skinTone','eyes','hairColor','haircut','helmet','suit','visor','style'];
  let draft, context, baseName, baseNumber;
  function registration() {
    if (context !== 'register') return;
    return {...draft, name:draft.name.trim() || get('garage-username').value.trim()};
  }
  function mount(player, registering) {
    const next = player ? 'account:'+player.username : registering ? 'register' : 'guest';
    if (next === context) return;
    context = next;
    draft = null;
    const guest = get('guest-career'), register = get('register-driver');
    guest.hidden = !!player || registering;
    guest.open = false;
    register.hidden = !registering;
    const studio = get('driver-studio');
    (player ? get('account-career') : registering ? register : guest).append(studio);
    studio.querySelector('.driver-editor').open = true;
    guest.ontoggle = () => { if (guest.open && context === 'guest') editPilot(); };
    get('journey-manage').onclick = () => {
      window.NeuroGarage.showPage('account');
      if (window.NeuroGarage.getPlayer()) window.NeuroAccount.show('career');
      else if (context === 'guest') guest.open = true;
      studio.scrollIntoView({block:'center'});
    };
    if (registering) editPilot();
  }
  function editPilot() {
    load();
    const register = context === 'register';
    const base = register ? defaults : state;
    if (!register && draft && (state.name !== baseName || state.number !== baseNumber)) draft = null;
    baseName = state.name; baseNumber = state.number;
    if (!draft) draft = Object.fromEntries(fields.map(k=>[k,base[k]]));
    for (const k of fields) {
      const input=get('driver-'+k);
      input.value=draft[k];
      input[k==='number'||input.tagName==='SELECT'?'onchange':'oninput']=()=>{
        draft[k]=k==='number'?Math.min(99,Math.max(0,Math.round(+input.value||0))):input.value;
        if (k==='number') input.value=draft[k];
        portrait(draft);
      };
    }
    portrait(draft);
    if (register) return;
    draw(); offers();
    const apply=get('driver-apply');
    apply.onclick=async()=>{
      const owner=context;
      const look={...draft,name:draft.name.trim() || window.NeuroGarage.getPlayer()?.username || ''};
      if (owner !== 'guest') {
        apply.disabled=true;
        const ok=await window.NeuroGarage.saveDesign(look);
        apply.disabled=false;
        if (context!==owner) return;
        if (!ok) {get('driver-save').textContent=get('garage-status').textContent;return;}
      }
      Object.assign(state,look);
      baseName=look.name; baseNumber=look.number;
      save(storageKey,state);
      draw();
      get('driver-save').textContent=volatile ? t('Sem armazenamento local.','Local storage unavailable.') :
        owner==='guest' ? t('Piloto salvo neste dispositivo.','Driver saved on this device.') : t('Piloto salvo na conta.','Driver saved to your account.');
    };
  }
  function show(){
    load();
    get('menu-track').value=calendar[state.stage];
    draw();
  }
  function start(){
    load();
    const s={...state,mail:[...state.mail]},i=s.stage;
    return {profile:s,initial:{...s},key:storageKey,track:calendar[i],laps:i<3?1:3,difficulty:i<2?'easy':i<5?'normal':'hard',
      tuning:teams[s.team]?.kit||{},sponsor:sponsors()[s.sponsor]};
  }
  function finish(event,car){
    if(event.summary)return event.summary;
    const s=event.profile,place=car.place,valid=car.finishTime!=null&&!car.engineFailure&&place>0;
    const passed=valid&&place<=goals[s.stage],champ=passed&&s.stage===6;
    const review=car.drivingReview||{};
    const incidents=Math.max(0,Math.trunc(review.incidents||0));
    const contract=partners[s.sponsor];
    const earned=contract && valid && place<=contract.goal && (!contract.clean || !incidents);
    const bonus=earned && incidents<2?contract.reward:0;
    const base=valid?(passed?20:5)+(place===1?15:place<=3?5:0):0;
    const fine=contract && incidents>=3?Math.min(s.rep+base,contract.fine):0;
    const points=base+bonus-fine;
    const before=s.rep;
    const row={season:s.season,stage:s.stage+1,track:event.track,place:valid?place:0,
      lap:car.bestLap||null,speed:review.topSpeed||0,passes:review.overtakes||0,
      incidents,bonus,fine,points,sponsor:s.sponsor,date:Date.now()};
    s.history=[...s.history,row].slice(-30);
    const expired=contract && --s.remaining===0;
    if(expired)s.sponsor=-1;
    s.rep+=points;
    if(valid&&place===1)s.wins++;
    if(passed)s.stage=(s.stage+1)%7;
    if(champ)s.season++;
    // Keep edits made in the pause menu without changing this round's bonuses.
    const updated = {...s};
    if (event.key===storageKey && event.initial) {
      for(const k of [...fields,'team','sponsor','remaining','mail']) if(state[k] !== event.initial[k]) updated[k]=state[k];
    }
    const incoming=invite(updated,row);
    save(event.key,updated);
    if(event.key===storageKey)state=updated;
    const result=champ?t('Campeão da temporada!','Season champion!'):passed?t('Etapa concluída','Round complete'):t('Tente a etapa novamente','Retry this round');
    event.summary=[result,(points>=0?'+':'')+points+' REP',
      bonus && t('Bônus de patrocínio +','Sponsor bonus +')+bonus+' REP',
      fine ? t('Multa −','Fine −')+fine+' REP' : contract && incidents>=2 && t('Bônus suspenso','Bonus suspended'),
      expired && t('Contrato encerrado','Contract ended'),
      incoming ? t('Nova proposta no computador do piloto','New offer on the driver computer') :
        [20,100].some(n=>before<n&&s.rep>=n) && t('Nova equipe disponível','New team available')
    ].filter(Boolean).join(' · ');
    return event.summary;
  }
  window.NeuroJourney={show,start,finish,mount,editPilot,registration,decision};
})();