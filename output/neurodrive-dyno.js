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
    const panel=document.createElement('details');
    panel.className='dyno';
    panel.innerHTML=`
      <summary>${t('Dinamômetro')}</summary>
      <div class="dyno-info"></div>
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
      <div class="dyno-controls"><output></output><button class="btn" type="button"></button></div>
      <p class="workshop-note">${t('Estimativa para o carro Equilibrado. Linha tracejada indica a referência.')}</p>`;
    root.prepend(panel);
    const find=s=>panel.querySelector(s);
    const svg=find('svg'),range=find('input'),button=find('button');
    const [grid,labels]=svg.querySelectorAll('g');
    const paths=svg.querySelectorAll('path'),values=panel.querySelectorAll('strong');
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
    function stop(){
      if(frame)cancelAnimationFrame(frame);
      frame=0;button.textContent=t('Testar motor');
    }
    range.oninput=()=>{stop();read();};
    button.onclick=()=>{
      if(frame)return stop();
      const start=performance.now();
      button.textContent=t('Parar teste');
      function tick(now){
        if(!panel.open||!panel.getClientRects().length)return stop();
        const i=Math.max(0,Math.min(280,Math.floor((now-start)*.06)));
        if(i!==Number(range.value)){range.value=i;read();}
        if(i<280)frame=requestAnimationFrame(tick);else stop();
      }
      range.value=0;read();
      frame=requestAnimationFrame(tick);
    };
    return (installed,draft)=>{
      stop();
      const different=Object.keys(installed).some(k=>installed[k]!==draft[k]);
      const parts=window.NeuroTuning.parts.filter(p=>p.id===draft[p.slot]&&p.id!==installed[p.slot]);
      find('.dyno-info').textContent=different?t('Instalado → Prévia')+' · '+parts.map(p=>t(p.name)).join(', '):t('Fábrica → Instalado');
      before=sweep(different?installed:null);after=sweep(draft);
      [before,after].forEach((points,j)=>['power','torque'].forEach((key,k)=>{
        paths[j*2+k].setAttribute('d',points.map((p,i)=>(i?'L':'M')+x(i)+' '+y(p[key]).toFixed(2)).join(''));
      }));
      read();
    };
  }
  window.NeuroDyno={sweep,mount};
})();
