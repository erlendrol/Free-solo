'use strict';
/* UI helpers (from KJELKENATT and NATTFRAKT): text, frosted panels, buttons with icons, a tiny menu controller
   (touch, mouse, keyboard, gamepad), the logo and the FPS meter. All sizes in CSS pixels scaled by G.u. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  // the game's name in the player's language (signs and art in the world keep the Norwegian name)
  const LOGO = window.KAL && KAL.en ? 'SNOWBALL WAR' : 'SNØBALLKRIGEN';
  if (window.KAL && KAL.en && typeof document !== 'undefined') document.title = LOGO;
  const FAMILY = "system-ui, Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

  G.starPath = function (c, x, y, r0, r1, n, rot) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, r = i % 2 ? r1 : r0; i ? c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath();
  };
  const UI = (G.ui = {
    LOGO,
    font: (px, weight) => `${weight || 700} ${Math.round(px)}px ${FAMILY}`,
    inRect: (r, x, y) => !!r && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h,
    rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); },
    text(ctx, s, x, y, o) {
      o = o || {};
      ctx.font = UI.font(o.size || 16, o.weight);
      ctx.textAlign = o.align || 'left';
      ctx.textBaseline = o.base || 'middle';
      if (o.spacing != null && 'letterSpacing' in ctx) ctx.letterSpacing = o.spacing + 'px';
      if (o.alpha != null) ctx.globalAlpha = o.alpha;
      if (o.shadow !== false) {
        ctx.fillStyle = o.shadowCol || 'rgba(0,4,20,0.55)';
        ctx.fillText(s, x + (o.sd || 1.5), y + (o.sd || 1.5) * 1.3);
      }
      ctx.fillStyle = o.color || '#ffffff';
      ctx.fillText(s, x, y);
      if (o.alpha != null) ctx.globalAlpha = 1;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    },
    wrap(ctx, s, maxW, size, weight) {
      ctx.font = UI.font(size, weight);
      const out = []; let line = '';
      for (const w of s.split(' ')) {
        const t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      }
      if (line) out.push(line);
      return out;
    },
    measure(ctx, s, size, weight) { ctx.font = UI.font(size, weight); return ctx.measureText(s).width; },
    // fit text into a width by shrinking the font
    fitSize(ctx, s, size, maxW, weight) { const w = UI.measure(ctx, s, size, weight); return w > maxW ? Math.max(8, size * (maxW / w)) : size; },
    // Rounded rectangles and panels are drawn from small cached templates cut in nine slices (corners at 1:1, edges
    // and middle stretched), placed on whole device pixels. A filled rounded path on an accelerated canvas can make
    // the GPU redo the whole frame with multisampling (one pill behind the race HUD cost ~9 full-screen blits), and
    // one picture per panel would be up to 10 MB of image per frame.
    fillRR(ctx, x, y, w, h, r, fill, stroke, lw) {
      const m = ctx.getTransform(), D = m.a, box = snap(m, x, y, w, h);
      const Rd = Math.max(0, Math.min(Math.round(r * D), box[4] >> 1, box[5] >> 1)), L = Math.round((lw || 0) * D);
      const key = ['rr', Rd, fill, stroke || '', L].join('|');
      let e = rrCache.get(key);
      if (!e) {
        const n = 2 * Rd + 3, c = document.createElement('canvas');
        c.width = n; c.height = n;
        const x2 = c.getContext('2d');
        UI.rr(x2, L / 2, L / 2, n - L, n - L, Math.max(0, Rd - L / 2)); x2.fillStyle = fill; x2.fill();
        if (stroke && L) { x2.strokeStyle = stroke; x2.lineWidth = L; x2.stroke(); }
        e = { c, L: Rd, T: Rd, R: Rd, B: Rd };
        cacheSet(rrCache, key, e, 64);
      }
      nine(ctx, e, box);
    },
    // a frosted panel: fill, hairline border and a soft top highlight
    panel(ctx, x, y, w, h, r, alpha) {
      const u = G.u, m = ctx.getTransform(), D = m.a, box = snap(m, x, y, w, h);
      const a = alpha == null ? 0.72 : alpha, gl = Math.min(h, 40 * u);
      const Rd = Math.max(1, Math.min(Math.round((r == null ? 14 * u : r) * D), box[4] >> 1, box[5] >> 1));
      const Gd = Math.round(gl * D), T = Math.max(Rd, Gd) + 1, lw = Math.max(1, Math.round(D));
      if (box[5] < T + Rd) {
        // too low for slices (pills, chips): the whole panel as one small picture
        const key = ['panelw', box[4], box[5], Rd, a, lw].join('|');
        let e = rrCache.get(key);
        if (!e) { e = { c: panelPic(box[4], box[5], Rd, Gd, a, lw), whole: true }; cacheSet(rrCache, key, e, 64); }
        nine(ctx, e, box);
        return;
      }
      const key = ['panel', Rd, Gd, a, lw].join('|');
      let e = rrCache.get(key);
      if (!e) { e = { c: panelPic(2 * Rd + 3, T + 3 + Rd, Rd, Gd, a, lw), L: Rd, T, R: Rd, B: Rd }; cacheSet(rrCache, key, e, 64); }
      nine(ctx, e, box);
    },
    dim(ctx, a) { ctx.fillStyle = `rgba(3,6,22,${a})`; ctx.fillRect(0, 0, G.W, G.H); },
    button(ctx, b, pressed, focused) {
      const u = G.u, r = b.round ? b.h / 2 : Math.min(12 * u, b.h / 2.4);
      const y = b.y + (pressed ? 2 : 0);
      // the body (fill, border, highlight and, for the main button, a soft glow) is cached per size and state
      const e = UI.buttonBody(b.w, b.h, r, !!b.primary, !!pressed, !!focused, b.on === false, !!b.round);
      ctx.drawImage(e.c, b.x - e.m, y - e.m, b.w + 2 * e.m, b.h + 2 * e.m);
      const label = typeof b.label === 'function' ? b.label() : b.label;
      const fs = b.fs || (b.big ? 22 : 15) * u;
      if (b.icon && !label) { UI.icon(ctx, b.icon, b.x + b.w / 2, y + b.h / 2, Math.min(b.w, b.h) * 0.42, '#ffffff'); return; }
      if (b.icon && b.stack) {
        UI.icon(ctx, b.icon, b.x + b.w / 2, y + b.h * 0.4, Math.min(b.w, b.h) * 0.26, '#ffffff');
        const s2 = UI.fitSize(ctx, label, 11 * u, b.w - 8, 800);
        UI.text(ctx, label, b.x + b.w / 2, y + b.h * 0.8, { size: s2, weight: 800, align: 'center', spacing: 0.6, color: '#e8eeff', sd: 1 });
        return;
      }
      // label and icon are fitted together (the letter spacing included), so a narrow button keeps both inside.
      // Buttons that share a row (b.mates) take the smallest size any of them needs: one row, one text size
      let tx = b.x + b.w / 2;
      const sp = 0.8 * label.length;
      const fit = (q, l) => { const f = q.fs || (q.big ? 22 : 15) * u; return UI.fitSize(ctx, l, f, Math.max(20, q.w - 16 * u - (q.icon ? f * 1.6 : 0) - 0.8 * l.length), 800); };
      let s = fit(b, label);
      if (b.mates) for (const q of b.mates) { const l = typeof q.label === 'function' ? q.label() : q.label; if (l) s = Math.min(s, fit(q, l)); }
      if (b.icon) {
        const tw = UI.measure(ctx, label, s, 800) + sp, iw = s * 1.6;
        UI.icon(ctx, b.icon, tx - (tw + iw) / 2 + iw * 0.3, y + b.h / 2, s * 0.5, '#ffffff');
        tx += iw / 2;
      }
      UI.text(ctx, label, tx, y + b.h / 2 + 1, { size: s, weight: 800, align: 'center', spacing: 0.8, color: b.on === false ? '#8892b8' : '#ffffff' });
    },
    // simple line icons (cached as small pictures: no stroke tessellation per frame)
    icon(ctx, name, x, y, s, col) {
      const k = G.rs, key = name + '|' + s.toFixed(2) + '|' + col + '|' + k;
      let c = iconCache.get(key);
      if (!c) {
        c = document.createElement('canvas');
        const px = Math.ceil(s * 2.6 * k) + 2;
        c.width = px; c.height = px;
        const x2 = c.getContext('2d');
        x2.setTransform(k, 0, 0, k, px / 2, px / 2);
        UI.iconVec(x2, name, 0, 0, s, col);
        cacheSet(iconCache, key, c, 80);
      }
      const h = c.width / k / 2;
      ctx.drawImage(c, x - h, y - h, h * 2, h * 2);
    },
    iconVec(ctx, name, x, y, s, col) {
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.16); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const L = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0] * s, p[1] * s) : ctx.moveTo(p[0] * s, p[1] * s))); ctx.stroke(); };
      switch (name) {
        case 'pause': ctx.fillRect(-0.55 * s, -0.7 * s, 0.38 * s, 1.4 * s); ctx.fillRect(0.17 * s, -0.7 * s, 0.38 * s, 1.4 * s); break;
        case 'play': ctx.beginPath(); ctx.moveTo(-0.5 * s, -0.75 * s); ctx.lineTo(0.75 * s, 0); ctx.lineTo(-0.5 * s, 0.75 * s); ctx.closePath(); ctx.fill(); break;
        case 'back': L([[0.6, 0], [-0.6, 0]]); L([[-0.1, -0.55], [-0.65, 0], [-0.1, 0.55]]); break;
        case 'restart': ctx.beginPath(); ctx.arc(0, 0, 0.62 * s, -0.4, Math.PI * 1.55); ctx.stroke(); L([[0.62, -0.62], [0.6, -0.12], [0.12, -0.2]]); break;
        case 'list': for (let i = -1; i <= 1; i++) { L([[-0.35, i * 0.5], [0.75, i * 0.5]]); ctx.beginPath(); ctx.arc(-0.7 * s, i * 0.5 * s, 0.1 * s, 0, TAU); ctx.fill(); } break;
        case 'trophy':
          ctx.beginPath(); ctx.moveTo(-0.55 * s, -0.75 * s); ctx.lineTo(0.55 * s, -0.75 * s); ctx.lineTo(0.45 * s, -0.1 * s); ctx.quadraticCurveTo(0, 0.3 * s, -0.45 * s, -0.1 * s); ctx.closePath(); ctx.fill();
          L([[0, 0.15], [0, 0.55]]); L([[-0.4, 0.7], [0.4, 0.7]]);
          ctx.beginPath(); ctx.arc(-0.6 * s, -0.4 * s, 0.25 * s, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke(); ctx.beginPath(); ctx.arc(0.6 * s, -0.4 * s, 0.25 * s, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke(); break;
        case 'gear':
          for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; L([[Math.cos(a) * 0.5, Math.sin(a) * 0.5], [Math.cos(a) * 0.8, Math.sin(a) * 0.8]]); }
          ctx.beginPath(); ctx.arc(0, 0, 0.5 * s, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 0.18 * s, 0, TAU); ctx.fill(); break;
        case 'hat':
          ctx.beginPath(); ctx.moveTo(-0.7 * s, 0.45 * s); ctx.quadraticCurveTo(-0.5 * s, -0.6 * s, 0.6 * s, -0.55 * s); ctx.quadraticCurveTo(0.2 * s, -0.2 * s, 0.65 * s, 0.45 * s); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.arc(0.62 * s, -0.6 * s, 0.18 * s, 0, TAU); ctx.fill(); L([[-0.8, 0.55], [0.8, 0.55]]); break;
        case 'help': ctx.beginPath(); ctx.arc(0, -0.25 * s, 0.4 * s, Math.PI * 1.05, Math.PI * 2.4); ctx.stroke(); L([[0.05, 0.15], [0.02, 0.35]]); ctx.beginPath(); ctx.arc(0, 0.7 * s, 0.1 * s, 0, TAU); ctx.fill(); break;
        case 'cal':
          ctx.strokeRect(-0.7 * s, -0.55 * s, 1.4 * s, 1.25 * s); L([[-0.7, -0.2], [0.7, -0.2]]); L([[-0.35, -0.8], [-0.35, -0.45]]); L([[0.35, -0.8], [0.35, -0.45]]);
          ctx.font = UI.font(s * 0.7, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('7', 0, 0.27 * s); break;
        case 'music': L([[-0.2, 0.5], [-0.2, -0.6], [0.6, -0.8], [0.6, 0.3]]); ctx.beginPath(); ctx.ellipse(-0.4 * s, 0.5 * s, 0.25 * s, 0.18 * s, -0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(0.4 * s, 0.3 * s, 0.25 * s, 0.18 * s, -0.3, 0, TAU); ctx.fill(); break;
        case 'sound': ctx.beginPath(); ctx.moveTo(-0.7 * s, -0.25 * s); ctx.lineTo(-0.35 * s, -0.25 * s); ctx.lineTo(0.05 * s, -0.65 * s); ctx.lineTo(0.05 * s, 0.65 * s); ctx.lineTo(-0.35 * s, 0.25 * s); ctx.lineTo(-0.7 * s, 0.25 * s); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(0.05 * s, 0, 0.45 * s, -0.8, 0.8); ctx.stroke(); break;
        case 'check': L([[-0.6, 0.05], [-0.15, 0.5], [0.65, -0.5]]); break;
        case 'flag':
          L([[-0.6, 0.85], [-0.6, -0.85]]);
          for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (!((i + j) & 1)) ctx.fillRect((-0.52 + i * 0.4) * s, (-0.82 + j * 0.4) * s, 0.4 * s, 0.4 * s);
          ctx.lineWidth = Math.max(1, s * 0.1); ctx.strokeRect(-0.52 * s, -0.82 * s, 1.2 * s, 0.8 * s); break;
        case 'lock': ctx.fillRect(-0.55 * s, -0.1 * s, 1.1 * s, 0.85 * s); ctx.beginPath(); ctx.arc(0, -0.15 * s, 0.35 * s, Math.PI, TAU); ctx.stroke(); break;
        case 'star': G.starPath(ctx, 0, 0.05 * s, 0.8 * s, 0.35 * s, 5, -Math.PI / 2); ctx.fill(); break;
        case 'gift': ctx.fillRect(-0.6 * s, -0.25 * s, 1.2 * s, 0.95 * s); ctx.fillRect(-0.7 * s, -0.5 * s, 1.4 * s, 0.3 * s); ctx.fillStyle = '#ffd34a'; ctx.fillRect(-0.1 * s, -0.5 * s, 0.2 * s, 1.2 * s); ctx.beginPath(); ctx.ellipse(-0.22 * s, -0.62 * s, 0.22 * s, 0.13 * s, -0.5, 0, TAU); ctx.ellipse(0.22 * s, -0.62 * s, 0.22 * s, 0.13 * s, 0.5, 0, TAU); ctx.fill(); break;
        case 'car':
          ctx.beginPath(); ctx.moveTo(-0.85 * s, 0.25 * s); ctx.lineTo(-0.7 * s, -0.12 * s); ctx.lineTo(-0.38 * s, -0.5 * s); ctx.lineTo(0.38 * s, -0.5 * s); ctx.lineTo(0.7 * s, -0.12 * s); ctx.lineTo(0.85 * s, 0.25 * s); ctx.closePath(); ctx.fill();
          ctx.fillRect(-0.85 * s, 0.2 * s, 0.32 * s, 0.4 * s); ctx.fillRect(0.53 * s, 0.2 * s, 0.32 * s, 0.4 * s); break;
        case 'radio':
          ctx.strokeRect(-0.8 * s, -0.4 * s, 1.6 * s, 1.0 * s); L([[-0.5, -0.4], [0.4, -0.85]]);
          ctx.beginPath(); ctx.arc(0.38 * s, 0.1 * s, 0.22 * s, 0, TAU); ctx.fill(); ctx.fillRect(-0.6 * s, -0.12 * s, 0.6 * s, 0.1 * s); ctx.fillRect(-0.6 * s, 0.1 * s, 0.6 * s, 0.1 * s); ctx.fillRect(-0.6 * s, 0.32 * s, 0.6 * s, 0.1 * s); break;
        case 'road':
          ctx.beginPath(); ctx.moveTo(-0.25 * s, -0.8 * s); ctx.lineTo(0.25 * s, -0.8 * s); ctx.lineTo(0.8 * s, 0.8 * s); ctx.lineTo(-0.8 * s, 0.8 * s); ctx.closePath(); ctx.stroke();
          ctx.fillRect(-0.05 * s, -0.55 * s, 0.1 * s, 0.25 * s); ctx.fillRect(-0.06 * s, -0.1 * s, 0.12 * s, 0.3 * s); ctx.fillRect(-0.07 * s, 0.42 * s, 0.14 * s, 0.32 * s); break;
        case 'continue': L([[-0.6, 0], [0.5, 0]]); L([[0.05, -0.5], [0.6, 0], [0.05, 0.5]]); break;
        case 'net':
          // three arcs over a dot: devices talking over the air
          ctx.beginPath(); ctx.arc(0, 0.55 * s, 0.14 * s, 0, TAU); ctx.fill();
          for (const r of [0.45, 0.8, 1.15]) { ctx.beginPath(); ctx.arc(0, 0.55 * s, r * s, -Math.PI * 0.78, -Math.PI * 0.22); ctx.stroke(); }
          break;
        case 'duel':
          // two heads and shoulders: players taking turns
          for (const [dx, k] of [[-0.38, 0.85], [0.38, 1]]) { ctx.globalAlpha = k; ctx.beginPath(); ctx.arc(dx * s, -0.32 * s, 0.24 * s, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(dx * s, 0.62 * s, 0.42 * s, Math.PI, TAU); ctx.fill(); }
          ctx.globalAlpha = 1;
          break;
        case 'gate':
          // two poles with a flag each, and an arrow through the gap
          L([[-0.5, -0.85], [-0.5, 0.85]]); L([[0.5, -0.85], [0.5, 0.85]]);
          ctx.fillRect(-0.95 * s, -0.85 * s, 0.45 * s, 0.4 * s); ctx.fillRect(0.5 * s, -0.85 * s, 0.45 * s, 0.4 * s);
          L([[-0.85, 0.3], [0.85, 0.3]]); L([[0.5, 0.02], [0.85, 0.3], [0.5, 0.58]]); break;
        case 'info': ctx.beginPath(); ctx.arc(0, 0, 0.75 * s, 0, TAU); ctx.stroke(); L([[0, -0.05], [0, 0.42]]); ctx.beginPath(); ctx.arc(0, -0.35 * s, 0.09 * s, 0, TAU); ctx.fill(); break;
        // the three events: a jumper lying over the skis, a biathlon target, a curling stone
        case 'target': ctx.beginPath(); ctx.arc(0, 0, 0.78 * s, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 0.36 * s, 0, TAU); ctx.fill(); break;
        case 'fuel':
          UI.rr(ctx, -0.55 * s, -0.5 * s, 1.1 * s, 1.3 * s, 0.15 * s); ctx.fill();
          L([[-0.25, -0.5], [-0.05, -0.85], [0.35, -0.85]]); ctx.fillRect(0.2 * s, -0.95 * s, 0.3 * s, 0.25 * s);
          ctx.globalCompositeOperation = 'destination-out'; L([[-0.3, -0.15], [0.3, 0.45]]); L([[0.3, -0.15], [-0.3, 0.45]]); ctx.globalCompositeOperation = 'source-over'; break;
        case 'sled':
          ctx.beginPath(); ctx.moveTo(-0.75 * s, -0.35 * s); ctx.lineTo(0.45 * s, -0.35 * s); ctx.lineTo(0.7 * s, 0.05 * s); ctx.lineTo(-0.7 * s, 0.25 * s); ctx.closePath(); ctx.fill();
          L([[-0.85, 0.55], [0.65, 0.55], [0.85, 0.3], [0.75, 0.15]]); L([[-0.5, 0.25], [-0.5, 0.55]]); L([[0.35, 0.15], [0.35, 0.55]]); break;
        case 'snowball': ctx.beginPath(); ctx.arc(0, 0, 0.72 * s, 0, TAU); ctx.fill(); break;
        case 'eye': ctx.beginPath(); ctx.ellipse(0, 0, 0.85 * s, 0.5 * s, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 0.24 * s, 0, TAU); ctx.fill(); break;
        case 'jump': L([[0, 0.8], [0, -0.6]]); L([[-0.5, -0.1], [0, -0.7], [0.5, -0.1]]); break;
        case 'left': ctx.beginPath(); ctx.moveTo(0.45 * s, -0.7 * s); ctx.lineTo(-0.55 * s, 0); ctx.lineTo(0.45 * s, 0.7 * s); ctx.closePath(); ctx.fill(); break;
        case 'right': ctx.beginPath(); ctx.moveTo(-0.45 * s, -0.7 * s); ctx.lineTo(0.55 * s, 0); ctx.lineTo(-0.45 * s, 0.7 * s); ctx.closePath(); ctx.fill(); break;
        case 'skip': L([[-0.7, -0.6], [0, 0], [-0.7, 0.6]]); L([[0, -0.6], [0.7, 0], [0, 0.6]]); break;
        case 'white': ctx.beginPath(); ctx.moveTo(-0.6 * s, 0.85 * s); ctx.lineTo(-0.6 * s, -0.85 * s); ctx.stroke(); ctx.fillRect(-0.55 * s, -0.8 * s, 1.2 * s, 0.75 * s); break;
        case 'mirror': L([[-0.8, 0], [0.8, 0]]); L([[-0.45, -0.35], [-0.8, 0], [-0.45, 0.35]]); L([[0.45, -0.35], [0.8, 0], [0.45, 0.35]]); break;
        case 'ghost':
          ctx.beginPath(); ctx.arc(0, -0.15 * s, 0.55 * s, Math.PI, 0); ctx.lineTo(0.55 * s, 0.75 * s); ctx.lineTo(0.28 * s, 0.55 * s); ctx.lineTo(0, 0.75 * s); ctx.lineTo(-0.28 * s, 0.55 * s); ctx.lineTo(-0.55 * s, 0.75 * s); ctx.closePath(); ctx.fill();
          ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(-0.2 * s, -0.15 * s, 0.11 * s, 0, TAU); ctx.arc(0.2 * s, -0.15 * s, 0.11 * s, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; break;
        case 'stone':
          L([[-0.32, -0.12], [-0.32, -0.56], [0.46, -0.56]]);
          UI.rr(ctx, -0.82 * s, -0.12 * s, 1.64 * s, 0.82 * s, 0.34 * s); ctx.fill(); break;
        default: break;
      }
      ctx.restore();
    },
    // the title logo: chrome letters (an 80s arcade sunset in the metal) with snow on top. Cached as one picture.
    logo(ctx, cx, cy, size, t) {
      const k = G.rs, key = Math.round(size * 4) + ':' + k;
      let L = UI.logoC;
      if (!L || L.key !== key) L = UI.logoC = UI.buildLogo(size, k, key);
      ctx.drawImage(L.c, cx - L.ox, cy - L.oy, L.w, L.h);
      return L.tw;
    },
    // how wide the logo's letters are, in units of its size (the font differs between devices, so it is measured)
    logoRatio() {
      if (!UI.logoR) {
        const m = document.createElement('canvas').getContext('2d');
        m.font = `900 italic 100px ${FAMILY}`; if ('letterSpacing' in m) m.letterSpacing = '3px';
        UI.logoR = m.measureText(UI.LOGO).width / 100;
      }
      return UI.logoR;
    },
    buildLogo(size, k, key) {
      const txt = UI.LOGO;
      const font = `900 italic ${Math.round(size)}px ${FAMILY}`;
      const setup = (x) => { x.font = font; if ('letterSpacing' in x) x.letterSpacing = size * 0.03 + 'px'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; };
      const m = document.createElement('canvas').getContext('2d');
      setup(m);
      const w = m.measureText(txt).width;
      const W = w + size * 1.4, H = size * 2.1, ox = W / 2, oy = size * 0.95;
      const y = size * 0.36;
      const glow = UI.soft(W * k, H * k, size * 0.32 * k, (x, f) => {
        x.scale(f * k, f * k); x.translate(ox, oy); setup(x);
        x.fillStyle = 'rgba(120,200,255,0.42)'; x.fillText(txt, size * 0.03, y + size * 0.05);
        x.fillStyle = 'rgba(255,90,90,0.26)'; x.fillText(txt, -size * 0.03, y - size * 0.03);
      });
      const c = document.createElement('canvas');
      c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
      const x = c.getContext('2d');
      x.drawImage(glow, 0, 0);
      x.setTransform(k, 0, 0, k, ox * k, oy * k);
      setup(x);
      // a deep shadow, then the chrome: sky above the horizon line, a hot sunset below it
      x.fillStyle = 'rgba(6,8,30,0.95)';
      x.fillText(txt, size * 0.05, y + size * 0.07);
      const g = x.createLinearGradient(0, -size * 0.62, 0, y + size * 0.02);
      // packed snow above the horizon line, deep ice below it, a red ribbon in between
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.32, '#e6f3ff'); g.addColorStop(0.5, '#9fd0f5'); g.addColorStop(0.515, '#c8102e');
      g.addColorStop(0.56, '#e83a3a'); g.addColorStop(0.575, '#14305a'); g.addColorStop(0.75, '#3d7cc0'); g.addColorStop(1, '#bfe6ff');
      x.fillStyle = g; x.fillText(txt, 0, y);
      x.lineWidth = Math.max(1, size * 0.028); x.strokeStyle = 'rgba(255,255,255,0.55)'; x.strokeText(txt, 0, y);
      // snow lying on top of the letters
      x.fillStyle = '#ffffff';
      const r = G.RNG(5);
      let acc = 0;
      for (let i = 0; i < txt.length; i++) {
        const lw = x.measureText(txt[i]).width;
        const lx = -w / 2 + acc + lw * 0.5 + size * 0.06;
        acc += lw;
        if (txt[i] === 'V' || txt[i] === 'O' || txt[i] === ' ') continue;
        const cw = lw * (0.3 + r() * 0.12);
        x.beginPath();
        x.ellipse(lx - lw * 0.02, y - size * 0.72, cw, size * 0.05, 0, Math.PI, TAU);
        x.ellipse(lx - lw * 0.02, y - size * 0.72, cw, size * 0.02, 0, 0, Math.PI);
        x.fill();
        if (r() < 0.5) { x.beginPath(); x.ellipse(lx + cw * (r() - 0.5), y - size * 0.69, size * 0.018, size * 0.045, 0, 0, TAU); x.fill(); }
      }
      return { key, c, w: W, h: H, ox, oy, tw: w };
    },
    // a blurred picture without shadowBlur or filters: paint at 1/f of the size, soften with a few offset copies,
    // then scale up with smoothing. W, H and blur in canvas pixels; paint(ctx, scale) draws at full size * scale.
    soft(W, H, blur, paint) {
      const d = Math.max(1, blur / 2);
      const sw = Math.max(2, Math.ceil(W / d)), sh = Math.max(2, Math.ceil(H / d));
      const a = document.createElement('canvas'); a.width = sw; a.height = sh;
      const ax = a.getContext('2d');
      paint(ax, sw / W);
      const b = document.createElement('canvas'); b.width = sw; b.height = sh;
      const bx = b.getContext('2d');
      bx.globalAlpha = 0.2;
      for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) bx.drawImage(a, ox, oy);
      const c = document.createElement('canvas'); c.width = Math.ceil(W); c.height = Math.ceil(H);
      const cx = c.getContext('2d');
      cx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in cx) cx.imageSmoothingQuality = 'high';
      cx.drawImage(b, 0, 0, W, H);
      return c;
    },
    buttonBody(w, h, r, primary, pressed, focused, off, round) {
      const k = G.rs, u = G.u;
      const key = [w.toFixed(1), h.toFixed(1), r.toFixed(1), primary, pressed, focused, off, round, k, u.toFixed(3)].join('|');
      let e = btnCache.get(key);
      if (e) return e;
      const m = primary ? Math.ceil(18 * u) : 2;
      const W = w + 2 * m, H = h + 2 * m;
      const c = document.createElement('canvas');
      c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
      const x = c.getContext('2d');
      if (primary) {
        // the warm glow under the main button
        const glow = UI.soft(W * k, H * k, 16 * u * k, (gx, f) => { gx.scale(f * k, f * k); UI.rr(gx, m, m, w, h, r); gx.fillStyle = 'rgba(255,120,80,0.45)'; gx.fill(); });
        x.drawImage(glow, 0, 0);
      }
      x.setTransform(k, 0, 0, k, m * k, m * k);
      if (primary) {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, pressed ? '#c8283a' : '#ff5a5a'); g.addColorStop(1, pressed ? '#801020' : '#c41e34');
        UI.rr(x, 0, 0, w, h, r); x.fillStyle = g; x.fill();
      } else {
        UI.rr(x, 0, 0, w, h, r);
        x.fillStyle = off ? 'rgba(14,20,50,0.6)' : pressed ? 'rgba(60,80,150,0.85)' : 'rgba(26,36,86,0.78)'; x.fill();
      }
      UI.rr(x, 0.5, 0.5, w - 1, h - 1, r);
      x.lineWidth = focused ? 2.2 : 1; x.strokeStyle = focused ? '#ffd36a' : primary ? 'rgba(255,210,200,0.7)' : 'rgba(170,200,255,0.35)'; x.stroke();
      const hg = x.createLinearGradient(0, 0, 0, h * 0.5);
      hg.addColorStop(0, 'rgba(255,255,255,0.18)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      if (round) { x.save(); UI.rr(x, 0, 0, w, h, r); x.clip(); x.fillStyle = hg; x.fillRect(1, 1, w - 2, h * 0.5); x.restore(); }
      else { UI.rr(x, 1, 1, w - 2, h * 0.5, Math.min(r, h * 0.24)); x.fillStyle = hg; x.fill(); }
      e = { c, m };
      cacheSet(btnCache, key, e, 64);
      return e;
    },
  });

  const iconCache = new Map(), btnCache = new Map(), rrCache = new Map();
  // a box in device pixels: [x0, y0, x1, y1, w, h]
  function snap(m, x, y, w, h) {
    const x0 = Math.round(m.a * x + m.e), x1 = Math.round(m.a * (x + w) + m.e);
    const y0 = Math.round(m.d * y + m.f), y1 = Math.round(m.d * (y + h) + m.f);
    return [x0, y0, x1, y1, Math.max(0, x1 - x0), Math.max(0, y1 - y0)];
  }
  // draws a template {c, L, T, R, B} (fixed edges; a 3 px uniform band in the middle, its centre pixel stretched)
  function nine(ctx, e, box) {
    const [x0, y0, x1, y1, bw, bh] = box;
    if (!bw || !bh) return;
    const c = e.c;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (e.whole) { ctx.drawImage(c, x0, y0); ctx.restore(); return; }
    const mw = bw - e.L - e.R, mh = bh - e.T - e.B;
    const sx = [0, e.L + 1, e.L + 3], sw = [e.L, 1, e.R], dx = [x0, x0 + e.L, x1 - e.R], dw = [e.L, mw, e.R];
    const sy = [0, e.T + 1, e.T + 3], sh = [e.T, 1, e.B], dy = [y0, y0 + e.T, y1 - e.B], dh = [e.T, mh, e.B];
    for (let j = 0; j < 3; j++) {
      if (dh[j] <= 0) continue;
      for (let i = 0; i < 3; i++) if (dw[i] > 0) ctx.drawImage(c, sx[i], sy[j], sw[i], sh[j], dx[i], dy[j], dw[i], dh[j]);
    }
    ctx.restore();
  }
  // a panel painted in device pixels: w x h, corner radius rd, highlight gd high, border lw
  function panelPic(w, h, rd, gd, a, lw) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w); c.height = Math.max(1, h);
    const x = c.getContext('2d');
    UI.rr(x, 0, 0, w, h, rd);
    x.fillStyle = `rgba(10,16,46,${a})`; x.fill();
    UI.rr(x, lw / 2, lw / 2, w - lw, h - lw, Math.max(0, rd - lw / 2));
    x.strokeStyle = 'rgba(170,200,255,0.28)'; x.lineWidth = lw; x.stroke();
    const g = x.createLinearGradient(0, 0, 0, Math.max(1, gd));
    g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    UI.rr(x, lw, lw, w - 2 * lw, Math.max(1, Math.min(gd, h - 2 * lw)), Math.max(0, rd - lw)); x.fillStyle = g; x.fill();
    return c;
  }
  function cacheSet(map, key, v, max) { map.set(key, v); if (map.size > max) map.delete(map.keys().next().value); }

  // ---------- FPS meter (Settings: tap the version number 5 times, or ?fps=1) ----------
  let ovT = -1, ovTxt = [];
  G.overlay = function (ctx) {
    if (!G.settings.fps) return;
    if (G.time - ovT > 0.5 || ovT < 0 || G.time < ovT) {
      ovT = G.time;
      const st = G.stats(90), Q = G.q();
      ovTxt = st ? [
        `${st.fps.toFixed(0)} fps   p95 ${st.p95.toFixed(1)} ms   js ${st.js.toFixed(1)} ms`,
        `${Q.id}${G.settings.quality === 'auto' ? ' (auto)' : ''}   ${G.canvas.width}x${G.canvas.height}  x${G.rs.toFixed(2)}   ${G.statLine ? G.statLine() : ''}`,
      ] : [];
      const lg = G.perf.log[G.perf.log.length - 1];
      if (lg) ovTxt.push('last: ' + lg);
    }
    if (!ovTxt.length) return;
    const u = Math.min(G.u, 1.2), fs = 12 * u, lh = fs * 1.35;
    ctx.font = `600 ${Math.round(fs)}px ui-monospace, Menlo, Consolas, 'Roboto Mono', monospace`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    let w = 0;
    for (const l of ovTxt) w = Math.max(w, ctx.measureText(l).width);
    const x = G.safe.l + 8, y = G.H - G.safe.b - ovTxt.length * lh - 16;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, y, w + 14, ovTxt.length * lh + 8);
    ctx.fillStyle = '#b8ffb0';
    ovTxt.forEach((l, i) => ctx.fillText(l, x + 7, y + 5 + i * lh));
  };

  // ---------- menu behaviour shared by the scenes: this.buttons, this.focus ----------
  G.Menu = {
    menuDown(ptr) {
      const b = (this.buttons || []).find((q) => !q.hidden && UI.inRect(q, ptr.x, ptr.y));
      if (b) { ptr.btn = b; this.pressedBtn = b; this.focus = this.buttons.indexOf(b); }
      return !!b;
    },
    menuUp(ptr, cancel) {
      const b = ptr.btn;
      this.pressedBtn = null;
      if (!b || cancel) return false;
      if (UI.inRect({ x: b.x - 12, y: b.y - 12, w: b.w + 24, h: b.h + 24 }, ptr.x, ptr.y)) { G.audio.sfx(b.sfx || 'select'); b.action(); return true; }
      return false;
    },
    menuKey(code, down) {
      if (!down || !this.buttons || !this.buttons.length) return false;
      const vis = this.buttons.filter((b) => !b.hidden);
      const n = vis.length;
      let i = Math.max(0, vis.indexOf(this.buttons[this.focus]));
      if (code === 'ArrowDown' || code === 'ArrowRight' || code === 'Tab') { i = (i + 1) % n; this.focus = this.buttons.indexOf(vis[i]); G.audio.sfx('blip'); return true; }
      if (code === 'ArrowUp' || code === 'ArrowLeft') { i = (i - 1 + n) % n; this.focus = this.buttons.indexOf(vis[i]); G.audio.sfx('blip'); return true; }
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'GpA' || code === 'Space') { const b = vis[i]; if (b) { G.audio.sfx(b.sfx || 'select'); b.action(); } return true; }
      return false;
    },
    drawButtons(ctx) {
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      this.buttons.forEach((b, i) => { if (!b.hidden) UI.button(ctx, b, this.pressedBtn === b, kb && i === this.focus); });
    },
  };
  G.menuScene = (o) => Object.assign(Object.create(G.Menu), { focus: 0, buttons: [] }, o);
})();
