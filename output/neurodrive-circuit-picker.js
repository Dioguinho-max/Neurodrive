/* Live circuit presentation, active only while the setup preview is visible. */
(() => {
  const get=id=>document.getElementById(id),en=()=>window.NeuroI18n?.language==='en-US';
  const source=get('menu-track')||get('online-track');if(!source)return;
  const solo=!!get('menu-track');
  const host=solo?get('circuit-preview'):document.createElement('section');
  if(!solo){host.className='circuit-preview';source.closest('.viz-controls').before(host);}
  host.classList.add('circuit-picker');
  const panel=document.createElement('div');panel.className='circuit-picker-photo';
  const photo=document.createElement('img');photo.width=960;photo.height=540;photo.decoding='async';
  const controls=document.createElement('div');controls.className='circuit-picker-controls';
  const prev=document.createElement('button'),next=document.createElement('button'),caption=document.createElement('strong');
  for(const b of [prev,next]){b.type='button';b.className='btn';}prev.textContent='\u2190';next.textContent='\u2192';
  caption.setAttribute('aria-live','polite');caption.setAttribute('translate','no');controls.append(prev,caption,next);panel.append(photo,controls);host.prepend(panel);
  let selected=source,last='',slideDirection=1,transitions=[],outgoing=null;
  const canvas=document.createElement('canvas');canvas.className='circuit-live-canvas';canvas.hidden=true;panel.insertBefore(canvas,controls);
  const viewport=document.createElement('div');viewport.className='circuit-panorama';
  const media=document.createElement('div');media.className='circuit-panorama-media';
  panel.insertBefore(viewport,photo);media.append(photo,canvas);viewport.append(media);
  if(!solo){const info=document.createElement('div');info.className='circuit-preview-info';const title=document.createElement('h4');title.className='online-circuit-title';info.append(title);host.append(info);}
  let view=null,previewCar=null,frame=0,delay=0,visible=false,viewId='',previousFrame=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const dialog=get(solo?'race-menu':'online-lobby');
  function clearTransition(){transitions.forEach(a=>a.cancel());transitions=[];outgoing?.remove();outgoing=null;}
  function capturePrevious(){
    clearTransition();if(reduced.matches||dialog.dataset.lite==='true'||!visible||!last)return null;
    const copy=document.createElement('canvas');copy.width=canvas.width||960;copy.height=canvas.height||540;copy.className='circuit-outgoing';
    try{if(view)view.update([previewCar],previewCar,false);copy.getContext('2d').drawImage(view?canvas:photo,0,0,copy.width,copy.height);return copy;}catch{return null;}
  }
  function slide(copy){
    if(!copy)return;
    outgoing=copy;viewport.append(copy);
    const timing={duration:520,easing:'cubic-bezier(.22,.7,.2,1)',fill:'both'};
    const exit=copy.animate([{transform:'translateX(0)'},{transform:`translateX(${-slideDirection*100}%)`}],timing);
    const enter=media.animate([{transform:`translateX(${slideDirection*100}%)`},{transform:'translateX(0)'}],timing);
    transitions=[exit,enter];enter.finished.then(()=>{if(outgoing===copy)clearTransition();}).catch(()=>{});
  }
  function release(){clearTimeout(delay);cancelAnimationFrame(frame);frame=0;view?.dispose();view=null;viewId='';canvas.hidden=true;photo.hidden=false;}
  function animate(now){
    if(!view)return;
    if(document.hidden||!dialog.open||!visible){release();return;}
    if(now-previousFrame>=50){view.setIntro(.15);view.update([previewCar],previewCar,false);previousFrame=now;}
    if(!reduced.matches)frame=requestAnimationFrame(animate);
  }
  if(solo)window.addEventListener('dashboard-preview',startPreview);
  function startPreview(){
    if(solo && dialog.dataset.lite==='true'){release();return;}
    if(!visible||document.hidden||!dialog.open||!last||!window.createNeuroTrack3D)return;
    if(viewId===last&&view)return;
    release();
    delay=setTimeout(()=>{
      if(!visible||document.hidden||!dialog.open)return;
      try{
        const track=window.createNeuroTrack(last),nodes=new Map();
        canvas.hidden=false;
        const element=id=>{if(id==='track-3d')return canvas;if(!nodes.has(id)){const e=document.createElement('div');e.value='overview';nodes.set(id,e);}return nodes.get(id);};
        view=window.createNeuroTrack3D(element,{track,quality:'performance',racePresentation:true,menuPreview:true,speedEffects:false});
        previewCar={...track.start,id:0,speed:0,steering:0,alive:true,inputs:[],activations:[[],[],[]]};
        viewId=last;photo.hidden=true;previousFrame=-Infinity;animate(performance.now());
      }catch{release();}
    },180);
  }
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)startPreview();else release();},{threshold:.15}).observe(panel);
  document.addEventListener('visibilitychange',()=>document.hidden?(clearTransition(),release()):startPreview());
  new MutationObserver(()=>dialog.open?startPreview():(clearTransition(),release())).observe(dialog,{attributes:true,attributeFilter:['open']});
  reduced.addEventListener('change',()=>{clearTransition();release();startPreview();});
  window.addEventListener('pagehide',release);

  function sync(){
    if(solo){selected=get('menu-mode').value==='championship'?(get('championship-stage-0')||source):source;}
    const options=[...selected.options].filter(o=>!o.disabled&&!o.hidden);
    const rally=solo ? get('menu-mode').value==='rally' : selected.value==='rally';
    const track=rally ? window.NeuroRally.config : window.NeuroTracks.find(t=>t.id===selected.value);if(!track)return;
    if(last!==track.id){const copy=capturePrevious();photo.src='assets/circuits/'+track.id+'.jpg';last=track.id;startPreview();slide(copy);}
    photo.alt=(en()?'In-game view: ':'Vista no jogo: ')+(window.NeuroI18n?.t(track.name)||track.name);
    caption.textContent=`${String(options.findIndex(o=>o.value===track.id)+1).padStart(2,'0')} / ${String(options.length).padStart(2,'0')}`;
    if(rally) caption.textContent='Trilha da Mata Alta';
    caption.setAttribute('aria-label',photo.alt);if(!solo)host.querySelector('.online-circuit-title').textContent=window.NeuroI18n?.t(track.name)||track.name;
    prev.setAttribute('aria-label',en()?'Previous circuit':'Circuito anterior');next.setAttribute('aria-label',en()?'Next circuit':'Pr\u00f3ximo circuito');
    prev.hidden=next.hidden=selected.disabled||solo&&rally;
    prev.disabled=next.disabled=(solo&&rally)||options.length<2;
  }
  function move(direction){
    if(selected.disabled||solo && get('menu-mode').value==='rally')return;
    slideDirection=direction;sync();const options=[...selected.options].filter(o=>!o.disabled&&!o.hidden),index=options.findIndex(o=>o.value===selected.value);
    if(!options.length)return;
    selected.value=options[(index+direction+options.length)%options.length].value;
    selected.dispatchEvent(new Event('change',{bubbles:true}));sync();
  }
  prev.onclick=()=>move(-1);next.onclick=()=>move(1);
  let touch=null;panel.addEventListener('touchstart',e=>{if(e.touches.length===1)touch=[e.touches[0].clientX,e.touches[0].clientY];},{passive:true});
  panel.addEventListener('touchend',e=>{if(touch&&e.changedTouches.length){const dx=e.changedTouches[0].clientX-touch[0],dy=e.changedTouches[0].clientY-touch[1];if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx<0?1:-1);}touch=null;},{passive:true});
  source.addEventListener('change',sync);
  document.addEventListener('change',e=>{if(e.target.id?.startsWith('championship-stage-'))sync();});
  if(solo){
    for(const id of ['mode-shortcut-journey','mode-shortcut-drag','mode-shortcut-endurance','mode-shortcut-race','mode-shortcut-drift','mode-shortcut-championship','mode-shortcut-rally','mode-shortcut-survival','mode-shortcut-overtake','mode-shortcut-defense','mode-shortcut-challenges'])get(id)?.addEventListener('click',sync);
    new MutationObserver(sync).observe(get('championship-setup'),{childList:true});
  }
  if(!solo)get('online-mode')?.addEventListener('change',sync);
  // Quick lap presets remain synchronized with the native accessible selector.
  const laps=get(solo?'menu-laps':'online-laps');
  if(laps){const group=document.createElement('div');group.className='race-length-presets';group.setAttribute('role','group');laps.after(group);
    const buttons=[1,3,5].map(n=>{const b=document.createElement('button');b.type='button';b.className='btn';b.onclick=()=>{laps.value=String(n);laps.dispatchEvent(new Event('change',{bubbles:true}));};group.append(b);return [n,b];});
    const update=()=>{group.setAttribute('aria-label',en()?'Race length':'Dura\u00e7\u00e3o da corrida');for(const [n,b]of buttons){b.textContent=n+' '+(en()?(n===1?'lap':'laps'):(n===1?'volta':'voltas'));b.setAttribute('aria-pressed',String(laps.value===String(n)));b.disabled=![...laps.options].some(o=>!o.disabled&&o.value===String(n));}};
    const refreshLength=()=>{
      group.hidden=laps.disabled||[...laps.options].some(o=>o.value==='1'&&o.disabled);
      update();
    };
    new MutationObserver(refreshLength).observe(laps,{subtree:true,attributes:true,attributeFilter:['disabled']});
    laps.addEventListener('change',update);window.addEventListener('neurodrive:language',update);update();
  }
  window.addEventListener('neurodrive:language',sync);sync();
})();
