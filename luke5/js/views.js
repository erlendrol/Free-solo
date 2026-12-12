'use strict';
/* Shared pieces for the event views: particles (world or screen space), falling snow, the backdrop (sky,
   aurora, mountains, forest, town) with parallax, the demo finger and small HUD helpers. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;

  // ---------- particles: positions in whatever space the caller uses; drawn with sprites ----------
  class Particles {
    constructor(max) { this.p = []; this.max = max || 400; }
    add(o) { if (this.p.length >= this.max) this.p.shift(); this.p.push(Object.assign({ t: 0, life: 1, vx: 0, vy: 0, g: 0, drag: 1.5, s: 1, kind: 'snow', a: 1 }, o)); }
    burst(x, y, n, o) {
      const k = G.lowFx() ? 0.5 : 1;
      for (let i = 0; i < Math.ceil(n * k); i++) {
        const a = o.ang != null ? o.ang + (Math.random() - 0.5) * (o.spread || 1) : Math.random() * TAU;
        const sp = (o.sp || 3) * (0.4 + Math.random() * 0.8);
        this.add(Object.assign({}, o, { x: x + (Math.random() - 0.5) * (o.jx || 0), y: y + (Math.random() - 0.5) * (o.jy || 0), vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0), life: (o.life || 0.8) * (0.6 + Math.random() * 0.8), s: (o.s || 1) * (0.6 + Math.random() * 0.8) }));
      }
    }
    update(dt) {
      const P = this.p;
      for (const q of P) {
        q.t += dt;
        q.vy += q.g * dt;
        const d = Math.exp(-q.drag * dt);
        q.vx *= d; q.vy *= d;
        q.x += q.vx * dt; q.y += q.vy * dt;
      }
      let j = 0;
      for (let i = 0; i < P.length; i++) if (P[i].t < P[i].life) P[j++] = P[i];
      P.length = j;
    }
    // tf(x, y) -> [sx, sy]; scale: css px per unit
    draw(ctx, tf, scale) {
      const S = G.art.spr;
      let add = false;
      for (const q of this.p) {
        const f = 1 - q.t / q.life;
        const [sx, sy, sc] = tf(q.x, q.y, q);
        const r = q.s * (sc || scale) * (q.kind === 'spark' ? 0.6 : 1) * (q.grow ? 1 + q.t * q.grow : 1);
        const wantAdd = q.kind === 'spark' || q.kind === 'gold' || q.kind === 'fw';
        if (wantAdd !== add) { ctx.globalCompositeOperation = wantAdd ? 'lighter' : 'source-over'; add = wantAdd; }
        ctx.globalAlpha = Math.min(1, f * 1.4) * q.a;
        if (q.kind === 'confetti') {
          ctx.fillStyle = q.col; const w = r * 0.5, h = r * 0.3 * Math.abs(Math.sin(q.t * 9 + q.x));
          ctx.fillRect(sx - w / 2, sy - h / 2, w, h + 0.5);
        } else if (q.kind === 'fw') {
          ctx.drawImage(S.warm, sx - r, sy - r, r * 2, r * 2);
          ctx.fillStyle = q.col; ctx.fillRect(sx - r * 0.18, sy - r * 0.18, r * 0.36, r * 0.36);
        } else {
          const img = q.kind === 'spark' ? S.gold : q.kind === 'gold' ? S.gold : S.puff;
          ctx.drawImage(img, sx - r, sy - r, r * 2, r * 2);
        }
      }
      ctx.globalAlpha = 1;
      if (add) ctx.globalCompositeOperation = 'source-over';
    }
  }
  G.Particles = Particles;

  // ---------- falling snow in screen space, in three depths; drift with wind and camera motion ----------
  class Snowfall {
    constructor(n) { this.f = []; this.n = n || 90; this.wind = -20; }
    update(dt, camVx, camVy) {
      const W = G.W, H = G.H, n = G.lowFx() ? Math.floor(this.n / 2) : this.n;
      while (this.f.length < n) this.f.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7, ph: Math.random() * TAU });
      if (this.f.length > n) this.f.length = n;
      for (const q of this.f) {
        q.ph += dt;
        q.x += (this.wind * q.z + Math.sin(q.ph * 1.3) * 12 * q.z - (camVx || 0) * q.z) * dt;
        q.y += (28 + 40 * q.z - (camVy || 0) * q.z) * dt;
        if (q.y > H + 8) { q.y = -8; q.x = Math.random() * W; }
        if (q.y < -10) { q.y = H + 6; q.x = Math.random() * W; }
        if (q.x < -10) q.x += W + 20; else if (q.x > W + 10) q.x -= W + 20;
      }
    }
    draw(ctx, alpha) {
      const S = G.art.spr.flake;
      ctx.globalAlpha = alpha == null ? 0.85 : alpha;
      for (const q of this.f) { const r = 1.2 + q.z * 2.6; ctx.drawImage(S, q.x - r, q.y - r, r * 2, r * 2); }
      ctx.globalAlpha = 1;
    }
  }
  G.Snowfall = Snowfall;

  // ---------- the backdrop: sky + aurora + strips with parallax ----------
  // strips are created once per kind and kept (their chunks are cached per device scale)
  const strips = {};
  G.strip = function (name, h, paint, max, period, res) {
    const key = name + '|' + Math.round(h);
    if (!strips[key]) strips[key] = new G.Strip({ h, cw: 320, paint, max: max || 12, period, res });
    return strips[key];
  };
  // o: { horizon (screen y of the far horizon), camX (world css px), camY (css px, + = camera moved down), aurora (0..1) }
  G.backdrop = function (ctx, o) {
    const W = G.W, H = G.H, hz = o.horizon;
    const u = Math.max(G.u, 1);
    // sky down to a bit below the horizon (the layers cover the rest)
    const skyH = Math.max(40, Math.min(H, hz + 40));
    G.art.drawSky(ctx, W, skyH, { seed: o.seed || 3, moonX: o.moonX || 0.8, warm: o.warm }, 0);
    if (o.aurora !== 0) G.art.aurora.draw(ctx, 0, Math.min(-H * 0.02, hz - H * 0.62), W, Math.max(60, hz * 0.95), (o.aurora == null ? 1 : o.aurora) * 0.9);
    const cx = o.camX || 0, cy = o.camY || 0;
    // far mountains
    const mh = Math.round(Math.min(H * 0.32, 230 * u));
    const M = G.strip('mtn' + (o.seed || 0), mh, (x, x0, w, h) => G.art.paintMountains(x, x0, w, h, { seed: 1.7 + (o.seed || 0) }), 12, 0, 0.6);
    M.draw(ctx, -cx * 0.06, hz - mh + 6 - cy * 0.04);
    // a nearer ridge, darker
    const rh = Math.round(mh * 0.72);
    const R = G.strip('ridge' + (o.seed || 0), rh, (x, x0, w, h) => G.art.paintMountains(x, x0, w, h, { seed: 4.2 + (o.seed || 0), amp: 0.6, col: '#141e3c', lit: '#2c3a66', snow: '#8a9acb', snowSh: '#4e5f90', haze: '#1c2856' }), 12, 0, 0.65);
    R.draw(ctx, -cx * 0.1, hz - rh + 14 - cy * 0.07);
    let y = hz + 6, bottom = hz - rh + 14 - cy * 0.07 + rh;
    if (bottom < H) { ctx.fillStyle = '#1c2856'; ctx.fillRect(0, bottom - 1, G.W, H - bottom + 1); }
    if (o.town) {
      const th = Math.round(Math.min(H * 0.2, 120 * u));
      const T = G.strip('town' + (o.seed || 0), th, (x, x0, w, h) => G.art.paintTown(x, x0, w, h, { seed: 21 + (o.seed || 0), dim: 0.25 }), 12, 0, 0.8);
      const ty = y - th * 0.8 - cy * 0.1;
      T.draw(ctx, -cx * 0.16, ty);
      if (ty + th < H) { ctx.fillStyle = '#a9b8dc'; ctx.fillRect(0, ty + th - 1, G.W, H - ty - th + 1); }
      y += th * 0.12;
    }
    if (o.forest !== false) {
      const fh = Math.round(Math.min(H * 0.3, 200 * u));
      const F = G.strip('forest' + (o.seed || 0), fh, (x, x0, w, h) => G.art.paintForest(x, x0, w, h, { seed: 5 + (o.seed || 0), cabins: true, ground: 0.6, tree: 0.4 }), 12, 0, 0.75);
      const fy = y - fh * 0.45 - cy * 0.2;
      F.draw(ctx, -cx * (o.forestF || 0.3), fy);
      if (fy + fh < H) { ctx.fillStyle = '#8292c0'; ctx.fillRect(0, fy + fh - 1, G.W, H - fy - fh + 1); }
      return fy + fh;   // the screen y where the backdrop ends
    }
    return y;
  };

  // ---------- the demo finger (and keys on PC) ----------
  // f: { x, y, down (bool), label, t (time since press) }
  G.drawFinger = function (ctx, f, t) {
    const u = G.u, S = G.art.spr;
    const press = f.down ? 1 : 0;
    // ripple at the press point
    if (f.since != null && f.since < 0.45) {
      const r = (10 + f.since * 90) * u;
      ctx.globalAlpha = 1 - f.since / 0.45;
      ctx.drawImage(S.cold, f.x - r, f.y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
    if (f.down) { ctx.globalAlpha = 0.55; ctx.drawImage(S.gold, f.x - 30 * u, f.y - 30 * u, 60 * u, 60 * u); ctx.globalAlpha = 1; }
    const hand = G.art.prop('hand|' + Math.round(u * 10), 60 * u, 80 * u, (x, w, h) => {
      // a simple pointing hand (white glove with outline)
      x.translate(w * 0.42, h * 0.1);
      x.scale(w / 60, h / 80);
      x.fillStyle = '#ffffff'; x.strokeStyle = '#1a2040'; x.lineWidth = 2.5; x.lineJoin = 'round';
      x.beginPath();
      x.moveTo(-5, 0); x.quadraticCurveTo(0, -6, 5, 0); x.lineTo(6, 26);
      x.quadraticCurveTo(12, 21, 17, 27); x.quadraticCurveTo(23, 24, 27, 31); x.quadraticCurveTo(34, 30, 35, 38);
      x.lineTo(34, 52); x.quadraticCurveTo(30, 66, 18, 68); x.lineTo(2, 68); x.quadraticCurveTo(-10, 62, -16, 46);
      x.lineTo(-22, 32); x.quadraticCurveTo(-20, 26, -12, 30); x.lineTo(-6, 38); x.closePath();
      x.fill(); x.stroke();
      x.fillStyle = 'rgba(30,40,80,0.18)'; x.fillRect(-2, 56, 24, 8);
    });
    const dy = press ? 4 * u : 0, sc = press ? 0.92 : 1;
    ctx.drawImage(hand, f.x - 25 * u * sc, f.y - 6 * u + dy, 60 * u * sc, 80 * u * sc);
    if (f.label) {
      const a = 0.75 + 0.25 * Math.sin(t * 6);
      G.ui.text(ctx, f.label, f.x, f.y + 92 * u, { size: 20 * u, weight: 900, align: 'center', color: f.col || '#ffe08a', alpha: a, spacing: 1.5 });
    }
  };

  // big centred banner text with a soft dark backing (cached backing, live text)
  G.banner = function (ctx, text, y, o) {
    o = o || {};
    const u = G.u, size = (o.size || 34) * u;
    const w = Math.min(G.W - 20, G.ui.measure(ctx, text, size, 900) + 60 * u), h = size * 1.5;
    G.ui.fillRR(ctx, G.W / 2 - w / 2, y - h / 2, w, h, h / 2, o.bg || 'rgba(6,10,34,0.62)');
    G.ui.text(ctx, text, G.W / 2, y + 1, { size: G.ui.fitSize(ctx, text, size, w - 30 * u, 900), weight: 900, align: 'center', color: o.color || '#ffffff', spacing: 1.5, alpha: o.alpha });
  };
  // a pill with a seat colour chip and text
  G.chip = function (ctx, x, y, text, seat, o) {
    o = o || {};
    const u = G.u, size = (o.size || 15) * u, S = G.SEATS[seat];
    const tw = G.ui.measure(ctx, text, size, 900), h = size * 1.9, w = tw + h * 1.3;
    const x0 = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
    G.ui.fillRR(ctx, x0, y, w, h, h / 2, 'rgba(6,10,34,0.66)');
    G.ui.fillRR(ctx, x0 + h * 0.2, y + h * 0.2, h * 0.6, h * 0.6, h * 0.3, S.col);
    G.ui.text(ctx, text, x0 + h * 0.95, y + h / 2 + 1, { size, weight: 900, color: o.color || S.light });
    return w;
  };
})();
