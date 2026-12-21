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
    if(storageKey===key())return;
    storageKey=key();volatile=false;
    let data;
    try{data=JSON.parse(localStorage.getItem(storageKey));}catch{}
    state={...defaults};
    for(const k of ['stage','season','rep','wins','number','team','sponsor'])
      if(Number.isSafeInteger(data?.[k])&&data[k]>=0)state[k]=data[k];
    if(state.stage>=calendar.length)state.stage=0;
    if(!teams[state.team])state.team=-1;
    if(state.sponsor>1)state.sponsor=-1;
    if(typeof data?.name==='string')state.name=data.name.slice(0,16);
    for(const k of ['helmet','suit','visor','skinTone','hairColor','eyes'])if(validColor(data?.[k]))state[k]=data[k];
    if(['sweep','short','curl','long','bare'].includes(data?.haircut))state.haircut=data.haircut;
    if(['bolt','stripe','apex'].includes(data?.graphic))state.graphic=data.graphic;
    if(data?.wear==='helmet')state.wear='helmet';
    if(['jump','salute','spin'].includes(data?.style))state.style=data.style;
  }
  function save(k,s){
    try{localStorage.setItem(k,JSON.stringify(s));}catch{volatile=true;}
  }
  function draw(){
    const preview=get('driver-portrait');
    window.previewNeuroDriver?.({...state,sponsorName:sponsors()[state.sponsor]});
    for(const k of ['helmet','suit','visor'])preview.style.setProperty('--'+k,state[k]);
    get('driver-bib').textContent=state.number;
    get('driver-label').textContent=state.name||t('Estreante','Rookie');
    get('driver-contract').textContent=(teams[state.team]?.name||t('Independente','Independent'))+' · '+(sponsors()[state.sponsor]||t('Sem patrocínio','Unsigned'));
    get('driver-stats').textContent=t('Temporada ','Season ')+state.season+'   /   '+state.rep+' REP   /   '+state.wins+(state.wins===1?t(' vitória',' win'):t(' vitórias',' wins'));
    get('driver-next').textContent=t('Etapa ','Round ')+(state.stage+1)+'/7 · '+get('menu-track').selectedOptions[0].textContent;
    const event=start();
    const distance=event.laps===1?t('1 volta','1 lap'):t('3 voltas','3 laps');
    const level={easy:t('Fácil','Easy'),normal:'Normal',hard:t('Difícil','Hard')}[event.difficulty];
    get('driver-goal').textContent=distance+' · '+level+' · '+(goals[state.stage]===1?t('Vença a final para conquistar o título!','Win the final to claim the title!'):t('Largue em último e termine no top ','Start last and finish in the top ')+goals[state.stage]+t(' para avançar.',' to advance.'));
    get('driver-save').textContent=volatile?t('Sem armazenamento. Progresso apenas nesta aba.','Storage unavailable. Progress only in this tab.'):t('Salvo neste dispositivo · ','Saved on this device · ')+(storageKey.endsWith(':guest')?t('Visitante','Guest'):storageKey.split(':').pop());
    get('driver-progress').value=state.stage;
  }
  function sponsors(){return ['APEX Motors','Pulso Racing'];}
  function offers(){
    const root=get('driver-offers');root.replaceChildren();
    let available=0;
    function offer(kind,i,name,desc,ready,condition){
      if(ready)available++;
      const b=document.createElement('button');
      b.type='button';b.className='btn';b.disabled=!ready;
      b.setAttribute('aria-pressed',String(state[kind]===i));
      b.textContent=name+' · '+(ready?desc:condition);
      b.onclick=()=>{state[kind]=i;save(storageKey,state);draw();offers();};
      root.append(b);
    }
    teams.forEach((team,i)=>offer('team',i,team.name,en()?team.en:team.pt,state.rep>=(i===2?100:20),(i===2?100:20)+' REP'));
    sponsors().forEach((name,i)=>offer('sponsor',i,name,i?t('+15 REP por vitória','+15 REP per win'):t('+5 REP por pódio','+5 REP per podium'),
      i?state.wins>0:state.rep>=40,i?t('Vença uma corrida','Win a race'):'40 REP'));
    get('driver-offer-count').textContent=available?' · '+available+'/5':'';
  }
  function show(){
    load();
    get('menu-track').value=calendar[state.stage];
    for(const k of ['name','number','graphic','wear','skinTone','eyes','hairColor','haircut','helmet','suit','visor','style']){
      const input=get('driver-'+k);input.value=state[k];
      input[k==='number'||input.tagName==='SELECT'?'onchange':'oninput']=()=>{
        state[k]=k==='number'?Math.min(99,Math.max(1,Math.round(+input.value||1))):input.value;
        if(k==='number')input.value=state[k];
        save(storageKey,state);draw();
      };
    }
    draw();offers();
  }
  function start(){
    load();
    const s={...state},i=s.stage;
    return {profile:s,key:storageKey,track:calendar[i],laps:i<3?1:3,difficulty:i<2?'easy':i<5?'normal':'hard',
      tuning:teams[s.team]?.kit||{},sponsor:sponsors()[s.sponsor]};
  }
  function finish(event,car){
    if(event.summary)return event.summary;
    const s=event.profile,place=car.place,valid=car.finishTime!=null&&!car.engineFailure&&place>0;
    const passed=valid&&place<=goals[s.stage],champ=passed&&s.stage===6;
    const bonus=valid?(s.sponsor===0&&place<=3?5:s.sponsor===1&&place===1?15:0):0;
    const points=valid?(passed?20:5)+(place===1?15:place<=3?5:0)+bonus:0;
    const before=s.rep;
    s.rep+=points;
    if(valid&&place===1)s.wins++;
    if(passed)s.stage=(s.stage+1)%7;
    if(champ)s.season++;
    save(event.key,s);
    if(event.key===storageKey)state={...s};
    const unlocked=[20,40,100].some(n=>before<n&&s.rep>=n)||(valid&&place===1&&s.wins===1);
    event.summary=(champ?t('Campeão da temporada!','Season champion!'):passed?t('Etapa concluída','Round complete'):t('Tente a etapa novamente','Retry this round'))+' · +'+points+' REP'+(unlocked?t(' · Nova proposta!',' · New offer!'):'');
    return event.summary;
  }
  window.NeuroJourney={show,start,finish};
})();