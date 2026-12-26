(() => {
  'use strict';
  window.createOnlinePrediction = (track) => {
    const history = [];
    let state = null, received = 0, baseTime = 0, phase, visual = null, frameTime = 0;
    let offsetX = 0, offsetY = 0, offsetAngle = 0;
    let simulated = null, simulatedTime = 0;
    const wrap = (value) => Math.atan2(Math.sin(value), Math.cos(value));
    const commandAt = (time) => {
      for (let i = history.length - 1; i >= 0; i--) if (history[i].time <= time) return history[i].input;
      return history[0]?.input || {};
    };
    let smooth = false;
    function simulate(now) {
      if (!state) return null;
      const car = simulated;
      if (car.flag==='red'||car.flag==='penalty'||phase !== 'racing' || car.done || car.cooldown || car.pitState || car.pitExit || car.safetyControlled) return car;
      const end = Math.min(now, received + 200);
      while (simulatedTime + 1000 / 60 <= end) {
        simulatedTime += 1000 / 60;
        window.predictNeuroCar(track, car, commandAt(simulatedTime));
      }
      if (!smooth || car.wallContact) return { ...car };
      // Fill the fraction of a 60 Hz step visually without advancing physics.
      const fraction = Math.max(0, Math.min(1, (end - simulatedTime) * .06));
      const heading = car.driftMode ? car.driftHeading ?? car.angle : car.angle - (car.rally?.slip || 0);
      const distance = fraction * car.speed;
      return { ...car, x: car.x + Math.cos(heading)*distance, y: car.y + Math.sin(heading)*distance };
    }
    return {
      input(input, now) {
        history.push({ input: { ...input }, time: now });
        while (history.length > 2 && history[1].time < now - 1000) history.shift();
      },
      receive(car, nextPhase, now, rtt = 0, frameAt) {
        const reset = !state || car.safetyControlled !== state.safetyControlled || nextPhase !== phase || car.done || car.cooldown || car.pitState !== state.pitState || Math.hypot(car.x - state.x, car.y - state.y) > 40;
        smooth = Number.isFinite(frameAt);
        // Compare at the same instant instead of pinning the car to the last
        // drawn frame each time a server update arrives.
        if (smooth && !reset && visual) this.sample(now);
        state = { ...car }; phase = nextPhase; received = now;
        baseTime = (smooth ? Math.max(now - 120, Math.min(now, frameAt)) : now) - Math.min(120, Math.max(0, rtt / 2));
        simulated = { ...state, rally:state.rally ? {...state.rally} : undefined }; simulatedTime = baseTime;
        const corrected = simulate(now);
        if (!reset && visual && Math.hypot(visual.x - corrected.x, visual.y - corrected.y) < 20) {
          offsetX = visual.x - corrected.x; offsetY = visual.y - corrected.y; offsetAngle = wrap(visual.angle - corrected.angle);
        } else { offsetX = offsetY = offsetAngle = 0; visual = corrected; }
      },
      sample(now) {
        const car = simulate(now);
        if (!car) return null;
        const decay = Math.exp(-Math.max(0, now - frameTime) / 65); frameTime = now;
        offsetX *= decay; offsetY *= decay; offsetAngle *= decay;
        visual = { ...car, x: car.x + offsetX, y: car.y + offsetY, angle: wrap(car.angle + offsetAngle) };
        if(car.driftMode && Number.isFinite(car.driftHeading)) visual.driftHeading=wrap(car.driftHeading+offsetAngle);
        return visual;
      },
    };
  };
})();
