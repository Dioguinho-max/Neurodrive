(() => {
  'use strict';
  // Curva de referência em Nm. A simulação aplica os mesmos ganhos da corrida
  // e acumula a pressão do turbo durante uma puxada de 4,67 segundos a 60 Hz.
  function sweep(parts) {
    const tuning=window.NeuroTuning;
    const car={tuning:tuning.normalize(parts)};
    const power=tuning.spec(window.NeuroVehicles.balanced,car.tuning).power;
    const points=[];
    for(let i=0;i<=280;i++){
      const rpm=car.rpm=1000+i*25;
      const reference=210-4.3*((rpm-4500)/1000)**2;
      const torque=reference*power*tuning.force(car,1);
      points.push({rpm,torque,power:torque*rpm/7023.5});
    }
    return points;
  }

  function mount(root) {
    const t=s=>window.NeuroI18n?.t(s)||s;
    const panel=document.createElement('div');
    panel.className='dyno';
    panel.innerHTML=`
      <div class="dyno-info"><span></span><span></span></div>
      <div class="dyno-mode"><button type="button" aria-pressed="true">${t('Automático')}</button><button type="button" aria-pressed="false">${t('Manual')}</button></div>
      <div class="dyno-live"><b>1ª</b><strong>900 rpm</strong><span>0 km/h</span></div>
      <div class="dyno-meter"><div></div></div>
      <div class="dyno-controls"><button class="btn btn-primary" type="button"></button><button class="btn dyno-brake" hidden type="button" aria-pressed="false">${t('Frear')}</button><button class="btn dyno-pedal" hidden type="button" aria-pressed="false">${t('Acelerar')}</button><button class="btn" type="button" aria-label="${t('Reduzir marcha')}">−</button><button class="btn" type="button" aria-label="${t('Subir marcha')}">+</button></div>
      <small>${t('S para frear. Parado, segure freio e acelerador para cortar giro.')}</small>
      <div class="dyno-hint" role="status"></div>
      <div class="dyno-values"><div>${t('Potência')} <strong></strong></div><div>Torque <strong></strong></div></div>
      <svg viewBox="0 0 400 172" aria-hidden="true">
        <g stroke="#385263" stroke-width=".8"></g>
        <g fill="#b8ccd8" font-size="12"></g>
        <g fill="none" stroke-width="2.7" stroke-linejoin="round">
          <path stroke="#8ef1ca" stroke-dasharray="4 4"/>
          <path stroke="#ffc76b" stroke-dasharray="4 4"/>
          <path stroke="#8ef1ca"/><path stroke="#ffc76b"/>
        </g>
        <line y1="7" y2="145" stroke="#fff"/>
      </svg>
      <input type="range" min="0" max="280" value="200" aria-label="RPM">
      <output></output>
      <p class="workshop-note">${t('Estimativa para o carro Equilibrado. Linha tracejada indica a referência.')}</p>`;
    root.replaceChildren(panel);
    const find=s=>panel.querySelector(s);
    const svg=find('svg'),range=find('input'),button=find('.dyno-controls button');
    const [grid,labels]=svg.querySelectorAll('g');
    const paths=svg.querySelectorAll('path'),values=panel.querySelectorAll('.dyno-values strong');
    let before,after,frame;
    const x=i=>34+i*1.25;
    const y=v=>145-v*.34;
    for(let v=0;v<=400;v+=100){
      grid.innerHTML+='<line x1="34" x2="384" y1="'+y(v)+'" y2="'+y(v)+'"/>';
      labels.innerHTML+='<text x="1" y="'+(y(v)+4)+'">'+v+'</text>';
    }
    for(let k=1;k<=8;k++)labels.innerHTML+='<text text-anchor="middle" x="'+x((k-1)*40)+'" y="163">'+k+'k</text>';
    function read(){
      const i=Number(range.value);
      const cursor=svg.querySelector(':scope > line');
      cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));
      find('output').textContent=after[i].rpm+' rpm';
      range.setAttribute('aria-valuetext',after[i].rpm+' rpm');
      ['power','torque'].forEach((key,n)=>{
        const unit=n?' Nm':' cv';
        values[n].textContent=Math.round(before[i][key])+' → '+Math.round(after[i][key])+unit;
      });
    }
    let manual=false,run,audio,loadout;
    const get=id=>document.getElementById(id);
    const [auto,stick]=panel.querySelectorAll('.dyno-mode button');
    const [,,,down,up]=panel.querySelectorAll('.dyno-controls button');
    const [gear,rpm,speed]=find('.dyno-live').children;
    const meter=find('.dyno-meter div'),hint=find('.dyno-hint');
    const race={phase:'racing'};
    function show(car){
      gear.textContent=car.gear+(document.documentElement.lang.startsWith('en')?'':'ª');
      rpm.textContent=Math.round(car.rpm)+' rpm'+(car.limiter?' · '+t('Corte'):'');
      speed.textContent=Math.round(car.speed*54)+' km/h';
      meter.style.transform='scaleX('+car.rpm/8000+')';
      meter.style.background=car.rpm>7400?'#ff735c':'#8ef1ca';
      down.disabled=!run?.canShift(-1);
      up.disabled=!run?.canShift(1);
      up.classList.toggle('shift-now',!up.disabled&&car.rpm>6900);
    }
    const idle={gear:1,rpm:900,speed:0};
    function stop(done=false){
      if(frame)cancelAnimationFrame(frame);
      frame=0;
      if(audio){
        const old=audio;audio=null;
        old.silence();setTimeout(()=>old.dispose(),120);
      }
      const last=run;
      run=null;
      release();pedal.hidden=brake.hidden=true;
      button.parentElement.classList.remove('running');
      button.textContent=t('Iniciar puxada');
      auto.disabled=stick.disabled=false;
      range.disabled=false;
      hint.textContent=done?t('Puxada concluída')+' · '+last.seconds.toFixed(2)+' s':
        t(manual?'Segure W ou Acelerar. Troque com − e + ou ↓ e ↑.':'Segure W ou Acelerar. Solte para reduzir o giro.');
      show(done?last.car:idle);
    }
    function mode(value){
      manual=value;
      stick.setAttribute('aria-pressed',String(manual));
      auto.setAttribute('aria-pressed',String(!manual));
      down.hidden=up.hidden=!manual;
      stop();
    }
    auto.onclick=()=>mode(false);stick.onclick=()=>mode(true);
    for(const [control,direction] of [[down,-1],[up,1]]){
      control.onpointerdown=event=>{
        if(event.button===0)run?.shift(direction);
      };
      // Teclado e tecnologias assistivas disparam click sem pointerdown.
      control.onclick=event=>{if(event.detail===0)run?.shift(direction);};
    }
    const pedal=find('.dyno-pedal'),brake=find('.dyno-brake'),pressed=new Set(),brakes=new Set();
    function gas(id,active,control=pedal){
      if(control===brake){
        if(active)brakes.add(id);else brakes.delete(id);
        brake.setAttribute('aria-pressed',String(brakes.size>0));return;
      }
      if(active)pressed.add(id);else pressed.delete(id);
      pedal.setAttribute('aria-pressed',String(pressed.size>0));
    }
    function release(){
      pressed.clear();brakes.clear();brake.setAttribute('aria-pressed','false');
      pedal.setAttribute('aria-pressed','false');
    }
    for(const control of [pedal,brake]){
    control.onpointerdown=event=>{
      if(!run||event.button!==0)return;
      control.setPointerCapture(event.pointerId);
      gas(event.pointerId,true,control);
    };
    control.onpointerup=control.onpointercancel=control.onlostpointercapture=e=>gas(e.pointerId,false,control);
    control.oncontextmenu=e=>e.preventDefault();
    }
    function keyboard(event){
      if(!run)return;
      if(event.code==='KeyS'||(event.code==='Space'&&event.target===brake)){
        event.preventDefault();event.stopPropagation();
        gas(event.code,event.type==='keydown',brake);return;
      }
      if(event.code==='KeyW'||(event.code==='Space'&&event.target===pedal)){
        event.preventDefault();event.stopPropagation();
        gas(event.code,event.type==='keydown');
        return;
      }
      if(event.type==='keyup'){gas(event.code,false);return;}
      if(!manual||!['ArrowUp','ArrowDown','+','-'].includes(event.key))return;
      event.preventDefault();event.stopPropagation();
      if(!event.repeat)run.shift(['ArrowUp','+'].includes(event.key)?1:-1);
    }
    function onHidden(){if(document.hidden)end(false);}
    function end(done){
      document.removeEventListener('keydown',keyboard,true);
      document.removeEventListener('keyup',keyboard,true);
      window.removeEventListener('blur',release);
      document.removeEventListener('visibilitychange',onHidden);
      stop(done);
    }
    range.oninput=read;
    button.onclick=()=>{
      if(run)return end(false);
      run=window.createNeuroDynoRun(loadout,manual,window.NeuroGarage?.getPlayer?.()?.workshop?.condition);
      if(run.car.engineFailure){
        hint.textContent=t('Repare o motor')+' · '+window.NeuroMaintenance.name(run.car.engineFailure);
        run=null;return;
      }
      const car=run.car;
      car.skin=window.NeuroGarage?.getSkin?.();
      if(get('race-sound')?.checked&&window.createNeuroAudio){
        audio=window.createNeuroAudio();
        audio.setVolume(Number(get('race-volume').value)/100);
        audio.unlock();
      }
      document.addEventListener('keydown',keyboard,true);
      document.addEventListener('keyup',keyboard,true);
      window.addEventListener('blur',release);
      pedal.hidden=brake.hidden=false;
      button.parentElement.classList.add('running');
      hint.textContent=t(manual?'Segure W ou Acelerar. Troque com − e + ou ↓ e ↑.':'Segure W ou Acelerar. Solte para reduzir o giro.');
      document.addEventListener('visibilitychange',onHidden);
      if(window.innerHeight<=480)root.closest('.workshop-layout')?.scrollIntoView({block:'start'});
      button.textContent=t('Parar');
      auto.disabled=stick.disabled=range.disabled=true;
      let previous=performance.now(),distance=0,remaining=0;
      function tick(now){
        if(!panel.getClientRects().length||document.hidden||!run)return end(false);
        remaining+=Math.min(.15,Math.max(0,(now-previous)/1000));
        previous=now;
        let done=false;
        while(remaining>=1/60&&!done){
          done=run.step(pressed.size?1:0,brakes.size?1:0);
          distance+=car.speed*54/3.6/60*4;
          remaining-=1/60;
        }
        audio?.update(car,race,true);
        window.NeuroGarage?.spinDyno(distance);
        show(car);
        range.value=Math.max(0,Math.round((car.rpm-1000)/25));
        read();
        if(done||run.seconds>=60)return end(done);
        frame=requestAnimationFrame(tick);
      }
      frame=requestAnimationFrame(tick);
    };
    mode(false);
    function refresh(installed,draft){
      end(false);
      loadout={...draft};
      const different=Object.keys(installed).some(k=>installed[k]!==draft[k]);
      const parts=window.NeuroTuning.parts.filter(p=>p.id===draft[p.slot]&&p.id!==installed[p.slot]);
      find('.dyno-info span').textContent=t(different?'Instalado → Prévia':'Fábrica → Instalado');
      const list=find('.dyno-info span:last-child');
      list.replaceChildren();
      for(const part of parts){
        const name=document.createElement('span');
        name.textContent=t(part.name);
        list.append(' · ',name);
      }
      before=sweep(different?installed:null);after=sweep(draft);
      [before,after].forEach((points,j)=>['power','torque'].forEach((key,k)=>{
        paths[j*2+k].setAttribute('d',points.map((p,i)=>(i?'L':'M')+x(i)+' '+y(p[key]).toFixed(2)).join(''));
      }));
      read();
    }
    refresh.stop=()=>end(false);
    return refresh;
  }
  let servicing=false;
  function serviceMenu(root,player,act,busy,stop){
    const shop=window.NeuroMaintenance;
    if(!shop)return;
    const en=window.NeuroI18n?.language?.startsWith('en');
    const state=shop.state(player?.workshop?.condition);
    const create=(tag,text)=>{
      const el=document.createElement(tag);el.textContent=text;
      if(tag==='button')el.type='button';
      return el;
    };
    const nav=create('div',''),box=create('div','');
    nav.className='dyno-mode';box.className='service-menu';
    const pull=create('button',en?'Dyno pull':'Puxada'),service=create('button',en?'Maintenance':'Manutenção');
    nav.append(pull,service);
    const panel=root.querySelector('.dyno');
    function select(active){
      servicing=active;
      if(active)stop();
      panel.hidden=active;box.hidden=!active;
      pull.setAttribute('aria-pressed',String(!active));service.setAttribute('aria-pressed',String(active));
    }
    pull.onclick=()=>select(false);service.onclick=()=>select(true);
    const info=create('p',!player?(en?'Sign in to keep wear and pay for repairs.':'Entre na conta para manter o desgaste e pagar pelos serviços.'):
      (en?'Balance · ':'Saldo · ')+player.coins+(en?' coins':' moedas'));
    box.append(info);
    const failed=Object.keys(shop.parts).find(k=>shop.parts[k][4]&&state[k]<=0);
    if(failed)box.append(create('strong',(en?'Repair required · ':'Reparo obrigatório · ')+shop.name(failed)));
    function order(key,label){
      const job=shop.service(state,key);
      const button=create('button',label+' · '+job.price);
      button.disabled=busy||!player||player.coins<job.price||
        (key==='mix'||key==='water'?state.fluid===key&&state.coolant>=100:state[key]>=100);
      button.onclick=()=>act('workshop',{service:key},en?'Service complete.':'Serviço concluído.');
      return button;
    }
    box.append(create('h4',shop.name('coolant')+' · '+Math.ceil(state.coolant)+'% · '+(state.fluid==='water'?(en?'Water':'Água'):(en?'Coolant mix':'Aditivo'))));
    box.append(create('p',en?'Water heats up faster and needs more pit stops.':'Água comum esquenta mais rápido e exige mais paradas.'));
    box.append(order('water',en?'Water':'Água'),order('mix',en?'Coolant mix':'Aditivo'));
    for(const internal of [false,true]){
      box.append(create('h4',internal?(en?'Engine teardown':'Motor · desmontagem'):(en?'Quick service':'Serviço rápido')));
      box.append(create('p',internal?(en?'A broken part ends your race. Worn rings burn oil. A leaking gasket drains coolant.':'Quebra interna encerra a prova. Anéis ruins queimam óleo. Junta ruim causa vazamento e fervura.'):(en?'Pit stops include tires, fluid top-ups and quick repairs below 25%.':'Nos boxes, a equipe troca os pneus, completa os fluidos e substitui peças rápidas abaixo de 25%.')));
      for(const [key,part] of Object.entries(shop.parts)){
        if(key==='coolant'||Boolean(part[4])!==internal)continue;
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
        row.append(label,order(key,en?'Replace':'Trocar'));box.append(row);
      }
    }
    root.prepend(nav);root.append(box);select(servicing);
  }
  window.NeuroDyno={sweep,mount,serviceMenu};
})();
