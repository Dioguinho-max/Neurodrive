(() => {
  window.createNeuroReviewUI = (host, anchor) => {
    if (!host || !anchor) return;
    const summary=document.createElement('section');summary.className='driving-review';summary.hidden=true;summary.setAttribute('translate','no');anchor.after(summary);
    let resultKey='';
    const en=()=>window.NeuroI18n?.language==='en-US',t=(pt,eng)=>en()?eng:pt;
    const lap=value=>value>0?`${Math.floor(value/60)}:${(value%60).toFixed(3).padStart(6,'0')}`:'\u2014';
    function update(player,cars,qualifying,visible,finished,ranking){
      const review=player?.drivingReview;
      summary.hidden=!finished||!review;
      if(summary.hidden){resultKey='';return;}
      const key=JSON.stringify([en(),review,player.bestLap,qualifying,player.done]);if(key===resultKey)return;resultKey=key;
      summary.replaceChildren();
      const heading=document.createElement('h3');heading.textContent=t('Sua pilotagem','Your driving');summary.append(heading);
      const grid=document.createElement('dl');
      for(const [label,value] of [[t('Ultrapassagens','Overtakes'),qualifying?'\u2014':review.overtakes],[t('Melhor volta','Best lap'),lap(player.bestLap)],[t('Velocidade m\u00e1xima','Top speed'),`${review.topSpeed} km/h`],[t('Incidentes','Incidents'),review.incidents]]){const box=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;box.append(dt,dd);grid.append(box);}summary.append(grid);
      if(player.trackPenalties){
        const penalty=document.createElement('p');
        penalty.textContent=t('Limites de pista · Penalidades cumpridas: ','Track limits · Penalties served: ')+player.trackPenalties;
        summary.append(penalty);
      }
      const tip=document.createElement('p');tip.className='driving-tip';tip.textContent=review.incidents?t('Dica: freie antes da curva e deixe espa\u00e7o para sair acelerando.','Tip: brake before the corner and leave room to accelerate out.'):!(player.bestLap>0)?t('Dica: complete uma volta v\u00e1lida para criar sua refer\u00eancia.','Tip: complete a valid lap to set your reference.'):!qualifying&&!review.overtakes?t('Dica: aproxime-se na sa\u00edda da curva e use o v\u00e1cuo na reta.','Tip: close in on corner exit and use the slipstream on the straight.'):t('Boa pilotagem! Tente repetir esse ritmo com voltas consistentes.','Good driving! Keep this pace with consistent laps.');summary.append(tip);
      const note=document.createElement('small');note.textContent=t('Incidentes: contatos, sa\u00eddas de pista e reposicionamentos. Ultrapassagens nos boxes n\u00e3o contam.','Incidents: contacts, off-track excursions and resets. Pit-lane passes do not count.');summary.append(note);
    }
    return {update,clear(){summary.hidden=true;resultKey='';}};
  };
})();
