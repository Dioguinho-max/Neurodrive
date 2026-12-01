(() => {
  const nodes=new WeakMap();
  window.updateNeuroSafetyHUD=(root,state,visible)=>{
    if(!root)return;
    let node=nodes.get(root);if(!node){node=document.createElement('div');node.className='safety-notice';node.setAttribute('role','status');node.hidden=true;root.append(node);nodes.set(root,node);}
    node.hidden=!visible||!state||state.signal==='off';if(node.hidden)return;
    const en=window.NeuroI18n?.language==='en-US';
    const text=state.signal==='green'?(en?'GREEN FLAG \u00b7 Race resumed':'BANDEIRA VERDE \u00b7 Corrida liberada'):
      state.phase==='returning'||state.phase==='restart'?(en?'SAFETY CAR IN \u00b7 Hold formation':'SAFETY CAR RECOLHENDO \u00b7 Mantenha a fila'):
      (en?'SAFETY CAR \u00b7 Automatic formation':'SAFETY CAR \u00b7 Fila autom\u00e1tica');
    if(node.textContent!==text)node.textContent=text;node.dataset.signal=state.signal;
  };
})();
