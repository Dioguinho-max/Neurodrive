(() => {
  const button = document.getElementById('drive-lights');
  let driver, level = 0;
  function set(value) {
    level = value;
    if (driver) driver.lights = level;
    button.dataset.level = level;
    const labels = document.documentElement.lang.startsWith('en')
      ? ['Lights off','Position lights','Low beam','High beam']
      : ['Faróis apagados','Luzes de posição','Farol baixo','Farol alto'];
    button.title = labels[level] + ' · L';
    button.setAttribute('aria-label', button.title);
  }
  window.NeuroLights = {
    start(car) { driver = car; set(car.night ? 2 : 0); },
    sync(car){if(car===driver&&car.lights!==level)set(car.lights);},
    get value() { return level; }
  };
  if (button) {
    set(0);
    button.onclick = () => set((level + 1) % 4);
    window.addEventListener('neurodrive:language',()=>set(level));
    window.addEventListener('keydown', e => {
      if (!['KeyL','Digit1','Digit2','Digit3','Digit0'].includes(e.code) || e.repeat || e.ctrlKey || e.altKey || e.metaKey ||
          document.querySelector('dialog[open]') || e.target.matches?.('input,textarea,select')) return;
      if(e.code==='KeyL')button.click();else set(Number(e.code.slice(-1)));
    });
  }

  window.createNeuroLighting = (T, scene, track, sky, sun, textures) => {
    const daySun = sun.color.clone(), nightSky = new T.Color('#081534');
    const beam = new T.SpotLight('#fff4dd', 0, 180, .48, .7, 1);
    // Keep the light count stable so Three.js can reuse the track shaders.
    scene.add(beam,beam.target);
    let poles;
    function streetLights() {
      const group = new T.Group(), count = Math.ceil(track.length / 145);
      const posts = new T.InstancedMesh(new T.BoxGeometry(.65,32,.65),new T.MeshStandardMaterial({color:'#67829a'}),count);
      const lamps = new T.InstancedMesh(new T.BoxGeometry(4,.85,2),new T.MeshBasicMaterial({color:'#fff0c4'}),count);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createRadialGradient(64,64,0,64,64,64);
      gradient.addColorStop(0,'#ffe6ac'); gradient.addColorStop(1,'#ffe6ac00');
      ctx.fillStyle = gradient; ctx.fillRect(0,0,128,128);
      const texture = new T.CanvasTexture(canvas); textures.push(texture);
      const pools = new T.InstancedMesh(new T.PlaneGeometry(145,110),
        new T.MeshBasicMaterial({map:texture,transparent:true,opacity:.17,blending:T.AdditiveBlending,depthWrite:false}),count);
      const obj = new T.Object3D();
      for(let i=0;i<count;i++){
        const d = i * track.length / count, side = i%2 ? 1 : -1;
        const p = track.pointAt(d,side*((track.widthAt?.(d)??track.halfWidth)+12));
        const h = track.heightAt(p.x,p.y);
        obj.rotation.set(0,-p.angle,0);obj.position.set(p.x,h+16,p.y);obj.updateMatrix();posts.setMatrixAt(i,obj.matrix);
        obj.position.y=h+32;obj.updateMatrix();lamps.setMatrixAt(i,obj.matrix);
        const road=track.pointAt(d,side*(track.widthAt?.(d)??track.halfWidth)*.48);
        obj.position.set(road.x,track.heightAt(road.x,road.y)+.36,road.y);
        obj.rotation.set(-Math.PI/2,-road.angle,0,'YXZ');obj.updateMatrix();pools.setMatrixAt(i,obj.matrix);
      }
      group.add(posts,lamps,pools);scene.add(group);return group;
    }
    const dusk=new T.Color('#ef9057'), blue=new T.Color('#b5ceff'), moon=new T.Color('#c3d8ff');
    return (car, night, wet) => {
      const light=car.darkness??(night?1:0);
      if(light>0&&!poles)poles=streetLights();
      if(poles){
        poles.visible=light>0;
        poles.children[2].material.opacity=(.16+wet*.06)*light;
      }
      sky.intensity=2.4-1.38*light;
      sky.color.set('#eef8ff').lerp(blue,light);
      sun.color.copy(daySun).lerp(moon,light);
      sun.intensity+=(.74-sun.intensity)*light;
      if(light>0)scene.background.lerp(dusk,Math.sin(light*Math.PI)**2*.64).lerp(nightSky,light);
      const high=car.lights===3;
      if (!high && car.lights !== 2) {
        beam.intensity = 0;
        return;
      }
      const dx=Math.cos(car.angle),dy=Math.sin(car.angle),reach=high?132:55;
      const x=car.x+dx*reach,y=car.y+dy*reach;
      beam.position.set(car.x+dx*9,track.heightAt(car.x,car.y)+4,car.y+dy*9);
      beam.target.position.set(x,track.heightAt(x,y),y);
      beam.distance=high?285:155;beam.angle=high?.34:.56;
      beam.intensity=(high?3100:1450)*(night?1:.35)*(1-.35*wet);
    };
  };
})();
