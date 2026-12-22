(() => {
  const nodes=new WeakMap();
    const flags={
      yellow:['AMARELA · Carro lento à frente','YELLOW · Slow car ahead'],
      blue:['AZUL · Facilite a passagem','BLUE · Let faster car through'],
      red:['VERMELHA · Prova suspensa','RED · Race suspended'],
      green:['VERDE · Relargada','GREEN · Restart'],
      review:['Investigando limites de pista','Investigating track limits'],
      limit1:['Limites de pista · Aviso 1/2','Track limits · Warning 1/2'],
      limit2:['Limites de pista · Último aviso','Track limits · Final warning'],
      penalty:['Penalidade · Limitador por 3 s','Penalty · Speed limit for 3 s']
    };
  window.updateNeuroSafetyHUD=(root,state,visible,driver)=>{
    if(!root)return;
    let node=nodes.get(root);if(!node){node=document.createElement('div');node.className='safety-notice';node.setAttribute('role','status');node.hidden=true;root.append(node);nodes.set(root,node);}
    const flag=driver?.flag;
    if(visible && flags[flag] && (!state || state.signal==='off'||flag==='red')){
      const message=flags[flag][Number(window.NeuroI18n?.language==='en-US')]+(flag==='red'?' · '+driver.restartIn+' s':'');
      node.hidden=false;
      if(node.textContent!==message)node.textContent=message;
      node.dataset.signal=flag;return;
    }
    node.hidden=!visible||!state||state.signal==='off';if(node.hidden)return;
    const en=window.NeuroI18n?.language==='en-US';
    const text=state.signal==='green'?(en?'GREEN FLAG \u00b7 Race resumed':'BANDEIRA VERDE \u00b7 Corrida liberada'):
      state.phase==='returning'||state.phase==='restart'?(en?'SAFETY CAR IN \u00b7 Hold formation':'SAFETY CAR RECOLHENDO \u00b7 Mantenha a fila'):
      (en?'SAFETY CAR \u00b7 Automatic formation':'SAFETY CAR \u00b7 Fila autom\u00e1tica');
    if(node.textContent!==text)node.textContent=text;node.dataset.signal=state.signal;
  };
})();
