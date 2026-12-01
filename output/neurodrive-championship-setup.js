(() => {
  'use strict';
  const root=document.getElementById('championship-setup');if(!root)return;
  const mode=document.getElementById('menu-mode'), key='neurodrive-championship-calendar-v1';
  const circuits=window.NeuroTracks.filter(t=>!t.driftOnly), allowed=new Set(circuits.map(t=>t.id));
  let tracks=['serra','veloz','tecnico'];
  try {const saved=JSON.parse(localStorage.getItem(key));if(Array.isArray(saved)&&saved.length>=2&&saved.length<=7&&saved.every(id=>allowed.has(id)))tracks=saved;}catch{}
  const t=(pt,en)=>window.NeuroI18n?.language==='en-US'?en:pt;
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(tracks));}catch{}};
  function render(focusIndex=-1){
    root.hidden=mode.value!=='championship';
    const circuit=document.getElementById('menu-track');circuit.closest('label').hidden=!root.hidden;
    if(!root.hidden){circuit.value=tracks[0];window.updateNeuroCircuitPreview?.(id=>document.getElementById(id));}
    root.replaceChildren();root.setAttribute('translate','no');
    const title=document.createElement('h4');title.textContent=t('Calend\u00e1rio do campeonato','Championship calendar');root.append(title);
    const help=document.createElement('p');help.textContent=t('Escolha os circuitos na ordem da disputa. Voltas, clima e dificuldade abaixo valem para todas as etapas.','Choose circuits in race order. Laps, weather and difficulty below apply to every round.');root.append(help);
    tracks.forEach((id,i)=>{
      const row=document.createElement('div');row.className='championship-stage';
      const label=document.createElement('label');label.textContent=t('Etapa ','Round ')+(i+1);
      const select=document.createElement('select');select.className='form-select';select.id='championship-stage-'+i;
      circuits.forEach(track=>{const option=document.createElement('option');option.value=track.id;option.textContent=window.NeuroI18n?.t?.(track.name)||track.name;select.append(option);});
      select.value=id;select.onchange=()=>{tracks[i]=select.value;save();if(i===0){document.getElementById('menu-track').value=tracks[0];window.updateNeuroCircuitPreview?.(id=>document.getElementById(id));}};label.append(select);row.append(label);
      const button=(text,accessible,disabled,action)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=text;b.setAttribute('aria-label',accessible);b.disabled=disabled;b.onclick=action;row.append(b);};
      button('\u2191',t('Mover etapa para cima','Move round up'),i===0,()=>{[tracks[i-1],tracks[i]]=[tracks[i],tracks[i-1]];save();render(i-1);});
      button('\u2193',t('Mover etapa para baixo','Move round down'),i===tracks.length-1,()=>{[tracks[i+1],tracks[i]]=[tracks[i],tracks[i+1]];save();render(i+1);});
      button('\u00d7',t('Remover etapa','Remove round'),tracks.length<=2,()=>{tracks.splice(i,1);save();render(Math.min(i,tracks.length-1));});
      root.append(row);
    });
    const add=document.createElement('button');add.type='button';add.className='btn';add.textContent=t('Adicionar etapa','Add round')+` (${tracks.length}/7)`;add.disabled=tracks.length>=7;add.onclick=()=>{tracks.push(circuits.find(c=>!tracks.includes(c.id))?.id||'serra');save();render(tracks.length-1);};root.append(add);
    if(focusIndex>=0)document.getElementById('championship-stage-'+focusIndex)?.focus({preventScroll:true});
  }
  window.NeuroChampionshipSetup={tracks:()=>tracks.slice(),refresh:()=>render()};
  mode.addEventListener('change',render);
  // Existing mode cards call onchange directly, so also observe their clicks.
  for(const id of ['mode-shortcut-championship','mode-shortcut-race','mode-shortcut-drift'])document.getElementById(id)?.addEventListener('click',()=>render());
  window.addEventListener('neurodrive:language',()=>render());render();
})();
