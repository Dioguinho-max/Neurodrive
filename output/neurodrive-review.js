(() => {
  window.createNeuroReviewUI = (host, anchor) => {
    if (!host || !anchor) return;
    const hud=document.createElement('aside');hud.className='race-rival';hud.hidden=true;hud.setAttribute('translate','no');
    const title=document.createElement('small'),name=document.createElement('strong'),gap=document.createElement('span');hud.append(title,name,gap);host.append(hud);
    const summary=document.createElement('section');summary.className='driving-review';summary.hidden=true;summary.setAttribute('translate','no');anchor.after(summary);
    let hudKey='',resultKey='';
    const en=()=>window.NeuroI18n?.language==='en-US',t=(pt,eng)=>en()?eng:pt;
    const lap=value=>value>0?`${Math.floor(value/60)}:${(value%60).toFixed(3).padStart(6,'0')}`:'\u2014';
    function update(player,cars,qualifying,visible,finished,ranking){
      const review=player?.drivingReview,rival=cars?.find(c=>c.id===review?.rivalId);
      hud.hidden=!visible||qualifying||!rival||player.done;
      const nextHud=JSON.stringify([en(),rival?.name,rival?.disconnected,rival?.done,review?.rivalGap]);
      if(!hud.hidden&&nextHud!==hudKey){hudKey=nextHud;title.textContent='RIVAL';name.textContent=rival.name;gap.textContent=rival.disconnected?t('Desconectado','Disconnected'):rival.done?t('Terminou','Finished'):review.rivalGap===0?t('Lado a lado','Side by side'):`${Math.abs(review.rivalGap)} m ${review.rivalGap>0?t('atr\u00e1s de voc\u00ea','behind you'):t('\u00e0 sua frente','ahead of you')}`;}
      summary.hidden=!finished||!review;
      if(summary.hidden){resultKey='';return;}
      const order=ranking||[...cars].sort((a,b)=>(a.place||999)-(b.place||999)||b.progress-a.progress);
      const won=rival&&player.done&&!player.disconnected&&!rival.disconnected&&order.indexOf(player)<order.indexOf(rival);
      const key=JSON.stringify([en(),review,player.bestLap,rival?.name,rival?.disconnected,won,qualifying,player.done]);if(key===resultKey)return;resultKey=key;
      summary.replaceChildren();summary.dataset.won=String(Boolean(won));
      const heading=document.createElement('h3');heading.textContent=t('Sua pilotagem','Your driving');summary.append(heading);
      if(rival&&!qualifying){const p=document.createElement('p');p.className='driving-rival-result';p.textContent=won?`${t('Rival superado!','Rival beaten!')} ${rival.name}`:rival.disconnected?`${rival.name} \u00b7 ${t('Rival desconectado','Rival disconnected')}`:!player.done?t('Complete a prova para decidir o duelo.','Finish the race to decide the duel.'):`${t('Na pr\u00f3xima voc\u00ea busca','Next time, catch')} ${rival.name}.`;summary.append(p);}
      const grid=document.createElement('dl');
      for(const [label,value] of [[t('Ultrapassagens','Overtakes'),qualifying?'\u2014':review.overtakes],[t('Melhor volta','Best lap'),lap(player.bestLap)],[t('Velocidade m\u00e1xima','Top speed'),`${review.topSpeed} km/h`],[t('Incidentes','Incidents'),review.incidents]]){const box=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;box.append(dt,dd);grid.append(box);}summary.append(grid);
      const tip=document.createElement('p');tip.className='driving-tip';tip.textContent=review.incidents?t('Dica: freie antes da curva e deixe espa\u00e7o para sair acelerando.','Tip: brake before the corner and leave room to accelerate out.'):!(player.bestLap>0)?t('Dica: complete uma volta v\u00e1lida para criar sua refer\u00eancia.','Tip: complete a valid lap to set your reference.'):!qualifying&&!review.overtakes?t('Dica: aproxime-se na sa\u00edda da curva e use o v\u00e1cuo na reta.','Tip: close in on corner exit and use the slipstream on the straight.'):t('Boa pilotagem! Tente repetir esse ritmo com voltas consistentes.','Good driving! Keep this pace with consistent laps.');summary.append(tip);
      const note=document.createElement('small');note.textContent=t('Incidentes: contatos, sa\u00eddas de pista e reposicionamentos. Ultrapassagens nos boxes n\u00e3o contam.','Incidents: contacts, off-track excursions and resets. Pit-lane passes do not count.');summary.append(note);
    }
    return {update,clear(){hud.hidden=summary.hidden=true;hudKey=resultKey='';}};
  };
})();
