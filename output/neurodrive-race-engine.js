/* Regras da corrida, independentes do DOM e do desenho. Física fixa em 60 Hz. */
(() => {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const analog = (value, min = 0) => Number.isFinite(value) ? clamp(value, min, 1) : 0;
  const playerCommand = command => [
    command.left || command.right ? Number(Boolean(command.right)) - Number(Boolean(command.left)) : analog(command.steering, -1),
    command.brake || analog(command.braking) > 0 ? -(command.brake ? 1 : analog(command.braking)) : command.accelerate ? 1 : analog(command.throttle),
  ];
  const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
  // Shared world coordinates keep the visible pools and wheel contact in sync.
  const poolCache = new WeakMap();
  window.neuroPuddles = track => {
    if (!poolCache.has(track)) {
      const pools = [];
      for (let d = 510, i = 0; d < track.length - 200; d += 790, i++) {
        const p = track.pointAt(d, (i % 2 ? -1 : 1) * track.halfWidth * .32);
        pools.push({...p, cos:Math.cos(p.angle), sin:Math.sin(p.angle)});
      }
      poolCache.set(track, pools);
    }
    return poolCache.get(track);
  };
  function roadWater(track, car) {
    if (!(car.wetness > .55) || car.speed < 1.3 || car.rally?.air) return 0;
    for (const p of window.neuroPuddles(track)) {
      const x=car.x-p.x, y=car.y-p.y;
      if (Math.abs(x)>38 || Math.abs(y)>38) continue;
      const depth=1-((x*p.cos+y*p.sin)/34)**2-((y*p.cos-x*p.sin)/13)**2;
      if (depth>0) return depth * (car.wetness-.55)/.45 * clamp((car.speed-1.3)/1.5,0,1)
        * (car.tyreCompound==='wet'?.31:.62);
    }
    return 0;
  }
  const weatherGripFactor = car => {
    const wet = clamp((car.wetness || 0) - (car.lineGrip || 0), 0, 1);
    // A primeira umidade pouco afeta o slick; a perda cresce com o acúmulo de água.
    return (1-(car.aquaplane||0)) * (car.tyreCompound === 'wet' ? .88 - wet * .10 : 1 - .72 * wet * wet);
  };
  const tyreGripFactor = car => {
    const wear = !car.tyreWearEnabled ? 1 : car.tyreBurst ? .16 : 1 - .5 * Math.pow(1 - clamp(car.tyreLife ?? 1, 0, 1), 1.7);
    return wear * weatherGripFactor(car);
  };

  // Transmissão automática simplificada: faixas de velocidade e força por marcha.
  const MAX_RACE_SPEED = 205 / 54;
  const vehicles = Object.freeze({
    balanced: Object.freeze({ name:'Equilibrado', mass:1400, speed:205, power:1, grip:1, brake:1, rear:1 }),
  });
  // Damage is cosmetic. Store only the strongest hit on each face.
  function markDamage(car,nx,ny,force){
    if(force<.18||!Number.isFinite(force))return;
    const front=nx*Math.cos(car.angle)+ny*Math.sin(car.angle);
    const side=ny*Math.cos(car.angle)-nx*Math.sin(car.angle);
    const face=Math.abs(front)>.66?(front>0?'front':'rear'):(side>0?'right':'left');
    const severity=force>.58?2:1;
    if((car.damage?.[face]||0)<severity)car.damage={...car.damage,[face]:severity};
  }
  // Keep the wire identifier stable for saved replays and older clients.
  const vehicleId = () => 'balanced';
  const vehicle = car => window.NeuroTuning?.spec(vehicles.balanced,car.tuning,!!car.rally)||vehicles.balanced;
  window.NeuroVehicles = vehicles;
  window.neuroVehicleId = vehicleId;
  // Pure geometry, evaluated before moving any car: no grid-order advantage.
  window.neuroDraftTarget = (car, cars) => {
    if (car.done || car.disconnected || car.pitExit || car.pitState || car.cooldown || car.offRoad || car.driftMode || car.speed < 80/54) return 0;
    let best=0;
    const cos=Math.cos(car.angle), sin=Math.sin(car.angle);
    for(const other of cars) {
      if(other===car || other.done || other.disconnected || other.pitExit || other.pitState || other.cooldown || other.offRoad || other.speed<80/54 || Math.abs(wrap(other.angle-car.angle))>.22) continue;
      const dx=other.x-car.x, dy=other.y-car.y, ahead=dx*cos+dy*sin, side=Math.abs(-dx*sin+dy*cos);
      if(ahead<20 || ahead>150) continue;
      const width=10+ahead*.035;
      best=Math.max(best,clamp((150-ahead)/90,0,1)*clamp((ahead-20)/15,0,1)*clamp(1-side/width,0,1));
    }
    return best;
  };
  const gearLimits = [34, 66, 102, 140, 173, 205];
  const gearForce = [0.010, 0.009, 0.008, 0.006, 0.0045, 0.0041];
  const REV_LIMIT = 8000;
  const drivers = [
    { name: 'Luna Costa', style: 'Especialista em chuva', pace: 0.98, corner: 1.02, gap: 1, attack: .85, wetSkill: .08, conserve: .25, wetSwitch: .36, reserve: .09, color: '#e45d89' },
    { name: 'Rafa Torres', style: 'Agressivo', pace: 1.02, corner: 1.06, gap: 0.94, attack: 1.2, wetSkill: -.02, conserve: 0, wetSwitch: .48, reserve: .07, color: '#f0a43c' },
    { name: 'Bia Rocha', style: 'Estrategista', pace: 0.97, corner: 0.98, gap: 1.08, attack: .7, wetSkill: .02, conserve: 1, wetSwitch: .4, reserve: .12, color: '#976de0' },
    { name: 'Caio Lima', style: 'Velocista', pace: 1.04, corner: 0.96, gap: 1, attack: 1.05, wetSkill: -.04, conserve: .15, wetSwitch: .45, reserve: .08, color: '#48aadd' },
    { name: 'Nico Alves', style: 'Cauteloso', pace: 0.94, corner: 0.94, gap: 1.15, attack: .55, wetSkill: -.01, conserve: .65, wetSwitch: .38, reserve: .14, color: '#d95948' },
    { name: 'Dani Reis', style: 'Equilibrado', pace: 1, corner: 1, gap: 1.04, attack: 1, wetSkill: 0, conserve: .3, wetSwitch: .43, reserve: .09, color: '#5aba89' },
  ];
  function updatePowertrain(car, pedal, maximumSpeed, allowReverse) {
    const spec=vehicle(car);
    if(pedal>.2&&car.speed>.1)car.driveTicks=(car.driveTicks||0)+1;
    car.slipstream=clamp((car.slipstream||0)+clamp((car.draftTarget||0)-(car.slipstream||0),-.06,.025),0,1);
    // A sexta tem folga acima do limite da especial. O kit encurta só as cinco primeiras.
    const ratio=car.rally ? (car.rally.short && car.gear<6 ? .93 : 1) : spec.speed/205;
    maximumSpeed=maximumSpeed*ratio + (car.driftMode ? 0 : car.slipstream*6/54);
    if(car.rally) maximumSpeed=Math.min(maximumSpeed,195/54);
    if (car.player && !car.manual && car.gear !== 0) {
      car.reverseHold = allowReverse && pedal < -.5 && car.speed < .02 ? (car.reverseHold || 0) + 1 : 0;
      if (car.reverseHold >= 30) { car.gear = 0; car.brake = 0; }
    }
    if (car.gear === 0) {
      const drive = allowReverse ? (car.manual ? Math.max(0, pedal) : Math.max(0, -pedal)) : 0;
      const stop = !allowReverse || (car.manual ? pedal < 0 : pedal > 0);
      car.brake += clamp((stop ? 1 : 0) - car.brake, -.08, .045);
      car.throttle = stop ? 0 : drive; car.limiter = false; car.cutTicks = 0;
      car.shiftTicks = Math.max(0, (car.shiftTicks || 0) - 1);
      car.speed = clamp(car.speed + (stop ? car.brake * .026 : .0015 - (car.shiftTicks ? 0 : drive) * .009 * weatherGripFactor(car)), -25 / 54, 0);
      car.rpm = 900 + Math.abs(car.speed) * 54 / 25 * 3800;
      if (!car.manual && stop && car.speed >= 0) { car.gear = 1; car.reverseHold = 0; }
      return;
    }
    const kmh = car.speed * 54;
    const coupledRpm = 900 + kmh / (gearLimits[car.gear - 1]*ratio) * (REV_LIMIT - 900);
    car.throttle = Math.max(0, pedal);
    car.limiter = pedal > 0 && coupledRpm >= REV_LIMIT - 20;
    car.cutTicks = car.limiter ? car.cutTicks + 1 : 0;
    if (car.shiftTicks > 0) car.shiftTicks--;
    else if (!car.manual && car.gear < gearLimits.length && (car.rally ? coupledRpm >= 7600 : coupledRpm >= REV_LIMIT && car.cutTicks >= 6)) {
      car.gear++;
      car.shiftTicks = 14;
      car.limiter = false;
      car.cutTicks = 0;
    } else if (!car.manual && car.gear > 1 && kmh < gearLimits[car.gear - 2] * ratio * 0.78) {
      car.gear--;
      car.shiftTicks = 10;
    }
    const drag = 0.0015 + 0.0006 * (car.speed / 3.2) ** 2 * (1-.65*car.slipstream);
    car.brake += clamp(Math.max(0, -pedal) - car.brake, -0.08, 0.045);
    const vented=car.tuning?.brakes==='vented';
    const heat=car.brake * Math.abs(car.speed) * (vented?.00165:.0021);
    const cooling=(.0006+.00022*Math.abs(car.speed))*(vented?1.45:1)*(1+.6*(car.wetness||0));
    car.brakeHeat=clamp((car.brakeHeat||0)+heat-cooling,0,1);
    car.brakeWear=clamp((car.brakeWear||0)+heat*(.012+.03*car.brakeHeat),0,1);
    const fade=1-.35*clamp((car.brakeHeat-.63)/.37,0,1)-.18*car.brakeWear;
    // Worn tread also reduces stopping power, particularly on standing water.
    const treadLoss = car.tyreWearEnabled ? (1-clamp(car.tyreLife ?? 1,0,1)) ** 2 : 0;
    const traction = weatherGripFactor(car) * (1-treadLoss*(.12+.14*(car.wetness||0)));
    const boostForce=window.NeuroTuning?.force(car,pedal)||1;
    const force = car.brake > 0 ? -car.brake * 0.026 * traction * spec.brake * fade
      : car.shiftTicks || (car.manual && car.limiter) ? 0 : pedal * gearForce[car.gear - 1] * Math.sqrt(traction) * spec.power * (car.rally ? (car.rally.short && car.gear<6 ? 1.48 : 1.24) : 1) * (car.rally ? 1+(spec.speed-vehicles[vehicleId(car.vehicle)].speed)/205 : 1) * boostForce * (car.enginePower??1)
        * (car.player ? 1 : 1 + ((car.aiPower || 1) - 1) * (1 - .8 * clamp(car.wetness || 0, 0, 1)));
    const massFactor=car.fuelLevel==null?1:1-.025*car.fuelLevel;
    // Reserve mode leaves enough propulsion to reach pit entry.
    const reserve=car.fuelLevel===0&&force>0?clamp((1.25-car.speed)*3,.13,1):1;
    car.speed = clamp(car.speed + force*massFactor*reserve - drag, 0, maximumSpeed);
    const targetRpm = clamp(900 + car.speed * 54 / (gearLimits[car.gear - 1]*ratio) * (REV_LIMIT - 900), 900, REV_LIMIT);
    // Embreagem acopla gradualmente após a largada, sem trocar marchas parado.
    if (car.launchTicks > 0) { car.launchTicks--; car.rpm += (targetRpm - car.rpm) * 0.16; }
    else car.rpm = targetRpm;
  }

  // Bancada isolada da corrida. O rolo usa a velocidade das rodas a 60 Hz.
  window.createNeuroDynoRun = (tuning,manual=false,condition) => {
    const car={player:true,vehicle:'balanced',manual,gear:1,speed:0,rpm:900,brake:0,throttle:0,
      cutTicks:0,shiftTicks:0,tuning:window.NeuroTuning.normalize(tuning)};
    if(condition){
      window.NeuroMaintenance.attach(car,condition);
      window.NeuroMaintenance.update(car,0);
    }
    let ticks=0,firstCut=null;
    function canShift(direction){
      const gear=car.gear+direction;
      return manual&&!car.shiftTicks&&gear>=1&&gear<=gearLimits.length&&
        (direction===1||direction===-1&&car.speed*54<=gearLimits[gear-1]*vehicle(car).speed/205);
    }
    return {
      car,canShift,
      shift(direction){
        if(!canShift(direction))return false;
        car.gear+=direction;car.shiftTicks=14;car.cutTicks=0;
        return true;
      },
      step(throttle=0,braking=0){

        const pedal=clamp(throttle,0,1),brake=clamp(braking,0,1);
        if(car.engineFailure){car.rpm=0;return;}
        const rev=brake>0&&car.speed===0;
        const previous=car.rpm;
        updatePowertrain(car,brake>0?-brake:pedal,MAX_RACE_SPEED,false);
        if(rev){
          car.throttle=pedal;
          car.rpm=clamp(previous+(pedal?155:-110),900,REV_LIMIT);
          car.limiter=car.rpm>=REV_LIMIT&&pedal>0;
          if(car.limiter&&ticks%6<3)car.rpm-=120;
        }
        if(car.condition)window.NeuroMaintenance.update(car,0);
        if(pedal>0||ticks>0)ticks++;
        // O primeiro corte registra o tempo sem desligar os rolos.
        if(!brake&&pedal>0&&car.gear===gearLimits.length&&!car.shiftTicks&&
           (car.limiter||firstCut!==null&&car.rpm>=REV_LIMIT-40)){
          firstCut??=ticks;
          car.limiter=true;
          car.rpm=REV_LIMIT-120*(ticks%7<3?1:0);
        }
      },
      get seconds(){return ticks/60;},
      get firstCutSeconds(){return firstCut===null?null:firstCut/60;}
    };
  };

  function advanceCar(track, car, steering, pedal, maximumSpeed, allowReverse = true, handbrake = false) {
    car.aquaplane=Math.max(roadWater(track,car),(car.aquaplane||0)-.018);
    car.impact = (car.impact || 0) * 0.86;
    if (car.driftMode) {
      const demand = handbrake ? 1 : 0;
      const pressure = car.handbrake || 0;
      car.handbrake = pressure + (demand - pressure) * (demand ? .24 : .26);
      if (!demand && car.handbrake < .01) car.handbrake = 0;
    }
    if ((car.player || car.safetyControlled)) car.activations = [car.inputs, [], [steering, pedal]];
    // Menos curso em alta velocidade, entrada gradual e retorno mais rápido.
    const requestedSteering = (car.player || car.safetyControlled) ? steering * (0.78 - 0.34 * Math.abs(car.speed) / MAX_RACE_SPEED) : steering;
    const counterSteering = steering * car.steering < 0;
    const baseSteeringRate = (car.player || car.safetyControlled) ? (steering === 0 ? 0.055 : car.driftMode ? 0.04 :
      counterSteering ? 0.045 : 0.034 - 0.01 * clamp(Math.abs(car.speed) / MAX_RACE_SPEED, 0, 1)) : 0.06;
    const steeringRate = car.tuning?.rack==='quick-rack' && steering && !car.safetyControlled
      ? baseSteeringRate * 1.15 : baseSteeringRate;
    const steeringError = requestedSteering - car.steering;
    if (car.player && car.driftMode && !car.rally && !car.safetyControlled) {
      // Suaviza o início e o fim do giro sem continuar virando contra o comando.
      const targetStep = clamp(steeringError * .36, -steeringRate, steeringRate);
      const previous = (car.steeringStep || 0) * steeringError > 0 ? car.steeringStep : 0;
      const step = previous + (targetStep - previous) * (counterSteering ? .68 : .52);
      car.steeringStep = Math.abs(steeringError) < .001 || Math.abs(step) >= Math.abs(steeringError)
        ? steeringError : step;
      car.steering += car.steeringStep;
    } else {
      if (car.steeringStep) car.steeringStep = 0;
      car.steering += clamp(steeringError, -steeringRate, steeringRate);
    }
    if (!car.rally?.air) updatePowertrain(car, pedal, maximumSpeed, allowReverse);
    if (car.rally) window.NeuroRally.drive(track,car);
    if (car.driftMode && car.handbrake > 0) car.speed = Math.sign(car.speed) * Math.max(0, Math.abs(car.speed) - .024 * car.handbrake);
    car.offRoad = !track.contains(car.x, car.y);
    // Em alta, pequenos comandos fazem ajustes suaves; o giro cresce
    // progressivamente ao segurar o volante para uma curva mais fechada.
    const highSpeedBlend = clamp((car.speed * 54 - 60) / 100, 0, 1);
    const steeringCurve = 0.25 + 0.75 * Math.pow(Math.min(1, Math.abs(car.steering) / 0.78), 2);
    const requestedYaw = car.steering * (1 - highSpeedBlend * (1 - steeringCurve)) * 0.065 * car.speed / 3.2 * (car.tyreBurst ? .38 : 1);
    // v (m/s) × velocidade angular (rad/s) = aceleração lateral.
    // 1 unidade/quadro = 15 m/s. Pneus têm aderência finita, não giro ilimitado.
    const lateralDemand = Math.abs(requestedYaw * car.speed) * 900;
    // Margem arcade no asfalto: curvas suaves e médias são mais tolerantes.
    const tyreGrip = tyreGripFactor(car);
    const pressure=car.tuning?.pressure, stiffness=car.tuning?.stiffness;
    const uneven=car.offRoad||car.rally;
    const suspension=stiffness==='stiffness2'?(uneven?.94:1.035):stiffness==='stiffness0'?(uneven?1.06:.98):1;
    const bar = car.tuning?.antiRoll === 'sport-bar' ? (uneven ? .97 : 1.04) : 1;
    const grip = bar * suspension * (pressure==='pressure0'?1.035:pressure==='pressure2'?.97:1) * (car.offRoad ? 1.55 : 2.6) * 9.81 * tyreGrip * vehicle(car).grip * (car.rally?.grip ?? 1);
    const brakeLoad = (car.tuning?.brakeControl === 'trail-brake' ? .85 : 1) * Math.min(0.6, car.brake * (car.tuning?.balance==='balance2'?.71:car.tuning?.balance==='balance0'?.51:.6));
    const lateralGrip = grip * (car.safetyControlled ? 1 : car.aiGrip ?? 1) * Math.sqrt(1 - brakeLoad * brakeLoad);
    car.gripUsage = lateralDemand / lateralGrip;
    car.sliding = !car.rally?.air && car.gripUsage > (car.rally ? 1.6 : 1.15) && car.speed > 0.4;
    const maximumYaw = lateralGrip / Math.max(1, Math.abs(car.speed) * 900);
    let yaw = car.rally?.air ? 0 : clamp(requestedYaw, -maximumYaw, maximumYaw);
    if (car.driftMode) {
      // Finite lateral grip: a fast car needs a wider arc, not extra rotation.
      const highSpeed = clamp((Math.abs(car.speed) * 54 - 115) / 65, 0, 1);
      const driftYawLimit = (car.offRoad ? .65 : 1.9 - .55 * highSpeed) * 9.81
        / Math.max(1, Math.abs(car.speed) * 900);
      const targetYaw = clamp(requestedYaw * (1.28 - .16 * highSpeed), -driftYawLimit, driftYawLimit);
      car.driftYaw = (car.driftYaw || 0) + (targetYaw - (car.driftYaw || 0)) * .18;
      if (Math.abs(car.speed) < .2) car.driftYaw = 0;
      yaw = car.driftYaw;
    }
    if(car.rally && !car.rally.air){
      const r=car.rally;
      const lever=handbrake && car.speed>0 ? 1 : 0;
      const pressure=car.handbrake||0;
      car.handbrake=pressure+(lever-pressure)*(lever ? .24 : .15);
      if(!lever && car.handbrake<.001) car.handbrake=0;
      car.speed=Math.sign(car.speed)*Math.max(0,Math.abs(car.speed)-.014*car.handbrake);

      // Ao soltar o freio, o contravolante alinha a traseira sem iniciar outro drift.
      const speed=clamp((car.speed-.55)/.85,0,1);
      const previous=r.slip||0;
      const counter=previous*car.steering<0;
      const demand=!lever && counter ? 0 : car.steering*car.handbrake*.52;
      const target=speed*(demand+(r.pull||0)*10);
      const response=lever ? .145 : counter ? .11 : .096;
      const rate=(r.slipRate||0)*(1-2*response)+(target-previous)*response*response;
      r.slipRate=clamp(rate,-.012,.012);
      r.slip=previous+r.slipRate;
      if(!target && Math.abs(r.slip)<.0003 && Math.abs(r.slipRate)<.0001){r.slip=0;r.slipRate=0;}
      yaw+=r.slip-previous+(r.pull||0);
      car.sliding = Math.abs(r.slip)>.11 || (r.surface==='bog' && car.sliding);
    }
    // Rearward bias allows more rotation under trail braking.
    if(car.tuning?.balance==='balance0')car.angle+=yaw*.14*car.brake;
    if(car.tuning?.balance==='balance2')car.angle-=yaw*.09*car.brake;
    car.angle = wrap(car.angle + yaw);
    if (car.tyreBurst) {
      // Desvio previsível pela distância, compartilhado pelo servidor e pela previsão local.
      const side = car.burstWheel % 2 ? 1 : -1;
      car.angle = wrap(car.angle + side * (1 + .65 * Math.sin((car.tyreDistance || 0) * .23)) * .009 * car.speed / 3.2);
      car.speed *= .982;
      car.sliding = car.speed > .65;
    }
    car.bodyRoll += (clamp(yaw * car.speed * 900 / 9.81, -1.2, 1.2) * 0.075 - car.bodyRoll) * 0.1;
    // Arrasto dos pneus e do gramado; não há correção automática para o traçado.
    // Na grama usa só a resistência do terreno, sem somar outra frenagem por derrapagem.
    if (car.sliding && !car.offRoad) car.speed = Math.max(0, car.speed - Math.min(0.008, (car.gripUsage - 1.15) * 0.001));
    if (car.offRoad && !car.rally?.air) car.speed = Math.sign(car.speed) * Math.max(0, Math.abs(car.speed) - .0009 - Math.abs(car.speed) * .00034);
    if (car.tyreWearEnabled) {
      car.tyreDistance = (car.tyreDistance || 0) + Math.abs(car.speed);
      car.tyreLife = Math.max(0, (car.tyreLife ?? 1) - Math.abs(car.speed) / track.length * (car.tyreWearRate ?? .28) * (pressure==='pressure0'?1.14:pressure==='pressure2'?.89:1)
        * (1 + Math.min(1, Math.max(0, car.gripUsage - 1)) * .55 + car.brake * .18 + Number(car.offRoad) * .2)
        * (car.tyreCompound === 'wet' ? 1 + .4 * (1 - (car.wetness || 0)) : 1));
      if (car.tyreLife <= 0 && !car.tyreBurst) {
        car.tyreBurst = true;
        car.burstWheel = car.steering >= 0 ? 2 : 3;
      }
    }
    let movementAngle = car.angle-(car.rally?.slip||0);
    if (car.driftMode) {
      if (Math.abs(car.speed) < .35 || car.cooldown) {
        car.driftHeading = car.angle;
        car.driftYaw = 0;
      }
      const slip = wrap(car.angle - (car.driftHeading ?? car.angle));
      const kmh = Math.abs(car.speed) * 54;
      const countersteer = car.steering * slip < -.015;
      // Rear grip breaks progressively in the useful speed range. Lifting or
      // countersteering recovers grip instead of snapping the travel direction.
      const recovery = countersteer ? .04 : pedal < .1 ? .05
        : .026 + .012 * (1 - clamp(pedal, 0, 1)) + .054 * clamp((kmh - 115) / 65, 0, 1)
          + .05 * (1 - clamp((kmh - 20) / 40, 0, 1));
      const setupGrip = car.driftSetup === 'stable' ? 1.22 : car.driftSetup === 'loose' ? .9 : 1;
      const desiredGrip = recovery * setupGrip * vehicle(car).rear * (1 - .6 * (car.handbrake || 0));
      car.driftRearGrip = (car.driftRearGrip ?? recovery) + (desiredGrip - (car.driftRearGrip ?? recovery)) * .16;
      car.driftHeading = wrap((car.driftHeading ?? car.angle) + slip * car.driftRearGrip);
      const scrub = Math.sin(slip) ** 2 * (.009 + .009 * clamp((kmh - 115) / 65, 0, 1)) * Math.abs(car.speed);
      car.speed = Math.sign(car.speed) * Math.max(0, Math.abs(car.speed) - scrub);
      movementAngle = car.driftHeading;
      car.sliding = Math.abs(wrap(car.angle - movementAngle)) > .16 && car.speed > .55;
    }
    const x = car.x + Math.cos(movementAngle) * car.speed;
    const y = car.y + Math.sin(movementAngle) * car.speed;
    const edge = track.nearest(x, y);
    const lateral = (x - edge.x) * -edge.ty + (y - edge.y) * edge.tx;
    const normalHeading = Math.cos(car.angle) * -edge.ty + Math.sin(car.angle) * edge.tx;
    const tangentHeading = Math.cos(car.angle) * edge.tx + Math.sin(car.angle) * edge.ty;
    // Barreira visual a 40 unidades da pista, com 1 de espessura para dentro.
    // Considera o comprimento e a largura do carro, inclusive numa batida de frente.
    const clearance = 8.2 * Math.abs(normalHeading) + 4.7 * Math.abs(tangentHeading);
    const wallLimit = (car.rally ? track.widthAt(edge.progress) : track.halfWidth) + 39 - clearance - 0.3;
    if (Number.isFinite(edge.distance) && Math.abs(lateral) <= wallLimit) {
      car.x = x;
      car.y = y;
      car.wallContact = false;
    } else {
      // Desliza pela tangente da borda em vez de rejeitar todo o movimento.
      if (Number.isFinite(edge.distance)) {
        const offset = clamp(lateral, -wallLimit + .6, wallLimit - .6);
        car.x = edge.x - edge.ty * offset;
        car.y = edge.y + edge.tx * offset;
        let tangent = Math.atan2(edge.ty, edge.tx);
        if (Math.cos(car.angle - tangent) < 0) tangent = wrap(tangent + Math.PI);
        // Giro limitado por passo evita o tranco de alinhar 45% de uma vez.
        const correction = wrap(tangent - car.angle);
        if (normalHeading * car.speed * Math.sign(lateral) > .03) {
          car.angle = wrap(car.angle + clamp(correction * .04, -.018, .018) * Math.min(1, Math.abs(car.speed)));
        }
        car.steering *= 0.85;
      }
      // Um toque tira um pouco de velocidade; contato contínuo não a zera.
      if (car.wallContact || car.wallCooldown > 0) car.speed *= .998;
      else {
        const impact = Number.isFinite(normalHeading) ? Math.abs(normalHeading) : 1;
        car.impact = Math.min(1, Math.abs(car.speed) * impact / 3);
        markDamage(car,-edge.ty*Math.sign(lateral),edge.tx*Math.sign(lateral),car.impact);
        car.speed *= 0.94 - 0.54 * impact * impact;
        car.wallCooldown = 45;
      }
      car.wallContact = true;
    }
  }

  // Visual prediction uses the same drivetrain, grip and wall response as the server.
  // Lap progress, collisions between cars and rewards remain server-authoritative.
  window.predictNeuroCar = (track, car, command) => {
    if (car.done || car.pitState || car.pitExit || car.drag) return;
    const shift = command.shiftUp ? 1 : command.shiftDown ? -1 : 0;
    if (car.manual && shift && shift !== (car.lastShift || 0) && !car.shiftTicks && !car.cooldown) {
      const gear = clamp(car.gear + shift, 0, 6);
      if (gear !== car.gear && (gear === 0 || car.gear === 0 ? Math.abs(car.speed) < .02 : shift > 0 || car.speed * 54 <= gearLimits[gear - 1]*vehicle(car).speed/205)) {
        car.gear = gear; car.shiftTicks = 14; car.cutTicks = 0;
      }
    }
    car.lastShift = shift;
    if (car.wallCooldown > 0) car.wallCooldown--;
    if (car.cooldown > 0) { car.cooldown--; return; }
    advanceCar(track, car, ...playerCommand(command), MAX_RACE_SPEED, !command.noReverse, command.handbrake);
    if(car.rally) window.NeuroRally.vertical(track,car);
  };

  // Session-only driving review. Updated by the authoritative physics on LAN/cloud too.
  window.createNeuroDrivingReview = (cars, qualifying = false) => {
    const states = new Map();
    const available = car => !car.disconnected && !car.pitExit && !car.pitState && !car.cooldown;
    for (const car of cars.filter(c => c.player)) {
      car.drivingReview = { overtakes: 0, topSpeed: 0, incidents: 0 };
      states.set(car.id, { frozen: false, cleanSince: 0, incident: false, pairs: new Map() });
    }
    function incident(car, elapsed) {
      const state = states.get(car.id);
      if (!state || state.frozen) return;
      if (!state.incident) car.drivingReview.incidents++;
      state.incident = true; state.cleanSince = elapsed;
    }
    return {
      incident,
      update(elapsed) {
        for (const car of cars) {
          const state = states.get(car.id), review = car.drivingReview;
          if (!state || state.frozen) continue;
          review.topSpeed = Math.max(review.topSpeed, Math.round(Math.abs(car.speed) * 54));
          if (!car.pitExit && !car.pitState && (car.wallContact || car.offRoad || car.impact > .15)) incident(car, elapsed);
          else if (elapsed - state.cleanSince > 1) state.incident = false;
          for (const other of cars) {
            if (qualifying || other.id === car.id) continue;
            const diff = car.progress - other.progress;
            const eligible = elapsed > 3 && available(car) && available(other) && !car.offRoad && !other.offRoad
              && !car.done && !other.done && car.speed > 0 && other.speed >= 0;
            if (!eligible) { state.pairs.delete(other.id); continue; }
            const pair = state.pairs.get(other.id);
            if (!pair) { state.pairs.set(other.id, { behind: diff < -8, previous: diff }); continue; }
            // Hysteresis avoids counting jitter, while resets/teleports never count as passes.
            if (Math.abs(diff - pair.previous) > 25) pair.behind = false;
            else if (pair.behind && diff > 8) { review.overtakes++; pair.behind = false; }
            if (diff < -8) pair.behind = true;
            pair.previous = diff;
          }
          if (car.done) state.frozen = true;
        }
      },
    };
  };


  // Shared deterministic race control: the online server owns this state too.
  function createSafetyControl(track, cars, race, enabled) {
    const garage = {distance:track.pit.garage(5).distance+30,lane:track.halfWidth+90};
    const parked=track.pointAt(garage.distance,garage.lane);
    const sc={inputs:[],activations:[[],[],[0,0]],vehicle:'balanced',tyreLife:1,tyreCompound:'dry',bodyRoll:0,gear:2,throttle:0,brake:0,...parked,id:0,name:'SAFETY CAR',player:false,safetyVehicle:true,
      angle:parked.angle-Math.PI/2,skin:{color:'#f3bf38',accent:'#111c28'},speed:0,rpm:900,
      pitExit:false,pitState:null,done:false,alive:true,steering:0,progress:garage.distance};
    let phase='idle', order=[], pickup=0, returnAt=0, greenAt=0, activeTicks=0,
      packedTicks=0, deployments=0, nextAllowed=35, greenUntil=0, route=[], node=0;
    let scPrevious={x:sc.x,y:sc.y};
    const evidence=new Map(), blockages=new Map();
    function physicalGap(a,b){
      let gap=((a.progress-b.progress)%track.length+track.length)%track.length;
      if(gap>track.length-150)gap-=track.length;
      return gap;
    }
    function eligible(){return race.standings().filter(c=>!c.done&&!c.disconnected&&!c.pitState&&!c.pitExit);}
    function deploy(test=false){
      const list=eligible(),leader=list[0];
      if(!enabled||phase!=='idle'||race.phase!=='racing'||list.length<2)return false;
      if(!test&&(race.elapsed<nextAllowed||deployments>=Math.min(2,Math.ceil(race.laps/10))||
        leader.progress<track.length*.3||leader.progress>=track.length*(race.laps-1)))return false;
      blockages.clear();
      deployments++;activeTicks=packedTicks=0;order=[leader,...list.slice(1).sort((a,b)=>((leader.progress-a.progress+track.length*100)%track.length)-((leader.progress-b.progress+track.length*100)%track.length))].map(c=>c.id);phase='deploying';
      pickup=Math.floor(leader.progress/track.length)*track.length+track.pit.exit;
      if(pickup<leader.progress+250)pickup+=track.length;
      route=[parked,track.pointAt(garage.distance,track.pit.lane(garage.distance))];
      for(let d=garage.distance+8;d<track.pit.exit;d+=8)route.push(track.pointAt(d,track.pit.lane(d,24)));
      route.push(track.pointAt(track.pit.exit,24));node=1;
      Object.assign(sc,parked,{angle:parked.angle-Math.PI/2,speed:0,progress:pickup-(track.pit.exit-garage.distance)});
      return true;
    }
    function release(){phase='idle';nextAllowed=race.elapsed+150;greenUntil=race.elapsed+6;order=[];Object.assign(sc,parked,{angle:parked.angle-Math.PI/2,speed:0,rpm:900});}
    function easeSpeed(target){sc.speed+=clamp(target-sc.speed,-.025,.012);}
    function turnToward(angle){sc.angle=wrap(sc.angle+clamp(wrap(angle-sc.angle)*.18,-.035,.035));}
    function placeSmooth(distance,lane){
      const a=track.pointAt(distance-12),b=track.pointAt(distance),c=track.pointAt(distance+12);
      const angle=Math.atan2(c.y-a.y,c.x-a.x);
      const x=(a.x+2*b.x+c.x)/4-Math.sin(angle)*lane,y=(a.y+2*b.y+c.y)/4+Math.cos(angle)*lane;
      if(Math.hypot(x-sc.x,y-sc.y)>.001)turnToward(Math.atan2(y-sc.y,x-sc.x));
      sc.x=x;sc.y=y;
    }
    function command(car,target){
      const near=track.nearest(car.x,car.y),aim=track.pointAt(near.progress+32+Math.abs(car.speed)*13);
      return {steering:clamp(wrap(Math.atan2(aim.y-car.y,aim.x-car.x)-car.angle)*2.3,-1,1),
        throttle:clamp((target-car.speed)*2.5,0,1),braking:clamp((car.speed-target)*3,0,1),noReverse:true};
    }
    function before(){
      const commands=new Map();
      for(const car of cars)car.safetyControlled=false;
      if(race.phase!=='racing'){if(phase!=='idle')release();return commands;}
      if(phase==='idle')return commands;
      scPrevious={x:sc.x,y:sc.y};
      const previousHeading=sc.angle;
      activeTicks++;
      if(activeTicks>9000){release();return commands;} // Recovery if the leader cannot move.
      // A returning driver belongs in the physical gap, even when a lap down.
      const field=eligible();
      order=order.filter(id=>field.some(c=>c.id===id));
      for(const car of field){
        if(order.includes(car.id))continue;
        const first=cars.find(c=>c.id===order[0]);
        const gap=first?physicalGap(first,car):0;
        const index=first?order.findIndex(id=>physicalGap(first,cars.find(c=>c.id===id))>gap):-1;
        order.splice(index<0?order.length:index,0,car.id);
      }
      if(!order.length){release();return commands;}
      const leader=cars.find(c=>c.id===order[0]);
      if(phase==='deploying'){
        const last=route[route.length-1];easeSpeed(Math.min(track.pit.limit,Math.sqrt(Math.hypot(last.x-sc.x,last.y-sc.y)*.035)));
        let remaining=sc.speed;
        while(remaining>0&&node<route.length){const p=route[node],dx=p.x-sc.x,dy=p.y-sc.y,d=Math.hypot(dx,dy),step=Math.min(d,remaining);
          if(d>.001){sc.x+=dx/d*step;sc.y+=dy/d*step;}
          remaining-=step;if(d<=step+.001)node++;
        }
        if(Math.hypot(sc.x-scPrevious.x,sc.y-scPrevious.y)>.001)turnToward(Math.atan2(sc.y-scPrevious.y,sc.x-scPrevious.x));
        if(node===route.length){phase='pickup';sc.progress=pickup;sc.speed=0;}
      }else if(phase==='pickup'){
        turnToward(track.pointAt(pickup).angle);
        if(pickup-leader.progress<180)phase='forming';
      }else if(['forming','pacing','returning'].includes(phase)){
        easeSpeed(phase==='returning'&&returnAt-sc.progress<70?track.pit.limit:80/54);sc.progress+=sc.speed;
        const merge=clamp((sc.progress-pickup)/140,0,1);
        placeSmooth(sc.progress,24*(1-merge*merge*(3-2*merge)));
        const packed=order.every((id,i)=>{const c=cars.find(c=>c.id===id),a=i?cars.find(c=>c.id===order[i-1]):sc;const gap=physicalGap(a,c);return gap>35&&gap<150;});
        packedTicks=packed?packedTicks+1:0;
        if(phase==='forming'&&packed)phase='pacing';
        // No waiting indefinitely for a stranded or disconnected driver.
        if(phase!=='returning'&&(activeTicks>1200&&packedTicks>120||activeTicks>2700)){
          phase='returning';returnAt=Math.ceil((sc.progress+100-track.pit.entry)/track.length)*track.length+track.pit.entry;
        }
        if(phase==='returning'&&sc.progress>=returnAt){phase='restart';greenAt=returnAt+track.pit.exit-track.pit.entry+60;}
      }else if(phase==='restart'){
        const end=returnAt+garage.distance-track.pit.entry;
        easeSpeed(Math.min(track.pit.limit,Math.sqrt(Math.max(0,end-sc.progress)*.035)));sc.progress=Math.min(end,sc.progress+sc.speed);
        if(end-sc.progress<.02){sc.progress=end;sc.speed=0;}
        const t=clamp((sc.progress-returnAt)/(garage.distance-track.pit.entry),0,1);
        const heading=sc.angle;
        placeSmooth(sc.progress,garage.lane*t*t*(3-2*t));
        if(sc.speed===0){sc.angle=heading;turnToward(parked.angle-Math.PI/2);}
        if(leader.progress>=greenAt&&sc.progress>=end){release();return commands;}
      }
      for(let i=0;i<order.length;i++){
        const car=cars.find(c=>c.id===order[i]);
        const ahead=i?cars.find(c=>c.id===order[i-1]):['forming','pacing','returning'].includes(phase)?sc:null;
        let target=phase==='restart'?80/54:110/54;
        if(ahead){const gap=i?physicalGap(ahead,car):ahead.progress-car.progress;target=Math.min(120/54,Math.max(0,ahead.speed+(gap-(i?64:90))*.025),Math.sqrt(Math.max(0,gap-(i?35:55))*.035));}
        if(!i&&['deploying','pickup'].includes(phase))target=Math.min(target,Math.sqrt(Math.max(0,pickup-car.progress-130)*.025));
        car.safetyControlled=true;car.recordLapInvalid=true;commands.set(car.id,command(car,target));
      }
      sc.steering=clamp(wrap(sc.angle-previousHeading)/.035,-1,1);
      sc.rpm=900+sc.speed*1400;
      return commands;
    }
    // The SC is a kinematic vehicle: racers cannot move it or pass through it.
    // Sweep relative motion so a fast approach cannot jump across its rear bumper.
    function constrain(previous){
      if(!['pickup','forming','pacing','returning'].includes(phase))return;
      const radius=32;
      for(let i=0;i<cars.length;i++){
        const car=cars[i];if(car.done||car.disconnected||car.pitExit||car.pitState||car.cooldown)continue;
        const from=previous[i],x0=from.x-scPrevious.x,y0=from.y-scPrevious.y;
        const x1=car.x-sc.x,y1=car.y-sc.y,dx=x1-x0,dy=y1-y0;
        const a=dx*dx+dy*dy,b=2*(x0*dx+y0*dy),c=x0*x0+y0*y0-radius*radius;
        let t=null;
        if(c<0)t=0;
        else if(a>1e-9){const d=b*b-4*a*c;if(d>=0){const hit=(-b-Math.sqrt(d))/(2*a);if(hit>=0&&hit<=1)t=hit;}}
        if(t===null&&Math.hypot(x1,y1)>=radius)continue;
        const x=x0+dx*(t??1),y=y0+dy*(t??1),length=Math.hypot(x,y);
        const nx=length>.01?x/length:-Math.cos(sc.angle),ny=length>.01?y/length:-Math.sin(sc.angle);
        car.x=sc.x+nx*(radius+.1);car.y=sc.y+ny*(radius+.1);
        car.speed=Math.min(Math.max(0,car.speed),sc.speed);car.throttle=0;car.brake=1;
        car.recordLapInvalid=true;
      }
    }
    function after(){
      if(!enabled||phase!=='idle'||race.phase!=='racing'||race.elapsed<nextAllowed){blockages.clear();return;}
      const onTrack=eligible().filter(c=>track.nearest(c.x,c.y).distance<track.halfWidth+4);
      for(const car of onTrack)if(car.impact>.65&&Math.abs(car.speed)*54<55)evidence.set(car.id,race.elapsed);
      const involved=onTrack.filter(c=>race.elapsed-(evidence.get(c.id)??-Infinity)<2.5&&Math.abs(c.speed)*54<60);
      if(involved.some((a,i)=>involved.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.y-b.y)<90))&&deploy())return;
      // Three cars crawling in the same area for three seconds indicate a blockage,
      // even without an impact. Individual stops and transient braking do not count.
      const slow=onTrack.filter(c=>Math.abs(c.speed)*54<12),seen=new Set();
      for(const car of slow){
        if(slow.filter(other=>Math.hypot(other.x-car.x,other.y-car.y)<100).length<3)continue;
        seen.add(car.id);
        let entry=blockages.get(car.id);
        if(!entry||Math.hypot(car.x-entry.x,car.y-entry.y)>40){entry={since:race.elapsed,x:car.x,y:car.y};blockages.set(car.id,entry);}
        if(race.elapsed-entry.since>=3&&deploy())return;
      }
      for(const id of blockages.keys())if(!seen.has(id))blockages.delete(id);
    }
    return {before,after,constrain,deploy,get active(){return phase!=='idle';},get state(){return {
      time:race.elapsed,phase,signal:phase!=='idle'?'yellow':race.elapsed<greenUntil?'green':'off',deployments,
      car:sc,garage,controlled:phase!=='idle'
    };}};
  }

  window.neuroDragLabel=(car,time)=>{
    const en=window.NeuroI18n?.language?.startsWith('en');
    const reaction=car.early?(en?'Early +0.5 s':'Queimada +0,5 s'):car.reaction==null?(en?'GO!':'VAI!'):(en?'Reaction ':'Reação ')+car.reaction.toFixed(3)+' s';
    const shift=!car.done&&car.shiftFlash>time?(en?'Perfect!':'Perfeita!'):car.manual&&car.rpm>=7200&&car.rpm<7980?(en?'SHIFT!':'TROQUE!'):car.perfectShifts+(en?' perfect shifts':' trocas perfeitas');
    return Math.floor(car.progress/4)+' m · '+reaction+(car.manual?' · '+shift:'')+(car.trapSpeed?' · '+car.trapSpeed+' km/h':'');
  };
  // Oriented footprints. Project both cars onto the two axes of each chassis.
  // Use the shallowest penetration to prevent sideways contacts acting as rear impacts.
  function carContact(a,b) {
    const dx=b.x-a.x, dy=b.y-a.y;
    if(dx*dx+dy*dy>361) return null;
    const ax=Math.cos(a.angle), ay=Math.sin(a.angle), bx=Math.cos(b.angle), by=Math.sin(b.angle);
    const cos=Math.abs(ax*bx+ay*by), sin=Math.abs(ax*by-ay*bx);
    const length=8.2*(1+cos)+4.5*sin, width=4.5*(1+cos)+8.2*sin;
    let depth=Infinity, nx, ny;
    for(let i=0;i<4;i++){
      const x=i===0?ax:i===1?-ay:i===2?bx:-by;
      const y=i===0?ay:i===1?ax:i===2?by:bx;
      const separation=dx*x+dy*y;
      const overlap=(i%2?width:length)-Math.abs(separation);
      if(overlap<=0)return null;
      if(overlap<depth){
        const sign=separation<0?-1:1;
        depth=overlap;nx=x*sign;ny=y*sign;
      }
    }
    return {nx,ny,depth};
  }

  // One bounded policy per circuit and difficulty. Both the client and
  // the verification worker learn in simulation ticks, never in wall time.
  function cornerCoach(track, difficulty, seed, readOnly) {
    const key = track.id + '-' + difficulty;
    const pace = new Int8Array(64); // 32 sections, dry and wet, 0.25% per step
    const drivers = Array.from({length:7}, () => ({section:-1, bend:false, failed:false, samples:0, factor:1}));
    if (typeof seed === 'string' && /^[a-y]{64}$/.test(seed)) {
      for (let i=0; i<64; i++) pace[i] = clamp(seed.charCodeAt(i)-97-12,-12,12);
    }
    let updates = 0;
    function observe(car, bend, neutralized) {
      const d = drivers[car.id];
      if (neutralized || car.pitRequested || car.pitExit || car.tyreBurst || car.rally?.air || car.impact > .1) {
        d.section = -1;
        d.factor = 1;
        return 1;
      }
      const bin = Math.floor(car.progress * 32 / track.length) & 31;
      const section = bin + (car.wetness >= .45 ? 32 : 0);
      if (section !== d.section) {
        // Credit a single outcome per passage, ignoring resets and changes of grip.
        if (!readOnly && d.section >= 0 && d.bend && d.samples >= 2 &&
            section === ((d.section+1)&31) + (d.section&32)) {
          const old = pace[d.section];
          pace[d.section] = clamp(old + (d.failed ? -3 : 1), -12, 12);
          updates++;
        }
        d.section = section;
        d.samples = 0;
        d.bend = d.failed = false;
      }
      d.samples++;
      d.bend ||= bend > .18 && car.speed > 1;
      d.failed ||= car.offRoad || car.wallContact || car.gripUsage > 1.35;
      d.factor += (1 + pace[section] * .0025 - d.factor) * .35;
      return d.factor;
    }
    return {
      observe,
      snapshot() {
        if (!updates) return null;
        return {key, seed, updates, values:Array.from(pace, p=>String.fromCharCode(97+p+12)).join('')};
      }
    };
  }

  // One deterministic draw per car. Only workshop IDs enter the physics model.
  function botBuild(seed, id, rally, difficulty) {
    let state = (seed ^ Math.imul(id + 1, 0x9e3779b9)) >>> 0;
    const pick = items => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return items[Math.floor(state / 4294967296 * items.length)];
    };
    const kit = {
      induction: pick(['turbo-small','turbo','supercharger','turbo-large']),
      exhaust: pick(['headers','exhaust-sport']),
      brakes:'vented', rack:'quick-rack', brakeControl:'trail-brake',
      stiffness:rally?'stiffness0':'stiffness2', pressure:'pressure0',
      ...(rally ? {rallySuspension:'rally-suspension',rallyTyres:'rally-tyres',rallyGears:'rally-short'}
                : {sportSuspension:'coilover',antiRoll:'sport-bar'})
    };
    if (difficulty !== 'easy') {
      kit.flywheel='light';
      if (pick([true,false])) kit.ecu='ecu-sport';
      else kit.cooling='intercooler';
    }
    if (difficulty === 'hard') Object.assign(kit,{cam:'cam-sport',fuel:'fuel-sport'});
    return window.NeuroTuning.normalize(kit);
  }

  window.createNeuroRace = function createNeuroRace(track, difficulty = 'normal', options = {}) {
    const drag=options.mode==='drag';
    const endurance=options.endurance===true && options.session!=='qualifying';
    const survival=options.mode==='survival'?{next:45,interval:30,grace:15,remaining:6,last:null}:null;
    const overtake = options.mode === 'overtake' && !options.online ? {limit:90,target:3,success:false,invalid:false} : null;
    const defense = options.mode === 'defense' && !options.online
      ? {limit:60,goal:45,leadTicks:0,leading:false,success:false} : null;
    const timedChallenge = overtake || defense;
    const rallyStage = track.theme === 'rally';
    const rallySetup=rallyStage ? window.NeuroRally.installed(options.tuning) : null;
    const rally = rallyStage && options.mode === 'rally' && !options.online ? window.NeuroRally.setup(rallySetup) : null;
    const drift = options.mode === 'drift' && !options.online;
    const driftScore = { total: 0, combo: 0, multiplier: 1, chain: 0, idle: 0, best: 0, angle: 0, active: false };
    const qualifying = !survival && !timedChallenge && !drift && options.session === 'qualifying';
    const weatherMode = !survival && !drift && ['dry', 'rain', 'changing'].includes(options.weather) ? options.weather : 'dry';
    let wetness = weatherMode === 'rain' ? 1 : 0;
    let rainIntensity = weatherMode === 'rain' ? 1 : 0;
    const pitStart = qualifying && options.pitStart === true;
    const pitRoutes = pitStart ? Array.from({ length: 6 }, (_, index) => track.pit.route(index)) : [];
    const requestedGrid = overtake ? [2,3,4,5,6,1] : defense ? [1,2,3,4,5,6] : options.grid || [];
    const grid = [...new Set(requestedGrid.filter((id) => Number.isInteger(id) && id >= 1 && id <= 6))];
    for (let id = 1; id <= 6; id++) if (!grid.includes(id)) grid.push(id);
    const requestedLaps = Number(options.laps);
    const laps = rally || (rallyStage && qualifying) ? 1 : survival || timedChallenge ? 50 : qualifying ? 3 : Number.isInteger(requestedLaps) && requestedLaps >= 1 && requestedLaps <= 50 ? requestedLaps : 3;
    // Reference strategy: 5 laps / 1 stop, 10 / 2, 20 / 3; one extra stop per 10 laps.
    // A normal stint consumes about 70%, preserving a margin for reaching pit entry.
    const plannedStops = laps < 5 ? 0 : laps < 10 ? 1 : 2 + Math.floor((laps - 10) / 10);
    const stintLaps = Math.ceil(laps / (plannedStops + 1));
    // A full tank includes a reserve for detours and laps behind the safety car.
    const fuelEnabled=!drag&&!qualifying&&!rally&&!survival&&!timedChallenge&&!drift;
    const tankLaps=Math.max(3,stintLaps)*1.35;
    const tyreWearRate = (qualifying ? .06 : laps < 5 ? .08 : .70 / (stintLaps * 1.08))
      * ({ reduced:.6, normal:1, intense:1.5 }[options.tyreWear] || 1);
    const startDistance = 0;
    const checkpointLength = track.length / 12;
    const aiSpeed = ({ easy: 190, normal: 208, hard: 225 }[difficulty] || 200) / 54;
    const aggression = ({ easy: .45, normal: .85, hard: 1.3 }[difficulty] ?? .7);
    let phase = 'countdown';
    let countdown = 180;
    let elapsed = 0;
    let finishCount = 0;
    const pitJourneys = new Map();
    const previousShifts = new Map();

    function pointAt(distance, lane = 0) {
      const s = ((distance % track.length) + track.length) % track.length;
      const segment = track.segments.find((item) => s < item.start + item.size) || track.segments[0];
      const t = (s - segment.start) / segment.size;
      const angle = Math.atan2(segment.dy, segment.dx);
      return {
        x: segment.a.x + segment.dx * t - Math.sin(angle) * lane,
        y: segment.a.y + segment.dy * t + Math.cos(angle) * lane,
        angle,
      };
    }

    const tuneBots = !!window.NeuroTuning && !drag && !survival && !timedChallenge && !drift;
    // Standing starts share the same clock in solo, online and reward replays.
    const gridLaunch = !qualifying && !drag && !survival && !timedChallenge && !drift;
    const reaction = {easy:.26, normal:.19, hard:.13}[difficulty] ?? .19;
    const tunedCircuit = tuneBots && !rallyStage;
    // Leave more room for the linked bends at Vale and the right angles at Neon.
    const hardCorner = track.id === 'tecnico' ? .79 : track.id === 'urbano' ? .88 : .93;
    const cornerMargin = difficulty === 'hard' ? hardCorner : track.id === 'tecnico' ? 1.01 : 1.075;
    const botPower = tunedCircuit ? {easy:1.16, normal:1.92, hard:2.18}
      : rallyStage && tuneBots ? {easy:1.08, normal:1.55, hard:1.8}
      : {easy:1.08, normal:1.2, hard:1.55};
    const cars = Array.from({ length: rally || drift || options.challengeSolo ? 1 : 6 }, (_, id) => {
      // Grid escalonado: nenhum adversário larga lado a lado com o jogador.
      const slot = grid.indexOf(id + 1);
      const distance = qualifying ? 0 : startDistance - slot * 30;
      const garage = pitStart ? track.pit.garage(id) : null;
      const point = garage ? pointAt(garage.distance, garage.lane) : pointAt(distance, rally || qualifying ? 0 : slot % 2 ? 11 : -11);
      if (garage) point.angle = wrap(point.angle - Math.PI / 2);
      const human = options.online ? options.humans.includes(id + 1) : id === 0;
      const driver = drivers[(id + drivers.length - 1) % drivers.length];
      return {
        tuning:human ? window.NeuroTuning?.normalize(options.tuning)
          : tuneBots ? botBuild(options.botBuildSeed, id, rallyStage, difficulty) : undefined,
        aiGrip: !human && tunedCircuit ? ({easy:1.08, normal:1.28, hard:1.38}[difficulty] || 1) : 1,
        gridSlot:slot+1,
        vehicle: 'balanced',
        slipstream:0, draftTarget:0,
        night: options.night===true, lights:options.night===true?2:0,
        rally: rally || (rallyStage ? {...window.NeuroRally.setup(human ? rallySetup : {suspension:true,tyres:true,short:true}), competitive:true} : undefined),
        driftMode: drift, driftSetup: options.driftSetup, driftHeading: point.angle, id: id + 1, name: human ? 'Você' : driver.name, player: human,
        driver: human ? null : driver,
        // Explicit arcade difficulty bonus; human cars always retain the original drivetrain.
        aiPower: human ? 1 : (botPower[difficulty] || 1.12) * (track.theme === 'urban' ? 1.18 : 1),
        skin: human ? null : { color: driver.color, accent: '#172333' },
        ...point, speed: 0, maxSpeed: MAX_RACE_SPEED, steering: 0, gear: 1, rpm: 900, shiftTicks: 0, alive: true, done: false,
        pitExit: pitStart, pitWait: id * 120, pitNode: 1,
        throttle: 0, brake: 0, manual: human && options.transmission === 'manual', limiter: false, cutTicks: 0, launchTicks: 0,
        gripUsage: 0, sliding: false, offRoad: false, bodyRoll: 0,
        fuelLevel:fuelEnabled?1:undefined, tankLaps:fuelEnabled?tankLaps:undefined,
        progress: distance - startDistance, checkpoint: 0,
        finishTime: null, place: null, cooldown: 0, stalled: 0, wallContact: false, wallCooldown: 0,
        tyreCompound: weatherMode === 'rain' ? 'wet' : 'dry', pitCompound: weatherMode === 'rain' ? 'wet' : 'dry', wetness, rainIntensity, weatherMode, tyreWearRate, tyreWearEnabled: !rally && (rallyStage || !survival && !timedChallenge && !drift && (['reduced','normal','intense'].includes(options.tyreWear) || weatherMode !== 'dry' || !qualifying && laps >= 5)), tyreLife: 1, tyreBurst: false, burstWheel: -1, tyreDistance: 0, pitRequested: false, pitState: null, pitTimer: 0, pitStops: 0,
        bestLap: null, lastLap: null, lastLapKind: '', checkpointTimes: [],
        sectorTiming: { current: [null,null,null], best: [null,null,null], reference: null, checkpoints: [], delta: null, invalid: false },
        lapStart: 0, completedLaps: 0, invalidLap: false,
        recordLapInvalid: false, recordLapStarted: false, recordLap: null,
        inputs: [1, 1, 1, 1, 1, 0], activations: [[], [], [0, 0]],
      };
    });

    if(drag){
      cars.length=options.online?options.humans.length:2;
      cars.forEach((car,i)=>{
        const lane=(i-(cars.length-1)/2)*16;
        Object.assign(car,{x:-810,y:-650+lane,angle:0,progress:0,tyreWearEnabled:false,
          aiPower:car.player?1:({easy:.88,normal:1,hard:1.07}[difficulty]||1),drag:true,reaction:null,perfectShifts:0,shiftFlash:0,early:false});
      });
    }
    function dragStep(input){
      for(const car of cars){
        if(car.done||car.disconnected)continue;
        const cmd=options.online?input[car.id]||{}:input;
        let pedal=car.player?playerCommand(cmd)[1]:elapsed>=({easy:.58,normal:.31,hard:.13}[difficulty]||.31)?1:0;
        if(car.early&&elapsed<.5)pedal=0;
        if(car.reaction===null && pedal>.1)car.reaction=elapsed;
        car.activations=[car.inputs,[],[0,pedal]];
        updatePowertrain(car,pedal,MAX_RACE_SPEED,false);
        car.progress+=car.speed;
        if(car.progress>=1608){
          car.trapSpeed=Math.round(car.speed*54);
          car.finishTime=elapsed-(car.progress-1608)/(car.speed*60);
          car.progress=1608;car.done=true;car.completedLaps=1;
        }
        car.x=-810+car.progress;
      }
      const ranked=standings();
      ranked.forEach((c,i)=>{if(c.finishTime!=null)c.place=i+1;});
      if(elapsed>=45||cars.every(c=>c.done||c.disconnected)){
        for(const c of cars){c.done=true;c.speed=0;c.rpm=900;}
        phase='finished';
      }
    }
    if(options.maintenance&&!qualifying&&!timedChallenge&&!survival&&!drift&&!options.online)
      window.NeuroMaintenance?.attach(cars[0],options.maintenance);

    const drivingReview = drift || drag ? null : window.createNeuroDrivingReview(cars, qualifying);

    function sensors(car) {
      return [-1.2, -0.6, 0, 0.6, 1.2].map((offset) => {
        let distance = 0;
        for (; distance < 160; distance += 2) {
          if (!track.contains(car.x + Math.cos(car.angle + offset) * distance,
            car.y + Math.sin(car.angle + offset) * distance)) break;
        }
        return distance / 160;
      });
    }

    function inTraffic(other) {
      if(other.done || other.cooldown || other.disconnected)return false;
      if(other.pitExit)return false;
      if(other.pitState==='exit')return track.pit.lane(other.pitTrackProgress)<track.halfWidth+10;
      return !other.pitState || (other.pitState==='entry' && other.pitTrackProgress<track.pit.entryEnd);
    }
    const coach = !drag && !drift && !survival && !timedChallenge && !rally && options.botLearning !== false
      ? cornerCoach(track, difficulty, options.botSeed, qualifying) : null;
    const factors = new Float64Array(7).fill(1);
    let learningTick = 0;
    function learnedPace(car,bend) {
      if (!coach) return 1;
      // Stagger the five drivers across physics ticks (5 observations/sec each).
      if (learningTick === car.id) factors[car.id] = coach.observe(car,bend,safety.active);
      return factors[car.id];
    }
    function aiDecision(car) {
      if(rallyStage) return window.NeuroRally.steer(track,car,cars,difficulty,qualifying,learnedPace);
      const personality = car.driver;
      // Push on timed qualifying laps, keeping the out-lap and pit limiter unchanged.
      const timedAttempt = qualifying && (rallyStage || car.completedLaps >= 1);
      const qualifyingPace = timedAttempt ? ({ easy: 1.025, normal: 1.045, hard: 1.07 }[difficulty] || 1.045) : 1;

      const attack = aggression * (personality.attack ?? 1);
      const care = (personality.conserve || 0) * (car.tyreWearEnabled ? 1 - (car.tyreLife ?? 1) : 0);
      // Ajusta decisões, nunca a aderência física nem a taxa de desgaste do piloto.
      const wetConfidence = 1 + (personality.wetSkill || 0) * (car.wetness || 0);
      // Mesma política neural inicial informada do laboratório: 6 → 6 → 2.
      // Na corrida os pesos são fixos; não se troca a geração no meio da prova.
      car.inputs = [...sensors(car), Math.min(1, car.speed / 3.2)];
      const hidden = car.inputs.map(Math.tanh);
      let steering = Math.tanh(-1.5 * hidden[0] - 3 * hidden[1] + 3 * hidden[3] + 1.5 * hidden[4]);
      let pedal = Math.tanh(2.5 * hidden[2] - 2 * hidden[5] + 0.2);
      // Antecipação da curva: assistência de trajetória combinada à rede neural.
      car.tacticTicks = Math.max(0, (car.tacticTicks || 0) - 1);
      car.defendCooldown = Math.max(0, (car.defendCooldown || 0) - 1);
      if (!car.tacticTicks) car.aiTactic = 'pace';
      let lane = car.targetLane || 0;
      const nearby = qualifying ? [] : cars.filter((other) => other !== car && inTraffic(other))
        .map((other) => {
          const dx = other.x - car.x, dy = other.y - car.y;
          return { other, ahead: dx * Math.cos(car.angle) + dy * Math.sin(car.angle),
            side: -dx * Math.sin(car.angle) + dy * Math.cos(car.angle) };
        });
      const nearest = track.nearest(car.x, car.y);
      const currentLane = (car.x - nearest.x) * -nearest.ty + (car.y - nearest.y) * nearest.tx;
      const clearLane = (candidate) => nearby.every(({ ahead, side }) =>
        ahead < -35 || ahead > 60 || Math.abs(currentLane + side - candidate) > 22 - Math.min(3, attack * 2));
      const previewBend = Math.abs(wrap(pointAt(car.progress + 145).angle - pointAt(car.progress + 40).angle));
      if (!car.tacticTicks) {
        lane = 0;
        const slower = nearby.filter(({ other, ahead, side }) => ahead > 4 && ahead < 155 && Math.abs(side) < 26
          && (car.speed > other.speed - .04 * attack || other.speed < .8))
          .sort((a, b) => a.ahead - b.ahead)[0];
        const laneWidth = Math.min((track.theme === 'urban' ? 22 : 26), track.halfWidth - 16);
        const tow=nearby.filter(({other,ahead,side})=>ahead>70&&ahead<150&&Math.abs(side)<25&&other.speed>1.5&&Math.abs(wrap(other.angle-car.angle))<.2).sort((a,b)=>a.ahead-b.ahead)[0];
        if (previewBend < .15 && tow && (!slower || slower.ahead>70) && car.speed<vehicle(car).speed/54) {
          const candidate=clamp(currentLane+tow.side,-laneWidth,laneWidth);
          if(clearLane(candidate)) { lane=candidate; car.aiTactic='tow'; }
        } else if (previewBend < .44 + Math.min(1.2, attack) * .21 - care * .08 && slower) {
          // Prefer the inside for a late-braking attack, but do not cross an occupied lane.
          const turn = Math.sign(wrap(pointAt(car.progress + 145).angle - pointAt(car.progress + 40).angle));
          const preferred = previewBend > .08 && previewBend < .28 && attack > .65 ? turn * laneWidth : currentLane;
          const choices = [-laneWidth, laneWidth].sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
          lane = choices.find(clearLane) ?? 0;
          if (lane) { car.tacticTicks = Math.round(100 + attack * 45); car.aiTactic = 'attack'; }
        } else if (!car.defendCooldown && previewBend < .3 && !nearby.some(({ahead,side}) => Math.abs(ahead) < 26 && Math.abs(side) < 27)) {
          const threat = nearby.filter(({other,ahead,side}) => ahead < -32 && ahead > -110 && Math.abs(side) < 22 && other.speed > car.speed + .06)
            .sort((a,b) => b.ahead - a.ahead)[0];
          if (threat) {
            const turn = Math.sign(wrap(pointAt(car.progress + 145).angle - pointAt(car.progress + 40).angle));
            const candidate = clamp(turn ? turn * 16 : currentLane + threat.side, -laneWidth, laneWidth);
            if (clearLane(candidate)) { lane = candidate; car.tacticTicks = 100; car.defendCooldown = 420; car.aiTactic = 'defend'; }
          }
        }
      }
      if (previewBend > (track.theme === 'urban' ? .48 : .65 + aggression * .1)) { lane *= 0.9; car.tacticTicks = 0; }
      if (lane && !clearLane(lane)) { lane = currentLane; car.tacticTicks = 0; }
      // Preserva espaço lateral durante uma disputa, inclusive quando volta ao centro.
      for (const { ahead, side } of nearby) {
        if (Math.abs(ahead) < 22 && Math.abs(side) < 24) {
          lane = clamp(currentLane - Math.sign(side || 1) * 10, -track.halfWidth + 16, track.halfWidth - 16);
          car.tacticTicks = Math.max(car.tacticTicks, 35);
        }
      }
      // Risk is paid through the normal grip/grass physics, not scripted spins.
      // A bot which overcommits must recover before attempting another attack.
      if (car.offRoad || car.wallContact) { lane = 0; car.tacticTicks = 90; car.aiTactic = 'recover'; }
      // Pass on the track side when a driver is slowing down for the pits.
      if(nearby.some(({other,ahead})=>other.pitState==='entry' && ahead>0 && ahead<160) && clearLane(-24))lane=-24;
      car.targetLane = lane;
      car.racingLane = (car.racingLane || 0) + clamp(lane - (car.racingLane || 0), -0.35, 0.35);
      const aheadPoint = pointAt(car.progress + 38 + car.speed * 12, car.racingLane);
      const angleError = wrap(Math.atan2(aheadPoint.y - car.y, aheadPoint.x - car.x) - car.angle);
      const pathSteering = clamp(angleError * (tunedCircuit ? 2.6 : 2.1), -1, 1);
      const pathWeight = Math.abs(car.racingLane) > 1 ? 1 : .85;
      steering = steering * (1 - pathWeight) + pathSteering * pathWeight;
      const laterPoint = pointAt(car.progress + 115 + car.speed * 18);
      const bend = Math.abs(wrap(laterPoint.angle - aheadPoint.angle));
      const contest = car.aiTactic === 'attack' || car.aiTactic === 'defend';
      const commitment = contest ? Math.min(.025, attack * .018) * (1 - clamp((previewBend - .3) / .45, 0, 1)) : 0;
      const driverPace = (1 + commitment) * personality.pace * wetConfidence * (1 - care * .06) * qualifyingPace;
      // Limita a velocidade pela curvatura prevista, usando a mesma escala da física.
      const curvature = bend / Math.max(20, Math.hypot(laterPoint.x - aheadPoint.x, laterPoint.y - aheadPoint.y));
      // Mais próximo da aderência de 2.6 g, com margem para tráfego e correções.
      const cornerGrip = ({ easy: 2.1, normal: 2.5, hard: 2.85 }[difficulty] || 2.5) * car.driver.corner * wetConfidence * (1 - care * .16)
        * tyreGripFactor(car) * vehicle(car).grip * (1 - .26 * clamp((previewBend - .45) / .75, 0, 1))
        * (1 - .12 * clamp(Math.abs(car.racingLane) / 26, 0, 1));
      // Account for the circuit-specific arcade grip and the handling kit.
      const cornerFactor = tunedCircuit ? car.aiGrip * cornerMargin : 1;
      const safeSpeed = Math.sqrt(9.81 * cornerGrip * cornerFactor * 0.25 / Math.max(curvature, 0.0001)) / 15;
      const targetCornerSpeed = Math.min(aiSpeed * driverPace * vehicle(car).speed/205 + (car.slipstream||0)*6/54, Math.max(0.7, safeSpeed * (1 + commitment) * learnedPace(car,bend)));
      pedal = Math.max(pedal, clamp((targetCornerSpeed - car.speed) * 1.8, -1, 1));
      // Coast through small overspeed instead of repeatedly stabbing the brakes.
      if (car.speed > targetCornerSpeed + .2 + commitment) pedal = -clamp((car.speed - targetCornerSpeed - .1) * (1.8 - care * .3), 0.08, 1);
      else if (car.speed > targetCornerSpeed) pedal = 0;
      // A rede lê a pista; esta assistência de tráfego mantém distância dos carros.
      for (const other of cars) {
        if (qualifying || other === car || !inTraffic(other)) continue;
        const dx = other.x - car.x, dy = other.y - car.y;
        const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
        const lateral = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
        const closing = Math.max(0, car.speed - other.speed);
        const gap = (19 + car.speed * Math.max(3, 6.5 - attack * 2) + closing * 8) * car.driver.gap;
        if (ahead > 0 && ahead < gap && lateral < 20) {
          const targetSpeed = Math.max(0, other.speed - (gap - ahead) * 0.08);
          if (car.speed > targetSpeed) pedal = Math.min(pedal, -clamp((car.speed - targetSpeed) * 1.5, 0.15, 1));
        }
      }
      if (car.offRoad && car.speed > 1.8) pedal = Math.min(pedal, -.55);
      car.activations = [car.inputs, hidden, [steering, pedal]];
      return [steering, pedal];
    }

    // Yield outside the white line. Compare distances along the straight, not
    // race positions: a lapped driver has the same right of way as the leader.
    function mergeBusy(car,s) {
      const pit=track.pit;
      if(s<pit.mergeStart)return false;
      const margin=pit.lane(s)-track.halfWidth;
      if(margin>18 || margin<12)return false;
      const horizon=(pit.exit-s)/pit.limit+16;
      for(const other of cars){
        if(other===car || other.done || other.disconnected || other.cooldown || other.pitState || other.pitExit)continue;
        const near=track.nearest(other.x,other.y);
        const lane=(other.y-near.y)*near.tx-(other.x-near.x)*near.ty;
        if(!safety.active && lane<pit.exitLane-17)continue;
        const ahead=near.progress-s;
        const clearance=safety.active?44:22;
        // Include the run-up from a standing start, but never wait for a
        // stationary car behind the merge or a faster car already clear.
        if(ahead<0 && other.speed<=0)continue;
        const predicted=ahead+(other.speed-pit.limit)*horizon;
        const runUp=(pit.limit-car.speed)**2/(2*.018);
        if(Math.min(ahead,predicted)<clearance && Math.max(ahead,predicted+runUp)>-clearance)return true;
      }
      const sc=safety.state;
      return (sc.phase==='deploying'||sc.phase==='pickup') && Math.hypot(sc.car.x-car.x,sc.car.y-car.y)<120;
    }
    function exitPit(car) {
      car.throttle = 0; car.brake = 0; car.limiter = false; car.shiftTicks = 0;
      if (car.pitWait > 0) { car.pitWait--; car.speed = 0; car.rpm = 900; return; }
      const route = pitRoutes[car.id - 1];
      const next = route[car.pitNode];
      const heading = Math.atan2(next.y - car.y, next.x - car.x);
      const blocked = cars.some((other) => other !== car && !other.done && !other.disconnected && !other.cooldown && other.pitState !== 'service'
        && Math.hypot(other.x - car.x, other.y - car.y) < 22
        && Math.abs(-(other.x - car.x) * Math.sin(heading) + (other.y - car.y) * Math.cos(heading)) < 13
        && (other.x - car.x) * Math.cos(heading) + (other.y - car.y) * Math.sin(heading) > 4);
      if (blocked || mergeBusy(car, next.s ?? 0)) { car.speed = 0; car.rpm = 900; return; }
      car.speed = Math.min(track.pit.limit, car.speed + 0.018);
      car.throttle = 0.35; car.gear = 2; car.rpm = 1500 + car.speed * 2200;
      let remaining = car.speed;
      while (remaining > 0 && car.pitNode < route.length) {
        const point = route[car.pitNode];
        const distance = Math.hypot(point.x - car.x, point.y - car.y);
        const step = Math.min(remaining, distance);
        if (distance > 0.0001) {
          const angle = Math.atan2(point.y - car.y, point.x - car.x);
          car.angle = wrap(car.angle + clamp(wrap(angle - car.angle), -0.08, 0.08));
          car.x += (point.x - car.x) * step / distance;
          car.y += (point.y - car.y) * step / distance;
        }
        remaining -= step;
        if (distance <= step + 0.0001) car.pitNode++;
      }
      car.activations = [car.inputs, [], [0, 0.35]];
      if (car.pitNode >= route.length) {
        car.pitExit = false;
        car.angle = pointAt(track.pit.exit).angle;
        car.progress = track.pit.exit;
        car.checkpoint = Math.floor(car.progress / checkpointLength);
        car.lapStart = elapsed;
        car.pitReleasedAt = elapsed;
      }
    }

    function requestPit(id, compound) {
      if (drift||drag) return false;
      const car = cars.find((candidate) => candidate.id === id);
      if ((rallyStage && qualifying) || !car || (!car.tyreWearEnabled&&!car.condition&&!(car.fuelLevel<.28)) || car.done || car.pitState || car.cooldown || phase !== 'racing') return false;
      if (compound !== undefined && !['dry', 'wet'].includes(compound)) return false;
      car.pitCompound = compound || car.tyreCompound || 'dry';
      car.pitRequested = !car.pitRequested;
      return true;
    }
    function startPitStop(car) {
      const nearest = track.nearest(car.x, car.y);
      const lane = (car.x - nearest.x) * -nearest.ty + (car.y - nearest.y) * nearest.tx;
      const garage = track.pit.garage(car.id - 1);
      const points = [{ x: car.x, y: car.y, s: nearest.progress }];
      // Let a car alongside on the pit side clear before turning across it.
      const occupied=cars.some(other=>{
        if(other===car || !inTraffic(other))return false;
        const dx=other.x-car.x,dy=other.y-car.y;
        const side=dy*nearest.tx-dx*nearest.ty;
        const ahead=dx*nearest.tx+dy*nearest.ty;
        return side>0 && side<track.halfWidth-lane+8 && ahead>-45 && ahead<18;
      });
      const turnStart=nearest.progress+(occupied?50:0);
      const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
      for (let s = nearest.progress + 2; s < garage.distance; s += 2) {
        const entry = smooth((s - turnStart) / (track.pit.entryEnd - turnStart));
        // Stay in the through lane until past the previous team's service bay.
        const parking = smooth((s - (garage.distance - 18)) / 18);
        // Clear the racing line early, then follow the painted entry into the lane.
        const edge = Math.max(lane,track.pit.exitLane);
        const approach = lane + (edge-lane)*smooth((s-turnStart)/120);
        const offset = Math.max(approach, lane + (track.pit.lane(s)-lane)*entry) + 20*parking;
        points.push({ ...pointAt(s, offset), s });
      }
      points.push({ ...pointAt(garage.distance, garage.lane), s: garage.distance });
      const stop = points.length - 1;
      for (let s = garage.distance + 2; s < track.pit.exit; s += 2) {
        points.push({ ...pointAt(s, track.pit.lane(s) + 20 * (1 - smooth((s - garage.distance) / 32))), s });
      }
      points.push({ ...pointAt(track.pit.exit, track.pit.exitLane), s: track.pit.exit });
      pitJourneys.set(car.id, { points, node: 1, stop });
      car.pitState = 'entry'; car.pitRequested = false; car.pitTrackProgress = nearest.progress;
      car.steering = 0; car.steeringStep = 0; car.bodyRoll = 0; car.sliding = false; car.offRoad = false; car.impact = 0;
    }
    function updatePitStop(car) {
      const journey = pitJourneys.get(car.id);
      car.throttle = 0; car.brake = 0; car.limiter = false; car.rpm = 1100;
      car.activations = [car.inputs, [], [0, 0]];
      if (car.pitState === 'service') {
        car.speed = 0;
        car.pitTimer--;
        if (fuelEnabled && Number.isFinite(journey?.startFuel)) {
          // Same eight-unit timeline as the crew, scaled for longer repairs.
          const time = 8 * (1 - car.pitTimer / car.pitDuration);
          const filled = clamp((time - 1.5) / 5, 0, 1);
          car.fuelLevel = journey.startFuel + (1 - journey.startFuel) * filled;
        }
        if (car.pitTimer <= 0) {
          car.tyreLife = 1; car.tyreBurst = false; car.burstWheel = -1; car.tyreDistance = 0;
          car.tyreCompound = car.pitCompound || 'dry';
          if(car.condition)window.NeuroMaintenance.repair(car);
          car.brakeHeat=car.brakeWear=0;
          if (fuelEnabled) car.fuelLevel = 1;
          if (car.damage) delete car.damage;
          car.pitStops++; car.pitState = 'exit'; journey.node++;
        }
        return;
      }
      const next = journey.points[journey.node];
      const stopPoint = journey.points[journey.stop];
      const distanceToStop = Math.hypot(stopPoint.x - car.x, stopPoint.y - car.y);
      const target = car.pitState === 'entry' ? Math.min(track.pit.limit, Math.sqrt(distanceToStop * 0.08)) : track.pit.limit;
      car.speed = clamp(car.speed + clamp(target - car.speed, -0.08, 0.018), 0, track.pit.limit);
      const heading = Math.atan2(next.y - car.y, next.x - car.x);
      const blocked = cars.some((other) => other !== car && !other.done && !other.disconnected && !other.cooldown && other.pitState !== 'service'
        // Ordem ao longo dos boxes evita espera circular entre quem entra e quem sai.
        && (!other.pitState || other.pitTrackProgress > car.pitTrackProgress + 0.5)
        && Math.hypot(other.x - car.x, other.y - car.y) < 22
        && (other.x - car.x) * Math.cos(heading) + (other.y - car.y) * Math.sin(heading) > 3
        && Math.abs(-(other.x - car.x) * Math.sin(heading) + (other.y - car.y) * Math.cos(heading)) < 12);
      if (blocked || (car.pitState === 'exit' && mergeBusy(car,car.pitTrackProgress))) { car.speed = 0; return; }
      car.gear = 2; car.rpm += car.speed * 2200;
      let remaining = car.speed;
      while (remaining > 0 && journey.node < journey.points.length) {
        const p = journey.points[journey.node];
        const distance = Math.hypot(p.x - car.x, p.y - car.y);
        const step = Math.min(remaining, distance);
        if (distance > 0.0001) {
          car.angle = wrap(car.angle + clamp(wrap(Math.atan2(p.y - car.y, p.x - car.x) - car.angle), -0.08, 0.08));
          car.x += (p.x - car.x) * step / distance; car.y += (p.y - car.y) * step / distance;
          car.pitTrackProgress += (p.s - car.pitTrackProgress) * step / distance;
        }
        remaining -= step;
        if (distance > step + 0.0001) break;
        car.pitTrackProgress = p.s;
        if (car.pitState === 'entry' && journey.node === journey.stop) {
          car.pitState = 'service';
          car.pitDuration=480+(car.engineFault?240:car.temperature>=100?120:0);
          journey.startFuel = car.fuelLevel;
          car.pitTimer=car.pitDuration; car.speed = 0;
          car.angle = pointAt(p.s).angle;
          break;
        }
        journey.node++;
      }
      if (journey.node >= journey.points.length) {
        car.pitState = null; car.pitTrackProgress = track.pit.exit;
        car.angle = pointAt(track.pit.exit).angle; car.stalled = 0;
        pitJourneys.delete(car.id);
      }
    }

    function recover(car) {
      if(car.rally?.competitive && car.cooldown>0) return;
      if(car.rally) Object.assign(car.rally,{air:0,vy:0,slip:0,slipRate:0,pull:0,ground:undefined,compression:0,landingTicks:0,landingForce:0});
      car.progressionIncident = true;
      if (drift) { driftScore.combo = 0; driftScore.chain = 0; driftScore.multiplier = 1; car.driftYaw = 0; car.handbrake = 0; car.driftRearGrip = .05; }
      if (car.done || car.pitExit || car.pitState || phase !== 'racing') return;
      drivingReview?.incident(car, elapsed);
      car.invalidLap = true;
      car.recordLapInvalid = true;
      const point = pointAt(startDistance + car.progress, car.id % 2 ? -10 : 10);
      Object.assign(car, point, { speed: 0, steering: 0, steeringStep: 0, gear: 1, rpm: 900, shiftTicks: 0, reverseHold: 0,
        throttle: 0, brake: 0, limiter: false, cutTicks: 0, launchTicks: 0, cooldown: 120, stalled: 0,
        gripUsage: 0, sliding: false, offRoad: false, bodyRoll: 0, impact: 0,
        tacticTicks: 0, targetLane: 0, racingLane: 0 });
    }

    function standings() {
      if(drag)return [...cars].sort((a,b)=>Number(!!a.disconnected)-Number(!!b.disconnected)||
        (a.finishTime??Infinity)-(b.finishTime??Infinity)||b.progress-a.progress||a.id-b.id);
      if(survival)return [...cars].sort((a,b)=>Number(!!a.eliminated)-Number(!!b.eliminated)||(a.eliminated?(a.place||99)-(b.place||99):b.progress-a.progress)||a.id-b.id);
      if (qualifying) return [...cars].sort((a, b) =>
        (a.bestLap ?? Infinity) - (b.bestLap ?? Infinity) || a.id - b.id);
      return [...cars].sort((a, b) => {
        if(Boolean(a.engineFailure)!==Boolean(b.engineFailure))return a.engineFailure?1:-1;
        if (Boolean(a.disconnected) !== Boolean(b.disconnected)) return a.disconnected ? 1 : -1;
        if (a.done && b.done) return a.place - b.place;
        if (a.done) return -1;
        if (b.done) return 1;
        return b.progress - a.progress;
      });
    }

    const safety = createSafetyControl(track,cars,{standings,get phase(){return phase;},get elapsed(){return elapsed;},laps}, !survival&&!timedChallenge&&!qualifying&&!drift&&!options.challengeSolo&&!rallyStage&&laps>=3&&options.safetyCar!==false);

    const circuit = !drag && !survival && !drift && !rallyStage && !timedChallenge;
    let lineDrying=0, redTicks=0, restartUntil=0, nextRed=0;
    const reviews=new Map(cars.map(c=>[c,{outside:0, strikes:0, review:0, slow:0}]));
    function raceControl(){
      const eligible=c=>!c.done&&!c.disconnected&&!c.pitState&&!c.pitExit&&!c.cooldown;
      const active=cars.filter(eligible);
      const stopped=active.filter(c=>!c.offRoad && Math.abs(c.speed)<.22);
      // Reserve a stoppage for a pile-up, not a slow hairpin or stalled starter.
      if(!qualifying && elapsed>12 && elapsed>nextRed && !safety.active && stopped.length>=4 &&
          stopped.some(a=>a.impact>.45 && stopped.filter(b=>Math.hypot(a.x-b.x,a.y-b.y)<105).length>=4)){
        redTicks=240;nextRed=elapsed+90;restartUntil=elapsed+3;
        for(const c of cars){c.speed=0;c.restartIn=4;c.flag='red';c.recordLapInvalid=true;}
        return;
      }
      for(const c of cars){
        c.flag='';
        if(!eligible(c)||safety.active)continue;
        const r=reviews.get(c);
        const behind=b=>((b.progress-c.progress)%track.length+track.length)%track.length;
        if(elapsed<restartUntil)c.flag='green';
        else if(elapsed>6 && stopped.some(b=>b!==c && behind(b)<200))c.flag='yellow';
        else if(active.some(b=>b!==c && b.speed>c.speed+.1 && behind(b)>track.length-100 &&
          (qualifying ? b.completedLaps>0 && !b.recordLapInvalid && (c.recordLapInvalid||!c.completedLaps) : b.progress>c.progress+track.length-100)))c.flag='blue';
        if(qualifying)continue;
        // A sustained excursion at speed counts once, on rejoining the road.
        if(c.offRoad){
          if(c.speed>1.3 && !c.wallContact)r.outside++;
        }else{
          if(r.outside>=36 && !r.review && !r.slow)r.review=elapsed+1.5;
          r.outside=0;
        }
        if(r.review && elapsed>=r.review){
          r.review=0;
          if(++r.strikes===3){r.strikes=0;r.slow=elapsed+3;c.trackPenalties=(c.trackPenalties||0)+1;}
          else r.warn=elapsed+2.5;
        }
        if(r.slow>elapsed){
          if(c.speed>1.5)c.speed=Math.max(1.5,c.speed-.045);
          c.flag='penalty';
        }else if(!c.flag)c.flag=r.review?'review':r.warn>elapsed?'limit'+r.strikes:'';
      }
    }

    function step(input = {}) {
      if (phase === 'finished') return;
      if(redTicks>0){for(const c of cars)c.restartIn=Math.ceil(redTicks/60);redTicks--;return;}
      // Relógio fixo compartilhado: nenhuma decisão meteorológica no cliente online.
      const ease = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
      rainIntensity = weatherMode === 'rain' ? 1 : weatherMode === 'changing'
        ? ease((elapsed - 35) / 25) * (1 - ease((elapsed - 140) / 30)) : 0;
      // Água leva um minuto de chuva forte para acumular e dois para evaporar.
      wetness = clamp(wetness + rainIntensity / 3600 - (1 - rainIntensity) / 7200, 0, 1);
      // Storm fronts run on the simulation clock, including online and replays.
      const storm=rainIntensity*ease((elapsed%86-12)/12)*(1-ease((elapsed%86-48)/15));
      const pulse=elapsed%86;
      const flash=storm*Math.max(0,1-Math.abs(pulse-29)/.32,1-Math.abs(pulse-46)/.24);
      for (const car of cars) { car.storm=storm; car.lightning=flash; car.wetness = wetness; car.rainIntensity = rainIntensity; car.weatherMode = weatherMode; }
      for (const player of cars.filter((car) => car.player)) {
      const command = options.online ? input[player.id] || {} : input;
      const shift = command.shiftUp ? 1 : command.shiftDown ? -1 : 0;
      const previousShift = previousShifts.get(player.id) || 0;
      if (player.manual && !player.safetyControlled && !player.pitExit && phase === 'racing' && shift && shift !== previousShift && !player.shiftTicks && !player.cooldown) {
        const gear = clamp(player.gear + shift, 0, 6);
        // Bloqueia reduções que ultrapassariam o corte do motor.
        if (gear !== player.gear && (gear === 0 || player.gear === 0 ? Math.abs(player.speed) < .02 : shift > 0 || player.speed * 54 <= gearLimits[gear - 1]*vehicle(player).speed/205)) {
          if(drag&&shift<0){previousShifts.set(player.id,shift);continue;}
          const perfect=drag&&player.rpm>=7200&&player.rpm<7980;
          if(perfect){player.perfectShifts++;player.shiftFlash=elapsed+.65;}
          player.gear = gear;
          player.shiftTicks = perfect?3:14;
          player.cutTicks = 0;
        }
      }
      previousShifts.set(player.id, shift);
      player.lastShift = shift;
      }
      if (phase === 'countdown') {
        for (const car of cars) {
          const command = options.online ? input[car.id] || {} : input;
          car.throttle = car.player ? Math.max(0, playerCommand(command)[1]) : 0.65;
          if(drag&&car.player&&car.throttle>.1)car.early=true;
          const target = car.throttle ? 900 + car.throttle * (REV_LIMIT - 900) : 900;
          car.rpm += clamp(target - car.rpm, -95, 125);
          car.limiter = car.rpm >= REV_LIMIT - 20;
          if (car.limiter) car.rpm = countdown % 8 < 4 ? REV_LIMIT : REV_LIMIT - 100;
        }
        if (--countdown <= 0) {
          phase = 'racing';
          cars.forEach((car) => { car.launchTicks = 30; car.limiter = false; });
        }
        return;
      }
      elapsed += 1 / 60;
      if(circuit){raceControl();if(redTicks)return;}
      if(drag){dragStep(input);return;}
      if(endurance){
        const progress=clamp(Math.max(...cars.map(c=>c.progress))/(track.length*laps),0,1);
        const darkness=.5-.5*Math.cos(progress*Math.PI*2);
        for(const car of cars){
          car.darkness=darkness;
          const night=darkness>.48;
          if(car.night!==night)car.lights=night?2:0;
          car.night=night;
        }
      }
      // Keep workshop performance for the launch, then blend in the arcade bonus.
      const launchProgress = gridLaunch ? clamp((elapsed - 2) / 5, 0, 1) : 1;
      const bonusShare = launchProgress * launchProgress * (3 - 2 * launchProgress);
      const safetyCommands=safety.before();
      for(const car of cars) car.draftTarget=window.neuroDraftTarget(car,cars);
      // The same centre band drives grip and the colour of the asphalt.
      const drying=circuit && wetness>0;
      const before = cars.map(car=>{
        const near=car.pitState?null:track.nearest(car.x,car.y);
        const weight=drying && near && !car.pitExit ? Math.max(0,1-near.distance/(track.halfWidth*.55)) : 0;
        if(weight && !car.done)lineDrying+=weight*Math.min(3,Math.abs(car.speed))*.11/track.length;
        car.lineGrip=weight*lineDrying;
        return {x:car.x,y:car.y,s:near?near.progress:car.pitTrackProgress,pit:car.pitExit};
      });
      lineDrying=drying?clamp(lineDrying-rainIntensity*.00014,0,Math.min(wetness*.72,.54-rainIntensity*.38)):0;
      for(const car of cars)car.lineDrying=lineDrying;
      for (const car of cars) {
        if (car.done) continue;
        if (car.pitExit || car.pitState || car.cooldown || !track.contains(car.x, car.y)) car.recordLapInvalid = true;
        if (car.pitExit) { exitPit(car); continue; }
        if (car.wallCooldown > 0) car.wallCooldown--;
        if (car.cooldown > 0) { car.cooldown--; continue; }
        if (!car.player && !car.pitState && car.tyreWearEnabled) {
          const compound = wetness > (car.driver.wetSwitch ?? .45) ? 'wet' : wetness < .12 && rainIntensity < .1 ? 'dry' : car.tyreCompound;
          const remainingLaps = Math.max(0, laps - car.progress / track.length);
          const wearPerLap = car.tyreDistance > track.length * .25
            ? (1 - car.tyreLife) / (car.tyreDistance / track.length) : tyreWearRate * 1.08;
          const reserve = car.driver.reserve ?? .08;
          const needsFreshTyres = car.tyreLife < .27 + reserve && remainingLaps * wearPerLap > car.tyreLife - reserve;
          const needsFuel=fuelEnabled&&car.fuelLevel<1.16/tankLaps&&remainingLaps>car.fuelLevel*tankLaps-.12;
          if (compound !== car.tyreCompound || car.tyreBurst || needsFreshTyres || needsFuel) {
            car.pitRequested = true; car.pitCompound = compound;
          }
        }
        if (car.pitRequested && !car.pitState) {
          const s = track.nearest(car.x, car.y).progress;
          if (s >= track.pit.entry && s < track.pit.entry + 18 && Math.cos(car.angle - pointAt(s).angle) > 0.7) startPitStop(car);
        }
        if (car.pitState) { updatePitStop(car); continue; }
        const command = safetyCommands.get(car.id) || (options.online ? input[car.id] || {} : input);
        const [steering, pedal] = car.player || car.safetyControlled
          ? playerCommand(command)
          : aiDecision(car);
        const manual=car.manual,power=car.aiPower;
        if(car.safetyControlled){car.manual=false;car.aiPower=1;if(car.gear===0)car.gear=1;}
        else if(!car.player && bonusShare < 1) car.aiPower = 1 + (power - 1) * bonusShare;
        const reactingToGreen = gridLaunch && !car.player && !car.safetyControlled &&
          elapsed < reaction + (car.id % 3) / 60;
        advanceCar(track, car, steering, reactingToGreen ? 0 : pedal, car.safetyControlled ? 120/54 : car.player ? MAX_RACE_SPEED : aiSpeed, !command.noReverse, command.handbrake);
        if(car.rally) window.NeuroRally.vertical(track,car);
        car.manual=manual;car.aiPower=power;
        if(fuelEnabled){
          const load=.73+.25*car.throttle+.09*car.rpm/8000;
          car.fuelLevel=Math.max(0,car.fuelLevel-Math.abs(car.speed)*load/(track.length*tankLaps));
        }
        const lapDistance=Math.abs(car.progress%track.length);
        car.crowd=Math.max(0,1-Math.min(lapDistance,track.length-lapDistance)/265);
        if(car.condition){
          window.NeuroMaintenance.update(car,Math.abs(car.speed)/track.length);
          if(car.engineFailure){
            const garage=track.pit.garage(car.id-1);
            Object.assign(car,pointAt(garage.distance,garage.lane),{
              speed:0,rpm:0,throttle:0,done:true,alive:false,place:cars.length,
              recordLapInvalid:true,pitRequested:false,finishTime:null,progressionIncident:true
            });
          }
        }
      }

      if (drift) {
        const car = cars[0], score = driftScore;
        score.angle = Math.abs(wrap(car.angle - car.driftHeading)) * 180 / Math.PI;
        const invalid = car.wallContact || car.impact > .1 || car.offRoad || car.cooldown || score.angle > 75;
        score.active = !invalid && car.speed * 54 >= 30 && score.angle >= 10 && score.angle <= 65;
        if (invalid) { score.combo = 0; score.chain = 0; score.idle = 0; score.multiplier = 1; }
        else if (score.active) {
          score.idle = 0; score.chain += 1 / 60;
          score.multiplier = Math.min(8, 1 + Math.floor(score.chain / 3));
          score.combo += car.speed * (score.angle / 30) * score.multiplier * .75;
        } else score.idle += 1 / 60;
        if ((!score.active && score.idle >= 1.2) || elapsed >= 120) {
          const points = Math.floor(score.combo);
          score.total += points; score.best = Math.max(score.best, points);
          score.combo = 0; score.chain = 0; score.multiplier = 1;
        }
        if (elapsed >= 120) { phase = 'finished'; car.done = true; car.speed = 0; car.rpm = 900; }
        return;
      }

      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          const a = cars[i], b = cars[j];
          if (qualifying || a.done || b.done || a.cooldown || b.cooldown || a.pitState || b.pitState) continue;
          const contact=carContact(a,b);
          if(!contact)continue;
          a.progressionIncident = b.progressionIncident = true;
          const {nx,ny,depth}=contact;
          const push=depth*.5+.01;
          const aNormal = Math.cos(a.angle) * nx + Math.sin(a.angle) * ny;
          const bNormal = Math.cos(b.angle) * nx + Math.sin(b.angle) * ny;
          const closingSpeed = Math.max(0, a.speed * aNormal - b.speed * bNormal);
          markDamage(a,nx,ny,closingSpeed/2);markDamage(b,-nx,-ny,closingSpeed/2);
          a.impact = Math.max(a.impact || 0, Math.min(1, closingSpeed / 2));
          b.impact = Math.max(b.impact || 0, Math.min(1, closingSpeed / 2));
          for (const [car, sign] of [[a, -1], [b, 1]]) {
            const x = car.x + nx * push * sign, y = car.y + ny * push * sign;
            if (track.contains(x, y, -30)) { car.x = x; car.y = y; }
          }
          // Impulso proporcional à aproximação, sem perder 20% a cada quadro.
          const shareA=vehicle(b).mass/(vehicle(a).mass+vehicle(b).mass);
          a.speed = clamp(a.speed - closingSpeed * shareA * aNormal, a.gear === 0 ? -25 / 54 : 0, a.gear === 0 ? 0 : a.player ? MAX_RACE_SPEED : aiSpeed);
          b.speed = clamp(b.speed + closingSpeed * (1-shareA) * bNormal, b.gear === 0 ? -25 / 54 : 0, b.gear === 0 ? 0 : b.player ? MAX_RACE_SPEED : aiSpeed);
        }
      }

      learningTick = (learningTick + 1) % 12;
      safety.constrain(before);
      for (const [index, car] of cars.entries()) {
        if (!car.done && !qualifying && !drift) {
          car.progressionTicks = (car.progressionTicks || 0) + 1;
          if (car.wetness >= .55 && car.rainIntensity >= .3) car.progressionRainTicks = (car.progressionRainTicks || 0) + 1;
          if (!car.pitState && !car.pitExit && (car.wallContact || car.impact > .1 || car.offRoad || car.invalidLap)) car.progressionIncident = true;
        }
        if (car.done || car.cooldown || before[index].pit) continue;
        let delta = (car.pitState ? car.pitTrackProgress : track.nearest(car.x, car.y).progress) - before[index].s;
        if (delta > track.length / 2) delta -= track.length;
        if (delta < -track.length / 2) delta += track.length;
        if (Math.abs(delta) >= 25 || delta < -.5 || !track.contains(car.x, car.y) || car.pitState) car.recordLapInvalid = true;
        if (!car.pitState && Math.abs(delta) >= 25) car.progressionIncident = true;
        // Rejeita saltos entre partes do circuito: só movimento local conta.
        if (Math.abs(delta) < 25) car.progress += delta;
        if (car.progress >= (car.checkpoint + 1) * checkpointLength) {
          car.checkpoint++;
          car.checkpointTimes[car.checkpoint] = elapsed;
          const timing = car.sectorTiming, part = (car.checkpoint - 1) % 12;
          // Interpolate the crossing inside this physics tick, rather than quantizing to 60 Hz.
          const crossing = elapsed - Math.max(0, Math.min(1, (car.progress - car.checkpoint * checkpointLength) / Math.max(.001, delta))) / 60;
          timing.checkpoints[part] = crossing - car.lapStart;
          if ((part + 1) % 4 === 0) {
            const sector = Math.floor(part / 4);
            timing.current[sector] = timing.checkpoints[part] - (sector ? timing.checkpoints[part - 4] : 0);
          }
        }
        const timing = car.sectorTiming;
        timing.warmup = qualifying && !rallyStage && car.completedLaps === 0;
        timing.invalid = !!(car.recordLapInvalid || car.invalidLap || timing.warmup);
        const portion = Math.max(0, car.progress / checkpointLength - car.completedLaps * 12);
        const part = Math.min(11, Math.floor(portion)), fraction = Math.min(1, portion - part);
        timing.delta = !timing.invalid && timing.reference ? elapsed - car.lapStart -
          ((part ? timing.reference[part - 1] : 0) * (1 - fraction) + timing.reference[part] * fraction) : null;
        car.stalled = delta > 0.1 ? 0 : car.stalled + 1;
        if (!car.player && !car.safetyControlled && !car.pitState && car.stalled > 120) recover(car);
        if (!survival && car.checkpoint >= laps * 12 && car.progress >= track.length * laps) {
          car.done = true;
          car.speed = 0;
          car.rpm = 900;
          car.finishTime = elapsed;
          car.place = ++finishCount;
        }
        const completed = Math.min(laps, Math.floor(car.progress / track.length));
        if (completed > car.completedLaps && car.checkpoint >= completed * 12) {
          const lapTime = elapsed - car.lapStart;
          timing.lastInvalid = timing.invalid;
          timing.lastBest = timing.best.slice();
          if (!timing.invalid && timing.checkpoints.length === 12 && timing.current.every(v => Number.isFinite(v) && v > 0)) {
            timing.best = timing.best.map((v,i) => v === null ? timing.current[i] : Math.min(v, timing.current[i]));
            if (!timing.reference || timing.checkpoints[11] < timing.reference[11]) timing.reference = timing.checkpoints.slice();
          }
          timing.last = timing.current.slice();
          timing.current = [null,null,null]; timing.checkpoints = []; timing.delta = null;
          if (car.recordLapStarted && !car.recordLapInvalid && !car.invalidLap && lapTime > 0) {
            car.recordLap = { lap: completed, milliseconds: Math.round(lapTime * 1000) };
          }
          car.recordLapStarted = true;
          car.recordLapInvalid = false;
          // Só a classificação tem volta de aquecimento; na corrida todas contam.
          car.lastLap = lapTime;
          car.lastLapKind = car.invalidLap ? 'inválida' : timing.warmup ? 'aquecimento' : 'válida';
          if ((!qualifying || rallyStage || car.completedLaps >= 1) && !car.invalidLap) {
            car.bestLap = car.bestLap === null ? lapTime : Math.min(car.bestLap, lapTime);
          }
          car.completedLaps = completed;
          car.lapStart = elapsed;
          car.invalidLap = false;
        }
      }
      if(survival){
        const eliminate=(car)=>{
          const place=cars.filter(c=>!c.eliminated).length;
          Object.assign(car,{eliminated:true,eliminatedAt:elapsed,done:true,place,speed:0,rpm:900,finishTime:null});
          survival.last={id:car.id,name:car.name,at:elapsed};
        };
        for(const car of cars)if(car.disconnected&&!car.eliminated)eliminate(car);
        let active=standings().filter(c=>!c.eliminated);
        if(active.length>1&&elapsed+1e-7>=survival.next){eliminate(active.at(-1));survival.next+=survival.interval;active=standings().filter(c=>!c.eliminated);}
        survival.remaining=active.length;
        if(active.length<=1){
          if(active[0])Object.assign(active[0],{done:true,place:1,finishTime:elapsed,speed:0,rpm:900});
          phase='finished';
        }
      }
      if(timedChallenge){
        const player=cars[0], position=standings().findIndex(c=>c.id===player.id)+1;
        if(defense){
          defense.leading=position===1&&!player.offRoad&&!player.cooldown&&player.speed>.1;
          if(defense.leading)defense.leadTicks++;
          defense.success=defense.leadTicks>=defense.goal*60;
        }else{
          if(player.cooldown)overtake.invalid=true;
          overtake.success=!overtake.invalid&&elapsed<=overtake.limit&&position<=overtake.target&&player.progress>100&&!player.offRoad&&!player.cooldown;
        }
        if(Math.abs(elapsed-timedChallenge.limit)<1e-8)elapsed=timedChallenge.limit;
        if(timedChallenge.success||elapsed>=timedChallenge.limit){
          player.done=true;player.place=position;player.finishTime=elapsed;phase='finished';
        }
      }
      safety.after();
      drivingReview?.update(elapsed);
      if (!survival && (qualifying ? cars.every((car) => car.done) || elapsed >= (rallyStage ? 720 : 300)
        : options.online ? cars.filter((car) => car.player).every((car) => car.done) || elapsed >= (rallyStage ? 720*laps : 900) : cars[0].done)) phase = 'finished';
      if(phase==='finished')safety.before();
    }

    return {
      cars, laps, drag, endurance, rally, rallyStage, pointAt, step, standings, qualifying, requestPit, drift, driftScore, overtake, defense, timedChallenge, survival,
      botTraining: () => coach?.snapshot() || null,
      safety, get safetyCar(){return safety.state;},
      setTransmission: (mode) => { cars[0].manual = mode === 'manual'; previousShifts.clear(); },
      recoverCar: (id) => { const car = cars.find((item) => item.id === id); if (car && !drag) recover(car); },
      gridOrder: () => standings().map((car) => car.id),
      endQualifying: () => { if (qualifying) phase = 'finished'; },
      recoverPlayer: () => !drag && recover(cars[0]),
      get phase() { return phase; },
      get countdown() { return Math.ceil(countdown / 60); },
      get startLights() { return phase === 'countdown' ? Math.min(5, 1 + Math.floor((180 - countdown) / 36)) : 0; },
      get elapsed() { return elapsed; },
    };
  };
})();
