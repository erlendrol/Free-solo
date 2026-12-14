'use strict';
/* HUD — the TV graphics, drawn on the 2D canvas over the 3D view. Original styling: dark navy plates with a skewed
   edge, an ice-blue accent bar and gold for highlights. Everything is plain rectangles, skewed quads and text
   (cheap on a phone: no shadows, no blur, no big paths). Sizes in CSS px scaled by G.u. */
(function () {
  const G = window.G;
  const UI = G.ui;
  const NAVY = 'rgba(8,14,38,0.86)', NAVY2 = 'rgba(14,24,62,0.92)', ICE = '#56c8ff', GOLD = '#ffd36a', GREEN = '#46f08a', RED = '#ff4d4d', WHITE = '#ffffff', DIM = '#a9b8e0';
  const KMH = KAL.t('km/t', 'km/h'), GATE = KAL.t('PORT ', 'GATE ');
  // a length in metres without a trailing ",0" / ".0"
  const metres = (d) => G.fmt1(d).replace(/[,.]0$/, '') + ' m';
  const H = (G.hud = {
    // a skewed plate (parallelogram) with an accent bar on the left. The slant follows the height up to a banner's
    // size and stops there: a tall panel (the score card, the standings) keeps a narrow edge that the text clears
    skew(h) { return Math.min(h * 0.28, 17 * G.u); },
    plate(ctx, x, y, w, h, o) {
      o = o || {};
      const sk = H.skew(h), ac = Math.min(h * 0.12, 7.5 * G.u);
      ctx.fillStyle = o.fill || NAVY;
      ctx.beginPath(); ctx.moveTo(x + sk, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - sk, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
      if (o.accent !== false) { ctx.fillStyle = o.accent || ICE; ctx.beginPath(); ctx.moveTo(x + sk, y); ctx.lineTo(x + sk + ac, y); ctx.lineTo(x + ac, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill(); }
    },
    t(ctx, s, x, y, size, o) { o = o || {}; UI.text(ctx, s, x, y, { size, weight: o.w || 800, align: o.a || 'left', color: o.c || WHITE, shadow: o.sh === true, spacing: o.sp, alpha: o.alpha }); },
    // ---------- always-on bug: event + hill, top left ----------
    bug(ctx, title, sub) {
      const u = G.u, x = G.safe.l + 10 * u, y = G.safe.t + 10 * u;
      UI.text(ctx, 'FROSTLEKENE', x + 2 * u, y + 9 * u, { size: 11 * u, weight: 900, color: ICE, spacing: 2, shadow: false });
      const w = Math.max(UI.measure(ctx, title, 14 * u, 900) + 30 * u, 150 * u);
      H.bugR = x + w;
      H.plate(ctx, x, y + 18 * u, w, 26 * u);
      H.t(ctx, title, x + 14 * u, y + 31 * u, 14 * u, { w: 900 });
      if (sub) H.t(ctx, sub, x + 6 * u, y + 56 * u, 11 * u, { c: DIM, w: 700, sh: true });
    },
    // ---------- wind + gate, top right ----------
    // (on a narrow screen, where it would reach in over the title in the other corner, it hangs under the title
    // instead.) Returns where it ends, for whatever comes under it
    wind(ctx, w, gate, sensors, x0) {
      const u = G.u, W = 186 * u, x = (x0 == null ? G.W - G.safe.r - 10 * u - 46 * u : x0) - W;
      const y = G.safe.t + (x < (H.bugR || 0) + 8 * u ? 72 : 10) * u;
      H.plate(ctx, x, y, W, 30 * u, { accent: w >= 0 ? GREEN : RED });
      // arrow: head wind points up the hill (towards the jumper), tail wind down
      const ax = x + 26 * u, ay = y + 15 * u, len = 9 * u + Math.min(10, Math.abs(w) * 5) * u, dir = w >= 0 ? -1 : 1;
      ctx.fillStyle = w >= 0 ? GREEN : RED;
      ctx.beginPath(); ctx.moveTo(ax + dir * len, ay); ctx.lineTo(ax - dir * len * 0.2, ay - 6 * u); ctx.lineTo(ax - dir * len * 0.2, ay + 6 * u); ctx.closePath(); ctx.fill();
      ctx.fillRect(Math.min(ax - dir * len * 0.2, ax - dir * len), ay - 2 * u, len * 0.9, 4 * u);
      H.t(ctx, (w >= 0 ? '+' : '−') + G.fmt1(Math.abs(w)) + ' m/s', x + 44 * u, ay + 1, 13 * u, { w: 900 });
      if (gate != null) H.t(ctx, GATE + gate, x + W - 12 * u, ay + 1, 11 * u, { a: 'right', c: DIM });
      if (sensors) {
        // five little bars: the anemometers down the hill
        const bx = x + 12 * u, by = y + 36 * u;
        sensors.forEach((s, i) => { const h = G.clamp(Math.abs(s) * 6, 1, 14) * u; ctx.fillStyle = s >= 0 ? 'rgba(70,240,138,0.85)' : 'rgba(255,77,77,0.85)'; ctx.fillRect(bx + i * 9 * u, by + (s >= 0 ? 14 * u - h : 14 * u), 6 * u, h); });
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(bx - 2 * u, by + 14 * u, 47 * u, 1);
      }
      return y + 52 * u;
    },
    // ---------- start: lower third with name, gate, the line to beat, the start light ----------
    start(ctx, o) {
      const u = G.u, w = Math.min(G.W - 20 * u, 520 * u), x = G.safe.l + 14 * u, y = G.H - G.safe.b - 86 * u;
      H.plate(ctx, x, y, w, 44 * u, { fill: NAVY2 });
      H.t(ctx, o.bib ? String(o.bib) : '', x + 20 * u, y + 22 * u, 15 * u, { w: 900, c: GOLD });
      H.t(ctx, o.name, x + 48 * u, y + 17 * u, 19 * u, { w: 900 });
      H.t(ctx, o.sub || '', x + 48 * u, y + 34 * u, 11 * u, { w: 700, c: DIM });
      if (o.beat) {
        H.plate(ctx, x + 12 * u, y + 46 * u, Math.min(w - 12 * u, 330 * u), 26 * u, { accent: GREEN });
        H.t(ctx, o.beat, x + 30 * u, y + 59 * u, 13 * u, { w: 900, c: GREEN });
      }
      // the start light
      const lx = x + w - 38 * u, ly = y + 22 * u;
      ctx.fillStyle = '#05070f'; ctx.fillRect(lx - 16 * u, ly - 16 * u, 32 * u, 32 * u);
      ctx.fillStyle = o.green ? '#2bff7a' : '#ff2a2a';
      ctx.beginPath(); ctx.arc(lx, ly, 11 * u, 0, Math.PI * 2); ctx.fill();
      if (o.green && o.left != null) H.t(ctx, Math.ceil(o.left) + ' s', lx - 22 * u, ly + 1, 12 * u, { a: 'right', c: o.left < 3.5 ? GOLD : WHITE });
      if (o.hint) {
        let hy = G.H * 0.36, cx = G.W / 2;
        const s = o.hint, fs = UI.fitSize(ctx, o.hint, 17 * u, G.W - G.safe.l - G.safe.r - 64 * u, 900);
        const tw = UI.measure(ctx, s, fs, 900) + 40 * u;
        // a panel in the way (the standings at the gate): the hint moves left of it, or under it on a narrow screen
        const av = o.avoid;
        if (av && hy + 18 * u > av.y && hy - 18 * u < av.y + av.h && cx + tw / 2 > av.x - 10 * u) {
          if (av.x - 10 * u - tw >= G.safe.l + 8 * u) cx = av.x - 10 * u - tw / 2;
          else hy = av.y + av.h + 28 * u;
        }
        H.plate(ctx, cx - tw / 2, hy - 18 * u, tw, 36 * u, { accent: o.green ? GREEN : GOLD });
        H.t(ctx, s, cx + 4 * u, hy, fs, { a: 'center', w: 900 });
      }
    },
    speed(ctx, kmh, label) {
      const u = G.u, x = G.safe.l + 14 * u, y = G.H - G.safe.b - 50 * u;
      H.plate(ctx, x, y, 150 * u, 36 * u);
      H.t(ctx, G.fmt1(kmh), x + 18 * u, y + 19 * u, 22 * u, { w: 900 });
      H.t(ctx, label || KMH, x + 92 * u, y + 21 * u, 11 * u, { c: DIM });
    },
    // in the air: height above the snow, speed, air time (and distance down the hill)
    flight(ctx, h, kmh, t, d) {
      const u = G.u, x = G.safe.l + 14 * u, y = G.H - G.safe.b - 50 * u, w = 286 * u;
      H.plate(ctx, x, y, w, 36 * u);
      const col = (lbl, val, cx) => { H.t(ctx, lbl, cx, y + 11 * u, 8.5 * u, { c: DIM, w: 800, sp: 1 }); H.t(ctx, val, cx, y + 25 * u, 15 * u, { w: 900 }); };
      col(KAL.t('HØYDE', 'HEIGHT'), G.fmt1(h) + ' m', x + 18 * u);
      col(KAL.t('FART', 'SPEED'), Math.round(kmh) + ' ' + KMH, x + 86 * u);
      col(KAL.t('TID', 'TIME'), G.fmt1(t) + ' s', x + 168 * u);
      col(KAL.t('UNDER DEG', 'BELOW YOU'), Math.round(d) + ' m', x + 222 * u);
    },
    tag(ctx, big, small, col, x, y, alpha) {
      const u = G.u, fs = 22 * u;
      const tw = Math.max(UI.measure(ctx, big, fs, 900), small ? UI.measure(ctx, small, 12 * u, 700) : 0) + 44 * u;
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      H.plate(ctx, x - tw / 2, y - 22 * u, tw, small ? 48 * u : 36 * u, { accent: col || ICE });
      H.t(ctx, big, x + 6 * u, y - 4 * u, fs, { a: 'center', w: 900, c: col || WHITE });
      if (small) H.t(ctx, small, x + 2 * u, y + 15 * u, 12 * u, { a: 'center', c: DIM, w: 700 });
      ctx.globalAlpha = 1;
    },
    // ---------- assists ----------
    // a ring that closes on the moment to lift the finger at the edge
    takeoffRing(ctx, te) {
      const u = G.u, cx = G.W / 2, cy = G.H * 0.72;
      if (te > 1.3 || te < -0.1) return;
      const r0 = 26 * u, r = r0 + Math.max(0, te + G.JP.T_OPT) * 90 * u;
      ctx.globalAlpha = G.clamp((1.3 - te) * 2, 0, 1) * 0.9;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5 * u;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.arc(cx, cy, r0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    },
    // the attack angle as a needle on a small arc beside the jumper; tick = the record holder's line (the plan)
    angleGauge(ctx, sx, sy, a, want, dive) {
      const u = G.u, R = 30 * u, cx = sx, cy = sy;
      const ang = (deg) => Math.PI + G.clamp((deg - 10) / 50, 0, 1) * Math.PI * 0.6;
      ctx.lineWidth = 5 * u;
      ctx.strokeStyle = 'rgba(255,77,77,0.55)'; ctx.beginPath(); ctx.arc(cx, cy, R, ang(10), ang(G.JP.A_DIVE)); ctx.stroke();
      ctx.strokeStyle = 'rgba(169,184,224,0.4)'; ctx.beginPath(); ctx.arc(cx, cy, R, ang(G.JP.A_DIVE), ang(60)); ctx.stroke();
      if (want != null) { const k = ang(want); ctx.strokeStyle = GOLD; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(cx + Math.cos(k) * (R - 7 * u), cy + Math.sin(k) * (R - 7 * u)); ctx.lineTo(cx + Math.cos(k) * (R + 7 * u), cy + Math.sin(k) * (R + 7 * u)); ctx.stroke(); }
      const k = ang(a);
      ctx.strokeStyle = dive ? RED : WHITE; ctx.lineWidth = 2.5 * u;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(k) * (R + 4 * u), cy + Math.sin(k) * (R + 4 * u)); ctx.stroke();
    },
    // ---------- after the landing ----------
    LANDING: { telemark: 'TELEMARK', two: KAL.t('TO BEIN', 'TWO FEET'), hand: KAL.t('HÅNDNEDSETTING', 'HAND DOWN'), fall: 'FALL' },
    landingCol(type) { return type === 'fall' || type === 'hand' ? RED : type === 'telemark' ? GREEN : DIM; },
    // the length on a big plate. p (optional): { cx, y } = the plate's centre, label: false = without the landing under it
    distance(ctx, d, type, alpha, rec, p) {
      p = p || {};
      const u = G.u, cx = p.cx == null ? G.W / 2 : p.cx, y = p.y == null ? G.H * 0.2 : p.y;
      const s = metres(d);
      const label = p.label === false ? '' : H.LANDING[type] || '';
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      const fs = 44 * u, tw = UI.measure(ctx, s, fs, 900) + 60 * u;
      H.plate(ctx, cx - tw / 2, y - 30 * u, tw, 60 * u, { fill: NAVY2, accent: rec ? GOLD : ICE });
      H.t(ctx, s, cx + 6 * u, y + 2 * u, fs, { a: 'center', w: 900, c: rec ? GOLD : WHITE });
      if (label) H.t(ctx, label, cx, y + 44 * u, 14 * u, { a: 'center', w: 900, c: H.landingCol(type), sh: true, sp: 2 });
      ctx.globalAlpha = 1;
    },
    // the full score card: judges, points, compensation, analysis. o: x, y, w = where (default: the middle of the
    // screen), dist: true = the length in the heading too (when the big plate is not on screen)
    CARD_H: 196,
    card(ctx, r, o) {
      const u = G.u;
      const w = o.w || Math.min(G.W - 24 * u, 460 * u), hgt = H.CARD_H * u;
      const x = o.x == null ? G.W / 2 - w / 2 : o.x, y = o.y == null ? Math.max(G.safe.t + 70 * u, G.H * 0.5 - hgt / 2 - (G.portrait ? 0 : 10 * u)) : o.y;
      // everything sits between the same two margins, clear of the slanted edges at both ends
      const L = x + 34 * u, R = x + w - 28 * u, cw = R - L;
      H.plate(ctx, x, y, w, hgt, { fill: NAVY2 });
      const name = o.name || G.PLAYER.name, land = H.LANDING[r.landing] || '';
      H.t(ctx, name, L, y + 21 * u, 16 * u, { w: 900 });
      let rx = R;
      if (o.dist) { const ds = metres(r.dist); H.t(ctx, ds, rx, y + 21 * u, 18 * u, { w: 900, a: 'right', c: GOLD }); rx -= UI.measure(ctx, ds, 18 * u, 900) + 12 * u; }
      const sp = r.speed ? G.fmt1(r.speed) + ' ' + KMH : '';
      if (sp) { H.t(ctx, sp, rx, y + 22 * u, 11 * u, { a: 'right', c: DIM }); rx -= UI.measure(ctx, sp, 11 * u, 800) + 12 * u; }
      const lx = L + UI.measure(ctx, name, 16 * u, 900) + 12 * u;
      if (land && rx - lx > 40 * u) H.t(ctx, land, lx, y + 22 * u, UI.fitSize(ctx, land, 11 * u, rx - lx - land.length * u, 900), { w: 900, c: H.landingCol(r.landing), sp: 1 });
      // judges
      const jg = 6 * u, jw = (cw + jg) / 5;
      r.marks.forEach((m, i) => {
        const jx = L + i * jw, jy = y + 38 * u;
        const off = r.drop.indexOf(i) >= 0;
        ctx.fillStyle = off ? 'rgba(255,255,255,0.06)' : 'rgba(86,200,255,0.16)'; ctx.fillRect(jx, jy, jw - jg, 34 * u);
        H.t(ctx, G.JUDGES[i], jx + 6 * u, jy + 9 * u, 9 * u, { c: DIM, w: 700 });
        H.t(ctx, G.fmt1(m), jx + (jw - jg) / 2, jy + 21 * u, 16 * u, { a: 'center', w: 900, c: off ? '#6f7ba3' : WHITE });
        if (off) { const sw = UI.measure(ctx, G.fmt1(m), 16 * u, 900) + 8 * u; ctx.fillStyle = '#6f7ba3'; ctx.fillRect(jx + (jw - jg - sw) / 2, jy + 21 * u, sw, 1.5 * u); }
      });
      const row = (lbl, val, yy, col) => { H.t(ctx, lbl, L, yy, 12 * u, { c: DIM, w: 700 }); H.t(ctx, val, R, yy, 13 * u, { a: 'right', w: 900, c: col || WHITE }); };
      const sg = (v) => (v >= 0 ? '+' : '−') + G.fmt1(Math.abs(v));
      row(KAL.t('LENGDE', 'DISTANCE'), G.fmt1(r.distPts), y + 90 * u);
      row(KAL.t('STIL', 'STYLE'), G.fmt1(r.style), y + 106 * u);
      row(GATE + r.gate + KAL.t(' · VIND ', ' · WIND ') + (r.wind >= 0 ? '+' : '−') + G.fmt1(Math.abs(r.wind)), sg(r.gateComp) + '  ' + sg(r.windComp), y + 122 * u, DIM);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(L, y + 134 * u, cw, 1);
      const PTS = KAL.t('POENG', 'POINTS');
      H.t(ctx, PTS, L, y + 151 * u, 14 * u, { w: 900 });
      H.t(ctx, G.fmt1(r.total), R, y + 151 * u, 22 * u, { a: 'right', w: 900, c: GOLD });
      if (o.rank) {
        const a = L + UI.measure(ctx, PTS, 14 * u, 900) + 12 * u, b = R - UI.measure(ctx, G.fmt1(r.total), 22 * u, 900) - 12 * u;
        H.t(ctx, o.rank, (a + b) / 2, y + 151 * u, UI.fitSize(ctx, o.rank, 13 * u, b - a, 900), { a: 'center', w: 900, c: GREEN });
      }
      // analysis: one line, as large as the card allows
      if (o.analysis) H.t(ctx, o.analysis, L, y + 177 * u, UI.fitSize(ctx, o.analysis, 11 * u, cw, 700), { c: ICE, w: 700 });
    },
    // standings (top n + the player). o: x, y, w, n, title, h = the whole board's height (the rows share it)
    boardH(n) { return (30 + n * 22) * G.u; },
    board(ctx, rows, o) {
      const u = G.u;
      o = o || {};
      const n = Math.min(rows.length, o.n || 6), w = o.w || Math.min(G.W - 24 * u, 380 * u);
      const x = o.x == null ? G.W - G.safe.r - w - 12 * u : o.x, y = o.y == null ? G.safe.t + 64 * u : o.y;
      let list = rows.slice(0, n);
      const me = rows.find((r) => r.id === 'you');
      if (me && list.indexOf(me) < 0) list = list.slice(0, n - 1).concat([me]);
      const lh = o.h ? Math.min(26 * u, (o.h - 32 * u) / Math.max(1, list.length)) : 22 * u;
      const hgt = o.h || 30 * u + list.length * lh;
      // the same margins all the way down, clear of the slanted edges
      const L = x + 32 * u, R = x + w - 26 * u, nx = L + 24 * u, natW = w >= 280 * u ? 34 * u : 0;
      const ptsW = UI.measure(ctx, '000,0', 12 * u, 900) + 10 * u;
      H.plate(ctx, x, y, w, hgt, { fill: NAVY });
      H.t(ctx, o.title || KAL.t('RESULTATER', 'RESULTS'), L, y + 16 * u, 12 * u, { w: 900, c: ICE, sp: 1 });
      list.forEach((r, i) => {
        const yy = y + 30 * u + i * lh + lh / 2, you = r.id === 'you';
        if (you) { ctx.fillStyle = 'rgba(255,211,106,0.18)'; ctx.fillRect(L - 6 * u, yy - lh / 2 + 1, R - L + 12 * u, lh - 2); }
        H.t(ctx, r.jumps ? String(r.rank) : '–', L, yy, 12 * u, { w: 900, c: r.rank <= 3 && r.jumps ? GOLD : WHITE });
        H.t(ctx, r.name, nx, yy, UI.fitSize(ctx, r.name, 12 * u, R - ptsW - natW - nx - 6 * u, you ? 900 : 700), { w: you ? 900 : 700 });
        if (natW) H.t(ctx, r.nat, R - ptsW - natW, yy, 10 * u, { c: DIM });
        H.t(ctx, r.jumps ? G.fmt1(r.total) : '', R, yy, 12 * u, { a: 'right', w: 900 });
      });
      return { x, y, w, h: hgt };
    },
    // a label pinned to the green line on the snow
    beatTag(ctx, p, d, who) {
      if (!p) return;
      const u = G.u, s = metres(d), fs = 12 * u;
      const tw = UI.measure(ctx, s, fs, 900) + 22 * u;
      // (the word under the tag may be the wider one: it stays on the screen too)
      const ww = who ? UI.measure(ctx, who, 9 * u, 800) + 4 * u : 0;
      const x = G.clamp(p.x, 10 * u, G.W - Math.max(tw, ww) - 10 * u), y = G.clamp(p.y - 30 * u, 70 * u, G.H - 40 * u);
      ctx.fillStyle = 'rgba(8,40,22,0.85)'; ctx.fillRect(x, y, tw, 20 * u);
      ctx.fillStyle = GREEN; ctx.fillRect(x, y, 3 * u, 20 * u);
      H.t(ctx, s, x + 10 * u, y + 10 * u, fs, { w: 900, c: GREEN });
      if (who) H.t(ctx, who, x + 4 * u, y + 30 * u, 9 * u, { c: '#c8ffd8', sh: true });
    },
    replayTag(ctx, name, t) {
      const u = G.u, x = G.W - G.safe.r - 16 * u, y = G.safe.t + 16 * u;
      ctx.fillStyle = (Math.floor(t * 2) % 2) ? '#ff3b3b' : '#a01818'; ctx.beginPath(); ctx.arc(x - 118 * u, y + 13 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
      H.plate(ctx, x - 106 * u, y, 106 * u, 26 * u, { accent: GOLD });
      H.t(ctx, KAL.t('REPRISE', 'REPLAY'), x - 84 * u, y + 13 * u, 13 * u, { w: 900, sp: 1 });
      if (name) H.t(ctx, name, x - 4 * u, y + 40 * u, 11 * u, { a: 'right', c: GOLD, sh: true, sp: 1 });
      H.t(ctx, KAL.t('TRYKK FOR Å HOPPE OVER', 'TAP TO SKIP'), G.W / 2, G.H - G.safe.b - 18 * u, 11 * u, { a: 'center', c: DIM, sh: true, sp: 1 });
    },
    // y (optional): the big line's middle; the plate reaches from 30 u over it to 30 u (46 u with a second line) under
    banner(ctx, s, sub, col, t, y) {
      const u = G.u, k = G.smooth(t / 0.25);
      if (y == null) y = G.H * 0.38;
      const fs = 34 * u * (0.8 + 0.2 * k), tw = UI.measure(ctx, s, fs, 900) + 80 * u;
      ctx.globalAlpha = Math.min(1, t * 5);
      H.plate(ctx, G.W / 2 - tw / 2, y - 30 * u, tw, sub ? 76 * u : 60 * u, { fill: 'rgba(10,8,30,0.9)', accent: col || GOLD });
      H.t(ctx, s, G.W / 2 + 8 * u, y, fs, { a: 'center', w: 900, c: col || GOLD, sp: 2 });
      if (sub) H.t(ctx, sub, G.W / 2, y + 30 * u, 13 * u, { a: 'center', c: WHITE, w: 800 });
      ctx.globalAlpha = 1;
    },
  });
})();
