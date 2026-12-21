/* Small shared driving aids; no changes to physics, controls or pit requests. */
(() => {
  const en=()=>window.NeuroI18n?.language==='en-US';
  const t=(pt,eng)=>en()?eng:pt;
  window.NeuroPitStrategy=(car,compound)=>{
    const wet=Math.max(0,Math.min(1,car.wetness||0));
    const next=compound==='wet'?'wet':'dry';
    const rate=(car.tyreWearRate||.08)*(next==='wet'?1+.4*(1-wet):1);
    const low=Math.max(1,Math.floor(.7/(rate*1.5))),high=Math.max(low,Math.floor(.7/(rate*1.1)));
    const recommended=wet>.35?'wet':wet<.12&&(car.rainIntensity||0)<.1?'dry':car.tyreCompound;
    return {compound:next,recommended,low,high,enabled:!!car.tyreWearEnabled};
  };
  const duration=s=>!s.enabled?t('Sem desgaste','No wear'):`~${s.low===s.high?s.low:s.low+'\u2013'+s.high} ${t('voltas','laps')}`;
  const name=c=>c==='wet'?t('Chuva','Wet'):t('Seco','Dry');
  const pit=new WeakMap();
  window.updateNeuroPitStrategy=(panel,car,selected)=>{
    if(!panel)return;let ui=pit.get(panel);
    if(!ui){
      ui={estimate:document.getElementById('pit-estimate'),advice:document.getElementById('pit-advice'),mobile:null};
      pit.set(panel,ui);
    }
    const strategy=window.NeuroPitStrategy(car,selected);
    const recommendation=t('Sugestão · ','Suggested · ')+name(strategy.recommended);
    const estimate=strategy.enabled?duration(strategy):'';
    if(ui.estimate && ui.estimate.textContent!==estimate)ui.estimate.textContent=estimate;
    if(ui.advice){
      const mismatch=strategy.recommended!==strategy.compound;
      if(ui.advice.hidden===mismatch)ui.advice.hidden=!mismatch;
      if(mismatch&&ui.advice.textContent!==recommendation)ui.advice.textContent=recommendation;
    }
    const options=document.getElementById('mobile-pit-options');
    if(options && !options.hidden){
      if(!ui.mobile){ui.mobile=document.createElement('small');ui.mobile.className='pit-strategy-mobile';ui.mobile.setAttribute('translate','no');options.append(ui.mobile);}
      if(ui.mobile.textContent!==recommendation)ui.mobile.textContent=recommendation;
      for(const button of options.querySelectorAll('[data-compound]')){
        let hint=button.querySelector('.pit-stint');if(!hint){hint=document.createElement('small');hint.className='pit-stint';hint.setAttribute('translate','no');button.append(hint);}
        const s=window.NeuroPitStrategy(car,button.dataset.compound),text=duration(s);if(hint.textContent!==text)hint.textContent=text;
        const suggested=String(s.compound===s.recommended);
        if(button.dataset.recommended!==suggested)button.dataset.recommended=suggested;
      }
    }
  };
})();
