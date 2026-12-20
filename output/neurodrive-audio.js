/* Som sintetizado localmente com Web Audio: não exige arquivos ou downloads. */
(() => {
  'use strict';
  window.createNeuroAudio = function createNeuroAudio() {
    let context, master, engineGain, filter, low, high, bassMix, exhaustMix, stockWave;
    let tone='stock';
    const profiles={
      stock:{bass:.75,pulse:.4,cutoff:1},
      sport:{bass:.87,pulse:.51,cutoff:1.26,harmonics:[0,1,.58,.29,.19,.1,.05]},
      race:{bass:.58,pulse:.71,cutoff:1.62,harmonics:[0,1,.62,.51,.28,.22,.14,.08,.045]}
    };
    let induction, lastLoad = 0, lastPressure = 0, lastRelease = -1;
    function createInduction() {
      // Turbulent airflow through a moving resonance, without a fixed whistle.
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const air = context.createBufferSource();
      air.buffer = buffer;
      air.loop = true;
      function band(q) {
        const filter = context.createBiquadFilter(), mix = context.createGain();
        filter.type = 'bandpass';
        filter.Q.value = q;
        mix.gain.value = 0;
        air.connect(filter);
        filter.connect(mix);
        mix.connect(master);
        return { filter, mix };
      }
      const intake = band(3), compressor = band(26), valve = band(1.35);
      // Belt-driven lobes: a low pulse with quieter gear harmonics.
      const rotor = context.createOscillator(), drive = context.createGain();
      rotor.setPeriodicWave(context.createPeriodicWave(new Float32Array(9),
        new Float32Array([0, .85, .23, .42, .18, .08, .12, .045, .025])));
      drive.gain.value = 0;
      rotor.connect(drive);
      drive.connect(master);
      air.start();
      rotor.start();
      return { air, intake, compressor, valve, rotor, drive };
    }

    function updateInduction(car, now) {
      const type = car.tuning?.induction, turbo = ['turbo','turbo-small','turbo-large'].includes(type);
      if (!turbo && type !== 'supercharger') {
        if (induction) muteInduction(now);
        return;
      }
      induction ||= createInduction();
      const { intake, compressor, valve, rotor, drive } = induction;
      const rpm = Math.min(8000, Math.max(900, car.rpm || 900));
      const speed = (rpm - 900) / 7100;
      const load = car.shiftTicks ? 0 : Math.min(1, Math.max(0, car.throttle || 0));
      const pressure = turbo ? Math.min(1, Math.max(0, car.boost || 0)) : 0;
      const flow = load * speed;
      intake.filter.frequency.setTargetAtTime(180 + speed * (turbo ? 520 : 320), now, .045);
      intake.mix.gain.setTargetAtTime(turbo ? .075 * pressure * load : .12 * flow, now, .045);

      // Pressure already builds gradually in the powertrain. Keep the turbine
      // spinning briefly through a shift while the intake valve vents.
      const spool = Math.sqrt(pressure) * (.65 + .35 * speed);
      compressor.filter.frequency.setTargetAtTime(430 + 1520 * spool, now, .105);
      compressor.mix.gain.setTargetAtTime(.26 * spool * (.24 + .76 * load), now, .075);
      if (turbo && lastLoad > .25 && load <= .25 && lastPressure > .28 && now - lastRelease > .32) {
        lastRelease = now;
        const level = .16 * lastPressure;
        const gain = valve.mix.gain;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(0, now);
        valve.filter.frequency.setValueAtTime(1200 + 1500 * lastPressure, now);
        valve.filter.frequency.exponentialRampToValueAtTime(580, now + .28);
        // Decaying pulses are scheduled on the audio clock, independent of FPS.
        for (const [delay, amplitude] of [[.012,1],[.07,.24],[.095,.5],[.145,.1],[.17,.18]]) {
          gain.linearRampToValueAtTime(level * amplitude, now + delay);
        }
        gain.exponentialRampToValueAtTime(.0001, now + .31);
      }
      lastLoad = load;
      lastPressure = pressure;
      rotor.frequency.setTargetAtTime(rpm / 30, now, .03);
      drive.gain.setTargetAtTime(turbo ? 0 : .034 * flow, now, .03);
    }

    function muteInduction(now) {
      if (!induction) return;
      const { intake, compressor, valve, drive } = induction;
      for (const mix of [intake.mix, compressor.mix, valve.mix, drive]) {
        mix.gain.cancelScheduledValues(now);
        mix.gain.setTargetAtTime(0, now, .015);
      }
      lastLoad = lastPressure = 0;
      lastRelease = -1;
    }
    let rainSource, rainGain;
    let enabled = true, volume = 0.3;
    let lastCountdown = null;
    let introActive = false, introToken = 0;
    const introVoices = new Set();
    let introNoise;
    let passNoise;
    const passVoices=new Set();
    function playPass(side, strength) {
      if(!enabled||!context||context.state!=='running'||introActive||passVoices.size>=2)return;
      if(!passNoise){passNoise=context.createBuffer(1,Math.floor(context.sampleRate*.28),context.sampleRate);const data=passNoise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;}
      const source=context.createBufferSource(),gain=context.createGain(),band=context.createBiquadFilter(),pan=context.createStereoPanner?.();
      source.buffer=passNoise;band.type='bandpass';band.frequency.value=650;band.Q.value=.6;
      const now=context.currentTime;
      gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.018+Math.max(0,Math.min(1,strength))*.018,now+.07);gain.gain.exponentialRampToValueAtTime(.0001,now+.26);
      source.connect(band);band.connect(gain);
      if(pan){pan.pan.value=Math.max(-.8,Math.min(.8,side*.8));gain.connect(pan);pan.connect(master);}else gain.connect(master);
      passVoices.add(source);source.onended=()=>{passVoices.delete(source);source.disconnect();band.disconnect();gain.disconnect();pan?.disconnect();};
      source.start();source.stop(now+.28);
    }

    function stopIntro() {
      introActive = false; introToken++;
      if (!context) return;
      const now = context.currentTime;
      for (const voice of introVoices) {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0, now, .025);
        voice.oscillator.stop(now + .12);
      }
      introVoices.clear();
    }

    function introNote(frequency, delay, duration, level, type = 'sine') {
      const oscillator = context.createOscillator(), gain = context.createGain();
      const tone = context.createBiquadFilter();
      tone.type = 'lowpass'; tone.frequency.value = 1800; tone.Q.value = .6;
      const start = context.currentTime + delay;
      oscillator.type = type; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(tone); tone.connect(gain); gain.connect(master);
      const voice = { oscillator, gain }; introVoices.add(voice);
      oscillator.onended = () => { oscillator.disconnect(); tone.disconnect(); gain.disconnect(); introVoices.delete(voice); };
      oscillator.start(start); oscillator.stop(start + duration + .05);
    }

    function introDrum(kind, delay) {
      const start = context.currentTime + delay, gain = context.createGain();
      const kick = kind === 'kick', snare = kind === 'snare';
      const duration = kick ? .22 : snare ? .14 : .045;
      const source = kick ? context.createOscillator() : context.createBufferSource();
      const tone = context.createBiquadFilter();
      if (kick) {
        source.type = 'sine';
        source.frequency.setValueAtTime(135, start);
        source.frequency.exponentialRampToValueAtTime(46, start + .14);
        tone.type = 'lowpass'; tone.frequency.value = 450;
      } else {
        if (!introNoise) {
          introNoise = context.createBuffer(1, Math.ceil(context.sampleRate * .2), context.sampleRate);
          const data = introNoise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        source.buffer = introNoise;
        tone.type = snare ? 'bandpass' : 'highpass';
        tone.frequency.value = snare ? 1900 : 6500; tone.Q.value = .6;
      }
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(kick ? .18 : snare ? .10 : .025, start + .003);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      source.connect(tone); tone.connect(gain); gain.connect(master);
      const voice = { oscillator: source, gain }; introVoices.add(voice);
      source.onended = () => { source.disconnect(); tone.disconnect(); gain.disconnect(); introVoices.delete(voice); };
      source.start(start); source.stop(start + duration + .01);
    }

    async function playIntro(shot = 'overview', weather = 'dry') {
      if (!enabled) return;
      if (shot === 'overview') stopIntro();
      introActive = true;
      const token = introToken;
      const ready = await unlock();
      if (token !== introToken || !introActive || !enabled) return;
      if (!ready) { introActive = false; return; }
      const now = context.currentTime;
      muteInduction(now);
      engineGain.gain.setTargetAtTime(0, now, .03);
      rainGain?.gain.setTargetAtTime(0, now, .03);
      master.gain.setTargetAtTime(volume, now, .03);
      // Same 108 BPM, minor arpeggio and warm bass palette as the garage menu.
      // Each camera shot receives a short phrase; skip still cancels every voice.
      const bars = shot === 'overview' ? 1 : 2;
      const beat = 60 / 108, melody = [0,7,12,7,3,7,10,7];
      for (let bar = 0; bar < bars; bar++) {
        const offset = bar * beat * 4;
        const root = shot === 'overview' ? 55 : [43.65,49][bar];
        for (let step = 0; step < 8; step++) {
          const at = offset + step * beat / 2;
          if (step % 2 === 0 || step === 7) introNote(root, at, beat*.65, .09, 'sine');
          introDrum('hat', at);
          if (step === 0 || step === 4 || step === 6) introDrum('kick', at);
          if (step % 4 === 2) introDrum('snare', at);
          const note = root * 4 * 2 ** (melody[(step+bar)%8]/12);
          introNote(note, at, beat*.9, .035, 'sine');
          introNote(note*2, at, beat*.7, .007, 'sine');
        }
        for (const interval of [0,3,7]) {
          introNote(root*2*2**(interval/12), offset, beat*3.8, .014, 'sine');
        }
      }
      if (shot === 'forecast') {
        introDrum('kick', beat*8);
        [110,130.81,164.81].forEach(note => introNote(note, beat*8, .55, .018, 'sine'));
      }
    }

    async function unlock() {
      if (!enabled) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      try {
        if (!context) {
          context = new AudioContext();
          master = context.createGain();
          master.gain.value = volume;
          const compressor = context.createDynamicsCompressor();
          master.connect(compressor);
          compressor.connect(context.destination);
          filter = context.createBiquadFilter();
          filter.type = 'lowpass';
          engineGain = context.createGain();
          engineGain.gain.value = 0;
          low = context.createOscillator();
          high = context.createOscillator();
          // Grave do virabrequim + pulsos de combustão com poucos harmônicos.
          // Remove a serra aguda e a oitava desafinada do timbre anterior.
          low.type = 'triangle';
          stockWave=context.createPeriodicWave(
            new Float32Array([0, 0, 0, 0, 0, 0]),
            new Float32Array([0, 1, 0.38, 0.16, 0.07, 0.025]),
          );
          high.setPeriodicWave(stockWave);
          tone='stock';
          bassMix = context.createGain();
          exhaustMix = context.createGain();
          bassMix.gain.value = 0.75;
          exhaustMix.gain.value = 0.4;
          low.connect(bassMix);
          high.connect(exhaustMix);
          bassMix.connect(filter);
          exhaustMix.connect(filter);
          filter.connect(engineGain);
          engineGain.connect(master);
          low.start();
          high.start();
        }
        await context.resume();
        return context.state === 'running';
      } catch { return false; }
    }

    function silence() {
      stopIntro();
      for(const source of passVoices){try{source.stop();}catch{}}passVoices.clear();
      if (!context) return;
      const now = context.currentTime;
      muteInduction(now);
      engineGain.gain.cancelScheduledValues(now);
      engineGain.gain.setTargetAtTime(0, now, 0.015);
      if (rainGain) {
        rainGain.gain.cancelScheduledValues(now);
        rainGain.gain.setTargetAtTime(0, now, 0.03);
      }
      // Também interrompe um bip em andamento ao pausar ou perder foco.
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.015);
    }

    let cheerGain;
    function updateCrowd(car,now){
      if(!cheerGain&&car.crowd>0){
        const noise=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(.76+.16*Math.sin(4*Math.PI*i/context.sampleRate));
        const source=context.createBufferSource(),filter=context.createBiquadFilter();
        filter.type='bandpass';filter.frequency.value=680;filter.Q.value=1.55;
        source.buffer=noise;source.loop=true;cheerGain=context.createGain();cheerGain.gain.value=0;
        source.connect(filter);filter.connect(cheerGain);cheerGain.connect(master);source.start();
      }
      if(cheerGain)cheerGain.gain.setTargetAtTime((car.crowd||0)*.07,now,.18);
    }
    function updateRain(car, now) {
      const intensity = Math.max(0, Math.min(1, Number(car.rainIntensity) || 0));
      if (!rainSource && intensity > 0) {
        // A quiet, filtered rain bed. No tire noise, impacts or sharp droplets.
        const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        rainSource = context.createBufferSource();
        rainSource.buffer = buffer;
        rainSource.loop = true;
        const highpass = context.createBiquadFilter();
        highpass.type = 'highpass'; highpass.frequency.value = 900; highpass.Q.value = 0.5;
        const lowpass = context.createBiquadFilter();
        lowpass.type = 'lowpass'; lowpass.frequency.value = 4800; lowpass.Q.value = 0.5;
        rainGain = context.createGain(); rainGain.gain.value = 0;
        rainSource.connect(highpass); highpass.connect(lowpass);
        lowpass.connect(rainGain); rainGain.connect(master);
        rainSource.start();
      }
      if (rainGain) {
        // Gentle fade and a low ceiling keep the engine in the foreground.
        rainGain.gain.setTargetAtTime(intensity * 0.015, now, 0.8);
      }
    }

    function beep(frequency, duration) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start();
      oscillator.stop(now + duration);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }

    let landingSample, lastLanding = -Infinity;
    function playLanding(rally, now) {
      if (!rally || !(rally.landingTicks > 0 && rally.landingTicks <= 6) ||
          rally.landingForce < .12 || now-lastLanding < .35) return;
      lastLanding=now;
      // Pancada grave curta com o estalo inicial do contato com a terra.
      if (!landingSample) {
        const rate=context.sampleRate;
        landingSample=context.createBuffer(1,Math.ceil(rate*.16),rate);
        const samples=landingSample.getChannelData(0);
        let grit=0;
        for(let i=0;i<samples.length;i++){
          const t=i/rate;
          grit=.63*grit+.37*(Math.random()*2-1);
          const thud=Math.sin(2*Math.PI*(60*t+1.1*(1-Math.exp(-60*t))));
          samples[i]=Math.min(1,t*900)*(.68*thud*Math.exp(-33*t)+grit*Math.exp(-62*t));
        }
      }
      const hit=context.createBufferSource(), level=context.createGain();
      hit.buffer=landingSample;
      level.gain.value=.3*rally.landingForce;
      hit.connect(level);level.connect(master);
      hit.onended=()=>{hit.disconnect();level.disconnect();};
      hit.start(now);
    }
    function update(car, race, active) {
      if (!context || context.state !== 'running') return;
      if (introActive && enabled) {
        master.gain.setTargetAtTime(volume, context.currentTime, .03);
        return;
      }
      if (!enabled || !active || race.phase === 'finished' || car.done || car.cooldown) {
        silence();
        return;
      }
      const now = context.currentTime;
      master.gain.setTargetAtTime(volume * (window.NeuroRadioSpeaking ? .72 : 1), now, 0.08);
      playLanding(car.rally, now);
      updateRain(car, now);
      updateCrowd(car,now);
      updateInduction(car,now);
      const combustionFrequency = car.rpm / 60 * 2;
      low.frequency.setTargetAtTime(car.rpm / 60, now, 0.035);
      high.frequency.setTargetAtTime(combustionFrequency, now, 0.025);
      const choice=car.skin?.customization?.sound;
      const style=choice==='sport'||choice==='race'?choice:'stock';
      const profile=profiles[style];
      if(tone!==style){
        tone=style;
        const h=profile.harmonics;
        high.setPeriodicWave(h?context.createPeriodicWave(new Float32Array(h.length),new Float32Array(h)):stockWave);
        bassMix.gain.setTargetAtTime(profile.bass,now,.04);
        exhaustMix.gain.setTargetAtTime(profile.pulse,now,.04);
      }
      filter.frequency.setTargetAtTime((260 + car.rpm * 0.12 + car.throttle * 300)*profile.cutoff, now, 0.04);
      // O corte interrompe a pulsação do motor; a troca reduz a carga e o giro.
      const cut = car.limiter && now % 0.12 < 0.04;
      const level = cut ? 0.04 : car.shiftTicks ? 0.045 : 0.11 + car.throttle * 0.10;
      engineGain.gain.setTargetAtTime(level, now, car.limiter ? 0.008 : 0.02);
      const countdown = race.phase === 'countdown' && !car.pitExit ? (race.startLights ? 6 - race.startLights : race.countdown) : 0;
      if (countdown !== lastCountdown) {
        if (countdown > 0) beep(540, 0.13);
        else if (lastCountdown !== null && lastCountdown > 0) beep(1080, 0.3);
        lastCountdown = countdown;
      }
    }

    return {
      unlock, update, silence, playIntro, stopIntro, playPass,
      setEnabled(value) { enabled = Boolean(value); if (!enabled) silence(); },
      setVolume(value) { volume = Math.max(0, Math.min(1, Number(value) || 0)); },
      dispose() {
        if (context) {
          silence(); rainSource?.stop(); rainSource?.disconnect();
          if (induction) {
            induction.air.stop();
            induction.rotor.stop();
            induction = null;
          }
          context.close(); context = null; landingSample=null; lastLanding=-Infinity; rainSource = null; rainGain = null; introNoise = null;
        }
      },
    };
  };
})();
