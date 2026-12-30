(() => {
  const config = { id:'rally', theme:'rally', name:'Trilha da Mata Alta', width:41, controls:[
    [-3100,-3600],[-2200,-3600],[-1450,-3250],[-750,-3530],[120,-3650],[650,-3250],
    [1450,-3400],[2400,-3700],[3150,-3500],[3650,-2900],[3600,-2380],[3200,-2160],
    [2660,-2500],[2220,-2460],[1800,-2020],[900,-2200],[420,-2640],[-150,-2460],
    [-820,-2050],[-1560,-2450],[-2280,-2360],[-2650,-1930],[-2400,-1550],[-1750,-1600],
    [-1130,-1280],[-850,-700],[-300,-610],[280,-1200],[1060,-1150],[1700,-730],
    [2450,-1290],[3220,-1050],[3650,-530],[3410,180],[2840,290],[2300,-150],
    [1720,120],[1250,740],[630,420],[150,50],[-620,450],[-1350,160],
    [-1830,-630],[-2520,-580],[-2870,10],[-2450,690],[-1840,860],[-1240,1410],
    [-400,1230],[270,1530],[1000,1360],[1530,1730],[2060,1290],[2880,1100],
    [3590,1600],[3690,2390],[3180,3180],[2550,3050],[1980,2400],[1210,2710],
    [580,3380],[-180,3300],[-850,2570],[-1670,2620],[-2370,1980],[-3160,2350],
    [-3790,2030],[-3650,1200],[-3980,420],[-3640,-440],[-3830,-1140],[-3370,-1910],
    [-3790,-2630],[-3700,-3350]
  ].map(([x,y])=>[x*.75,y*.75])};
  // Distâncias ao longo da especial, com aproximação e pouso em terra firme.
  const crests=[3750,10725,15975,19775,28525,32100,39350];
  function relief(pointAt){
    const hills=crests.map(s=>pointAt(s));
    return (x,y)=>{
      for(const p of hills){
        const d2=(x-p.x)**2+(y-p.y)**2;
        if(d2<100**2) return 4.6*(1+Math.cos(Math.PI*Math.sqrt(d2)/100));
      }
      return 0;
    };
  }

  // Unidades do mapa: 4 por metro, simulação em passos de 1/60 s.
  function vertical(track,car){
    const r=car.rally, ground=track.heightAt(car.x,car.y);
    const rise=ground-(r.ground??ground);
    r.ground=ground;
    // Três passos até o fim do curso, depois retorno amortecido sem rebote.
    if(r.landingTicks>0){
      const tick=++r.landingTicks;
      r.compression=r.landingForce*(tick/3)*Math.exp(1-tick/3);
      if(tick>=26) r.compression=r.landingTicks=r.landingForce=0;
    }
    const gravity=9.81*4/3600;
    const velocity=r.vy-gravity;
    const gap=r.air+velocity-rise;
    if(gap>0 && (r.air>0 || (car.speed>1 && crests.some(s=>Math.abs((car.progress%track.length)-s)<75)))){
      r.compression=r.landingTicks=r.landingForce=0;
      r.vy=velocity;
      r.air=gap;
      r.pitch=Math.atan2(velocity,Math.max(1,car.speed));
    }else{
      if(r.air>0){
        const impact=Math.max(0,rise-velocity);
        r.landingForce=Math.min(r.suspension ? .82 : .72,impact*1.65);
        r.landingTicks=1;
        r.compression=r.landingForce*Math.exp(2/3)/3;
        // O curso visual da suspensão não altera a perda de velocidade.
        car.speed*=1-Math.min(.45,impact*.85)*(r.suspension ? .04 : .18);
      }
      r.air=0;
      r.vy=rise;
    }
  }
  const cache = new WeakMap();
  function course(track) {
    if (cache.has(track)) return cache.get(track);
    const mud=[], crowds=[];
    for(let i=0;i<24;i++){
      const start=track.length*(i+.45+.16*Math.sin(i*7))/24;
      mud.push({start,end:start+235+(i%4)*40,side:i%2?1:-1});
      const s=start+620, lane=(track.widthAt(s)+12)*(i%3?1:-1);
      crowds.push(Array.from({length:6},(_,j)=>track.pointAt(s+j*9,lane)));
    }
    const data={mud,crowds};
    cache.set(track,data);
    return data;
  }

  function installed(tuning){
    return {suspension:tuning?.rallySuspension==='rally-suspension',
      tyres:tuning?.rallyTyres==='rally-tyres',short:tuning?.rallyGears==='rally-short'};
  }
  function setup({suspension=false, tyres=false, short=false}={}) {
    return {suspension,tyres,short,air:0,vy:0,compression:0,landingTicks:0,landingForce:0,penalty:0,notice:0,surface:'dirt',grip:1};
  }

  // The terrain follows the same water level in physics, AI and rendering.
  const mudLevel=wetness=>Math.max(0,Math.min(1,((wetness||0)-.12)/.65));
  function drive(track,car){
    const r=car.rally, n=track.nearest(car.x,car.y);
    const {mud,crowds}=course(track);
    if(r.air>0) return;
    const wet=car.wetness||0, depth=mudLevel(wet);
    const zone=depth>0 && mud.find(z=>n.progress>=z.start && n.progress<=z.end);
    const lane=(car.y-n.y)*n.tx-(car.x-n.x)*n.ty;
    const bog=zone && n.progress>zone.start+45 && n.progress<zone.end-45 && lane*zone.side>-4;
    r.surface=n.distance>track.widthAt(n.progress)?'grass':bog?'bog':zone?'mud':'dirt';
    r.grip=(r.tyres ? .96 : .84)*(1-.08*wet)*(1-depth*(bog ? .53 : zone ? .28 : 0));
    const resistance=.00032+depth*(bog ? .00193 : zone ? .00093 : 0);
    car.speed*=1-resistance*(r.suspension ? .82 : 1.22)*(r.tyres?1:1.2);
    // Sulcos fixos no terreno: servidor e cliente sentem os mesmos puxões.
    const pull=bog ? depth*(Math.sin(n.progress/20)*.005 + Math.sin(n.progress/9)*.002) : 0;
    r.pull=((r.pull||0)*.82+pull*.18)*Math.min(1,Math.abs(car.speed));
    if(r.notice>0) r.notice--;
    if(n.distance<track.widthAt(n.progress)-2 || !crowds.some(group=>group.some(p=>
      Math.abs(p.x-car.x)<13 &&
      Math.abs((p.x-car.x)*Math.cos(car.angle)+(p.y-car.y)*Math.sin(car.angle))<9.4 &&
      Math.abs((p.y-car.y)*Math.cos(car.angle)-(p.x-car.x)*Math.sin(car.angle))<5.8))) return;
    r.ground=undefined; r.slip=0; r.slipRate=0; r.pull=0;
    r.vy=r.compression=r.landingTicks=r.landingForce=0;
    r.penalty+=15;
    // Em disputa, cumpre a punição no relógio para preservar a ordem de chegada.
    if(r.competitive) car.cooldown=15*60;
    r.notice=210;
    Object.assign(car,track.pointAt(n.progress),{speed:0,steering:0,gear:1,brake:0});
  }
  function steer(track,car,cars,difficulty,qualifying,learnedPace){
    const n=track.nearest(car.x,car.y), s=n.progress;
    const zone=mudLevel(car.wetness)>0 && course(track).mud.find(z=>s>=z.start-105 && s<=z.end-20);
    let lane=zone ? -zone.side*13 : (car.id%2 ? -6 : 6);
    // Deixe passagem mesmo se outro piloto parar no meio da especial.
    if(!qualifying) for(const other of cars){
      if(other===car || other.done || other.cooldown || other.pitState) continue;
      const dx=other.x-n.x,dy=other.y-n.y,along=dx*n.tx+dy*n.ty;
      if(along<0 || along>85) continue;
      const across=dy*n.tx-dx*n.ty;
      if(Math.abs(lane-across)<18) lane=across>=0 ? -18 : 18;
    }
    const target=track.pointAt(s+48+car.speed*9,lane);
    const heading=Math.atan2(target.y-car.y,target.x-car.x)-car.angle;
    const steering=Math.max(-1,Math.min(1,Math.atan2(Math.sin(heading),Math.cos(heading))*2.65));
    const curve=track.pointAt(s+135).angle-Math.atan2(n.ty,n.tx);
    const bend=Math.abs(Math.atan2(Math.sin(curve),Math.cos(curve)));
    const pace=({easy:.84,normal:1.01,hard:1.08}[difficulty]||1.01)*car.driver.pace;
    const cornerSpeed=Math.sqrt(3.1/Math.max(.1,bend))*(learnedPace?.(car,bend) ?? 1);
    let speed=pace*Math.min(195/54,cornerSpeed)*(1-.23*car.wetness);
    // Slow before takeoff. Steering cannot change the heading in midair.
    for(const crest of crests){
      if(s>=crest-285 && s<crest+15){
        speed=Math.min(speed,2.12-.28*car.wetness);
        break;
      }
    }
    const pedal=Math.max(-1,Math.min(1,(speed-car.speed)*5));
    car.activations=[car.inputs,[],[steering,pedal]];
    return [steering,pedal];
  }

  function scenery(T,scene,track){
    let seed=714;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const batches=new Map(), dummy=new T.Object3D();
    const signs=new T.BoxGeometry(), box=new T.BoxGeometry(), pine=new T.ConeGeometry(.5,1,6), leaf=new T.IcosahedronGeometry(.5,0);
    function part(shape,p,h,w,height,d,color,angle=0,tilt=0){
      dummy.position.set(p.x,track.heightAt(p.x,p.y)+h,p.y);
      dummy.rotation.set(0,-angle,tilt,'YXZ');
      dummy.scale.set(w,height,d);
      dummy.updateMatrix();
      if(!batches.has(shape)) batches.set(shape,[]);
      batches.get(shape).push([dummy.matrix.clone(),color]);
    }
    const {crowds,mud}=course(track);
    const shirts=[0xf65d32,0xfed558,0x1dabba,0xf2efe4,0x4865db];
    for(const group of crowds){
      for(const [i,p] of group.entries()){
        const shift=x=>({x:p.x+x*Math.cos(p.angle),y:p.y+x*Math.sin(p.angle)});
        const shirt=shirts[Math.floor(random()*shirts.length)];
        for(const side of [-1,1]){
          part(box,shift(side*.52),1.35,.75,3.5,.95,0x273549,p.angle);
          part(box,shift(side*1.35),i%2?5.45:4,.63,2.4,.75,shirt,p.angle,side*(i%2?-.4:.23));
        }
        part(box,p,4.26,2.13,2.82,1.35,shirt,p.angle);
        part(leaf,p,6.48,1.84,2,1.75,i%3?0xd9976b:0x875138);
        part(box,p,7.25,1.6,.5,1.95,shirt,p.angle);
      }
    }
    for(const s of crests){
      for(const side of [-1,1]){
        const p=track.pointAt(s-165,side*(track.widthAt(s-165)+4));
        part(box,p,3,.6,8,.6,0xeeeeee,p.angle);
        part(box,p,7,1,5,5,0xffcf36,p.angle);
        part(box,p,7,1.1,1,3,0x241f18,p.angle);
        part(box,p,7.65,1.1,.7,1.4,0x241f18,p.angle);
      }
    }
    for(const z of mud){
      for(const side of [-1,1]){
        const p=track.pointAt(z.start-80,side*(track.widthAt(z.start-80)+3));
        part(signs,p,3,.7,8,.7,0xf7f1df,p.angle);
        part(signs,p,7,1,4,5,side===z.side?0xff6229:0xffd946,p.angle);
      }
    }
    for(let i=0;i<track.points.length;i+=2){
      for(const side of [-1,1]){
        if(side===1 && track.segments[i].start<track.pit.exit+60) continue;
        const p=track.offset(i,side*(track.widthAt(track.segments[i].start)+25+random()*185));
        if(track.nearest(p.x,p.y).distance<track.halfWidth+22)continue;
        const h=20+random()*38;
        part(box,p,h*.21,3,h*.5,3,0x634533);
        if(random()<.54){
          part(pine,p,h*.63,h*.56,h*.87,h*.56,random()<.5?0x224e37:0x346343);
          part(pine,p,h*.85,h*.38,h*.62,h*.38,0x41804a);
        }else part(leaf,p,h*.69,h*.69,h*.84,h*.7,random()<.5?0x47762d:0x709339,random()*6);
        const bush=track.offset(i,side*(track.widthAt(track.segments[i].start)+4+random()*24));
        if(crowds.some(g=>Math.hypot(g[2].x-bush.x,g[2].y-bush.y)<44))continue;
        part(leaf,bush,1,6+random()*8,3+random()*6,8,random()<.2?0x847964:0x7b963a);
        part(pine,bush,2,3,5,3,0xb5ba56,p.angle,.43);
      }
    }
    for(const [shape,parts] of batches){
      const mesh=new T.InstancedMesh(shape,new T.MeshLambertMaterial(),parts.length);
      parts.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,new T.Color(color));
      });
      if(shape===signs){mesh.name="rally-mud-signs";mesh.visible=false;}
      scene.add(mesh);
    }
  }
  window.NeuroRally={mudLevel,installed,steer,crests,relief,vertical,scenery,config,course,setup,drive};
})();
