(() => {
 const get=id=>document.getElementById(id),nodes=new Map(),keys=new Set();
 const element=id=>get(id)||(()=>{if(!nodes.has(id)){const node=document.createElement('button');node.value='chase';nodes.set(id,node);}return nodes.get(id)})();
 let test,view,paused=false,previous=null,accumulator=0,lastUI=0,eventsKey='';
 const phases={green:['CORRIDA LIVRE','Acelere: bandeira verde!'],deploying:['SAFETY CAR ACIONADO','Reduza. Carro de seguran\u00e7a saindo dos boxes.'],pickup:['SAFETY CAR AGUARDANDO','L\u00edder se aproximando da sa\u00edda dos boxes.'],forming:['FORMA\u00c7\u00c3O DO PELOT\u00c3O','Piloto autom\u00e1tico ativo. Proibido ultrapassar.'],pacing:['SAFETY CAR NA PISTA','Fila formada. Voc\u00ea pode solicitar o recolhimento.'],returning:['ENTRA NESTA VOLTA','Prepare-se: o Safety Car vai retornar aos boxes.'],restart:['RELARGADA PREPARADA','Mantenha a fila at\u00e9 a linha de chegada.'],finished:['TESTE ENCERRADO','Reinicie para fazer outra simula\u00e7\u00e3o.']};
 const clock=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
 for(const t of window.NeuroTracks.filter(t=>!t.driftOnly)){const option=document.createElement('option');option.value=t.id;option.textContent=t.name;get('track').append(option);}get('track').value='veloz';
 function reset(){
  view?.dispose();const track=createNeuroTrack(get('track').value);test=createSafetyCarTest(window,track);
  view=createNeuroTrack3D(element,{track,racePresentation:true,showNames:true,quality:get('quality').value,speedEffects:false});
  keys.clear();paused=false;previous=null;accumulator=0;eventsKey='';get('pause').textContent='Pausar';get('notice').textContent='Aguarde a largada para acionar.';updateUI();
 }
 function updateUI(){
  const p=phases[test.phase]||phases.green;get('flag').dataset.phase=test.phase;get('phase-label').textContent=p[0];get('instruction').textContent=test.race.phase==='countdown'?`Largada em ${test.race.countdown}`:p[1];
  const selected=get('follow').value,car=selected==='safety'&&test.sc.visible?test.sc:selected==='leader'?test.race.standings()[0]:test.race.cars[0];
  get('speed').textContent=Math.round(Math.abs(car.speed)*54);get('clock').textContent=clock(test.race.elapsed);
  get('mode-note').textContent=test.phase!=='green'?'Neutraliza\u00e7\u00e3o: controle autom\u00e1tico da fila':get('auto').checked?'Piloto autom\u00e1tico de demonstra\u00e7\u00e3o':'Voc\u00ea dirige: WASD ou setas';
  get('deploy').disabled=paused||test.phase!=='green'||test.race.phase!=='racing';get('recall').disabled=paused||!['forming','pacing'].includes(test.phase);
  get('order').replaceChildren();for(const [i,c]of test.race.standings().entries()){const row=document.createElement('li');row.dataset.self=String(c.id===1);const name=document.createElement('span'),speed=document.createElement('span');name.textContent=`${i+1}. ${c.name}`;speed.textContent=`${Math.round(c.speed*54)} km/h`;row.append(name,speed);get('order').append(row);}
  const stamp=JSON.stringify(test.events);if(stamp!==eventsKey){eventsKey=stamp;get('events').replaceChildren();for(const e of test.events.slice(-6).reverse()){const li=document.createElement('li');li.textContent=`${clock(e.time)} \u00b7 ${e.message}`;get('events').append(li);}}
 }
 get('deploy').onclick=()=>{get('notice').textContent=test.deploy()?'Safety Car acionado. A fila ser\u00e1 organizada automaticamente.':'N\u00e3o dispon\u00edvel agora (largada, volta final ou Safety Car ativo).';updateUI();};
 get('recall').onclick=()=>{get('notice').textContent=test.recall()?'Pedido registrado. Aguarde a fila e o acesso aos boxes.':'Aguarde o Safety Car entrar na pista.';updateUI();};
 get('reset').onclick=get('track').onchange=reset;get('quality').onchange=()=>view.setQuality(get('quality').value);
 get('pause').onclick=()=>{paused=!paused;accumulator=0;keys.clear();get('pause').textContent=paused?'Continuar':'Pausar';updateUI();};
 window.addEventListener('keydown',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){e.preventDefault();keys.add(e.code);}});
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();paused=true;get('pause').textContent='Continuar';accumulator=0;updateUI();});
 document.addEventListener('visibilitychange',()=>{previous=null;accumulator=0;keys.clear();});
 function frame(now){const dt=previous===null?0:Math.min(100,now-previous);previous=now;if(!paused&&!document.hidden){accumulator+=dt*Number(get('rate').value);let steps=0;while(accumulator>=1000/60&&steps++<24){test.step({accelerate:keys.has('ArrowUp')||keys.has('KeyW'),brake:keys.has('ArrowDown')||keys.has('KeyS'),left:keys.has('ArrowLeft')||keys.has('KeyA'),right:keys.has('ArrowRight')||keys.has('KeyD')},get('auto').checked);accumulator-=1000/60;}}
  if(!document.hidden){const cars=test.sc.visible?[...test.race.cars,test.sc]:test.race.cars;const target=get('follow').value==='safety'&&test.sc.visible?test.sc:get('follow').value==='leader'?test.race.standings()[0]:test.race.cars[0];view.update(cars,test.race.cars[0],false,target);if(now-lastUI>150){updateUI();lastUI=now;}}
  requestAnimationFrame(frame);
 }
 reset();requestAnimationFrame(frame);
})();
