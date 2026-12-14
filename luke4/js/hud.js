'use strict';
/* The dashboard drawn on the 2D layer: time (big, top centre), the route and km to Trondheim (top left), the
   evening clock and outside temperature (top right), speed, gear and revs (bottom left), the radio (bottom
   right), shift paddles (manual, touch), touch hints, banners. Layout in CSS px, scaled by G.u. */
(function () {
  const G = window.G;
  const UI = () => G.ui;
  const H = (G.hud = {
    layout() {
      const u = G.u, s = G.safe, W = G.W, Hh = G.H;
      const top = s.t + 10 * u;
      const L = {};
      L.pause = { x: W - s.r - 54 * u, y: top, w: 44 * u, h: 44 * u, icon: 'pause', round: true };
      const rw = Math.min(240 * u, W * 0.42), rh = 46 * u;
      L.radio = { x: W - s.r - rw - 10 * u, y: Hh - s.b - rh - 10 * u, w: rw, h: rh };
      const pr = 30 * u;
      L.down = { x: s.l + 12 * u, y: top + 64 * u, w: pr * 2, h: pr * 2, label: '−' };
      L.up = { x: W - s.r - 12 * u - pr * 2, y: top + 64 * u, w: pr * 2, h: pr * 2, label: '+' };
      this.L = L;
      return L;
    },
    hit(x, y, manualTouch) {
      const L = this.L || this.layout();
      const inR = (r, pad) => x >= r.x - pad && x < r.x + r.w + pad && y >= r.y - pad && y < r.y + r.h + pad;
      if (inR(L.pause, 10)) return 'pause';
      if (inR(L.radio, 6)) return 'radio';
      if (manualTouch && inR(L.down, 12)) return 'down';
      if (manualTouch && inR(L.up, 12)) return 'up';
      return null;
    },
    speedText(v) { return G.settings.units === 'mph' ? Math.round(v * 2.23694) : Math.round(v * 3.6); },

    draw(ctx, sc) {
      const d = sc.d, p = d.p, u = G.u, W = G.W, Hh = G.H, s = G.safe, ui = UI();
      const L = this.L || this.layout();
      const top = s.t + 10 * u;
      // ---- time (top centre) ----
      if (d.mode === 'trip') {
        const tl = Math.ceil(d.timeLeft);
        const low = d.timeLeft < 10 && d.state === 'run';
        const blink = low && (G.time % 0.5) < 0.25;
        ui.text(ctx, KAL.t('TID', 'TIME'), W / 2, top + 8 * u, { size: 12 * u, weight: 800, align: 'center', spacing: 3, color: '#c9d6f5' });
        ui.text(ctx, String(tl), W / 2, top + 38 * u, { size: 46 * u, weight: 900, align: 'center', color: blink ? '#ff5050' : low ? '#ffb040' : '#ffffff', sd: 2.5 });
        if (sc.bonusT > 0) ui.text(ctx, '+' + sc.bonus + ' s', W / 2 + 46 * u, top + 30 * u, { size: 20 * u, weight: 900, align: 'left', color: '#7dffa8', alpha: Math.min(1, sc.bonusT) });
      } else {
        ui.text(ctx, KAL.t('ETAPPETID', 'LEG TIME'), W / 2, top + 8 * u, { size: 12 * u, weight: 800, align: 'center', spacing: 3, color: '#c9d6f5' });
        ui.text(ctx, G.fmtTime(d.legT, 1), W / 2, top + 36 * u, { size: 34 * u, weight: 900, align: 'center', color: '#ffffff', sd: 2 });
      }
      // ---- route (top left) ----
      const T = d.track, li = d.legIdx, leg = T.legs[Math.min(li, T.legs.length - 1)];
      const lx = s.l + 14 * u + (G.settings.gearbox === 'manual' && G.input.touchSeen ? 0 : 0);
      const lw = Math.min(200 * u, W * 0.3);
      ui.text(ctx, leg.def.name, lx, top + 8 * u, { size: ui.fitSize(ctx, leg.def.name, 14 * u, lw, 900), weight: 900, spacing: 1.5, color: '#ffffff' });
      // the trip as a bar with a dot per leg
      const by = top + 26 * u;
      ctx.fillStyle = 'rgba(10,16,46,0.6)'; ctx.fillRect(lx, by - 2 * u, lw, 4 * u);
      const n = T.legs.length;
      let prog = 0;
      for (let k = 0; k < n; k++) {
        const z0 = T.legStart[k] * G.SEG, len = T.legs[k].len;
        prog += G.clamp((p.z - z0) / len, 0, 1);
      }
      ctx.fillStyle = '#ffcf5a'; ctx.fillRect(lx, by - 2 * u, lw * (prog / n), 4 * u);
      for (let k = 0; k <= n; k++) { ctx.fillStyle = k <= li ? '#ffcf5a' : 'rgba(200,214,245,0.7)'; ctx.fillRect(lx + (lw * k) / n - 1.5 * u, by - 5 * u, 3 * u, 10 * u); }
      const km = Math.round(d.kmLeft());
      ui.text(ctx, d.mode === 'trip' ? 'TRONDHEIM ' + km + ' km' : leg.def.from + ' → ' + leg.def.to, lx, by + 15 * u, { size: 12 * u, weight: 700, color: '#c9d6f5' });
      // ---- clock and temperature (top right, left of pause) ----
      const rx = L.pause.x - 12 * u;
      if (d.mode === 'trip') {
        const clk = d.clock();
        const late = clk > 23 * 60 + 40;
        ui.text(ctx, G.fmtClock(clk), rx, top + 18 * u, { size: 24 * u, weight: 900, align: 'right', color: late ? '#ffb040' : '#ffffff' });
        ui.text(ctx, KAL.t('JULAFTEN  ', 'XMAS EVE  ') + this.temp(leg) + ' °C', rx, top + 40 * u, { size: 11 * u, weight: 800, align: 'right', spacing: 1, color: '#c9d6f5' });
      } else {
        ui.text(ctx, this.temp(leg) + ' °C', rx, top + 18 * u, { size: 20 * u, weight: 900, align: 'right', color: '#ffffff' });
      }
      ui.button(ctx, L.pause, sc.pressed === 'pause', false);
      // ---- speed, gear, revs (bottom left) ----
      const bx = s.l + 16 * u, byy = Hh - s.b - 14 * u;
      const spd = this.speedText(p.v);
      ui.text(ctx, String(spd), bx + 92 * u, byy - 20 * u, { size: 48 * u, weight: 900, align: 'right', color: '#ffffff', sd: 2.5 });
      ui.text(ctx, G.settings.units === 'mph' ? 'mph' : 'km/h', bx + 98 * u, byy - 12 * u, { size: 12 * u, weight: 800, color: '#c9d6f5' });
      const S = d.spec;
      const gx = bx + 142 * u, gy = byy - 46 * u;
      ui.fillRR(ctx, gx, gy, 38 * u, 40 * u, 8 * u, 'rgba(10,16,46,0.66)', 'rgba(170,200,255,0.35)', 1);
      const gear = S.ev ? 'D' : p.shiftT > 0 ? '·' : String(p.gear);
      ui.text(ctx, gear, gx + 19 * u, gy + 21 * u, { size: 26 * u, weight: 900, align: 'center', color: '#ffffff' });
      ui.text(ctx, S.ev ? 'EV' : d.gearbox === 'manual' ? 'MAN' : 'AUTO', gx + 19 * u, gy + 50 * u, { size: 9 * u, weight: 800, align: 'center', spacing: 1, color: '#c9d6f5' });
      // revs: a bar of segments, the last ones red; shift light
      const rw = 130 * u, rh = 7 * u, ry = byy - 4 * u;
      const frac = S.ev ? G.clamp(Math.abs(p.load), 0, 1) : G.clamp(p.rpm / S.limiter, 0, 1);
      const segs = 20;
      for (let k = 0; k < segs; k++) {
        const on = k / segs < frac;
        const red = !S.ev && k / segs > (S.redline - 600) / S.limiter;
        ctx.fillStyle = on ? (S.ev ? (p.load < 0 ? '#5affc8' : '#7ab8ff') : red ? '#ff4a3a' : k / segs > 0.6 ? '#ffd34a' : '#e8f0ff') : 'rgba(10,16,46,0.6)';
        ctx.fillRect(bx + k * (rw / segs), ry, rw / segs - 1.5 * u, rh);
      }
      if (!S.ev && p.rpm > S.redline - 250 && (G.time % 0.16) < 0.08) { ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.arc(bx + rw + 10 * u, ry + rh / 2, 5 * u, 0, Math.PI * 2); ctx.fill(); }
      // ---- radio (bottom right) ----
      const R = L.radio, st = G.STATIONS[G.audio.station] || G.STATIONS[0];
      ui.panel(ctx, R.x, R.y, R.w, R.h, 12 * u, sc.pressed === 'radio' ? 0.85 : 0.6);
      ui.icon(ctx, 'radio', R.x + 22 * u, R.y + R.h / 2, 9 * u, '#ffcf5a');
      const tw = R.w - 50 * u;
      ui.text(ctx, st.name + (st.freq !== '—' ? '  ' + st.freq : ''), R.x + 40 * u, R.y + 16 * u, { size: ui.fitSize(ctx, st.name + '  ' + st.freq, 13 * u, tw, 900), weight: 900, color: '#ffffff' });
      ui.text(ctx, st.id === 'off' ? KAL.t('bare motor', 'engine only') : '♪ ' + st.song, R.x + 40 * u, R.y + 33 * u, { size: ui.fitSize(ctx, '♪ ' + st.song, 11 * u, tw, 700), weight: 700, color: '#c9d6f5' });
      // ---- paddles ----
      if (sc.manualTouch) {
        for (const k of ['down', 'up']) {
          const b = L[k];
          ui.fillRR(ctx, b.x, b.y, b.w, b.h, b.w / 2, sc.pressed === k ? 'rgba(80,110,190,0.85)' : 'rgba(10,16,46,0.55)', 'rgba(170,200,255,0.5)', 1.5);
          ui.text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 30 * u, weight: 900, align: 'center', color: '#ffffff' });
        }
      }
      // ---- touch hints at the start ----
      if (sc.hintA > 0 && G.input.lastDevice === 'touch') {
        const a = Math.min(1, sc.hintA), yy = Hh * 0.62;
        const tilt = G.settings.steer === 'tilt';
        if (!tilt) {
          ui.text(ctx, '‹', W * 0.12, yy, { size: 80 * u, weight: 300, align: 'center', color: '#ffffff', alpha: 0.5 * a });
          ui.text(ctx, '›', W * 0.88, yy, { size: 80 * u, weight: 300, align: 'center', color: '#ffffff', alpha: 0.5 * a });
          ui.text(ctx, KAL.t('HOLD VENSTRE', 'HOLD LEFT'), W * 0.12, yy + 52 * u, { size: 12 * u, weight: 800, align: 'center', spacing: 1, color: '#ffffff', alpha: 0.7 * a });
          ui.text(ctx, KAL.t('HOLD HØYRE', 'HOLD RIGHT'), W * 0.88, yy + 52 * u, { size: 12 * u, weight: 800, align: 'center', spacing: 1, color: '#ffffff', alpha: 0.7 * a });
          ui.text(ctx, KAL.t('BEGGE = BREMS', 'BOTH = BRAKE'), W / 2, Hh * 0.9 - s.b, { size: 13 * u, weight: 800, align: 'center', spacing: 2, color: '#ffffff', alpha: 0.75 * a });
        } else ui.text(ctx, KAL.t('VIPP BRETTET FOR Å STYRE · TRYKK = BREMS', 'TILT TO STEER · TAP = BRAKE'), W / 2, Hh * 0.9 - s.b, { size: 13 * u, weight: 800, align: 'center', spacing: 1, color: '#ffffff', alpha: 0.75 * a });
      }
      // ---- banners ----
      for (const b of sc.banners) {
        const a = Math.min(1, b.t * 3, (b.life - b.t) * 2);
        if (a <= 0) continue;
        const y = Hh * (b.y || 0.3);
        if (b.big) {
          ui.text(ctx, b.text, W / 2, y, { size: ui.fitSize(ctx, b.text, 40 * u, W * 0.9, 900), weight: 900, align: 'center', spacing: 3, color: b.color || '#ffffff', alpha: a, sd: 3 });
          if (b.sub) ui.text(ctx, b.sub, W / 2, y + 34 * u, { size: ui.fitSize(ctx, b.sub, 16 * u, W * 0.9, 800), weight: 800, align: 'center', spacing: 1, color: '#e8eeff', alpha: a });
        } else {
          ui.text(ctx, b.text, W / 2, y, { size: ui.fitSize(ctx, b.text, 22 * u, W * 0.8, 900), weight: 900, align: 'center', spacing: 4, color: b.color || '#ffffff', alpha: a, sd: 2 });
          if (b.sub) ui.text(ctx, b.sub, W / 2, y + 22 * u, { size: 12 * u, weight: 700, align: 'center', spacing: 1, color: '#c9d6f5', alpha: a });
        }
      }
      // countdown
      if (d.state === 'count') {
        const c = Math.ceil(d.count - 0.2);
        const txt = c >= 1 && c <= 3 ? String(c) : '';
        if (txt) ui.text(ctx, txt, W / 2, Hh * 0.36, { size: 90 * u, weight: 900, align: 'center', color: '#ffffff', sd: 4 });
      } else if (sc.goT > 0) ui.text(ctx, KAL.t('KJØR!', 'GO!'), W / 2, Hh * 0.36, { size: 70 * u, weight: 900, align: 'center', spacing: 4, color: '#ffcf5a', alpha: Math.min(1, sc.goT * 2), sd: 4 });
    },
    temp(leg) { const t = leg.def.temp; return (t < 0 ? '−' : '') + Math.abs(t); },
  });
})();
