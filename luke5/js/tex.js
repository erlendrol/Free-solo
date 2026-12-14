'use strict';
/* TEXTURES — painted once at start with Canvas 2D: tileable noise (snow detail, beam haze, aurora rays), the crowd
   atlas (32 fans, calm and cheering), the signs atlas (banners, distance boards, hill signs) and the moon. */
(function () {
  const G = window.G;
  const T = (G.TEX = {});
  const FAMILY = "system-ui, Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

  // ---------- tileable value noise, a different pattern per channel ----------
  T.noise = function (n) {
    n = n || 256;
    const [c, x] = G.makeCanvas(n, n);
    const img = x.createImageData(n, n), d = img.data;
    const chan = (seed, octs) => {
      const r = G.RNG(seed), out = new Float32Array(n * n);
      let amp = 1, tot = 0;
      for (const per of octs) {
        const g = new Float32Array(per * per);
        for (let i = 0; i < g.length; i++) g[i] = r();
        for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) {
          const fx = xx / n * per, fy = y / n * per, ix = Math.floor(fx), iy = Math.floor(fy), tx = G.smooth(fx - ix), ty = G.smooth(fy - iy);
          const a = g[(iy % per) * per + ix % per], b = g[(iy % per) * per + (ix + 1) % per], cc = g[((iy + 1) % per) * per + ix % per], dd = g[((iy + 1) % per) * per + (ix + 1) % per];
          out[y * n + xx] += (G.lerp(G.lerp(a, b, tx), G.lerp(cc, dd, tx), ty)) * amp;
        }
        tot += amp; amp *= 0.55;
      }
      for (let i = 0; i < out.length; i++) out[i] /= tot;
      return out;
    };
    const R = chan(11, [4, 8, 16, 32]), Gc = chan(23, [8, 16, 32, 64]), B = chan(37, [16, 32, 64, 128]), A = chan(51, [2, 4, 8]);
    for (let i = 0; i < n * n; i++) { d[i * 4] = R[i] * 255; d[i * 4 + 1] = Gc[i] * 255; d[i * 4 + 2] = B[i] * 255; d[i * 4 + 3] = A[i] * 255; }
    x.putImageData(img, 0, 0);
    return c;
  };

  // ---------- the crowd: 8 x 4 fans per half, left half calm, right half cheering (arms up) ----------
  T.CROWD_COLS = 8; T.CROWD_ROWS = 4;
  T.crowd = function () {
    const CW = 64, CH = 128, W = CW * T.CROWD_COLS * 2, H = CH * T.CROWD_ROWS;
    const [c, x] = G.makeCanvas(W, H);
    const r = G.RNG(1994);
    const jackets = ['#c8202c', '#1d4fb8', '#f2f2f2', '#1b1b22', '#e8a21a', '#2a8a4a', '#7a1f8a', '#d85a1a', '#13306e', '#b81d5a', '#3d6e9e', '#efe2c4'];
    const hats = ['#d22', '#fff', '#13306e', '#e8c020', '#1b7a3a', '#c8202c', '#222', '#f080a0'];
    const skins = ['#f1c9a8', '#e8b48e', '#d69c74', '#f6d7bf', '#c98b62'];
    const flags = [['#ba0c2f', '#fff', '#00205b'], ['#006aa7', '#fecc00', '#006aa7'], ['#fff', '#002f6c', '#002f6c'], ['#c8102e', '#fff', '#c8102e'], ['#003897', '#fff', '#d72828']];
    for (let i = 0; i < T.CROWD_COLS * T.CROWD_ROWS; i++) {
      const col = i % T.CROWD_COLS, row = Math.floor(i / T.CROWD_COLS);
      const jacket = jackets[Math.floor(r() * jackets.length)], hat = hats[Math.floor(r() * hats.length)], skin = skins[Math.floor(r() * skins.length)];
      const kind = r();   // < 0.22 flag, < 0.32 cowbell, < 0.42 sign
      const fl = flags[Math.floor(r() * flags.length)];
      const scarf = hats[Math.floor(r() * hats.length)];
      const big = 0.9 + r() * 0.2, kid = r() < 0.12 ? 0.82 : 1;
      const band = r() < 0.5 || i % 3 === 0, pom = r() < 0.5 ? '#fff' : hat;
      for (let half = 0; half < 2; half++) {
        const ox = (col + half * T.CROWD_COLS) * CW, oy = row * CH;
        x.save(); x.translate(ox + CW / 2, oy + CH); x.scale(big * kid, kid);
        const up = half === 1;
        // legs/body (seen from the front, simple shapes; read at a distance)
        x.fillStyle = '#20232c'; x.fillRect(-11, -40, 9, 40); x.fillRect(2, -40, 9, 40);
        x.fillStyle = jacket;
        x.beginPath(); x.moveTo(-16, -40); x.lineTo(16, -40); x.lineTo(14, -84); x.quadraticCurveTo(0, -92, -14, -84); x.closePath(); x.fill();
        // a lusekofte-ish band
        if (band) { x.fillStyle = 'rgba(255,255,255,0.75)'; for (let k = -14; k < 14; k += 5) x.fillRect(k, -78, 3, 3); x.fillRect(-14, -74, 28, 2); }
        x.fillStyle = scarf; x.fillRect(-10, -88, 20, 6);
        // arms
        x.fillStyle = jacket;
        if (up) { x.save(); x.translate(-13, -82); x.rotate(-2.6 + (i % 5) * 0.08); x.fillRect(-4, 0, 8, 30); x.restore(); x.save(); x.translate(13, -82); x.rotate(2.6 - (i % 3) * 0.1); x.fillRect(-4, 0, 8, 30); x.restore(); }
        else { x.fillRect(-21, -82, 7, 34); x.fillRect(14, -82, 7, 34); }
        // head + hat with pompom
        x.fillStyle = skin; x.beginPath(); x.arc(0, -97, 10, 0, Math.PI * 2); x.fill();
        x.fillStyle = hat; x.beginPath(); x.arc(0, -101, 10.5, Math.PI, 0); x.fill(); x.fillRect(-11, -102, 22, 4);
        x.fillStyle = '#fff'; x.fillRect(-11, -99, 22, 2);
        x.beginPath(); x.arc(0, -113, 4, 0, Math.PI * 2); x.fillStyle = pom; x.fill();
        // props
        if (kind < 0.22) {
          const hx = up ? 22 : 20, hy = up ? -118 : -60;
          x.fillStyle = '#ddd'; x.fillRect(hx - 1, hy, 2, up ? 36 : 30);
          x.fillStyle = fl[0]; x.fillRect(hx, hy, 26, 17);
          x.fillStyle = fl[1]; x.fillRect(hx + 7, hy, 6, 17); x.fillRect(hx, hy + 6, 26, 5);
          x.fillStyle = fl[2]; x.fillRect(hx + 8.5, hy, 3, 17); x.fillRect(hx, hy + 7.5, 26, 2);
        } else if (kind < 0.32) {
          x.fillStyle = '#c9a23a'; const by = up ? -122 : -56;
          x.beginPath(); x.moveTo(16, by); x.lineTo(28, by); x.lineTo(30, by + 14); x.lineTo(14, by + 14); x.closePath(); x.fill();
        } else if (kind < 0.4 && up) {
          x.fillStyle = '#fff'; x.fillRect(-24, -132, 48, 20); x.fillStyle = ['#c8202c', '#1d4fb8', '#1b7a3a'][i % 3];
          x.font = `900 13px ${FAMILY}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(['HEIA!', 'HOPP!', 'JA!'][i % 3], 0, -122);
        }
        x.restore();
      }
    }
    return c;
  };

  // ---------- signs atlas: banners and boards (frames in G.TEX.frames, uv 0..1) ----------
  T.frames = {};
  T.signs = function (hills) {
    const W = 2048, H = 1024;
    const [c, x] = G.makeCanvas(W, H);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    const F = T.frames;
    let cx = 0, cy = 0, rowH = 0;
    const slot = (w, h) => { if (cx + w > W) { cx = 0; cy += rowH + 2; rowH = 0; } const s = { x: cx, y: cy, w, h }; cx += w + 2; rowH = Math.max(rowH, h); return s; };
    const frame = (name, s) => { F[name] = { u0: s.x / W, v0: s.y / H, u1: (s.x + s.w) / W, v1: (s.y + s.h) / H }; };
    const text = (s, str, col, bg, size, weight, opts) => {
      opts = opts || {};
      x.fillStyle = bg; x.fillRect(s.x, s.y, s.w, s.h);
      if (opts.stripe) { x.fillStyle = opts.stripe; x.fillRect(s.x, s.y + s.h - s.h * 0.14, s.w, s.h * 0.14); x.fillRect(s.x, s.y, s.w, s.h * 0.06); }
      x.font = `${weight || 900} ${size}px ${FAMILY}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      let fs = size; while (x.measureText(str).width > s.w * 0.9 && fs > 8) { fs -= 2; x.font = `${weight || 900} ${fs}px ${FAMILY}`; }
      if ('letterSpacing' in x) x.letterSpacing = (opts.sp || 2) + 'px';
      x.fillStyle = col; x.fillText(str, s.x + s.w / 2, s.y + s.h * (opts.y || 0.5));
      if ('letterSpacing' in x) x.letterSpacing = '0px';
    };
    // banners (512 x 64): nods to the other doors and a few made-up local businesses
    const ads = [
      ['MØRKETID IMPERIAL STOUT', '#f0d9a0', '#1a0f08', '#a2742a'], ['HEIMOVER', '#ffffff', '#7a2a1c', '#ffb35a'], ['NORDLYS PINBALL', '#9ff7c8', '#0c1d3a', '#2456b0'],
      ['KJELKENATT', '#ffffff', '#1f6e4b', '#ffd36a'], ["BOXING DAY '91", '#ffffff', '#b3262f', '#ffffff'], ['FROSTHEIM SPAREBANK', '#ffffff', '#13306e', '#c8202c'],
      ['FROSTLEKENE', '#ffffff', '#0b1430', '#56c8ff'], ['VARM KAKAO  20,-', '#3a1a08', '#f6e2b8', '#c8202c'],
    ];
    ads.forEach((a, i) => { const s = slot(512, 64); text(s, a[0], a[1], a[2], 40, 900, { stripe: a[3] }); frame('ad' + i, s); });
    T.ADS = ads.length;
    // distance boards (blue) for every 5 m from 30 to 270
    for (let d = 30; d <= 270; d += 5) {
      const s = slot(96, 48);
      text(s, String(d), d % 10 ? '#dfe8ff' : '#ffffff', '#123a8c', d % 10 ? 30 : 36, 900, { stripe: '#fff', sp: 0 });
      frame('d' + d, s);
    }
    // K and HS boards per hill, the hill name
    for (const h of hills) {
      let s = slot(128, 48); text(s, 'K ' + h.K, '#ffffff', '#c8202c', 32, 900, { sp: 1 }); frame('K' + h.id, s);
      s = slot(128, 48); text(s, 'HS ' + h.HS, '#ffffff', '#0b2d7a', 30, 900, { sp: 1 }); frame('HS' + h.id, s);
      s = slot(512, 80); text(s, h.name + '  HS ' + h.HS, '#ffffff', '#0b1430', 44, 900, { stripe: '#56c8ff' }); frame('name' + h.id, s);
    }
    let s = slot(256, 64); text(s, 'DOMMERE', '#ffffff', '#0b1430', 34, 900, { stripe: '#ffd36a' }); frame('judges', s);
    s = slot(256, 64); text(s, 'START', '#ffffff', '#1b7a3a', 40, 900, {}); frame('start', s);
    s = slot(384, 64); text(s, 'GOD JUL', '#ffd36a', '#7a1020', 44, 900, { stripe: '#ffd36a' }); frame('jul', s);
    // flags for poles (nordic crosses and plain colours)
    const fl = [['#ba0c2f', '#fff', '#00205b'], ['#006aa7', '#fecc00', '#006aa7'], ['#fff', '#002f6c', '#002f6c'], ['#c8102e', '#fff', '#c8102e'], ['#0b1430', '#56c8ff', '#fff'], ['#1b7a3a', '#fff', '#c8202c']];
    fl.forEach((f, i) => {
      const s2 = slot(96, 64);
      x.fillStyle = f[0]; x.fillRect(s2.x, s2.y, s2.w, s2.h);
      x.fillStyle = f[1]; x.fillRect(s2.x + 26, s2.y, 18, s2.h); x.fillRect(s2.x, s2.y + 23, s2.w, 18);
      x.fillStyle = f[2]; x.fillRect(s2.x + 30, s2.y, 10, s2.h); x.fillRect(s2.x, s2.y + 27, s2.w, 10);
      frame('flag' + i, s2);
    });
    T.FLAGS = fl.length;
    // a white square (plain lit quads)
    s = slot(16, 16); x.fillStyle = '#fff'; x.fillRect(s.x, s.y, 16, 16); frame('white', { x: s.x + 4, y: s.y + 4, w: 8, h: 8 });
    return c;
  };

  // ---------- the moon ----------
  T.moon = function () {
    const n = 128, [c, x] = G.makeCanvas(n, n);
    const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, '#fbfbf2'); g.addColorStop(0.9, '#e8e6da'); g.addColorStop(1, '#d8d6cc');
    x.fillStyle = g; x.beginPath(); x.arc(n / 2, n / 2, n / 2 - 1, 0, Math.PI * 2); x.fill();
    const r = G.RNG(7);
    for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(150,150,140,${0.12 + r() * 0.2})`; x.beginPath(); x.arc(n * (0.25 + r() * 0.5), n * (0.25 + r() * 0.5), n * (0.04 + r() * 0.12), 0, Math.PI * 2); x.fill(); }
    return c;
  };
})();
