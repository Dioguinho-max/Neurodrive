/* Mapa 2D compartilhado: traçado em cache e posições a 10 Hz, sem renderizador 3D. */
(() => {
  'use strict';
  window.createNeuroMinimap = (host, toggle) => {
    if (!host || !toggle) return null;
    const canvas = document.createElement('canvas'), background = document.createElement('canvas');
    const ctx = canvas.getContext('2d'), base = background.getContext('2d');
    if (!ctx || !base) return null;
    canvas.width = background.width = 528; canvas.height = background.height = 320;
    ctx.scale(2, 2); base.scale(2, 2);
    canvas.setAttribute('role', 'img');
    const panel = document.createElement('aside'); panel.className = 'race-minimap'; panel.hidden = true;
    const legend = document.createElement('small');
    const viewport = document.createElement('div'); viewport.className = 'minimap-viewport';
    const arrow = document.createElement('span'); arrow.className = 'minimap-player'; arrow.hidden = true;
    arrow.setAttribute('aria-hidden','true');
    arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M21 12 3 3 7 12 3 21Z" fill="#9cf2c8" stroke="#071a20" stroke-width="2" stroke-linejoin="round"/><path d="M17 12 8 8 10 12 8 16Z" fill="#effff8"/></svg>';
    viewport.append(canvas, arrow); panel.append(viewport, legend); host.appendChild(panel);
    const key = 'neurodrive-minimap';
    try { const saved = localStorage.getItem(key); toggle.checked = saved === null ? true : saved === 'true'; }
    catch { toggle.checked = true; }
    let cached = null, source = null, last = -Infinity, scale = 1, ox = 0, oy = 0;
    const x = value => value * scale + ox, y = value => value * scale + oy;
    const text = value => window.NeuroI18n?.t(value) || value;
    function labels() { canvas.setAttribute('aria-label', text('Minimapa do circuito')); legend.textContent = text('Verde: você · Branco: rivais · Amarelo: boxes'); }
    labels(); window.addEventListener('neurodrive:language', labels);
    const changed = () => { try { localStorage.setItem(key, String(toggle.checked)); } catch {} last = -Infinity; if (!toggle.checked) panel.hidden = true; };
    toggle.addEventListener('change', changed);
    function setTrack(input) {
      if (input === source) return;
      source = input; cached = typeof input === 'string' ? window.createNeuroTrack(input) : input;
      const pitPoints = [];
      for(let d=cached.pit.entry;d<=cached.pit.exit;d+=8)pitPoints.push(cached.pointAt(d,cached.pit.lane(d)));
      const boundsPoints = cached.points.concat(pitPoints);
      const xs = boundsPoints.map(p => p.x), ys = boundsPoints.map(p => p.y);
      const b = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
      const w = Math.max(1, b.maxX - b.minX), h = Math.max(1, b.maxY - b.minY);
      scale = Math.min(238 / w, 134 / h); ox = (264 - w * scale) / 2 - b.minX * scale; oy = (160 - h * scale) / 2 - b.minY * scale;
      base.clearRect(0, 0, 264, 160); base.beginPath();
      cached.points.forEach((p, i) => base[i ? 'lineTo' : 'moveTo'](x(p.x), y(p.y)));
      base.closePath(); base.lineJoin = 'round'; base.lineWidth = 9; base.strokeStyle = '#071820'; base.stroke();
      base.lineWidth = 4; base.strokeStyle = '#bbd5dc'; base.stroke();
      base.beginPath();pitPoints.forEach((p,i)=>base[i?'lineTo':'moveTo'](x(p.x),y(p.y)));
      base.lineWidth=1.5;base.strokeStyle='#eac77c';base.setLineDash([3,3]);base.stroke();base.setLineDash([]);
      const start = cached.pointAt(0), entry = cached.pointAt(cached.pit.entry, cached.halfWidth);
      base.strokeStyle = '#ffffff'; base.lineWidth = 2; base.beginPath();
      base.moveTo(x(start.x) - Math.sin(start.angle) * 6, y(start.y) + Math.cos(start.angle) * 6);
      base.lineTo(x(start.x) + Math.sin(start.angle) * 6, y(start.y) - Math.cos(start.angle) * 6); base.stroke();
      base.save();base.translate(x(start.x),y(start.y));base.rotate(start.angle);
      for(let row=0;row<4;row++)for(let col=0;col<2;col++){base.fillStyle=(row+col)%2?'#071820':'#fff';base.fillRect(col*2.5-2.5,row*2.5-5,2.5,2.5);}base.restore();
      base.fillStyle = '#f7ca65'; base.fillRect(x(entry.x) - 3, y(entry.y) - 3, 6, 6);
      last = -Infinity;
    }
    return {
      update(track, cars, playerId, active) {
        panel.hidden = !active || !toggle.checked || document.hidden;
        if (panel.hidden || !track) return;
        setTrack(track);
        const player = cars.find(car => car?.id === playerId);
        arrow.hidden = !player || !Number.isFinite(player.x + player.y + player.angle);
        if(!arrow.hidden){
          // Use exactly the rendered pose: no extra smoothing, extrapolation or turn delay.
          arrow.style.left = (x(player.x)/264*100)+'%';
          arrow.style.top = (y(player.y)/160*100)+'%';
          arrow.style.transform = 'translate(-50%,-50%) rotate('+player.angle+'rad)';
        }
        const now = performance.now(); if (now - last < 100) return; last = now;
        ctx.clearRect(0, 0, 264, 160); ctx.drawImage(background, 0, 0, 264, 160);
        for (const car of cars) {
          if (!car || car.id === playerId || car.disconnected || !Number.isFinite(car.x + car.y)) continue;
          ctx.fillStyle = '#071820'; ctx.beginPath(); ctx.arc(x(car.x), y(car.y), 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = car.done ? '#798891' : '#f3f6fa'; ctx.beginPath(); ctx.arc(x(car.x), y(car.y), 3.2, 0, Math.PI * 2); ctx.fill();
        }

      },
      hide() { panel.hidden = true; last = -Infinity; },
      dispose() { toggle.removeEventListener('change', changed); window.removeEventListener('neurodrive:language', labels); panel.remove(); }
    };
  };
})();
