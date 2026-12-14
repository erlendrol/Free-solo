'use strict';
/* SKISKYTING — TV graphics on the 2D canvas (original styling shared with the rest of FROSTLEKENE: dark navy
   plates with a skewed edge, an ice-blue accent, gold for highlights). Plain rectangles, skewed quads and text only.
   The bug and clock, the athlete's vitals (heart + ECG, reserve, effort and the stroke-rhythm cue), the lap profile
   with the rivals around you, lower thirds (splits, the range, penalty loops), name tags, the range graphics (five
   targets, wind, breath, lane), the target analysis after a stage, the results board, and the big screen picture. */
(function () {
  const G = window.G;
  const BI = G.BI;
  const UI = G.ui;
  const NAVY = 'rgba(8,14,38,0.86)', NAVY2 = 'rgba(14,24,62,0.92)', ICE = '#56c8ff', GOLD = '#ffd36a', GREEN = '#46f08a', RED = '#ff4d4d', WHITE = '#ffffff', DIM = '#a9b8e0', AMBER = '#ffb347';
  const H = (BI.H = {
    NAVY, NAVY2, ICE, GOLD, GREEN, RED, WHITE, DIM,
    plate(ctx, x, y, w, h, o) {
      o = o || {};
      const sk = h * 0.28;
      ctx.fillStyle = o.fill || NAVY;
      ctx.beginPath(); ctx.moveTo(x + sk, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - sk, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
      if (o.accent !== false) { ctx.fillStyle = o.accent || ICE; ctx.beginPath(); ctx.moveTo(x + sk, y); ctx.lineTo(x + sk + h * 0.12, y); ctx.lineTo(x + h * 0.12, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill(); }
    },
    t(ctx, s, x, y, size, o) { o = o || {}; UI.text(ctx, s, x, y, { size, weight: o.w || 800, align: o.a || 'left', color: o.c || WHITE, shadow: o.sh === true, spacing: o.sp, alpha: o.alpha }); },
    flagRect(ctx, nat, x, y, w, h) {
      const f = BI.NATS[nat];
      if (!f) { ctx.fillStyle = '#334'; ctx.fillRect(x, y, w, h); return; }
      const c = (a) => `rgb(${a.map((v) => (v * 255) | 0).join(',')})`;
      ctx.fillStyle = c(f[0]); ctx.fillRect(x, y, w, h);
      ctx.fillStyle = c(f[1]); ctx.fillRect(x, y + h * 0.36, w, h * 0.3);
      ctx.fillStyle = c(f[2]); ctx.fillRect(x + w * 0.3, y, w * 0.14, h);
    },
    // ---------- top left: the bug ----------
    bug(ctx, title, sub) {
      const u = G.u, x = G.safe.l + 10 * u, y = G.safe.t + 8 * u;
      UI.text(ctx, 'FROSTLEKENE', x + 2 * u, y + 8 * u, { size: 10.5 * u, weight: 900, color: ICE, spacing: 2, shadow: false });
      const w = Math.max(UI.measure(ctx, title, 14 * u, 900) + 30 * u, 140 * u);
      H.plate(ctx, x, y + 16 * u, w, 25 * u);
      H.t(ctx, title, x + 14 * u, y + 28.5 * u, 14 * u, { w: 900 });
      if (sub) H.t(ctx, sub, x + 6 * u, y + 52 * u, 11.5 * u, { c: DIM, w: 800, sh: true });
    },
    // ---------- top right: the race clock (left of the round buttons) ----------
    clock(ctx, time, sub, right) {
      const u = G.u, w = 128 * u, h = 30 * u, x = right - w, y = G.safe.t + 10 * u;
      H.plate(ctx, x, y, w, h, { fill: NAVY2, accent: GOLD });
      ctx.font = UI.font(19 * u, 900);
      H.t(ctx, time, x + w - 14 * u, y + h / 2 + 1, 19 * u, { w: 900, a: 'right' });
      if (sub) H.t(ctx, sub, x + w - 8 * u, y + h + 11 * u, 11 * u, { a: 'right', c: DIM, sh: true });
    },
    // ---------- the vitals: heart + bpm + ECG, the reserve, the effort and the rhythm cue ----------
    vitals(ctx, o) {
      const u = G.u, x = G.safe.l + 10 * u, w = 214 * u, h = 64 * u, y = G.H - G.safe.b - h - 10 * u;
      H.plate(ctx, x, y, w, h, { fill: NAVY, accent: o.hr > 178 ? RED : o.hr > 160 ? AMBER : ICE });
      // heart (beats with the pulse)
      const hb = o.beat || 0, hs = (9 + hb * 2.5) * u, hx = x + 30 * u, hy = y + 22 * u;
      ctx.fillStyle = o.hr > 178 ? '#ff5a6e' : '#ff3d55';
      ctx.beginPath();
      ctx.moveTo(hx, hy + hs * 0.9);
      ctx.bezierCurveTo(hx - hs * 1.3, hy - hs * 0.1, hx - hs * 0.6, hy - hs * 1.1, hx, hy - hs * 0.4);
      ctx.bezierCurveTo(hx + hs * 0.6, hy - hs * 1.1, hx + hs * 1.3, hy - hs * 0.1, hx, hy + hs * 0.9);
      ctx.fill();
      H.t(ctx, String(Math.round(o.hr)), x + 46 * u, y + 21 * u, 21 * u, { w: 900 });
      H.t(ctx, KAL.t('PULS', 'BPM'), x + 47 * u + UI.measure(ctx, String(Math.round(o.hr)), 21 * u, 900), y + 25 * u, 9.5 * u, { c: DIM, w: 800 });
      // the ECG trace
      if (o.ecg) H.ecg(ctx, o.ecg, x + 112 * u, y + 8 * u, 92 * u, 26 * u);
      // the reserve
      const bx = x + 18 * u, by = y + 42 * u, bw = 120 * u, bh = 7 * u, wf = G.clamp(o.wf, 0, 1);
      H.t(ctx, KAL.t('OVERSKUDD', 'RESERVE'), bx, by - 5 * u, 9 * u, { c: DIM, w: 800 });
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = wf < 0.15 ? RED : wf < 0.35 ? AMBER : GREEN; ctx.fillRect(bx, by, bw * wf, bh);
      if (o.blown) H.t(ctx, KAL.t('STIV!', 'SPENT!'), bx + bw + 6 * u, by + 4 * u, 11 * u, { c: RED, w: 900 });
      // the effort chip
      const lab = o.mode === 'attack' ? KAL.t('ANGREP', 'ATTACK') : o.mode === 'cruise' ? KAL.t('FART', 'SPEED') : o.tuck ? KAL.t('HUKK', 'TUCK') : KAL.t('GLI', 'GLIDE');
      const col = o.mode === 'attack' ? RED : o.mode === 'cruise' ? GREEN : ICE;
      const cx = x + w - 62 * u, cy = y + 40 * u;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(cx, cy, 52 * u, 16 * u);
      ctx.fillStyle = col; ctx.fillRect(cx, cy, 3 * u, 16 * u);
      H.t(ctx, lab, cx + 28 * u, cy + 8.5 * u, 10.5 * u, { c: col, w: 900, a: 'center' });
      // the stroke rhythm: a ring that closes when the poles are ready (tap then = a perfect plant)
      if (o.cue != null) {
        const rx = x + w + 26 * u, ry = y + h / 2, rr = 18 * u;
        ctx.fillStyle = 'rgba(8,14,38,0.7)'; ctx.beginPath(); ctx.arc(rx, ry, rr + 5 * u, 0, Math.PI * 2); ctx.fill();
        const ph = o.cue, ready = ph > 0.86 && ph < 1.12;
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = ready ? GREEN : o.mode === 'attack' ? AMBER : 'rgba(170,200,255,0.6)';
        ctx.beginPath(); ctx.arc(rx, ry, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, ph)); ctx.stroke();
        if (o.flash > 0) { ctx.globalAlpha = Math.min(1, o.flash); ctx.fillStyle = o.flashCol || GREEN; ctx.beginPath(); ctx.arc(rx, ry, rr * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      }
    },
    ecg(ctx, E, x, y, w, h) {
      ctx.strokeStyle = 'rgba(120,255,170,0.85)'; ctx.lineWidth = 1.4 * G.u;
      ctx.beginPath();
      const n = E.length;
      for (let i = 0; i < n; i++) { const px = x + (i / (n - 1)) * w, py = y + h * 0.6 - E[i] * h * 0.55; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
    },
    // ---------- the lap profile with you and the rivals around you ----------
    profile(ctx, C, o) {
      // landscape: bottom right; narrow screens: a full-width strip above the vitals
      const u = G.u, narrow = G.W < 700 * u * 0.75 || G.portrait;
      const w = narrow ? G.W - G.safe.l - G.safe.r - 24 * u : Math.min(300 * u, G.W * 0.36), h = 46 * u;
      const x = G.W - G.safe.r - w - 12 * u, y = G.H - G.safe.b - h - 10 * u - (narrow ? 84 * u : 0);
      H.plate(ctx, x, y, w, h, { accent: false, fill: 'rgba(8,14,38,0.72)' });
      const pr = C.profile, L = C.lap.len;
      let ymin = 1e9, ymax = -1e9; for (const q of pr) { ymin = Math.min(ymin, q[1]); ymax = Math.max(ymax, q[1]); }
      const px = (s) => x + 14 * u + (s / L) * (w - 28 * u), py = (v) => y + h - 9 * u - ((v - ymin) / Math.max(1, ymax - ymin)) * (h - 22 * u);
      ctx.fillStyle = 'rgba(86,200,255,0.18)';
      ctx.beginPath(); ctx.moveTo(px(0), y + h - 6 * u);
      for (const q of pr) ctx.lineTo(px(q[0]), py(q[1]));
      ctx.lineTo(px(L), y + h - 6 * u); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(150,215,255,0.75)'; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); pr.forEach((q, i) => (i ? ctx.lineTo(px(q[0]), py(q[1])) : ctx.moveTo(px(q[0]), py(q[1])))); ctx.stroke();
      H.t(ctx, o.label || '', x + 16 * u, y + 9 * u, 9.5 * u, { c: DIM, w: 800 });
      if (o.rivals) for (const r of o.rivals) { const yy = py(C.lap.at(r.s).y); ctx.fillStyle = r.col || 'rgba(255,255,255,0.7)'; ctx.fillRect(px(r.s) - 2 * u, yy - 2 * u, 4 * u, 4 * u); }
      if (o.s != null) {
        const sx = px(o.s), sy = py(C.lap.at(o.s).y);
        ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(sx, sy, 4.5 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,211,106,0.35)'; ctx.fillRect(sx - 0.75 * u, y + 4 * u, 1.5 * u, h - 8 * u);
      }
      return { x, y, w, h };
    },
    // ---------- lower third ----------
    lower(ctx, o, a) {
      const u = G.u, w = Math.min(G.W - 40 * u, o.w || 430 * u), h = 40 * u;
      const x = (G.W - w) / 2, y = G.H - G.safe.b - (G.portrait ? 170 : 92) * u - h;
      ctx.globalAlpha = a;
      H.plate(ctx, x, y, w, h, { fill: NAVY2, accent: o.accent || ICE });
      if (o.tag) { const tw = UI.measure(ctx, o.tag, 11 * u, 900) + 20 * u; ctx.fillStyle = o.accent || ICE; ctx.fillRect(x + 22 * u, y - 15 * u, tw, 15 * u); H.t(ctx, o.tag, x + 32 * u, y - 7 * u, 11 * u, { w: 900, c: '#08102a' }); }
      if (o.nat) H.flagRect(ctx, o.nat, x + 22 * u, y + 12 * u, 24 * u, 16 * u);
      const tx = x + (o.nat ? 56 : 24) * u;
      const fs = UI.fitSize(ctx, o.text, 17 * u, w - (tx - x) - (o.right ? UI.measure(ctx, o.right, 17 * u, 900) + 40 * u : 20 * u), 900);
      H.t(ctx, o.text, tx, y + h / 2 + 1, fs, { w: 900 });
      if (o.right) H.t(ctx, o.right, x + w - 18 * u, y + h / 2 + 1, 17 * u, { w: 900, a: 'right', c: o.rightCol || GOLD });
      // the second line on a strip of its own: plain text was lost against the snow
      if (o.sub) {
        const sw = Math.min(w - 16 * u, UI.measure(ctx, o.sub, 11.5 * u, 800) + 36 * u);
        H.plate(ctx, x + 8 * u, y + h + 2 * u, sw, 20 * u, { accent: false });
        H.t(ctx, o.sub, x + 24 * u, y + h + 12.5 * u, UI.fitSize(ctx, o.sub, 11.5 * u, sw - 30 * u, 800), { c: DIM });
      }
      ctx.globalAlpha = 1;
    },
    // ---------- name tags over the athletes ----------
    tag(ctx, x, y, bib, name, nat, you, a) {
      const u = G.u;
      ctx.globalAlpha = a;
      const label = you ? BI.PLAYER.name : name;
      const tw = UI.measure(ctx, label, 10.5 * u, 900) + 34 * u;
      ctx.fillStyle = you ? 'rgba(120,80,0,0.85)' : 'rgba(8,14,38,0.78)'; ctx.fillRect(x - tw / 2, y - 16 * u, tw, 15 * u);
      ctx.fillStyle = you ? GOLD : '#ffffff'; ctx.fillRect(x - tw / 2, y - 16 * u, 18 * u, 15 * u);
      H.t(ctx, String(bib), x - tw / 2 + 9 * u, y - 8 * u, 9.5 * u, { w: 900, c: '#08102a', a: 'center' });
      H.t(ctx, label, x - tw / 2 + 22 * u, y - 8 * u, 10.5 * u, { w: 900, c: you ? GOLD : WHITE });
      ctx.globalAlpha = 1;
    },
    // ---------- the range ----------
    // five targets as TV shows them: black = left, white = hit, red ring = miss
    targets(ctx, hits, shots, x, y, r, cur) {
      for (let i = 0; i < 5; i++) {
        const cx = x + i * r * 2.6;
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(cx, y, r + 3, 0, Math.PI * 2); ctx.fill();
        const shot = shots[i];
        ctx.fillStyle = shot ? (shot.hit ? '#f4f6fa' : '#111318') : '#111318';
        ctx.beginPath(); ctx.arc(cx, y, r, 0, Math.PI * 2); ctx.fill();
        if (shot && !shot.hit) { ctx.strokeStyle = RED; ctx.lineWidth = Math.max(2, r * 0.22); ctx.beginPath(); ctx.arc(cx, y, r * 0.78, 0, Math.PI * 2); ctx.stroke(); }
        if (i === cur && !shot) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, y, r + 5, 0, Math.PI * 2); ctx.stroke(); }
      }
    },
    wind(ctx, w, x, y, s) {
      const u = G.u;
      H.plate(ctx, x, y, 142 * u, 30 * u, { accent: Math.abs(w) > 2.5 ? AMBER : ICE });
      // a little flag streaming with the wind
      const fx = x + 24 * u, fy = y + 7 * u, sp = Math.min(1, Math.abs(w) / 4), dir = w >= 0 ? 1 : -1;
      ctx.fillStyle = '#dfe8ff'; ctx.fillRect(fx - 1, fy, 2, 18 * u);
      ctx.fillStyle = '#ff6a4a';
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + dir * (8 + 10 * sp) * u, fy + (3 + (1 - sp) * 7) * u + Math.sin(G.time * (6 + sp * 8)) * 1.5 * u); ctx.lineTo(fx, fy + 8 * u); ctx.closePath(); ctx.fill();
      // arrow + speed
      const ax = x + 58 * u, ay = y + 15 * u, len = (6 + Math.min(12, Math.abs(w) * 3.5)) * u;
      ctx.fillStyle = WHITE;
      ctx.fillRect(Math.min(ax, ax + dir * len) , ay - 1.5 * u, len, 3 * u);
      ctx.beginPath(); ctx.moveTo(ax + dir * (len + 6 * u), ay); ctx.lineTo(ax + dir * len, ay - 5 * u); ctx.lineTo(ax + dir * len, ay + 5 * u); ctx.closePath(); ctx.fill();
      H.t(ctx, G.fmt1(Math.abs(w)) + ' m/s', x + 134 * u, ay + 1, 13 * u, { w: 900, a: 'right' });
    },
    // the breath: an arc around the sight ring (green -> amber -> red as the held breath runs out)
    breath(ctx, cx, cy, r, f, holding, warn) {
      const u = G.u;
      ctx.lineWidth = 4 * u;
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
      if (!holding) return;
      ctx.strokeStyle = f < 0.6 ? 'rgba(70,240,138,0.85)' : f < 0.85 ? 'rgba(255,179,71,0.9)' : 'rgba(255,77,77,0.95)';
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * (1 - Math.min(1, f))); ctx.stroke();
      if (warn) H.t(ctx, KAL.t('PUST!', 'BREATHE!'), cx, cy + r + 16 * u, 14 * u, { a: 'center', c: RED, w: 900, sh: true });
    },
    // the stage analysis: the target plate with the five impacts, times
    analysis(ctx, R, x, y, w, title) {
      const u = G.u, h = w * 0.42;
      H.plate(ctx, x, y - 26 * u, w * 0.62, 24 * u, { fill: NAVY2, accent: GOLD });
      H.t(ctx, title, x + 16 * u, y - 13.5 * u, 13 * u, { w: 900 });
      ctx.fillStyle = 'rgba(8,14,38,0.86)'; ctx.fillRect(x, y, w, h);
      const k = (w - 30 * u) / (BI.TGT.spacing * 4 + BI.TGT.rBlack * 2.6), cy = y + h * 0.5;
      const rHit = R.prone ? BI.TGT.rProne : BI.TGT.rStand;
      for (let i = 0; i < 5; i++) {
        const cx = x + w / 2 + (i - 2) * BI.TGT.spacing * k;
        ctx.fillStyle = '#e8ecf2'; ctx.fillRect(cx - BI.TGT.spacing * k * 0.5, cy - BI.TGT.rBlack * k * 1.4, BI.TGT.spacing * k, BI.TGT.rBlack * k * 2.8);
        ctx.fillStyle = '#121418'; ctx.beginPath(); ctx.arc(cx, cy, BI.TGT.rBlack * k, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, rHit * k, 0, Math.PI * 2); ctx.stroke();
        const s = R.shots[i];
        if (s) {
          ctx.fillStyle = s.hit ? GREEN : RED;
          ctx.beginPath(); ctx.arc(cx + s.x * k, cy + s.y * k, Math.max(2.5, 2.8 * k), 0, Math.PI * 2); ctx.fill();
          H.t(ctx, G.fmt1(s.t - (i ? R.shots[i - 1].t : R.setup)) + ' s', cx, y + h - 8 * u, 10 * u, { a: 'center', c: '#08102a', w: 800 });
        }
      }
      return h;
    },
    // ---------- the results board ----------
    board(ctx, rows, o) {
      const u = G.u;
      const w = Math.min(G.W - 24 * u, 640 * u), rh = 22 * u, n = rows.length;
      const x = (G.W - w) / 2, y0 = o.y;
      H.plate(ctx, x, y0, w * 0.7, 30 * u, { fill: NAVY2, accent: GOLD });
      H.t(ctx, o.title, x + 18 * u, y0 + 15.5 * u, 16 * u, { w: 900 });
      if (o.sub) H.t(ctx, o.sub, x + w - 6 * u, y0 + 15.5 * u, 11 * u, { a: 'right', c: DIM, sh: true });
      const top = y0 + 36 * u;
      ctx.fillStyle = 'rgba(8,14,38,0.82)'; ctx.fillRect(x, top, w, rh * n + 6 * u);
      const narrow = w < 470 * u;
      rows.forEach((r, i) => {
        const y = top + 3 * u + i * rh, me = r.A.player;
        if (me) { ctx.fillStyle = 'rgba(255,211,106,0.22)'; ctx.fillRect(x, y, w, rh); }
        else if (i % 2) { ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(x, y, w, rh); }
        const cy = y + rh / 2 + 1;
        H.t(ctx, r.gap ? '…' : String(r.rank), x + 26 * u, cy, 12.5 * u, { a: 'right', w: 900, c: r.rank <= 3 ? GOLD : WHITE });
        if (r.gap) return;
        H.flagRect(ctx, r.A.nat, x + 34 * u, y + 5 * u, 18 * u, 12 * u);
        const name = me ? BI.PLAYER.name : r.A.name;
        const nw = w - (narrow ? 190 : 250) * u;
        H.t(ctx, name, x + 58 * u, cy, UI.fitSize(ctx, name, 12.5 * u, nw, 800), { w: 800, c: me ? GOLD : WHITE });
        if (!narrow) H.t(ctx, r.A.nat, x + w - 196 * u, cy, 10.5 * u, { c: DIM, w: 800 });
        if (r.misses) H.t(ctx, r.misses.join('+'), x + w - 128 * u, cy, 12 * u, { a: 'center', c: (r.misses[0] + r.misses[1]) === 0 ? GREEN : WHITE, w: 900 });
        H.t(ctx, i === 0 || r.rank === 1 ? BI.fmtTime(r.time) : BI.fmtBehind(r.behind), x + w - 12 * u, cy, 12.5 * u, { a: 'right', w: 900, c: i === 0 ? WHITE : DIM });
      });
      return top + rh * n + 6 * u;
    },
    // ---------- hints (first time): a small card with the gestures ----------
    hint(ctx, lines, a, y, x0) {
      const u = G.u;
      ctx.globalAlpha = a;
      const fs = 13 * u, lh = 19 * u;
      let w = 0; for (const l of lines) w = Math.max(w, UI.measure(ctx, l[1], fs, 800) + UI.measure(ctx, l[0], fs, 900) + 26 * u);
      w = Math.min(G.W - 24 * u, w + 24 * u);
      const h = lines.length * lh + 16 * u, x = x0 != null ? x0 : (G.W - w) / 2;
      ctx.fillStyle = 'rgba(8,14,38,0.8)'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = ICE; ctx.fillRect(x, y, 3 * u, h);
      lines.forEach((l, i) => {
        const ly = y + 8 * u + lh * (i + 0.5);
        H.t(ctx, l[0], x + 14 * u, ly, fs, { w: 900, c: GOLD });
        H.t(ctx, l[1], x + 22 * u + UI.measure(ctx, l[0], fs, 900), ly, fs, { w: 800 });
      });
      ctx.globalAlpha = 1;
    },
    // ---------- the big screen in the stadium (part of the Norwegian arena: its words stay Norwegian) ----------
    paintScreen(x, o) {
      const W = 512, Hh = 288;
      x.fillStyle = '#050a1c'; x.fillRect(0, 0, W, Hh);
      x.fillStyle = '#0b1636'; x.fillRect(0, 0, W, 44);
      x.fillStyle = ICE; x.fillRect(0, 44, W, 3);
      x.font = `900 24px system-ui, Roboto, Arial, sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left';
      x.fillStyle = WHITE; x.fillText(o.title || 'FROSTLEKENE', 16, 23);
      x.textAlign = 'right'; x.fillStyle = GOLD; x.fillText(o.right || '', W - 16, 23);
      if (o.big) {
        x.textAlign = 'center'; x.fillStyle = o.bigCol || GOLD; x.font = `900 64px system-ui, Roboto, Arial, sans-serif`;
        x.fillText(o.big, W / 2, 140);
        if (o.bigSub) { x.font = `800 26px system-ui, Roboto, Arial, sans-serif`; x.fillStyle = WHITE; x.fillText(o.bigSub, W / 2, 205); }
        return;
      }
      const rows = o.rows || [];
      rows.slice(0, 6).forEach((r, i) => {
        const y = 70 + i * 36;
        if (r.A.player) { x.fillStyle = 'rgba(255,211,106,0.25)'; x.fillRect(0, y - 16, W, 32); }
        x.font = `900 22px system-ui, Roboto, Arial, sans-serif`;
        x.textAlign = 'right'; x.fillStyle = i < 3 ? GOLD : WHITE; x.fillText(String(r.rank), 40, y);
        x.textAlign = 'left'; x.fillStyle = WHITE; x.fillText(r.A.player ? 'DU' : r.A.name, 56, y);
        x.textAlign = 'right'; x.fillStyle = i ? DIM : WHITE; x.fillText(i ? BI.fmtBehind(r.behind) : BI.fmtTime(r.time), W - 16, y);
      });
    },
  });
})();
