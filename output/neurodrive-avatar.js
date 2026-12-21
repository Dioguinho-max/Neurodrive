// One head model shared by the career editor and the awards ceremony.
(() => {
  // Bevel a box while keeping broad, flat faces and crisp printed graphics.
  window.neuroDriverBlock=(T,w,h,d,r=.06)=>{
    const geo=new T.BoxGeometry(w,h,d,3,3,3);
    const p=geo.attributes.position, n=geo.attributes.normal;
    const half=new T.Vector3(w,h,d).multiplyScalar(.5);
    const inner=half.clone().subScalar(r),low=inner.clone().negate();
    const v=new T.Vector3(),core=new T.Vector3();
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      for(const k of ['x','y','z']) if(Math.abs(v[k])<half[k]*.8)v[k]=Math.sign(v[k])*inner[k];
      core.copy(v).clamp(low,inner);
      v.sub(core).normalize();
      n.setXYZ(i,v.x,v.y,v.z);
      v.multiplyScalar(r).add(core);
      p.setXYZ(i,v.x,v.y,v.z);
    }
    return geo;
  };
  window.neuroDriverBody=(T,body,suit,dark,white)=>{
    const block=(parent,material,x,y,z,w,h,d,r)=>{
      const m=new T.Mesh(window.neuroDriverBlock(T,w,h,d,r),material);
      parent.add(m);m.position.set(x,y,z);return m;
    };
    const torso=block(body,suit,0,2.39,0,1.4,1.52,.88,.09);
    torso.name='driver-jacket';
    const pos=torso.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)*(.925+.095*pos.getY(i)));
    block(body,dark,0,1.62,0,1.25,.22,.87);
    block(body,white,0,1.77,0,1.21,.06,.87,.02);
    block(body,white,0,1.62,.44,.25,.12,.04,.015);
    block(body,dark,0,3.16,0,.67,.21,.65);
    const legs=[];
    for(const side of [-1,1]){
      const x=side*.326;
      block(body,dark,side*.5,2.45,.442,.10,1.23,.025,.01).rotation.z=-side*.08;
      block(body,white,side*.29,2.89,.449,.3,.07,.03,.01);
      const leg=new T.Group();leg.position.y=1.57;body.add(leg);legs.push(leg);
      block(leg,suit,x,-.64,0,.607,1.34,.72);
      block(leg,dark,x,-.74,.335,.48,.28,.11,.045);
      block(leg,white,x,-1.12,0,.61,.09,.735,.02);
      block(leg,dark,x,-1.375,.113,.628,.39,.96,.07);
      block(leg,white,x,-1.4,.586,.47,.064,.03,.01);
    }
    return legs;
  };
  window.neuroDriverHead = (T, parent, look) => {
    const materials = new Map();
    const paint = color => {
      if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.68}));
      return materials.get(color);
    };
    const sphere = new T.SphereGeometry(1,20,14);
    function oval(color,x,y,z,w,h,d,tilt=0){
      const m=new T.Mesh(sphere,paint(color));
      m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;parent.add(m);return m;
    }
    const skin=look.skinTone||'#bd805e', hair=look.hairColor||'#311d1b';
    const cut=look.haircut||'sweep';
    // Taper a single continuous surface from the cheeks to the chin.
    const face=oval(skin,0,0,0,.51,.61,.49);
    face.geometry=new T.SphereGeometry(1,32,24);
    const vertices=face.geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const y=vertices.getY(i), jaw=Math.max(0,-y);
      vertices.setX(i,vertices.getX(i)*(1-.15*jaw*jaw));
      vertices.setZ(i,vertices.getZ(i)+.085*jaw*jaw);
    }
    face.geometry.computeVertexNormals();
    oval(skin,0,-.125,.464,.063,.068,.059);
    for(const sign of [-1,1]){
      oval(skin,sign*.49,-.067,0,.085,.132,.08);
      oval('#faf4eb',sign*.188,.003,.449,.085,.095,.036);
      oval(look.eyes||'#61371d',sign*.184,.002,.48,.059,.076,.024);
      oval('#131526',sign*.184,.002,.497,.038,.055,.014);
      oval('#ffffff',sign*.184-.014,.03,.509,.014,.015,.008);
      oval(hair,sign*.188,.142,.448,.113,.026,.017,-sign*.12);
      oval('#613233',sign*.059,-.266,.457,.065,.015,.014,sign*.26);
    }
    if(cut==='bare')return;
    oval(hair,0,.077,-.16,.545,.59,.418);
    oval(hair,0,.38,-.032,.524,.32,.508);
    for(const sign of [-1,1]){
      oval(hair,sign*.459,.198,.086,.081,.235,.205,-sign*.25);
      if(cut==='long') oval(hair,sign*.425,-.22,-.19,.148,.59,.31,sign*.14);
    }
    if(cut==='curl'){
      for(let i=0;i<14;i++){
        const a=i*Math.PI/7;
        oval(hair,.436*Math.cos(a),.378+.045*Math.sin(i*4),.379*Math.sin(a),.168,.18,.164);
      }
      for(let i=-1;i<=1;i++)oval(hair,i*.23,.596,.108,.22,.17,.25);
    }else if(cut!=='short'){
      oval(hair,-.14,.424,.347,.406,.146,.194,.32);
      oval(hair,.345,.354,.27,.213,.126,.2,-.7);
    }
  };

  // Closed racing shell, shaped chin guard and curved shield. Front faces +Z.
  window.neuroRaceHelmet=(T,parent,look)=>{
    const base=look.helmet||'#f4faff',accent=look.suit||'#27cb9d';
    const trim='#101d2a',ink='#f7fbff';
    const surface=(color,roughness=.39)=>new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide});
    const rim=surface(trim),paint=surface(base),stripe=surface(accent);
    const shape=[
      [-.59,.36,.38,.07],[-.55,.54,.55,.09],[-.43,.596,.633,.115],
      [-.23,.616,.629,.085],[.03,.619,.631,.01],[.31,.597,.601,-.015],
      [.45,.54,.536,-.027],[.56,.43,.421,-.031],[.64,.287,.273,-.04],[.68,0,0,-.04]
    ];
    function point(y,a,pad){
      const k=Math.max(1,shape.findIndex(row=>row[0]>=y));
      const row=shape[k],prev=shape[k-1],t=(y-prev[0])/(row[0]-prev[0]);
      const at=i=>prev[i]+t*(row[i]-prev[i]);
      const f=v=>Math.sign(v)*Math.pow(Math.abs(v),.82);
      return [(at(1)+pad)*f(Math.sin(a)),y,at(3)+(at(2)+pad)*f(Math.cos(a))];
    }
    function patch(mat,left,right,bottom,top,pad=0,cols=36,rows=8){
      const pos=[],uv=[],idx=[];
      for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
        const u=j/cols,v=i/rows,a=left+(right-left)*u;
        const low=typeof bottom==='function'?bottom(u):bottom;
        const high=typeof top==='function'?top(u):top;
        pos.push(...point(low+(high-low)*v,a,pad));uv.push(u,v);
        if(i&&j){const k=i*(cols+1)+j;idx.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
      const part=new T.Mesh(geo,mat);parent.add(part);return part;
    }
    function decal(text,from,to,y,height){
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
      const ctx=canvas.getContext?.('2d');
      const mat=new T.MeshBasicMaterial({color:trim,side:T.DoubleSide});
      if(ctx){
        ctx.fillStyle=trim;ctx.fillRect(0,0,512,128);
        ctx.fillStyle=ink;ctx.font='italic 900 106px sans-serif';ctx.textAlign='center';
        ctx.fillText(text,256,102,472);
        mat.map=new T.CanvasTexture(canvas);mat.map.colorSpace=T.SRGBColorSpace;mat.color.set(ink);
      }
      patch(mat,from,to,y,y+height,.036).name='helmet-'+text;
    }
    const pi=Math.PI;
    patch(paint,-pi,pi,-.59,.68,0,48,32).name='race-shell';
    patch(rim,-pi,pi,-.592,-.521,.009);
    const bolt=look.graphic==='bolt',straight=look.graphic==='stripe';
    // A single upper stripe and paired jaw vents frame the visor.
    for(const sign of [-1,1]){
      const line=u=>straight?-.32:bolt?-.41+.74*u-.35*(u>.43?1:0):-.48+.59*u;
      patch(stripe,sign*.31,sign*pi,line,u=>line(u)+.142,.012);
      patch(rim,sign*.31,sign*pi,u=>line(u)+.155,u=>line(u)+.188,.014);
      for(let j=0;j<3;j++)patch(rim,sign*.18,sign*.42,-.454+j*.053,-.425+j*.053,.024,6,1);
      const pivot=new T.Mesh(new T.CylinderGeometry(.092,.092,.064,12),rim);
      pivot.rotation.z=pi/2;pivot.position.set(.619*sign,.06,.135);parent.add(pivot);
      const pin=new T.Mesh(new T.CylinderGeometry(.045,.045,.07,10),stripe);
      pin.rotation.copy(pivot.rotation);pin.position.copy(pivot.position);parent.add(pin);
      const number=String(look.number||'01');
      decal(number,sign*1.92-.318,sign*1.92+.318,-.076,.32);
    }
    patch(stripe,-.16,.16,.435,.68,.008,8,12);
    const lower=u=>-.211+.17*Math.pow(2*u-1,4);
    patch(rim,-1.29,1.29,lower,.277,.031);
    patch(surface(look.visor||'#10263e',.13),-1.215,1.215,u=>lower(u)+.04,.24,.045);
    patch(surface('#7397aa'),-1.09,.87,.181,.207,.053,24,1);
    decal(look.sponsorName||'NEURO DRIVE',-.96,.96,.283,.148);
    decal(String(look.number||'01'),-.148,.148,-.467,.202);
    decal(look.sponsorName||'NEURO DRIVE',pi-.89,pi+.89,.185,.175);
  };
  // Render on demand, without a second animation loop during gameplay.
  let viewer, unavailable=false;
  window.previewNeuroDriver = look => {
    if(!window.THREE||unavailable)return;
    const T=window.THREE, get=id=>document.getElementById('driver-'+id);
    if(!viewer){
      const canvas=get('model');
      if(!canvas)return;
      let renderer;
      try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});}
      catch{unavailable=true;return;}
      renderer.setSize(480,600,false);
      if(T.SRGBColorSpace)renderer.outputColorSpace=T.SRGBColorSpace;
      const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2.5,-2.5,.1,30);
      scene.add(new T.HemisphereLight(0xfffaff,0xb6d2ef,1.65));
      for(const [x,y,z,color] of [[4,6,5,0xffeddb],[-3,3,-4,0x6bf8dc]]){
        const light=new T.DirectionalLight(color,2);light.position.set(x,y,z);scene.add(light);
      }
      let model, key, angle=-.35, close=false;
      const render=()=>{
        model.rotation.y=angle;
        camera.position.set(0,close?3.69:2.3,9);
        camera.zoom=close?2.35:1;camera.updateProjectionMatrix();
        renderer.render(scene,camera);
      };
      const rotate=delta=>{angle+=delta;render();};
      get('left').onclick=()=>rotate(-.55);
      get('right').onclick=()=>rotate(.55);
      get('zoom').onclick=()=>{close=!close;get('zoom').setAttribute('aria-pressed',String(close));render();};
      let drag=null;
      canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId);};
      canvas.onpointermove=e=>{if(drag!==null){rotate((e.clientX-drag)*.021);drag=e.clientX;}};
      canvas.onlostpointercapture=()=>{drag=null;};
      canvas.hidden=false;
      get('portrait').querySelector('svg').style.display='none';
      get('turn').hidden=false;
      viewer=s=>{
        const next=JSON.stringify([s.skinTone,s.eyes,s.hairColor,s.haircut,s.suit,s.number,s.helmet,s.visor,s.wear,s.graphic,s.sponsorName]);
        if(key===next)return;
        key=next;
        if(model){
          scene.remove(model);
          const resources=new Set();
          model.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material);if(o.material.map)resources.add(o.material.map);}});
          resources.forEach(r=>r.dispose());
        }
        model=new T.Group();scene.add(model);
        const suit=new T.MeshStandardMaterial({color:s.suit}), dark=new T.MeshStandardMaterial({color:'#112333'}), white=new T.MeshStandardMaterial({color:'#ffffff'});
        function piece(g,m,x,y,z,scale=[1,1,1]){
          const obj=new T.Mesh(g,m);obj.position.set(x,y,z);obj.scale.set(...scale);model.add(obj);return obj;
        }
        window.neuroDriverBody(T,model,suit,dark,white);
        for(const side of [-1,1]){
          const part=(mat,x,y,z,w,h,d,r=.06)=>piece(window.neuroDriverBlock(T,w,h,d,r),mat,side*x,y,z);
          part(suit,.908,2.69,0,.445,.87,.71,.105).rotation.z=side*.12;
          part(white,.91,2.68,0,.454,.105,.716,.025).rotation.z=side*.12;
          part(dark,.95,2.24,0,.4,.19,.56);
          part(suit,.95,1.99,.064,.42,.53,.59).rotation.x=-.22;
          part(dark,.95,1.77,.125,.43,.15,.58,.04);
          part(dark,.95,1.51,.193,.42,.45,.53,.10);
          part(white,.95,1.56,.453,.26,.075,.035,.012);
          part(dark,.777,1.56,.335,.17,.24,.21);
        }
        const bib=document.createElement('canvas');bib.width=256;bib.height=128;
        const ctx=bib.getContext('2d');ctx.fillStyle='#112333';ctx.fillRect(0,0,256,128);
        ctx.textAlign='center';ctx.fillStyle='white';ctx.font='900 86px sans-serif';ctx.fillText(s.number,128,82);
        ctx.fillStyle='#8affc8';ctx.font='bold 25px sans-serif';ctx.fillText(s.sponsorName||'NEURO DRIVE',128,114,238);
        piece(new T.PlaneGeometry(.85,.55),new T.MeshBasicMaterial({map:new T.CanvasTexture(bib)}),0,2.41,.452);
        const head=new T.Group();head.position.y=3.86;model.add(head);
        if(s.wear==='helmet')window.neuroRaceHelmet(T,head,s);
        else window.neuroDriverHead(T,head,s);
        render();
      };
    }
    viewer(look);
  };
})();
