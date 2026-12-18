/* Keep the existing inputs and actions: arrange the Play page into two steps. */
(() => {
 const get=id=>document.getElementById(id),root=get('menu-race-screen');if(!root)return;
 const en=()=>window.NeuroI18n?.language==='en-US',t=(pt,eng)=>en()?eng:pt;
 const header=document.createElement('div');header.className='setup-step-tabs';header.setAttribute('role','group');
 const stages=[document.createElement('section'),document.createElement('section')];stages.forEach(s=>s.className='setup-stage');
 const original=[...root.children];
 const firstIds=new Set(['challenge-options','rally-route','menu-mode','circuit-preview']);
 for(const node of original){const first=firstIds.has(node.id)||node.classList.contains('mode-shortcuts')||node.classList.contains('mode-icon-defs')||node.tagName==='H3'||node.classList.contains('menu-eyebrow');stages[first?0:1].append(node);}
 let step=0;
 const tabs=stages.map((_,i)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.onclick=()=>show(i,true);header.append(b);return b;});
 const next=document.createElement('button');next.type='button';next.className='btn btn-primary setup-continue';next.onclick=()=>show(1,true);stages[0].append(next);
 const back=document.createElement('button');back.type='button';back.className='btn setup-back';back.onclick=()=>show(0,true);stages[1].prepend(back);
 root.append(header,...stages);
 function show(value,focus=false){step=value;stages.forEach((s,i)=>s.hidden=i!==step);tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(step===i)));if(focus){tabs[step].focus({preventScroll:true});get('race-menu').scrollTop=0;} }
 function translate(){tabs[0].textContent=t('1. Modo e circuito','1. Mode and circuit');tabs[1].textContent=t('2. Configurar disputa','2. Event settings');next.textContent=t('Configurar corrida \u2192','Set up race \u2192');back.textContent=t('\u2190 Escolher circuito','\u2190 Choose circuit');header.setAttribute('aria-label',t('Preparar partida','Set up event'));}
 // Direct choice cards for weather and difficulty; native values remain the source of truth.
 for(const id of ['menu-weather','menu-difficulty']){
  const select=get(id),group=document.createElement('div');group.className='setup-choice-cards';select.after(group);select.classList.add('setup-native-select');
  const buttons=[...select.options].map(option=>{const b=document.createElement('button');b.type='button';b.className='btn';b.onclick=()=>{if(select.disabled)return;select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));};group.append(b);return [option,b];});
  const update=()=>{for(const [option,b]of buttons){b.textContent=window.NeuroI18n?.t(option.textContent)||option.textContent;b.setAttribute('aria-pressed',String(select.value===option.value));}};
  const syncDisabled=()=>{for(const [,button] of buttons)button.disabled=select.disabled;};
  new MutationObserver(syncDisabled).observe(select,{attributes:true,attributeFilter:['disabled']});syncDisabled();
  select.addEventListener('change',update);window.addEventListener('neurodrive:language',update);update();
 }
 get('menu-page-race').addEventListener('click',()=>show(0));get('menu-new-event').addEventListener('click',()=>show(0));
 window.addEventListener('neurodrive:language',translate);translate();show(0);
})();
