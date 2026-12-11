'use strict';
/* UI helpers: text, frosted panels, buttons with icons, a tiny menu controller (touch, mouse, keyboard),
   and the logo. All sizes in CSS pixels scaled by G.u. */
(function () {
  const G = window.G;
  const TAU = Math.PI * 2;
  const FAMILY = "system-ui, Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

  const UI = (G.ui = {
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
    measure(ctx, s, size, weight) { ctx.font = UI.font(size, weight); return ctx.measureText(s).width; },
    // fit text into a width by shrinking the font
    fitSize(ctx, s, size, maxW, weight) { const w = UI.measure(ctx, s, size, weight); return w > maxW ? Math.max(8, size * (maxW / w)) : size; },
    panel(ctx, x, y, w, h, r, alpha) {
      UI.rr(ctx, x, y, w, h, r == null ? 14 * G.u : r);
      ctx.fillStyle = `rgba(10,16,46,${alpha == null ? 0.72 : alpha})`; ctx.fill();
      ctx.strokeStyle = 'rgba(170,200,255,0.28)'; ctx.lineWidth = 1; ctx.stroke();
      const g = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 40 * G.u));
      g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      UI.rr(ctx, x + 1, y + 1, w - 2, Math.min(h, 40 * G.u), r == null ? 14 * G.u : r); ctx.fillStyle = g; ctx.fill();
    },
    dim(ctx, a) { ctx.fillStyle = `rgba(3,6,22,${a})`; ctx.fillRect(0, 0, G.W, G.H); },
    button(ctx, b, pressed, focused) {
      const u = G.u, r = b.round ? b.h / 2 : Math.min(12 * u, b.h / 2.4);
      const y = b.y + (pressed ? 2 : 0);
      ctx.save();
      if (b.primary) {
        ctx.shadowColor = 'rgba(255,120,80,0.45)'; ctx.shadowBlur = 16 * u;
        const g = ctx.createLinearGradient(0, y, 0, y + b.h);
        g.addColorStop(0, pressed ? '#c8283a' : '#ff5a5a'); g.addColorStop(1, pressed ? '#801020' : '#c41e34');
        UI.rr(ctx, b.x, y, b.w, b.h, r); ctx.fillStyle = g; ctx.fill();
      } else {
        UI.rr(ctx, b.x, y, b.w, b.h, r);
        ctx.fillStyle = b.on === false ? 'rgba(14,20,50,0.6)' : pressed ? 'rgba(60,80,150,0.85)' : 'rgba(26,36,86,0.78)'; ctx.fill();
      }
      ctx.restore();
      UI.rr(ctx, b.x + 0.5, y + 0.5, b.w - 1, b.h - 1, r);
      ctx.lineWidth = focused ? 2.2 : 1; ctx.strokeStyle = focused ? '#ffd36a' : b.primary ? 'rgba(255,210,200,0.7)' : 'rgba(170,200,255,0.35)'; ctx.stroke();
      const hg = ctx.createLinearGradient(0, y, 0, y + b.h * 0.5);
      hg.addColorStop(0, 'rgba(255,255,255,0.18)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      UI.rr(ctx, b.x + 1, y + 1, b.w - 2, b.h * 0.5, Math.min(r, b.h * 0.24)); if (b.round) { ctx.save(); UI.rr(ctx, b.x, y, b.w, b.h, r); ctx.clip(); UI.rr(ctx, b.x + 1, y + 1, b.w - 2, b.h * 0.5, 0); ctx.fillStyle = hg; ctx.fill(); ctx.restore(); } else { ctx.fillStyle = hg; ctx.fill(); }
      const label = typeof b.label === 'function' ? b.label() : b.label;
      const fs = b.fs || (b.big ? 22 : 15) * u;
      if (b.icon && !label) { UI.icon(ctx, b.icon, b.x + b.w / 2, y + b.h / 2, Math.min(b.w, b.h) * 0.42, '#ffffff'); return; }
      if (b.icon && b.stack) {
        UI.icon(ctx, b.icon, b.x + b.w / 2, y + b.h * 0.4, Math.min(b.w, b.h) * 0.26, '#ffffff');
        const s2 = UI.fitSize(ctx, label, 11 * u, b.w - 8, 800);
        UI.text(ctx, label, b.x + b.w / 2, y + b.h * 0.8, { size: s2, weight: 800, align: 'center', spacing: 0.6, color: '#e8eeff', sd: 1 });
        return;
      }
      let tx = b.x + b.w / 2;
      if (b.icon) {
        const tw = UI.measure(ctx, label, fs, 800), iw = fs * 1.2;
        UI.icon(ctx, b.icon, tx - (tw + iw) / 2 + iw * 0.4, y + b.h / 2, fs * 0.55, '#ffffff');
        tx += iw / 2;
      }
      const s = UI.fitSize(ctx, label, fs, b.w - 16 * u - (b.icon ? fs * 1.2 : 0), 800);
      UI.text(ctx, label, tx, y + b.h / 2 + 1, { size: s, weight: 800, align: 'center', spacing: 0.8, color: b.on === false ? '#8892b8' : '#ffffff' });
    },
    // simple line icons
    icon(ctx, name, x, y, s, col) {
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
          ctx.font = UI.font(s * 0.7, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('3', 0, 0.27 * s); break;
        case 'music': L([[-0.2, 0.5], [-0.2, -0.6], [0.6, -0.8], [0.6, 0.3]]); ctx.beginPath(); ctx.ellipse(-0.4 * s, 0.5 * s, 0.25 * s, 0.18 * s, -0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(0.4 * s, 0.3 * s, 0.25 * s, 0.18 * s, -0.3, 0, TAU); ctx.fill(); break;
        case 'sound': ctx.beginPath(); ctx.moveTo(-0.7 * s, -0.25 * s); ctx.lineTo(-0.35 * s, -0.25 * s); ctx.lineTo(0.05 * s, -0.65 * s); ctx.lineTo(0.05 * s, 0.65 * s); ctx.lineTo(-0.35 * s, 0.25 * s); ctx.lineTo(-0.7 * s, 0.25 * s); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(0.05 * s, 0, 0.45 * s, -0.8, 0.8); ctx.stroke(); break;
        case 'check': L([[-0.6, 0.05], [-0.15, 0.5], [0.65, -0.5]]); break;
        case 'lock': ctx.fillRect(-0.55 * s, -0.1 * s, 1.1 * s, 0.85 * s); ctx.beginPath(); ctx.arc(0, -0.15 * s, 0.35 * s, Math.PI, TAU); ctx.stroke(); break;
        case 'star': G.starPath(ctx, 0, 0.05 * s, 0.8 * s, 0.35 * s, 5, -Math.PI / 2); ctx.fill(); break;
        case 'gift': ctx.fillRect(-0.6 * s, -0.25 * s, 1.2 * s, 0.95 * s); ctx.fillRect(-0.7 * s, -0.5 * s, 1.4 * s, 0.3 * s); ctx.fillStyle = '#ffd34a'; ctx.fillRect(-0.1 * s, -0.5 * s, 0.2 * s, 1.2 * s); ctx.beginPath(); ctx.ellipse(-0.22 * s, -0.62 * s, 0.22 * s, 0.13 * s, -0.5, 0, TAU); ctx.ellipse(0.22 * s, -0.62 * s, 0.22 * s, 0.13 * s, 0.5, 0, TAU); ctx.fill(); break;
        case 'info': ctx.beginPath(); ctx.arc(0, 0, 0.75 * s, 0, TAU); ctx.stroke(); L([[0, -0.05], [0, 0.42]]); ctx.beginPath(); ctx.arc(0, -0.35 * s, 0.09 * s, 0, TAU); ctx.fill(); break;
        default: break;
      }
      ctx.restore();
    },
    // the title logo: frosty letters with snow on top and a star
    logo(ctx, cx, cy, size, t) {
      const txt = 'KJELKENATT';
      ctx.save();
      ctx.font = `900 italic ${Math.round(size)}px ${FAMILY}`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = size * 0.02 + 'px';
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const w = ctx.measureText(txt).width;
      const y = cy + size * 0.36;
      ctx.shadowColor = 'rgba(120,200,255,0.55)'; ctx.shadowBlur = size * 0.35;
      ctx.fillStyle = 'rgba(8,14,44,0.9)';
      ctx.fillText(txt, cx + size * 0.04, y + size * 0.06);
      ctx.shadowBlur = 0;
      const g = ctx.createLinearGradient(0, cy - size * 0.4, 0, cy + size * 0.4);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#d8ecff'); g.addColorStop(1, '#7fb6ff');
      ctx.fillStyle = g; ctx.fillText(txt, cx, y);
      ctx.lineWidth = Math.max(1, size * 0.025); ctx.strokeStyle = 'rgba(30,50,120,0.6)'; ctx.strokeText(txt, cx, y);
      // snow lying on top of the letters
      ctx.fillStyle = '#ffffff';
      const r = G.RNG(5);
      let acc = 0;
      for (let i = 0; i < txt.length; i++) {
        const lw = ctx.measureText(txt[i]).width;
        const lx = cx - w / 2 + acc + lw * 0.5 + size * 0.11;
        acc += lw;
        if (txt[i] === 'J' || txt[i] === 'A') continue;
        const cw = lw * (0.34 + r() * 0.12);
        ctx.beginPath();
        ctx.ellipse(lx - lw * 0.04, cy - size * 0.355, cw, size * 0.045, 0, Math.PI, TAU);
        ctx.ellipse(lx - lw * 0.04, cy - size * 0.355, cw, size * 0.02, 0, 0, Math.PI);
        ctx.fill();
        if (r() < 0.5) { ctx.beginPath(); ctx.ellipse(lx + cw * (r() - 0.5), cy - size * 0.33, size * 0.018, size * 0.04, 0, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
      // a twinkling star after the last letter
      const sx = cx + w / 2 + size * 0.12, sy = cy - size * 0.38;
      const tw = 0.8 + 0.2 * Math.sin((t || 0) * 3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const S = G.art.spr;
      ctx.drawImage(S.gold, sx - size * 0.5 * tw, sy - size * 0.5 * tw, size * tw, size * tw);
      ctx.restore();
      ctx.fillStyle = '#fff6c8'; G.starPath(ctx, sx, sy, size * 0.16 * tw, size * 0.06 * tw, 4, (t || 0) * 0.3); ctx.fill();
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      return w;
    },
  });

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
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'GpA') { const b = vis[i]; if (b) { G.audio.sfx(b.sfx || 'select'); b.action(); } return true; }
      return false;
    },
    drawButtons(ctx) {
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      this.buttons.forEach((b, i) => { if (!b.hidden) UI.button(ctx, b, this.pressedBtn === b, kb && i === this.focus); });
    },
  };
  G.menuScene = (o) => Object.assign(Object.create(G.Menu), { focus: 0, buttons: [] }, o);
})();
