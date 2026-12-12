'use strict';
/* Skies and mountains per leg (painted when a leg is loaded: sky 1024x512, two mountain layers 2048x512, all
   seamless sideways), plus the live aurora (a small buffer recomputed ~20 times a second). */
(function () {
  const G = window.G;
  const A = G.art;
  const TAU = Math.PI * 2;

  // looks: sky gradient, horizon glow, stars, moon, fog, ambient light on snow
  G.SKIES = {
    city: { top: '#04070f', mid: '#0d1424', hor: '#2c2433', glow: [255, 140, 60, 0.32], stars: 120, moon: null, fog: [0.11, 0.1, 0.13], fogD: 0.0032, amb: [0.34, 0.31, 0.32] },
    cityT: { top: '#03060e', mid: '#0b1326', hor: '#262538', glow: [255, 170, 90, 0.22], stars: 300, moon: null, fog: [0.1, 0.11, 0.15], fogD: 0.003, amb: [0.32, 0.31, 0.34] },
    moon: { top: '#02060f', mid: '#08142b', hor: '#1c3256', glow: [120, 160, 230, 0.12], stars: 900, moon: [0.28, 0.2, 1], fog: [0.1, 0.14, 0.22], fogD: 0.0022, amb: [0.34, 0.4, 0.52] },
    snowy: { top: '#0a0d15', mid: '#141a26', hor: '#29303f', glow: [200, 170, 140, 0.12], stars: 0, moon: null, fog: [0.15, 0.17, 0.21], fogD: 0.0058, amb: [0.3, 0.32, 0.38] },
    aurora: { top: '#01040b', mid: '#051220', hor: '#0e2433', glow: [80, 200, 150, 0.1], stars: 1100, moon: null, fog: [0.07, 0.13, 0.15], fogD: 0.0022, amb: [0.3, 0.42, 0.42], aurora: 1 },
    clear: { top: '#01030a', mid: '#061026', hor: '#16294a', glow: [140, 170, 230, 0.12], stars: 1300, moon: [0.72, 0.26, 0.8], fog: [0.1, 0.13, 0.2], fogD: 0.0024, amb: [0.33, 0.39, 0.52], aurora: 0.35 },
  };
  // mountain layers per leg: far / near
  G.HILLS = {
    oslo: { far: { kind: 'hills', h: 0.32, seed: 1, lights: 260, col: [26, 30, 44] }, near: { kind: 'city', h: 0.5, seed: 2, lights: 900 } },
    mjosa: { far: { kind: 'hills', h: 0.28, seed: 3, lights: 140, col: [40, 52, 78], snow: 0.6 }, near: { kind: 'forest', h: 0.3, seed: 4, lights: 60 } },
    gudbrandsdal: { far: { kind: 'peaks', h: 0.74, seed: 5, lights: 0 }, near: { kind: 'forest', h: 0.62, seed: 6, lights: 90, steep: 1 } },
    dovre: { far: { kind: 'peaks', h: 0.5, seed: 7, lights: 0, massif: 1 }, near: { kind: 'moor', h: 0.22, seed: 8, lights: 4 } },
    glomma: { far: { kind: 'hills', h: 0.42, seed: 9, lights: 10, col: [22, 30, 36], snow: 0.25 }, near: { kind: 'forest', h: 0.4, seed: 10, lights: 20 } },
    osterdal: { far: { kind: 'peaks', h: 0.48, seed: 11, lights: 0, round: 1 }, near: { kind: 'forest', h: 0.34, seed: 12, lights: 24 } },
    kvikne: { far: { kind: 'peaks', h: 0.42, seed: 13, lights: 0, round: 1 }, near: { kind: 'moor', h: 0.3, seed: 14, lights: 10 } },
    trondheim: { far: { kind: 'hills', h: 0.4, seed: 15, lights: 420, col: [22, 28, 42] }, near: { kind: 'city', h: 0.36, seed: 16, lights: 700 } },
  };

  const hexRGB = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // 2D value noise, periodic in x (period px), for rock and snow patches
  function vnoise(seed, period) {
    const N = 256, tab = new Float32Array(N * N), r = G.RNG(seed);
    for (let i = 0; i < N * N; i++) tab[i] = r();
    return (x, y, sc) => {
      const fx = x / sc, fy = y / sc, P = Math.max(1, Math.round(period / sc));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const ix0 = ((x0 % P) + P) % P, ix1 = (ix0 + 1) % P, iy0 = y0 & 255, iy1 = (y0 + 1) & 255;
      const a = tab[iy0 * N + (ix0 & 255)], b = tab[iy0 * N + (ix1 & 255)], c = tab[iy1 * N + (ix0 & 255)], d = tab[iy1 * N + (ix1 & 255)];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  }
  // periodic 1D noise: integer frequencies only, so the layer wraps without a seam
  function wave(seed, W, terms) {
    const r = G.RNG(seed * 977 + 13);
    const T = terms.map(([f, a]) => [f, a, r() * TAU]);
    return (x) => { let s = 0; for (const [f, a, p] of T) s += a * Math.sin((x / W) * TAU * f + p); return s; };
  }

  A.paintSky = function (skyId, W, H) {
    W = W || 1024; H = H || 512;
    const S = G.SKIES[skyId];
    const [cv, c] = G.makeCanvas(W, H);
    const top = hexRGB(S.top), mid = hexRGB(S.mid), hor = hexRGB(S.hor);
    const img = c.createImageData(W, H), d = img.data;
    const r = G.RNG(77);
    for (let y = 0; y < H; y++) {
      const t = y / (H - 1);
      let col = t < 0.55 ? mix(top, mid, t / 0.55) : mix(mid, hor, (t - 0.55) / 0.45);
      if (S.glow) { const g = Math.pow(Math.max(0, (t - 0.6) / 0.4), 2.2) * S.glow[3]; col = mix(col, S.glow, g); }
      for (let x = 0; x < W; x++) {
        const n = (r() - 0.5) * 2.2;
        const i = (y * W + x) * 4;
        d[i] = col[0] + n; d[i + 1] = col[1] + n; d[i + 2] = col[2] + n; d[i + 3] = 255;
      }
    }
    // stars: more near the top, dimmer near the horizon
    for (let k = 0; k < S.stars; k++) {
      const x = Math.floor(r() * W), y = Math.floor(Math.pow(r(), 1.4) * H * 0.85);
      const b = (0.35 + r() * 0.65) * (1 - y / H) * 255;
      const i = (y * W + x) * 4;
      const tint = r();
      d[i] = Math.min(255, d[i] + b * (tint < 0.2 ? 1 : 0.85)); d[i + 1] = Math.min(255, d[i + 1] + b * 0.9); d[i + 2] = Math.min(255, d[i + 2] + b * (tint > 0.8 ? 1 : 0.95));
      if (b > 200 && x + 1 < W) { const j = i + 4; d[j] = Math.min(255, d[j] + b * 0.3); d[j + 1] = Math.min(255, d[j + 1] + b * 0.3); d[j + 2] = Math.min(255, d[j + 2] + b * 0.35); }
    }
    c.putImageData(img, 0, 0);
    // the Milky Way: a faint band on the clear skies
    if (S.stars > 800) {
      c.save(); c.globalAlpha = 0.07; c.fillStyle = '#c8d8ff';
      for (let k = 0; k < 400; k++) { const x = r() * W, y = H * (0.1 + 0.25 * Math.sin((x / W) * Math.PI)) + (r() - 0.5) * 60; c.fillRect(x, y, 2 + r() * 4, 1 + r() * 2); }
      c.restore();
    }
    if (S.moon) {
      const [mx, my, br] = S.moon, x = mx * W, y = my * H, R = 13;
      const g = c.createRadialGradient(x, y, R * 0.5, x, y, R * 9);
      g.addColorStop(0, `rgba(220,230,255,${0.32 * br})`); g.addColorStop(0.25, `rgba(180,200,255,${0.1 * br})`); g.addColorStop(1, 'rgba(180,200,255,0)');
      c.fillStyle = g; c.fillRect(x - R * 9, y - R * 9, R * 18, R * 18);
      c.fillStyle = '#f3f1e6'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
      c.fillStyle = 'rgba(180,176,160,0.5)';
      for (const [a, b, s] of [[-4, -3, 3.5], [3, 2, 2.5], [-1, 5, 2], [5, -5, 1.8]]) { c.beginPath(); c.arc(x + a, y + b, s, 0, TAU); c.fill(); }
    }
    // overcast: soft cloud banks lit from below
    if (skyId === 'snowy' || skyId === 'city' || skyId === 'cityT') {
      c.save(); c.globalAlpha = skyId === 'snowy' ? 0.16 : 0.08;
      for (let k = 0; k < 60; k++) {
        const x0 = r() * W, y = H * (0.2 + r() * 0.6), rw = 80 + r() * 200;
        for (const x of [x0 - W, x0, x0 + W]) { const g = c.createRadialGradient(x, y, 0, x, y, rw); g.addColorStop(0, 'rgba(150,140,150,1)'); g.addColorStop(1, 'rgba(150,140,150,0)'); c.fillStyle = g; c.fillRect(x - rw, y - rw, rw * 2, rw * 2); }
      }
      c.restore();
    }
    return cv;
  };

  // a mountain layer: 2048x512, transparent above the ridge; the bottom fades into the haze (fog colour)
  A.paintHills = function (legId, which, fogRGB) {
    const L = G.HILLS[legId][which];
    const W = 2048, H = 512;
    const [cv, c] = G.makeCanvas(W, H);
    const r = G.RNG(L.seed * 31 + 7);
    const fog = fogRGB.map((v) => v * 255);
    const img = c.createImageData(W, H), d = img.data;
    let hf;
    if (L.kind === 'peaks') {
      const a = wave(L.seed, W, [[1, 0.18], [2, 0.14], [3, 0.1], [5, 0.08], [8, 0.05], [13, 0.035], [21, 0.02], [34, 0.012]]);
      const b = wave(L.seed + 100, W, [[4, 1], [7, 0.6]]);
      hf = (x) => {
        let v = 0.55 + a(x);
        if (L.round) v = 0.5 + a(x) * 0.9;
        else v += Math.abs(Math.sin((x / W) * TAU * 6 + b(x))) * 0.08;
        if (L.massif) { const m = Math.exp(-Math.pow(((x / W) - 0.3) / 0.07, 2)) * 0.35; v = Math.max(v, 0.45 + m + a(x) * 0.3); }
        return G.clamp(v, 0.05, 0.98) * L.h * H;
      };
    } else if (L.kind === 'hills') {
      const a = wave(L.seed, W, [[1, 0.2], [2, 0.15], [4, 0.08], [7, 0.05], [12, 0.025], [25, 0.012]]);
      hf = (x) => G.clamp(0.55 + a(x), 0.1, 1) * L.h * H;
    } else if (L.kind === 'moor') {
      const a = wave(L.seed, W, [[1, 0.15], [3, 0.1], [6, 0.06], [11, 0.03], [40, 0.008]]);
      hf = (x) => G.clamp(0.5 + a(x), 0.1, 1) * L.h * H;
    } else if (L.kind === 'forest') {
      const a = wave(L.seed, W, [[1, 0.2], [2, 0.12], [3, 0.1], [5, 0.06], [9, 0.03]]);
      hf = (x) => {
        let v = G.clamp(0.55 + a(x), 0.12, 1) * L.h * H;
        if (L.steep) v *= 0.8 + 0.2 * Math.abs(Math.sin((x / W) * TAU * 2));
        return v;
      };
    } else { // city
      const a = wave(L.seed, W, [[1, 0.2], [3, 0.1], [7, 0.04]]);
      hf = (x) => G.clamp(0.4 + a(x), 0.1, 1) * L.h * H * 0.55;
    }
    const hs = new Float32Array(W);
    for (let x = 0; x < W; x++) hs[x] = hf(x);
    // tree tops on forested ridges: little spikes along the line
    const forest = L.kind === 'forest' || (L.kind === 'hills' && !L.snow) || L.kind === 'city';
    const spikes = new Float32Array(W);
    if (forest) {
      let x = 0;
      while (x < W) { const w = 3 + Math.floor(r() * 5), hgt = 4 + r() * 9; for (let k = 0; k < w && x + k < W; k++) spikes[x + k] = hgt * (1 - Math.abs(k - w / 2) / (w / 2)); x += w + Math.floor(r() * 2); }
    }
    const snowCol = L.kind === 'peaks' || L.kind === 'moor' ? [196, 210, 232] : L.snow ? [120, 136, 166] : [40, 52, 62];
    const shadowCol = L.kind === 'peaks' || L.kind === 'moor' ? [84, 100, 136] : [24, 32, 44];
    const base = L.col || (L.kind === 'forest' ? [14, 22, 26] : L.kind === 'city' ? [12, 15, 22] : [70, 86, 118]);
    const n2 = wave(L.seed + 5, W, [[60, 1], [97, 0.6], [151, 0.4]]);
    const vn = vnoise(L.seed + 9, W);
    for (let x = 0; x < W; x++) {
      const h = hs[x] + spikes[x];
      const top = H - h;
      const slope = (hs[(x + 1) % W] - hs[(x + W - 1) % W]) * 0.5;
      const lit = G.clamp(0.5 + slope * 0.35, 0, 1);
      const streak = n2(x);
      for (let y = Math.max(0, Math.floor(top)); y < H; y++) {
        const i = (y * W + x) * 4;
        const depth = (y - top) / Math.max(1, h);            // 0 at the ridge, 1 at the bottom
        let col;
        if (L.kind === 'peaks' || L.kind === 'moor') {
          // snow lit from the moon side, rock showing through on steep, noisy patches
          const nn = vn(x + y * 0.35 * Math.sign(slope || 1), y, 26) * 0.65 + vn(x, y, 9) * 0.35;
          col = mix(shadowCol, snowCol, G.clamp(lit + (nn - 0.5) * 0.35, 0, 1));
          const rock = (nn - 0.62) * 3 + Math.min(1, Math.abs(slope) * 0.6) - 0.5;
          if (rock > 0 && depth > 0.04 && depth < 0.65) col = mix(col, [54, 62, 80], Math.min(0.75, rock));
          if (depth > 0.55 && L.kind === 'peaks') col = mix(col, [26, 34, 44], G.smooth((depth - 0.55) / 0.3) * 0.85);     // forest at the foot
        } else if (forest) {
          col = depth < 0.04 && spikes[x] > 0 ? [18, 26, 28] : mix(base, mix(base, snowCol, 0.5), (Math.sin(x * 0.07 + y * 0.11) > 0.85 ? 0.6 : 0) + lit * 0.12);
        } else col = mix(base, snowCol, lit * 0.5 + 0.2);
        // haze towards the bottom
        const hz = G.smooth((depth - 0.05) / 0.8) * (which === 'far' ? 0.95 : 0.7);
        col = mix(col, fog, hz);
        // a soft edge on the ridge
        const a = Math.min(1, (y - top) + 1);
        d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255 * a;
      }
    }
    c.putImageData(img, 0, 0);
    // lights: villages and farms on the lower slopes, a city's windows
    const nL = L.lights || 0;
    const warm = ['rgba(255,205,130,', 'rgba(255,190,110,', 'rgba(255,230,180,', 'rgba(210,225,255,'];
    for (let k = 0; k < nL; k++) {
      const x = r() * W;
      const top = H - hs[Math.floor(x) % W];
      const y = top + (H - top) * (L.kind === 'city' ? 0.15 + r() * 0.8 : 0.35 + Math.pow(r(), 0.7) * 0.6);
      const b = 0.5 + r() * 0.5;
      const col = warm[Math.floor(r() * warm.length)];
      const g = c.createRadialGradient(x, y, 0, x, y, 5);
      g.addColorStop(0, col + (0.5 * b) + ')'); g.addColorStop(1, col + '0)');
      c.fillStyle = g; c.fillRect(x - 5, y - 5, 10, 10);
      c.fillStyle = col + b + ')'; c.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
    }
    if (L.kind === 'city') {
      // building silhouettes with windows standing on the ridge
      for (let k = 0; k < 120; k++) {
        const x = r() * W, bw = 10 + r() * 34, bh = 14 + r() * 70 * (r() < 0.1 ? 2.5 : 1);
        const gy = H - hs[Math.floor(x) % W] + 20;
        c.fillStyle = 'rgb(12,15,22)'; c.fillRect(x, gy - bh, bw, bh + 40);
        for (let wy = gy - bh + 4; wy < gy + 10; wy += 7) for (let wx = x + 3; wx < x + bw - 3; wx += 6) if (r() < 0.32) { c.fillStyle = warm[Math.floor(r() * 3)] + (0.55 + r() * 0.45) + ')'; c.fillRect(wx, wy, 3, 3); }
        if (bh > 120 && r() < 0.5) { c.fillStyle = 'rgba(255,40,40,0.9)'; c.fillRect(x + bw / 2 - 1, gy - bh - 3, 3, 3); }
      }
    }
    return cv;
  };

  // ---------------- the aurora (live) ----------------
  const AW = 192, AH = 48;
  A.auroraSize = [AW, AH];
  const SIN = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) SIN[i] = Math.sin((i / 1024) * TAU);
  const sn = (x) => SIN[((Math.floor(x * 162.97) % 1024) + 1024) % 1024];
  A.auroraBuf = new Uint8Array(AW * AH * 4);
  A.paintAurora = function (t, strength) {
    const d = A.auroraBuf;
    d.fill(0);
    const bands = [[0.62, 0.9, 0.5, 1.0], [0.42, 0.6, 1.3, 0.7], [0.3, 0.4, 2.1, 0.45]];
    for (let x = 0; x < AW; x++) {
      const u = x / AW;
      for (const [yb, amp, ph, str] of bands) {
        const cy = (yb + 0.12 * sn(u * 2 + t * 0.05 + ph) + 0.05 * sn(u * 5 - t * 0.09 + ph * 2)) * AH;
        let inten = 0.55 + 0.45 * sn(u * 3 - t * 0.07 + ph);
        inten *= 0.6 + 0.4 * sn(u * 23 + t * 0.6 + sn(u * 4 + t * 0.1) * 3);    // rays
        inten = Math.max(0, inten) * str * strength;
        if (inten < 0.02) continue;
        const len = 9 + 7 * amp * (0.5 + 0.5 * sn(u * 7 + t * 0.2));
        for (let y = 0; y < AH; y++) {
          let v;
          if (y > cy) { const dd = y - cy; v = Math.exp(-dd * dd * 0.35); }
          else v = Math.exp(-(cy - y) / len);
          v *= inten;
          if (v < 0.01) continue;
          const up = G.clamp((cy - y) / (len * 2.2), 0, 1);
          const i = (y * AW + x) * 4;
          d[i] = Math.min(255, d[i] + (40 + up * 150) * v);
          d[i + 1] = Math.min(255, d[i + 1] + (255 - up * 170) * v);
          d[i + 2] = Math.min(255, d[i + 2] + (130 + up * 90) * v);
          d[i + 3] = 0;
        }
      }
    }
    return d;
  };
})();
