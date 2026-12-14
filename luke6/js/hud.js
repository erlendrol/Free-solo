'use strict';
/* HUD — what the pilot needs, drawn in 2D over the town: the task (with the ribbon colour), the clock (and the
   penalty seconds), fuel and hull, the loads delivered, an arrow at the screen edge when the target is out of sight,
   a warning under the sleigh when it comes down too fast, the two touch halves glowing when an engine is lit,
   messages that pop up and fade, and the teaching prompts on the first two levels. */
(function () {
  const G = window.G;
  const UI = G.ui, TAU = Math.PI * 2;
  const BAND = { red: 'rødt bånd', gold: 'gullbånd', blue: 'blått bånd', green: 'grønt bånd', white: 'hvitt bånd', pink: 'rosa bånd' };
  const DEF = { red: 'røde', gold: 'gule', blue: 'blå', green: 'grønne', white: 'hvite', pink: 'rosa' };
  G.BAND = BAND; G.COLDEF = DEF;
  const css = (c, a) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a == null ? 1 : a})`;
  G.css = css;
  G.fmtT = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1).replace('.', ','); };

  // the loads by name, definite form ("pakken", "kassa" ...)
  G.DEFN = { gift: 'pakken', star: 'stjerna', tree: 'juletreet', crate: 'kassa', pot: 'gryta' };
  const H = (G.HUD = {
    taskText(run) {
      const M = run.M, T = M.task(), W = run.W;
      if (T.kind === 'deliver') {
        const Z = T.Z;
        if (Z.kind === 'chimney') return { t: 'Senk ' + (G.DEFN[T.C.kind] || 'lasten') + ' ned i pipa med ' + (BAND[T.C.tag] || 'bånd'), col: G.TAG[T.C.tag] };
        if (Z.kind === 'top') return { t: 'Sett stjerna på toppen av juletreet', col: G.TAG.gold };
        if (T.C.kind === 'tree') return { t: 'Sett juletreet ned i foten på torget', col: G.TAG.green };
        if (T.C.kind === 'pot') return { t: 'Sett gryta på kanten ved restauranten', col: G.TAG.gold };
        if (T.C.kind === 'crate') return { t: 'Sett kassa ned i det ' + DEF[T.C.tag] + ' feltet på lagertaket', col: G.TAG[T.C.tag] };
        return { t: 'Sett ' + (G.DEFN[T.C.kind] || 'lasten') + ' ned i det ' + DEF[T.C.tag] + ' feltet', col: G.TAG[T.C.tag] };
      }
      if (T.kind === 'pickup') {
        const kinds = {}; for (const c of T.list) kinds[c.kind] = (kinds[c.kind] || 0) + 1;
        const k = Object.keys(kinds);
        const nm = { gift: ['pakken', 'en pakke'], star: ['stjerna', 'stjerna'], tree: ['juletreet', 'juletreet'], crate: ['kassa', 'en kasse'], pot: ['gryta', 'gryta'] };
        const one = T.list.length === 1;
        let s = 'Hent ' + (k.length === 1 ? nm[k[0]][one ? 0 : 1] : 'neste last');
        if (M.nDeliver > 1) s += '  (' + M.nDone + '/' + M.nDeliver + ' levert)';
        return { t: s, col: null };
      }
      if (T.kind === 'wait') return { t: 'Lasten blir hentet tilbake …', col: null };
      if (T.kind === 'visit') return { t: 'Land på plattform ' + T.pad.id, col: [1, 1, 1] };
      if (W.finish === 'S') return { t: 'Land på plattformen på toppen', col: [1, 0.85, 0.4] };
      if (W.finish === 'F') return { t: 'Fly hjem og land – god jul!', col: [1, 0.85, 0.4] };
      return { t: 'Fly hjem og land på verkstedet', col: [1, 0.85, 0.4] };
    },
    // the current target in the world (for the edge arrow)
    target(run) {
      const M = run.M, T = M.task(), F = run.F;
      if (T.kind === 'deliver') return { x: T.Z.x, y: T.Z.y, col: G.TAG[T.C.tag] || [1, 1, 1] };
      if (T.kind === 'pickup') { let b = null; for (const c of T.list) if (!b || Math.abs(c.x - F.x) < Math.abs(b.x - F.x)) b = c; return b ? { x: b.x, y: b.y, col: G.TAG[b.tag] || [1, 1, 1] } : null; }
      if (T.kind === 'visit' || T.kind === 'finish') return { x: T.pad.x, y: T.pad.y, col: [1, 0.85, 0.4] };
      return null;
    },
    draw(ctx, run, g) {
      const u = G.u, sf = G.safe, W = G.W, Hh = G.H, F = run.F, M = run.M;
      const pad = 10 * u, top = sf.t + pad, left = sf.l + pad, right = W - sf.r - pad;
      if (!run.bot) H.halves(ctx, g);
      H.warn(ctx, F, g);
      // --- pick-up hint: a ring around the load the hook is close to ---
      if (F.near && !F.hook && !run.bot && g.nearP) {
        const p = g.nearP, k = G.clamp(1 - (F.near.d - 2.2) / 5, 0, 1), rr = (18 + 6 * Math.sin(G.time * 6)) * u;
        ctx.strokeStyle = `rgba(255,230,140,${0.35 + 0.5 * k})`; ctx.lineWidth = 2 * u;
        ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.stroke();
      }
      // --- the edge arrow ---
      const T = H.target(run);
      if (T && !F.dead) H.edge(ctx, T.x, T.y, T.col, Math.round(Math.hypot(T.x - F.x, T.y - F.y)) + ' m');
      if (run.bot) return;
      // --- the top row: task (left), clock (middle), pause (right) ---
      const narrow = W < 620 * u;
      const tt = H.taskText(run);
      const bw = 44 * u;
      g.pauseBtn = { x: right - bw, y: top, w: bw, h: bw, icon: 'pause', round: true };
      UI.button(ctx, g.pauseBtn, false, false);
      // clock
      const clockY = top + bw / 2;
      const ts = G.fmtT(M.total);
      const cx = narrow ? right - bw - 10 * u - 60 * u : W / 2;
      UI.text(ctx, ts, cx, clockY, { size: 24 * u, weight: 900, align: 'center', color: M.started ? '#ffffff' : '#c8d4ff' });
      if (M.penalty > 0) UI.text(ctx, '+' + M.penalty + ' s', cx, clockY + 20 * u, { size: 12 * u, weight: 800, align: 'center', color: '#ff8a7a' });
      // whose turn it is in a duel (and the time to beat)
      if (g.tag) {
        const ty = clockY + (M.penalty > 0 ? 38 : 22) * u;
        UI.text(ctx, g.tag.text, cx, ty, { size: 12 * u, weight: 900, align: 'center', color: g.tag.col, spacing: 1 });
        if (g.tag.sub) UI.text(ctx, g.tag.sub, cx, ty + 16 * u, { size: 11.5 * u, weight: 800, align: 'center', color: '#dfe8ff' });
      }
      // task panel
      const tw = narrow ? right - left - bw - 140 * u : Math.min(W * 0.36, 430 * u);
      const lines = UI.wrap(ctx, tt.t, tw - 26 * u, 15 * u, 800).slice(0, 2);
      const ph = 30 * u + lines.length * 19 * u;
      UI.panel(ctx, left, top, tw, ph, 12 * u, 0.6);
      if (tt.col) { ctx.fillStyle = css(tt.col, 0.95); ctx.fillRect(left + 8 * u, top + 9 * u, 4 * u, ph - 18 * u); }
      UI.text(ctx, run.W.name + '  ·  ' + run.W.def.place.toUpperCase(), left + 18 * u, top + 15 * u, { size: 10.5 * u, weight: 800, color: '#ffd36a', spacing: 1.2 });
      lines.forEach((l, i) => UI.text(ctx, l, left + 18 * u, top + 34 * u + i * 19 * u, { size: 15 * u, weight: 800 }));
      // gauges: fuel and hull
      const gy = top + ph + 8 * u, gw = Math.min(tw, 230 * u), gh = 9 * u;
      const fuel = F.fuel / F.fuelMax, low = fuel < 0.25, bl = low && Math.sin(G.time * 10) > 0;
      UI.icon(ctx, 'fuel', left + 9 * u, gy + gh / 2, 7 * u, low ? (bl ? '#ff6050' : '#ffd36a') : '#ffffff');
      H.bar(ctx, left + 22 * u, gy, gw - 22 * u, gh, fuel, low ? (bl ? '#ff5040' : '#ffb040') : '#7ef0a0');
      const hull = 1 - G.clamp(F.dmg / 100, 0, 1);
      H.bar(ctx, left + 22 * u, gy + gh + 6 * u, gw - 22 * u, gh, hull, hull < 0.35 ? '#ff6050' : hull < 0.7 ? '#ffc060' : '#9ec8ff');
      UI.icon(ctx, 'sled', left + 9 * u, gy + gh * 1.5 + 6 * u, 7 * u, '#ffffff');
      // deliveries done (little parcels)
      if (M.nDeliver > 0) {
        const n = M.nDeliver, s = 14 * u, y = gy + gh * 2 + 20 * u;
        let i = 0;
        for (const C of F.cargo) if (C.zone) {
          const x = left + 10 * u + i * (s + 6 * u), c = G.TAG[C.tag] || [1, 1, 1], done = C.state === 'done';
          ctx.globalAlpha = done ? 1 : 0.35;
          UI.icon(ctx, C.kind === 'star' ? 'star' : 'gift', x, y, s * 0.55, css(c));
          ctx.globalAlpha = 1;
          if (done) UI.icon(ctx, 'check', x + s * 0.45, y + s * 0.35, s * 0.3, '#ffffff');
          i++;
        }
      }
      H.msgs(ctx, g.msgs);
      // --- teaching prompts ---
      if (g.hint) {
        const a = G.clamp(g.hintA, 0, 1);
        // at the bottom edge, out of the way of the sleigh and what lies below it
        const fs = 15 * u, lh = 20 * u;
        const lines2 = UI.wrap(ctx, g.hint, Math.min(W - 60 * u, 640 * u), fs, 800);
        const hh = lines2.length * lh + 14 * u, hw = Math.min(W - 30 * u, 680 * u), hy = Hh - sf.b - hh - 10 * u;
        ctx.globalAlpha = a;
        UI.panel(ctx, W / 2 - hw / 2, hy, hw, hh, 12 * u, 0.66);
        ctx.globalAlpha = 1;
        lines2.forEach((l, i) => UI.text(ctx, l, W / 2, hy + 7 * u + lh * 0.55 + i * lh, { size: fs, weight: 800, align: 'center', alpha: a, color: '#fff3d6' }));
      }
    },
    // the two touch halves glow at the bottom corners when an engine burns (and say which is which at first)
    halves(ctx, g) {
      const u = G.u, W = G.W, Hh = G.H;
      if (!G.input.touchSeen) return;
      const k = [g.inL ? 1 : 0, g.inR ? 1 : 0];
      for (let i = 0; i < 2; i++) {
        const x = i ? W : 0, y = Hh, r = Math.min(W, Hh) * 0.55;
        const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
        const a = 0.05 + k[i] * 0.22;
        gr.addColorStop(0, `rgba(255,150,60,${a})`); gr.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = gr; ctx.fillRect(i ? W - r : 0, Hh - r, r, r);
      }
      if (g.showHalves > 0) {
        const a = Math.min(1, g.showHalves);
        ctx.fillStyle = `rgba(255,255,255,${0.05 * a})`; ctx.fillRect(W / 2 - 1, Hh * 0.25, 2, Hh * 0.7);
        const sw = G.settings.mirror;
        UI.text(ctx, sw ? 'HØYRE MOTOR' : 'VENSTRE MOTOR', W * 0.25, Hh * 0.62, { size: 13 * u, weight: 800, align: 'center', alpha: 0.75 * a, spacing: 1.5 });
        UI.text(ctx, sw ? 'VENSTRE MOTOR' : 'HØYRE MOTOR', W * 0.75, Hh * 0.62, { size: 13 * u, weight: 800, align: 'center', alpha: 0.75 * a, spacing: 1.5 });
      }
    },
    // the warning under the sleigh: coming down too fast near the ground
    warn(ctx, F, g) {
      const u = G.u;
      if (!F.dead && F.vy < -3.6 && g.gap < 7 && g.sp) {
        const p = g.sp, bl = (Math.sin(G.time * 20) > 0);
        ctx.strokeStyle = bl ? 'rgba(255,70,60,0.95)' : 'rgba(255,200,80,0.8)'; ctx.lineWidth = 3 * u;
        for (let i = 0; i < 2; i++) { const yy = p.y + 26 * u + i * 9 * u; ctx.beginPath(); ctx.moveTo(p.x - 12 * u, yy); ctx.lineTo(p.x, yy + 8 * u); ctx.lineTo(p.x + 12 * u, yy); ctx.stroke(); }
      }
    },
    // an arrow at the screen edge towards a point out of sight (with a label: the distance); small: a marker only.
    // Returns true when it drew one (the point is out of sight)
    edge(ctx, wx, wy, col, label, small) {
      const u = G.u, sf = G.safe, W = G.W, Hh = G.H;
      const p = G.R.toScreen([wx, wy, 0]);
      const m = (small ? 22 : 34) * u, x0 = sf.l + m, x1 = W - sf.r - m, y0 = sf.t + (small ? 70 : 90) * u, y1 = Hh - sf.b - m;
      if (!p || (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)) return false;
      const cx = W / 2, cy = Hh / 2, dx = p.x - cx, dy = p.y - cy;
      const k = Math.min(Math.abs((dx > 0 ? x1 - cx : x0 - cx) / (dx || 1e-6)), Math.abs((dy > 0 ? y1 - cy : y0 - cy) / (dy || 1e-6)));
      const ax = cx + dx * k, ay = cy + dy * k, ang = Math.atan2(dy, dx), q = small ? 0.62 : 1;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.fillStyle = typeof col === 'string' ? col : css(col, 0.95); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(16 * u * q, 0); ctx.lineTo(-10 * u * q, -12 * u * q); ctx.lineTo(-4 * u * q, 0); ctx.lineTo(-10 * u * q, 12 * u * q); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (label) UI.text(ctx, label, ax - Math.cos(ang) * 30 * u, ay - Math.sin(ang) * 24 * u, { size: 12 * u, weight: 800, align: 'center' });
      return true;
    },
    // messages that pop up in the upper middle and fade
    msgs(ctx, list, y0) {
      const u = G.u, W = G.W;
      let my = y0 || G.H * 0.3;
      for (const m of list) {
        const a = G.clamp(Math.min(m.t * 5, (m.life - m.t) * 2), 0, 1), sz = (m.big ? 34 : 19) * u;
        const s = UI.fitSize(ctx, m.text, sz, W - 40 * u, 900);
        UI.text(ctx, m.text, W / 2, my, { size: s, weight: 900, align: 'center', color: m.col || '#ffffff', alpha: a, spacing: m.big ? 2 : 0.5 });
        if (m.sub) UI.text(ctx, m.sub, W / 2, my + s * 0.85, { size: 14 * u, weight: 700, align: 'center', color: '#dfe8ff', alpha: a });
        my += s * 1.2 + (m.sub ? 20 * u : 0);
      }
    },
    bar(ctx, x, y, w, h, k, col) {
      UI.fillRR(ctx, x, y, w, h, h / 2, 'rgba(0,0,0,0.45)', 'rgba(255,255,255,0.25)', 1);
      if (k > 0.005) UI.fillRR(ctx, x + 1, y + 1, Math.max(h - 2, (w - 2) * G.clamp(k, 0, 1)), h - 2, (h - 2) / 2, col);
    },
  });
})();
