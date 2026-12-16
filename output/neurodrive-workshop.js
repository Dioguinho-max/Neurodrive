(() => {
 const get=id=>document.getElementById(id),t=s=>window.NeuroI18n?.t(s)||s;
 let refreshDyno;
 let category='induction',section='paint',lastKey='',profile,buy,draft,equippedStamp='';
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=t(text);if(cls)n.className=cls;return n;};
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
  if(value==='engine')requestAnimationFrame(function fill(){
   if(section!=='engine')return;
   const image=document.querySelector('.workshop-image:not([src])');
   if(!image)return;
   const url=window.NeuroGarage?.partImage?.(image.dataset.part);
   if(url){image.src=url;requestAnimationFrame(fill);}
  });
  if(value==='dyno'&&window.innerHeight<=480){
   requestAnimationFrame(()=>{if(section==='dyno')get('workshop-dyno').closest('.workshop-layout')?.scrollIntoView({block:'start'});});
  }
  window.NeuroGarage?.setWorkshopView?.(value==='engine',value==='dyno');
  for(const id of ['paint','style','engine','dyno']){
   get('workshop-tab-'+id)?.setAttribute('aria-pressed',String(id===value));
   const panel=get(id==='style'?'garage-customization':'workshop-'+id);
   if(panel)panel.hidden=id!==value;
  }
 }
 for(const id of ['paint','style','engine','dyno'])if(get('workshop-tab-'+id))get('workshop-tab-'+id).onclick=()=>select(id);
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
  summary.append(node('strong',t('Limite estimado')+': '+spec.speed+' km/h'),node('span','Referência: carro Equilibrado. A velocidade real depende da pista e da pilotagem.'));
  const nav=node('div','','workshop-categories');nav.setAttribute('role','group');nav.setAttribute('aria-label',t('Peças do motor'));
  const categories=[];
  function choose(id){
   category=id;
   for(const entry of categories){
    entry.panel.hidden=entry.slot!==id;
    entry.button.setAttribute('aria-pressed',String(entry.slot===id));
   }
  }
  root.prepend(nav);
  for(const [slot,label]of [['induction','Admissão'],['ecu','Eletrônica'],['exhaust','Escapamento'],['cooling','Arrefecimento'],['cam','Comando de válvulas'],['fuel','Injeção']]){
   const group=node('section','', 'workshop-category');const tab=node('button',label);tab.type='button';tab.onclick=()=>choose(slot);
   nav.append(tab);categories.push({slot,panel:group,button:tab});
   const current=window.NeuroTuning.parts.find(p=>p.id===equipped[slot]);
   group.append(node('h4',t('Instalado')+' · '+t(current.name)));
   const list=node('div','', 'workshop-parts');
   for(const part of window.NeuroTuning.parts.filter(p=>p.slot===slot)){
    const item=node('article','', 'workshop-part'),installed=equipped[slot]===part.id,has=part.price===0||owned.includes(part.id);
    const image=node('img','','workshop-image');image.alt=t(part.name);image.dataset.part=part.id;item.append(image);
    item.dataset.installed=String(installed);
    item.append(node('span',installed?'INSTALADO':has?'NA OFICINA':'MELHORIA','workshop-kicker'),node('h5',part.name),node('p',part.detail));
    const button=node('button',installed?'Instalado':has?'Instalar':t('Comprar e instalar')+' · '+part.price+' '+t('moedas'),'btn');
    button.type='button';button.disabled=!player||busy||installed||(!has&&player.coins<part.price);
    if(!player)button.textContent=t('Entre para usar');
    else if(!has&&player.coins<part.price)button.textContent=t('Faltam')+' '+(part.price-player.coins)+' '+t('moedas');
    button.onclick=async()=>{
     if(await buy('workshop',{part:part.id},'Motor atualizado! Vale na próxima largada.')){
      const after=window.NeuroTuning.normalize(window.NeuroGarage.getPlayer()?.workshop?.equipped);
      if(after[slot]===part.id)window.NeuroGarage.showEngineAssembly(equipped,after,slot);
     }
    };
    const preview=node('button','Ver montagem','btn secondary');preview.type='button';
    preview.onclick=()=>{draft={...draft,[slot]:part.id};refreshDyno?.(equipped,draft);window.NeuroGarage?.previewEngine?.(draft,slot);previewNote.textContent=t('Prévia sem compra')+' · '+t(part.name);get('garage-preview-note').textContent=previewNote.textContent;get('garage-preview-canvas')?.scrollIntoView?.({block:'center',behavior:'smooth'});};
    item.append(button,preview);list.append(item);
   }group.append(list);root.append(group);
  }
  choose(category);root.append(summary);
  refreshDyno=window.NeuroDyno?.mount(get('workshop-dyno'));
  refreshDyno?.(equipped,draft);
  window.NeuroDyno?.serviceMenu(get('workshop-dyno'),player,act,busy,refreshDyno.stop);
  select(section);
 }};
})();
