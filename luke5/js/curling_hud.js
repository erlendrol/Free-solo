'use strict';
/* CURLING HUD — buttons per state and the 2D layer: setup menu, scoreboard, the slingshot (band, weight meter with
   zones, the turn button), sweeping meter and stamina, the skip's calls, the count after each stone, the hot-seat
   card, the end summary, the results with statistics and records, the pause menu. Sizes in CSS px scaled by G.u. */
(function () {
  const G = window.G;
  const C = G.CURL, UI = G.ui, ev = G.events.curling;
  // the words in the player's language (KAL, js/lang.js); the scoreboard in the hall keeps its Norwegian team names
  const L = (no, en) => KAL.t(no, en);
  const TEAMS = [{ name: L('RØD', 'RED'), col: '#ff4a3a', dim: '#a8281e' }, { name: L('GUL', 'YELLOW'), col: '#ffcc22', dim: '#a8841a' }];
  const LEVELN = { lett: L('LETT', 'EASY'), middels: L('MIDDELS', 'MEDIUM'), vanskelig: L('VANSKELIG', 'HARD') };
  const ASSISTN = { full: 'FULL', half: L('HALV', 'HALF'), off: L('AV', 'OFF') };
  const MANUAL = L('SELV', 'MANUAL'), PCT = L(' %', '%');
  const T = (ctx, s, x, y, o) => UI.text(ctx, s, x, y, o);

  Object.assign(ev, {
    layout() {
      const u = G.u, W = G.W, H = G.H, S = this.st, sf = G.safe;
      const B = [];
      const pauseBtn = () => ({ x: W - sf.r - 54 * u, y: sf.t + 10 * u, w: 44 * u, h: 44 * u, icon: 'pause', round: true, action: () => this.onBack() });
      if (S === 'setup') this.layoutSetup(B);
      else if (S === 'pause') {
        const bw = Math.min(300 * u, W - 40), bh = Math.min(50 * u, (H - 140 * u) / 5), x = (W - bw) / 2;
        let y = H / 2 - bh * 2.4;
        B.push({ x, y, w: bw, h: bh, label: L('FORTSETT', 'RESUME'), icon: 'play', primary: true, action: () => this.resume() }); y += bh * 1.25;
        B.push({ x, y, w: bw, h: bh, label: () => L('HJELPELINJER: ', 'GUIDES: ') + ASSISTN[this.assist], icon: 'help', action: () => { this.assist = { full: 'half', half: 'off', off: 'full' }[this.assist]; this.cfg.assist = this.assist; G.store.set('curl_setup', this.cfg); } }); y += bh * 1.25;
        B.push({ x, y, w: bw, h: bh, label: () => L('SVEIPING: ', 'SWEEPING: ') + (this.autoSweep ? 'AUTO' : MANUAL), icon: 'hat', action: () => { this.autoSweep = !this.autoSweep; this.cfg.sweep = this.autoSweep ? 'auto' : 'selv'; G.store.set('curl_setup', this.cfg); } }); y += bh * 1.25;
        B.push({ x, y, w: bw, h: bh, label: L('AVSLUTT KAMPEN', 'QUIT THE MATCH'), icon: 'back', action: () => { this.m = null; this.setState('setup'); } });
      } else if (S === 'result') {
        const bw = Math.min(220 * u, (W - 60) / 2), bh = 50 * u, y = H - sf.b - bh - 16 * u;
        B.push({ x: W / 2 - bw - 8 * u, y, w: bw, h: bh, label: L('NY KAMP', 'NEW MATCH'), icon: 'restart', primary: true, action: () => this.start(this.lastStart || { seats: this.seatsFromCfg(), ends: this.cfg.ends, stones: this.cfg.stones, level: this.cfg.level, assist: this.cfg.assist, sweep: this.cfg.sweep }) });
        B.push({ x: W / 2 + 8 * u, y, w: bw, h: bh, label: this.p.onDone ? L('FERDIG', 'DONE') : L('MENY', 'MENU'), icon: 'list', action: () => this.afterMatch() });
      } else if (S !== 'intro') {
        B.push(pauseBtn());
        if (S === 'run' || S === 'deliver' || S === 'think') B.push({ x: W - sf.r - 54 * u, y: sf.t + 62 * u, w: 44 * u, h: 44 * u, label: '»', round: true, fs: 22 * u, action: () => { this.ff = !this.ff; } });
      }
      this.buttons = B;
      // the turn button (aim): bottom left
      const r = 38 * u;
      this.turnBtn = { x: sf.l + 16 * u, y: H - sf.b - 2 * r - 16 * u, w: 2 * r, h: 2 * r };
    },
    layoutSetup(B) {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, c = this.cfg;
      const save = () => G.store.set('curl_setup', c);
      const port = H > W * 1.05;
      // landscape: a column on the left (the scene shows on the right); portrait: centred
      const colW = port ? Math.min(W - 24, 520 * u) : Math.min(W * 0.56, 560 * u);
      const x0 = port ? (W - colW) / 2 : sf.l + Math.max(16, W * 0.035);
      // a low screen (a phone on its side): a smaller heading and lower rows, so START stays on the screen
      const low = !port && H < 430 * u;
      const top = sf.t + (port ? 108 : low ? 68 : 86) * u, startH = Math.max(40 * u, 44), desc = 22 * u;
      const avail = H - top - sf.b - startH - desc - 18 * u;
      const rowH = G.clamp(avail / (7 * 1.26), 18, 44 * u), gap = rowH * 0.26;
      this.setupBox = { x: x0 - 12 * u, y: top - 14 * u, w: colW + 24 * u, h: 7 * (rowH + gap) + startH + desc + 22 * u, port, low };
      let y = top;
      const lab = Math.min(118 * u, colW * 0.26);
      const fs = Math.min(15 * u, rowH * 0.42);
      const opts = (label, vals, get, set, names) => {
        const bw = (colW - lab - gap * (vals.length - 1)) / vals.length;
        vals.forEach((v, i) => B.push({ x: x0 + lab + i * (bw + gap), y, w: bw, h: rowH, fs, label: names ? names[i] : String(v), on: () => get() === v, rowLabel: i === 0 ? label : null, action: () => { set(v); save(); this.layout(); } }));
        y += rowH + gap;
      };
      opts(L('SPILLERE', 'PLAYERS'), [1, 2, 3, 4], () => c.n, (v) => { c.n = v; });
      // the players: tap to switch team
      const pw = (colW - lab - gap * 3) / 4;
      for (let i = 0; i < 4; i++) {
        const on = i < c.n;
        B.push({ x: x0 + lab + i * (pw + gap), y, w: pw, h: rowH, fs, hidden: !on, label: () => L('S', 'P') + (i + 1) + ' ' + TEAMS[c.teams[i] || 0].name, team: c.teams[i] || 0, rowLabel: i === 0 ? L('LAG', 'TEAMS') : null, action: () => { c.teams[i] = 1 - (c.teams[i] || 0); save(); this.layout(); } });
      }
      y += rowH + gap;
      opts('CPU', ['lett', 'middels', 'vanskelig'], () => c.level, (v) => { c.level = v; }, [LEVELN.lett, LEVELN.middels, LEVELN.vanskelig]);
      opts(L('OMGANGER', 'ENDS'), [4, 6, 8], () => c.ends, (v) => { c.ends = v; });
      opts(L('STEINER', 'STONES'), [8, 6, 4], () => c.stones, (v) => { c.stones = v; }, [L('8 PER LAG', '8 PER TEAM'), '6', '4']);
      opts(L('HJELP', 'HELP'), ['full', 'half', 'off'], () => c.assist, (v) => { c.assist = v; }, [ASSISTN.full, ASSISTN.half, ASSISTN.off]);
      opts(L('SVEIPING', 'SWEEPING'), ['selv', 'auto'], () => c.sweep, (v) => { c.sweep = v; }, [MANUAL, 'AUTO']);
      const bw = Math.min(260 * u, colW - lab);
      this.descY = y + desc * 0.45;
      B.push({ x: x0 + lab + (colW - lab - bw) / 2, y: y + desc, w: bw, h: startH, label: 'START', icon: 'play', primary: true, big: true, action: () => this.startFromSetup() });
      B.push({ x: W - sf.r - 56 * u, y: sf.t + 10 * u, w: 44 * u, h: 44 * u, icon: 'back', round: true, action: () => this.onBack() });
      this.focus = B.length - 2;
    },
    startFromSetup() {
      const c = this.cfg;
      const p = { seats: this.seatsFromCfg(), ends: c.ends, stones: c.stones, level: c.level, assist: c.assist, sweep: c.sweep };
      this.lastStart = p;
      G.maybeFullscreen();
      this.start(p);
    },

    // ---------- drawing ----------
    render(ctx) {
      const S = this.st, u = G.u;
      if (S === 'setup') { this.drawSetup(ctx); this.drawButtons(ctx); return; }
      if (!this.m) return;
      if (S !== 'result') this.drawScore(ctx);
      if (S === 'aim') this.drawAim(ctx);
      if (S === 'think') this.drawThink(ctx);
      if (S === 'run') this.drawSweep(ctx);
      if (S === 'settle' || S === 'endsum') this.drawCount(ctx);
      if (S === 'intro') this.drawIntro(ctx);
      if (S === 'pass') this.drawPass(ctx);
      if (S === 'endsum') this.drawEnd(ctx);
      if (S === 'result') this.drawResult(ctx);
      if (S === 'replay') this.banner(ctx, L('REPRISE', 'REPLAY'), L('trykk for å hoppe over', 'tap to skip'), G.H - G.safe.b - 40 * u, '#ffd36a');
      this.drawMsgs(ctx);
      if (S === 'pause') { UI.dim(ctx, 0.55); T(ctx, L('PAUSE', 'PAUSED'), G.W / 2, G.H / 2 - 150 * u, { size: 30 * u, weight: 900, align: 'center', spacing: 3 }); }
      this.drawButtons(ctx);
    },
    drawButtons(ctx) {
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      for (let i = 0; i < this.buttons.length; i++) {
        const b = this.buttons[i];
        if (b.hidden) continue;
        const on = typeof b.on === 'function' ? b.on() : b.on;
        const bb = Object.assign({}, b, { on: on === false ? false : undefined, primary: b.primary || on === true });
        if (b.team != null) bb.primary = false;
        UI.button(ctx, bb, this.pressedBtn === b, kb && i === this.focus);
        if (b.team != null) { ctx.fillStyle = TEAMS[b.team].col; ctx.fillRect(b.x + 6 * G.u, b.y + b.h - 6 * G.u, b.w - 12 * G.u, 3 * G.u); }
        if (b.rowLabel) T(ctx, b.rowLabel, b.x - 12 * G.u, b.y + b.h / 2, { size: 13 * G.u, weight: 800, align: 'right', color: '#c8d4f0', spacing: 1 });
      }
    },
    drawSetup(ctx) {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, bx = this.setupBox;
      if (!bx) return;
      UI.panel(ctx, bx.x, bx.y, bx.w, bx.h, 16 * u, 0.62);
      const tx = bx.port ? W / 2 : bx.x + 12 * u, al = bx.port ? 'center' : 'left';
      const ty = sf.t + (bx.port ? 44 : bx.low ? 25 : 34) * u, ts = (bx.low ? 26 : 34) * u;
      T(ctx, 'CURLING', tx, ty, { size: ts, weight: 900, align: al, spacing: 6, color: '#ffffff' });
      T(ctx, L('FROSTHEIM CURLINGKLUBB · ISEN PÅ VATNET', 'FROSTHEIM CURLING CLUB · ICE ON THE LAKE'), tx, ty + (bx.low ? 21 : 27) * u, { size: (bx.low ? 10 : 11) * u, weight: 700, align: al, spacing: 2, color: '#a8ffd8' });
      const R = G.store.get('curl_records', {});
      if (R.played) {
        const won = R.won || {};
        const s = L(`KAMPER ${R.played} · SEIRE L ${won.lett || 0} / M ${won.middels || 0} / V ${won.vanskelig || 0}`, `MATCHES ${R.played} · WINS E ${won.lett || 0} / M ${won.middels || 0} / H ${won.vanskelig || 0}`) + (R.bestPct ? L(' · BESTE ', ' · BEST ') + R.bestPct + PCT : '') + (R.buttons ? L(' · KNAPPER ', ' · BUTTONS ') + R.buttons : '');
        // under the panel where there is room for a line; on a low screen beside the heading instead
        const under = bx.y + bx.h + 14 * u;
        if (under <= H - sf.b - 7 * u) T(ctx, s, bx.port ? W / 2 : bx.x + bx.w / 2, under, { size: 10 * u, weight: 700, align: 'center', color: '#9fb0d8' });
        else if (!bx.port) {
          const lx = tx + UI.measure(ctx, 'CURLING', ts, 900) + 7 * 6 + 18 * u, rx = bx.x + bx.w - 6 * u;
          if (rx - lx > 120 * u) T(ctx, s, rx, ty + 2 * u, { size: UI.fitSize(ctx, s, 10 * u, rx - lx, 700), weight: 700, align: 'right', color: '#9fb0d8' });
        }
      }
      // who plays whom
      const seats = this.seatsFromCfg();
      const humans = [0, 1].map((t) => seats.filter((s) => s.team === t && s.human).length);
      const desc = humans[0] && humans[1] ? L(`${humans[0]} MOT ${humans[1]} · BEGGE LAG ER SPILLERE`, `${humans[0]} VS ${humans[1]} · BOTH TEAMS ARE PLAYERS`) : `${humans[0] || humans[1]}${L(' MOT ', ' VS ')}CPU (${LEVELN[this.cfg.level]})`;
      const st = this.buttons[this.buttons.length - 2];
      if (st) T(ctx, desc, st.x + st.w / 2, this.descY, { size: 11 * u, weight: 800, align: 'center', color: '#ffd36a', spacing: 1 });
    },
    // the scoreboard pill: RØD 2 – 1 GUL, the end, the hammer, stones left
    drawScore(ctx) {
      const u = G.u, m = this.m, sf = G.safe;
      const w = 236 * u, h = 52 * u, x = sf.l + 10 * u, y = sf.t + 8 * u;
      UI.panel(ctx, x, y, w, h, 12 * u, 0.62);
      const endTxt = m.over ? L('SLUTT', 'FINAL') : (m.end >= m.baseEnds ? L('EKSTRA', 'EXTRA END') : `${L('OMGANG', 'END')} ${m.end + 1}/${m.baseEnds}`);
      for (let t = 0; t < 2; t++) {
        const cx = x + (t === 0 ? 14 * u : w - 14 * u);
        T(ctx, TEAMS[t].name, cx, y + 17 * u, { size: 13 * u, weight: 900, align: t === 0 ? 'left' : 'right', color: TEAMS[t].col, spacing: 1 });
        T(ctx, String(m.score[t]), x + w / 2 + (t === 0 ? -16 * u : 16 * u), y + 21 * u, { size: 24 * u, weight: 900, align: 'center' });
        // stones left
        const left = m.left(t);
        for (let k = 0; k < m.per; k++) {
          const dx = (t === 0 ? 1 : -1) * (k * 7 * u), px = cx + dx + (t === 0 ? 3 * u : -3 * u);
          ctx.fillStyle = k < left ? TEAMS[t].col : 'rgba(255,255,255,0.15)';
          ctx.fillRect(px - 2.5 * u, y + 34 * u, 5 * u, 5 * u);
        }
        if (m.hammer === t && !m.over) T(ctx, '◆', x + w / 2 + (t === 0 ? -42 * u : 42 * u), y + 21 * u, { size: 11 * u, weight: 900, align: 'center', color: '#ffe9a8' });
      }
      T(ctx, '–', x + w / 2, y + 21 * u, { size: 18 * u, weight: 900, align: 'center', color: '#c8d4f0' });
      T(ctx, endTxt, x + w / 2, y + 43 * u, { size: 10 * u, weight: 800, align: 'center', color: '#c8d4f0', spacing: 1 });
      // whose stone
      const S = this.st;
      if ((S === 'aim' || S === 'think' || S === 'deliver' || S === 'run') && this.seat) {
        const t = m.team();
        const who = this.seat.human ? this.seat.name : 'CPU · ' + LEVELN[this.level];
        // on its own small plate: the team's colour alone is hard to read against the stands
        const s = `${TEAMS[t].name} · ${who} · ${L('STEIN', 'STONE')} ${m.stoneNo() + 1}/${m.per}`;
        const tw = UI.measure(ctx, s, 11 * u, 800) + s.length * 0.6;
        UI.panel(ctx, x, y + h + 4 * u, Math.max(w, tw + 20 * u), 22 * u, 9 * u, 0.62);
        T(ctx, s, x + 10 * u, y + h + 15.5 * u, { size: 11 * u, weight: 800, color: TEAMS[t].col, spacing: 0.6 });
      }
    },
    drawAim(ctx) {
      const u = G.u, W = G.W, H = G.H, a = this.aim, sf = G.safe;
      if (!a) return;
      const team = this.m.team(), col = TEAMS[team].col;
      // the turn button: a stone seen from above with its handle and the rotation arrow
      const b = this.turnBtn, cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.w / 2;
      UI.panel(ctx, b.x - 6 * u, b.y - 6 * u, b.w + 12 * u, b.h + 30 * u, 14 * u, 0.55);
      ctx.fillStyle = '#7d8494'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9aa2b2'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2); ctx.fill();
      const ang = this.t * 1.6 * a.turn;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.fillStyle = col; ctx.fillRect(-r * 0.44, -r * 0.09, r * 0.8, r * 0.18); ctx.fillRect(-r * 0.44, -r * 0.13, r * 0.14, r * 0.26);
      ctx.restore();
      // the arrow (cached icon-like strokes are small: fine)
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2 * u; ctx.beginPath();
      const a0 = -Math.PI * 0.85, a1 = -Math.PI * 0.15;
      if (a.turn > 0) ctx.arc(cx, cy, r * 0.88, a0, a1); else ctx.arc(cx, cy, r * 0.88, a1, a0, true);
      ctx.stroke();
      const ae = a.turn > 0 ? a1 : a0, ex = cx + Math.cos(ae) * r * 0.88, ey = cy + Math.sin(ae) * r * 0.88;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(ex + (a.turn > 0 ? 6 : -6) * u, ey - 1 * u); ctx.lineTo(ex - (a.turn > 0 ? 3 : -3) * u, ey - 7 * u); ctx.lineTo(ex - (a.turn > 0 ? 3 : -3) * u, ey + 6 * u); ctx.fill();
      T(ctx, a.turn > 0 ? L('INN ↻ HØYRE', 'IN ↻ RIGHT') : L('UT ↺ VENSTRE', 'OUT ↺ LEFT'), cx, b.y + b.h + 12 * u, { size: 10 * u, weight: 900, align: 'center', spacing: 0.5 });
      // the weight meter on the right
      const mh = Math.min(H * 0.52, 330 * u), mw = 16 * u, mx = W - sf.r - 34 * u, my = H / 2 - mh / 2 + 24 * u;
      UI.panel(ctx, mx - 8 * u, my - 8 * u, mw + 16 * u, mh + 16 * u, 10 * u, 0.5);
      const wy = (w) => my + mh - w * mh;
      const ice = this.aimIce();
      const zone = (y0, y1) => [C.vToW(C.vForDist(y0 - C.REL_Y, ice), ice), C.vToW(C.vForDist(y1 - C.REL_Y, ice), ice)];
      const zones = [[zone(C.Y_MIN, C.HOG + C.R), '#5a1a1a'], [zone(C.HOG + C.R, -C.HOUSE - C.R), '#2a4a9a'], [zone(-C.HOUSE - C.R, C.BACK + C.R), '#dfe8ff'], [zone(C.BACK + C.R, C.Y_MAX), '#6a7088'], [[C.W_DRAW, 0.75], '#e09030'], [[0.75, 1], '#e04a30']];
      for (const [[w0, w1], c] of zones) { ctx.fillStyle = c; ctx.fillRect(mx, wy(w1), mw, wy(w0) - wy(w1)); }
      // the house rings on the meter
      const hz = zone(-C.HOUSE, C.HOUSE);
      ctx.fillStyle = '#c8202c'; const r4 = zone(-C.R4, C.R4); ctx.fillRect(mx + 3 * u, wy(r4[1]), mw - 6 * u, wy(r4[0]) - wy(r4[1]));
      const tee = C.vToW(C.vForDist(-C.REL_Y, ice), ice);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(mx - 4 * u, wy(tee) - 1, mw + 8 * u, 2);
      void hz;
      // marker
      const my2 = wy(a.w);
      ctx.fillStyle = col; ctx.fillRect(mx - 10 * u, my2 - 2 * u, mw + 20 * u, 4 * u);
      T(ctx, C.weightName(a.w), mx - 14 * u, my2, { size: 12 * u, weight: 900, align: 'right', color: col, spacing: 0.5 });
      T(ctx, L('VEKT', 'WEIGHT'), mx + mw / 2, my - 18 * u, { size: 10 * u, weight: 900, align: 'center', color: '#c8d4f0', spacing: 1 });
      // the slingshot band while pulling
      if (a.pulling) {
        const p = [...G.input.pointers.values()].find((q) => q.id === a.pid);
        if (p) {
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2 * u;
          ctx.beginPath(); ctx.moveTo(a.x0 - 16 * u, a.y0); ctx.lineTo(p.x, p.y); ctx.lineTo(a.x0 + 16 * u, a.y0); ctx.stroke();
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.x0 - 16 * u, a.y0, 4 * u, 0, Math.PI * 2); ctx.arc(a.x0 + 16 * u, a.y0, 4 * u, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#9aa2b2'; ctx.beginPath(); ctx.arc(p.x, p.y, 15 * u, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = col; ctx.fillRect(p.x - 9 * u, p.y - 2.5 * u, 18 * u, 5 * u);
          // the direction it flies (opposite the pull)
          const dx = a.x0 - p.x, dy = a.y0 - p.y, L = Math.hypot(dx, dy);
          if (L > 10) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([5 * u, 6 * u]); ctx.beginPath(); ctx.moveTo(a.x0, a.y0); ctx.lineTo(a.x0 + dx / L * Math.min(120 * u, L), a.y0 + dy / L * Math.min(120 * u, L)); ctx.stroke(); ctx.setLineDash([]); }
          ctx.globalAlpha = 1;
        }
      } else if (!this.shownHelp || this.stT < 1.2) {
        // a hand showing the gesture
        const k = (this.t % 2.2) / 2.2, hx = W / 2, hy = H * 0.62 + G.smooth(Math.min(1, k * 1.6)) * 90 * u;
        ctx.globalAlpha = k < 0.8 ? 0.85 : (1 - k) * 4;
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(hx, hy, 13 * u, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(hx, H * 0.62); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.globalAlpha = 1;
        T(ctx, L('DRA TILBAKE  ·  SLIPP = KAST', 'PULL BACK  ·  RELEASE = THROW'), W / 2, H * 0.62 - 28 * u, { size: 14 * u, weight: 900, align: 'center', spacing: 1 });
        T(ctx, L('ned = lenger  ·  til siden = linja  ·  steinen = skru', 'down = longer  ·  sideways = line  ·  stone = turn'), W / 2, H * 0.62 - 10 * u, { size: 11 * u, weight: 700, align: 'center', color: '#c8d4f0' });
      }
      // the skip's broom on the far line: a tag at its screen position
      const p = G.CR.toScreen([a.broom, 1.25, 0.55]);
      if (p) { T(ctx, '▼', p.x, p.y - 6 * u, { size: 12 * u, weight: 900, align: 'center', color: col }); }
    },
    drawThink(ctx) {
      const u = G.u, t = this.m.team();
      if (!this.plan) T(ctx, `${TEAMS[t].name} ${L('TENKER', 'IS THINKING')}` + '.'.repeat(1 + Math.floor(this.t * 3) % 3), G.W / 2, G.H - G.safe.b - 34 * u, { size: 15 * u, weight: 900, align: 'center', color: TEAMS[t].col, spacing: 1 });
    },
    drawSweep(ctx) {
      const u = G.u, W = G.W, H = G.H, sf = G.safe;
      if (!this.shotHuman || this.autoSweep) {
        if (this.sweepFx > 0.05) T(ctx, L('SVEIPER', 'SWEEPING'), W / 2, H - sf.b - 24 * u, { size: 13 * u, weight: 900, align: 'center', color: '#c8d4f0', spacing: 2 });
        return;
      }
      const w = Math.min(300 * u, W * 0.6), h = 14 * u, x = (W - w) / 2, y = H - sf.b - 46 * u;
      UI.panel(ctx, x - 10 * u, y - 24 * u, w + 20 * u, h + 46 * u, 12 * u, 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x, y, w, h);
      const e = this.sweepFx || 0;
      ctx.fillStyle = e > 0.75 ? '#ff7a4a' : e > 0.4 ? '#ffd36a' : '#a8ffd8'; ctx.fillRect(x, y, w * e, h);
      T(ctx, e > 0.05 ? (e > 0.7 ? L('HARDT!', 'HARDER!') : L('SVEIP', 'SWEEP')) : L('GNI SKJERMEN FOR Å SVEIPE', 'RUB THE SCREEN TO SWEEP'), W / 2, y - 11 * u, { size: 12 * u, weight: 900, align: 'center', spacing: 1.5 });
      // the two sweepers' stamina
      const st = this.sweepers ? this.sweepers.st : [1, 1];
      for (let k = 0; k < 2; k++) {
        const bx = x + (k ? w / 2 + 4 * u : 0), bw = w / 2 - 4 * u;
        ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(bx, y + h + 6 * u, bw, 4 * u);
        ctx.fillStyle = st[k] > 0.3 ? '#7ad0ff' : '#ff6a5a'; ctx.fillRect(bx, y + h + 6 * u, bw * st[k], 4 * u);
      }
    },
    // after a stone: who is lying how many, numbers over the counting stones
    drawCount(ctx) {
      const u = G.u, s = this.m.sim;
      if (this.st === 'endsum') return;
      const c = s.count();
      if (c.team >= 0) {
        for (let k = 0; k < c.n; k++) {
          const i = c.order[k], p = G.CR.toScreen([s.x[i], 0.32, -s.y[i]]);
          if (p) T(ctx, String(k + 1), p.x, p.y - 8 * u, { size: 15 * u, weight: 900, align: 'center', color: TEAMS[c.team].col });
        }
        this.banner(ctx, `${TEAMS[c.team].name} ${L('LIGGER', 'LYING')} ${c.n}`, null, G.safe.t + 92 * u, TEAMS[c.team].col);
      } else this.banner(ctx, L('INGEN I HUSET', 'NOTHING IN THE HOUSE'), null, G.safe.t + 92 * u, '#c8d4f0');
      if (this.settleInfo && this.settleInfo.rating != null && this.stT < 3 && !this.demo) {
        const r = this.settleInfo.rating;
        T(ctx, (KAL.en ? ['MISS', 'WEAK', 'OK', 'GOOD', 'PERFECT'] : ['BOM', 'SVAK', 'GREI', 'GOD', 'PERFEKT'])[r], G.W / 2, G.safe.t + 118 * u, { size: 12 * u, weight: 900, align: 'center', color: ['#ff8a7a', '#ffb07a', '#e8e8ff', '#a8ffd8', '#ffd36a'][r], spacing: 2 });
      }
    },
    banner(ctx, a, b, y, col) {
      const u = G.u, W = G.W;
      const w = Math.max(UI.measure(ctx, a, 20 * u, 900) + 40 * u, b ? UI.measure(ctx, b, 12 * u, 700) + 40 * u : 0);
      UI.panel(ctx, (W - w) / 2, y - 20 * u, w, (b ? 48 : 36) * u, 12 * u, 0.6);
      T(ctx, a, W / 2, y - 2 * u, { size: 20 * u, weight: 900, align: 'center', color: col || '#fff', spacing: 2 });
      if (b) T(ctx, b, W / 2, y + 17 * u, { size: 12 * u, weight: 700, align: 'center', color: '#c8d4f0' });
    },
    drawIntro(ctx) {
      const u = G.u, W = G.W, H = G.H, m = this.m;
      const k = G.smooth(this.stT / 0.6);
      ctx.globalAlpha = k;
      const pw = Math.min(460 * u, W - 30), ph = 170 * u, x = (W - pw) / 2, y = H / 2 - ph / 2;
      UI.panel(ctx, x, y, pw, ph, 16 * u, 0.7);
      T(ctx, 'CURLING', W / 2, y + 34 * u, { size: 30 * u, weight: 900, align: 'center', spacing: 5 });
      const l1 = L(`${m.baseEnds} OMGANGER · ${m.per} STEINER PER LAG`, `${m.baseEnds} ENDS · ${m.per} STONES PER TEAM`);
      const l2 = `${TEAMS[m.hammer].name} ${L('HAR HAMMEREN (SISTE STEIN)', 'HAS THE HAMMER (LAST STONE)')}`;
      T(ctx, l1, W / 2, y + 66 * u, { size: UI.fitSize(ctx, l1, 13 * u, pw - 24 * u - l1.length, 800), weight: 800, align: 'center', color: '#c8d4f0', spacing: 1 });
      T(ctx, l2, W / 2, y + 94 * u, { size: UI.fitSize(ctx, l2, 15 * u, pw - 24 * u - l2.length, 900), weight: 900, align: 'center', color: TEAMS[m.hammer].col, spacing: 1 });
      const ice = m.ice;
      const l3 = L(`ISEN I KVELD: ${G.fmt1(ice.T)} s FRA HOG TIL TEE · SVINGER ${G.fmt1(ice.curl)} m`, `TONIGHT'S ICE: ${G.fmt1(ice.T)} s HOG TO TEE · CURL ${G.fmt1(ice.curl)} m`);
      T(ctx, l3, W / 2, y + 124 * u, { size: UI.fitSize(ctx, l3, 12 * u, pw - 24 * u, 700), weight: 700, align: 'center', color: '#a8ffd8' });
      T(ctx, L('trykk for å starte', 'tap to start'), W / 2, y + 150 * u, { size: 11 * u, weight: 700, align: 'center', color: '#9fb0d8' });
      ctx.globalAlpha = 1;
    },
    drawPass(ctx) {
      const u = G.u, W = G.W, H = G.H, t = this.m.team();
      UI.dim(ctx, 0.45);
      const pw = Math.min(400 * u, W - 30), ph = 150 * u, x = (W - pw) / 2, y = H / 2 - ph / 2;
      UI.panel(ctx, x, y, pw, ph, 16 * u, 0.75);
      ctx.fillStyle = TEAMS[t].col; ctx.fillRect(x + 20 * u, y + 16 * u, pw - 40 * u, 4 * u);
      T(ctx, TEAMS[t].name, W / 2, y + 50 * u, { size: 34 * u, weight: 900, align: 'center', color: TEAMS[t].col, spacing: 4 });
      T(ctx, `${this.seat.name} – ${L('DIN TUR', 'YOUR TURN')}`, W / 2, y + 90 * u, { size: 17 * u, weight: 900, align: 'center', spacing: 1 });
      T(ctx, L(`stein ${this.m.stoneNo() + 1} av ${this.m.per} · trykk for å kaste`, `stone ${this.m.stoneNo() + 1} of ${this.m.per} · tap to throw`), W / 2, y + 120 * u, { size: 12 * u, weight: 700, align: 'center', color: '#c8d4f0' });
    },
    drawEnd(ctx) {
      const u = G.u, W = G.W, H = G.H, m = this.m, r = this.endResult;
      const pw = Math.min(520 * u, W - 24), rows = 2, cw = Math.min(34 * u, (pw - 150 * u) / Math.max(1, m.ends + 1));
      const ph = 210 * u, x = (W - pw) / 2, y = Math.max(G.safe.t + 70 * u, H / 2 - ph / 2);
      UI.panel(ctx, x, y, pw, ph, 16 * u, 0.75);
      const title = r.team < 0 ? `${L('BLANK OMGANG', 'BLANK END')} – ${TEAMS[m.hammer].name} ${L('BEHOLDER HAMMEREN', 'KEEPS THE HAMMER')}` : (r.team === 1 - m.hammer ? `${TEAMS[r.team].name} ${L('TAR', 'SCORES')} ${r.pts}` : `${TEAMS[r.team].name} ${L('STJELER', 'STEALS')} ${r.pts}`);
      // (after scoreEnd the hammer has already moved to the team that did not score)
      const t2 = r.team < 0 ? title : `${TEAMS[r.team].name} ${L('TAR', 'SCORES')} ${r.pts}`;
      T(ctx, `${L('OMGANG', 'END')} ${r.end + 1}`, W / 2, y + 26 * u, { size: 12 * u, weight: 800, align: 'center', color: '#c8d4f0', spacing: 2 });
      T(ctx, t2, W / 2, y + 54 * u, { size: UI.fitSize(ctx, t2, 22 * u, pw - 24 * u - t2.length, 900), weight: 900, align: 'center', color: r.team < 0 ? '#ffffff' : TEAMS[r.team].col, spacing: 1 });
      if (r.extra) T(ctx, L('UAVGJORT – EKSTRA OMGANG!', 'TIED – EXTRA END!'), W / 2, y + 80 * u, { size: 13 * u, weight: 900, align: 'center', color: '#ffd36a' });
      // the scorecard
      const gx = x + 96 * u, gy = y + 104 * u;
      for (let e = 0; e < m.ends; e++) T(ctx, String(e + 1), gx + cw * (e + 0.5), gy, { size: 11 * u, weight: 800, align: 'center', color: '#9fb0d8' });
      T(ctx, L('SUM', 'TOTAL'), gx + cw * (m.ends + 0.7), gy, { size: 11 * u, weight: 800, align: 'center', color: '#9fb0d8' });
      for (let t = 0; t < rows; t++) {
        const ry = gy + 28 * u + t * 30 * u;
        T(ctx, TEAMS[t].name, x + 20 * u, ry, { size: 15 * u, weight: 900, color: TEAMS[t].col });
        for (let e = 0; e < m.endPts.length; e++) T(ctx, String(m.endPts[e][t]), gx + cw * (e + 0.5), ry, { size: 15 * u, weight: 900, align: 'center', color: m.endPts[e][t] ? '#fff' : '#5a6888' });
        T(ctx, String(m.score[t]), gx + cw * (m.ends + 0.7), ry, { size: 18 * u, weight: 900, align: 'center' });
        if (m.hammer === t) T(ctx, '◆', x + 74 * u, ry, { size: 11 * u, weight: 900, align: 'center', color: '#ffe9a8' });
      }
      if (this.stT > 0.6) T(ctx, L('trykk for å fortsette', 'tap to continue'), W / 2, y + ph - 14 * u, { size: 11 * u, weight: 700, align: 'center', color: '#9fb0d8' });
    },
    drawResult(ctx) {
      const u = G.u, W = G.W, H = G.H, m = this.m, R = this.result, sf = G.safe;
      if (!R) return;
      const pw = Math.min(560 * u, W - 20), bottom = this.buttons.length ? this.buttons[0].y - 10 * u : H - 20;
      // as tall as what it holds (the score, the ends, a line per player, the records), in the middle over the buttons
      const top = sf.t + 12 * u, need = (206 + 22 * R.seats.length) * u;
      const ph = Math.min(Math.max(200 * u, bottom - top), need);
      const y = top + Math.max(0, (bottom - top - ph) / 2);
      const x = (W - pw) / 2;
      UI.panel(ctx, x, y, pw, ph, 16 * u, 0.86);
      const w = R.winner;
      T(ctx, `${TEAMS[w].name} ${L('VINNER', 'WINS')}`, W / 2, y + 34 * u, { size: 28 * u, weight: 900, align: 'center', color: TEAMS[w].col, spacing: 3 });
      T(ctx, `${m.score[0]} – ${m.score[1]}`, W / 2, y + 70 * u, { size: 30 * u, weight: 900, align: 'center' });
      // ends
      const cw = Math.min(30 * u, (pw - 80 * u) / Math.max(1, m.endPts.length));
      const gx = W / 2 - cw * m.endPts.length / 2;
      for (let t = 0; t < 2; t++) for (let e = 0; e < m.endPts.length; e++) T(ctx, String(m.endPts[e][t]), gx + cw * (e + 0.5), y + 100 * u + t * 20 * u, { size: 13 * u, weight: 800, align: 'center', color: m.endPts[e][t] ? TEAMS[t].col : '#5a6888' });
      // statistics per player
      let yy = y + 150 * u;
      T(ctx, L('TREFFPROSENT', 'SHOT PERCENTAGE'), W / 2, yy, { size: 11 * u, weight: 800, align: 'center', color: '#9fb0d8', spacing: 2 });
      yy += 22 * u;
      const lh = Math.min(22 * u, (y + ph - yy - 30 * u) / Math.max(1, R.seats.length));
      for (const s of R.seats) {
        if (yy > y + ph - 36 * u) break;
        T(ctx, (s.human ? s.name : 'CPU ' + LEVELN[R.level]), x + 30 * u, yy, { size: 13 * u, weight: 800, color: TEAMS[s.team].col });
        T(ctx, s.shots + L(' kast', s.shots === 1 ? ' throw' : ' throws'), x + pw * 0.58, yy, { size: 12 * u, weight: 700, align: 'right', color: '#c8d4f0' });
        T(ctx, s.pct + PCT, x + pw - 30 * u, yy, { size: 15 * u, weight: 900, align: 'right' });
        yy += lh;
      }
      const rec = this.records;
      if (rec) {
        const s = L(`kamper ${rec.played} · beste treffprosent ${rec.bestPct || 0} % · knapper ${rec.buttons || 0}`, `matches ${rec.played} · best shot percentage ${rec.bestPct || 0}% · buttons ${rec.buttons || 0}`) + (R.buttons ? L(` · ${R.buttons} PERFEKT${R.buttons > 1 ? 'E' : ''} I KVELD!`, ` · ${R.buttons} ON THE BUTTON TONIGHT!`) : '');
        T(ctx, s, W / 2, y + ph - 16 * u, { size: UI.fitSize(ctx, s, 11 * u, pw - 20 * u, 700), weight: 700, align: 'center', color: '#a8ffd8' });
      }
    },
    drawMsgs(ctx) {
      const u = G.u, W = G.W;
      let y = Math.max(G.H * 0.3, G.safe.t + 150 * u);
      for (const q of this.msgs) {
        const a = Math.min(1, q.t * 6, (q.dur - q.t) * 3);
        const sc = q.big ? 1 + 0.25 * Math.exp(-q.t * 6) : 1;
        T(ctx, q.text, W / 2, y, { size: (q.big ? 30 : 17) * u * sc, weight: 900, align: 'center', color: q.col, alpha: a, spacing: q.big ? 4 : 1.5 });
        y += (q.big ? 38 : 26) * u;
      }
      // the skip's calls
      for (const c of this.calls) {
        const a = Math.min(1, (1.2 - c.t) * 3), s = 1 + 0.4 * Math.exp(-c.t * 9);
        T(ctx, c.text, W / 2, G.H * 0.44, { size: 40 * u * s, weight: 900, align: 'center', color: TEAMS[c.team].col, alpha: a, spacing: 3 });
      }
    },
  });
})();
