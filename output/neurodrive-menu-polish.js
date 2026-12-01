(() => {
  const get=id=>document.getElementById(id),en=()=>window.NeuroI18n?.language==='en-US',t=(pt,eng)=>en()?eng:pt;
  let pauseState=null,roomState=null;
  window.updateNeuroPauseSummary=(race,track)=>{
    pauseState=[race,track];const root=get('pause-session-summary');if(!root)return;
    const car=race.cars[0];root.replaceChildren();
    const title=document.createElement('strong');title.className='pause-circuit';title.textContent=track.name;root.append(title);
    const data=race.drift?[[t('Modo','Mode'),'Drift'],[t('Pontos','Points'),Math.floor(race.driftScore.total)]]:
      [[t('Sessão','Session'),race.qualifying?t('Classificação','Qualifying'):t('Corrida','Race')],
       [t('Posição','Position'),`${race.standings().findIndex(c=>c.id===car.id)+1} / ${race.cars.length}`],
       [t('Volta','Lap'),`${Math.min(race.laps,car.completedLaps+1)} / ${race.laps}`]];
    for(const [label,value] of data){const box=document.createElement('div'),small=document.createElement('small'),strong=document.createElement('strong');small.textContent=label;strong.textContent=value;box.append(small,strong);root.append(box);}
  };
  window.updateNeuroRoomGuide=(room,self,state)=>{
    roomState=[room,self,state];const node=get('online-room-guide');if(!node)return;
    const waiting=room.players.filter(p=>!p.ready||p.loading).length;
    const text=state?.phase==='finished'?t('Disputa encerrada. Confira os resultados e prepare a revanche.','Event finished. Check results and prepare a rematch.'):
      state?t('A sessão continua enquanto este menu está aberto.','The session continues while this menu is open.'):
      room.players.length<2?t('Convide um amigo para liberar a disputa.','Invite a friend to unlock the event.'):
      waiting?`${waiting} ${t('piloto(s) ainda precisam confirmar ou terminar o carregamento.','driver(s) still need to confirm or finish loading.')}`:
      room.owner===self?t('Todos prontos! Você já pode iniciar a disputa.','Everyone is ready! You can start the event.'):
      t('Todos prontos! Aguardando o dono iniciar.','Everyone is ready! Waiting for the host to start.');
    if(node.textContent!==text)node.textContent=text;
    node.dataset.ready=String(!state&&room.players.length>=2&&!waiting);
  };
  const create=get('online-choice-create'),join=get('online-choice-join');
  if(create&&join){
    const choose=(mode,focus=false)=>{const joining=mode==='join';get('online-create-panel').hidden=joining;get('online-join').hidden=!joining;create.setAttribute('aria-pressed',String(!joining));join.setAttribute('aria-pressed',String(joining));if(focus&&joining)get('online-code').focus({preventScroll:true});};
    create.addEventListener('click',()=>choose('create'));join.addEventListener('click',()=>choose('join',true));
    choose(new URLSearchParams(window.location.search).has('room')?'join':'create');
    const code=get('online-code');code.addEventListener('input',()=>{const start=code.selectionStart;code.value=code.value.toUpperCase().replace(/\s/g,'').slice(0,6);if(start!==null)code.setSelectionRange(Math.min(start,code.value.length),Math.min(start,code.value.length));});
  }
  window.addEventListener('neurodrive:language',()=>{if(pauseState)window.updateNeuroPauseSummary(...pauseState);if(roomState)window.updateNeuroRoomGuide(...roomState);});
})();
