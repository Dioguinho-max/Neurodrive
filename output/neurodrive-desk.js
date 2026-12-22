(() => {
  'use strict';
  const make=(parent,tag,text,cls)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  };
  function action(parent,text,run,cls){
    const b=make(parent,'button',text,cls);
    b.type='button'; b.onclick=run;
    return b;
  }
  window.openDriverDesk=({state:s,partners,teams,t,terms:contractTerms,interview,getRival,choose:commit})=>{
    if(document.getElementById('driver-desk'))return;
    const desk=make(document.body,'dialog');
    desk.id='driver-desk';
    desk.translate=false;
    desk.setAttribute('aria-label',t('Computador do piloto','Driver computer'));
    const tip=t('Carreira • Histórico das últimas 30 provas neste dispositivo','Career • Last 30 events on this device');
    let rows=s.history;
    const track=r=>[...document.getElementById('menu-track').options].find(o=>o.value===r.track)?.textContent||r.track;
    const date=r=>new Date(r.date).toLocaleDateString(t('pt-BR','en-US'));
    const rank=r=>r.place?'P'+r.place:'DNF';
    const metric=(parent,name,value)=>{
      const box=make(parent,'div');
      make(box,'small',name);make(box,'strong',value);
    };
    const names=[t('Desempenho','Performance'),t('Propostas','Inbox'),t('Contratos','Contracts'),t('Comissários','Stewards'),t('Meu piloto','My driver'),t('Imprensa','Press')];
    const iconShapes=[
      '<rect x="5" y="4" width="52" height="41" rx="5" fill="#dce5ee"/><path fill="#455574" d="M24 44h15l3 9H20z"/><rect x="13" y="52" width="36" height="6" rx="2" fill="#bdcada"/><rect x="10" y="9" width="42" height="30" rx="2" fill="#103981"/><path d="M15 33l9-11 7 4 15-13" fill="none" stroke="#8fff47" stroke-width="4"/><circle cx="50" cy="42" r="1.6" fill="lime"/>',
      '<path fill="#ffc14e" d="M3 23L31 3l29 20v33H3Z"/><path fill="#fffde6" d="M12 8h40v39H12Z"/><path stroke="#5181be" stroke-width="3" d="M17 15h29M17 22h24M17 29h27"/><path fill="#ffdc6a" d="M3 23l28 17 29-17v33H3Z"/><path fill="#ffb22b" d="M3 56l28-21 29 21Z"/>',
      '<path fill="#ffcf51" d="M3 12h23l6 7h27v36H3Z"/><path fill="white" d="M13 4h27l9 10v37H13Z"/><path stroke="#647eb8" stroke-width="3" d="M19 15h16M19 22h24M19 29h24"/><path fill="#ffb52a" d="M3 56l5-24h54l-5 24Z"/><path stroke="#325ac9" stroke-width="7" d="M32 48L56 16"/><path fill="#fff" d="M26 56l3-11 7 5Z"/>',
      '<path fill="#f2f6ff" d="M6 48h52v10H6Z"/><path fill="#c21b23" d="M11 48l2-24a19 19 0 0138 0l2 24Z"/><path fill="#ff5241" d="M16 44l1-20a15 15 0 0129-3L34 44Z"/><path stroke="white" stroke-width="5" d="M22 31q0-17 11-17"/><path fill="#1d3874" d="M8 45h48v7H8z"/>',
      '<path fill="#2886da" d="M4 56Q4 34 28 34h9q23 0 23 22Z"/><path fill="white" d="M19 36h25L31 54Z"/><circle cx="31" cy="21" r="17" fill="#ffcc8a"/><path fill="#8b4423" d="M15 23Q9 3 30 3q20 0 18 19l-8-10q-5 6-22 6Z"/><path stroke="#4e251c" stroke-width="2" d="M25 23v3m12-3v3m-10 4q4 3 8 0"/>'
    ];
    iconShapes.push('<rect x="18" y="3" width="28" height="39" rx="14" fill="#f6c451"/><path d="M10 27v4a22 22 0 0 0 44 0v-4M32 53v7M20 60h24" fill="none" stroke="#fff" stroke-width="5"/>');
    function icon(node,i){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 64 64');
      svg.setAttribute('aria-hidden','true');
      svg.innerHTML='<g stroke="#172949" stroke-opacity=".5" stroke-linejoin="round">'+iconShapes[i]+'</g>';
      node.prepend(svg);
    }
    const area=make(desk,'div',null,'xp-area');
    const shortcuts=make(area,'nav',null,'xp-icons');
    const bar=make(desk,'div',null,'xp-bar');
    const start=action(bar,t('Iniciar','Start'),()=>menu.hidden?toggle(true):toggle(false),'xp-start');
    const tasks=make(bar,'div',null,'xp-tasks');
    const tray=action(bar,'',()=>launch(1),'xp-tray');
    const clock=make(bar,'time');
    const updateTime=()=>clock.textContent=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false});
    updateTime();
    const timer=setInterval(updateTime,15000);
    const menu=make(area,'div',null,'xp-menu');
    const identity=make(menu,'strong');
    const exit=()=>desk.close();
    const entries=names.map((name,i)=>{
      const link=action(shortcuts,name,()=>launch(i));
      icon(link,i);
      const item=action(menu,name,()=>launch(i));
      icon(item,i);
      return link;
    });
    const badge=make(entries[1],'b');
    function notify(){
      entries[5].classList.toggle('press-ready',!!rows.length&&rows.at(-1).answer==null&&s.promise<0);
      badge.hidden=tray.hidden=!s.mail.length;
      badge.textContent=s.mail.length;
      tray.textContent='✉ '+s.mail.length;
      tray.title=names[1];
    }
    notify();
    const leave=t('Voltar ao jogo','Return to game');
    action(menu,'⏻  '+leave,exit,'xp-power');
    action(area,'×  '+leave,exit,'xp-exit');
    function toggle(on){
      if(on)identity.textContent=(s.name||t('Piloto','Driver'))+'   #'+s.number+'   ·   '+s.rep+' REP';
      menu.hidden=!on;
      start.setAttribute('aria-expanded',String(on));
    }
    toggle(false);
    desk.addEventListener('pointerdown',e=>{
      if(!menu.contains(e.target)&&!start.contains(e.target))toggle(false);
    });
    const windows=new Map();
    let active=null,layer=1;
    function front(win){
      toggle(false);
      win.panel.hidden=false;
      active=win;
      win.panel.style.zIndex=++layer;
      for(const view of windows.values())view.task.setAttribute('aria-pressed',String(view===win));
    }
    // Move the existing 3D editor so there is only one WebGL preview and one draft.
    const studio=document.getElementById('driver-studio');
    const anchor=document.createComment('driver studio');
    function restoreStudio(){
      if(anchor.parentNode)anchor.replaceWith(studio);
    }
    function hide(win,close=false){
      win.panel.hidden=true;
      win.task.setAttribute('aria-pressed','false');
      if(close){
        if(win.id===4)restoreStudio();
        windows.delete(win.id);
        win.panel.remove();win.task.remove();
      }
      active=[...windows.values()].filter(w=>!w.panel.hidden).sort((a,b)=>b.panel.style.zIndex-a.panel.style.zIndex)[0];
      if(active)front(active);
      (active?.title || (close?entries[win.id]:win.task)).focus({preventScroll:true});
    }
    function launch(i,message){
      toggle(false);
      let win=windows.get(i);
      if(!win){
        const panel=make(area,'div',null,'xp-window');
        panel.setAttribute('role','region');panel.setAttribute('aria-label',names[i]);
        const title=make(panel,'div',null,'xp-title');
        title.tabIndex=-1;
        icon(title,i);make(title,'strong',names[i]);
        const task=action(tasks,names[i],()=>active===win?hide(win):launch(i));
        icon(task,i);task.title=names[i];
        const main=make(panel,'div',null,'desk-main');
        const status=make(panel,'div',null,'desk-status');
        status.setAttribute('role','status');
        win={id:i,panel,task,title};
        windows.set(i,win);
        const control=(text,label,fn)=>{
          const b=action(title,text,fn);b.title=label;b.setAttribute('aria-label',label);
        };
        control('−',t('Minimizar','Minimize'),()=>hide(win));
        const maximize=()=>panel.classList.toggle('xp-full');
        control('□',t('Ampliar ou restaurar','Maximize or restore'),maximize);
        control('×',t('Fechar','Close'),()=>hide(win,true));
        panel.onpointerdown=()=>front(win);
        title.ondblclick=e=>{if(!e.target.closest('button'))maximize();};
        const move=(x,y)=>{
          if(panel.hidden||panel.classList.contains('xp-full'))return;
          panel.style.left=Math.max(0,Math.min(x,area.clientWidth-panel.offsetWidth))+'px';
          panel.style.top=Math.max(0,Math.min(y,area.clientHeight-panel.offsetHeight))+'px';
        };
        title.onpointerdown=e=>{
          if(e.target.closest('button'))return;
          const dx=e.clientX-panel.offsetLeft,dy=e.clientY-panel.offsetTop;
          title.setPointerCapture(e.pointerId);
          title.onpointermove=m=>move(m.clientX-dx,m.clientY-dy);
          title.onlostpointercapture=()=>title.onpointermove=null;
        };
        const shift=(windows.size-1)*18;
        move((area.clientWidth-panel.offsetWidth)/2+shift+30,(area.clientHeight-panel.offsetHeight)/2+shift-16);
        win.fit=()=>move(panel.offsetLeft,panel.offsetTop);
        if(i===4){
          studio.before(anchor);
          main.append(studio);
          studio.querySelector('.driver-editor').open=true;
          status.textContent=t('Personalize e salve seu piloto.','Customize and save your driver.');
          win.render=()=>{};
        }else win.render=application(i,main,status);
        win.render(message);
      }else if(message)win.render(message);
      front(win);
      win.fit();
      win.title.focus({preventScroll:true});
    }
    const observer=new ResizeObserver(()=>windows.forEach(win=>win.fit()));
    observer.observe(area);
    desk.oncancel=e=>{
      e.preventDefault();
      if(!menu.hidden)toggle(false);
      else if(active)hide(active,true);
      else exit();
    };
    desk.onclose=()=>{restoreStudio();clearInterval(timer);observer.disconnect();desk.remove();};
    desk.showModal();
    function application(id,main,status){
      const pages=[dashboard,inbox,contracts,stewards,null,press];
      let metricIndex=0,selected=rows.length-1;
      function open(i,message=tip){
        if(i!==id){launch(i,message);return;}
        main.replaceChildren();
        status.textContent=message;
        pages[i]();
        main.scrollTop=0;
      }
      function choose(action,index){
        if(!commit(action,index))return false;
        rows=s.history;
        notify();
        for(const view of windows.values())if(view.id!==id)view.render();
        if(action==='sign'||action==='negotiate')open(1);
        return true;
      }
      function press(){
        make(main,'h2',t('Sala de imprensa','Press room'));
        const rival=getRival();
        make(main,'p',t('Próxima equipe rival · ','Next rival team · ')+rival.name+' · '+t(rival.pt,rival.en));
        const row=rows.at(-1);
        if(!row){make(main,'p',t('Complete uma prova de carreira para participar da primeira entrevista.','Complete a career race for your first interview.'));return;}
        make(main,'h3',track(row)+' · '+rank(row));
        if(row.rivalPlace)make(main,'p',row.rival+' · P'+row.rivalPlace);
        if(s.promise>=0){
          const goal=interview[s.promise];
          make(main,'p',t('Compromisso para a próxima corrida','Next race commitment'));
          make(main,'strong',t(goal.pt,goal.en)+' · +'+goal.rep+' REP');
          return;
        }
        make(main,'h3',row.incidents?t('Após os incidentes, qual é seu plano?','After the incidents, what’s your plan?'):t('O que a torcida pode esperar na próxima prova?','What can fans expect at the next race?'));
        make(main,'p',t('Escolha uma resposta. Cumpra a promessa na próxima prova da carreira para receber o bônus.','Pick an answer. Deliver in the next career race to earn the bonus.'));
        interview.forEach((goal,i)=>action(main,t(goal.pt,goal.en)+' · +'+goal.rep+' REP',()=>{
          if(choose('answer',i))open(5,t('Resposta publicada','Answer published'));
        },'press-choice'));
      }
      function dashboard(){
        make(main,'h2',t('Resumo da carreira','Career overview'));
        const totals=make(main,'div',null,'desk-stats');
        metric(totals,t('Temporada','Season'),s.season);
        metric(totals,t('Vitórias','Wins'),s.wins);
        metric(totals,t('Equipe','Team'),teams[s.team]?.name||t('Independente','Independent'));
        metric(totals,t('Patrocínio','Sponsor'),partners[s.sponsor]?.name||'—');
        if(s.mail.length)action(main,t('Ver propostas →','View offers →'),()=>open(1),'desk-primary');
        if(!rows.length){
          make(main,'p',t('Complete uma prova em Jogar → Progresso → Carreira para ver seus gráficos. Os resultados anteriores a esta atualização não têm telemetria.','Finish a race in Play → Progress → Career to see your charts. Earlier results have no telemetry.'));
          return;
        }
        const options=[
          [t('Posição','Position'),r=>r.place?7-r.place:0,rank],
          [t('Velocidade','Speed'),r=>r.speed,r=>r.speed+' km/h'],
          [t('Ultrapassagens','Overtakes'),r=>r.passes,r=>r.passes],
          ['REP',r=>Math.abs(r.points),r=>r.points+' REP']
        ];
        const filters=make(main,'div',null,'desk-actions');
        options.forEach(([name],i)=>action(filters,name,()=>{metricIndex=i;open(0);filtersFallback();}).setAttribute('aria-pressed',String(i===metricIndex)));
        function filtersFallback(){main.querySelector('.desk-actions [aria-pressed=true]').focus({preventScroll:true});}
        const [,value,label]=options[metricIndex];
        const chart=make(main,'div',null,'desk-chart');
        const detail=make(main,'div',null,'desk-detail');
        const limit=metricIndex===0?6:Math.max(1,...rows.map(value));
        function inspect(i){
          selected=i;
          const r=rows[i];
          [...chart.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
          detail.replaceChildren();
          make(detail,'h3',track(r)+'  ·  '+rank(r)+'  /  '+date(r));
          const stats=make(detail,'div',null,'desk-stats');
          metric(stats,t('Melhor volta','Best lap'),r.lap?r.lap.toFixed(3)+' s':'—');
          metric(stats,t('Máxima','Top speed'),r.speed+' km/h');
          metric(stats,t('Ultrapassagens','Overtakes'),r.passes);
          metric(stats,t('Incidentes','Incidents'),r.incidents);
        }
        rows.forEach((r,i)=>{
          const b=action(chart,'',()=>inspect(i));
          b.title=track(r)+' · '+label(r);
          b.setAttribute('aria-label',b.title);
          make(b,'small',label(r));
          const bar=make(b,'i');
          bar.style.height=Math.max(3,76*value(r)/limit)+'px';
          if(!r.place||metricIndex===3&&r.points<0)bar.className='negative';
          make(b,'small','#'+(i+1));
        });
        inspect(selected);
        chart.scrollLeft=chart.children[selected].offsetLeft-chart.clientWidth/2;
      }
      function inbox(){
        make(main,'h2',t('Propostas de patrocínio','Sponsorship offers'));
        make(main,'p',s.mail.length?t('Compare as condições. Só é possível manter um patrocinador por vez.','Compare terms. Only one sponsor can be active at a time.'):t('Sem propostas. Uma chegada limpa entre os cinco primeiros pode atrair a Vertex. Vitórias atraem a Pulso Racing.','No offers yet. A clean top-five finish can attract Vertex. Wins attract Pulso Racing.'));
        s.mail.slice().forEach(i=>{
          const p=partners[i];
          const row=make(main,'article');
          make(row,'h3',p.name);
          make(row,'p',t(p.pt,p.en)+'   ·   +'+p.reward+' REP   ·   '+p.duration+t(' provas',' races'));
          action(row,t('Ler proposta →','Read offer →'),()=>letter(i,false));
        });
      }
      function letter(i,active,alternate=false){
        const p=contractTerms(i,active?s.performanceDeal:alternate);
        main.replaceChildren();
        action(main,'← '+names[active?2:1],()=>open(active?2:1));
        make(main,'h2',p.name);
        make(main,'strong',(active?s.performanceDeal:alternate)?t('Contrato por desempenho','Performance deal'):t('Contrato padrão','Standard deal'));
        make(main,'p',t('Piloto ','Driver ')+(s.name||'#'+s.number)+t(', queremos nossa marca no seu macacão e capacete. A parceria começa na próxima largada da carreira.',', we want our brand on your suit and helmet. The agreement starts at your next career race.'));
        const terms=make(main,'div',null,'desk-stats');
        metric(terms,t('Objetivo','Objective'),t(p.pt,p.en));
        metric(terms,t('Bônus por prova','Bonus per race'),'+'+p.reward+' REP');
        metric(terms,active?t('Restam','Remaining'):t('Duração','Duration'),(active?s.remaining:p.duration)+t(' provas',' races'));
        metric(terms,t('Multa','Fine'),'−'+p.fine+' REP');
        make(main,'p',t('Duas ocorrências na mesma prova suspendem o bônus. A partir da terceira há uma multa única. Abandonos contam na duração. Não há desconto de moedas.','Two incidents in a race cancel the bonus. Three or more incur one fine. Retirements count towards the term. Coins are unaffected.'));
        make(main,'p',t('Contrato exclusivo até o fim do prazo. Se recusar, você poderá receber outra proposta ao repetir um bom resultado.','Exclusive until expiry. If you decline, another strong finish can bring a new offer.'));
        if(!active){
          const actions=make(main,'div',null,'desk-actions');
          if(s.sponsor===-1)action(actions,alternate?t('Voltar à proposta inicial','Restore original offer'):t('Negociar prazo menor e bônus maior','Negotiate a shorter term and higher bonus'),()=>letter(i,false,!alternate));
          action(actions,t('Assinar contrato','Sign contract'),()=>{
            if(choose(alternate?'negotiate':'sign',i))open(2,t('Contrato assinado com ','Signed with ')+p.name);
          },'desk-primary').disabled=s.sponsor!==-1;
          action(actions,t('Recusar','Decline'),()=>{if(choose('decline',i))open(1,t('Proposta recusada','Offer declined'));});
          if(s.sponsor!==-1)make(main,'p',t('Aguarde o término do contrato atual para assinar.','Wait for the current contract to end before signing.'));
        }
        main.scrollTop=0;
        main.querySelector('button').focus({preventScroll:true});
      }
      function contracts(){
        make(main,'h2',t('Patrocínio ativo','Active sponsor'));
        if(s.sponsor<0)action(main,t('Sem contrato • Ver propostas →','No contract • Browse offers →'),()=>open(1));
        else action(main,partners[s.sponsor].name+' · '+s.remaining+t(' provas restantes →',' races left →'),()=>letter(s.sponsor,true),'desk-primary');
        make(main,'h2',t('Contratos de equipe','Team contracts'));
        make(main,'p',t('Escolha um pacote de peças para a próxima prova. Você pode trocar de equipe sem multa.','Choose a parts package for the next race. You can switch teams without a fine.'));
        teams.forEach((team,i)=>{
          const row=make(main,'article'),rep=i===2?100:20;
          make(row,'h3',team.name);
          make(row,'p',t(team.pt,team.en));
          action(row,i===s.team?t('Atual','Current'):s.rep<rep?rep+' REP':t('Assinar','Sign'),()=>{
            if(choose('team',i))open(2,t('Equipe contratada','Team selected'));
          }).disabled=i===s.team||s.rep<rep;
        });
      }
      function stewards(){
        make(main,'h2',t('Penalidades e multas','Penalties and fines'));
        make(main,'p',t('Colisões e saídas de pista geram ocorrências. Multas e suspensão do bônus só valem com patrocínio.','Impacts and off-track excursions count as incidents. Fines and loss of bonus only apply with a sponsor.'));
        const events=rows.filter(r=>r.incidents);
        if(!events.length)make(main,'h3',t('Nenhuma ocorrência registrada.','No incidents recorded.'));
        events.reverse().forEach(r=>{
          const row=make(main,'article');
          make(row,'h3',track(r)+' · '+rank(r));
          make(row,'p',date(r)+' · '+r.incidents+t(' ocorrência(s)',' incident(s)')+' · '+(partners[r.sponsor]?.name||'—'));
          make(row,'strong',r.fine?'−'+r.fine+' REP':r.sponsor>=0&&r.incidents>=2?t('Bônus suspenso','Bonus suspended'):t('Aviso','Warning'));
        });
      }
      return message=>open(id,message);
    }
  };
})();
