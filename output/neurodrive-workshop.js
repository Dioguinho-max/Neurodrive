(() => {
 const get=id=>document.getElementById(id),t=s=>window.NeuroI18n?.t(s)||s;
 let refreshDyno;
 let category='induction',section='paint',lastKey='',profile,buy,draft,equippedStamp='';
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=t(text);if(cls)n.className=cls;return n;};
 function fillImages(){
  requestAnimationFrame(function fill(){
   if(section!=='engine')return;
   const image=document.querySelector('.workshop-category:not([hidden]) .workshop-image:not([src])');
   if(!image)return;
   const url=window.NeuroGarage?.partImage?.(image.dataset.part);
   if(url){image.src=url;requestAnimationFrame(fill);}
  });
 }
 function select(value){
  if(section!==value){
   if(section==='dyno')refreshDyno?.stop();
   if(['engine','dyno'].includes(section)&&!['engine','dyno'].includes(value)){draft=window.NeuroTuning.normalize(profile?.workshop?.equipped);refreshDyno?.(draft,draft);window.NeuroGarage?.previewEngine?.(draft);}
   get('workshop-tab-'+value)?.closest('nav')?.scrollIntoView({block:'start'});
  }
  section=value;
  get('garage-store-screen').dataset.section=value;
  const jump=get('workshop-jump');
  if(jump){jump.textContent=t(value==='engine'?'Ver categorias':value==='style'?'Editar visual':'Ver pinturas');jump.onclick=()=>get(value==='style'?'garage-customization':'workshop-'+value)?.scrollIntoView({block:'start'});}
  if(value==='engine')fillImages();
  if(value==='dyno'&&window.innerHeight<=480){
   requestAnimationFrame(()=>{if(section==='dyno')get('workshop-dyno').closest('.workshop-layout')?.scrollIntoView({block:'start'});});
  }
  window.NeuroGarage?.setWorkshopView?.(value==='engine',value==='dyno');
  for(const id of ['paint','style','engine','dyno','service']){
   get('workshop-tab-'+id)?.setAttribute('aria-pressed',String(id===value));
   const panel=get(id==='style'?'garage-customization':'workshop-'+id);
   if(panel)panel.hidden=id!==value;
   if(id==='style'&&value==='style')window.NeuroGarage?.drawCatalog?.();
  }
 }
 for(const id of ['paint','style','engine','dyno','service'])if(get('workshop-tab-'+id))get('workshop-tab-'+id).onclick=()=>select(id);
  function serviceMenu(root,player,act,busy){
    const shop=window.NeuroMaintenance;
    if(!shop)return;
    const en=window.NeuroI18n?.language?.startsWith('en');
    const state=shop.state(player?.workshop?.condition);
    const create=(tag,text)=>{
      const el=document.createElement(tag);el.textContent=text;
      if(tag==='button')el.type='button';
      return el;
    };
    const urgent=shop.due(state);
    const alert=get('menu-service-alert');
    alert.hidden=!urgent.length;
    get('workshop-tab-service').classList.toggle('needs-service',!!urgent.length);
    if(urgent.length){
      const first=urgent[0];
      const summary=shop.name(first)+' · '+Math.ceil(state[first])+'%'+(urgent.length>1?'  +'+(urgent.length-1):'');
      alert.querySelector('strong').textContent=summary;
      alert.onclick=()=>{
        window.NeuroGarage.showPage('store');
        select('service');
        get('workshop-tab-service').focus({preventScroll:true});
        root.scrollIntoView({block:'start'});
      };
    }
    const box=create('div','');
    box.className='service-menu';
    box.append(create('h3',en?'Maintenance':'Manutenção'));
    const info=create('p',!player?(en?'Sign in to keep wear and pay for repairs.':'Entre na conta para manter o desgaste e pagar pelos serviços.'):
      (en?'Balance · ':'Saldo · ')+player.coins+(en?' coins':' moedas'));
    box.append(info);
    const failed=Object.keys(shop.parts).find(k=>shop.parts[k][4]&&state[k]<=0);
    if(failed)box.append(create('strong',(en?'Repair required · ':'Reparo obrigatório · ')+shop.name(failed)));
    function product(key){
      const img=document.createElement('img');
      img.className='service-art';
      img.alt='';
      img.src='assets/maintenance/'+key+'.svg';
      return img;
    }
    function order(key,label){
      const job=shop.service(state,key);
      const button=create('button',label+' · '+job.price);
      button.disabled=busy||!player||player.coins<job.price||
        (key==='mix'||key==='water'?state.fluid===key&&state.coolant>=100:state[key]>=100);
      button.onclick=()=>act('workshop',{service:key,revision:state.revision},en?'Service complete.':'Serviço concluído.');
      return button;
    }
    function coolant(){
    box.append(create('h4',shop.name('coolant')+' · '+Math.ceil(state.coolant)+'% · '+(state.fluid==='water'?(en?'Water':'Água'):(en?'Coolant mix':'Aditivo'))));
    box.append(create('p',en?'Water heats up faster and needs more pit stops.':'Água comum esquenta mais rápido e exige mais paradas.'));
    const fluids=create('section','');
    fluids.className='service-fluids';
    for(const [id,title] of [['water',en?'Water':'Água'],['mix',en?'Coolant mix':'Aditivo']]){
      const button=order(id,title);
      button.prepend(product(id));
      fluids.append(button);
    }
    box.append(fluids);
    }
    if(urgent.length)box.append(create('h4',en?'Needs attention':'Prioridade de revisão'));

    for(const internal of [null,false,true]){
      if(internal===false&&!urgent.includes('coolant'))coolant();
      if(internal!==null){
      box.append(create('h4',internal?(en?'Engine teardown':'Motor · desmontagem'):(en?'Quick service':'Serviço rápido')));
      box.append(create('p',internal?(en?'A broken part ends your race. Worn rings burn oil. A leaking gasket drains coolant.':'Quebra interna encerra a prova. Anéis ruins queimam óleo. Junta ruim causa vazamento e fervura.'):(en?'Pit stops include tires, fluid top-ups and quick repairs below 25%.':'Nos boxes, a equipe troca os pneus, completa os fluidos e substitui peças rápidas abaixo de 25%.')));
      }
      for(const key of internal===null?urgent:Object.keys(shop.parts)){
        const part=shop.parts[key];
        if(key==='coolant'&&internal===null)coolant();
        if(key==='coolant'||(internal!==null&&(urgent.includes(key)||Boolean(part[4])!==internal)))continue;
        const row=create('div',''),label=create('div',shop.name(key)+' · '+Math.ceil(state[key])+'%');
        const bar=create('progress','');bar.max=100;bar.value=state[key];
        label.append(bar);
        if(state[key]<25){
          const symptoms={
            air:['Restrição de ar','Restricted intake'],oilFilter:['Consumo de óleo','Oil loss'],
            fuelFilter:['Perda em alta','Power loss at high RPM'],plugs:['Falha de ignição','Misfire'],
            wires:['Falha sob carga','Ignition loss under load'],belt:['Superaquecimento','Overheating'],
            pump:['Superaquecimento','Overheating'],oil:['Risco de quebra','Engine damage risk'],
            rings:['Fumaça e consumo de óleo','Smoke and oil loss'],gasket:['Vazamento de fluido','Coolant leak'],
            head:['Temperatura elevada','High temperature'],piston:['Perda de potência','Power loss'],
            crank:['Perda de potência','Power loss']
          };
          label.append(create('small',state[key]===0&&internal?'DNF':symptoms[key][en?1:0]));
        }
        row.dataset.low=String(state[key]<25);
        row.append(product(key),label,order(key,en?'Replace':'Trocar'));box.append(row);
      }
    }

    root.replaceChildren(box);
  }
 window.NeuroWorkshop={render(player,act,busy){
  profile=player;buy=act;
  const root=get('workshop-engine');if(!root||!window.NeuroTuning)return;
  const key=JSON.stringify([player?.username,player?.coins,player?.workshop,busy,document.documentElement.lang]);
  if(key===lastKey)return;lastKey=key;
  refreshDyno?.stop();
  root.replaceChildren();
  root.append(node('p','As peças valem no solo e online. Trocas entram na próxima largada. Mais potência exige cuidado nas curvas.','workshop-note'));
  const equipped=window.NeuroTuning.normalize(player?.workshop?.equipped),owned=player?.workshop?.owned||[];
  const stamp=JSON.stringify([player?.username,equipped]);
  if(stamp!==equippedStamp){equippedStamp=stamp;draft={...equipped};window.NeuroGarage?.previewEngine?.(draft);}
  const previewNote=node('p','Prévia sem compra · Escolha uma peça para ver a montagem.','workshop-note');previewNote.setAttribute('aria-live','polite');root.append(previewNote);
  const restore=node('button','Mostrar peças instaladas','btn');restore.type='button';restore.onclick=()=>{draft={...equipped};refreshDyno?.(equipped,draft);window.NeuroGarage?.previewEngine?.(draft);previewNote.textContent=t('Peças instaladas');get('garage-preview-note').textContent=previewNote.textContent;};root.append(restore);
  const spec=window.NeuroTuning.spec(window.NeuroVehicles.balanced,equipped);
  const summary=node('div','', 'workshop-summary');
  summary.append(node('strong',t('Limite estimado')+': '+spec.speed+' km/h'),node('span','Estimativa para o asfalto. A velocidade real depende da pista e da pilotagem.'));
  const nav=node('div','','workshop-categories');nav.setAttribute('role','group');nav.setAttribute('aria-label',t('Peças do motor'));
  const categories=[];
  function choose(id){
   category=id;
   summary.hidden=id==='rally';
   fillImages();
   for(const entry of categories){
    entry.panel.hidden=entry.slot!==id;
    entry.button.setAttribute('aria-pressed',String(entry.slot===id));
   }
  }
  root.prepend(nav);
  for(const [slot,label]of [['induction','Admissão'],['ecu','Eletrônica'],['exhaust','Escapamento'],['cooling','Arrefecimento'],['cam','Comando de válvulas'],['fuel','Injeção'],['handling','Pilotagem'],['rally','Rali']]){
   const group=node('section','', 'workshop-category');const tab=node('button',label);tab.type='button';tab.onclick=()=>choose(slot);
   nav.append(tab);categories.push({slot,panel:group,button:tab});
   const multi=slot==='rally'||slot==='handling';
   if(slot==='rally')tab.id='workshop-rally-tab';
   if(slot==='handling'){
    for(const [key,labels] of Object.entries(window.NeuroTuning.adjustments)){
     const row=node('div','','workshop-categories');
     group.append(node('h4',labels[0]),node('p',labels[4],'workshop-note'),row);
     for(let i=0;i<3;i++){
      const id=key+i,button=node('button',labels[i+1]);
      button.type='button';button.disabled=!player||busy||equipped[key]===id;
      button.setAttribute('aria-pressed',String(equipped[key]===id));
      button.onclick=()=>buy('workshop',{part:id},'Acerto atualizado para a próxima disputa.');
      row.append(button);
     }
    }
    if(!player)group.append(node('p','Entre para usar'));
   }
   const catalog=window.NeuroTuning.parts.filter(p=>multi
    ? p.price && (slot==='rally'?p.slot.startsWith('rally'):p.category==='handling')
    : p.slot===slot);
   const current=catalog.find(p=>p.id===equipped[slot]);
   group.append(node('h4',multi?(slot==='rally'?'Rali · Trilha da Mata Alta':'Ajustes de pilotagem'):t('Instalado')+' · '+t(current.name)));
   const list=node('div','', 'workshop-parts');
   for(const part of catalog){
    const {slot}=part;
    const item=node('article','', 'workshop-part'),installed=equipped[slot]===part.id,has=part.price===0||owned.includes(part.id);
    const image=node('img','','workshop-image');image.alt=t(part.name);image.dataset.part=part.id;item.append(image);
    item.dataset.installed=String(installed);
    item.append(node('span',installed?'INSTALADO':has?'NA OFICINA':'MELHORIA','workshop-kicker'),node('h5',part.name),node('p',part.detail));
    const target=multi&&installed?window.NeuroTuning.defaults[slot]:part.id;
    const button=node('button',installed?(multi?'Voltar ao original':'Instalado'):has?'Instalar':t('Comprar e instalar')+' · '+part.price+' '+t('moedas'),'btn');
    button.type='button';button.disabled=!player||busy||(installed&&!multi)||(!has&&player.coins<part.price);
    if(!player)button.textContent=t('Entre para usar');
    else if(!has&&player.coins<part.price)button.textContent=t('Faltam')+' '+(part.price-player.coins)+' '+t('moedas');
    button.onclick=async()=>{
     if(await buy('workshop',{part:target},multi?'Acerto atualizado para a próxima disputa.':'Motor atualizado! Vale na próxima largada.')){
      const after=window.NeuroTuning.normalize(window.NeuroGarage.getPlayer()?.workshop?.equipped);
      if(after[slot]===target)window.NeuroGarage.showEngineAssembly(equipped,after,slot);
     }
    };
    const preview=node('button','Ver montagem','btn secondary');preview.type='button';
    preview.onclick=()=>{if(multi&&draft[slot]===target)window.NeuroGarage?.previewEngine?.(equipped);draft={...draft,[slot]:target};refreshDyno?.(equipped,draft);window.NeuroGarage?.previewEngine?.(draft,slot);previewNote.textContent=t('Prévia sem compra')+' · '+t(target===part.id?part.name:'Original');get('garage-preview-note').textContent=previewNote.textContent;get('garage-preview-canvas')?.scrollIntoView?.({block:'center',behavior:'smooth'});};
    item.append(button,preview);list.append(item);
   }group.append(list);root.append(group);
  }
  choose(category);root.append(summary);
  refreshDyno=window.NeuroDyno?.mount(get('workshop-dyno'));
  refreshDyno?.(equipped,draft);
  serviceMenu(get('workshop-service'),player,act,busy);
  select(section);
 }};
})();
