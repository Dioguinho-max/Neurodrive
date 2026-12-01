/* Experimental adapter: never imported by the production game or server. */
(function(root){
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function createSafetyCarTest(api,track,{laps=10,difficulty='normal'}={}){
    const race=api.createNeuroRace(track,difficulty,{online:true,humans:[1],laps,weather:'dry'});
    let phase='green',ticks=0,activeTicks=0,order=[],pickup=0,returnAt=0,greenAt=0,wantsReturn=false,route=[],routeIndex=0;
    const events=[],sc={...race.cars[0],id:7,name:'SAFETY CAR',player:false,done:false,pitExit:false,pitState:null,progress:0,speed:0,gear:2,rpm:2200,skin:{color:'#ffbe45',accent:'#152633'},visible:false};
    function log(message){events.push({time:race.elapsed,message});if(events.length>30)events.shift();}
    function inputFor(car,targetSpeed){
      const nearest=track.nearest(car.x,car.y),aim=track.pointAt(nearest.progress+32+Math.abs(car.speed)*13);
      const error=wrap(Math.atan2(aim.y-car.y,aim.x-car.x)-car.angle);
      const throttle=clamp((targetSpeed-car.speed)*2.5,0,1),braking=clamp((car.speed-targetSpeed)*3,0,1);
      return {steering:clamp(error*2.3,-1,1),throttle,braking,noReverse:true};
    }
    function eligible(){return race.standings().filter(c=>!c.done&&!c.disconnected&&!c.pitState&&!c.pitExit);}
    function deploy(){
      if(phase!=='green'||race.phase!=='racing'||eligible().length<2)return false;
      const leader=eligible()[0];if(leader.progress>track.length*(race.laps-1))return false;
      order=eligible().map(c=>c.id);activeTicks=0;wantsReturn=false;
      pickup=Math.floor(leader.progress/track.length)*track.length+track.pit.exit;
      if(pickup<leader.progress+250)pickup+=track.length;
      route=track.pit.route(0);routeIndex=1;
      Object.assign(sc,route[0],{angle:track.pointAt(track.pit.garage(0).distance).angle,progress:pickup-(track.pit.exit-track.pit.garage(0).distance),speed:0,visible:true});
      phase='deploying';log('Safety Car acionado. Piloto autom\u00e1tico de teste: sem ultrapassagens.');return true;
    }
    function recall(){if(!['forming','pacing'].includes(phase))return false;wantsReturn=true;log('Recolhimento solicitado; aguardando a fila se reunir.');return true;}
    function packed(){const cars=order.map(id=>race.cars.find(c=>c.id===id)).filter(Boolean);return cars.length>0&&cars.every((c,i)=>{const ahead=i?cars[i-1]:sc;return ahead.progress-c.progress>=17&&ahead.progress-c.progress<85;});}
    function moveSC(){
      if(phase==='deploying'){
        let remaining=track.pit.limit;sc.speed=remaining;
        while(remaining>0&&routeIndex<route.length){const next=route[routeIndex],dx=next.x-sc.x,dy=next.y-sc.y,d=Math.hypot(dx,dy),step=Math.min(d,remaining);if(d>.001){sc.x+=dx/d*step;sc.y+=dy/d*step;sc.angle=wrap(sc.angle+clamp(wrap(Math.atan2(dy,dx)-sc.angle),-.06,.06));}remaining-=step;if(d<=step+.001)routeIndex++;}
        if(routeIndex===route.length){sc.progress=pickup;phase='pickup';sc.speed=0;Object.assign(sc,track.pointAt(pickup,24));log('Safety Car aguardando o l\u00edder na sa\u00edda dos boxes.');}
        return;
      }
      const leader=race.cars.find(c=>c.id===order[0]);
      if(phase==='pickup'){
        if(!leader)return;
        if(pickup-leader.progress<180){phase='forming';sc.speed=80/54;Object.assign(sc,track.pointAt(sc.progress));log('Pelot\u00e3o em forma\u00e7\u00e3o.');}
        return;
      }
      if(['forming','pacing','returning'].includes(phase)){
        sc.speed=80/54;sc.progress+=sc.speed;Object.assign(sc,track.pointAt(sc.progress));
        if(phase==='forming'&&packed()){phase='pacing';log('Fila formada. Limite de ritmo: 80 km/h.');}
        if(wantsReturn&&activeTicks>=1200&&packed()&&phase==='pacing'){
          returnAt=Math.ceil((sc.progress+100-track.pit.entry)/track.length)*track.length+track.pit.entry;
          phase='returning';log('Safety Car entra nesta volta.');
        }
        if(phase==='returning'&&sc.progress>=returnAt){phase='restart';greenAt=Math.ceil((sc.progress+10)/track.length)*track.length;log('Safety Car nos boxes. Aguarde a linha para acelerar.');}
      }else if(phase==='restart'){
        if(!sc.visible)return;
        sc.speed=track.pit.limit;sc.progress+=sc.speed;
        const d=sc.progress-returnAt,t=clamp(d/(track.pit.entryEnd-track.pit.entry),0,1),smooth=t*t*(3-2*t);
        Object.assign(sc,track.pointAt(sc.progress,(track.halfWidth+72)*smooth));
        if(d>track.pit.garage(0).distance-track.pit.entry){sc.speed=0;sc.visible=false;}
      }
    }
    function step(playerInput={},autoPlayer=false){
      ticks++;
      if(race.phase==='finished'){phase='finished';sc.visible=false;return;}
      const commands={1:autoPlayer?inputFor(race.cars[0],140/54):playerInput};
      const saved=race.cars.map(c=>c.player);
      if(phase!=='green'){
        activeTicks++;
        order=order.filter(id=>{const c=race.cars.find(c=>c.id===id);return c&&!c.done&&!c.disconnected&&!c.pitState;});
        for(const c of eligible())if(!order.includes(c.id))order.push(c.id);
        moveSC();
        for(let i=0;i<order.length;i++){
          const car=race.cars.find(c=>c.id===order[i]);if(!car)continue;
          const ahead=i?race.cars.find(c=>c.id===order[i-1]):['forming','pacing','returning'].includes(phase)?sc:null;
          let target=phase==='restart'?80/54:110/54;
          if(ahead){const gap=ahead.progress-car.progress;target=Math.min(120/54,Math.max(0,ahead.speed+(gap-42)*.035),Math.sqrt(Math.max(0,gap-20)*.05));}
          if(!i&&['deploying','pickup'].includes(phase))target=Math.min(target,Math.sqrt(Math.max(0,pickup-car.progress-130)*.025));
          commands[car.id]=inputFor(car,target);car.player=true;
        }
      }
      try{race.step(commands);}finally{race.cars.forEach((car,i)=>car.player=saved[i]);}
      if(phase==='restart'){
        const leader=race.cars.find(c=>c.id===order[0]);
        if(leader&&leader.progress>=greenAt&&!sc.visible){phase='green';wantsReturn=false;log('BANDEIRA VERDE! Corrida liberada.');}
      }
    }
    return {race,sc,events,step,deploy,recall,inputFor,get phase(){return phase;},get order(){return order.slice();},get packed(){return packed();},get activeSeconds(){return activeTicks/60;}};
  }
  root.createSafetyCarTest=createSafetyCarTest;
})(typeof window==='undefined'?globalThis:window);
