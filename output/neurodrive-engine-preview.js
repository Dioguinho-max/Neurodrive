/* Oficina exclusiva da vitrine: nenhum destes recursos entra na corrida. */
(() => {
 window.createNeuroEnginePreview = function(THREE, model, outline, redraw, roundedBox, wheels=[]) {
  const body=model.children[0], stripe=model.children[3], root=new THREE.Group(), resources=[];
  const originalExhaust=model.children.filter(p=>p.position.x===-8.3&&p.position.y===1.9);
  root.name='workshop-engine-bay';root.visible=false;model.add(root);
  const metal=new THREE.MeshStandardMaterial({color:'#a9b7c1',metalness:.8,roughness:.3});
  const dark=new THREE.MeshStandardMaterial({color:'#202c32',metalness:.4,roughness:.65});
  const blue=new THREE.MeshStandardMaterial({color:'#348cae',metalness:.5,roughness:.35});
  const warm=new THREE.MeshStandardMaterial({color:'#9a7254',metalness:.7,roughness:.6});
  const paint=body.material.clone(),accent=stripe.material.clone();resources.push(metal,dark,blue,warm,paint,accent);
  function mesh(parent,geometry,material,pos){resources.push(geometry);const m=new THREE.Mesh(geometry,material);m.position.set(...pos);parent.add(m);return m;}
  function box(parent,size,pos,mat=metal){return mesh(parent,roundedBox && Math.min(...size)>.3 ? roundedBox(...size,Math.min(.16,Math.min(...size)*.26)) : new THREE.BoxGeometry(...size),mat,pos);}
  function pipe(parent,points,r=.16,mat=metal){
   const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
   return mesh(parent,new THREE.TubeGeometry(curve,24,r,8,false),mat,[0,0,0]);
  }
  // Clip each body triangle at the firewall, preserving the rear body and wheel arches.
  const src=body.geometry.index?body.geometry.toNonIndexed():body.geometry;
  const positions=src.getAttribute('position'),triangles=[];
  for(let i=0;i<positions.count;i+=3){
   let poly=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(positions,i+j)),cut=[];
   for(let j=0;j<3;j++){const a=poly[j],b=poly[(j+1)%3],inside=a.x<=2;
    if(inside)cut.push(a);
    if(inside!==(b.x<=2)){const f=(2-a.x)/(b.x-a.x);cut.push(a.clone().lerp(b,f));}
   }
   for(let j=1;j<cut.length-1;j++)for(const p of [cut[0],cut[j],cut[j+1]])triangles.push(p.x,p.y,p.z);
  }
  if(src!==body.geometry)src.dispose();
  const rear=new THREE.BufferGeometry();rear.setAttribute('position',new THREE.Float32BufferAttribute(triangles,3));rear.computeVertexNormals();
  mesh(root,rear,paint,[0,3,0]);
  for(const z of [-3.9,3.35]){
   const side=new THREE.ExtrudeGeometry(outline,{depth:.55,bevelEnabled:false,curveSegments:16});
   mesh(root,side,paint,[0,3,z]);
  }
  box(root,[.25,3.1,6.7],[2,3,0],dark);
  box(root,[5.8,.2,6.5],[5,2,0],dark);
  box(root,[.3,2.3,6.6],[7.8,3,0],dark);
  for(let z=-2.8;z<=2.8;z+=.35)box(root,[.15,1.9,.09],[7.98,3,z],metal);
  box(root,[9.7,.04,1.2],[-2.85,4.72,0],accent);
  const hood=new THREE.Group();hood.position.set(2.15,4.65,0);root.add(hood);
  box(hood,[5.8,.18,6.65],[2.9,0,0],paint);
  box(hood,[5.7,.04,1.2],[2.9,.11,0],accent);
  for(const z of [-2.6,2.6])box(hood,[5,.12,.13],[2.8,-.16,z],dark);
  box(root,[3.5,1.05,2.6],[4.9,2.9,0],metal);
  for(let x=3.5;x<6;x+=.65){
   pipe(root,[[x,3,-.9],[x,3.35,-1.65],[x,3.2,-2.1],[6.15,3,-2.1]],.14,metal);
   pipe(root,[[x,3.6,.7],[x,3.55,1.1],[x+.2,3,1.3]],.055,dark);
  }
  for(const x of [3.5,5.9])for(const z of [-.83,.83])mesh(root,new THREE.CylinderGeometry(.09,.09,.08,8),metal,[x,4,z]);
  box(root,[1.05,.85,1.15],[2.8,3,-2.4],dark);
  box(root,[.2,.15,.2],[2.8,3.5,-2.8],blue);
  pipe(root,[[6.4,3.2,-.7],[7,3.2,-1.3],[7.4,2.7,-1.3]],.2,dark);
  const groups={},states={cooling:"cooling-stock",fuel:"fuel-stock",cam:"cam-stock",induction:'stock',ecu:'ecu-stock',exhaust:'exhaust-stock'};
  function part(id,slot){const g=new THREE.Group();g.name='engine-part-'+id;g.userData.slot=slot;g.visible=false;root.add(g);groups[id]=g;return g;}
  let g=part('stock','induction');
  box(g,[1.7,.65,1.35],[5,3.2,2.2],dark);
  for(let x=4.35;x<5.8;x+=.22)box(g,[.08,.08,1.2],[x,3.57,2.2],metal);
  pipe(g,[[4.4,3.65,.7],[4.3,3.6,1.3],[4.5,3.35,1.7]],.25,dark);
  for(const [id,size] of [['turbo',1],['turbo-small',.75],['turbo-large',1.19]]){
  g=part(id,'induction');
  mesh(g,new THREE.TorusGeometry(.53*size,.21*size,10,24),metal,[5.8,3.3,2.1]);
  mesh(g,new THREE.CylinderGeometry(.3,.3,.5,16),dark,[5.8,3.3,2.1]).rotation.x=Math.PI/2;
  for(const x of [3.5,4.1,4.7,5.3])pipe(g,[[x,2.9,1.25],[x,2.7,1.7],[5.9,2.7,1.8]],.11,warm);
  pipe(g,[[5.8,3.3,2.1],[6.7,3.1,2.6],[7.4,2.45,2.5],[7.4,2.45,-2.4],[6,3.5,-2.4],[4.5,3.65,-.9]],.2,metal);
  box(g,[.45,.6,4.5],[7.4,2.45,0],metal);
  for(let y=2.23;y<2.8;y+=.12)box(g,[.08,.03,4.3],[7.65,y,0],dark);
  pipe(g,[[5.8,3.3,2.2],[5.2,3.3,2.8],[4.5,3.3,2.8]],.22,blue);
  mesh(g,new THREE.CylinderGeometry(.24,.43,.7,16),warm,[4.15,3.3,2.8]).rotation.z=Math.PI/2;
  pipe(g,[[5.8,2.9,2],[6.2,2.5,2.3],[6.2,1.8,1.5],[1.8,1.8,1.5]],.15,warm);
  }
  g=part('supercharger','induction');
  box(g,[2.3,.65,1.4],[4.7,4.25,0],metal);
  for(let x=3.7;x<5.9;x+=.25)box(g,[.1,.12,1.4],[x,4.62,0],blue);
  for(const y of [3,4.25])mesh(g,new THREE.CylinderGeometry(.32,.32,.15,20),dark,[6.1,y,0]).rotation.z=Math.PI/2;
  pipe(g,[[6.2,3,-.3],[6.2,4.25,-.3],[6.2,4.55,0],[6.2,4.25,.3],[6.2,3,.3],[6.2,2.7,0],[6.2,3,-.3]],.055,dark);
  pipe(g,[[3.7,4.2,0],[3.1,4.2,1.8],[4,3.5,2.5]],.23,metal);
  mesh(g,new THREE.CylinderGeometry(.25,.4,.75,16),blue,[4,3.15,2.5]);
  for(const [id,sport]of [['ecu-stock',false],['ecu-sport',true]]){
   g=part(id,'ecu');box(g,[.65,.55,1.25],[2.7,3.3,2.1],sport?blue:dark);
   for(let z=1.65;z<2.6;z+=.2)box(g,[.6,.06,.06],[2.7,3.62,z],metal);
   pipe(g,[[2.8,3.1,1.5],[2.7,3,1],[3.5,3,1]],.07,dark);
  }
  for(const [id,sport]of [['exhaust-stock',false],['exhaust-sport',true],['headers',true]]){
   g=part(id,'exhaust');
   if(id==='headers')for(let i=0;i<4;i++)pipe(g,[[3.5+i*.6,2.8,1.25],[3.5+i*.6,2.4,2+i*.16],[2,1.25,1.5]],.13,warm);
   pipe(g,[[2,1.25,1.5],[-2,1.25,1.5],[-4,1.25,2.2],[-7.8,1.25,2.2]],sport?.23:.16,sport?metal:warm);
   box(g,[1.9,.6,1],[-5.8,1.25,2.2],sport?metal:dark);
   for(const z of sport?[1.9,2.5]:[2.2])mesh(g,new THREE.CylinderGeometry(sport?.25:.18,sport?.25:.18,.85,16),metal,[-8.05,1.25,z]).rotation.z=Math.PI/2;
  }
  for(const sport of [false,true]){
   g=part(sport?'intercooler':'cooling-stock','cooling');
   const width=sport?5.1:3.6;
   box(g,[.44,.72,width],[7.31,3.45,0],sport?metal:dark);
   for(let z=-width/2+.1;z<width/2;z+=.17)box(g,[.38,.06,.06],[7.31,3.85,z],sport?dark:metal);
   for(const side of [-1,1])pipe(g,[[7.3,3.45,side*width*.45],[7,3.55,side*2.65],[6.65,3.4,side*2.5]],.16,sport?blue:dark);
   g=part(sport?'cam-sport':'cam-stock','cam');
   box(g,[3.1,.5,1.95],[4.7,3.66,0],sport?blue:dark);
   for(const z of [-.53,.53]){
    pipe(g,[[3.4,3.97,z],[4.7,3.97,z],[6,3.97,z]],.095,metal);
    for(let x=3.6;x<6;x+=.55)mesh(g,new THREE.CylinderGeometry(.16,.16,.16,16),sport?warm:metal,[x,4,z]).rotation.z=Math.PI/2;
   }
   g=part(sport?'fuel-sport':'fuel-stock','fuel');
   pipe(g,[[3.35,3.8,-1.28],[4.7,3.8,-1.28],[6.1,3.8,-1.28]],.11,sport?blue:metal);
   for(let x=3.5;x<6;x+=.65){
    mesh(g,new THREE.CylinderGeometry(.13,.08,.46,12),sport?warm:dark,[x,3.56,-1.28]);
    pipe(g,[[x,3.8,-1.28],[x,3.86,-1.62],[3.1,3.56,-1.8]],.035,dark);
   }
  }
  // Isolate the serviced assembly from the rest of the showroom car.
  const service={},wheel=model.children.find(p=>p.userData.wheelPivot&&p.position.x>0&&p.position.z>0);
  const strut=wheels.find(w=>w.pivot===wheel)?.strut;
  const gold=new THREE.MeshStandardMaterial({color:'#ffb138',metalness:.52,roughness:.32});
  const red=new THREE.MeshStandardMaterial({color:'#ef4141',metalness:.3,roughness:.38});
  resources.push(gold,red);
  function disc(parent,r,h,z,mat,x=0,y=0){
   const d=mesh(parent,new THREE.CylinderGeometry(r,r,h,36),mat,[x,y,z]);
   d.rotation.x=Math.PI/2;return d;
  }
  function radial(n,fn){
   for(let i=0;i<n;i++){const a=i*Math.PI*2/n;fn(Math.cos(a),Math.sin(a),a,i);}
  }
  function gear(parent,x,y,z,r,mat){
   disc(parent,r,.27,z,mat,x,y);
   radial(16,(c,s,a)=>box(parent,[.2,.14,.26],[x+r*c,y+r*s,z],mat).rotation.z=a);
   disc(parent,r*.42,.34,z,dark,x,y);disc(parent,r*.23,.42,z,metal,x,y);
  }
  for(const [slot,stock,upgrade,axle] of [
   ['rack','rack-stock','quick-rack',5],['antiRoll','bar-stock','sport-bar',5],
   ['brakeControl','controller-stock','trail-brake',5],
   ['sportSuspension','sportSuspension-stock','coilover',5],['brakes','brakes-stock','vented',5],
   ['flywheel','flywheel-stock','light',1.8],['gears','gears-stock','long',0],['diff','diff-stock','lsd',-5],
   ['rallySuspension','road-suspension','rally-suspension',5],['rallyTyres','road-tyres','rally-tyres',5],['rallyGears','road-gears','rally-short',0]
  ]){
   states[slot]=stock;service[slot]=axle;
   for(const id of [stock,upgrade]){
    const group=part(id,slot),p=new THREE.Group(),sport=id===upgrade;
    group.add(p);
    p.position.set(axle,axle===5?1.65:1,axle===5?4:0);
    const color=sport?(slot.startsWith('rally')?gold:red):dark;
    if(slot==='rack'){
     box(p,[1.9,.48,.53],[0,0,0],sport?blue:dark);
     box(p,[3.2,.13,.13],[0,0,0],metal);
     gear(p,0,.27,.29,.35,color);
     for(const side of [-1,1]){
      disc(p,.15,.2,0,metal,side*1.57,0);
      for(let j=0;j<5;j++)box(p,[.07,.42-j*.045,.42-j*.045],[side*(.98+j*.1),0,0],dark);
     }
    }else if(slot==='antiRoll'){
     pipe(p,[[-1.42,.65,.3],[-1.35,-.28,0],[-.95,-.47,0],[.95,-.47,0],[1.35,-.28,0],[1.42,.65,.3]],sport?.14:.09,color);
     for(const side of [-1,1]){
      box(p,[.26,.48,.46],[side*.8,-.49,0],metal);
      disc(p,.16,.23,.3,metal,side*1.42,.65);
      disc(p,.07,.25,.3,dark,side*1.42,.65);
     }
    }else if(slot==='brakeControl'){
     box(p,[1.55,1.1,.8],[0,0,0],metal);
     box(p,[1.22,.82,.3],[0,0,.47],dark);
     disc(p,.33,.22,.68,sport?gold:metal);
     for(const x of [-.55,-.18,.18,.55]){
      box(p,[.2,.3,.22],[x,.66,0],dark);
      pipe(p,[[x,.77,0],[x,1,.22],[x,1.02,.6]],.055,sport?red:metal);
     }
    }else if(slot.endsWith('Suspension')){
     const length=slot==='rallySuspension'&&sport?1.22:1;
     for(const [radius,h,y,mat] of [[.2,1.15,-.55,color],[.1,1.23,.48,metal],[.52,.14,.99,dark],[.48,.13,-.52,metal],[.3,.15,1.12,metal]]){
      mesh(p,new THREE.CylinderGeometry(radius,radius,h*length,24),mat,[0,y*length,0]);
     }
     const coil=[];
     for(let i=0;i<=144;i++)coil.push(new THREE.Vector3(.39*Math.cos(i*Math.PI/12),length*(-.42+1.31*i/144),.39*Math.sin(i*Math.PI/12)));
     mesh(p,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil),144,.075,8),sport?color:metal,[0,0,0]);
     disc(p,.24,.42,.02,metal,0,-1.1*length);disc(p,.12,.45,.02,dark,0,-1.1*length);
    }else if(slot==='rallyTyres'){
     disc(p,1.53,1,0,dark);disc(p,1.08,1.02,0,metal);disc(p,.95,1.05,0,dark);
     radial(7,(c,s,a)=>box(p,[.85,.16,.13],[.59*c,.59*s,.55],metal).rotation.z=a);
     disc(p,.32,.24,.55,metal);disc(p,.18,.26,.55,color);
     if(sport)radial(28,(c,s,a,i)=>box(p,[.21,.24,1.07],[1.52*c,1.52*s,0],dark).rotation.set(i%2?.18:-.18,0,a,'ZXY'));
     mesh(p,new THREE.TorusGeometry(1.22,.035,8,48),color,[0,0,.51]);
    }else if(slot==='brakes'||slot==='flywheel'){
     const brake=slot==='brakes';
     disc(p,1.05,.23,0,metal);disc(p,.5,.32,0,dark);disc(p,.27,.36,0,metal);
     radial(6,(c,s)=>disc(p,.06,.37,0,metal,.39*c,.39*s));
     if(sport)radial(brake?22:9,(c,s)=>disc(p,brake?.047:.16,.24,0,dark,.8*c,.8*s));
     if(brake)box(p,[.47,1.04,.5],[.9,0,0],color);
     else radial(36,(c,s,a)=>box(p,[.18,.11,.2],[1.06*c,1.06*s,0],sport?gold:dark).rotation.z=a);
    }else if(slot==='diff'){
     disc(p,.9,1,0,dark);disc(p,.78,1.1,0,metal);
     box(p,[3,.45,.48],[0,0,0],metal);gear(p,0,0,.65,.55,sport?gold:dark);
     for(const x of [-1.28,1.28])box(p,[.26,.83,.83],[x,0,0],color);
    }else{
     box(p,[2.9,1.45,.68],[0,0,0],color);
     const r=sport?(slot==='gears'?.77:.48):.63;
     gear(p,-.66,0,.49,r,metal);gear(p,.71,0,.49,1.25-r,sport?gold:metal);
     for(const y of [-.76,.76])box(p,[3,.12,.91],[0,y,0],metal);
    }
   }
  }
  let focus='';
  function servicePose(g,progress){
   const axle=service[g.userData.slot];
   g.position.z=(axle===5?3.6:7.6)*Math.min(1,progress*1.5);
   g.position.y=(axle===5?.8:1.6)*Math.max(0,progress*1.5-.5);
   g.rotation.y=-progress*.36;
   // Rotate around the part, not the origin of the car.
   const center=g.children[0].position;
   g.position.x=center.x*(1-Math.cos(g.rotation.y))-center.z*Math.sin(g.rotation.y);
   g.position.z+=center.z*(1-Math.cos(g.rotation.y))+center.x*Math.sin(g.rotation.y);
  }
  let opened=false,frame=0,start=0,opening=0,changes=[],dead=false;
  const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ease=t=>t*t*(3-2*t);
  function settle(){
   for(const [id,g]of Object.entries(groups)){
    g.position.set(0,0,0);g.rotation.y=0;
    const slot=g.userData.slot;
    g.visible=states[slot]===id && (!(slot in service)||slot===focus);
   }
   if(wheel)wheel.visible=!(opened&&service[focus]===5);
   if(strut)strut.visible=!(opened&&focus.endsWith('Suspension'));
   changes=[];
  }
  function tick(now){
   frame=0;if(dead)return;
   const t=Math.min(1,Math.max(0,now-start)/(changes.length?2600:1100)),q=ease(Math.min(1,t*2));
   hood.rotation.z=opening+(1.57-opening)*q;
   for(const {old,next,slot}of changes){
    if(slot in service){
     old.visible=next.visible=false;
     if(slot!==focus)continue;
     const active=t<.5?old:next;
     active.visible=true;
     servicePose(active,ease(Math.min(1,Math.min(t,1-t)*2.7)));
     active.position.y+=3*ease(Math.max(0,1-Math.abs(t-.5)*10));
     continue;
    }
    const out=ease(Math.min(1,t*2)),enter=ease(Math.max(0,t*2-1)),axis=slot==='exhaust'?'x':'y',distance=slot==='exhaust'?-11:6;
    old.position[axis]=distance*out;old.visible=t<.5;
    next.visible=t>=.5;next.position[axis]=distance*(1-enter);
   }
   redraw();if(t<1&&opened)frame=requestAnimationFrame(tick);else{settle();redraw();}
  }
  function animate(){cancelAnimationFrame(frame);start=performance.now();opening=hood.rotation.z;if(reduced()){hood.rotation.z=1.57;settle();redraw();}else frame=requestAnimationFrame(tick);}
  settle();
  return {
   focus(slot){
    cancelAnimationFrame(frame);frame=0;focus=slot||'';settle();hood.rotation.z=1.57;
    return service[focus];
   },
   open(value){if(opened===value)return;opened=value;root.visible=value;body.visible=!value;stripe.visible=!value;for(const p of originalExhaust)p.visible=!value;
    if(!value)focus='';if(value){hood.rotation.z=0;animate();}else{cancelAnimationFrame(frame);frame=0;settle();}redraw();},
   clonePart(id){const p=groups[id]?.clone(true);if(p){p.visible=true;p.rotation.y=0;p.position.set(0,0,0);}return p;},
   set(loadout,instant=false){
    if(!instant&&!Object.keys(states).some(k=>loadout[k]&&states[k]!==loadout[k]))return;
    cancelAnimationFrame(frame);frame=0;settle();hood.rotation.z=1.57;for(const slot of Object.keys(states)){const id=loadout[slot];if(groups[id]&&groups[id].userData.slot===slot&&states[slot]!==id){changes.push({old:groups[states[slot]],next:groups[id],slot});states[slot]=id;}}
    if(opened&&changes.length&&!instant)animate();else{settle();redraw();}},
   paint(color,color2){paint.color.set(color);accent.color.set(color2);},
   dispose(){dead=true;cancelAnimationFrame(frame);resources.forEach(r=>r.dispose());model.remove(root);}
  };
 };
})();
