/* Shared survival overlay; rules remain in the race engine. */
(() => {
 const t=text=>window.NeuroI18n?.t(text)||text;
 window.updateNeuroSurvival=(get,state,self,visible)=>{
  const root=get('survival-hud');if(!root)return;
  const mode=!!state?.survival,stage=get('neuro-race');
  if(stage.getAttribute('data-survival')!==String(mode))stage.setAttribute('data-survival',String(mode));
  root.hidden=!mode||!visible||state.phase!=='racing';if(root.hidden)return;
  const s=state.survival,car=state.cars.find(c=>c.id===self);
  const active=state.cars.filter(c=>!c.eliminated&&!c.disconnected).sort((a,b)=>b.progress-a.progress||a.id-b.id);
  const left=Math.max(0,Math.ceil(s.next-state.elapsed));
  root.dataset.risk=String(!car?.eliminated&&active.at(-1)?.id===self&&left<=10);
  const title=car?.eliminated?t('Eliminado · acompanhe os sobreviventes'):t('Sobrevivência')+' · '+s.remaining+' '+t('na disputa');
  const text=state.elapsed<s.grace?t('Prepare-se')+' · '+Math.ceil(s.grace-state.elapsed)+' s':t('Próxima eliminação')+' · '+left+' s';
  if(get('survival-title').textContent!==title)get('survival-title').textContent=title;
  if(get('survival-clock').textContent!==text)get('survival-clock').textContent=text;
  const notice=s.last&&state.elapsed-s.last.at<4?s.last.name+' · '+t('Eliminado'):root.dataset.risk==='true'?t('Você está em risco!'):'';
  if(get('survival-notice').textContent!==notice)get('survival-notice').textContent=notice;
 };
})();