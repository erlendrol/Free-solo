'use strict';
/* SKY — the backdrop behind the battlefield: a winter night over Trondheim. A sky gradient with stars, a living
   aurora (a tiny canvas redrawn every other frame and stretched: soft for free), the moon, mountains far away and
   the town at the right distance for each field (the cathedral, the tower on the hill with its red light, rows of
   lit windows, the fjord with the town's lights in it). Layers are painted once per size and slide with the
   camera at different speeds. */
(function () {
  const G = window.G;
  const S = (G.sky = { key: '' });
  const TAU = Math.PI * 2;

  // what each field sees behind it
  const LOOK = {
    festning: { town: 0.9, dome: 1, tower: 0.45, mount: 0.7, fjord: 0.25, valley: 0 },
    munkholmen: { town: 0.55, dome: 0.7, tower: 0.3, mount: 1, fjord: 1, valley: 0 },
    graakallen: { town: 0.4, dome: 0.35, tower: 0.25, mount: 1.2, fjord: 0.5, valley: 1 },
    bakklandet: { town: 1.1, dome: 1.25, tower: 0.55, mount: 0.6, fjord: 0, valley: 0 },
    torvet: { town: 1.2, dome: 0.9, tower: 0.6, mount: 0.5, fjord: 0, valley: 0 },
  };

  S.build = function (theme, seed) {
    const W = G.W, H = G.H, k = G.rs;
    const key = [theme, seed, W, H, k].join('|');
    if (key === S.key) return;
    S.key = key; S.theme = theme;
    const L = (S.L = LOOK[theme] || LOOK.festning);
    const rng = G.RNG(seed * 3 + 11);
    // the sky with its stars
    {
      const [c, x] = G.makeCanvas(W * k, H * k);
      x.scale(k, k);
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#040714'); g.addColorStop(0.45, '#0b1634'); g.addColorStop(0.78, '#1b2f5c'); g.addColorStop(1, '#2d3f6c');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      const glow = x.createRadialGradient(W * 0.5, H * 1.05, 10, W * 0.5, H * 1.05, H * 0.9);
      glow.addColorStop(0, 'rgba(255,170,110,0.16)'); glow.addColorStop(1, 'rgba(255,170,110,0)');
      x.fillStyle = glow; x.fillRect(0, 0, W, H);
      const n = Math.round((W * H) / 2600);
      for (let i = 0; i < n; i++) {
        const sx = rng() * W, sy = Math.pow(rng(), 1.5) * H * 0.75, r = rng() < 0.08 ? 1.3 : 0.4 + rng() * 0.6;
        x.fillStyle = `rgba(${220 + rng() * 35 | 0},${225 + rng() * 30 | 0},255,${0.35 + rng() * 0.6})`;
        x.beginPath(); x.arc(sx, sy, r, 0, TAU); x.fill();
      }
      S.skyC = c;
    }
    // far mountains: a wide strip, white tops
    {
      const lw = Math.round(W * 1.6), lh = Math.round(H * 0.42);
      const [c, x] = G.makeCanvas(lw * k, lh * k);
      x.scale(k, k);
      const prof = (xx, s, amp) => lh * 0.95 - (0.35 + 0.65 * (0.5 + 0.5 * G.fbm1(xx * 0.004, s, 5))) * lh * amp;
      for (const [s, amp, col, cap] of [[seed + 1, 0.9 * L.mount, '#1a2748', 'rgba(170,190,230,0.55)'], [seed + 2, 0.62 * L.mount, '#13203e', 'rgba(150,170,215,0.4)']]) {
        x.beginPath(); x.moveTo(0, lh);
        for (let xx = 0; xx <= lw; xx += 4) x.lineTo(xx, prof(xx, s, amp));
        x.lineTo(lw, lh); x.closePath(); x.fillStyle = col; x.fill();
        // snow on the ridges
        x.save(); x.clip();
        x.beginPath();
        for (let xx = 0; xx <= lw; xx += 4) x.lineTo(xx, prof(xx, s, amp) + 0.5);
        for (let xx = lw; xx >= 0; xx -= 4) x.lineTo(xx, prof(xx, s, amp) + 7 + G.noise1(xx * 0.05, s) * 10);
        x.closePath(); x.fillStyle = cap; x.fill();
        x.restore();
      }
      S.farC = c; S.farW = lw; S.farH = lh;
    }
    // the town: rows of houses with lit windows, the cathedral, the tower on the hill, the fjord with reflections
    {
      const lw = Math.round(W * 1.9), lh = Math.round(H * 0.5);
      const [c, x] = G.makeCanvas(lw * k, lh * k);
      x.scale(k, k);
      const base = lh * 0.9;
      if (L.fjord) {
        x.fillStyle = 'rgba(14,26,56,0.95)'; x.fillRect(0, base, lw, lh - base);
      }
      // hills behind the town, with lights scattered on them (the valley view from the mountain is all lights)
      x.beginPath(); x.moveTo(0, lh);
      for (let xx = 0; xx <= lw; xx += 6) x.lineTo(xx, base - 30 - (0.5 + 0.5 * G.fbm1(xx * 0.006, seed + 7, 4)) * 70);
      x.lineTo(lw, lh); x.closePath(); x.fillStyle = '#0e1834'; x.fill();
      const nl = Math.round(lw * (0.25 + L.valley * 0.9));
      for (let i = 0; i < nl; i++) {
        const xx = rng() * lw, top = base - 30 - (0.5 + 0.5 * G.fbm1(xx * 0.006, seed + 7, 4)) * 70;
        const yy = top + 4 + rng() * (base - top);
        x.fillStyle = rng() < 0.7 ? `rgba(255,${190 + rng() * 50 | 0},120,${0.5 + rng() * 0.5})` : 'rgba(200,220,255,0.7)';
        x.fillRect(xx, yy, 1.1, 1.1);
      }
      // houses
      if (L.town > 0) {
        let xx = -10;
        while (xx < lw) {
          const w = 14 + rng() * 26, h = (16 + rng() * 34) * L.town;
          const y = base - h;
          x.fillStyle = rng() < 0.5 ? '#0b1430' : '#0d1838';
          x.fillRect(xx, y, w, h + 2);
          // a gable roof on some
          if (rng() < 0.6) { x.beginPath(); x.moveTo(xx - 1, y); x.lineTo(xx + w / 2, y - w * 0.38); x.lineTo(xx + w + 1, y); x.fill(); x.fillStyle = 'rgba(220,230,255,0.35)'; x.beginPath(); x.moveTo(xx - 1, y); x.lineTo(xx + w / 2, y - w * 0.38); x.lineTo(xx + w + 1, y); x.lineTo(xx + w / 2, y - w * 0.38 + 2); x.fill(); }
          for (let wy = y + 4; wy < base - 4; wy += 7) for (let wx = xx + 3; wx < xx + w - 4; wx += 6) if (rng() < 0.42) {
            x.fillStyle = `rgba(255,${180 + rng() * 60 | 0},${90 + rng() * 60 | 0},${0.55 + rng() * 0.45})`;
            x.fillRect(wx, wy, 2.2, 2.8);
          }
          xx += w + rng() * 6;
        }
      }
      // the cathedral: nave, the west front with two towers, the tall spire over the crossing
      if (L.dome > 0) {
        const s = 1.15 * L.dome * Math.min(1.3, H / 700 + 0.4), cx = lw * (0.42 + rng() * 0.16);
        x.save(); x.translate(cx, base); x.scale(s, s);
        x.fillStyle = '#16213f';
        x.fillRect(-70, -48, 120, 48);
        x.beginPath(); x.moveTo(-72, -48); x.lineTo(-10, -66); x.lineTo(52, -48); x.fill();
        x.fillRect(-96, -74, 30, 74); x.fillRect(-118, -60, 22, 60);
        x.beginPath(); x.moveTo(-98, -74); x.lineTo(-81, -96); x.lineTo(-64, -74); x.fill();
        x.fillRect(-8, -92, 22, 44);
        x.beginPath(); x.moveTo(-10, -92); x.lineTo(3, -150); x.lineTo(16, -92); x.fill();
        x.fillRect(52, -40, 26, 40); x.beginPath(); x.arc(65, -40, 13, Math.PI, 0); x.fill();
        // floodlit edges and the rose window
        x.fillStyle = 'rgba(255,214,150,0.18)'; x.fillRect(-96, -74, 4, 74); x.fillRect(-70, -48, 120, 3);
        const rg = x.createRadialGradient(-81, -50, 0.5, -81, -50, 7); rg.addColorStop(0, 'rgba(255,220,140,0.95)'); rg.addColorStop(1, 'rgba(255,140,60,0)');
        x.fillStyle = rg; x.beginPath(); x.arc(-81, -50, 7, 0, TAU); x.fill();
        for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(255,200,120,0.55)'; x.fillRect(-60 + i * 12, -38, 3, 10); }
        x.restore();
      }
      S.townC = c; S.townW = lw; S.townH = lh;
      S.towerX = lw * (0.15 + rng() * 0.12); S.towerBase = base - 60;
    }
    // the aurora canvas (redrawn every other frame)
    if (!S.auC) { const [c, x] = G.makeCanvas(180, 90); S.auC = c; S.auX = x; }
    S.auT = -1;
  };

  let strip = null;
  function aurora(t) {
    const x = S.auX, w = 180, h = 90;
    if (!strip) {
      // one column of curtain, drawn stretched for every column below
      const [c, sx] = G.makeCanvas(1, 64);
      const g = sx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(120,80,220,0)'); g.addColorStop(0.5, 'rgba(80,220,170,0.6)'); g.addColorStop(0.92, 'rgba(120,255,180,1)'); g.addColorStop(1, 'rgba(120,255,180,0)');
      sx.fillStyle = g; sx.fillRect(0, 0, 1, 64);
      strip = c;
    }
    x.clearRect(0, 0, w, h);
    for (let band = 0; band < 3; band++) {
      const ph = t * (0.05 + band * 0.02) + band * 2.1;
      for (let i = 0; i < w; i++) {
        const u = i / w;
        const y0 = h * (0.25 + band * 0.12) + Math.sin(u * 6 + ph) * 10 + Math.sin(u * 15 - ph * 1.7) * 4;
        const a = Math.max(0, Math.sin(u * 3.2 + ph * 0.7 + band)) * (0.32 - band * 0.07) * (0.8 + 0.2 * Math.sin(i * 0.9 + t * 2));
        if (a < 0.01) continue;
        const len = 26 + 20 * Math.sin(u * 4 + ph);
        x.globalAlpha = Math.min(1, a);
        x.drawImage(strip, i, y0 - len, 1.3, len + 6);
      }
    }
    x.globalAlpha = 1;
  }

  // camera: { x, y, z } (world centre and zoom); horizonY: the screen y where the town meets the ground
  S.draw = function (ctx, cam, t, horizonY, moonHit) {
    const W = G.W, H = G.H;
    ctx.drawImage(S.skyC, 0, 0, W, H);
    // aurora
    if (S.auT < 0 || G.frame % 2 === 0) { aurora(t); S.auT = t; }
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.9;
    const ax = -((cam.x * 0.03) % W);
    ctx.drawImage(S.auC, ax - W * 0.1, H * 0.02, W * 1.3, H * 0.55);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // the moon (follows the camera a little, so it sits over its spot in the world)
    // far away it hangs over its spot with a little parallax; when the camera follows something high up into the
    // sky, it slides to where it really is in the world (and can be hit there)
    const px = W * 0.5 + (G.MOON.x - cam.x) * cam.z * 0.12, py = H * 0.16 + (G.MOON.y + 900 - cam.y) * cam.z * 0.04;
    const rx = W / 2 + (G.MOON.x - cam.x) * cam.z, ry = H / 2 + (G.MOON.y - cam.y) * cam.z;
    const up = G.clamp((ry - py + 240) / 240, 0, 1), k = up * up * (3 - 2 * up);
    const mx = G.lerp(px, rx, k), my = Math.max(py, ry);
    const mr = G.lerp(Math.max(14, Math.min(W, H) * 0.045), G.MOON.r * cam.z, k);
    const mg = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.2);
    mg.addColorStop(0, 'rgba(220,230,255,0.25)'); mg.addColorStop(1, 'rgba(220,230,255,0)');
    ctx.fillStyle = mg; ctx.fillRect(mx - mr * 3.2, my - mr * 3.2, mr * 6.4, mr * 6.4);
    ctx.fillStyle = '#f1f0e6'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(180,180,170,0.45)';
    for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [0.05, 0.45, 0.12], [-0.4, 0.35, 0.1]]) { ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); ctx.fill(); }
    if (moonHit) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 7; i++) { const a = i * 0.9; ctx.beginPath(); ctx.arc(mx + 0.3 * mr + Math.cos(a) * mr * 0.22, my - 0.1 * mr + Math.sin(a) * mr * 0.22, mr * (i ? 0.08 : 0.2), 0, TAU); ctx.fill(); }
    }
    S.moonScreen = { x: mx, y: my, r: mr };
    // mountains and the town
    const fx = -(((cam.x * cam.z * 0.12) % S.farW) + S.farW) % S.farW;
    const fy = horizonY - S.farH * 0.92 - 20;
    ctx.drawImage(S.farC, fx, fy, S.farW, S.farH); ctx.drawImage(S.farC, fx + S.farW, fy, S.farW, S.farH);
    const tx = W * 0.5 - S.townW * 0.5 - (cam.x - 720) * cam.z * 0.28;
    const ty = horizonY - S.townH * 0.9;
    ctx.drawImage(S.townC, tx, ty, S.townW, S.townH);
    // the TV tower on the hill with its blinking light
    if (S.L.tower > 0) {
      const bx = tx + S.towerX, by = ty + S.towerBase, th = 120 * S.L.tower * Math.min(1.3, H / 700 + 0.4);
      ctx.fillStyle = '#10193a';
      ctx.fillRect(bx - 2.5, by - th, 5, th + 40);
      ctx.fillRect(bx - 6, by - th * 0.82, 12, 7);
      ctx.fillRect(bx - 1, by - th - 24, 2, 24);
      ctx.fillStyle = 'rgba(255,214,150,0.5)'; ctx.fillRect(bx - 6, by - th * 0.82 + 2, 12, 1.5);
      const on = Math.sin(t * 2.4) > 0.2;
      if (on) {
        const rg = ctx.createRadialGradient(bx, by - th - 24, 0.5, bx, by - th - 24, 9);
        rg.addColorStop(0, 'rgba(255,60,50,0.95)'); rg.addColorStop(1, 'rgba(255,40,40,0)');
        ctx.fillStyle = rg; ctx.fillRect(bx - 9, by - th - 33, 18, 18);
      }
    }
    // a soft haze where the town meets the ground
    const hz = ctx.createLinearGradient(0, horizonY - 60, 0, horizonY + 40);
    hz.addColorStop(0, 'rgba(60,80,140,0)'); hz.addColorStop(1, 'rgba(60,80,140,0.28)');
    ctx.fillStyle = hz; ctx.fillRect(0, horizonY - 60, W, 100);
    ctx.fillStyle = 'rgba(40,56,104,0.28)'; ctx.fillRect(0, horizonY + 40, W, Math.max(0, H - horizonY - 40));
  };
})();
