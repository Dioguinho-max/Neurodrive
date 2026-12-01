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
    if(!ui){const note=document.createElement('div');note.className='pit-strategy';note.setAttribute('translate','no');panel.append(note);ui={note,key:'',mobile:null};pit.set(panel,ui);}
    const next=car.pitRequested||car.pitState?car.pitCompound:selected;
    const strategy=window.NeuroPitStrategy(car,next);
    const recommendation=t('Sugest\u00e3o: ','Suggested: ')+name(strategy.recommended);
    const heading=(car.pitRequested?t('Confirmado: ','Confirmed: '):t('Pr\u00f3xima troca: ','Next change: '))+name(strategy.compound);
    const text=`${heading} \u00b7 ${duration(strategy)}`;
    const key=JSON.stringify([text,recommendation,en()]);
    if(key!==ui.key){ui.key=key;ui.note.replaceChildren();const strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=text;small.textContent=recommendation+t(' \u00b7 Estimativa varia com clima e pilotagem.',' \u00b7 Estimate varies with weather and driving.');ui.note.append(strong,small);}
    const options=document.getElementById('mobile-pit-options');
    if(options){
      if(!ui.mobile){ui.mobile=document.createElement('small');ui.mobile.className='pit-strategy-mobile';ui.mobile.setAttribute('translate','no');options.append(ui.mobile);}
      if(ui.mobile.textContent!==recommendation)ui.mobile.textContent=recommendation;
      for(const button of options.querySelectorAll('[data-compound]')){
        let hint=button.querySelector('.pit-stint');if(!hint){hint=document.createElement('small');hint.className='pit-stint';hint.setAttribute('translate','no');button.append(hint);}
        const s=window.NeuroPitStrategy(car,button.dataset.compound),text=duration(s);if(hint.textContent!==text)hint.textContent=text;
        button.dataset.recommended=String(s.compound===s.recommended);
      }
    }
  };
})();
