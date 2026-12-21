(() => {
  const table = document.getElementById('race-results-table');
  if (!table) return;
  const toggle = document.getElementById('race-results-details');
  const translate = text => window.NeuroI18n?.t(text) || text;
  const labels = ['Pos.', 'Piloto', 'Volta', 'Última volta', 'Melhor volta', 'Tempo total', 'Diferença', 'Estado'];
  function labelRows() {
    for (const row of table.querySelectorAll('tbody tr')) {
      [...row.children].forEach((cell, index) => {
        let label = cell.querySelector('.result-cell-label');
        if (!label) { label = document.createElement('span'); label.className = 'result-cell-label'; label.setAttribute('aria-hidden', 'true'); cell.prepend(label); }
        label.textContent = translate(labels[index]);
      });
    }
  }
  function setDetails(open) {
    table.dataset.details = String(open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = translate(open ? 'Menos detalhes' : 'Mais detalhes');
  }
  toggle.onclick = () => {
    setDetails(table.dataset.details !== 'true');
    // Do not send the player back to the menu while they are inspecting results.
    document.getElementById('race-results-stay')?.click();
  };
  const get=id=>document.getElementById(id);
  const dialog=get('race-results'), body=get('results-body'), nav=get('results-nav');
  const stay=get('race-results-stay');
  const t=(pt,en)=>window.NeuroI18n?.language==='en-US'?en:pt;
  const tabs=[...nav.querySelectorAll('button')];
  function inspect(){
    if(!stay.hidden)stay.click();
  }
  function select(view){
    dialog.dataset.view=view;
    table.hidden=view!=='table';
    get('race-podium').hidden=view!=='podium';
    get('championship-results').hidden=view!=='cup';
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    body.scrollTop=0;
  }
  tabs.forEach(b=>b.onclick=()=>{inspect();select(b.dataset.view);});
  body.addEventListener('wheel',inspect,{passive:true});
  body.addEventListener('touchmove',inspect,{passive:true});
  function reset(){
    nav.hidden=true;
    dialog.dataset.session='';
    dialog.dataset.view='';
    body.scrollTop=0;
    get('results-best').hidden=true;
    get('results-career').replaceChildren();
  }
  function setup(race,ranking,track){
    setDetails(false);
    labelRows();
    const driver=race.cars[0];
    if(race.drag || driver.engineFailure)return;
    const grid=Boolean(race.qualifying);
    dialog.dataset.session=grid?'grid':'race';
    const position=ranking.indexOf(driver)+1;
    const best=driver.bestLap;
    get('race-results-stage').textContent=track.name+' · '+(grid?t('Classificação','Qualifying'):t('Corrida','Race'));
    get('race-results-title').textContent=grid
      ? t('Grid de largada','Starting grid')+' · P'+position
      : (position===1?t('Vitória!','Victory!'):t('Resultado','Result')+' · P'+position);
    const stamp=get('results-best');
    stamp.hidden=false;
    stamp.querySelector('small').textContent=t('Sua melhor volta','Your best lap');
    const ms=Math.round(best*1000);
    stamp.querySelector('strong').textContent=best>0
      ? Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
      : t('Sem tempo','No time');
    nav.hidden=false;
    get('race-results-continue').hidden=!grid;
    tabs[0].hidden=grid;
    tabs[0].textContent=t('Pódio','Podium');
    tabs[1].textContent=grid?'Grid':t('Classificação','Standings');
    tabs[2].textContent=t('Pilotagem','Driving');
    tabs[3].hidden=get('championship-results').hidden;
    tabs[3].textContent=t('Copa','Cup');
    if(race.journey){
      const panel=get('results-career');
      const {summary,sponsor}=race.journey;
      for(const text of [...(summary||'').split(' · '),sponsor].filter(Boolean)){
        const badge=document.createElement('span');
        badge.textContent=text;
        if(/Multa|Fine|suspens|cancel|suspended/i.test(text))badge.className='result-warning';
        panel.append(badge);
      }
      get('event-outcome').hidden=true;
    }
    select(grid?'table':'podium');
  }
  window.NeuroResults = { reset, setup };
  window.addEventListener('neurodrive:language', () => { setDetails(table.dataset.details === 'true'); labelRows(); });
})();
