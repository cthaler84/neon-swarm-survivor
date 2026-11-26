// Spring-mass reactive cyber warp grid + additive particles + shockwaves + floating text
window.NeonFX = (() => {
  const SPACING = 56;
  let cols = 0, rows = 0;
  let pts = [];

  const particles = [];
  const rings = [];
  const texts = [];
  const lightningArcs = [];

  function initGrid(w, h) {
    cols = Math.ceil(w / SPACING) + 2;
    rows = Math.ceil(h / SPACING) + 2;
    pts = new Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = (c - 1) * SPACING;
        const by = (r - 1) * SPACING;
        pts[r * cols + c] = { bx, by, x: bx, y: by, vx: 0, vy: 0, glow: 0 };
      }
    }
  }

  // Positive strength pushes outward (explosion); negative pulls inward (black hole!)
  function impulse(wx, wy, camX, camY, radius, strength) {
    const sx = wx - camX;
    const sy = wy - camY;
    const r2 = radius * radius;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const dx = p.x - sx;
      const dy = p.y - sy;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 1) {
        const d = Math.sqrt(d2);
        const f = (1 - d / radius) * strength;
        p.vx += (dx / d) * f;
        p.vy += (dy / d) * f;
        p.glow = Math.min(1, p.glow + (1 - d / radius) * 0.75);
      }
    }
  }

  function updateGrid(dt, camX, camY) {
    const offX = ((camX % SPACING) + SPACING) % SPACING;
    const offY = ((camY % SPACING) + SPACING) % SPACING;
    const damp = Math.pow(0.06, dt);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p = pts[r * cols + c];
        const tx = (c - 1) * SPACING - offX;
        const ty = (r - 1) * SPACING - offY;
        const ax = (tx - p.x) * 38;
        const ay = (ty - p.y) * 38;
        p.vx = (p.vx + ax * dt) * damp;
        p.vy = (p.vy + ay * dt) * damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (Math.abs(p.x - tx) > SPACING * 1.4) p.x = tx;
        if (Math.abs(p.y - ty) > SPACING * 1.4) p.y = ty;
        p.glow = Math.max(0, p.glow - dt * 1.6);
      }
    }
  }

  function drawGrid(ctx) {
    ctx.save();
    ctx.lineWidth = 1;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = pts[r * cols + c];
        const b = pts[r * cols + (c + 1)];
        const d = pts[(r + 1) * cols + c];
        const g = Math.max(a.glow, b.glow, d.glow);
        const alpha = 0.08 + g * 0.36;
        ctx.strokeStyle = g > 0.15
          ? `rgba(34, 211, 238, ${alpha.toFixed(3)})`
          : `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function burst(x, y, color, count = 12, speed = 220, size = 3.2) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.9);
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.25 + Math.random() * 0.38,
        maxLife: 0.63,
        color,
        size: size * (0.6 + Math.random() * 0.8)
      });
    }
    if (particles.length > 520) particles.splice(0, particles.length - 520);
  }

  function ring(x, y, maxR, color, width = 3, duration = 0.32) {
    rings.push({ x, y, r: 6, maxR, color, width, life: duration, maxLife: duration });
  }

  function floatText(x, y, text, color = '#f8fafc', big = false) {
    texts.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - 10,
      vy: big ? -58 : -42,
      text,
      color,
      big,
      life: big ? 0.85 : 0.55,
      maxLife: big ? 0.85 : 0.55
    });
    if (texts.length > 80) texts.shift();
  }

  function arc(points, color = '#c084fc', width = 2.8) {
    lightningArcs.push({ points, color, width, life: 0.16, maxLife: 0.16 });
  }

  function update(dt, camX, camY) {
    updateGrid(dt, camX, camY);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.life -= dt;
      const t = 1 - Math.max(0, rg.life / rg.maxLife);
      rg.r = rg.maxR * (1 - Math.pow(1 - t, 3));
      if (rg.life <= 0) rings.splice(i, 1);
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const tx = texts[i];
      tx.y += tx.vy * dt;
      tx.life -= dt;
      if (tx.life <= 0) texts.splice(i, 1);
    }
    for (let i = lightningArcs.length - 1; i >= 0; i--) {
      lightningArcs[i].life -= dt;
      if (lightningArcs[i].life <= 0) lightningArcs.splice(i, 1);
    }
  }

  function drawWorld(ctx, camX, camY) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < rings.length; i++) {
      const rg = rings[i];
      const a = Math.max(0, rg.life / rg.maxLife);
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = rg.width * a + 0.5;
      ctx.beginPath();
      ctx.arc(rg.x - camX, rg.y - camY, rg.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < lightningArcs.length; i++) {
      const l = lightningArcs[i];
      const a = Math.max(0, l.life / l.maxLife);
      ctx.strokeStyle = l.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = l.width;
      ctx.beginPath();
      for (let j = 0; j < l.points.length; j++) {
        const pt = l.points[j];
        if (j === 0) ctx.moveTo(pt.x - camX, pt.y - camY);
        else {
          const prev = l.points[j - 1];
          const mx = (prev.x + pt.x) * 0.5 + (Math.random() - 0.5) * 18;
          const my = (prev.y + pt.y) * 0.5 + (Math.random() - 0.5) * 18;
          ctx.lineTo(mx - camX, my - camY);
          ctx.lineTo(pt.x - camX, pt.y - camY);
        }
      }
      ctx.stroke();
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const a = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y - camY, p.size * a + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating damage / crit numbers
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < texts.length; i++) {
      const tx = texts[i];
      const a = Math.min(1, (tx.life / tx.maxLife) * 1.4);
      ctx.globalAlpha = a;
      ctx.font = tx.big ? '900 17px system-ui, sans-serif' : '700 12px system-ui, sans-serif';
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, tx.x - camX, tx.y - camY);
    }
    ctx.restore();
  }

  function clear() {
    particles.length = 0;
    rings.length = 0;
    texts.length = 0;
    lightningArcs.length = 0;
  }

  return { initGrid, impulse, update, drawGrid, drawWorld, burst, ring, floatText, arc, clear };
})();
