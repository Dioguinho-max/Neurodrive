(() => {
  'use strict';
  window.createNeuroPilot = ({ request, updated, preview }) => {
    const get = id => document.getElementById(id);
    const tracks = { serra: 'Serra Verde', veloz: 'Autódromo Veloz', tecnico: 'Vale Técnico', urbano: 'Distrito Neon', costa: 'Costa Aurora', boreal: 'Pico Boreal', canion: 'Cânion Rubro' };
    const lap = value => {
      if (!Number.isFinite(value) || value <= 0) return 'Sem volta registrada';
      const ms=Math.round(value*1000);
      return Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0');
    };
    let player, editingIdentity, photo, busy = false, generation = 0;
    const say = text => { get('pilot-status').textContent = text; };
    const resetPhoto = () => { photo?.close?.(); photo = null; get('pilot-crop').hidden = true; get('pilot-file').value = ''; };
    const lock = value => {
      busy = value; get('pilot-fields').disabled = value;
      for (const id of ['pilot-file','pilot-upload','pilot-remove-photo','pilot-cancel-photo','pilot-search-button']) get(id).disabled = value;
    };
    async function save(route, data) {
      if (busy || !player) return;
      const current = generation; lock(true); say('Salvando seu piloto…');
      try { const result = await request(route, data); if (current !== generation) return; updated(result.player); resetPhoto(); say('Perfil atualizado!'); }
      catch (error) { if (current === generation) say(error.message || 'Não foi possível salvar. Tente novamente.'); }
      finally { lock(false); }
    }
    function draw() {
      if (!photo) return;
      const canvas = get('pilot-canvas'), context = canvas.getContext('2d');
      const size = Math.min(photo.width, photo.height) / Number(get('pilot-zoom').value);
      const x = (photo.width-size) * Number(get('pilot-x').value)/100, y = (photo.height-size) * Number(get('pilot-y').value)/100;
      context.fillStyle = '#14232e'; context.fillRect(0,0,256,256); context.drawImage(photo,x,y,size,size,0,0,256,256);
    }
    get('pilot-form').onsubmit = event => { event.preventDefault(); save('profile', { nickname: get('pilot-nickname').value.trim(), number: Number(get('pilot-number').value) }); };
    get('pilot-file').onchange = async () => {
      const file = get('pilot-file').files[0]; if (!file) return;
      const current = ++generation; resetPhoto();
      if (file.size > 5*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) { say('Escolha uma foto JPG, PNG ou WebP de até 5 MB.'); return; }
      try {
        const image = await createImageBitmap(file);
        if (current !== generation) { image.close(); return; }
        photo = image; get('pilot-zoom').value='1'; get('pilot-x').value=get('pilot-y').value='50';
        get('pilot-crop').hidden=false; draw(); say('Ajuste o enquadramento e confirme em “Usar esta foto”.');
      } catch { say('Não foi possível abrir essa imagem. Escolha outra foto.'); }
    };
    for (const id of ['pilot-zoom','pilot-x','pilot-y']) get(id).oninput=draw;
    get('pilot-upload').onclick = () => { if (photo) save('avatar', { avatar: get('pilot-canvas').toDataURL('image/jpeg', .85) }); };
    get('pilot-cancel-photo').onclick = () => { generation++; resetPhoto(); say('Alteração de foto cancelada.'); };
    get('pilot-remove-photo').onclick = () => save('avatar', { avatar: null });
    const field=get('pilot-search-name'), box=get('pilot-visitor'), status=get('pilot-search-status');
    const t=text=>window.NeuroI18n?.t(text)||text;
    const node=(tag,cls,text)=>{
      const el=document.createElement(tag);
      el.className=cls;
      if(text!==undefined) el.textContent=text;
      return el;
    };
    let searchId=0, paints=[];
    function clearVisit(){
      searchId++;
      box.hidden=true;
      box.replaceChildren();
      status.textContent='';
      status.className='';
      box.setAttribute('aria-busy','false');
    }
    function showPilot(pilot){
      const name=pilot.nickname||pilot.username;
      const header=node('div','visitor-head');
      const portrait=node('span','visitor-avatar',name.slice(0,2).toUpperCase());
      if(pilot.avatar){
        const img=node('img','');
        img.alt='';
        img.onerror=()=>img.remove();
        img.src=pilot.avatar;
        portrait.append(img);
      }
      const identity=node('div','visitor-name');
      identity.append(node('strong','',name),node('span','','@'+pilot.username));
      header.append(portrait,identity,node('span','visitor-number','#'+String(pilot.number??0).padStart(2,'0')));
      const stats=node('dl','visitor-stats');
      for(const [key,label] of Object.entries({races:'Corridas',wins:'Vitórias',podiums:'Pódios',poles:'Poles'})){
        const stat=node('div','');
        stat.append(node('dt','',t(label)),node('dd','',pilot.stats?.[key]??'—'));
        stats.append(stat);
      }
      const body=node('div','visitor-body');
      const car=preview(pilot.equipped);
      if(car){
        const paint=node('div','visitor-paint');
        paint.append(node('span','visitor-label',t('Pintura equipada')),node('strong','',paints.find(s=>s.id===pilot.equipped)?.name||'Original'),car);
        body.append(paint);
      }
      const times=node('div','visitor-times');
      times.append(node('span','visitor-label',t('Melhores voltas')));
      let count=0;
      for(const [id,track] of Object.entries(tracks)){
        const value=pilot.bestLaps?.find(item=>item.track===id)?.time;
        if(!Number.isFinite(value)||value<=0)continue;
        const row=node('div','visitor-lap');
        row.append(node('span','',track),node('strong','',lap(value)));
        times.append(row);count++;
      }
      if(!count)times.append(node('p','',t('Sem volta registrada')));
      body.append(times);
      box.replaceChildren(header,stats,body);
      if(window.NeuroAchievements){
        const details=node('details','visitor-awards'),medals=node('div','pilot-medals'),history=node('ul','pilot-achievement-history');
        window.NeuroAchievements.render(medals,history,pilot.achievements||[]);
        details.append(node('summary','',t('Conquistas')),medals,history);
        box.append(details);
      }
      box.hidden=false;
    }
    field.oninput=clearVisit;
    get('pilot-search-form').onsubmit=async event=>{
      event.preventDefault();
      clearVisit();
      const current=searchId;
      const name=field.value.trim().replace(/^@/,'');
      if(!/^[a-zA-Z0-9_]{3,20}$/.test(name)){
        status.className='search-error';
        status.textContent=t('Use de 3 a 20 letras, números ou _.');
        return;
      }
      box.setAttribute('aria-busy','true');
      status.textContent=t('Buscando piloto…');
      try{
        const {pilot}=await request('pilot?name='+encodeURIComponent(name));
        if(current!==searchId)return;
        showPilot(pilot);
        status.textContent=t('Perfil carregado.');
      }catch(error){
        if(current!==searchId)return;
        status.className='search-error';
        status.textContent=t(error.status===404?'Piloto não encontrado. Confira o nome da conta.':error.status===401?'Entre novamente para buscar pilotos.':'Não foi possível buscar o piloto. Tente novamente.');
      }finally{
        if(current===searchId)box.setAttribute('aria-busy','false');
      }
    };
    return { render(next, skins) {
      player=next; paints=skins;
      if (editingIdentity !== next?.username) { generation++; resetPhoto(); clearVisit(); field.value=''; say(''); }
      editingIdentity=next?.username;
      if (!next) return;
      get('pilot-title').textContent=next.nickname || next.username;
      get('pilot-handle').textContent='@'+next.username;
      get('pilot-badge').textContent='#'+String(next.number ?? 0).padStart(2,'0');
      get('pilot-photo').hidden=!next.avatar; get('pilot-initials').hidden=Boolean(next.avatar);
      if (next.avatar) get('pilot-photo').src=next.avatar;
      else get('pilot-photo').removeAttribute('src');
      get('pilot-initials').textContent=(next.nickname || next.username).slice(0,2).toUpperCase();
      if (!busy) { get('pilot-nickname').value=next.nickname || next.username; get('pilot-number').value=next.number ?? 0; }
      window.NeuroAchievements?.renderProgression?.(get('pilot-progression'),next.progression);
      window.NeuroAchievements?.render(get('pilot-medals'),get('pilot-achievement-history'),next.achievements||[]);
      for (const key of ['races','wins','podiums','poles']) get('pilot-'+key).textContent=next.stats?.[key] ?? '—';
      const skin=skins.find(item=>item.id===next.equipped); get('pilot-car-name').textContent='Pintura equipada · '+(skin?.name || 'Original');
      const car=preview(next.equipped); get('pilot-car').replaceChildren(); if (car) get('pilot-car').append(car);
      get('pilot-laps').replaceChildren();
      for (const [id,name] of Object.entries(tracks)) { const row=document.createElement('li'), time=document.createElement('strong'), label=document.createElement('span'); label.textContent=name; time.textContent=lap(next.bestLaps?.find(item=>item.track===id)?.time); row.append(label,time); get('pilot-laps').append(row); }
    } };
  };
})();
