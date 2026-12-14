'use strict';
/* CURLING TEXTURES — painted once with Canvas 2D: the spectators (sitting on benches wrapped in blankets with mugs
   and thermoses, standing in long coats; calm in the left half, cheering in the right half, the layout the engine's
   crowd shader expects), the signs (banners with nods to the other doors, the club sign) and the live scoreboard. */
(function () {
  const G = window.G;
  const T = (G.CTEX = G.CTEX || {});
  const FAMILY = "system-ui, Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
  T.CROWD_COLS = 8; T.CROWD_ROWS = 4; T.SIT_ROWS = 2;

  T.crowd = function () {
    const CW = 64, CH = 128, W = CW * T.CROWD_COLS * 2, H = CH * T.CROWD_ROWS;
    const [c, x] = G.makeCanvas(W, H);
    const r = G.RNG(2026);
    const coats = ['#7a1f2a', '#1d3f7a', '#2f5a3a', '#3a3a44', '#8a5a2a', '#5a2a6a', '#c8a060', '#203048', '#6a3020', '#405a70'];
    const hats = ['#d22', '#fff', '#13306e', '#e8c020', '#1b7a3a', '#c8202c', '#222', '#f080a0', '#e06020'];
    const skins = ['#f1c9a8', '#e8b48e', '#d69c74', '#f6d7bf', '#c98b62'];
    const plaids = [['#8a1a1a', '#2a2a2a'], ['#1a3a6a', '#d8d0b0'], ['#2a5a2a', '#c83a2a'], ['#6a4a2a', '#e0c080'], ['#3a2a5a', '#c0a0d0']];
    const plaid = (x2, X, Y, w, h, p) => {
      x2.fillStyle = p[0]; x2.fillRect(X, Y, w, h);
      x2.fillStyle = p[1]; x2.globalAlpha = 0.55;
      for (let k = 2; k < w; k += 7) x2.fillRect(X + k, Y, 2, h);
      for (let k = 3; k < h; k += 7) x2.fillRect(X, Y + k, w, 2);
      x2.globalAlpha = 1;
    };
    for (let i = 0; i < T.CROWD_COLS * T.CROWD_ROWS; i++) {
      const col = i % T.CROWD_COLS, row = Math.floor(i / T.CROWD_COLS);
      const sit = row < T.SIT_ROWS;
      const coat = coats[Math.floor(r() * coats.length)], hat = hats[Math.floor(r() * hats.length)], skin = skins[Math.floor(r() * skins.length)];
      const pl = plaids[Math.floor(r() * plaids.length)], scarf = hats[Math.floor(r() * hats.length)];
      const prop = r(), small = r() < 0.15 ? 0.84 : 1, big = 0.92 + r() * 0.16, pom = r() < 0.6;
      for (let half = 0; half < 2; half++) {
        const ox = (col + half * T.CROWD_COLS) * CW, oy = row * CH;
        const up = half === 1;
        x.save(); x.translate(ox + CW / 2, oy + CH); x.scale(big * small, small);
        if (sit) {
          // sitting: the bench edge at y -30; knees forward, a blanket over the lap and legs
          x.fillStyle = '#1a1a20'; x.fillRect(-12, -30, 9, 30); x.fillRect(3, -30, 9, 30);   // shins
          x.fillStyle = '#3a2a1a'; x.fillRect(-14, -4, 12, 4); x.fillRect(2, -4, 12, 4);    // boots
          x.fillStyle = coat; x.beginPath(); x.moveTo(-17, -36); x.lineTo(17, -36); x.lineTo(15, -80); x.quadraticCurveTo(0, -88, -15, -80); x.closePath(); x.fill();
          plaid(x, -21, -46, 42, 22, pl);                                                   // the blanket on the lap
          if (r() < 0.5) { plaid(x, -19, -82, 38, 34, pl); }                                // ... or around the shoulders too
        } else {
          x.fillStyle = '#20232c'; x.fillRect(-11, -40, 9, 40); x.fillRect(2, -40, 9, 40);
          x.fillStyle = '#2a1a10'; x.fillRect(-13, -5, 12, 5); x.fillRect(1, -5, 12, 5);
          x.fillStyle = coat; x.beginPath(); x.moveTo(-17, -34); x.lineTo(17, -34); x.lineTo(15, -86); x.quadraticCurveTo(0, -94, -15, -86); x.closePath(); x.fill();
          x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(-1, -86, 2, 52);
        }
        const top = sit ? -80 : -86;
        x.fillStyle = scarf; x.fillRect(-10, top - 4, 20, 7);
        // arms
        x.fillStyle = coat;
        if (up) {
          x.save(); x.translate(-13, top + 2); x.rotate(-2.55 + (i % 5) * 0.08); x.fillRect(-4, 0, 8, 30); x.restore();
          x.save(); x.translate(13, top + 2); x.rotate(2.55 - (i % 3) * 0.1); x.fillRect(-4, 0, 8, 30); x.restore();
          x.fillStyle = '#e0d0c0'; x.beginPath(); x.arc(-26, top - 24, 4, 0, Math.PI * 2); x.arc(26, top - 24, 4, 0, Math.PI * 2); x.fill();
        } else if (prop < 0.45) {
          // holding a steaming mug with both hands
          x.fillRect(-18, top + 2, 7, 26); x.fillRect(11, top + 2, 7, 26);
          x.fillStyle = ['#f4f0e8', '#c83a2a', '#2a5aa0'][i % 3]; x.fillRect(-6, top + 16, 12, 12);
          x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(-3, top + 4, 2, 9); x.fillRect(2, top + 1, 2, 10);
        } else if (prop < 0.6) {
          // a thermos
          x.fillRect(-18, top + 2, 7, 28); x.fillRect(11, top + 2, 7, 22);
          x.fillStyle = '#8a9aa8'; x.fillRect(12, top + 14, 8, 22); x.fillStyle = '#2a2a30'; x.fillRect(12, top + 12, 8, 4);
        } else {
          x.fillRect(-19, top + 2, 7, 30); x.fillRect(12, top + 2, 7, 30);
        }
        // head with a knitted hat (pompom), maybe earflaps
        x.fillStyle = skin; x.beginPath(); x.arc(0, top - 12, 10, 0, Math.PI * 2); x.fill();
        x.fillStyle = hat; x.beginPath(); x.arc(0, top - 16, 10.5, Math.PI, 0); x.fill(); x.fillRect(-11, top - 17, 22, 4);
        x.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = -9; k < 10; k += 4) x.fillRect(k, top - 22, 2, 2);
        if (pom) { x.fillStyle = r() < 0.5 ? '#fff' : hat; x.beginPath(); x.arc(0, top - 28, 4.5, 0, Math.PI * 2); x.fill(); }
        // breath in the cold (a faint puff)
        if (!up && i % 4 === 0) { x.fillStyle = 'rgba(230,240,255,0.25)'; x.beginPath(); x.arc(12, top - 10, 5, 0, Math.PI * 2); x.arc(18, top - 13, 4, 0, Math.PI * 2); x.fill(); }
        x.restore();
      }
    }
    return c;
  };

  // signs: banners (512 x 96) and the club sign
  T.frames = {};
  T.ADS = 6;
  T.signs = function () {
    const W = 1024, H = 512;
    const [c, x] = G.makeCanvas(W, H);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    const F = T.frames;
    let cx = 0, cy = 0, rowH = 0;
    const slot = (w, h) => { if (cx + w > W) { cx = 0; cy += rowH + 2; rowH = 0; } const s = { x: cx, y: cy, w, h }; cx += w + 2; rowH = Math.max(rowH, h); return s; };
    const frame = (name, s) => { F[name] = { u0: (s.x + 0.5) / W, v0: (s.y + 0.5) / H, u1: (s.x + s.w - 0.5) / W, v1: (s.y + s.h - 0.5) / H }; };
    const text = (s, str, col, bg, size, o) => {
      o = o || {};
      x.fillStyle = bg; x.fillRect(s.x, s.y, s.w, s.h);
      if (o.stripe) { x.fillStyle = o.stripe; x.fillRect(s.x, s.y + s.h * 0.84, s.w, s.h * 0.16); x.fillRect(s.x, s.y, s.w, s.h * 0.06); }
      x.font = `${o.w || 900} ${size}px ${FAMILY}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      let fs = size; while (x.measureText(str).width > s.w * 0.88 && fs > 8) { fs -= 2; x.font = `${o.w || 900} ${fs}px ${FAMILY}`; }
      x.fillStyle = col; x.fillText(str, s.x + s.w / 2, s.y + s.h * (o.y || 0.47));
    };
    const ads = [
      ['MØRKETID IMPERIAL STOUT', '#f0d9a0', '#1a0f08', '#a2742a'], ['FROSTHEIM CURLINGKLUBB', '#ffffff', '#13306e', '#c8202c'], ['NORDLYS PINBALL', '#9ff7c8', '#0c1d3a', '#2456b0'],
      ['VARM KAKAO  20,-', '#3a1a08', '#f6e2b8', '#c8202c'], ['KJELKENATT', '#ffffff', '#1f6e4b', '#ffd36a'], ['HEIMOVER', '#ffffff', '#7a2a1c', '#ffb35a'],
    ];
    T.ADS = ads.length;
    ads.forEach((a, i) => { const s = slot(510, 92); text(s, a[0], a[1], a[2], 50, { stripe: a[3] }); frame('ad' + i, s); });
    // the club sign: carved wood
    const s = slot(512, 64);
    x.fillStyle = '#5a3418'; x.fillRect(s.x, s.y, s.w, s.h);
    x.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 6; k++) x.fillRect(s.x, s.y + 8 + k * 10, s.w, 1);
    x.strokeStyle = '#e8d8b0'; x.lineWidth = 3; x.strokeRect(s.x + 5, s.y + 5, s.w - 10, s.h - 10);
    x.font = `800 30px Georgia, 'Times New Roman', serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f2e6c8';
    x.fillText('FROSTHEIM CURLINGKLUBB', s.x + s.w / 2, s.y + s.h / 2 + 1);
    frame('club', s);
    return c;
  };

  // the scoreboard (a live texture): team names, the ends, totals, the hammer
  T.board = null;
  T.drawBoard = function (m, names) {
    const W = 512, H = 256;
    if (!T.board) T.board = G.makeCanvas(W, H);
    const [c, x] = T.board;
    x.fillStyle = '#0e1620'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#e8d8b0'; x.lineWidth = 4; x.strokeRect(4, 4, W - 8, H - 8);
    x.font = `900 26px ${FAMILY}`; x.textBaseline = 'middle';
    const ends = m ? m.ends : 6;
    const cw = Math.min(42, (W - 210) / ends);
    x.textAlign = 'center'; x.fillStyle = '#a8b8c8';
    for (let e = 0; e < ends; e++) x.fillText(String(e + 1), 150 + cw * (e + 0.5), 40);
    x.fillText('∑', W - 32, 40);
    const rows = [['#e0382c', names ? names[0] : 'RØD'], ['#f2c21a', names ? names[1] : 'GUL']];
    rows.forEach(([col, nm], t) => {
      const y = 100 + t * 80;
      x.fillStyle = col; x.fillRect(16, y - 26, 16, 52);
      x.textAlign = 'left'; x.fillStyle = '#ffffff'; x.font = `900 30px ${FAMILY}`; x.fillText(nm.slice(0, 6), 40, y);
      x.font = `900 30px ${FAMILY}`; x.textAlign = 'center';
      if (m) for (let e = 0; e < m.endPts.length && e < ends; e++) { const p = m.endPts[e][t]; x.fillStyle = p ? '#ffe9a8' : '#5a6878'; x.fillText(p ? String(p) : '0', 150 + cw * (e + 0.5), y); }
      x.fillStyle = '#ffffff'; x.font = `900 38px ${FAMILY}`; x.fillText(String(m ? m.score[t] : 0), W - 32, y);
      if (m && !m.over && m.hammer === t) { x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(136, y - 18, 6, 0, Math.PI * 2); x.fill(); }
    });
    return c;
  };
})();
