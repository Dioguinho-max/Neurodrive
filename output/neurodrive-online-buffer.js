/* Small visual buffer: network updates never restart an animation in progress. */
(() => {
  'use strict';
  window.createOnlineBuffer = () => {
    const frames = [];
    let reserve = 75;
    let origin, lastTime, lastArrival, cursor, lastSample;
    function clear() {
      frames.length = 0;
      reserve = 75;
      origin = lastTime = lastArrival = cursor = lastSample = undefined;
    }
    return {
      clear,
      push(state, now) {
        // The server sends every three physics steps. Two packets delivered
        // together still represent different instants on the track.
        const clock = Number.isFinite(state.simTick) ? state.simTick * (1000 / 60)
          : state.phase === 'racing' && Number.isFinite(state.elapsed) ? state.elapsed * 1000 : undefined;
        if (clock === undefined) {
          if (origin !== undefined) clear();
          frames.push({ state, time: now });
          if (frames.length > 12) frames.shift();
          return now;
        }
        if (origin === undefined || clock < lastTime || now - lastArrival > 500 ||
            Math.abs(now - origin - clock) > 400) {
          clear();
          origin = now - clock;
        }
        // Track the low-latency edge; occasional late packets must not slow
        // the race. Recover gradually if the server clock falls behind.
        const error = now - clock - origin;
        origin += Math.max(-2, Math.min(.15, error * .05));
        // Allow one 50 ms send interval plus observed jitter. Keep extra
        // headroom after a burst, then return slowly to LAN latency.
        reserve = Math.max(75, reserve - .1, Math.min(130, 57 + error));
        if (clock === lastTime) frames.pop();
        frames.push({ state, time: clock });
        if (frames.length > 12) frames.shift();
        lastTime = clock;
        lastArrival = now;
        return Math.min(now, clock + origin);
      },
      sample(now) {
        if (!frames.length) return [];
        let target = now - reserve;
        if (origin !== undefined) {
          target -= origin;
          if (cursor !== undefined) {
            const dt = Math.max(0, now - lastSample);
            // Bound playback rate corrections, even after a burst.
            target = Math.max(cursor + dt * .97, Math.min(cursor + dt * 1.03, target));
          }
          // No speculative movement through walls. If the queue runs dry,
          // resume at normal speed rather than jumping over the missed frames.
          cursor = Math.min(target, lastTime);
          if (target - cursor > 150) cursor = undefined;
          lastSample = now;
        }
        while (frames.length > 2 && frames[1].time <= target) frames.shift();
        const a = frames[0], b = frames[1] || a;
        const alpha = Math.max(0, Math.min(1, (target - a.time) / (b.time - a.time || 1)));
        const oldCars = new Map(a.state.cars.map((car) => [car.id, car]));
        return b.state.cars.map((car) => {
          const old = oldCars.get(car.id);
          // Recovery and large corrections must not animate across the circuit.
          if (!old || Math.hypot(old.x - car.x, old.y - car.y) > 40) return car;
          const result = { ...car };
          for (const key of ['x', 'y', 'speed', 'rpm', 'steering', 'bodyRoll']) {
            result[key] = old[key] + (car[key] - old[key]) * alpha;
          }
          if(old.rally && car.rally){
            const from=old.rally.slip||0;
            result.rally={...car.rally,slip:from+((car.rally.slip||0)-from)*alpha};
            for(const key of ['air','compression']){
              const start=old.rally[key]||0;
              result.rally[key]=start+((car.rally[key]||0)-start)*alpha;
            }
          }
          if(car.driftMode && Number.isFinite(old.driftHeading) && Number.isFinite(car.driftHeading)){
            const delta=car.driftHeading-old.driftHeading;
            result.driftHeading=old.driftHeading+Math.atan2(Math.sin(delta),Math.cos(delta))*alpha;
          }
          result.angle = old.angle + Math.atan2(Math.sin(car.angle - old.angle), Math.cos(car.angle - old.angle)) * alpha;
          return result;
        });
      },
    };
  };
})();
