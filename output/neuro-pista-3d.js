/* Renderização independente: recebe o estado dos carros sem alterar a simulação.
 * Three.js r160 está em vendor/ para permitir abrir o HTML sem servidor ou internet.
 * Coordenadas: o (x, y) da simulação corresponde a (x, altura, z) no mundo 3D.
 */
(() => {
  'use strict';

  // Render the same timestamped path at any display/network update rate.
  window.createNeuroSafetyMotion=()=>{
    let frames=[],offset=0;
    const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    return (car,time,now,reset=false)=>{
      const last=frames[frames.length-1],clock=now/1000;
      if(!Number.isFinite(time))return {...car};
      if(reset||!last||time<last.time||Math.hypot(car.x-last.car.x,car.y-last.car.y)>80||time!==last.time&&Math.abs(clock-time-offset)>.5){
        frames=[{time,car:{...car}}];offset=clock-time;return {...car};
      }
      if(time!==last.time){offset+=(clock-time-offset)*.02;frames.push({time,car:{...car}});if(frames.length>16)frames.shift();}
      const target=clock-offset-.09;
      while(frames.length>2&&frames[1].time<=target)frames.shift();
      const a=frames[0],b=frames[1]||a,t=Math.max(0,Math.min(1,(target-a.time)/(b.time-a.time||1))),result={...b.car};
      for(const key of ['x','y','speed','rpm','steering'])result[key]=a.car[key]+(b.car[key]-a.car[key])*t;
      result.angle=a.car.angle+wrap(b.car.angle-a.car.angle)*t;
      return result;
    };
  };

  window.createNeuroTrack3D = function createNeuroTrack3D(element, options = {}) {
    const THREE = window.THREE;
    if (!THREE) throw new Error('Three.js não foi carregado.');

    const track = options.track || window.NeuroTrack;
    const canvas = element('track-3d');
    const listeners = [];
    function listen(type, handler, settings) {
      canvas.addEventListener(type, handler, settings);
      listeners.push([type, handler, settings]);
    }
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: options.menuPreview || !['minimal','performance'].includes(options.quality) });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(track.theme === 'urban' ? '#879bac' : track.theme === 'coast' ? '#acdcec' : track.theme === 'desert' ? '#edd0aa' : '#b9d5e6');
    const drivingFog = { near: track.theme === 'urban' ? 3200 : 1700, far: track.theme === 'urban' ? 7200 : 4200 };
    scene.fog = new THREE.Fog(scene.background, drivingFog.near, drivingFog.far);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 5000);
    const skyLight=new THREE.HemisphereLight('#eef8ff','#526845',2.4);scene.add(skyLight);

    const sun = new THREE.DirectionalLight('#fff5dd', 3);
    sun.position.set(-400, 900, 350);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -900, right: 900, top: 800, bottom: -800, near: 1, far: 2000 });
    sun.shadow.bias = -0.001;
    scene.add(sun);
    scene.add(sun.target);

    // Materiais e geometrias compartilhados entre todos os carros.
    const material = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.65, ...extra });
    const textures = [];
    let textureSeed = 1947;
    const random = () => { textureSeed = (Math.imul(textureSeed, 1664525) + 1013904223) >>> 0; return textureSeed / 4294967296; };
    const grain = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < 256 * 256; i++) {
      const shade = track.theme==='rally' ? 113+random()*98+10*Math.sin(i*.016) : 155 + random() * 30;
      grain.set([shade, shade, shade, 255], i * 4);
    }
    const asphaltMap = new THREE.DataTexture(grain, 256, 256);
    asphaltMap.wrapS = asphaltMap.wrapT = THREE.RepeatWrapping;
    asphaltMap.magFilter = THREE.LinearFilter;
    asphaltMap.minFilter = THREE.LinearMipmapLinearFilter;
    asphaltMap.generateMipmaps = true;
    asphaltMap.needsUpdate = true;
    textures.push(asphaltMap);
    const rallyRoad = track.theme === 'rally';
    const asphalt = material(rallyRoad ? '#ffffff' : '#555c65', { vertexColors:rallyRoad, map: asphaltMap, roughness: 0.96 });
    const dryAsphaltColor = asphalt.color.clone(), wetAsphaltColor = asphalt.color.clone().multiplyScalar(.6);
    const updateLighting=window.createNeuroLighting?.(THREE,scene,track,skyLight,sun,textures);
    const pools=window.neuroPuddles?.(track)||[];
    let puddles;
    function showPuddles(wet) {
      if (!pools.length) return;
      if (!puddles && wet>.55) {
        const surface=new THREE.MeshBasicMaterial({color:'#9ebbd1',transparent:true,depthWrite:false,side:THREE.DoubleSide});
        puddles=new THREE.InstancedMesh(new THREE.CircleGeometry(1,18),surface,pools.length);
        const obj=new THREE.Object3D();
        pools.forEach((p,i)=>{
          const h=(d)=>track.heightAt(p.x+d*p.cos,p.y+d*p.sin);
          obj.position.set(p.x,h(0)+.24,p.y);
          obj.rotation.set(-Math.PI/2,-p.angle,Math.atan2(h(20)-h(-20),40),'YZX');
          obj.scale.set(34,13,1);obj.updateMatrix();puddles.setMatrixAt(i,obj.matrix);
        });
        scene.add(puddles);
      }
      if(puddles){puddles.visible=wet>.55;puddles.material.opacity=Math.max(0,wet-.55)*.65;}
    }
    const drySkyColor = scene.background.clone(), rainySkyColor = new THREE.Color('#627789');
    let environmentMap = null;
    function getEnvironment() {
      if (environmentMap) return environmentMap;
      // Céu panorâmico procedural para reflexos da pintura; não exige downloads.
      const data = new Uint8Array(256 * 128 * 4);
      for (let y = 0; y < 128; y++) {
        const top = y / 127;
        for (let x = 0; x < 256; x++) {
          const glow = Math.exp(-((x - 58) ** 2 / 100 + (y - 40) ** 2 / 30));
          const color = top < 0.52 ? [95 + top * 230, 150 + top * 160, 210 + top * 65] : [74, 94, 65];
          data.set([...color.map((channel) => Math.min(255, channel + glow * 110)), 255], (y * 256 + x) * 4);
        }
      }
      environmentMap = new THREE.DataTexture(data, 256, 128);
      environmentMap.mapping = THREE.EquirectangularReflectionMapping;
      environmentMap.colorSpace = THREE.SRGBColorSpace;
      environmentMap.needsUpdate = true;
      textures.push(environmentMap);
      return environmentMap;
    }
    const grassPixels = new Uint8Array(128 * 128 * 4);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const patch = Math.sin(x * Math.PI / 32) * Math.cos(y * Math.PI / 32) * 14 + random() * 23;
      grassPixels.set([100 + patch, 126 + patch, 64 + patch * 0.6, 255], (y * 128 + x) * 4);
    }
    const grassMap = new THREE.DataTexture(grassPixels, 128, 128);
    grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping;
    grassMap.repeat.set(100, 90);
    grassMap.magFilter = THREE.LinearFilter; grassMap.minFilter = THREE.LinearMipmapLinearFilter;
    grassMap.generateMipmaps = true; grassMap.needsUpdate = true; textures.push(grassMap);
    const grass = material(rallyRoad ? '#718848' : '#b5c29a', { map: grassMap, roughness: 1 });
    if(track.theme === 'urban'){grass.color.set('#68737d');grass.map=asphaltMap;sun.color.set('#ffdbb2');}
    if(track.theme === 'coast'){grass.color.set('#dccb92');sun.color.set('#fff2ce');}
    if(track.theme === 'alpine'){grass.color.set('#7d978d');sun.color.set('#e4efff');}
    if(track.theme === 'desert'){grass.color.set('#be885b');sun.color.set('#ffe0b0');}
    const white = material('#eef3f5');
    const red = material('#d26758');
    const rubber = material('#19212c');
    const glass = material('#172d3d', { metalness: 0.55, roughness: 0.12, clearcoat: 1 });
    const bodyMaterials = [material('#53a8da'), material('#f0b65e'), material('#b09bde')];
    const leaderMaterial = material('#48e6a4', { emissive: '#123d2c', emissiveIntensity: 0.25 });
    const crashedMaterial = material('#657078');
    const brakeMaterial = material('#ff2929', { emissive: '#ff1515', emissiveIntensity: 1 });

    const roundedShapes=new Map();
    function addMesh(geometry, surface, parent, position) {
      const mesh = new THREE.Mesh(geometry, surface);
      if (position) mesh.position.set(...position);
      parent.add(mesh);
      return mesh;
    }

    // Two readable faces in one draw: reverse the back UVs, not the lettering.
    function signGeometry(width, height) {
      const plane = new THREE.PlaneGeometry(width, height).toNonIndexed();
      const geometry = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        const source = plane.attributes[name], values = Array.from(source.array);
        const back = values.slice();
        if (name === 'normal') for (let i = 0; i < back.length; i++) back[i] *= -1;
        if (name === 'uv') for (let i = 0; i < back.length; i += 2) back[i] = 1 - back[i];
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(values.concat(back), source.itemSize));
      }
      geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 8, 7, 9, 11, 10]);
      plane.dispose();
      return geometry;
    }

    // Faixas da pista geradas a partir da mesma linha central da fisica.
    const mudBands=[];
    let mudColors,mudSigns,lastMudStep=0;
    function updateMud(wet){
      const step=Math.ceil(window.NeuroRally.mudLevel(wet)*32);
      if(step===lastMudStep)return;
      lastMudStep=step;
      mudSigns.visible=step>0;
      const tone=new THREE.Color();
      for(const {start,dry,soaked} of mudBands){
        tone.lerpColors(dry,soaked,step/32);
        for(let k=start;k<start+6;k++)mudColors.setXYZ(k,tone.r,tone.g,tone.b);
      }
      mudColors.needsUpdate=true;
    }

    let lineColors, lineWeights, lastDryBand=-1;
    function updateLine(amount){
      const band=Math.round((amount||0)*32);
      if(!lineColors || lastDryBand===band)return;
      lastDryBand=band;
      for(let i=0;i<lineWeights.length;i++){
        const shade=1+lineWeights[i]*band*.023;
        lineColors.setXYZ(i,shade,shade,shade);
      }
      lineColors.needsUpdate=true;
    }
    function ribbon(inner, outer, surface, from = 0, count = track.points.length) {
      const vertices = [], uv = [], colors = [];
      for (let step = 0; step < count; step++) {
        const i = (from + step) % track.points.length;
        const next = (i + 1) % track.points.length;
        const s = track.segments[i].start;
        const mud = rallyRoad && window.NeuroRally.course(track).mud.find(z=>s>=z.start && s<=z.end);
        // A malha deve acompanhar o relevo também na largura do asfalto.
        const bands = Math.max(1, Math.ceil(Math.abs(outer - inner) / 8));
        for (let band = 0; band < bands; band++) {
        const lo = inner + (outer - inner) * band / bands;
        const hi = inner + (outer - inner) * (band + 1) / bands;
        if (rallyRoad) {
          const lane = (hi + lo) / 2;
          const deep = mud && s>mud.start+45 && s<mud.end-45 && lane*mud.side>-4;
          const tone = new THREE.Color(Math.abs(lane)>22 ? '#a36a42' : Math.abs(lane)<8 ? '#bf8956' : '#c99466');
          if(mud) mudBands.push({start:colors.length/3,dry:tone,soaked:new THREE.Color(deep?'#593a28':'#855034')});
          for(let k=0;k<6;k++) colors.push(tone.r,tone.g,tone.b);
        }
        const scale=rallyRoad?track.widthAt(s)/track.halfWidth:1, endScale=rallyRoad?track.widthAt(track.segments[next].start)/track.halfWidth:1;
        const a = track.offset(i, lo*scale), b = track.offset(i, hi*scale);
        const c = track.offset(next, lo*endScale), d = track.offset(next, hi*endScale);
        for (const point of [a, c, b, b, c, d]) {
          vertices.push(point.x, track.heightAt(point.x, point.y) + 0.15, point.y);
          const grainSize=rallyRoad?58:12;
          uv.push(point.x / grainSize, point.y / grainSize);
        }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (colors.length) {
        mudColors=new THREE.Float32BufferAttribute(colors,3);
        geometry.setAttribute('color',mudColors);
      }
      geometry.computeVertexNormals();
      surface.side = THREE.DoubleSide;
      const mesh = addMesh(geometry, surface, scene);
      mesh.receiveShadow = true;
      return mesh;
    }

    const terrain = rallyRoad ? new THREE.PlaneGeometry(10500,10500,290,290) : new THREE.PlaneGeometry(['coast','desert'].includes(track.theme) ? 6500 : 4000, ['coast','desert'].includes(track.theme) ? 6000 : 3500, 140, 120);
    terrain.rotateX(-Math.PI / 2);
    const terrainPoints = terrain.attributes.position;
    for (let i = 0; i < terrainPoints.count; i++) {
      terrainPoints.setY(i, track.heightAt(terrainPoints.getX(i), terrainPoints.getZ(i)) - (rallyRoad ? 1.75 : .8));
    }
    terrain.computeVertexNormals();
    const ground = addMesh(terrain, grass, scene);
    ground.receiveShadow = true;
    if (['coast','desert'].includes(track.theme)) {
      // A coarse outer skirt keeps the aerial view from revealing terrain edges.
      for (const [w,h,x,z,nx,nz] of [[12000,3000,0,-4500,40,10],[12000,3000,0,4500,40,10],[2750,6000,-4625,0,10,30],[2750,6000,4625,0,10,30]]) {
        const skirt=new THREE.PlaneGeometry(w,h,nx,nz);skirt.rotateX(-Math.PI/2);skirt.translate(x,0,z);
        const vertices=skirt.attributes.position;
        for(let i=0;i<vertices.count;i++)vertices.setY(i,track.heightAt(vertices.getX(i),vertices.getZ(i))-.8);
        skirt.computeVertexNormals();addMesh(skirt,grass,scene);
      }
    }

    const roadMesh=ribbon(-track.halfWidth, track.halfWidth, asphalt);
    if(!rallyRoad){
      const count=roadMesh.geometry.attributes.position.count;
      const bands=Math.ceil(track.halfWidth*2/8);
      lineWeights=new Float32Array(count);
      for(let i=0;i<count;i++){
        const edge=(Math.floor(i/6)%bands)+Number([2,3,5].includes(i%6));
        lineWeights[i]=Math.max(0,1-Math.abs(2*edge/bands-1)/.55);
      }
      lineColors=new THREE.BufferAttribute(new Float32Array(count*3).fill(1),3);
      roadMesh.geometry.setAttribute('color',lineColors);
      asphalt.vertexColors=true;
    }
    if (rallyRoad) {
      window.NeuroRally.scenery(THREE,scene,track);
      mudSigns=scene.getObjectByName('rally-mud-signs');
    }
    else {
      for (let i = 0; i < track.points.length; i += 2) {  
        const surface = i % 4 ? red : white;  
        ribbon(-track.halfWidth - 4, -track.halfWidth, surface, i, 2);  
        ribbon(track.halfWidth, track.halfWidth + 4, surface, i, 2);  
      }  
      const roadMarking = white.clone();  
      roadMarking.polygonOffset = true;  
      roadMarking.polygonOffsetFactor = -1;  
      roadMarking.polygonOffsetUnits = -1;  
      ribbon(-track.halfWidth + 1, -track.halfWidth + 1.8, roadMarking);  
      ribbon(track.halfWidth - 1.8, track.halfWidth - 1, roadMarking);
    }

    function circuitPoint(distance, lane = 0) {
      const wrapped = ((distance % track.length) + track.length) % track.length;
      const segment = track.segments.find((part) => wrapped < part.start + part.size) || track.segments[0];
      const t = (wrapped - segment.start) / segment.size;
      const angle = Math.atan2(segment.dy, segment.dx);
      return { x: segment.a.x + segment.dx * t - Math.sin(angle) * lane,
        y: segment.a.y + segment.dy * t + Math.cos(angle) * lane, angle };
    }

    // Mesmas seis posições escalonadas usadas pela simulação: 30 unidades entre vagas.
    if (options.racePresentation && !rallyRoad) {
      for (let slot = 0; slot < 6; slot++) {
        const lane = slot % 2 ? 11 : -11;
        const vertices = [];
        const stripe = (a, b, c, d) => {
          for (const [along, across] of [a, b, c, c, b, d]) {
            const p = circuitPoint(-slot * 30 + along, lane + across);
            vertices.push(p.x, track.heightAt(p.x, p.y) + 0.24, p.y);
          }
        };
        stripe([9, -6], [10, -6], [9, 6], [10, 6]);
        for (const side of [-1, 1]) {
          stripe([-10, side * 6], [10, side * 6], [-10, side * 6 + 0.65], [10, side * 6 + 0.65]);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geometry.computeVertexNormals();
        addMesh(geometry, white, scene).name = `starting-grid-slot-${slot + 1}`;
      }
    }

    if (options.racePresentation && track.pit) {
      const apronMaterial=rallyRoad ? material("#766b59",{map:asphaltMap,side:THREE.DoubleSide}) : asphalt;
      function pitSurface(from, to, left, right, surface) {
        const vertices = [], uv = [];
        for (let d = from; d < to; d += 1) {
          const end = Math.min(to, d + 1);
          // O asfalto principal já ocupa toda a largura da pista: o pit só preenche o lado externo.
          const edgeLeft = (s) => Math.max(track.halfWidth, left(s));
          const edgeRight = (s) => Math.max(edgeLeft(s), right(s));
          if (edgeRight(d) === edgeLeft(d) && edgeRight(end) === edgeLeft(end)) continue;
          const bands = Math.max(1, Math.ceil(Math.max(edgeRight(d) - edgeLeft(d), edgeRight(end) - edgeLeft(end)) / 8));
          for (let band = 0; band < bands; band++) {
          const lo = (s) => edgeLeft(s) + (edgeRight(s) - edgeLeft(s)) * band / bands;
          const hi = (s) => edgeLeft(s) + (edgeRight(s) - edgeLeft(s)) * (band + 1) / bands;
          for (const [along, lane] of [[d, lo(d)], [end, lo(end)], [d, hi(d)],
            [d, hi(d)], [end, lo(end)], [end, hi(end)]]) {
            const p = circuitPoint(along, lane);
            vertices.push(p.x, track.heightAt(p.x, p.y) + 0.19, p.y);
            uv.push(p.x / 12, p.y / 12);
          }
          }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geometry.computeVertexNormals();
        const mesh = addMesh(geometry, surface===asphalt ? apronMaterial : surface, scene); mesh.receiveShadow = true;
        mesh.userData.pitPavement = surface === asphalt;
      }
      const pitBegin = track.pit.garage(0).distance - 20;
      const entryLane = (s) => {
        const t = clamp((s - track.pit.entry) / (track.pit.entryEnd - track.pit.entry), 0, 1);
        return track.pit.lane(s) * t * t * (3 - 2 * t);
      };
      pitSurface(track.pit.entry, pitBegin, () => track.halfWidth, (s) => {
        const apron = clamp((s - (pitBegin - 20)) / 20, 0, 1);
        return entryLane(s) + 18 + apron * 40;
      }, asphalt);
      const apronEnd = track.pit.garage(5).distance + 50;
      // Uma superfície contínua, com a mesma textura e escala do asfalto principal.
      pitSurface(pitBegin, track.pit.exit, (d) => Math.min(track.halfWidth - 0.8, track.pit.lane(d) - 10), (d) => {
        const blend = Math.max(0, Math.min(1, (d - apronEnd) / 50));
        // Inclui o piso inteiro das garagens (fundo em halfWidth + 103), não só a área de troca.
        return (track.halfWidth + 110) * (1 - blend) + (track.pit.lane(d) + 10) * blend;
      }, asphalt);
      const pitLine = material('#f4cf67', { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
      for (const side of [-1, 1]) {
        pitSurface(track.pit.entry, pitBegin, (d) => entryLane(d) + side * 9 - .3,
          (d) => entryLane(d) + side * 9 + .3, pitLine);
      }
      pitSurface(pitBegin, track.pit.exit, (d) => track.pit.lane(d) - 9, (d) => track.pit.lane(d) - 8.4, pitLine);
      pitSurface(pitBegin, track.pit.exit, (d) => track.pit.lane(d) + 8.4, (d) => track.pit.lane(d) + 9, pitLine);
      const paint = material('#e2e8e9', { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
      pitSurface(track.pit.entry, pitBegin, (d) => entryLane(d) + 13,
        (d) => entryLane(d) + 13.6, paint);
      // Faixas de aproximação acompanham o mesmo corredor usado pelo piloto automático.
      for (let d = track.pit.entryEnd - 80; d < pitBegin; d += 12) {
        pitSurface(d, d + 4, (s) => entryLane(s) - .35, (s) => entryLane(s) + .35, paint);
      }
      for (let bay = 0; bay < 6; bay++) {
        const garage = track.pit.garage(bay);
        for (const side of [-1, 1]) pitSurface(garage.distance + side * 9, garage.distance + side * 9 + 0.6,
          () => garage.lane - 16, () => garage.lane + 10, paint);
        pitSurface(garage.distance - 9, garage.distance + 9, () => garage.lane - 16, () => garage.lane - 15.4, pitLine);
      }
      for (let d = pitBegin; d < track.pit.mergeStart - 20; d += 22) {
        pitSurface(d, d + 8, () => track.halfWidth + 3, () => track.halfWidth + 3.7, paint);
        pitSurface(d, d + 12, (s) => track.halfWidth + 10 + (s - d) * 1.4,
          (s) => track.halfWidth + 11 + (s - d) * 1.4, paint);
      }
    }

    // Vegetação instanciada: centenas de árvores com apenas duas chamadas de desenho.
    const treeSites = [];
    for (let i = 0; i < (['coast','desert'].includes(track.theme) || rallyRoad ? 0 : track.points.length); i += track.theme === 'urban' ? 24 : 4) {
      for (const side of [-1, 1]) {
        const point = track.offset(i, side * (track.halfWidth + 90 + (i * 17 % 100)));
        if (options.racePresentation && Math.hypot(point.x - track.start.x, point.y - track.start.y) < 500) continue;
        if (track.nearest(point.x, point.y).distance > track.halfWidth + 65) treeSites.push(point);
      }
    }
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.4, 2, 12, 5), material('#6d5945'), treeSites.length);
    const foliageGeometry = track.theme === 'alpine' ? new THREE.ConeGeometry(11,26,8) : new THREE.SphereGeometry(11, 12, 8);
    foliageGeometry.scale(1, 1.35, 0.9);
    const lightFoliageGeometry = track.theme === 'alpine' ? new THREE.ConeGeometry(11,26,6) : new THREE.SphereGeometry(11, 8, 6);
    lightFoliageGeometry.scale(1, 1.35, 0.9);
    const crowns = new THREE.InstancedMesh(foliageGeometry, material('#3f6536', { roughness: 1 }), treeSites.length);
    const treeTransform = new THREE.Object3D();
    // Interleave both sides around the lap so a smaller instance count still covers the circuit.
    let nearIndex = 0, extraIndex = Math.ceil(treeSites.length / 4) + Math.floor(treeSites.length / 4);
    treeSites.forEach((point, i) => {
      const index = i % 4 === 0 || i % 4 === 3 ? nearIndex++ : extraIndex++;
      const scale = 0.8 + (i * 13 % 9) / 15;
      treeTransform.scale.setScalar(scale);
      treeTransform.position.set(point.x, track.heightAt(point.x, point.y) + 6 * scale, point.y);
      treeTransform.updateMatrix(); trunks.setMatrixAt(index, treeTransform.matrix);
      treeTransform.position.y += 17 * scale;
      treeTransform.updateMatrix(); crowns.setMatrixAt(index, treeTransform.matrix);
    });
    scene.add(trunks, crowns);

    // Coastal/desert scenery: static instanced geometry, no reflection passes.
    const themeDetails = [];
    if(track.theme === 'alpine') {
      const cx=(track.bounds.minX+track.bounds.maxX)/2,cz=(track.bounds.minY+track.bounds.maxY)/2;
      const mountains=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,7),material('#74848e',{roughness:1}),18);
      const caps=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,7),material('#e6efed',{roughness:1}),18);
      mountains.name='alpine-peaks';caps.name='alpine-snow';
      const obj=new THREE.Object3D();
      for(let i=0;i<18;i++){
        const a=i*Math.PI*2/18,x=cx+Math.cos(a)*2400,z=cz+Math.sin(a)*2200,h=350+(i%5)*95,r=280+(i%3)*80,base=track.heightAt(x,z)-100;
        obj.position.set(x,base+h/2,z);obj.scale.set(r,h,r);obj.rotation.y=i*.67;obj.updateMatrix();mountains.setMatrixAt(i,obj.matrix);
        obj.position.y=base+h*.85;obj.scale.set(r*.31,h*.3,r*.31);obj.updateMatrix();caps.setMatrixAt(i,obj.matrix);
      }
      scene.add(mountains,caps);themeDetails.push(mountains,caps);
    }

    if (track.theme === 'coast' || track.theme === 'desert') {
      const coast = track.theme === 'coast', sites = [];
      for (let i = 0; i < track.points.length; i += 10) for (const side of [-1,1]) {
        const p = track.offset(i, side * (track.halfWidth + 130 + i % 70));
        if (track.nearest(p.x,p.y).distance < track.halfWidth + 100 || Math.hypot(p.x-track.start.x,p.y-track.start.y)<550) continue;
        if (coast && p.x > track.bounds.maxX + 90) continue;
        sites.push(p);
      }
      function batch(name, geometry, surface, count, place) {
        const mesh = new THREE.InstancedMesh(geometry, surface, count), transform = new THREE.Object3D();
        mesh.name = name;
        for(let i=0;i<count;i++){transform.position.set(0,0,0);transform.rotation.set(0,0,0);transform.scale.set(1,1,1);place(transform,i);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);}
        scene.add(mesh); themeDetails.push(mesh); return mesh;
      }
      if (coast) {
        const oceanGeometry = new THREE.PlaneGeometry(6000,9000,24,1);
        const colors = [], seaNear = new THREE.Color('#71cfc8'), seaFar = new THREE.Color('#286d9d'), tint = new THREE.Color();
        for(let i=0;i<oceanGeometry.attributes.position.count;i++){
          const depth = Math.min(1,(oceanGeometry.attributes.position.getX(i)+3000)/1200);
          tint.copy(seaNear).lerp(seaFar,depth);colors.push(tint.r,tint.g,tint.b);
        }
        oceanGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
        const sea = addMesh(oceanGeometry,material('#ffffff',{vertexColors:true,roughness:.48,metalness:.08}),scene,[track.bounds.maxX+3160,5,0]);
        sea.rotation.x=-Math.PI/2; sea.name='coast-ocean';
        // Long shallow ribbons suggest breaking waves without animation or particles.
        batch('coast-surf',new THREE.BoxGeometry(1,1,1),material('#bde7de',{roughness:.9}),12,(o,i)=>{
          o.position.set(track.bounds.maxX+235+(i%3)*45,5.2,-2200+Math.floor(i/3)*1300);
          o.scale.set(4+i%3, .15, 650+i%3*120);
        });
        batch('coast-palm-trunks',new THREE.CylinderGeometry(1.7,2.5,1,6),material('#987349'),sites.length,(o,i)=>{const p=sites[i],h=28+i%4*5;o.position.set(p.x,track.heightAt(p.x,p.y)+h/2,p.y);o.scale.y=h;});
        batch('coast-palm-leaves',new THREE.SphereGeometry(1,6,4),material('#426f46',{roughness:.9}),sites.length*5,(o,i)=>{
          const n=Math.floor(i/5),p=sites[n],a=i%5*Math.PI*2/5+n;
          o.position.set(p.x+Math.cos(a)*9,track.heightAt(p.x,p.y)+28+n%4*5,p.y+Math.sin(a)*9);o.rotation.y=-a;o.rotation.z=-.16;o.scale.set(15,2,4);
        });
        const beach = Array.from({length:12},(_,i)=>({x:track.bounds.maxX+155+(i%2)*22,z:-520+Math.floor(i/2)*170}));
        batch('coast-parasol-poles',new THREE.CylinderGeometry(.6,.6,1,5),material('#ead8ae'),beach.length,(o,i)=>{const p=beach[i];o.position.set(p.x,track.heightAt(p.x,p.z)+8,p.z);o.scale.y=16;});
        const parasols=batch('coast-parasols',new THREE.ConeGeometry(11,5,8),material('#ffffff'),beach.length,(o,i)=>{const p=beach[i];o.position.set(p.x,track.heightAt(p.x,p.z)+17,p.z);});
        for(let i=0;i<beach.length;i++)parasols.setColorAt(i,new THREE.Color(i%2?'#edb76c':'#61acaa'));
        batch('coast-beach-rocks',new THREE.DodecahedronGeometry(1,0),material('#a29477',{roughness:1}),20,(o,i)=>{const x=track.bounds.maxX+185+(i%3)*16,z=-1100+i*115;o.position.set(x,track.heightAt(x,z)+2,z);o.rotation.set(i*.3,i,0);o.scale.set(9+i%3*3,5+i%4,7+i%2*4);});
        const lighthouse= new THREE.Group();lighthouse.name='coast-lighthouse';
        const x=track.bounds.maxX+115,z=120;lighthouse.position.set(x,track.heightAt(x,z),z);
        addMesh(new THREE.CylinderGeometry(10,17,85,10),material('#f6ead2'),lighthouse,[0,42.5,0]);
        addMesh(new THREE.CylinderGeometry(11,12,12,10),material('#bc5c4c'),lighthouse,[0,65,0]);
        addMesh(new THREE.CylinderGeometry(13,13,12,10),material('#244957'),lighthouse,[0,91,0]);
        addMesh(new THREE.ConeGeometry(18,12,10),material('#bc5c4c'),lighthouse,[0,103,0]);scene.add(lighthouse);
      } else {
        const rockPixels = new Uint8Array(8*64*4);
        const rockColors = ['#a86648','#aa6c4a','#b47954','#bd875d','#ad704e','#c38e64'];
        for(let y=0;y<64;y++)for(let x=0;x<8;x++){
          const c=new THREE.Color(rockColors[Math.floor(y/7)%rockColors.length]);const k=(y*8+x)*4;
          rockPixels[k]=Math.round(c.r*255);rockPixels[k+1]=Math.round(c.g*255);rockPixels[k+2]=Math.round(c.b*255);rockPixels[k+3]=255;
        }
        const rockMap=new THREE.DataTexture(rockPixels,8,64);rockMap.needsUpdate=true;textures.push(rockMap);
        const stone=material('#ffffff',{map:rockMap,roughness:1});
        const rockGeometry=new THREE.CylinderGeometry(.72,1,1,9,5);
        const vertices=rockGeometry.attributes.position;
        for(let i=0;i<vertices.count;i++){const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i),rough=1+.09*Math.sin(y*23+x*7+z*4);vertices.setXYZ(i,x*rough,y,z*rough);}
        rockGeometry.computeVertexNormals();
        batch('desert-mesas',rockGeometry,stone,sites.length,(o,i)=>{const p=sites[i],h=35+i%5*17;o.position.set(p.x,track.heightAt(p.x,p.y)+h/2,p.y);o.rotation.y=i*.73;o.scale.set(25+i%3*10,h,22+i%4*6);});
        batch('desert-rock-caps',new THREE.CylinderGeometry(.7,.77,1,7),material('#d19b64',{roughness:1}),sites.length,(o,i)=>{const p=sites[i],h=35+i%5*17;o.position.set(p.x,track.heightAt(p.x,p.y)+h-3,p.y);o.rotation.y=i*.73;o.scale.set(25+i%3*10,7,22+i%4*6);});
        const ridgeSites=[];
        for(let i=0;i<18;i++){const a=i*Math.PI*2/18,x=Math.cos(a)*(track.bounds.maxX-track.bounds.minX)/2*1.4,z=Math.sin(a)*(track.bounds.maxY-track.bounds.minY)/2*1.5;if(track.nearest(x,z).distance>250)ridgeSites.push({x,z});}
        batch('desert-distant-ridges',rockGeometry,stone,ridgeSites.length,(o,i)=>{const p=ridgeSites[i],h=100+i%4*35;o.position.set(p.x,track.heightAt(p.x,p.z)+h/2,p.z);o.rotation.y=i*.8;o.scale.set(100+i%3*18,h,65+i%3*20);});
        batch('desert-scree',new THREE.DodecahedronGeometry(1,0),material('#be9067',{roughness:1}),sites.length*2,(o,i)=>{const p=sites[Math.floor(i/2)],x=p.x+Math.cos(i)*56,z=p.y+Math.sin(i)*56;o.position.set(x,track.heightAt(x,z)+3,z);o.rotation.y=i;o.scale.set(8+i%3*3,5+i%4,8);});
        batch('desert-cacti',new THREE.BoxGeometry(1,1,1),material('#627650',{roughness:1}),sites.length*3,(o,i)=>{const p=sites[Math.floor(i/3)],x=p.x+48,z=p.y+42,y=track.heightAt(x,z);const part=i%3;o.position.set(x+(part===1?5:part===2?8:0),y+(part===2?16:part===1?12:10),z);o.scale.set(part===1?8:3,part===0?20:part===1?3:10,3);});
      }
    }

    // A small number of instanced batches: no per-window meshes or dynamic city lights.
    let urbanBuildings = null;
    const urbanDetails = [];
    if (track.theme === 'urban') {
      const pixels = new Uint8Array(32*64*4);
      for(let y=0;y<64;y++)for(let x=0;x<32;x++){
        const lit=x%8>1&&x%8<6&&y%8>1&&y%8<6;
        const warm=(Math.floor(x/8)+Math.floor(y/8))%3===0;
        pixels.set(lit?(warm?[186,160,114,255]:[93,137,157,255]):[35,48,60,255],(y*32+x)*4);
      }
      const facade=new THREE.DataTexture(pixels,32,64);facade.needsUpdate=true;facade.magFilter=THREE.LinearFilter;facade.minFilter=THREE.LinearMipmapLinearFilter;facade.generateMipmaps=true;textures.push(facade);
      const sites=[];
      for(let i=0;i<track.points.length;i+=3)for(const side of [-1,1]){
        const p=track.offset(i,side*(track.halfWidth+220+(i%4)*55));
        if(track.nearest(p.x,p.y).distance<track.halfWidth+170||Math.hypot(p.x-track.start.x,p.y-track.start.y)<850)continue;
        sites.push(p);
      }
      // Distribute the reduced-quality subset around the entire lap, not just its first half.
      const spread=sites.map((p,i)=>({p,order:(i*.61803398875)%1})).sort((a,b)=>a.order-b.order).map(item=>item.p);
      sites.splice(0,sites.length,...spread);
      urbanBuildings=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:'#b4c9d8',map:facade,emissive:'#659ab7',emissiveMap:facade,emissiveIntensity:.3,roughness:.85}),sites.length);
      const transform=new THREE.Object3D();
      sites.forEach((p,i)=>{
        const h=90+(i*37%180);transform.position.set(p.x,track.heightAt(p.x,p.y)+h/2,p.y);
        transform.rotation.y=-p.angle;transform.scale.set(65+i%3*15,h,70);transform.updateMatrix();urbanBuildings.setMatrixAt(i,transform.matrix);
        urbanBuildings.setColorAt(i,new THREE.Color(['#d4deeb','#aac8cf','#c8b8a6','#a4b2cc','#bed3d0'][i%5]));
      });
      urbanBuildings.userData.fullCount=sites.length;scene.add(urbanBuildings);
      // Tunnel on the straight after the pit exit; walls stay outside the collision boundary.
      const concrete=material('#303c49'), light=new THREE.MeshBasicMaterial({color:'#99f6e2'});
      const tunnel=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),concrete,30);
      const tunnelLights=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),light,20);
      tunnel.name='urban-tunnel';tunnelLights.name='urban-tunnel-lights';urbanBuildings.name='urban-buildings';
      let piece=0,lamp=0;
      function tunnelPart(batch,index,p,y,z,sx,sy,sz){
        transform.position.set(p.x-Math.sin(p.angle)*z,track.heightAt(p.x,p.y)+y,p.y+Math.cos(p.angle)*z);
        transform.rotation.y=-p.angle;transform.scale.set(sx,sy,sz);transform.updateMatrix();batch.setMatrixAt(index,transform.matrix);
      }
      for(let distance=900;distance<1400;distance+=50){
        const p=track.pointAt(distance+25);
        tunnelPart(tunnel,piece++,p,38,0,51,5,2*(track.halfWidth+47));
        for(const side of [-1,1]){
          tunnelPart(tunnel,piece++,p,19,side*(track.halfWidth+44),51,38,6);
          tunnelPart(tunnelLights,lamp++,p,34,side*(track.halfWidth+12),44,1,2);
        }
      }
      scene.add(tunnel,tunnelLights);

      // Urban detail batches share one box geometry. No per-frame animation or extra lights.
      const cityBox=new THREE.BoxGeometry(1,1,1), batches=new Map();
      function cityPart(kind,p,height,lane,sx,sy,sz,color){
        if(!batches.has(kind))batches.set(kind,[]);
        const x=p.x-Math.sin(p.angle)*lane,z=p.y+Math.cos(p.angle)*lane;
        batches.get(kind).push({x,y:track.heightAt(x,z)+height,z,angle:p.angle,sx,sy,sz,color});
      }
      sites.forEach((p,i)=>{
        const h=90+(i*37%180),w=65+i%3*15;
        cityPart('roof',p,h+1.5,0,w+3,3,73,'#3e5262');
        cityPart('roof',p,h+6,0,w*.35,8,26,'#6e808d');
        cityPart('plinth',p,9,0,w+8,18,78,['#263a49','#3c464f','#4d4a48'][i%3]);
        cityPart('shop-light',p,15,40,w*.8,1.2,1,['#97ebd3','#efbf87','#a3c8ef'][i%3]);
      });
      for(let d=860;d<track.length-100;d+=24){
        const p=track.pointAt(d);
        // Street lane paint follows the same centerline and height as the physics.
        if(d<900||d>1400)cityPart('paint',p,.26,0,9,.035,.65,'#c4c9c5');
        for(const side of [-1,1]){
          const lane=side*(track.halfWidth+54),q=track.pointAt(d,lane);
          if(track.nearest(q.x,q.y).distance<track.halfWidth+47)continue;
          if(d>=880&&d<=1430)continue;
          if(Math.floor(d/24)%5===0){
            const poleLane=side*(track.halfWidth+57);
            cityPart('street-metal',p,18,poleLane,1.1,36,1.1,'#344955');
            cityPart('street-metal',p,35,poleLane-side*6,1.1,1.1,13,'#344955');
            cityPart('street-light',p,34.2,poleLane-side*11,4,.6,5,'#ffe3b0');
          }
          if(Math.floor(d/24)%11===0){
            cityPart('street-metal',p,3,lane+side*4,11,1,3,'#4e666e');
            cityPart('street-metal',p,2,lane+side*4,1,4,3,'#4e666e');
            cityPart('planters',p,2,lane-side*3,6,4,6,'#536474');
            cityPart('greenery',p,4.6,lane-side*3,5,2,5,'#517b68');
          }
        }
      }
      // Continuous swept surfaces: neighboring sections reuse identical edge positions.
      // Unlike rotated boxes, these strips cannot leave wedge-shaped gaps on bends.
      function sidewalkStrip(name,inner,outer,height,color){
        const vertices=[];
        const vertex=(d,lane,lift)=>{const p=track.pointAt(d,lane);return [p.x,track.heightAt(p.x,p.y)+lift,p.y];};
        const quad=(a,b,c,d)=>vertices.push(...a,...b,...c,...c,...b,...d);
        for(const side of [-1,1])for(let d=860;d<track.length-100;d+=8){
          const end=Math.min(d+8,track.length-100);
          if(d<1430&&end>880)continue;
          const lane=side*(track.halfWidth+(inner+outer)/2);
          const a=track.pointAt(d,lane),b=track.pointAt(end,lane);
          if([a,b].some(p=>track.nearest(p.x,p.y).distance<track.halfWidth+40))continue;
          const lo=side*(track.halfWidth+inner),hi=side*(track.halfWidth+outer);
          quad(vertex(d,lo,height),vertex(d,hi,height),vertex(end,lo,height),vertex(end,hi,height));
          for(const edge of [lo,hi])quad(vertex(d,edge,0),vertex(d,edge,height),vertex(end,edge,0),vertex(end,edge,height));
        }
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
        const mesh=addMesh(geometry,material(color,{roughness:.95,side:THREE.DoubleSide}),scene);mesh.name=name;mesh.receiveShadow=true;
      }
      sidewalkStrip('urban-pavement',43,65,1.3,'#939b9f');
      sidewalkStrip('urban-curb',42.2,43.8,2.4,'#c4cbd0');
      // Reinforced tunnel portals, hazard strips and colored wall bands.
      for(const d of [900,1400]){
        const p=track.pointAt(d);
        cityPart('portal',p,39,0,8,7,2*(track.halfWidth+49),'#637681');
        for(const side of [-1,1]){
          cityPart('portal',p,19,side*(track.halfWidth+44),8,38,9,'#637681');
          for(let h=3;h<28;h+=6)cityPart('hazard',p,h,side*(track.halfWidth+39),8,2,1,'#eac174');
        }
      }
      for(let d=910;d<1400;d+=24){
        const p=track.pointAt(d);
        for(const side of [-1,1])cityPart('wall-band',p,9,side*(track.halfWidth+40.8),24,1.3,.3,'#7dc5c7');
      }
      for(const [kind,parts] of batches){
        const luminous=['shop-light','street-light','wall-band'].includes(kind);
        const surface=luminous?new THREE.MeshBasicMaterial({color:'#ffffff'}):material('#ffffff',{roughness:.9});
        const mesh=new THREE.InstancedMesh(cityBox,surface,parts.length);mesh.name='urban-'+kind;
        parts.forEach((p,i)=>{transform.position.set(p.x,p.y,p.z);transform.rotation.y=-p.angle;transform.scale.set(p.sx,p.sy,p.sz);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);mesh.setColorAt(i,new THREE.Color(p.color));});
        mesh.userData.cityKind=kind;mesh.userData.fullCount=parts.length;scene.add(mesh);urbanDetails.push(mesh);
      }

      // Two reusable signs, with readable front faces (never mirrored back-side text).
      for(const [distance,title,subtitle] of [[900,'DISTRITO NEON','TUNEL  /  MANTENHA A LINHA'],[2050,'NEON GRAND PRIX','SETOR URBANO']]){
        const signCanvas=document.createElement('canvas');signCanvas.width=512;signCanvas.height=128;
        const ctx=signCanvas.getContext?.('2d');if(!ctx)continue;
        ctx.fillStyle='#142934';ctx.fillRect(0,0,512,128);ctx.fillStyle='#8fe5d0';ctx.fillRect(0,0,512,6);
        ctx.font='bold 40px sans-serif';ctx.textAlign='center';ctx.fillStyle='#ecf5f5';ctx.fillText(title,256,60);
        ctx.font='20px sans-serif';ctx.fillStyle='#a3c6d1';ctx.fillText(subtitle,256,100);
        const map=new THREE.CanvasTexture(signCanvas);textures.push(map);
        const p=track.pointAt(distance),sign=addMesh(new THREE.PlaneGeometry(72,18),new THREE.MeshBasicMaterial({map}),scene);
        const lane=distance===900?0:-(track.halfWidth+65);
        sign.position.set(p.x-Math.sin(p.angle)*lane,track.heightAt(p.x,p.y)+(distance===900?42:18),p.y+Math.cos(p.angle)*lane);
        sign.position.x-=Math.cos(p.angle)*4.5;sign.position.z-=Math.sin(p.angle)*4.5;
        sign.rotation.y=-p.angle-Math.PI/2;
        for(const offset of [-35,35]){
          const postLane=lane+offset;
          // The entrance sign hangs from the portal; roadside boards have their own legs.
          if(distance===900)continue;
          const x=p.x-Math.sin(p.angle)*postLane,z=p.y+Math.cos(p.angle)*postLane;
          const post=addMesh(new THREE.BoxGeometry(1,20,1),concrete,scene);
          post.position.set(x,track.heightAt(x,z)+10,z);
        }
      }
    }

    const sponsorNames = ['APEX', 'NOVA', 'PULSO', 'VERTEX'];
    const sponsorTags = ['M O T O R S', 'E N E R G Y', 'R A C I N G', 'T I R E S'];
    const sponsorColors = ['#10273b', '#132c26', '#39182a', '#191e36'];
    const sponsorAccents = ['#6ed8ff', '#c7f567', '#ff678e', '#f3b65f'];
    const sponsorImages = [];
    const signPostGeometry = new THREE.BoxGeometry(1, 10, 1);
    sponsorNames.forEach((name, index) => {
      const label = document.createElement('canvas');
      label.width = 512; label.height = 128;
      const ctx = label.getContext?.('2d');
      if (!ctx) return;
      ctx.fillStyle = sponsorColors[index]; ctx.fillRect(0, 0, 512, 128);
      // Vector emblems drawn once into four shared textures, not per frame.
      const accent = sponsorAccents[index];
      const polygon = (points, color) => {
        ctx.fillStyle = color; ctx.beginPath();
        points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.closePath(); ctx.fill();
      };
      ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (index === 0) {
        // Split mountain peak / forward arrow.
        polygon([[26,99],[67,23],[108,99],[88,99],[67,57],[46,99]], accent);
        polygon([[61,78],[82,78],[89,92],[53,92]], '#ffffff');
      } else if (index === 1) {
        ctx.beginPath(); ctx.arc(67,64,40,.35,Math.PI*1.85); ctx.stroke();
        polygon([[73,21],[42,70],[65,70],[58,108],[95,55],[71,55]], accent);
      } else if (index === 2) {
        ctx.beginPath(); ctx.arc(67,64,40,0,Math.PI*2); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.beginPath();
        [[21,67],[43,67],[54,48],[66,86],[80,36],[91,67],[114,67]].forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(67,64,40,0,Math.PI*2); ctx.stroke();
        polygon([[35,43],[53,43],[67,73],[81,43],[99,43],[67,99]], accent);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
        for (const x of [49,63,77]) { ctx.beginPath();ctx.moveTo(x,29);ctx.lineTo(x+6,37);ctx.stroke(); }
      }
      ctx.fillStyle = '#f5f8fc'; ctx.font = `italic 900 ${index === 3 ? 52 : 60}px sans-serif`;
      ctx.textAlign = 'left'; ctx.fillText(name, 137, 72);
      ctx.fillStyle = accent; ctx.font = 'bold 16px sans-serif'; ctx.fillText(sponsorTags[index], 141, 101);
      polygon([[468,0],[492,0],[456,128],[432,128]], accent);
      polygon([[500,0],[512,0],[476,128],[464,128]], '#ffffff');
      sponsorImages.push(label);
      const texture = new THREE.CanvasTexture(label);
      texture.colorSpace = THREE.SRGBColorSpace; textures.push(texture);
      const face = new THREE.MeshBasicMaterial({ map: texture });
      const sponsorGeometry = signGeometry(48, 12);
      for (let i = index * 15 + 8; !rallyRoad && i < track.points.length; i += 60) {
        if (options.racePresentation && track.segments[i].start >= track.pit.garage(0).distance - 50
          && track.segments[i].start <= track.pit.exit + 30) continue;
        const point = track.offset(i, track.halfWidth + 48);
        if (track.nearest(point.x, point.y).distance < track.halfWidth + 25) continue;
        const panel = addMesh(sponsorGeometry, face, scene,
          [point.x, track.heightAt(point.x, point.y) + 10, point.y]);
        panel.rotation.y = -point.angle;
        for (const side of [-1, 1]) {
          const x = point.x + Math.cos(point.angle) * side * 18;
          const z = point.y + Math.sin(point.angle) * side * 18;
          addMesh(signPostGeometry, rubber, scene, [x, track.heightAt(x, z) + 5, z]);
        }
      }
    });

    // Instalações próximas à largada, fora da faixa de corrida e das barreiras.
    const fans=[],flags=[];
    let crowdArms, lastCheer=-1;
    let strip;
    function dragStrip(count){
      strip=new THREE.Group();scene.add(strip);
      const tile=new THREE.BoxGeometry(1,1,1);
      const stripe=new THREE.MeshBasicMaterial({color:'#f6fbff'});
      const black=new THREE.MeshBasicMaterial({color:'#0d1824'});
      const stamp=new THREE.InstancedMesh(tile,stripe,64);
      const pen=new THREE.Object3D();
      for(let i=0;i<64;i++){
        const x=798+((i%2)-.5)*3,z=-650+(Math.floor(i/2)-15.5)*3;
        pen.position.set(x,track.heightAt(x,z)+.26,z);pen.scale.set(3,.12,3);
        pen.updateMatrix();stamp.setMatrixAt(i,pen.matrix);
        stamp.setColorAt(i,(i+Math.floor(i/2))%2?stripe.color:black.color);
      }
      strip.add(stamp);
      for(const x of [-810,798]){
        for(const side of [-1,1]){
          const z=-650+side*50;
          const pillar=addMesh(tile,black,strip,[x,track.heightAt(x,z)+12,z]);
          pillar.scale.set(2,25,2);
        }
        const gantry=addMesh(tile,black,strip,[x,track.heightAt(x,-650)+24,-650]);
        gantry.scale.set(3,4,102);
        const band=addMesh(tile,stripe,strip,[x-1.6,gantry.position.y,-650]);
        band.scale.set(.2,1,95);
      }
      const lanes=new THREE.InstancedMesh(tile,stripe,(count-1)*80);
      let n=0;
      for(let i=1;i<count;i++)for(let j=0;j<80;j++){
        const x=-800+j*20,z=-650+(i-count/2)*16;
        pen.position.set(x,track.heightAt(x,z)+.2,z);pen.scale.set(10,.07,.35);
        pen.updateMatrix();lanes.setMatrixAt(n++,pen.matrix);
      }
      strip.add(lanes);
    }
    const grandstandDetails = new THREE.Object3D();
    const pitRoofs = [];
    const pitDetails = new Map();
    const trimSurface = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62});
    function combinePitDetails(parent, key, parts){
      if(!pitDetails.has(key)){
        const positions=[],normals=[],colors=[],indices=[];
        const v=new THREE.Vector3();
        for(const part of parts){
          part.updateMatrix();
          const {position,normal}=part.geometry.attributes;
          const offset=positions.length/3;
          for(let i=0;i<position.count;i++){
            v.fromBufferAttribute(position,i).applyMatrix4(part.matrix).toArray(positions,positions.length);
            v.fromBufferAttribute(normal,i).transformDirection(part.matrix).toArray(normals,normals.length);
            part.material.color.toArray(colors,colors.length);
          }
          const index=part.geometry.index;
          for(let i=0;i<(index?.count??position.count);i++)indices.push(offset+(index?index.getX(i):i));
        }
        const mesh=new THREE.BufferGeometry();
        mesh.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        mesh.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
        mesh.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
        mesh.setIndex(indices);
        pitDetails.set(key,mesh);
      }
      parent.remove(...parts);
      addMesh(pitDetails.get(key),trimSurface,parent);
    }
    const pitEngineers = [];
    scene.add(grandstandDetails);
    if (options.racePresentation) {
      const block = new THREE.BoxGeometry(1, 1, 1);
      const concrete = material('#a6adb0');
      const steel = material('#394653', { metalness: 0.5 });
      const navy = material('#234e70');
      const seatPaint = [material('#4e8bc1'), material('#f0bf53'), material('#d35653')];
      function buildingPart(distance, lane, height, size, surface, parent = scene) {
        const point = circuitPoint(distance, lane);
        const mesh = addMesh(block, surface, parent, [point.x, track.heightAt(point.x, point.y) + height, point.y]);
        mesh.scale.set(...size);
        mesh.rotation.y = -point.angle;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.staticArchitecture = true;
        return mesh;
      }
      function clearSite(distance, lane, length, width) {
        return [-length / 2, 0, length / 2].every((along) => [-width / 2, width / 2].every((across) => {
          const point = circuitPoint(distance + along, lane + across);
          return track.nearest(point.x, point.y).distance > track.halfWidth + 44;
        }));
      }

      // Garagens abertas: paredes laterais, fundo, bancada e porta recolhida.
      for (let bay = 0; bay < 7; bay++) {
        const distance = bay===6 ? track.pit.garage(5).distance+30 : track.pit.garage(bay).distance;
        const lane = track.halfWidth + 90;
        buildingPart(distance, lane + 13, 9, [24, 18, 1], concrete);
        for (const side of [-1, 1]) buildingPart(distance + side * 11.5, lane, 9, [1, 18, 26], concrete);
        buildingPart(distance, lane - 14, 14, [24, 2, 2], bay===6 ? seatPaint[1] : seatPaint[bay % 3]);
        const roofMaterial = steel.clone(); roofMaterial.transparent = true;
        pitRoofs.push(buildingPart(distance, lane, 19, [26, 2, 30], roofMaterial));
        buildingPart(distance, lane + 10, 3, [15, 6, 3], navy, grandstandDetails);
        buildingPart(distance - 8, lane + 6, 3, [3, 6, 4], red, grandstandDetails);
        for (let row = 0; row < 3; row++) buildingPart(distance, lane - 13.5, 15.5 + row * 0.7, [20, 0.3, 0.6], concrete);
        const sign = document.createElement('canvas'); sign.width = 256; sign.height = 64;
        const context = sign.getContext?.('2d');
        if (context) {
          context.fillStyle = '#142537'; context.fillRect(0, 0, 256, 64);
          context.fillStyle = '#ffffff'; context.font = 'bold 28px sans-serif'; context.textAlign = 'center';
          context.fillText(bay===6 ? 'SAFETY CAR' : `BOX ${String(bay + 1).padStart(2, '0')}`, 128, 42);
          const texture = new THREE.CanvasTexture(sign); texture.colorSpace = THREE.SRGBColorSpace; textures.push(texture);
          const point = circuitPoint(distance, lane - 15.1);
          const plate = addMesh(signGeometry(18, 4), new THREE.MeshBasicMaterial({ map: texture }), scene,
            [point.x, track.heightAt(point.x, point.y) + 14, point.y]);
          plate.rotation.y = -point.angle;
        }
      }
      // Duas estações por equipe, fora da área de troca, também no online.
      for (let bay = 0; bay < 6; bay++) {
      for (const [index, along] of [-4, 4].entries()) {
        const station = new THREE.Object3D(); station.userData.pitEngineer = true;
        station.userData.bay = bay;
        const point = circuitPoint(track.pit.garage(bay).distance + along, track.halfWidth + 86);
        station.position.set(point.x, track.heightAt(point.x, point.y) + .2, point.y);
        station.rotation.y = -point.angle; scene.add(station);
        const uniform = material(['#293e60', '#7b375f', '#976337', '#356859', '#594b86', '#246b88'][bay], { roughness: .8 });
        const skin = material(index ? '#986749' : '#d9a180');
        const lightTrim = material('#dbe7eb');
        addMesh(roundedBox(5.8, .3, 2.5, .1), navy, station, [0, 2.55, 2.1]);
        for (const x of [-2.4, 2.4]) addMesh(new THREE.BoxGeometry(.2, 2.5, 2), steel, station, [x, 1.25, 2.1]);
        addMesh(roundedBox(3.5, 2, .3, .1), navy, station, [0, 3.8, 2.7]);
        addMesh(new THREE.BoxGeometry(.22, .65, .25), steel, station, [0, 2.95, 2.7]);
        addMesh(roundedBox(2.5, .12, .8, .05), lightTrim, station, [0, 2.77, 1.45]);
        const keyboard = new THREE.InstancedMesh(new THREE.BoxGeometry(.17, .025, .13), navy, 27);
        const keyMatrix = new THREE.Matrix4();
        for (let row = 0; row < 3; row++) for (let key = 0; key < 9; key++) {
          keyboard.setMatrixAt(row * 9 + key, keyMatrix.makeTranslation(-.98 + key * .24, 2.84, 1.2 + row * .22));
        }
        station.add(keyboard);
        addMesh(roundedBox(.32, .15, .5, .1), lightTrim, station, [1.9, 2.8, 1.55]);
        addMesh(roundedBox(1.4, 1.7, .9, .22), uniform, station, [0, 2.45, 0]);
        addMesh(roundedBox(.12, 1.25, .05, .02), lightTrim, station, [0, 2.45, .46]);
        for (const side of [-1, 1]) {
          addMesh(roundedBox(.5, 1.55, .55, .13), uniform, station, [side * .38, .9, 0]);
          addMesh(roundedBox(.58, .3, .9, .1), navy, station, [side * .38, .19, .18]);
        }
        const head = new THREE.Object3D(); head.position.set(0, 3.65, 0); station.add(head);
        addMesh(new THREE.SphereGeometry(.58, 16, 12), skin, head);
        const cap = addMesh(new THREE.SphereGeometry(.61, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), uniform, head, [0, .08, 0]);
        addMesh(roundedBox(1, .1, .55, .05), uniform, cap, [0, .1, .4]);
        for (const side of [-1, 1]) addMesh(roundedBox(.18, .5, .38, .08), navy, head, [side * .56, 0, 0]);
        addMesh(roundedBox(.08, .08, .65, .03), navy, head, [.58, -.22, .35]);
        const hands = [];
        for (const side of [-1, 1]) {
          const arm = new THREE.Object3D(); arm.position.set(side * .7, 2.8, .25); station.add(arm);
          addMesh(roundedBox(.38, .45, 1.1, .13), uniform, arm, [0, -.06, .4]);
          addMesh(roundedBox(.35, .21, .4, .09), skin, arm, [0, .01, 1]); hands.push(arm);
        }
        // Both desks in a bay share the rigid parts. Keep the screen, keyboard and joints separate.
        combinePitDetails(station, 'desk-' + bay, station.children.filter(p => p.isMesh && !p.isInstancedMesh));
        const screen = document.createElement('canvas'); screen.width = 256; screen.height = 128;
        const ctx = screen.getContext?.('2d');
        let map;
        if (ctx) {
          map = new THREE.CanvasTexture(screen); map.colorSpace = THREE.SRGBColorSpace; textures.push(map);
          const display = addMesh(new THREE.PlaneGeometry(3.2, 1.72), new THREE.MeshBasicMaterial({ map }), station, [0, 3.8, 2.53]);
          display.rotation.y = Math.PI;
        }
        pitEngineers.push({ station, bay, head, hands, ctx, map, lastUpdate: -Infinity, index: bay * 2 + index });
      }
      }
      const towerLane = track.halfWidth + 76;
      if (clearSite(48, towerLane, 26, 30)) {
        buildingPart(48, towerLane, 16, [24, 32, 26], concrete);
        buildingPart(48, towerLane, 30, [26, 10, 28], glass);
        buildingPart(48, towerLane, 36, [30, 2, 32], steel);
      }

      // Arquibancadas em degraus; assentos são faixas compartilhadas, sem milhares de meshes.
      for (const distance of [-105, -25, 55]) {
        const lane = -track.halfWidth - 78;
        if (!clearSite(distance, lane - 6, 64, 38)) continue;
        for (let row = 0; row < 5; row++) {
          const across = lane - row * 5;
          buildingPart(distance, across, 2 + row * 2, [64, 4 + row * 4, 5], concrete);
          buildingPart(distance, across, 4.6 + row * 4, [60, 1.2, 3], seatPaint[row % 3]);
          for (let seat = 0; seat < 12; seat++) {
            if ((seat + row) % 4 === 0) continue;
            const d=distance-27+seat*5,h=6+row*4;
            const body=buildingPart(d,across,h,[1.65,2.5,1.5],seatPaint[(seat+row)%3],grandstandDetails);
            buildingPart(d,across,h+1.85,[1.2,1.2,1.2],concrete,grandstandDetails);
            fans.push(body.position);
            if(row===4&&seat%4===1){
              buildingPart(d+1,across,h+4,[.16,9,.16],steel,grandstandDetails);
              const flag=buildingPart(d+3,across,h+7,[4,2.5,.2],seatPaint[seat%3],grandstandDetails);
              flag.userData.staticArchitecture=false;
              flags.push({flag,angle:flag.rotation.y});
            }
          }
        }
        for (const along of [-31, 31]) buildingPart(distance + along, lane - 20, 17, [1.5, 34, 1.5], steel);
        buildingPart(distance, lane - 10, 35, [70, 2, 34], navy);
      }

      if(fans.length){
        crowdArms=new THREE.InstancedMesh(block,concrete,2*fans.length);
        crowdArms.frustumCulled=false;
        grandstandDetails.add(crowdArms);
      }
      // Draw repeated static architecture in batches; keep roofs independent
      // because camera transitions still control their transparency.
      for(const parent of [scene,grandstandDetails]) {
        const batches=new Map();
        for(const part of parent.children) {
          if(!part.userData.staticArchitecture||pitRoofs.includes(part))continue;
          const key=`${part.material.id}:${Math.floor(part.position.x/160)}:${Math.floor(part.position.z/160)}`;
          if(!batches.has(key))batches.set(key,[]);batches.get(key).push(part);
        }
        for(const parts of batches.values()) {
          if(parts.length<2)continue;
          const batch=new THREE.InstancedMesh(block,parts[0].material,parts.length);
          batch.name='static-architecture-batch';batch.castShadow=batch.receiveShadow=true;
          parts.forEach((part,index)=>{part.updateMatrix();batch.setMatrixAt(index,part.matrix);parent.remove(part);});
          batch.computeBoundingSphere();parent.add(batch);
        }
      }
      // Pórtico acima da linha; pilares ficam fora da área por onde os carros passam.
      const start = circuitPoint(0);
      const span = track.halfWidth + 44;
      const beamHeight = Math.max(...[-span, 0, span].map((lane) => {
        const point = circuitPoint(0, lane);
        return track.heightAt(point.x, point.y);
      })) + 34;
      for (const lane of [-span, span]) {
        const point = circuitPoint(0, lane);
        const base = track.heightAt(point.x, point.y);
        const post = addMesh(block, steel, scene, [point.x, (beamHeight + base) / 2, point.y]);
        post.scale.set(4, beamHeight - base, 4); post.castShadow = true;
      }
      const beam = addMesh(block, navy, scene, [start.x, beamHeight, start.y]);
      beam.rotation.y = -start.angle; beam.scale.set(5, 9, span * 2 + 6); beam.castShadow = true;
      const bannerCanvas = document.createElement('canvas');
      bannerCanvas.width = 1024; bannerCanvas.height = 128;
      const ctx = bannerCanvas.getContext?.('2d');
      if (ctx) {
        ctx.fillStyle = '#16324c'; ctx.fillRect(0, 0, 1024, 128);
        ctx.fillStyle = '#f5c758'; ctx.fillRect(0, 112, 1024, 16);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 60px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('NEURODRIVE  /  RACING', 512, 82);
        const texture = new THREE.CanvasTexture(bannerCanvas);
        texture.colorSpace = THREE.SRGBColorSpace; textures.push(texture);
        const face = addMesh(new THREE.PlaneGeometry(span * 2, 8),
          new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }), scene,
          [start.x - Math.cos(start.angle) * 2.6, beamHeight, start.y - Math.sin(start.angle) * 2.6]);
        face.rotation.y = -start.angle - Math.PI / 2;
      }
    }

    // Linha de largada perpendicular ao sentido da pista.
    const tileGeometry = new THREE.BoxGeometry(4, 0.2, 4);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < track.halfWidth / 2; col++) {
        const point = track.offset(0, -track.halfWidth + 2 + col * 4);
        const tile = addMesh(tileGeometry, (row + col) % 2 ? rubber : white, scene, [
          point.x + Math.cos(point.angle) * row * 4, track.heightAt(point.x, point.y) + 0.3,
          point.y + Math.sin(point.angle) * row * 4,
        ]);
        tile.rotation.y = -point.angle;
      }
    }

    // Barreiras externas e placas de curva ajudam a ler a pista em terceira pessoa.
    // Continuous profiled steel rails: shared geometry instead of isolated white blocks.
    const railVertices = [], railIndices = [], postPositions = [];
    const barrierOpening = (progress, side) => options.racePresentation && side === 1
      && ((progress >= track.pit.mergeStart - 20 && progress <= track.pit.exit + 20)
        || (progress >= track.pit.entry - 15 && progress <= track.pit.entryEnd + 20));
    track.barrierSegments().forEach(({ ends, side, progress }, i) => {
        if (barrierOpening(progress, side)) return;
        for (const height of [1.8, 3.4]) {
          const base = railVertices.length / 3;
          for (const point of ends) {
            const ground = track.heightAt(point.x, point.y);
            for (const [rise, depth] of [[-.65, 0], [-.3, .25], [0, .08], [.3, .25], [.65, 0]]) {
              railVertices.push(point.x - Math.sin(point.angle) * depth * side,
                ground + height + rise, point.y + Math.cos(point.angle) * depth * side);
            }
          }
          for (let row = 0; row < 4; row++) {
            railIndices.push(base + row, base + row + 5, base + row + 1,
              base + row + 1, base + row + 5, base + row + 6);
          }
        }
        if (i % 3 === 0) postPositions.push(ends[0]);
    });
    const railGeometry = new THREE.BufferGeometry();
    railGeometry.setAttribute('position', new THREE.Float32BufferAttribute(railVertices, 3));
    railGeometry.setIndex(railIndices); railGeometry.computeVertexNormals();
    const rails = addMesh(railGeometry, material('#8b969e', {
      roughness: .66, metalness: .45, side: THREE.DoubleSide,
    }), scene);
    rails.name = 'circuit-guardrails'; rails.receiveShadow = true;
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.8, 4.4, .8),
      material('#59636b', { roughness: .8, metalness: .25 }), postPositions.length);
    const postTransform = new THREE.Object3D();
    postPositions.forEach((point, i) => {
      postTransform.position.set(point.x, track.heightAt(point.x, point.y) + 1.9, point.y);
      postTransform.rotation.y = -point.angle; postTransform.updateMatrix();
      posts.setMatrixAt(i, postTransform.matrix);
    });
    posts.name = 'circuit-guardrail-posts'; posts.computeBoundingSphere(); scene.add(posts);

    // Modelos low-poly: comprimento e largura seguem o desenho original (16 × 9).
    function roundedBox(width, height, depth, radius) {
      const key=[width,height,depth,radius].join(":");
      if(roundedShapes.has(key))return roundedShapes.get(key);
      const geometry = new THREE.BoxGeometry(width, height, depth, 6, 4, 4);
      const position = geometry.attributes.position, normals = geometry.attributes.normal;
      const point = new THREE.Vector3(), center = new THREE.Vector3(), normal = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i);
        center.set(Math.max(-width / 2 + radius, Math.min(width / 2 - radius, point.x)),
          Math.max(-height / 2 + radius, Math.min(height / 2 - radius, point.y)),
          Math.max(-depth / 2 + radius, Math.min(depth / 2 - radius, point.z)));
        normal.copy(point).sub(center).normalize();
        point.copy(center).addScaledVector(normal, radius);
        position.setXYZ(i, point.x, point.y, point.z);
        normals.setXYZ(i, normal.x, normal.y, normal.z);
      }
      roundedShapes.set(key,geometry);
      return geometry;
    }
    // Recortes reais na carroceria: a roda cabe dentro da caixa sem atravessar a lataria.
    const bodyOutline = new THREE.Shape();
    const archRadius = 2.05, archAngle = Math.asin(0.25 / archRadius);
    bodyOutline.moveTo(-8, -1.6); bodyOutline.lineTo(-5 - Math.cos(archAngle) * archRadius, -1.6);
    bodyOutline.absarc(-5, -1.35, archRadius, Math.PI + archAngle, -archAngle, true);
    bodyOutline.lineTo(5 - Math.cos(archAngle) * archRadius, -1.6);
    bodyOutline.absarc(5, -1.35, archRadius, Math.PI + archAngle, -archAngle, true);
    bodyOutline.lineTo(8, -1.6); bodyOutline.lineTo(8, 1.2);
    bodyOutline.quadraticCurveTo(8, 1.6, 7.6, 1.6); bodyOutline.lineTo(-7.6, 1.6);
    bodyOutline.quadraticCurveTo(-8, 1.6, -8, 1.2); bodyOutline.closePath();
    const bodyGeometry = new THREE.ExtrudeGeometry(bodyOutline, { depth: 7.8, bevelEnabled: true,
      bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 16, steps: 1 });
    bodyGeometry.translate(0, 0, -3.9);
    const cabinGeometry = new THREE.BoxGeometry(7.5, 2.7, 6.5);
    const cabinVertices = cabinGeometry.attributes.position;
    for (let i = 0; i < cabinVertices.count; i++) {
      if (cabinVertices.getY(i) > 0) {
        cabinVertices.setX(i, cabinVertices.getX(i) * 0.72 - 0.45);
        cabinVertices.setZ(i, cabinVertices.getZ(i) * 0.88);
      }
    }
    cabinGeometry.computeVertexNormals();
    const roofGeometry = roundedBox(5.5, 0.5, 5.8, 0.2);
    const wheelRadius = 1.65;
    const wetBandGeometry = new THREE.TorusGeometry(wheelRadius * .86, .045, 4, 24);
    const wetBandMaterial = material('#57b8ed', { roughness: .8 });
    const dryBandMaterial = material('#48db86', { roughness: .8 });
    const damperMaterial = material('#d4a83e', { metalness: .65, roughness: .32 });
    const springMaterial = material('#dc5551', { metalness: .55, roughness: .35 });
    const suspensionCylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
    const coilPoints = Array.from({ length: 97 }, (_, i) => {
      const t = i / 96, angle = t * Math.PI * 12;
      return new THREE.Vector3(Math.cos(angle) * .25, t, Math.sin(angle) * .25);
    });
    const springGeometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints), 96, .045, 4, false);
    const suspensionUp = new THREE.Vector3(0, 1, 0);
    const suspensionBottom = new THREE.Vector3(), suspensionTop = new THREE.Vector3();
    const suspensionDelta = new THREE.Vector3(), suspensionInner = new THREE.Vector3();
    const suspensionOuter = new THREE.Vector3(), suspensionSpan = new THREE.Vector3();
    const contactPoint = new THREE.Vector3(), carUp = new THREE.Vector3();
    const tireSides = [-.6, .6];
    const tireSamples = Array.from({ length: 16 }, (_, i) => [
      Math.cos(i * Math.PI / 8) * wheelRadius, Math.sin(i * Math.PI / 8) * wheelRadius,
    ]);
    function placeSuspension(wheel) {
      const { strut, arms, pivot, x, z } = wheel;
      const bottom = suspensionBottom.set(x, pivot.position.y + .15, z - Math.sign(z) * .15);
      const top = suspensionTop.set(x - .2, 3.4, z - Math.sign(z) * .4);
      const delta = suspensionDelta.copy(top).sub(bottom);
      strut.position.copy(bottom);
      strut.scale.y = Math.max(.25, delta.length());
      strut.quaternion.setFromUnitVectors(suspensionUp, delta.normalize());
      arms.forEach((arm, i) => {
        const inner = suspensionInner.set(x + (i ? .75 : -.75), 1.15, Math.sign(z) * 2.6);
        const outer = suspensionOuter.copy(bottom); outer.y -= .25;
        const span = suspensionSpan.copy(outer).sub(inner);
        arm.position.copy(inner).add(outer).multiplyScalar(.5);
        arm.scale.set(.075, span.length(), .075);
        arm.quaternion.setFromUnitVectors(suspensionUp, span.normalize());
      });
    }
    function buildTire(segments) {
      const core = new THREE.CylinderGeometry(rallyRoad ? wheelRadius - .14 : wheelRadius, rallyRoad ? wheelRadius - .14 : wheelRadius, 1.2, segments);
      core.rotateX(Math.PI / 2);
      if (!rallyRoad) return core;

      // Staggered chevrons and shoulder blocks share one indexed mesh per quality.
      // Keep the tips inside the original contact radius, including their corners.
      const positions = [...core.attributes.position.array], uv = [...core.attributes.uv.array];
      const indices = [...core.index.array];
      const rows = segments === 32 ? 20 : 16;
      const block = new THREE.BoxGeometry(1,1,1);
      const point = new THREE.Vector3();
      for (let i = 0; i < rows; i++) for (const side of [-1,1]) {
        const angle = (i + (side > 0 ? .42 : 0)) * Math.PI * 2 / rows;
        const base = positions.length / 3;
        for (let v = 0; v < block.attributes.position.count; v++) {
          point.fromBufferAttribute(block.attributes.position, v);
          const x = point.x * (4.9 / rows) + side * point.z * .18;
          const y = Math.sqrt(wheelRadius * wheelRadius - x * x) + (point.y - .5) * .20;
          positions.push(x*Math.cos(angle)-y*Math.sin(angle), x*Math.sin(angle)+y*Math.cos(angle), side*.34+point.z*.60);
          uv.push(.5 + point.x*.025, .52 + point.z*.08);
        }
        for (const index of block.index.array) indices.push(base + index);
      }
      block.dispose();
      core.dispose();
      const tread = new THREE.BufferGeometry();
      tread.name = 'rally-knobby-tire';
      tread.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      tread.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      tread.setIndex(indices);
      tread.computeVertexNormals();
      return tread;
    }
    const wheelGeometry = buildTire(16);
    const ultraWheelGeometry = buildTire(32);
    const treadPixels = new Uint8Array(128 * 64 * 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
      const groove = rallyRoad ? (Math.abs(y-32)<3 || (x+Math.floor(Math.abs(y-32)/5))%8<2) : y % 16 < 2 || (x + Math.floor(y / 4)) % 16 < 2;
      const shade = groove ? 65 : (rallyRoad ? 210 : 155) + random() * 15;
      treadPixels.set([shade, shade, shade, 255], (y * 128 + x) * 4);
    }
    const treadMap = new THREE.DataTexture(treadPixels, 128, 64);
    treadMap.wrapS = treadMap.wrapT = THREE.RepeatWrapping;
    treadMap.magFilter = THREE.LinearFilter; treadMap.minFilter = THREE.LinearMipmapLinearFilter;
    treadMap.generateMipmaps = true; treadMap.needsUpdate = true; textures.push(treadMap);
    const tireRubber = material('#292c30', { map: treadMap, bumpMap: treadMap, bumpScale: 0.035, roughness: 0.98 });
    const hubGeometry = new THREE.CylinderGeometry(1.05, 1.05, 1.24, 24);
    hubGeometry.rotateX(Math.PI / 2);
    const rotor = material('#414b56', { metalness: .55, roughness: .55 });
    // One shared casting per design, mirrored on the other side of the wheel.
    const rimDesigns = new Map([
      ['stock', [6, [[.21,-.1],[1.05,-.075],[1.05,.075],[.21,.1]]]],
      ['split', [8, [[.21,-.06],[.85,-.12],[1.05,-.12],[1.05,.12],[.85,.12],[.21,.06]]]],
      ['mesh', [12, [[.22,-.045],[1.05,-.055],[1.05,.055],[.22,.045]]]],
      ['star', [5, [[.2,-.14],[.42,-.16],[1.05,-.075],[1.05,.075],[.42,.16],[.2,.14]]]],
      ['turbine', [7, [[.21,-.09],[.6,-.04],[1.04,.08],[.97,.39],[.67,.19],[.21,.075]]]],
      ['fork', [5, [[.21,-.09],[.54,-.09],[.99,-.34],[1.03,-.2],[.65,0],[1.03,.2],[.99,.34],[.54,.09],[.21,.09]]]],
    ]);
    const rimCastings = new Map();
    function rimCasting(style) {
      if (!rimDesigns.has(style)) style = 'stock';
      if (rimCastings.has(style)) return rimCastings.get(style);
      const [count, outline] = rimDesigns.get(style);
      const hub = new THREE.Shape();
      hub.absarc(0, 0, .26, 0, Math.PI * 2);
      const bore = new THREE.Path();
      bore.absarc(0, 0, .112, 0, Math.PI * 2, true);
      hub.holes.push(bore);
      const shapes = [hub];
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count;
        const c = Math.cos(angle), s = Math.sin(angle);
        shapes.push(new THREE.Shape(outline.map(([x,y]) => new THREE.Vector2(x*c-y*s, x*s+y*c))));
      }
      const geometry = new THREE.ExtrudeGeometry(shapes, {depth:.07, bevelEnabled:false, curveSegments:8});
      geometry.name = style;
      rimCastings.set(style, geometry);
      return geometry;
    }
    const hotRotor=material('#ff6727',{emissive:'#ff3006',emissiveIntensity:1.4});
    const warmRotor=material('#b64425',{emissive:'#b62d08',emissiveIntensity:.55});
    const rimGeometry = new THREE.TorusGeometry(1.05, 0.07, 6, 24);
    const sidewallGeometry = new THREE.TorusGeometry(1.46, 0.09, 6, 24);
    const alloy = material('#c5ced8', { metalness: 0.8, roughness: 0.3 });
    const headlights = material('#e8f6ff', { emissive: '#b9ddff', emissiveIntensity: 0.6, roughness: 0.18 });
    const grilleGeometry = new THREE.BoxGeometry(0.2, 0.9, 4.6);
    const exhaustGeometry = new THREE.CylinderGeometry(0.35, 0.35, 1, 12);
    exhaustGeometry.rotateZ(Math.PI / 2);
    const bumperGeometry = new THREE.BoxGeometry(0.5, 0.8, 7.6);
    const lampGeometry = new THREE.BoxGeometry(0.4, 1, 2);
    const spoilerGeometry = new THREE.BoxGeometry(1.5, 0.7, 10);
    const stripeGeometry = new THREE.BoxGeometry(15.4, 0.04, 1.2);
    const roofStripeGeometry = new THREE.BoxGeometry(5.55, 0.08, 1.2);
    const models = [];
    // Pools fixos: efeitos não criam objetos ou texturas a cada quadro.
    const fxTransform = new THREE.Object3D();
    const skidPool = [], smokePool = [], sprayPool = [], exhaustPool = [];
    let skidIndex = 0, smokeIndex = 0, sprayIndex = 0, exhaustIndex = 0;
    const skids = options.racePresentation ? new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.025, 1),
      new THREE.MeshBasicMaterial({ color: '#181b1e', transparent: true, opacity: 0.5, depthWrite: false }), 256) : null;
    const smoke = options.racePresentation ? new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: '#d2d4d4', transparent: true, opacity: 0.16, depthWrite: false }), 48) : null;
    const spray = options.racePresentation ? new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4),
      new THREE.MeshBasicMaterial({ color: '#bdd5dd', transparent: true, opacity: 0.24, depthWrite: false }), 192) : null;
    // Uma textura pequena e um único lote para todos os escapamentos próximos.
    let exhaust = null, dust = null, dustIndex = 0;
    const dustPool = [];
    if (options.racePresentation) {
      const pixels = new Uint8Array(32 * 32 * 4);
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        const radius = Math.hypot((x - 15.5) / 15.5, (y - 15.5) / 15.5);
        pixels.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - radius) ** 2)], (y * 32 + x) * 4);
      }
      const map = new THREE.DataTexture(pixels, 32, 32);
      map.magFilter = map.minFilter = THREE.LinearFilter;
      map.needsUpdate = true; textures.push(map);
      exhaust = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ color: '#c5cbd0', map, transparent: true, opacity: .20, depthWrite: false }), 48);
      exhaust.name = 'engine-exhaust-smoke';
      if (rallyRoad && !options.menuPreview && options.speedEffects !== false) {
        dust = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({color:'#ffdc9e',map,transparent:true,opacity:.65,depthWrite:false,side:THREE.DoubleSide}),64);
        dust.name = 'rally-dirt-dust';
      }
    }
    if (spray) spray.name = 'tire-water-spray';
    if (smoke) smoke.name = 'tire-dry-smoke';
    if (skids) skids.name = 'tire-dry-marks';
    for (const pool of [skids, smoke, spray, exhaust, dust]) {
      if (!pool) continue;
      fxTransform.scale.setScalar(0); fxTransform.updateMatrix();
      for (let i = 0; i < pool.count; i++) pool.setMatrixAt(i, fxTransform.matrix);
      pool.frustumCulled = false;
      scene.add(pool);
    }
    function updateTireEffects() {
      const now = Date.now();
      for (const [mesh, pool, lifetime] of [[skids, skidPool, 12000], [smoke, smokePool, 1300], [spray, sprayPool, 450], [exhaust, exhaustPool, 650], [dust, dustPool, 390]]) {
        if (!mesh) continue;
        const expired = mesh.userData.expiredEffects ||= new WeakSet();
        let changed = false, active = false;
        pool.forEach((effect, i) => {
          if (expired.has(effect)) return;
          const age = Math.min(1, (now - effect.at) / (effect.lifetime || lifetime));
          if (age >= 1) expired.add(effect);
          else active = true;
          changed = true;
          fxTransform.position.set(effect.x, effect.y + (mesh === smoke ? age * 4 : 0), effect.z);
          fxTransform.rotation.set(effect.bank, -effect.angle, effect.pitch, 'YZX');
          if (mesh === dust) {
            const spread=effect.side*(.5+age*5);
            fxTransform.position.x+=age*effect.dx-Math.sin(effect.angle)*spread;
            fxTransform.position.z+=age*effect.dz+Math.cos(effect.angle)*spread;
            fxTransform.position.y+=age*1.4;
            fxTransform.quaternion.copy(camera.quaternion);
            const size=effect.size*(.88+age*2.1)*(1-age);
            fxTransform.scale.set(size*1.3,size*.70,1);
          } else if (mesh === exhaust) {
            const travel = age * effect.drift;
            fxTransform.position.x += Math.cos(effect.angle) * travel;
            fxTransform.position.z += Math.sin(effect.angle) * travel;
            fxTransform.position.y += age * .9;
            fxTransform.quaternion.copy(camera.quaternion);
            const size = (1 + age * 2.2) * (1 - age) * effect.size;
            fxTransform.scale.setScalar(size);
          } else if (mesh === spray) {
            const trail = age * (effect.burst ? 6 : 3.5);
            const spread = age * (effect.spread || 0);
            fxTransform.position.x -= Math.cos(effect.angle) * trail + Math.sin(effect.angle) * spread;
            fxTransform.position.z += -Math.sin(effect.angle) * trail + Math.cos(effect.angle) * spread;
            fxTransform.position.y += Math.sin(age * Math.PI) * (effect.lift || .85);
            const size = effect.size * (1 - age);
            fxTransform.scale.set(size * 2.4, size * .65, size);
          } else if (mesh === smoke) fxTransform.scale.setScalar((1 + age * 3) * (1 - age));
          else fxTransform.scale.set(effect.length, 1, 0.95 * (1 - age));
          fxTransform.updateMatrix(); mesh.setMatrixAt(i, fxTransform.matrix);
        });
        mesh.visible = active && (mesh !== exhaust || options.speedEffects !== false);
        if (changed) mesh.instanceMatrix.needsUpdate = true;
      }
    }

    function createRaceWheel(parent, side = 0) {
      const wheel=addMesh(options.quality === 'ultra' ? ultraWheelGeometry : wheelGeometry,tireRubber,parent);
      wheel.userData.raceWheel=true;
      addMesh(hubGeometry,rubber,wheel).userData.performanceDetail=true;
      for(const face of [-1,1]){
        const spokes = addMesh(rimCasting('stock'), alloy, wheel, [0,0,face*.71]);
        if (face < 0) spokes.rotation.y = Math.PI;
        spokes.userData.rimColor = spokes.userData.wheelFace = true;
        spokes.userData.performanceDetail = !!side && face !== side;
        const rim=addMesh(rimGeometry,alloy,wheel,[0,0,face*.71]);rim.userData.rimColor=true;rim.userData.performanceDetail=!!side&&face!==side;
        addMesh(sidewallGeometry,tireRubber,wheel,[0,0,face*.56]).userData.performanceDetail=true;
        const band=addMesh(wetBandGeometry,dryBandMaterial,wheel,[0,0,face*.65]);
        band.userData.tyreBand=true;band.userData.performanceDetail=!!side&&face!==side;
      }
      return wheel;
    }
    function wheelCompound(wheel,compound){
      for(const part of wheel.children)if(part.userData.tyreBand)part.material=compound==='wet'?wetBandMaterial:dryBandMaterial;
    }
    function pitPhase(time, start, duration) {
      const t = clamp((time - start) / duration, 0, 1);
      return t * t * (3 - 2 * t);
    }
    // Build the open body and the ninth crew member only on the first pit visit.
    function createEngineService(model, crew, helper, helmet) {
      const bay = new THREE.Group();
      const hood = new THREE.Group();
      model.group.add(bay);
      hood.position.set(2.55, 4.61, 0);
      hood.userData.pitHood = true;
      bay.add(hood);
      const panels = [];
      const box = (parent, size, position, surface) => {
        const mesh = addMesh(new THREE.BoxGeometry(...size), surface, parent, position);
        if (surface === model.body.material) panels.push(mesh);
        return mesh;
      };
      // Retain the wheel arches on both sides, leaving a real opening over the engine.
      const side = new THREE.ExtrudeGeometry(bodyOutline, {depth:.65, bevelEnabled:false, curveSegments:16});
      for (const z of [-3.95, 3.3]) panels.push(addMesh(side, model.body.material, bay, [0,3,z]));
      const rear = new THREE.Shape();
      rear.moveTo(-8,-1.6);
      rear.absarc(-5,-1.35,archRadius,Math.PI+archAngle,-archAngle,true);
      rear.lineTo(2.55,-1.6); rear.lineTo(2.55,1.6); rear.lineTo(-8,1.6); rear.closePath();
      panels.push(addMesh(new THREE.ExtrudeGeometry(rear,{depth:6.6,bevelEnabled:false,curveSegments:16}),
        model.body.material,bay,[0,3,-3.3]));
      box(bay,[10.25,.04,1.2],[-2.575,4.62,0],model.playerStripe);
      box(bay,[5.4,.25,6.6],[5.25,2.05,0],rubber);
      box(bay,[.32,2.95,6.6],[7.84,2.95,0],model.body.material);
      box(hood,[5.45,.17,6.6],[2.725,0,0],model.body.material);
      box(hood,[5.15,.04,1.2],[2.575,.1,0],model.playerStripe);
      box(hood,[4.7,.09,5.8],[2.7,-.12,0],rubber);
      box(bay,[3.35,1.65,3.25],[4.9,3.05,0],alloy);
      box(bay,[3.45,.38,2.2],[4.9,4,0],rubber);
      for (let x=3.8;x<6.4;x+=.65) box(bay,[.28,.13,2.1],[x,4.24,0],alloy);
      box(bay,[1.42,1.32,1.12],[6.35,3.22,-2.15],helmet);
      const gold = material('#f3ab32');
      addMesh(new THREE.CylinderGeometry(.36,.36,.2,12),gold,bay,[6.45,3.95,-2.15]);

      // The jack occupies the centre. Approach the front from the camera side.
      const person = helper.clone(true);
      delete person.userData.tyreAssistant;
      person.userData.engineMechanic = true;
      person.remove(person.getObjectByName('wheel-tools'));
      const uniform = helper.children[0].material;
      person.traverse(part => { if(part.material === uniform) part.material = gold; });
      person.rotation.y = Math.PI / 2;
      person.scale.setScalar(1.24);
      crew.add(person);
      const sleeve = new THREE.CylinderGeometry(.23,.265,1,8);
      const arms = [-1,1].map(sign => ({
        sign, upper:addMesh(sleeve,gold,crew), lower:addMesh(sleeve,alloy,crew),
        glove:addMesh(roundedBox(.48,.46,.44,.13),rubber,crew)
      }));
      const wrench = new THREE.Group();
      arms[0].glove.add(wrench);
      box(wrench,[.58,.12,.17],[-.22,-.09,0],alloy);
      addMesh(new THREE.CylinderGeometry(.13,.13,.56,8),alloy,wrench,[-.45,-.32,0]);
      return {bay,hood,panels,person,arms,wrench};
    }

    const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), armDelta = new THREE.Vector3();
    function poseArm(mesh, a, b) {
      armDelta.subVectors(b,a);
      mesh.scale.y = armDelta.length();
      mesh.position.lerpVectors(a,b,.5);
      mesh.quaternion.setFromUnitVectors(suspensionUp,armDelta.normalize());
    }
    function serviceEngine(team, time, lift) {
      const {hood,person,arms} = team;
      const approach = pitPhase(time,0,.45) * (1-pitPhase(time,7.55,.45));
      const open = pitPhase(time,.43,.98) * (1-pitPhase(time,6.59,.98));
      const work = pitPhase(time,1.45,.65) * (1-pitPhase(time,5.9,.65));
      hood.rotation.z = open * 1.18;
      team.wrench.visible = work > .85;
      team.wrench.rotation.y = Math.sin(time*9)*.38;
      person.position.set(11.7-approach*2.66,0,-2.05);
      const reach = pitPhase(time,.08,.35) * (1-pitPhase(time,7.57,.35));
      // Release the hood after the initial push and catch it again as it closes.
      const push = Math.min(open*4,1);
      const angle = .295*push;
      const release = pitPhase(open,.25,.55);
      person.rotation.order = 'ZXY';
      person.rotation.z = .065*work;
      for(const {sign,upper,lower,glove} of arms) {
        shoulder.set(person.position.x-.24*work,3.72,person.position.z+.88*sign);
        const stroke = Math.sin(time*9+sign)*work;
        glove.position.set(
          person.position.x-.55 + reach*(2.55+5.45*Math.cos(angle)-person.position.x+.55)+release*.42-work*1.36,
          2.36 + reach*(4.58+5.45*Math.sin(angle)-2.36) - release*1.28 + lift + stroke*.08,
          person.position.z+sign*(.65-.28*work));
        elbow.lerpVectors(shoulder,glove.position,.5);
        elbow.y -= .48; elbow.z += sign*.28;
        poseArm(upper,shoulder,elbow);
        poseArm(lower,elbow,glove.position);
      }
    }
    function createFuelService(model) {
      const station = new THREE.Group();
      model.crew.add(station);
      const helper = model.mechanics.find(m => m.side === 1).helper;
      const person = helper.clone(true), suit = helper.children[0].material;
      const green = material('#13ae83'), amber = material('#ffb633');
      person.userData = { fuelMechanic:true };
      person.remove(person.getObjectByName('wheel-tools'));
      person.traverse(p => { if(p.material === suit) p.material = green; });
      person.scale.setScalar(1.16);
      person.rotation.y = -2.04;
      station.add(person);
      const sleeve = new THREE.CylinderGeometry(.21,.25,1,8);
      const arms = [-1,1].map(sign => ({
        sign, upper:addMesh(sleeve,green,station), lower:addMesh(sleeve,alloy,station),
        glove:addMesh(roundedBox(.48,.44,.44,.12),rubber,station)
      }));
      // Quick coupling on the rear quarter, clear of the wheel extraction path.
      const port = addMesh(new THREE.CylinderGeometry(.42,.42,.14,16),alloy,station,[-7.32,4,-4]);
      port.rotation.x = Math.PI/2;
      const nozzle = new THREE.Group();
      nozzle.userData.fuelNozzle = true;
      station.add(nozzle);
      const pipe = new THREE.CylinderGeometry(.2,.2,.88,12);
      addMesh(pipe,alloy,nozzle,[0,0,-.44]).rotation.x = Math.PI/2;
      addMesh(roundedBox(.58,.54,1,.12),amber,nozzle,[0,0,-1.13]);
      addMesh(roundedBox(.36,.74,.35,.08),rubber,nozzle,[0,-.43,-1.3]);
      const tank = new THREE.CylinderGeometry(.85,.85,3.25,16);
      addMesh(tank,green,station,[-12.8,1.75,-7.7]);
      for(const y of [.25,2.6,3.3])
        addMesh(new THREE.CylinderGeometry(.88,.88,.17,16),alloy,station,[-12.8,y,-7.7]);
      const hose = new THREE.InstancedMesh(new THREE.CylinderGeometry(.15,.15,1,8),rubber,18);
      hose.frustumCulled = false;
      station.add(hose);
      const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(),new THREE.Vector3(),
        new THREE.Vector3(-12.8,.2,-9),new THREE.Vector3(-12.8,3.35,-7.7));
      const a = new THREE.Vector3(), b = new THREE.Vector3(), segment = new THREE.Object3D();
      return {station, update(time,lift){
        const approach = pitPhase(time,0,1.1)*(1-pitPhase(time,6.9,1.1));
        const connected = pitPhase(time,1.1,.4)*(1-pitPhase(time,6.5,.4));
        person.position.set(-11.55+1.9*approach,0,-5.75);
        person.rotation.z = -.1*approach;
        port.position.y = 4+lift;
        const tip = nozzle.position;
        tip.set(person.position.x+1.55+.78*approach,3.2+approach*(.8+lift),-5.04+connected);
        for(const {sign,upper,lower,glove} of arms){
          shoulder.set(person.position.x+.32*approach+.33*sign,3.48,-5.75-.74*sign);
          glove.position.set(tip.x-.18,tip.y-(sign>0?.4:.08),tip.z-(sign>0?1.29:.56));
          elbow.lerpVectors(shoulder,glove.position,.5);
          elbow.y-=.44; elbow.z-=sign*.22;
          poseArm(upper,shoulder,elbow);poseArm(lower,elbow,glove.position);
        }
        curve.v0.set(tip.x,tip.y,tip.z-1.58);
        curve.v1.set(tip.x-1.4,tip.y+.6,tip.z-2.4);
        a.copy(curve.v0);
        for(let i=0;i<hose.count;i++){
          curve.getPoint((i+1)/hose.count,b);
          poseArm(segment,a,b);segment.scale.y+=.045;
          segment.updateMatrix();hose.setMatrixAt(i,segment.matrix);a.copy(b);
        }
        hose.instanceMatrix.needsUpdate=true;
      }};
    }

    // Three still visits invisible descendants during matrix updates.
    function skipHiddenCrew(force) {
      if(this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this,force);
    }
    // Each uniform uses the same rigid trim. Keep the articulated limbs,
    // suit and helmet independent for animation and team colours.
    function batchUniform(person, side){
      const fabric=person.children[0].material;
      const parts=person.children.filter(p=>p.isMesh && !p.userData.pitBody &&
        p.material!==fabric && p.geometry.type!=='TubeGeometry');
      combinePitDetails(person, side, parts);
    }
    function updatePitCrew(model, active, time, lift, car) {
      if (!active) {
        if (model.crew?.visible) {
          model.crew.visible = model.serviceTeam.bay.visible = false;
          model.serviceTeam.hood.rotation.z = 0;
          model.body.visible = model.stripes[0].visible = true;
        }
        return;
      }
      if (!model.crew) {
        const crew = new THREE.Object3D(); crew.userData.pitCrew = true; crew.updateMatrixWorld = skipHiddenCrew; model.group.add(crew);
        const suit = material('#c92d42', { roughness: .82 }), helmet = material('#f5f2e3', { roughness: .28 }),
          visor = material('#102432', { metalness: .45, roughness: .15 }), trim = material('#233344');
        model.mechanics = [];
        for (const x of [-5, 5]) for (const side of [-1, 1]) {
          const person = new THREE.Object3D(); crew.add(person);
          addMesh(roundedBox(1.45, 1.8, 1, 0.28), suit, person, [0, 2.45, 0]).userData.pitBody = true;
          addMesh(roundedBox(1.4, .18, 1.02, .06), trim, person, [0, 1.65, 0]);
          addMesh(roundedBox(.1, 1.35, .06, .02), helmet, person, [0, 2.45, -side * .52]);
          addMesh(roundedBox(.42, .24, .06, .04), helmet, person, [-.4, 2.85, -side * .52]);
          addMesh(new THREE.CylinderGeometry(.28, .32, .35, 12), trim, person, [0, 3.45, 0]);
          addMesh(new THREE.SphereGeometry(.69, 20, 14), helmet, person, [0, 3.98, 0]).userData.pitBody = true;
          addMesh(roundedBox(1.08, .43, .34, .15), visor, person, [0, 4.04, -side * .51]);
          addMesh(roundedBox(.78, .15, .27, .06), trim, person, [0, 3.69, -side * .52]);
          for (const leg of [-1, 1]) {
            addMesh(roundedBox(.55, 1.4, .6, .18), suit, person, [leg * .4, .95, 0]);
            addMesh(roundedBox(.48, .42, .22, .08), trim, person, [leg * .4, .85, -side * .31]);
            addMesh(roundedBox(.6, .38, .95, .13), rubber, person, [leg * .4, .21, -side * .2]);
            addMesh(roundedBox(.48, .42, .9, .15), helmet, person, [leg * .76, 3, 0]);
          }
          const arms = new THREE.Object3D(); arms.name = 'wheel-tools'; person.add(arms); arms.position.y = 2.65;
          for (const arm of [-1, 1]) {
            const mesh = addMesh(roundedBox(.4, .46, 1.3, .16), suit, arms, [arm * .68, -.15, -side * .5]);
            mesh.rotation.x = side * 0.2;
            addMesh(roundedBox(.43, .4, .42, .13), rubber, arms, [arm * .63, -.23, -side * 1.12]);
          }
          // Um auxiliar por roda: mesmo acabamento, uniforme azul e mãos livres para transportá-la.
          batchUniform(person,side);
          const helper = person.clone(true);
          helper.userData.tyreAssistant = true;
          const helperSuit = material('#28658c', { roughness: .82 });
          helper.traverse((part) => { if (part.material === suit) part.material = helperSuit; });
          crew.add(helper);
          const tool = new THREE.Object3D(); arms.add(tool); tool.position.set(.55, -.16, -side * 1.25);
          addMesh(roundedBox(.48, .48, .64, .13), helmet, tool);
          const barrel = addMesh(new THREE.CylinderGeometry(.17, .21, .52, 16), alloy, tool, [0, 0, -side * .42]);
          barrel.rotation.x = Math.PI / 2;
          const socket = addMesh(new THREE.CylinderGeometry(.13, .13, .24, 6), trim, tool, [0, 0, -side * .78]);
          socket.rotation.x = Math.PI / 2;
          addMesh(roundedBox(.23, .58, .27, .07), rubber, tool, [0, -.4, .05]);
          const hose = new THREE.CatmullRomCurve3([new THREE.Vector3(.55, 1.9, -side * 1.2),
            new THREE.Vector3(1.25, .7, -side * .3), new THREE.Vector3(1.2, .15, side * 1),
            new THREE.Vector3(-.3, .12, side * 1.7)]);
          addMesh(new THREE.TubeGeometry(hose, 16, .055, 6, false), rubber, person);
          person.userData.pitMechanic = true;
          const spare = createRaceWheel(crew);
          spare.position.set(-.8,1.3,-side*.8);
          const delivery = spare.clone(true); crew.add(delivery);
          delivery.userData.deliveryWheel = true;
          model.mechanics.push({ person, arms, tool, socket, spare, helper, delivery, x, side });
        }
        addMesh(roundedBox(3, 0.4, 2.5, 0.15), suit, crew, [9.2, 0.3, 0]);
        model.jack = addMesh(new THREE.BoxGeometry(0.6, 1, 0.6), alloy, crew, [8, 0.6, 0]);
        const handle = addMesh(new THREE.CylinderGeometry(0.13, 0.13, 4, 8), helmet, crew, [10.5, 1.5, 0]);
        handle.rotation.z = -0.6;
        model.serviceTeam = createEngineService(model, crew, model.mechanics.find(m => m.side === 1).helper, helmet);
        model.crew = crew;
      }
      model.crew.visible = true; model.crew.position.y = -lift;
      model.body.visible = model.stripes[0].visible = false;
      model.serviceTeam.bay.visible = true;
      serviceEngine(model.serviceTeam, time, lift);
      if(Number.isFinite(car.fuelLevel)){
        model.fuelTeam ||= createFuelService(model);
        model.fuelTeam.station.visible = true;
        model.fuelTeam.update(time,lift);
      } else if(model.fuelTeam) model.fuelTeam.station.visible = false;
      model.jack.scale.y = 0.7 + lift; model.jack.position.y = 0.6 + lift / 2;
      const phase = (start, duration) => pitPhase(time, start, duration);
      const arrival = phase(0, .8) * (1 - phase(7, 1));
      for (const mechanic of model.mechanics) {
        const { person, helper, delivery, spare, x, side } = mechanic;
        // Keep bodies beside the wheel's axial extraction corridor.
        person.position.set(x - 2.8, 0, side * (9.6 - arrival * 2.8));
        person.rotation.y = -side * .72;
        const working = time > 1.5 && time < 5.8;
        mechanic.arms.rotation.x = side * Math.sin(time * 24) * (working ? .015 : 0);
        mechanic.socket.rotation.y = working ? time * 24 : 0;

        const approach = phase(.8, 1.6);
        const cross = phase(4.2, 1);
        const collect = phase(5.2, .6);
        const leave = phase(5.8, 2);
        // The assistant walks behind the service area, never through the hub.
        helper.position.set(x + 3.6 - cross * 7.4, 0,
          side * (12.8 - approach * 3.5 + phase(4, .2) * 3.5 - collect * 1.7 + leave * 3));
        const handoff = phase(3.2, 1);
        delivery.geometry = spare.geometry = options.quality === 'ultra' ? ultraWheelGeometry : wheelGeometry;
        wheelCompound(spare, car.tyreCompound);
        wheelCompound(delivery, time >= 4.5 ? car.tyreCompound : (car.pitCompound || car.tyreCompound));
        const wheelHeight = wheelRadius + .9;
        spare.visible = time >= 3.2 && time < 4.5;
        spare.position.set(x - phase(3.2, .9) * 3.8, wheelHeight - .9 * phase(3.2, .9), side * 9.3);
        // At 3.2s the removed wheel continues from the hub into this same pose.
        // At 4.2s the replacement meets the visible car wheel at z=6.
        delivery.visible = time < 4.2 || time >= 4.5;
        if (time < 4.2) {
          delivery.position.set(x + 3.6 * (1 - handoff), wheelHeight,
            side * ((12.8 - approach * 3.5 - 1.8) * (1 - handoff) + 6 * handoff));
        } else {
          // Swap mesh roles at the parked used wheel, without a visible jump.
          delivery.position.set(x - 3.8, wheelRadius + .9 * phase(5.4, .4), side * (9.3 + leave * 3));
        }
      }
    }


    const safetyLeds=[];
    const safetyYellow=new THREE.MeshBasicMaterial({color:'#ffc638',toneMapped:false});
    const safetyRed=new THREE.MeshBasicMaterial({color:'#ff453d',toneMapped:false});
    const safetyBlue=new THREE.MeshBasicMaterial({color:'#549aff',toneMapped:false});
    const safetyGreen=new THREE.MeshBasicMaterial({color:'#56f3a3',toneMapped:false});
    const safetyOff=new THREE.MeshBasicMaterial({color:'#263739'});
    let safetySignal='off';
    const safetyMotion=window.createNeuroSafetyMotion();
    if(options.racePresentation){
      const postGeo=new THREE.BoxGeometry(.8,16,.8),boardGeo=new THREE.BoxGeometry(1,7,11);
      const dotGeo=new THREE.BoxGeometry(.3,.7,.7),frameMat=material('#152330');
      for(let i=0;i<10;i++){
        const p=track.pointAt(track.length*i/10, -track.halfWidth-14);
        const group=new THREE.Group();group.position.set(p.x,track.heightAt(p.x,p.y),p.y);group.rotation.y=-p.angle;scene.add(group);
        addMesh(postGeo,frameMat,group,[0,8,0]);addMesh(boardGeo,frameMat,group,[0,17,0]);
        const dots=new THREE.InstancedMesh(dotGeo,safetyOff,35),m=new THREE.Matrix4();
        let n=0;for(let y=0;y<5;y++)for(let z=0;z<7;z++)dots.setMatrixAt(n++,m.makeTranslation(-.65,14.6+y*1.2,(z-3)*1.35));
        dots.instanceMatrix.needsUpdate=true;group.add(dots);safetyLeds.push(dots);
      }
    }
    function dressSafetyCar(model){
      if(model.safetyBeacons)return;
      model.group.children.filter(p=>p.userData.raceDecal).forEach(p=>p.visible=false);
      model.safetyBeacons=[];
      const base=addMesh(new THREE.BoxGeometry(2,.4,6),rubber,model.group,[-1,7.6,0]);
      for(const z of [-2,2])model.safetyBeacons.push(addMesh(new THREE.BoxGeometry(1.8,.65,1.8),safetyYellow,model.group,[-1,8.1,z]));
      const label=document.createElement('canvas');label.width=512;label.height=128;
      const ctx=label.getContext('2d');ctx.fillStyle='#111c28';ctx.fillRect(0,0,512,128);
      ctx.fillStyle='#ffd05a';ctx.font='bold 62px sans-serif';ctx.textAlign='center';ctx.fillText('SAFETY CAR',256,82);
      const tex=new THREE.CanvasTexture(label);tex.colorSpace=THREE.SRGBColorSpace;textures.push(tex);
      const mat=new THREE.MeshBasicMaterial({map:tex});
      for(const side of [-1,1]){const panel=addMesh(new THREE.PlaneGeometry(7,1.8),mat,model.group,[0,3,side*4.04]);if(side<0)panel.rotation.y=Math.PI;}
      const rear=addMesh(new THREE.PlaneGeometry(6, .9),mat,model.group,[-8.65,4.65,0]);rear.rotation.y=-Math.PI/2;
    }
    const rideOffset = c => c?.suspension==='low' ? -.24 : c?.suspension==='high' ? .32 : 0;
    const carLooks = new WeakMap();
    const sponsors = {neurodrive:['NEURODRIVE','MOTORSPORT','#9cf0c9'],apex:['APEX','MOTORS','#78d4ef'],pulso:['PULSO','RACING','#ff648c'],vertex:['VERTEX','PERFORMANCE','#f5d676'],nova:['NOVA','ENERGY','#b3fa74'],none:['','','#ffffff']};
    function decorateCar(group, custom = {}, preview = false) {
      const number = Number.isInteger(custom.number) ? custom.number : group.userData.defaultNumber || 1;
      const rim = /^#[0-9a-f]{6}$/i.test(custom.rim || '') ? custom.rim : '#c5ced8';
      const sponsor = sponsors[custom.decal] || sponsors.neurodrive;
      const key = [number,rim,custom.decal,custom.spoiler,custom.wheels,custom.skirts,custom.bumper,custom.sound,custom.suspension,group.children.length].join(':');
      let look = carLooks.get(group);
      if (look?.key === key) return;
      if (!look) {
        const canvas = document.createElement('canvas');canvas.width=512;canvas.height=128;
        const context=canvas.getContext?.('2d');
        look={rim:alloy.clone(),map:context?new THREE.CanvasTexture(canvas):null,context};
        if(look.map){look.map.colorSpace=THREE.SRGBColorSpace;if(!preview)textures.push(look.map);}
        carLooks.set(group,look);
      }
      look.key=key;look.rim.color.set(rim);
      const wing=group.children[5],gt=custom.spoiler==='gt',lip=custom.spoiler==='lip';
      wing.scale.set(gt?1.3:lip?.6:1,gt?.52:lip?.45:1,gt?1.14:lip?.78:1);
      wing.position.y=gt?6.12:lip?4.82:5;
      wing.rotation.z=gt?-.12:0;
      for(const bumper of [group.children[6],group.children[7]]){
        const race=custom.bumper==='race',sport=custom.bumper==='sport';
        bumper.scale.set(race?2:sport?1.5:1,race?1.6:sport?1.3:1,race?1.14:sport?1.06:1);
        bumper.position.y=race?1.4:sport?1.55:1.7;
      }
      const c=look.context;
      if(c){
        c.fillStyle='#101923';c.fillRect(0,0,512,128);
        c.fillStyle='#f7f7f1';c.fillRect(5,5,120,118);
        c.textAlign='center';c.fillStyle='#162537';c.font='bold 82px sans-serif';c.fillText(String(number).padStart(2,'0'),65,93);
        c.fillStyle=sponsor[2];c.fillRect(142,17,6,94);
        c.font='italic bold 38px sans-serif';c.fillText(sponsor[0],330,60);
        c.font='20px sans-serif';c.fillStyle='#ffffff';c.fillText(sponsor[1],330,96);
        look.map.needsUpdate=true;
      }
      group.traverse(part=>{
        if(part.userData.rimColor)part.material=look.rim;
        if (part.userData.wheelFace) part.geometry = rimCasting(custom.wheels);
        if(part.userData.wingSupport)part.visible=custom.spoiler==='gt';
        if(part.userData.tailpipe){
          const scale=custom.sound==='race'?1.6:custom.sound==='sport'?1.24:1;
          part.scale.set(scale,scale,scale);
        }
        if(part.userData.skirt){
          const race=custom.skirts==='race',sport=custom.skirts==='sport';
          part.scale.set(race?1.1:1,race?2.5:sport?1.8:1,race?5:sport?3:1);
          part.position.y=race?1.34:sport?1.55:1.9;
        }
        if(part.userData.raceDecal&&look.map){part.material.map=look.map;part.material.needsUpdate=true;}
      });
    }
    const runningLamp=material('#fffbd6',{emissive:'#ffdf99',emissiveIntensity:.75});
    const highLamp=material('#ffffff',{emissive:'#bde6ff',emissiveIntensity:3});
    const tailLamp=material('#de1e24',{emissive:'#da0905',emissiveIntensity:.6});
    const scuff=material('#90979b',{roughness:1});
    function updateExterior(model,car){
      const damage=car.damage;
      const front=damage?.front||0,rear=damage?.rear||0;
      model.group.children[6].position.x=8.2-front*.09;
      model.group.children[7].position.x=-8.2+rear*.09;
      for(const p of model.marks)p.visible=(damage?.[p.userData.face]||0)>=p.userData.severity;
      const lights=car.lights??(car.night?2:0);
      for(const p of model.lenses)p.material=front===2&&p.position.z>0?rubber:
        lights===3?highLamp:lights===2?headlights:lights===1?runningLamp:alloy;
      for(const p of model.brakes)p.material=rear===2&&p.position.z<0?rubber:
        car.activations[2][1]<0&&car.alive?brakeMaterial:lights?tailLamp:red;
    }
    function createCarModel(index) {
      const group = new THREE.Group();group.userData.defaultNumber=index+1;
      const playerPaint = material('#48e6a4', { metalness: 0.35, roughness: 0.4,
        clearcoat: options.quality === 'performance' ? 0 : options.quality === 'ultra' ? 1 : 0.6, clearcoatRoughness: 0.15,
        envMapIntensity: options.quality === 'ultra' ? 1.4 : 1 });
      const playerStripe = material('#163d33');
      const body = addMesh(bodyGeometry, bodyMaterials[index % 3], group, [0, 3, 0]);
      body.castShadow = true;
      addMesh(cabinGeometry, glass, group, [-1, 5.3, 0]);
      const roof = addMesh(roofGeometry, body.material, group, [-1.45, 6.9, 0]);
      const stripes = [addMesh(stripeGeometry, playerStripe, group, [0, 4.72, 0]),
        addMesh(roofStripeGeometry, playerStripe, group, [-1.45, 7.2, 0])];
      stripes[1].visible = false;
      addMesh(spoilerGeometry, rubber, group, [-7, 5, 0]);
      addMesh(bumperGeometry, rubber, group, [8.2, 1.7, 0]);
      addMesh(bumperGeometry, rubber, group, [-8.2, 1.7, 0]);
      addMesh(grilleGeometry, rubber, group, [8.03, 2.8, 0]);
      for (const side of [-1, 1]) {
        addMesh(exhaustGeometry, alloy, group, [-8.3, 1.9, side * 2.5]).userData.tailpipe=true;
        addMesh(new THREE.BoxGeometry(5, 0.3, 0.15), rubber, group, [0, 1.9, side * 4]).userData.skirt=true;
        const support=addMesh(new THREE.BoxGeometry(.48,1.45,.22),rubber,group,[-7,5.32,side*2.8]);
        support.userData.wingSupport=true;support.visible=false;
      }
      const decalCanvas = document.createElement('canvas');
      decalCanvas.width = 512; decalCanvas.height = 128;
      const decalContext = decalCanvas.getContext?.('2d');
      if (decalContext) {
        decalContext.fillStyle = '#101923'; decalContext.fillRect(0, 0, 512, 128);
        decalContext.fillStyle = '#f7f7f1'; decalContext.fillRect(5, 5, 120, 118);
        decalContext.fillStyle = '#162537'; decalContext.font = 'bold 82px sans-serif';
        decalContext.textAlign = 'center'; decalContext.fillText(String(index + 1).padStart(2, '0'), 65, 93);
        decalContext.fillStyle = '#ffffff'; decalContext.font = 'bold 38px sans-serif';
        decalContext.fillText('NEURODRIVE', 318, 58);
        decalContext.font = '22px sans-serif'; decalContext.fillText('MOTORSPORT', 318, 94);
        const map = new THREE.CanvasTexture(decalCanvas); map.colorSpace = THREE.SRGBColorSpace; textures.push(map);
        const surface = new THREE.MeshStandardMaterial({ map, roughness: 0.35 });
        for (const side of [-1, 1]) {
          const panel = addMesh(new THREE.PlaneGeometry(4.4, 1.3), surface, group, [0, 3, side * 4.015]);
          panel.userData.raceDecal=true;
          if (side < 0) panel.rotation.y = Math.PI;
        }
      }
      // Original decorative housings only: no reflection cameras or textures.
      const mirrorGeometry = new THREE.BoxGeometry(1.4, 0.65, 1.4);
      for (const side of [-1, 1]) {
        const mirror = addMesh(mirrorGeometry, body.material, group, [2, 4.7, side * 4.4]);
        mirror.userData.paint = true;
      }
      const marks=[],lenses=[];
      for(const side of [-1,1]){
        for(const end of [false,true])for(let i=0;i<3;i++){
          const face=end?(side>0?'front':'rear'):(side>0?'right':'left');
          const mark=addMesh(new THREE.BoxGeometry(end?.045:1.9-i*.35,.056,end?1.35-i*.2:.045),
            i===1?rubber:scuff,group,end?[side*8.12,2.25+i*.11,2.78]:[.65+i*.18,2.22+i*.11,side*4.06]);
          if(end)mark.rotation.x=.12;else mark.rotation.z=-.1;
          mark.userData.face=face;mark.userData.severity=i===2?2:1;mark.userData.scuff=true;
          mark.visible=false;marks.push(mark);
        }
      }
      const frontWheels = [], wheels = [];
      for (const x of [-5, 5]) {
        for (const z of [-4, 4]) {
          // Fundo e revestimento da caixa permanecem no carro quando a roda é removida.
          const side = Math.sign(z);
          const lining = material('#171d23', { roughness: .96, side: THREE.DoubleSide });
          const well = new THREE.Shape(), angle = Math.asin(.25 / 1.98);
          well.moveTo(-Math.cos(angle) * 1.98, -.25);
          well.absarc(0, 0, 1.98, Math.PI + angle, -angle, true);
          well.closePath();
          const back = addMesh(new THREE.ExtrudeGeometry(well, { depth: .65, bevelEnabled: false, curveSegments: 16 }),
            lining, group, [x, wheelRadius, side * 3.05]);
          if (side < 0) back.rotation.y = Math.PI;
          back.userData.wheelWell = true;
          const disc = addMesh(new THREE.CylinderGeometry(.82, .82, .14, 24), rotor,
            group, [x, wheelRadius, side * 3.72]);
          disc.rotation.x = Math.PI / 2;
          const caliper = addMesh(roundedBox(.3, .65, .05, .02), red, group, [x + .65, wheelRadius, side * 3.76]);
          const hub = addMesh(new THREE.CylinderGeometry(.2, .2, .3, 12), alloy,
            group, [x, wheelRadius, side * 3.85]);
          hub.rotation.x = Math.PI / 2;
          const pivot = new THREE.Group();
          pivot.position.set(x, wheelRadius, z); pivot.userData.wheelPivot = true; group.add(pivot);
          const wheel = createRaceWheel(pivot,side);
          // Freio e cubo acompanham a roda, não a inclinação da carroceria.
          for (const part of [disc, caliper, hub]) {
            part.userData.performanceDetail = true;
            part.position.sub(pivot.position);
            pivot.add(part);
          }
          // Fixação superior na carroceria; conjunto telescópico segue a altura do cubo.
          const strut = new THREE.Group(); strut.userData.suspension = true; group.add(strut);
          const housing = addMesh(suspensionCylinder, damperMaterial, strut, [0, .27, 0]);
          housing.scale.set(.15, .54, .15);
          const piston = addMesh(suspensionCylinder, alloy, strut, [0, .7, 0]);
          piston.scale.set(.065, .6, .065);
          const coil = addMesh(springGeometry, springMaterial, strut, [0, .18, 0]);
          coil.scale.y = .7; coil.userData.suspensionSpring = true;
          for (const y of [.16, .9]) {
            const seat = addMesh(suspensionCylinder, alloy, strut, [0, y, 0]);
            seat.scale.set(.31, .055, .31);
          }
          const arms = [-1, 1].map(() => addMesh(suspensionCylinder, alloy, group));
          const assembly = { pivot, wheel, x, z, strut, arms };
          placeSuspension(assembly);
          // The original hub sits inside an opaque tire. Expose the rotor behind the spokes.
          disc.position.z=side*.61;
          caliper.position.z=side*.68;
          assembly.disc=disc;
          wheels.push(assembly);
          if (x > 0) frontWheels.push(pivot);
        }
      }
      const brakes = [];
      for (const z of [-2.5, 2.5]) {
        const lens=addMesh(lampGeometry, headlights, group, [8.1, 3.4, z]);lens.userData.lens=true;lenses.push(lens);
        const tail=addMesh(lampGeometry,red,group,[-8.1,3.4,z]);tail.userData.tail=true;brakes.push(tail);
      }
      scene.add(group);
      return { group, body, roof, marks,lenses,frontWheels, wheels, brakes, stripes, playerPaint, playerStripe, lastX: null, lastY: null, spin: 0 };
    }

    // Mola criticamente amortecida: retorna sem oscilar e independe do FPS.
    function smoothSuspension(model, key, target, dt, frequency, reset) {
      const state = model[key] ||= { value: target, velocity: 0 };
      if (reset) { state.value = target; state.velocity = 0; }
      else if (dt > 0) {
        const offset = state.value - target;
        const impulse = state.velocity + frequency * offset;
        const decay = Math.exp(-frequency * dt);
        state.value = target + (offset + impulse * dt) * decay;
        state.velocity = (state.velocity - frequency * impulse * dt) * decay;
      }
      return state.value;
    }

    function updateNameplate(model, car, isSelf) {
      const visible = options.showNames && car.player && !car.disconnected;
      if (!visible) { if (model.nameplate) model.nameplate.visible = false; return; }
      if (!model.nameplate) {
        const canvas = document.createElement('canvas');
        canvas.width = 512; canvas.height = 96;
        const context = canvas.getContext?.('2d');
        if (!context) return;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        textures.push(texture);
        const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }));
        label.position.set(0, 13, 0);
        label.scale.set(31, 5.8, 1);
        model.group.add(label);
        model.nameplate = label;
        model.nameContext = context;
      }
      model.nameplate.visible = true;
      const name = Array.from(String(car.name || 'Piloto')).slice(0, 24).join('');
      const key = `${isSelf}:${name}`;
      if (model.nameKey === key) return;
      model.nameKey = key;
      const ctx = model.nameContext;
      ctx.clearRect(0, 0, 512, 96);
      ctx.fillStyle = '#101923e8'; ctx.fillRect(0, 0, 512, 96);
      ctx.fillStyle = isSelf ? '#f5c758' : '#83cfff'; ctx.fillRect(0, 86, 512, 10);
      ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff'; ctx.fillText(name, 256, 44, 480);
      model.nameplate.material.map.needsUpdate = true;
    }

    // Um único conjunto de linhas reutilizado para os cinco sensores do líder.
    const sensorPositions = new Float32Array(30);
    const sensorGeometry = new THREE.BufferGeometry();
    sensorGeometry.setAttribute('position', new THREE.BufferAttribute(sensorPositions, 3));
    const sensors = new THREE.LineSegments(sensorGeometry, new THREE.LineBasicMaterial({ color: '#89ffd0' }));
    sensors.frustumCulled = false;
    scene.add(sensors);

    // Câmera orbital manual, utilizável também durante uma pausa.
    let azimuth = 0.55;
    let chaseOrbit = 0;
    let elevation = 0.85;
    let zoom = 1;
    let snapshot = null, cockpit = false;
    const previousCameraPosition=new THREE.Vector3(),previousCameraAnchor=new THREE.Vector3(),cameraAnchor=new THREE.Vector3();
    const rallyPose=options.menuPreview && rallyRoad ? track.pointAt(1365,4) : null;
    let chaseHeading=null, previewStart=null;
    let cameraReady=false,cameraCar=null,cameraWasCockpit=false,pitCameraUntil=0;
    let dragging = null;
    let lastCameraTap = null;
    function resetOrbit() { chaseOrbit=0;azimuth=.55;elevation=.85;zoom=1;cameraReady=false;render(); }
    let viewportWidth = 0;
    let viewportHeight = 0;
    function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

    let finishCameraAt = null;
    let ceremony = null;
    let introProgress = null, introDistance = 0;
    let motionSpeed=0, motionAt=null;
    const reduceCameraMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    function render() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      if (width !== viewportWidth || height !== viewportHeight) {
        // Keep HUD at native resolution; cap only the expensive 3D framebuffer.
        if (options.menuPreview) renderer.setPixelRatio(Math.min(
          Math.max(window.devicePixelRatio || 1, 1.5), 2, 1920 / width, 1080 / height));
        else if (options.resolution) {
          // Fit the chosen pixel budget in landscape or portrait without stretching the camera.
          const long = Math.max(width,height), short = Math.min(width,height);
          renderer.setPixelRatio(Math.min(2.5, options.resolution / short, options.resolution * 16 / 9 / long));
        }
        else if (options.quality === 'performance') renderer.setPixelRatio(Math.min(
          window.devicePixelRatio || 1, 1, 1280 / width, 720 / height));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        viewportWidth = width;
        viewportHeight = height;
      }

      previousCameraPosition.copy(camera.position);
      const mode = finishCameraAt !== null ? 'finish' : element('camera').value;
      if(mode!=='chase' || introProgress!==null || ceremony) chaseHeading=null;
      const car = snapshot?.target;
      const cockpitView = cockpit && car && !car.done && car.pitState !== 'service' && introProgress === null && !ceremony && finishCameraAt === null;
      if (cockpitView) camera.setViewOffset(width, height, -width * .10, height * .17, width, height);
      else if (camera.view?.enabled) camera.clearViewOffset();
      pitRoofs.forEach((roof) => {
        roof.visible = true;
        roof.material.opacity = 1;
        roof.material.depthWrite = true;
      });
      if (options.quality === 'ultra') {
        const focus = car && mode !== 'overview';
        const x = focus ? car.x : 0, z = focus ? car.y : 0;
        sun.position.set(x - 400, 900, z + 350);
        sun.target.position.set(x, 0, z);
        const extent = focus ? 230 : 1000;
        Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent });
        sun.shadow.camera.updateProjectionMatrix();
      }
      const motionNow=window.performance?.now?.() ?? Date.now();
      const motionDelta=motionAt===null?1/60:Math.min(.1,Math.max(0,(motionNow-motionAt)/1000));motionAt=motionNow;
      const motionEnabled=window.NeuroFeedbackPrefs?.camera!==false&&!reduceCameraMotion;
      const speedTarget=motionEnabled&&car?Math.min(1,Math.max(0,car.speed)/(car.maxSpeed||3.2)):0;
      motionSpeed+=(speedTarget-motionSpeed)*(1-Math.exp(-motionDelta/.3));
      const speedRatio=motionSpeed;
      const raceCamera = options.speedEffects && mode === 'chase';
      const desiredFov = cockpitView ? 78 : ceremony ? 49 : introProgress !== null ? 45 : raceCamera ? 60 + speedRatio * 16 : 45;
      // A tomada aérea não precisa enxergar objetos a centímetros da lente.
      // Um near maior preserva a precisão entre asfalto, terreno e marcações.
      const near = introProgress !== null && introProgress < .3 ? 10 : .5;
      if (camera.near !== near) {
        camera.near = near; camera.far = 5000; camera.updateProjectionMatrix();
      }
      const fieldOfView = camera.fov + (desiredFov - camera.fov) * (1-Math.exp(-motionDelta/.14));
      if (camera.fov !== fieldOfView) {
        camera.fov = fieldOfView;
        camera.updateProjectionMatrix();
      }
      scene.fog.near = drivingFog.near; scene.fog.far = drivingFog.far;
      scene.fog.color.copy(scene.background);
      if(introProgress===null && car?.storm){
        scene.fog.near+=(140-drivingFog.near)*car.storm;
        scene.fog.far+=(1180-drivingFog.far)*car.storm;
      }
      if(car?.broadcast){
        const tv=car.broadcast,angle=car.angle;
        const back=tv===1?32:tv===2?-35:16,side=tv===1?17:tv===2?-11:4;
        const x=car.x-back*Math.cos(angle)-side*Math.sin(angle);
        const z=car.y-back*Math.sin(angle)+side*Math.cos(angle);
        const h=track.heightAt(car.x,car.y)+(car.rally?.air||0);
        // Trackside tripods repeat at a fixed interval, panning as the driver passes.
        if(tv===1 && !car.pitState && !car.pitExit){
          const s=track.nearest(car.x,car.y).progress;
          const spacing=track.length/Math.ceil(track.length/240);
          const station=Math.round(s/spacing);
          const post=track.pointAt(station*spacing,(station%2?1:-1)*(track.halfWidth-3));
          camera.position.set(post.x,Math.max(track.heightAt(post.x,post.y)+17,h+12),post.y);
        }else camera.position.set(x,Math.max(track.heightAt(x,z)+6,h+(tv===3?84:tv===1?16:9)),z);
        camera.lookAt(car.x,h+3,car.y);
      }else if (introProgress !== null && car) {
        // Primeiro mostra o traçado inteiro; o carro só entra no segundo plano.
        const close = clamp((introProgress - .75) / .25, 0, 1);
        const t = close * close * (3 - 2 * close);
        if(rallyRoad && options.menuPreview){
          // Órbita suave com a curva ao fundo.
          previewStart??=motionNow;
          const phase=reduceCameraMotion ? 0 : (motionNow-previewStart)*.00024;
          const focus=rallyPose;
          const angle=focus.angle+.60+.32*Math.sin(phase);
          const height=track.heightAt(focus.x,focus.y);
          camera.position.set(focus.x+Math.cos(angle)*64,height+23+6*Math.cos(phase),focus.y+Math.sin(angle)*64);
          camera.lookAt(focus.x,height+5,focus.y);
        } else if (introProgress < .3) {
          const bounds = track.bounds;
          const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minY + bounds.maxY) / 2;
          const radius = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2 + track.halfWidth + 40;
          const vertical = camera.fov * Math.PI / 360;
          const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
          const distance = radius * .95 / Math.sin(Math.min(vertical, horizontal));
          // Fog uses camera distance: the aerial camera must not erase the circuit.
          scene.fog.near = distance + radius * 1.2;
          scene.fog.far = distance + radius * 3;
          const far = Math.max(5000, distance + radius * 3);
          if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
          const angle = -.8 + introProgress * .16 + (options.menuPreview && !reduceCameraMotion ? Math.sin(motionNow*.00012)*.32 : 0);
          const height = track.heightAt(cx, cz);
          camera.position.set(cx + Math.cos(angle) * distance * .38, height + distance * .925, cz + Math.sin(angle) * distance * .38);
          camera.lookAt(cx, height, cz);
        } else if (introProgress < .75) {
          // Constant-speed dolly above the road; look ahead through the curve.
          const distance = introDistance + (introProgress - .3) / .45 * Math.min(180, track.length * .12);
          const eye = track.pointAt(distance, 0);
          const target = track.pointAt(distance + 85, 0);
          const height = Math.max(track.heightAt(eye.x, eye.y), track.heightAt(target.x, target.y));
          camera.position.set(eye.x, height + 48, eye.y);
          camera.lookAt(target.x, track.heightAt(target.x, target.y) + 5, target.y);
        } else {
          // Final dolly toward the player; pit garages are viewed from their open side.
          const distance = 65 - t * 35;
          let x, z, height;
          if (car.pitExit || car.pitState) {
            const nearest = track.nearest(car.x, car.y);
            const tangent = Math.atan2(nearest.ty, nearest.tx);
            x = car.x + Math.cos(tangent) * 10 + Math.sin(tangent) * distance;
            z = car.y + Math.sin(tangent) * 10 - Math.cos(tangent) * distance;
            height = 10 - t * 3;
          } else {
            const angle = car.angle + .55 + (1 - t) * .6;
            x = car.x + Math.cos(angle) * distance;
            z = car.y + Math.sin(angle) * distance;
            height = 24 - t * 14;
            // Open on the front row and pull back to the selected driver.
            const lead=(1-t)*30*((car.gridSlot||1)-1);
            x+=Math.cos(car.angle)*lead;z+=Math.sin(car.angle)*lead;
            height+=Math.min(20,lead*.25);
          }
          camera.position.set(x, Math.max(track.heightAt(x, z) + 5, track.heightAt(car.x, car.y) + height), z);
          const look=(car.pitExit||car.pitState)?0:(1-t)*30*((car.gridSlot||1)-1);
          camera.lookAt(car.x+Math.cos(car.angle)*look, track.heightAt(car.x, car.y) + 3, car.y+Math.sin(car.angle)*look);
        }
      } else if (ceremony) {
        const approach = clamp((ceremony.time - 4) / 3, 0, 1);
        const close = approach * approach * (3 - 2 * approach);
        const origin = ceremony.origin;
        const eye = new THREE.Vector3(-28 * (1 - close) + 5 * close, 36 - close * 20, 80 - close * 40);
        eye.z *= Math.max(1,1.12/camera.aspect);
        eye.applyAxisAngle(new THREE.Vector3(0, 1, 0), -origin.angle);
        camera.position.set(origin.x + eye.x, ceremony.height + eye.y, origin.y + eye.z);
        camera.lookAt(origin.x, ceremony.height + 9, origin.y);
      } else if (cockpitView) {
        const forwardX = Math.cos(car.angle), forwardZ = Math.sin(car.angle);
        const x = car.x + forwardX * 2, z = car.y + forwardZ * 2;
        camera.position.set(x, track.heightAt(x, z) + 5.5, z);
        const aheadX = x + forwardX * 70, aheadZ = z + forwardZ * 70;
        camera.lookAt(aheadX, track.heightAt(aheadX, aheadZ) + 5.5, aheadZ);
      } else if (car && (car.pitState || car.pitExit) && (mode === 'chase' || mode === 'finish')) {
        // Track-aligned view from the open side, throughout entry, service and departure.
        // Vehicle heading turns quickly while parking and must not swing the camera into walls.
        const along=Number.isFinite(car.pitTrackProgress)?car.pitTrackProgress:
          Math.max(track.pit.garage(Math.max(0,(car.id||1)-1)).distance,car.progress||0);
        const tangent=track.pointAt(along).angle;
        const servicing = car.pitState === 'service';
        // Slide toward the rear quarter as the nozzle connects, then return to the hood.
        const t=servicing && Number.isFinite(car.fuelLevel) ? 8*(1-car.pitTimer/(car.pitDuration||480)) : 0;
        const fueling=pitPhase(t,.6,2.8)*(1-pitPhase(t,4.6,2.8));
        const side = servicing ? 23+5*fueling : 40, forward = servicing ? 17-22*fueling : 12;
        const x=car.x+Math.cos(tangent)*forward+Math.sin(tangent)*side;
        const z=car.y+Math.sin(tangent)*forward-Math.cos(tangent)*side;
        camera.position.set(x,Math.max(track.heightAt(x,z)+5,track.heightAt(car.x,car.y)+(servicing?14:8)),z);
        camera.lookAt(car.x,track.heightAt(car.x,car.y)+3,car.y);
      } else if (mode === 'finish' && car && !car.pitExit) {
        const elapsed = Math.min(6, Math.max(0, (Date.now() - finishCameraAt) / 1000));
        const orbit = car.angle + 0.7 + (options.speedEffects === false ? 0 : elapsed * 0.09);
        const x = car.x + Math.cos(orbit) * 32, z = car.y + Math.sin(orbit) * 32;
        camera.position.set(x, Math.max(track.heightAt(x, z) + 9, track.heightAt(car.x, car.y) + 14), z);
        camera.lookAt(car.x, track.heightAt(car.x, car.y) + 3, car.y);
      } else if (mode === 'chase' && car) {
        // Terceira pessoa: camera atras do carro, olhando adiante na pista.
        const impactMotion = raceCamera && motionEnabled ? (car.impact || 0) : 0;
        const behind = (raceCamera ? 30 + speedRatio * 4 : 42) * zoom;
        // Nos circuitos a câmera segue o ângulo do carro sem atraso adicional.
        if(!car.rally && !car.driftMode){
          chaseHeading=car.angle;
        }else{
          const driftAngle=car.driftMode && Number.isFinite(car.driftHeading) ? car.angle-car.driftHeading : 0;
          const slip=car.rally?.slip ?? clamp(Math.atan2(Math.sin(driftAngle),Math.cos(driftAngle)),-.72,.72);
          const heading=car.angle-slip*.88;
          if(!cameraReady || cameraCar!==car.id || cameraWasCockpit || car.cooldown || car.pitExit || car.pitState) chaseHeading=null;
          if(chaseHeading!==null){
            const delta=Math.atan2(Math.sin(heading-chaseHeading),Math.cos(heading-chaseHeading));
            const lag=(car.rally ? .035 : .055)+.065*clamp(Math.abs(slip)*5+(car.handbrake||0)*.5,0,1);
            chaseHeading=heading-delta*Math.exp(-motionDelta/lag);
          }else chaseHeading=heading;
        }
        const angle=chaseHeading+chaseOrbit;
        camera.position.set(
          car.x - Math.cos(angle) * behind,
          Math.max(
            track.heightAt(car.x, car.y) + (car.rally?.air || 0) + clamp((car.pitExit ? 30 : raceCamera ? 11 - speedRatio * 2.5 : 20) + (elevation-.85)*28, 5, 45) * zoom,
            track.heightAt(car.x - Math.cos(angle) * behind, car.y - Math.sin(angle) * behind) + 8,
          ),
          car.y - Math.sin(angle) * behind,
        );
        // Aim along the orbit, so the car stays between the camera and its target
        // even when viewing it from the front or either side.
        const lookX = car.x + Math.cos(angle) * 32;
        const lookY = car.y + Math.sin(angle) * 32;
        const aimHeight = car.rally ? track.heightAt(car.x,car.y) + car.rally.air
          + clamp(track.heightAt(lookX,lookY)-track.heightAt(car.x,car.y),-2,3) : track.heightAt(lookX,lookY);
        camera.lookAt(lookX, aimHeight + 4, lookY);
        camera.position.y += Math.sin(Date.now() * 0.025) * impactMotion * 0.12;
      } else {
        const follow = mode === 'follow' && car;
        const bounds = track.bounds;
        const target = follow
          ? new THREE.Vector3(car.x, track.heightAt(car.x, car.y) + 2, car.y)
          : new THREE.Vector3((bounds.minX + bounds.maxX) / 2, 0, (bounds.minY + bounds.maxY) / 2);
        const circuitSize = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
        const distance = (follow ? 105 : circuitSize * 1.45 * Math.max(1, 1.45 / camera.aspect)) * zoom;
        const angle = azimuth + (follow ? car.angle + Math.PI : 0);
        camera.position.set(
          target.x + Math.cos(angle) * Math.cos(elevation) * distance,
          target.y + Math.sin(elevation) * distance,
          target.z + Math.sin(angle) * Math.cos(elevation) * distance,
        );
        camera.lookAt(target);
      }
      const pitCamera=!!(car&&(car.pitState||car.pitExit));
      if(car)cameraAnchor.set(car.x,track.heightAt(car.x,car.y),car.y);
      if(pitCamera)pitCameraUntil=motionNow+800;
      if(!car?.broadcast&&cameraReady&&cameraCar===car?.id&&!cameraWasCockpit&&!cockpitView&&introProgress===null&&!ceremony&&mode==='chase'&&motionNow<pitCameraUntil){
        const blend=1-Math.exp(-motionDelta/.16);
        // Smooth the camera offset, not the car's motion: otherwise fixed physics ticks
        // and uneven render frames make the car oscillate against the delayed camera.
        previousCameraPosition.add(cameraAnchor).sub(previousCameraAnchor);
        camera.position.lerpVectors(previousCameraPosition,camera.position,blend);
        const exitBlend=pitCamera?0:clamp((motionNow-(pitCameraUntil-800))/800,0,1);
        const ahead=32*exitBlend*exitBlend*(3-2*exitBlend);
        camera.lookAt(car.x+Math.cos(car.angle+chaseOrbit)*ahead,cameraAnchor.y+3+exitBlend,car.y+Math.sin(car.angle+chaseOrbit)*ahead);
      }
      previousCameraAnchor.copy(cameraAnchor);
      cameraReady=true;cameraCar=car?.id;cameraWasCockpit=!!cockpitView;
      const ownModel = cockpitView ? models[snapshot.targetIndex]?.group : null;
      const ownVisible = ownModel?.visible;
      if (ownModel) ownModel.visible = false;
      try { renderer.render(scene, camera); }
      finally { if (ownModel) ownModel.visible = ownVisible; }
    }

    listen('pointerdown', (event) => {
      if (dragging || (event.pointerType === 'mouse' && event.button !== 0)) return;
      dragging = { x: event.clientX, y: event.clientY, startX:event.clientX,startY:event.clientY,moved:false, id: event.pointerId };
      canvas.setPointerCapture(event.pointerId);
    });
    listen('pointermove', (event) => {
      if (!dragging || dragging.id !== event.pointerId) return;
      if(Math.hypot(event.clientX-dragging.startX,event.clientY-dragging.startY)>8)dragging.moved=true;
      if (element('camera').value === 'chase') chaseOrbit = (chaseOrbit - (event.clientX - dragging.x) * Math.PI * 2 / Math.max(320,canvas.clientWidth)) % (Math.PI*2);
      else azimuth -= (event.clientX - dragging.x) * 0.008;
      elevation = clamp(elevation + (event.clientY - dragging.y) * 0.006, 0.25, 1.48);
      dragging.x = event.clientX;
      dragging.y = event.clientY;
      render();
    });
    listen('lostpointercapture', event => { if(dragging?.id===event.pointerId)dragging=null; });
    listen('pointerup', event => {
      if(dragging?.id!==event.pointerId)return;
      if(event.pointerType==='touch'&&!dragging.moved){
        const now=performance.now();
        if(lastCameraTap&&now-lastCameraTap.time<300&&Math.hypot(event.clientX-lastCameraTap.x,event.clientY-lastCameraTap.y)<24){resetOrbit();lastCameraTap=null;}
        else lastCameraTap={time:now,x:event.clientX,y:event.clientY};
      }else lastCameraTap=null;
      dragging=null;
    });
    listen('pointercancel', event => { if(dragging?.id===event.pointerId){dragging=null;lastCameraTap=null;} });
    listen('dblclick', event => { event.preventDefault();resetOrbit(); });
    listen('wheel', (event) => {
      event.preventDefault();
      zoom = clamp(zoom * Math.exp(event.deltaY * 0.001), 0.45, 1.8);
      render();
    }, { passive: false });

    element('camera').onchange = render;
    element('rotate').onclick = () => {
      if (element('camera').value === 'chase') chaseOrbit += Math.PI / 8;
      else azimuth += Math.PI / 8;
      render();
    };
    element('zoom-in').onclick = () => { zoom = clamp(zoom / 1.2, 0.45, 1.8); render(); };
    element('zoom-out').onclick = () => { zoom = clamp(zoom * 1.2, 0.45, 1.8); render(); };
    element('camera-reset').onclick = () => {
      azimuth = 0.55;
      chaseOrbit = 0;
      elevation = 0.85;
      zoom = 1;
      element('camera').value = options.racePresentation ? 'chase' : 'overview';
      render();
    };

    let minimal = false;
    function setQuality(quality) {
      minimal = quality === 'minimal';
      if (minimal) quality = 'performance';
      trunks.count = crowns.count = minimal ? Math.ceil(treeSites.length / 2) : treeSites.length;
      if(urbanBuildings)urbanBuildings.count=quality==='performance'?Math.ceil(urbanBuildings.userData.fullCount*(minimal ? .30 : .55)):urbanBuildings.userData.fullCount;
      for(const mesh of urbanDetails){
        const kind=mesh.userData.cityKind;
        const buildingParts={roof:2,plinth:1,'shop-light':1}[kind];
        mesh.count=buildingParts?urbanBuildings.count*buildingParts:mesh.userData.fullCount;
        mesh.visible=(!minimal || !buildingParts) && (quality!=='performance'||!['planters','greenery'].includes(kind));
      }
      for(const mesh of themeDetails) mesh.visible = quality !== 'performance' || !['coast-surf','coast-parasol-poles','coast-parasols','desert-rock-caps','desert-scree'].includes(mesh.name);
      options.quality = quality;
      const light = quality === 'performance';
      const ultra = quality === 'ultra';
      scene.environment = light ? null : getEnvironment();
      asphalt.bumpMap = ultra ? asphaltMap : null;
      asphalt.bumpScale = ultra ? 0.12 : 0;
      asphaltMap.anisotropy = ultra ? Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() || 1) : 1;
      asphaltMap.needsUpdate = true;
      const shadowSize = ultra ? 2048 : 1024;
      if (sun.shadow.mapSize.x !== shadowSize) {
        sun.shadow.map?.dispose(); sun.shadow.map = null;
        sun.shadow.mapSize.set(shadowSize, shadowSize);
      }
      trunks.castShadow = crowns.castShadow = ultra;
      crowns.geometry = light ? lightFoliageGeometry : foliageGeometry;
      if (!ultra) {
        sun.position.set(-400, 900, 350); sun.target.position.set(0, 0, 0);
        Object.assign(sun.shadow.camera, { left: -900, right: 900, top: 800, bottom: -800 });
        sun.shadow.camera.updateProjectionMatrix();
      }
      for (const surface of [...bodyMaterials, leaderMaterial, ...models.map((model) => model.playerPaint)]) {
        surface.clearcoat = light ? 0 : ultra ? 1 : 0.6;
        surface.clearcoatRoughness = 0.15;
        surface.envMapIntensity = ultra ? 1.4 : 1;
      }
      models.forEach((model) => model.wheels.forEach(({ wheel }) => { wheel.geometry = ultra ? ultraWheelGeometry : wheelGeometry; }));
      grandstandDetails.visible = !light;
      if (smoke) smoke.visible = !light && options.speedEffects !== false;
      if (spray) spray.visible = options.speedEffects !== false;
      if (!options.resolution) renderer.setPixelRatio(ultra ? Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2.5) : Math.min(window.devicePixelRatio || 1, light ? 1 : 2));
      viewportWidth = 0; viewportHeight = 0;
      renderer.shadowMap.enabled = !light;
      sun.castShadow = !light;
      scene.traverse((object) => {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => { if (material) material.needsUpdate = true; });
      });
    }
    setQuality(options.quality);
    let ghostModel;
    return {
      setGhost(pose) {
        if(!pose){if(ghostModel)ghostModel.visible=false;return;}
        if(!ghostModel){
          ghostModel=new THREE.Group();scene.add(ghostModel);
          const ghostMaterial=new THREE.MeshBasicMaterial({color:'#9cf0c9',transparent:true,opacity:.28,depthWrite:false});
          addMesh(bodyGeometry,ghostMaterial,ghostModel,[0,3,0]);
          addMesh(cabinGeometry,ghostMaterial,ghostModel,[-1,5.3,0]);
          addMesh(roofGeometry,ghostMaterial,ghostModel,[-1.45,6.9,0]);
          for(const x of [-5,5])for(const side of [-1,1])addMesh(wheelGeometry,ghostMaterial,ghostModel,[x,wheelRadius,side*4]);
        }
        ghostModel.visible=true;ghostModel.position.set(pose.x,track.heightAt(pose.x,pose.y)+.2,pose.y);ghostModel.rotation.y=-pose.angle;
      },
      setQuality,
      setResolution(height) {
        if (![540,720,1080,1440].includes(height) || height === options.resolution) return;
        options.resolution = height;
        viewportWidth = 0;
        render();
      },
      setCockpit(active) { cockpit = Boolean(active); },
      setFinishCamera(active) { finishCameraAt = active ? Date.now() : null; },
      setIntro(progress) {
        if (progress !== null && introProgress === null) introDistance = track.length * (.2 + Math.random() * .6);
        // Never blend gameplay from a distant aerial shot (including skipping the intro).
        if(progress === null && introProgress !== null){cameraReady=false;pitCameraUntil=0;}
        introProgress = progress;
      },
      setCeremony(ranking, milliseconds = 0) {
        if (!ranking) { ceremony?.podium.dispose(); ceremony = null; return; }
        if (!window.createNeuroPodiumScene) return;
        if (!ceremony) {
          const distance = track.pit.garage(0).distance;
          const origin = circuitPoint(distance, -6);
          const podium = window.createNeuroPodiumScene(THREE, ranking, { sponsorImages });
          const terrain = Array.from({ length: 24 }, (_, i) => {
            const angle = i * Math.PI / 12;
            return track.heightAt(origin.x + Math.cos(angle) * 23, origin.y + Math.sin(angle) * 23);
          });
          const height = Math.max(...terrain) + .7;
          const depth = height - Math.min(...terrain) + .2;
          const foundation = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, depth / 2, 48), material('#15283b'));
          foundation.position.y = -depth / 4 - .31; podium.root.add(foundation);
          podium.root.position.set(origin.x, height, origin.y); podium.root.rotation.y = -origin.angle;
          podium.root.scale.setScalar(2); scene.add(podium.root);
          ceremony = { podium, origin, height, distance, ids: ranking.filter(car => !car.disconnected).slice(0, 3).map(car => car.id), time: 0 };
        }
        ceremony.time = milliseconds / 1000; ceremony.podium.update(ceremony.time);
      },
      createPreview(previewCanvas) {
        // Uma única vitrine, com cópia do mesmo modelo e recursos próprios.
        const source = models[0] || (models[0] = createCarModel(0));
        const previewScene = new THREE.Scene();
        previewScene.background = new THREE.Color('#09131d');
        previewScene.environment = getEnvironment();
        const previewRenderer = new THREE.WebGLRenderer({ canvas: previewCanvas, antialias: true });
        previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, previewCanvas.closest?.('[data-lite=true]') ? 1 : 1.75));
        previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
        previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        const view = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
        const model = source.group.clone(true);
        model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.visible = true;
        model.children.filter((part) => part.userData.wheelPivot).forEach((pivot) => {
          pivot.position.y = wheelRadius; pivot.position.z = Math.sign(pivot.position.z) * 4;
          pivot.rotation.set(0, 0, 0); pivot.children[0].visible = true; pivot.children[0].scale.set(1, 1, 1);
        });
        const previewWheels=source.wheels.map(({ pivot, strut, arms, x, z }) => {
          const clone = part => model.children[source.group.children.indexOf(part)];
          const previewArms = arms.map(clone); previewArms.forEach(arm => { arm.visible = true; });
          return { pivot: clone(pivot), strut: clone(strut), arms: previewArms, x, z };
        });
        const geometries = new Set(), surfaces = new Set();
        model.traverse((part) => {
          if (part.userData.suspension) part.visible = true;
          if (part.userData.tyreBand) part.material = dryBandMaterial;
          if (part.isSprite) part.visible = false;
          if (part.userData.pitCrew) part.visible = false;
          if (part.geometry && !part.userData.wheelFace) { part.geometry = part.geometry.clone(); geometries.add(part.geometry); }
          if (part.material) { part.material = part.material.clone(); surfaces.add(part.material); }
        });
        model.children[3].visible = model.children[4].visible = true;
        model.children[6].position.x=8.2;model.children[7].position.x=-8.2;
        for(const p of model.children){
          if(p.userData.scuff)p.visible=false;
          if(p.userData.tail||p.userData.lens){
            p.material=(p.userData.tail?red:headlights).clone();
            surfaces.add(p.material);
          }
        }
        previewScene.add(model);
        previewScene.add(new THREE.HemisphereLight('#e2f2ff', '#34414f', 2.4));
        const key = new THREE.DirectionalLight('#fff3df', 3); key.position.set(15, 25, 15); previewScene.add(key);
        const rim = new THREE.DirectionalLight('#93cfff', 2); rim.position.set(-15, 12, -20); previewScene.add(rim);
        const platform = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 0.35, 64),
          new THREE.MeshStandardMaterial({ color: '#273948', roughness: 0.65 }));
        platform.position.y = -0.3; previewScene.add(platform);
        geometries.add(platform.geometry); surfaces.add(platform.material);
        // Piso, painéis e luzes da garagem usam recursos próprios da vitrine.
        function scenery(geometry, material, x, y, z) {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(x, y, z); previewScene.add(mesh);
          geometries.add(geometry); surfaces.add(material); if(y===22)mesh.userData.ceilingFixture=true; return mesh;
        }
        scenery(new THREE.BoxGeometry(110, .2, 110), new THREE.MeshStandardMaterial({ color: '#101d29', roughness: .38, metalness: .45 }), 0, -.6, 0);
        scenery(new THREE.BoxGeometry(100, 28, .5), new THREE.MeshStandardMaterial({ color: '#182937', roughness: .8 }), 0, 13, -35);
        for (const x of [-24, -12, 0, 12, 24]) {
          scenery(new THREE.BoxGeometry(.14, 23, .2), new THREE.MeshBasicMaterial({ color: '#30544e' }), x, 12, -34.6);
        }
        for (const x of [-18, 18]) {
          scenery(new THREE.BoxGeometry(.25, .08, 48), new THREE.MeshBasicMaterial({ color: '#79eabc' }), x, -.45, 0);
          scenery(new THREE.BoxGeometry(.3, 1, 24), new THREE.MeshBasicMaterial({ color: '#d8f3ef' }), x, 22, 0);
        }
        const garageGlow = new THREE.PointLight('#76edb2', 4, 70, 1.4);
        garageGlow.position.set(-12, 8, -15); previewScene.add(garageGlow);
        let azimuth = 0.7, elevation = 0.4, disposed = false, lastWidth = 0, lastHeight = 0;
        let workshopView=false,previewZoom=1,focusSlot='',serviceX;
        const partImages=new Map();
        let enginePreview,bay,dynoView=false;
        const home=previewCanvas.id==='home-car-canvas';
        if(home){azimuth=.94;elevation=.25;}
        let tour=null;
        const exitScenery=new THREE.Group();previewScene.add(exitScenery);
        if(home){
          bay=window.createNeuroBay?.(THREE,previewScene,previewWheels);
          bay?.show(true,false);
          const steel=new THREE.MeshStandardMaterial({color:0x172332,roughness:.48});
          const screen=new THREE.MeshBasicMaterial({color:0x173954});
          const mint=new THREE.MeshBasicMaterial({color:0x76e7b5});
          const strip=(material,...args)=>scenery(new THREE.BoxGeometry(...args.slice(0,3)),material,...args.slice(3));
          strip(steel,.4,2,.4,8,4.5,-12);
          strip(steel,5.6,3.6,.35,8,6,-12);
          strip(screen,5.24,3.22,.1,8,6,-11.79);
          for(let i=0;i<7;i++){
            const h=[.45,.85,.7,1.3,1,1.7,2.15][i];
            strip(mint,.38,h,.06,6.2+i*.6,4.8+h/2,-11.71);
          }
          strip(steel,3.1,.12,.82,8,3.77,-11.25);
          const firstExitPart=previewScene.children.length;
          // Open pit lane, visible on the drive out.
          for(const side of [-1,1]){
            strip(steel,2,16,3,30,7,side*12);
            strip(mint,.35,15,.38,29,7,side*10.5);
            strip(mint,38,.04,.18,34,-.46,side*7);
          }
          strip(steel,2,3,27,30,15,0);
          strip(mint,.4,.35,21,29,13.6,0);
          strip(steel,42,.15,18,43,-.44,0);
          for(let x=30;x<64;x+=7)strip(mint,3,.05,.24,x,-.33,0);
          strip(new THREE.MeshBasicMaterial({color:0xaad8e5}),1,27,48,69,13,0);
          exitScenery.add(...previewScene.children.slice(firstExitPart));
          exitScenery.visible=false;
          for(const part of previewScene.children)if(part.userData.ceilingFixture)part.visible=false;
        }
        let installation=null;
        function fitHeight(height){
          model.position.y=height;
          for(const wheel of previewWheels){
            wheel.pivot.position.y=wheelRadius-height;
            placeSuspension(wheel);
          }
        }
        function cancelFit(){
          if(!installation)return;
          cancelAnimationFrame(installation.frame);
          installation.restore();
          installation=null;
        }
        function exteriorParts(slot){
          const parts=model.children;
          switch(slot){
            case 'wheels': return previewWheels.map(wheel=>wheel.pivot);
            case 'spoiler': return [parts[5],...parts.filter(p=>p.userData.wingSupport)];
            case 'bumper': return [parts[6],parts[7]];
            case 'skirts': return parts.filter(p=>p.userData.skirt);
            case 'sound': return parts.filter(p=>p.userData.tailpipe);
            default: return [];
          }
        }
        function installExterior(slot,before,after){
          cancelFit();
          const rear=slot==='spoiler'||slot==='sound';
          azimuth=rear?2.56:slot==='bumper'?.54:1.34;
          elevation=slot==='spoiler'?.35:.18;
          previewZoom=.9;
          const apply=custom=>{
            decorateCar(model,custom,true);
            fitHeight(rideOffset(custom));
          };
          const finish=()=>{apply(after);draw();};
          if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){finish();return;}
          const parts=exteriorParts(slot);
          const saved=parts.map(p=>({position:p.position.clone(),scale:p.scale.clone()}));
          const restore=()=>parts.forEach((p,i)=>{
            p.position.copy(saved[i].position);
            p.scale.copy(saved[i].scale);
          });
          const start=performance.now();
          let swapped=false;
          const animation={restore(){restore();finish();}};
          installation=animation;
          function tick(now){
            const t=Math.min(1,Math.max(0,(now-start)/1300));
            restore();
            if(t>=1){installation=null;finish();return;}
            if(slot==='suspension'){
              const lift=Math.sin(Math.PI*t)*1.25;
              fitHeight(rideOffset(before)*(1-t)+rideOffset(after)*t+lift);
            }else{
              if(t>=.5&&!swapped){
                apply(after);swapped=true;
                parts.forEach((p,i)=>{
                  saved[i].position.copy(p.position);
                  saved[i].scale.copy(p.scale);
                });
              }
              const distance=Math.sin(Math.PI*t);
              for(const p of parts){
                if(slot==='spoiler')p.position.y+=distance*4;
                else if(rear||slot==='bumper')p.position.x+=Math.sign(p.position.x)*distance*4;
                else p.position.z+=Math.sign(p.position.z)*distance*4;
                p.scale.multiplyScalar(Math.min(1,Math.abs(t-.5)*7));
              }
            }
            draw();
            animation.frame=requestAnimationFrame(tick);
          }
          tick(start);
        }
        // Render the actual fitted part with a dedicated close-up camera.
        function exteriorImages(slot,custom,values){
          cancelFit();
          const framing={
            wheels:[5,1.8,4,1,1,10,5],
            spoiler:[-7,5,0,-10,4,6,7],
            skirts:[0,1.7,4,2,1,10,4],
            bumper:[8,1.9,0,10,2,5,6],
            suspension:[0,3,0,0,0,14,11],
            sound:[-8,1.9,2.5,-9,0,3,2.3]
          };
          const [x,y,z,dx,dy,dz,size]=framing[slot];
          const camera=new THREE.OrthographicCamera(-size,size,size/2,-size/2,.1,100);
          camera.position.set(x+dx,y+dy,z+dz);camera.lookAt(x,y,z);
          try{
            previewRenderer.setSize(288,144,false);
            return values.map(value=>{
              const option={...custom,[slot]:value};
              decorateCar(model,option,true);
              fitHeight(rideOffset(option));
              previewRenderer.render(previewScene,camera);
              return previewCanvas.toDataURL('image/png');
            });
          }finally{
            decorateCar(model,custom,true);
            fitHeight(rideOffset(custom));
            lastWidth=0;draw();
          }
        }
        function visit(station,progress){
          const pose={
            desk:[11,9,-3,8,5.8,-12],
            shop:[-6,10,2,-7,5,-12],
            lane:[17,7,2,44,4,0],
          }[station];
          if(!tour)tour={start:view.position.clone()};
          exitScenery.visible=station==='lane' && progress>.55;
          tour.pose=pose;tour.t=progress*progress*(3-2*progress);
          draw();
        }

        function resetView(){
          previewZoom=1;focusSlot='';serviceX=undefined;enginePreview?.focus?.();
          azimuth=dynoView?1.12:.7;
          elevation=dynoView?.21:workshopView?.51:.4;
        }
        function draw() {
          if (disposed) return;
          const width = Math.max(1, previewCanvas.clientWidth || 600), height = Math.max(1, previewCanvas.clientHeight || 300);
          if (width !== lastWidth || height !== lastHeight) {
            previewRenderer.setSize(width, height, false); view.aspect = width / height; view.updateProjectionMatrix();
            lastWidth = width; lastHeight = height;
          }
          const rear=workshopView&&focusSlot==='exhaust';
          const closeup=workshopView&&focusSlot;
          const service=workshopView&&serviceX!==undefined,z=service?5.4:0;
          const x=service?serviceX:closeup?(rear?-6:4.8):0,y=service?2.25:closeup?(rear?1.8:4.7):workshopView?4:3;
          const radius=previewZoom*(service?Math.max(12,13/view.aspect):closeup?Math.max(15,15/view.aspect):dynoView||workshopView?Math.max(27,34/view.aspect):home?Math.max(26,32/view.aspect):view.aspect<1.4?44:35);
          view.position.set(x+Math.cos(azimuth)*radius*Math.cos(elevation),y+Math.sin(elevation)*radius,z+Math.sin(azimuth)*radius*Math.cos(elevation));
          if(tour){
            const {start,pose,t}=tour;
            view.position.copy(start).lerp(new THREE.Vector3(...pose.slice(0,3)),t);
            view.position.y+=Math.sin(t*Math.PI)*5;
            bay?.frame(view.position);
            view.lookAt(pose[3]*t,3+(pose[4]-3)*t,pose[5]*t);
          }else{
            bay?.frame(view.position);view.lookAt(x,y,z);
          }
          previewRenderer.render(previewScene, view);
        }
        return {
          draw,
          visit,
          installExterior, exteriorImages,
          spinDyno(distance){if(dynoView&&bay){bay.spin(distance);draw();}},
          setWorkshop(open,loadout,dyno=false) {
            cancelFit();
            if((open||dyno)&&!bay)bay=window.createNeuroBay?.(THREE,previewScene,previewWheels);
            platform.visible=!(bay&&(open||dyno));
            bay?.show(open||dyno,dyno);
            if(dyno!==dynoView)bay?.spin(0);
            if(open&&!enginePreview)enginePreview=window.createNeuroEnginePreview?.(THREE,model,bodyOutline,()=>draw(),roundedBox,previewWheels);
            const changed=open!==workshopView||dynoView!==dyno;
            dynoView=dyno;workshopView=open;
            if(changed)resetView();
            enginePreview?.set(loadout||{});enginePreview?.open(open);
            for(const part of previewScene.children)if(part.userData.ceilingFixture)part.visible=!open;
            draw();
          },
          partImage(id){
            if(partImages.has(id))return partImages.get(id);
            const part=enginePreview?.clonePart(id);if(!part)return;
            const thumb=new THREE.Scene();thumb.background=new THREE.Color('#10212c');thumb.environment=previewScene.environment;
            thumb.add(part,new THREE.HemisphereLight('#ecf9ff','#253948',3));
            const lamp=new THREE.DirectionalLight('#ffffff',4);lamp.position.set(4,8,6);thumb.add(lamp);
            const bounds=new THREE.Box3().setFromObject(part),size=bounds.getSize(new THREE.Vector3());
            part.position.sub(bounds.getCenter(new THREE.Vector3()));
            const camera=new THREE.OrthographicCamera(-1,1,.5,-.5,.1,100);
            camera.position.set(size.z>size.x?15:6,9,size.z>size.x?6:15);camera.lookAt(0,0,0);camera.updateMatrixWorld();
            const projected=new THREE.Box3().setFromObject(part).applyMatrix4(camera.matrixWorldInverse).getSize(new THREE.Vector3());
            camera.zoom=.9/Math.max(projected.x/2,projected.y);camera.updateProjectionMatrix();
            try{
              previewRenderer.setSize(320,160,false);previewRenderer.render(thumb,camera);
              const url=previewCanvas.toDataURL('image/png');partImages.set(id,url);return url;
            }finally{lastWidth=0;draw();}
          },
          zoom(amount){previewZoom=Math.max(.55,Math.min(2,previewZoom+amount));draw();},
          playInstallation(before,after,slot){enginePreview?.set(before,true);this.previewEngine(after,slot);},
          previewEngine(loadout,slot){
            if(workshopView&&!slot&&focusSlot)resetView();
            if(workshopView&&slot){serviceX=enginePreview?.focus(slot);focusSlot=slot;previewZoom=1;azimuth=slot==='exhaust'?2.7:slot==='fuel'?-.45:.45;elevation=slot==='exhaust'?.22:.93;}
            if(serviceX!==undefined){azimuth=1.14;elevation=.28;}
            enginePreview?.set(loadout);draw();
          },
          rotate(x, y = 0) { azimuth += x; elevation = Math.max(0.12, Math.min(1.35, elevation + y)); draw(); },
          reset() { resetView(); draw(); },
          setSkin(skin) {
            cancelFit();
            tour=null;exitScenery.visible=false;
            const matte = skin.finish === 'matte', metallic = skin.finish === 'metallic';
            for (const part of model.children.filter((part, index) => index === 0 || index === 2 || part.userData.paint)) {
              const paint = part.material;
              paint.color.set(skin.color); paint.emissive?.set('#000000');
              paint.roughness = matte ? 0.82 : metallic ? 0.27 : 0.4;
              paint.metalness = matte ? 0.08 : metallic ? 0.75 : 0.35;
              paint.clearcoat = matte ? 0.08 : 0.6;
            }
            for (const index of [3, 4]) model.children[index].material.color.set(skin.accent);
            enginePreview?.paint(skin.color,skin.accent);
            fitHeight(rideOffset(skin.customization));
            decorateCar(model,skin.customization,true);
            draw();
          },
          dispose() { disposed = true; cancelFit(); bay?.dispose(); enginePreview?.dispose(); const look=carLooks.get(model);look?.map?.dispose();look?.rim.dispose(); geometries.forEach((item) => item.dispose()); surfaces.forEach((item) => item.dispose()); previewRenderer.dispose(); },
        };
      },
      dispose() {
        listeners.forEach(([type, handler, settings]) => canvas.removeEventListener(type, handler, settings));
        const geometries = new Set([...rimCastings.values(), springGeometry, suspensionCylinder, wetBandGeometry, foliageGeometry, lightFoliageGeometry]);
        const materials = new Set([rotor, dryBandMaterial, wetBandMaterial, damperMaterial, springMaterial, safetyRed, safetyBlue, safetyYellow, safetyGreen, safetyOff]);
        scene.traverse((object) => {
          if (object.geometry) geometries.add(object.geometry);
          if (object.material) materials.add(object.material);
        });
        geometries.forEach((geometry) => geometry.dispose());
        if (!geometries.has(wheelGeometry)) wheelGeometry.dispose();
        if (!geometries.has(ultraWheelGeometry)) ultraWheelGeometry.dispose();
        models.forEach((model) => { materials.add(model.playerPaint); materials.add(model.playerStripe); });
        materials.forEach((surface) => surface.dispose());
        textures.forEach((texture) => texture.dispose());
        for(const mat of [runningLamp,highLamp,tailLamp,scuff,headlights,hotRotor,warmRotor])materials.add(mat);
        sun.shadow.map?.dispose();
        renderer.dispose();
      },
      update(population, leader, showSensors, target = leader, finished = false, safetyState = null) {
        if(leader?.drag&&!strip)dragStrip(population.length);
        if(strip)strip.visible=!!leader?.drag&&!ceremony;
        safetySignal=finished?'off':safetyState?.signal||'off';
        const safetyNow=performance.now(),blink=Math.floor(safetyNow/450)%2===0;
        const signal=safetySignal==='off'&&!finished?leader?.flag:safetySignal;
        const lamp=signal==='yellow'?safetyYellow:signal==='green'?safetyGreen:signal==='red'?safetyRed:signal==='blue'?safetyBlue:safetyOff;
        for(const leds of safetyLeds)leds.material=blink?lamp:safetyOff;
        if(safetyState?.car && !ceremony && (safetyState.phase!=='idle'||introProgress!==null||Math.hypot(camera.position.x-safetyState.car.x,camera.position.z-safetyState.car.y)<350)){
          const safetyDisplay=safetyMotion(safetyState.car,safetyState.time,safetyNow,safetyState.phase==='idle');
          population=[...population,safetyDisplay];
        }
        const wet = clamp(leader?.wetness || 0, 0, 1);
        const rain = clamp(leader?.rainIntensity || 0, 0, 1);
        if(rallyRoad)updateMud(wet);
        asphalt.roughness = .96 - wet * .63;
        asphalt.color.lerpColors(dryAsphaltColor, wetAsphaltColor, leader.night ? wet * .68 : wet);
        scene.background.lerpColors(drySkyColor, rainySkyColor, rain);
        sun.intensity = 3 - rain * 1.8;
        updateLighting?.(target||leader,leader.night,leader.wetness||0);
        updateLine(leader?.lineDrying);
        showPuddles(wet);
        if(leader.storm){
          const flash=reduceCameraMotion?0:leader.lightning||0;
          sun.intensity*=1-.24*leader.storm;
          skyLight.intensity+=flash*.75;
          scene.background.multiplyScalar(1-.24*leader.storm+flash*.65);
        }
        // Update a single batch at 12 Hz, only while the stands are nearby.
        const cheer=Math.floor(safetyNow/83);
        if(crowdArms && grandstandDetails.visible && cheer!==lastCheer && (leader.crowd>0||lastCheer<0||ceremony)){
          lastCheer=cheer;
          const pose=fxTransform;
          fans.forEach((p,i)=>{
            const raise=Math.sin(cheer*.44+i*1.7);
            for(let j=0;j<2;j++){
              const side=j?1:-1;
              pose.position.set(p.x+side*1.17,p.y+1.25+raise*.55,p.z);
              pose.rotation.set(0,0,-side*(.38+raise*.32));
              pose.scale.set(.39,2.1,.39);pose.updateMatrix();
              crowdArms.setMatrixAt(2*i+j,pose.matrix);
            }
          });
          crowdArms.instanceMatrix.needsUpdate=true;
          flags.forEach(({flag,angle},i)=>flag.rotation.y=angle+.32*Math.sin(cheer*.45+i));
        }
        const engineerTime = Date.now();
        for (const engineer of pitEngineers) {
          // Não anima nem redesenha monitores fora do alcance da câmera.
          const engineerRange = minimal ? 40 : options.quality === 'performance' ? 75 : 175;
          engineer.station.visible = engineer.station.position.distanceToSquared(camera.position) < engineerRange * engineerRange;
          if (!engineer.station.visible) continue;
          const teamCar = population.find(car => car.id === engineer.bay + 1);
          const t = engineerTime / 1000 + engineer.index;
          engineer.head.rotation.y = Math.sin(t * .55) * .12;
          engineer.hands.forEach((arm, index) => { arm.rotation.x = Math.sin(t * 7 + index * 2) * .055; });
          if (engineer.ctx && engineerTime - engineer.lastUpdate >= (options.quality === 'performance' ? 500 : 250)) {
            engineer.lastUpdate = engineerTime;
            const ctx = engineer.ctx;
            ctx.fillStyle = '#081521'; ctx.fillRect(0, 0, 256, 128);
            ctx.fillStyle = '#63ebbc'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(`BOX ${engineer.bay + 1} / TELEMETRIA`, 10, 22);
            ctx.fillStyle = '#edf7ff'; ctx.font = '16px monospace';
            ctx.fillText(teamCar ? `${Math.round((teamCar.speed || 0) * 54)} km/h   M${teamCar.gear || 1}` : 'AGUARDANDO PILOTO', 10, 48);
            ctx.fillText(teamCar ? `PNEUS ${Math.round((teamCar.tyreLife ?? 1) * 100)}%` : 'SEM TELEMETRIA', 10, 72);
            ctx.fillStyle = '#203c4c'; ctx.fillRect(10, 91, 236, 15);
            ctx.fillStyle = '#63ebbc'; ctx.fillRect(10, 91, 236 * Math.min(1, (teamCar?.rpm || 0) / 8000), 15);
            engineer.map.needsUpdate = true;
          }
        }
        snapshot = { leader, target, targetIndex: population.indexOf(target) };
        models.forEach((model, index) => { model.group.visible = index < population.length; });
        let builtCrew = false;
        population.forEach((car, index) => {
          if(rallyPose) car={...car,...rallyPose,player:true};
          const model = models[index] || (models[index] = createCarModel(index));
          const lightweight = options.quality === 'performance';
          if (model.lightweight !== lightweight) {
            model.lightweight = lightweight;
            model.group.traverse(part => {
              if (part.userData.performanceDetail) part.visible = !lightweight;
            });
          }
          if(car.safetyVehicle){dressSafetyCar(model);model.safetyBeacons.forEach((lamp,i)=>lamp.material=safetySignal==='yellow'&&(blink===(i===0))?safetyYellow:safetyOff);}
          if(car.eliminated&&!ceremony){model.group.visible=false;return;}
          const original = car;
          updateNameplate(model, car, car === target);
          // Animação somente visual: tempos, voltas, colisões e recompensas já estão fechados.
          if (ceremony) {
            const place = ceremony.ids.indexOf(car.id);
            if (place < 0) { model.group.visible = false; return; }
            // Front parking slot arrives first. Ranking order would send third
            // place through the winner's already parked car on this shared lane.
            const arrivalDelay = [.4, .8, 0][place];
            const t = clamp((ceremony.time - arrivalDelay) / 4, 0, 1);
            const remaining = 100 * (1 - t) ** 3;
            const p = circuitPoint(ceremony.distance + [0, -25, 25][place] - remaining, 24);
            car = { ...car, ...p, speed: 1.25 * (1 - t) ** 2, steering: 0, pitState: null, pitExit: false, bodyRoll: 0 };
            model.coast = null;
          } else if (options.racePresentation && !car.safetyVehicle && !car.pitExit && (finished || car.done)) {
            if (!model.coast) {
              const nearest = track.nearest(car.x, car.y);
              if (Number.isFinite(nearest.distance)) {
                const lane = (car.x - nearest.x) * -nearest.ty + (car.y - nearest.y) * nearest.tx;
                model.coast = { at: Date.now(), progress: nearest.progress, lane,
                  speed: Math.max(0, model.lastSpeed ?? car.speed), x: car.x, y: car.y, angle: car.angle };
              }
            }
            if (model.coast) {
              const coast = model.coast;
              const t = Math.min(6, Math.max(0, (Date.now() - coast.at) / 1000));
              const distance = coast.speed * 60 * (t - t * t / 12);
              const p = circuitPoint(coast.progress + distance, coast.lane * Math.exp(-distance / 240));
              const blend = Math.min(1, t / 0.8);
              const angleDelta = Math.atan2(Math.sin(p.angle - coast.angle), Math.cos(p.angle - coast.angle));
              car = { ...car, x: p.x, y: p.y,
                angle: coast.angle + angleDelta * blend, speed: coast.speed * (1 - t / 6), steering: 0 };
              if (original === target) snapshot.target = car;
            }
          } else {
            model.coast = null;
            model.lastSpeed = car.speed;
          }
          model.group.visible = true;
          // Visual work only. Never delay the followed car or the simulation.
          const inBox = car.pitState === 'service';
          const range = minimal ? 65 : lightweight ? 110 : 210;
          const nearBox = (camera.position.x-car.x)**2+(camera.position.z-car.y)**2 < range*range;
          const service = inBox && (original===target || (nearBox && (model.crew || !builtCrew)));
          if(service && !model.crew) builtCrew=true;
          const serviceTime = service ? (1-car.pitTimer/(car.pitDuration||480))*8 : 0;
          const lift = service ? Math.min(1, Math.max(0, serviceTime - 0.7), Math.max(0, 7.7 - serviceTime)) * 0.9 : 0;
          const roadHeight = track.heightAt(car.x, car.y) + .15;
          model.group.position.set(car.x, roadHeight + lift, car.y);
          updatePitCrew(model, service, serviceTime, lift, car);
          const forwardX = Math.cos(car.angle), forwardY = Math.sin(car.angle);
          const pitch = Math.atan2(track.heightAt(car.x + forwardX * 8, car.y + forwardY * 8)
            - track.heightAt(car.x - forwardX * 8, car.y - forwardY * 8), 16);
          const bank = -Math.atan2(track.heightAt(car.x - forwardY * 4, car.y + forwardX * 4)
            - track.heightAt(car.x + forwardY * 4, car.y - forwardX * 4), 8);
          const suspensionTime = Date.now();
          const suspensionDt = Math.min(.1, Math.max(0, (suspensionTime - (model.suspensionTime ?? suspensionTime)) / 1000));
          const headingDelta = model.lastHeading === undefined ? 0 : Math.atan2(Math.sin(car.angle - model.lastHeading), Math.cos(car.angle - model.lastHeading));
          const teleported = model.lastX !== null && Math.hypot(car.x - model.lastX, car.y - model.lastY) > 30;
          // Online: deriva a aceleração lateral do movimento interpolado, sem novas mensagens.
          const lateral = suspensionDt > 0 ? headingDelta / suspensionDt * Math.max(0, car.speed) * 15 : 0;
          const desiredRoll = service || car.pitExit || car.cooldown || teleported ? 0
            : clamp(Number.isFinite(car.bodyRoll) ? car.bodyRoll : lateral / 9.81 * .075, -.085, .085);
          const resetSuspension = (ceremony && car.speed===0) || teleported || Boolean(car.cooldown);
          model.rollSpring ||= { value: 0, velocity: 0 };
          model.suspensionRoll = smoothSuspension(model, 'rollSpring', desiredRoll, suspensionDt, 7, resetSuspension);
          const visualBank = smoothSuspension(model, 'bankSpring', bank, suspensionDt, 12, resetSuspension);
          // Positive pitch raises the nose. Suppress load transfer across teleports and pit lifts.
          const loadTransfer = resetSuspension || service || car.pitExit || car.rally?.air ? 0 :
            clamp((car.throttle||0)*.012-(car.brake||0)*.034,-.034,.012)*Math.min(1,Math.abs(car.speed));
          const visualPitch = smoothSuspension(model, 'pitchSpring', car.rally?.air ? car.rally.pitch : pitch+loadTransfer, suspensionDt, car.rally?.landingTicks ? 55 : 12, resetSuspension);
          const visualHeight = smoothSuspension(model, 'heightSpring', roadHeight, suspensionDt, 14, resetSuspension || !!car.rally?.landingTicks);
          model.group.position.y = clamp(visualHeight, roadHeight - .35, roadHeight + .35) + lift
            + (car.rally ? car.rally.air-car.rally.compression : 0) + (car.rally?.suspension ? .32 : rideOffset(car.skin?.customization));
          model.lastHeading = car.angle; model.suspensionTime = suspensionTime;
          model.group.rotation.set(visualBank + model.suspensionRoll, -car.angle, visualPitch, 'YZX');
          model.group.updateWorldMatrix(false, false);
          // Limite de compressão: protege assoalho e para-choques nas cristas.
          let clearance = 0;
          for (const x of [-8.3, 0, 8.3]) for (const z of [-3.9, 0, 3.9]) {
            const underside = contactPoint.set(x, 1.2, z).applyMatrix4(model.group.matrixWorld);
            clearance = Math.max(clearance, track.heightAt(underside.x, underside.z) + .25 - underside.y);
          }
          if (clearance > 0) { model.group.position.y += clearance; model.group.updateWorldMatrix(false, false); }
          // Origem no bocal real: acompanha relevo e suspensão sem colar a fumaça ao carro.
          // No modo Desempenho, somente o carro acompanhado emite, com menor frequência.
          if (exhaust && options.speedEffects !== false && car.alive !== false && !car.done
            && !car.cooldown && car.rpm > 0 && !service && !ceremony
            && (!lightweight || original === target)
            && (original === target || camera.position.distanceToSquared(model.group.position) < 160 * 160)
            && suspensionTime - (model.lastExhaustAt ?? -Infinity) >= (car.smoking ? 58 : minimal ? 680 : lightweight ? 340 : 190)) {
            model.lastExhaustAt = suspensionTime;
            for (const side of [-1, 1]) {
              const outlet = contactPoint.set(-8.9, 1.9, side * 2.5).applyMatrix4(model.group.matrixWorld);
              exhaustPool[exhaustIndex++ % 48] = { at: suspensionTime, x: outlet.x, y: outlet.y, z: outlet.z,
                angle: car.angle, bank: 0, pitch: 0, size: car.smoking ? 4.8 : 1.1 + Math.min(1, Math.max(0, car.throttle || 0)) * .3,
                drift: (car.speed || 0) * 6 - 1.8 };
            }
          }
          const distance = model.lastX === null ? 0 : Math.hypot(car.x - model.lastX, car.y - model.lastY);
          // Water fans outward under braking/sliding; ordinary driving leaves a low trail.
          const water = clamp(car.wetness || 0, 0, 1);
          const brakingHard = (car.activations?.[2]?.[1] ?? 0) < -0.85 || car.brake > .8;
          // Poeira baixa nas duas rodas traseiras, só em terra seca.
          const followsCar=original===target || original.id===target?.id;
          if (dust && car.rally?.surface==='dirt' && !car.rally.air && !car.offRoad
            && water<.04 && rain<.01 && car.speed>.35 && !car.pitExit && !car.pitState
            && !car.cooldown && !car.done && !model.coast && !ceremony && introProgress===null
            && (followsCar || (!lightweight && camera.position.distanceToSquared(model.group.position)<150**2))
            && suspensionTime-(model.lastDustAt??-Infinity)>=(followsCar?clamp(60/car.speed,16,75):95)) {
            model.lastDustAt=suspensionTime;
            const intensity=clamp((car.speed-.35)/2.1,0,1);
            const burst=car.rally.landingTicks<=5 ? car.rally.landingForce||0 : 0;
            for (const side of [-1,1]) {
              const wheel=contactPoint.set(-7.3,.3,side*4).applyMatrix4(model.group.matrixWorld);
              dustPool[dustIndex++ % dust.count]={at:suspensionTime,x:wheel.x,z:wheel.z,
                y:track.heightAt(wheel.x,wheel.z)+1.1,angle:car.angle,bank:0,pitch:0,side,
                dx:forwardX*car.speed*1.3,dz:forwardY*car.speed*1.3,size:(3.8+intensity*3.8+burst*3)*(.9+random()*.2)*(followsCar?1:.75)};
            }
          }
          const waterBurst = water > .25 && car.speed * 54 > 65 && (brakingHard || car.sliding);
          if (spray && options.speedEffects !== false && !model.coast && !car.offRoad && !car.cooldown
            && !car.pitState && water > .12 && car.speed * 54 > 35 && distance > 0 && distance < 20
            && suspensionTime - (model.lastSprayAt ?? -Infinity) >= (options.quality === 'performance' ? 200 : 120)) {
            const jets = waterBurst && options.quality !== 'performance' ? 3 : 1;
            for (const axle of waterBurst ? [-6, 5] : [-6]) for (const side of [-1, 1]) for (let jet = 0; jet < jets; jet++) {
              const x = car.x + forwardX * axle - forwardY * side * 4;
              const z = car.y + forwardY * axle + forwardX * side * 4;
              sprayPool[sprayIndex++ % spray.count] = { x, z, y: track.heightAt(x, z) + .35,
                at: suspensionTime, angle: car.angle, bank, pitch,
                burst: waterBurst, lifetime: waterBurst ? 700 : 450,
                spread: side * (waterBurst ? 3 + jet * 2 : .7) * water,
                lift: waterBurst ? (2 + jet * 1.2) * water : .85,
                size: (waterBurst ? .5 + jet * .1 : .24 + .34 * clamp(car.speed / 3.8, 0, 1)) * water };
            }
            model.lastSprayAt = suspensionTime;
          }
          model.fxTravel = (model.fxTravel || 0) + distance;
          // O pedal responde imediatamente; a força física do freio sobe gradualmente.
          const strongTireStress = car.driftMode ? car.sliding && car.speed * 54 >= 30 : car.speed * 54 >= 130 && brakingHard;
          if (skids && !car.rally && water <= .12 && !model.coast && !car.offRoad && !car.cooldown && strongTireStress
            && distance > 0 && distance < 20 && model.fxTravel >= 4) {
            const trailAngle = car.driftMode ? Math.atan2(car.y - model.lastY, car.x - model.lastX) : car.angle;
            const emitSmoke = options.speedEffects !== false
              && (options.quality !== 'performance' || car.driftMode)
              && suspensionTime - (model.lastSmokeAt ?? -Infinity) >= (options.quality === 'performance' ? 160 : 80);
            for (const side of [-1, 1]) {
              const x = car.x - forwardX * 5 - forwardY * side * 4;
              const z = car.y - forwardY * 5 + forwardX * side * 4;
              const effect = { x, z, y: track.heightAt(x, z) + 0.25, at: Date.now(), angle: trailAngle,
                bank, pitch, length: Math.min(8, model.fxTravel + 1) };
              skidPool[skidIndex++ % 256] = effect;
              if (emitSmoke) smokePool[smokeIndex++ % 48] = effect;
            }
            if (emitSmoke) model.lastSmokeAt = suspensionTime;
            model.fxTravel = 0;
          } else if (water > .12 || !strongTireStress || distance >= 20) model.fxTravel = 0;
          // O giro acompanha o deslocamento, sem depender do FPS ou girar durante a pausa.
          if (distance < 30) {
            const direction = (car.x - (model.lastX ?? car.x)) * forwardX + (car.y - (model.lastY ?? car.y)) * forwardY;
            model.spin = (model.spin - Math.sign(direction) * distance / wheelRadius) % (Math.PI * 2);
          }
          model.lastX = car.x; model.lastY = car.y;
          const up = carUp.set(0, 1, 0).applyQuaternion(model.group.quaternion);
          const distanceSq=camera.position.distanceToSquared(model.group.position);
          const distant=lightweight && original!==target && !service && !ceremony && !car.rally &&
            distanceSq > (model.distant ? 135 : 155)**2;
          if(model.distant!==distant || model.detailQuality!==lightweight){
            model.distant=distant;
            model.detailQuality=lightweight;
            for(const {wheel} of model.wheels)for(const mesh of wheel.children)
              mesh.visible=!distant && (!lightweight || !mesh.userData.performanceDetail);
          }
          model.wheels.forEach((assembly, wheelIndex) => {
            const { pivot, wheel, x, z, strut, arms } = assembly;
            // Contra-inclinação e altura independentes mantêm o pneu apoiado.
            pivot.rotation.x = -model.suspensionRoll;
            const contact = contactPoint.set(x, wheelRadius, z).applyMatrix4(model.group.matrixWorld);
            const height = track.heightAt(contact.x, contact.z) + 0.15 + wheelRadius + lift;
            pivot.position.y = car.rally?.air ? wheelRadius - (car.rally.suspension ? .43 : .15)
              : wheelRadius + (height - contact.y) / up.y;
            pivot.position.z = z;
            if (service) {
              const serviceZ = serviceTime < 3.2
                ? Math.abs(z) + (9.3 - Math.abs(z)) * pitPhase(serviceTime, 2, 1.2)
                : 6 + (Math.abs(z) - 6) * pitPhase(serviceTime, 4.2, 1);
              pivot.position.z = Math.sign(z) * serviceZ;
            }
            wheel.visible = !(service && serviceTime >= 3.2 && serviceTime < 4.2);
            const heat=(car.brakeHeat||0)*(car.tuning?.balance==='balance2'?(x>0?1.1:.84):car.tuning?.balance==='balance0'?(x>0?.9:1.08):1);
            assembly.disc.material=heat>.78?hotRotor:heat>.5?warmRotor:rotor;
            wheel.rotation.z = model.spin;
            const installed = inBox && car.pitTimer <= (car.pitDuration||480)*.475;
            const flat = !installed && car.tyreBurst && car.burstWheel === wheelIndex;
            wheel.scale.set(flat ? .8 : 1, flat ? .65 : 1, 1);
            wheelCompound(wheel, installed ? car.pitCompound || car.tyreCompound : car.tyreCompound);
            pivot.rotation.y = !service && x > 0 ? -car.steering * .4 : 0;
            // Confere toda a banda de rodagem, inclusive as bordas e pneus furados.
            // Repete porque mover no eixo local também altera a posição no relevo.
            for (let pass = 0; pass < (distant ? 0 : 2); pass++) {
              pivot.updateWorldMatrix(false, false);
              wheel.updateWorldMatrix(false, false);
              let correction = -Infinity;
              for (const sample of tireSamples) for (const side of tireSides) {
                const point = contactPoint.set(sample[0], sample[1], side).applyMatrix4(wheel.matrixWorld);
                correction = Math.max(correction, track.heightAt(point.x, point.z) + .19 + lift - point.y);
              }
              pivot.position.y += (car.rally?.air ? Math.max(0,correction) : correction) / up.y;
            }
            const detailVisible = options.quality === 'performance'
              ? service && original === target
              : distanceSq < 220 * 220;
            strut.visible = detailVisible; arms.forEach(arm => { arm.visible = detailVisible; });
            if (detailVisible) placeSuspension(assembly);
          });
          const customized = car.skin;
          decorateCar(model.group,customized?.customization);
          if (customized) {
            model.playerPaint.color.set(car.skin.color);
            model.playerStripe.color.set(car.skin.accent || "#163d33");
            const matte = car.skin.finish === 'matte';
            const metallic = car.skin.finish === 'metallic';
            model.playerPaint.roughness = matte ? 0.82 : metallic ? 0.27 : 0.4;
            model.playerPaint.metalness = matte ? 0.08 : metallic ? 0.75 : 0.35;
            model.playerPaint.clearcoat = options.quality === 'performance' ? 0 : matte ? 0.08 : options.quality === 'ultra' ? 1 : 0.6;
          }
          if (!customized) model.playerStripe.color.set("#163d33");
          model.stripes[1].visible = Boolean(customized);
          const surface = customized ? model.playerPaint : original === leader ? leaderMaterial
            : car.alive ? bodyMaterials[index % 3] : crashedMaterial;
          model.body.material = surface;
          if (service) for (const part of model.serviceTeam.panels) part.material = surface;
          model.roof.material = surface;
          model.group.children.filter((part) => part.userData.paint).forEach((part) => { part.material = surface; });
          model.frontWheels.forEach((wheel) => { wheel.rotation.y = -car.steering * 0.4; });
          if(!car.safetyVehicle&&car.vehicle)updateExterior(model,car);
        });

        sensors.visible = showSensors;
        if (showSensors) {
          [-1.2, -0.6, 0, 0.6, 1.2].forEach((offset, index) => {
            const distance = leader.inputs[index] * 160;
            sensorPositions.set([
              leader.x, track.heightAt(leader.x, leader.y) + 7, leader.y,
              leader.x + Math.cos(leader.angle + offset) * distance,
              track.heightAt(leader.x + Math.cos(leader.angle + offset) * distance,
                leader.y + Math.sin(leader.angle + offset) * distance) + 7,
              leader.y + Math.sin(leader.angle + offset) * distance,
            ], index * 6);
          });
          sensorGeometry.attributes.position.needsUpdate = true;
        }
        updateTireEffects();
        render();
      },
    };
  };
})();
