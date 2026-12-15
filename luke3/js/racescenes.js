'use strict';
/* NISSERENNET scenes: setup (four seats, one per screen corner), the race (pack camera, corner buttons, star
   gates, pop-ups, markers for riders off the screen), race results, championship standings and the podium with
   fireworks; the four CPU nisser racing behind the menus; and the race on several devices (racenet.js has the room
   and the lobby: here the host runs the race and the guests follow it).
   Drawing follows the renderer's rules: cached sprites and quads during the race, vector art only on menus. */
(function () {
  const G = window.G;
  const UI = () => G.ui;
  const Rn = () => G.render;
  const TAU = Math.PI * 2;
  // how far the pack camera may zoom out / in: at least ~15 px per metre (phones), at most ~26 or 0.95
  const zmin = (bp) => Math.max(0.5, 15 / bp), zmax = (bp) => Math.max(0.95, 26 / bp);
  const AHEAD = 7, BEHIND = 1.6;       // metres kept in view in front of the leader / behind the last one
  // the words shared by the setup, the race and the lobby (racenet.js), in the calendar's language
  const ord = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
  G.raceWords = {
    go: KAL.t('KJØR!', 'GO!'),
    mode: (cup, short) => (cup ? KAL.t(short ? 'MESTERSKAP · 4' : 'MESTERSKAP · 4 RENN', 'CUP · 4 RACES') : KAL.t('ENKELT RENN', 'SINGLE RACE')),
    raceNo: (k) => KAL.t('RENN ' + k + ' AV 4', 'RACE ' + k + ' OF 4'),
  };
  const RW = G.raceWords;

  // ---------- the setup, remembered ----------
  const DEF = { humans: [true, false, false, false], sleds: ['kjelke', 'ratt', 'akebrett', 'rumpe'], mode: 'single', level: 1 };
  G.loadRaceSetup = function () {
    const o = JSON.parse(JSON.stringify(DEF));
    const s = G.store.get('race', null);
    if (s && typeof s === 'object') {
      if (Array.isArray(s.humans) && s.humans.length === 4) o.humans = s.humans.map((v) => !!v);
      if (Array.isArray(s.sleds) && s.sleds.length === 4) o.sleds = s.sleds.map((v, i) => (G.SLEDS[v] ? v : DEF.sleds[i]));
      if (s.mode === 'cup' || s.mode === 'single') o.mode = s.mode;
      if (s.level === 0 || s.level === 1 || s.level === 2) o.level = s.level;
    }
    return o;
  };
  const saveSetup = (o) => G.store.set('race', o);
  const humansOf = (cfg) => [0, 1, 2, 3].filter((i) => cfg.humans[i]);

  // ---------- small cached pictures: sled icons, corner buttons, seat tags ----------
  const pics = new Map();
  function pic(key, w, h, paint) {
    const k = key + '|' + G.rs;
    let c = pics.get(k);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * G.rs)); c.height = Math.max(1, Math.ceil(h * G.rs));
    const x = c.getContext('2d');
    x.scale(G.rs, G.rs);
    paint(x);
    pics.set(k, c);
    if (pics.size > 60) pics.delete(pics.keys().next().value);
    return c;
  }
  // a sled seen from the side, fitted into a box of width w (css px)
  function sledIcon(id, w) {
    const S = G.SLEDS[id];
    return pic('sled:' + id + ':' + Math.round(w), w, w * 0.5, (x) => {
      const m = (w * 0.9) / (1.55 * G.SLEDS.ratt.scale);
      x.translate(w / 2, w * 0.42);
      x.scale(m * S.scale, m * S.scale);
      Rn().drawSled(x, id);
    });
  }
  function cornerPic(seat, sled, B, pressed, human) {
    const st = G.SEATS[seat];
    return pic(['corner', seat, sled, Math.round(B), pressed ? 1 : 0, human ? 1 : 0].join(':'), B, B, (x) => {
      const r = B / 2 - 2;
      const g = x.createRadialGradient(B / 2, B * 0.4, r * 0.1, B / 2, B / 2, r);
      g.addColorStop(0, pressed ? '#ffffff' : st.light); g.addColorStop(0.55, st.col); g.addColorStop(1, G.shade(st.col, -0.4));
      x.globalAlpha = human ? (pressed ? 0.95 : 0.78) : 0.55;
      x.beginPath(); x.arc(B / 2, B / 2, r, 0, TAU); x.fillStyle = g; x.fill();
      x.lineWidth = Math.max(2, B * 0.045); x.strokeStyle = human ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.45)'; x.stroke();
      x.globalAlpha = 1;
      const ic = sledIcon(sled, B * 0.66);
      x.drawImage(ic, B * 0.17, B * 0.36, B * 0.66, B * 0.33);
      if (!human) {
        x.font = UI().font(B * 0.17, 900); x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillText('CPU', B / 2, B * 0.24);
      } else {
        // an upward arrow: "tap to jump"
        x.fillStyle = 'rgba(255,255,255,0.95)';
        x.beginPath(); x.moveTo(B / 2, B * 0.13); x.lineTo(B * 0.62, B * 0.28); x.lineTo(B * 0.38, B * 0.28); x.closePath(); x.fill();
      }
    });
  }
  function tagPic(seat, human) {
    const st = G.SEATS[seat];
    const s = 18;
    return pic('tag:' + seat + ':' + (human ? 1 : 0), s, s * 1.15, (x) => {
      x.beginPath(); x.moveTo(2, 2); x.lineTo(s - 2, 2); x.lineTo(s / 2, s * 1.1); x.closePath();
      x.fillStyle = st.col; x.fill();
      x.lineWidth = 1.6; x.strokeStyle = human ? '#ffffff' : 'rgba(255,255,255,0.5)'; x.stroke();
    });
  }

  // a nisse on its sled (menus, podium): body and sled are painted once per size into a picture, only the short
  // scarf is drawn live (as quads, no strokes)
  const racerPics = new Map();
  const RB = { l: 2.0, r: 2.0, t: 2.8, b: 0.6 };      // metres around the anchor that the picture covers
  function racerPic(seat, sledId, ppm, arms, crouch) {
    const k = G.rs, P = Math.max(4, Math.round(ppm * 2) / 2);
    const key = [seat, sledId, P, arms, crouch, k].join('|');
    let e = racerPics.get(key);
    if (e) return e;
    const S = G.SLEDS[sledId], st = G.SEATS[seat], R = Rn();
    const c = document.createElement('canvas');
    c.width = Math.ceil((RB.l + RB.r) * P * k); c.height = Math.ceil((RB.t + RB.b) * P * k);
    const x = c.getContext('2d');
    x.setTransform(k * P, 0, 0, k * P, RB.l * P * k, RB.t * P * k);
    x.save(); x.scale(S.scale, S.scale); R.drawSled(x, sledId); x.restore();
    x.scale(S.body, S.body);
    x.translate(0, S.oy);
    R.drawNisse(x, { crouch, arms, eq: { hat: st.hat, scarf: st.scarf, coat: st.coat, sled: sledId }, pom: 0.15, t: 0 });
    e = { c, P };
    racerPics.set(key, e);
    if (racerPics.size > 24) racerPics.delete(racerPics.keys().next().value);
    return e;
  }
  function drawRacer(ctx, x, y, ppm, seat, sledId, t, o) {
    o = o || {};
    const S = G.SLEDS[sledId], st = G.SEATS[seat], R = Rn();
    const crouch = o.crouch || 0.1, arms = o.arms || 'hold';
    // a short scarf waving behind
    const cols = R.scarfCols(st.scarf);
    const lean = 0.18 + crouch * 0.32, kb = S.body;
    const nx = x + (-0.2 + Math.sin(lean) * 0.47 - 0.04) * ppm * kb, ny = y + (-0.34 - Math.cos(lean) * 0.47 + 0.06 + S.oy) * ppm * kb;
    for (let i = 0; i < 5; i++) {
      const a0 = Math.PI + 0.25 + Math.sin(t * 6 - i * 0.7 + seat) * 0.15;
      const x0 = nx + Math.cos(a0) * i * 0.11 * ppm, y0 = ny + Math.sin(a0) * i * 0.11 * ppm;
      const x1 = nx + Math.cos(a0) * (i + 1) * 0.13 * ppm, y1 = ny + Math.sin(a0) * (i + 1) * 0.13 * ppm;
      const hw = Math.max(0.75, 0.065 * ppm * (1 - i / 7)), px = -Math.sin(a0) * hw, py = Math.cos(a0) * hw;
      ctx.fillStyle = i % 3 === 2 ? cols[1] : cols[0];
      ctx.beginPath(); ctx.moveTo(x0 + px, y0 + py); ctx.lineTo(x1 + px, y1 + py); ctx.lineTo(x1 - px, y1 - py); ctx.lineTo(x0 - px, y0 - py); ctx.fill();
    }
    const e = racerPic(seat, sledId, ppm, arms, crouch), f = ppm / e.P, k = G.rs;
    const w = (e.c.width / k) * f, h = (e.c.height / k) * f;
    if (o.ang) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(o.ang);
      ctx.drawImage(e.c, -RB.l * ppm, -RB.t * ppm, w, h);
      ctx.restore();
    } else ctx.drawImage(e.c, x - RB.l * ppm, y - RB.t * ppm, w, h);
  }
  G.drawRacer = drawRacer;

  // one seat on the setup screens: its colour and name, the nisse on its sled, the sled's trade-off, and a hint
  function seatCard(ctx, L, st, sledId, t, hint) {
    const u = G.u, [cx, cy] = L.pos[st.corner], S = G.SLEDS[sledId];
    UI().panel(ctx, cx, cy, L.cw, L.ch, 14 * u, 0.72);
    ctx.fillStyle = st.col; ctx.fillRect(cx + 1, cy + 14 * u, 5 * u, L.ch - 28 * u);
    const bh = Math.min(46 * u, L.ch * 0.2);
    const nmax = L.cw * 0.54 - 22 * u;
    UI().text(ctx, st.name, cx + 16 * u, cy + 8 * u + bh / 2, { size: UI().fitSize(ctx, st.name, Math.min(18 * u, bh * 0.5), nmax, 900), weight: 900, spacing: 1, color: st.light });
    const py = cy + bh + 14 * u, ph = L.ch - bh - 14 * u - Math.min(64 * u, L.ch * 0.34);
    const pp = Math.min(ph / 2.1, (L.cw - 100 * u) / 2.4);
    drawRacer(ctx, cx + L.cw / 2, py + ph * 0.86, pp, st.id, S.id, t);
    // name, then the trade-off: two bars
    const by = py + ph + 4 * u, bw = L.cw - 32 * u;
    UI().text(ctx, S.name, cx + L.cw / 2, by + 8 * u, { size: Math.min(15 * u, L.cw * 0.07), weight: 900, align: 'center', spacing: 1.5 });
    const bar = (lab, v, y) => {
      UI().text(ctx, lab, cx + 16 * u, y, { size: 10 * u, weight: 900, spacing: 1.5, color: '#a8b4e0', shadow: false });
      const x0 = cx + 16 * u + 46 * u, w = bw - 46 * u;
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x0, y - 4 * u, w, 8 * u);
      ctx.fillStyle = st.col; ctx.fillRect(x0, y - 4 * u, w * v, 8 * u);
    };
    bar(KAL.t('BLOKK', 'BLOCK'), S.block, by + 28 * u);
    bar(KAL.t('HOPP', 'JUMP'), S.hop, by + 44 * u);
    if (hint) UI().text(ctx, hint, cx + 16 * u, cy + 8 * u + bh / 2 + Math.min(18 * u, bh * 0.5) * 0.85, { size: UI().fitSize(ctx, hint, 9.5 * u, nmax, 800), weight: 800, color: '#ffe08a', shadow: false });
  }
  G.raceSeatCard = seatCard;

  // ================= SETUP =================
  G.scenes.raceSetup = G.menuScene({
    enter(p) {
      this.backTo = (p && p.back) || 'title';
      this.cfg = G.loadRaceSetup();
      G.attract.ensure();
      G.audio.ensureSong(G.music.title);
      G.audio.quiet();
      this.layout();
    },
    onResize() { this.layout(); },
    update(dt) { G.attract.update(dt); },
    onBack() { G.setScene(this.backTo); },
    onPointerDown(ptr) { this.menuDown(ptr); },
    onPointerUp(ptr, c) { this.menuUp(ptr, c); },
    onKey(code, down) {
      if (down && (code === 'Escape' || code === 'Backspace')) { G.audio.sfx('back'); G.setScene(this.backTo); return; }
      this.menuKey(code, down);
    },
    cards() {
      const u = G.u, W = G.W, H = G.H, s = G.safe, m = 10 * u;
      if (!G.portrait) {
        const colW = Math.min(250 * u, W * 0.27);
        const cw = (W - s.l - s.r - colW - 4 * m) / 2, ch = (H - s.t - s.b - 3 * m) / 2;
        const lx = s.l + m, rx = W - s.r - m - cw, ty = s.t + m, by = ty + ch + m;
        return { colX: (W - colW) / 2, colW, cw, ch, pos: { bl: [lx, by], br: [rx, by], tl: [lx, ty], tr: [rx, ty] } };
      }
      const top = s.t + 64 * u, bottomH = 150 * u;
      const cw = (W - s.l - s.r - 3 * m) / 2, ch = (H - top - s.b - bottomH - 2 * m) / 2;
      const lx = s.l + m, rx = lx + cw + m, ty = top, by = top + ch + m;
      return { cw, ch, pos: { tl: [lx, ty], tr: [rx, ty], bl: [lx, by], br: [rx, by] }, bottom: by + ch + m };
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe, cfg = this.cfg;
      const L = (this.L = this.cards());
      const b = [];
      b.push({ x: s.l + 12 * u, y: s.t + 12 * u, w: 110 * u, h: 44 * u, label: 'BACK', icon: 'back', sfx: 'back', action: () => G.setScene(this.backTo), hide: !G.portrait });
      if (G.portrait) b.push({ x: W - s.r - 112 * u, y: s.t + 12 * u, w: 100 * u, h: 44 * u, label: KAL.t('NETT', 'ONLINE'), icon: 'net', fs: 14 * u, action: () => G.setScene('raceNet', { back: 'raceSetup' }) });
      const bh = Math.min(46 * u, L.ch * 0.2);
      for (const st of G.SEATS) {
        const [cx, cy] = L.pos[st.corner];
        const i = st.id;
        b.push({ x: cx + L.cw * 0.54, y: cy + 8 * u, w: L.cw * 0.46 - 8 * u, h: bh, fs: Math.min(14 * u, bh * 0.4), seat: i,
          label: () => (cfg.humans[i] ? 'PLAYER' : 'CPU'), on: true, action: () => { cfg.humans[i] = !cfg.humans[i]; saveSetup(cfg); } });
        const py = cy + bh + 14 * u, ph = L.ch - bh - 14 * u - Math.min(64 * u, L.ch * 0.34);
        const aw = Math.min(40 * u, L.cw * 0.16);
        const cyc = (d) => () => { const o = G.SLED_ORDER, k = o.indexOf(cfg.sleds[i]); cfg.sleds[i] = o[(k + d + o.length) % o.length]; saveSetup(cfg); G.audio.sfx('equip'); };
        b.push({ x: cx + 6 * u, y: py + ph / 2 - aw / 2, w: aw, h: aw, label: '‹', fs: aw * 0.7, round: true, action: cyc(-1), seat: i });
        b.push({ x: cx + L.cw - aw - 6 * u, y: py + ph / 2 - aw / 2, w: aw, h: aw, label: '›', fs: aw * 0.7, round: true, action: cyc(1), seat: i });
        b.push({ x: cx + aw + 10 * u, y: py, w: L.cw - 2 * aw - 20 * u, h: ph, ghost: true, label: '', action: cyc(1), seat: i, preview: true });
      }
      const mk = (o) => b.push(o);
      if (!G.portrait) {
        const x = L.colX + 8 * u, w = L.colW - 16 * u;
        let y = Math.max(s.t + 76 * u, H * 0.24);
        const h = 46 * u, gap = 9 * u;
        mk({ x, y, w, h, fs: 14 * u, label: () => RW.mode(cfg.mode === 'cup'), icon: 'trophy', action: () => { cfg.mode = cfg.mode === 'cup' ? 'single' : 'cup'; saveSetup(cfg); } });
        y += h + gap;
        mk({ x, y, w, h, fs: 14 * u, label: () => 'CPU: ' + G.RACE_LEVELS[cfg.level].name, action: () => { cfg.level = (cfg.level + 1) % 3; saveSetup(cfg); } });
        y += h + gap;
        mk({ x, y, w, h, fs: 14 * u, icon: 'net', label: KAL.t('PÅ FLERE ENHETER', 'ON SEVERAL DEVICES'), action: () => G.setScene('raceNet', { back: 'raceSetup' }) });
        y += h + gap * 2;
        mk({ x, y, w, h: 60 * u, big: true, primary: true, icon: 'play', label: RW.go, action: () => this.go() });
        y += 60 * u + gap * 2;
        mk({ x: x + w * 0.15, y, w: w * 0.7, h: 42 * u, label: 'BACK', icon: 'back', sfx: 'back', action: () => G.setScene(this.backTo) });
      } else {
        const y0 = L.bottom, w2 = (W - s.l - s.r - 30 * u) / 2, h = 44 * u;
        mk({ x: s.l + 10 * u, y: y0, w: w2, h, fs: 12 * u, label: () => RW.mode(cfg.mode === 'cup', true), action: () => { cfg.mode = cfg.mode === 'cup' ? 'single' : 'cup'; saveSetup(cfg); } });
        mk({ x: s.l + 20 * u + w2, y: y0, w: w2, h, fs: 12 * u, label: () => 'CPU: ' + G.RACE_LEVELS[cfg.level].name, action: () => { cfg.level = (cfg.level + 1) % 3; saveSetup(cfg); } });
        mk({ x: s.l + 10 * u, y: y0 + h + 10 * u, w: W - s.l - s.r - 20 * u, h: 56 * u, big: true, primary: true, icon: 'play', label: RW.go, action: () => this.go() });
      }
      this.buttons = b.filter((q) => !q.hide);
      const k = this.buttons.findIndex((q) => q.primary);
      if (this.focus == null || this.focus >= this.buttons.length || this.focus === 0) this.focus = k;
    },
    go() { saveSetup(this.cfg); G.setScene('race', { cfg: JSON.parse(JSON.stringify(this.cfg)), newCup: true }); },
    render(ctx) {
      const u = G.u, W = G.W, s = G.safe, t = G.sceneTime, cfg = this.cfg, L = this.L;
      G.attract.draw(ctx);
      UI().dim(ctx, 0.55);
      // title
      // (standing: in the gap between the BACK and the NETT buttons, letter spacing included)
      const gl = s.l + 122 * u, gr = W - s.r - 112 * u;
      const tx = G.portrait ? (gl + gr) / 2 : W / 2, ty = G.portrait ? s.t + 34 * u : s.t + 40 * u;
      const head = KAL.t('NISSERENNET', 'ELF RACE');
      const tmax = G.portrait ? gr - gl - 12 * u - head.length * 2 : (L.colW + 10 * u) * 0.86;
      UI().text(ctx, head, tx, ty, { size: UI().fitSize(ctx, head, (G.portrait ? 24 : 30) * u, tmax, 900), weight: 900, align: 'center', spacing: 2, color: '#ffffff' });
      if (!G.portrait) UI().text(ctx, 'up to 4 riders · one button each', W / 2, ty + 30 * u, { size: 12 * u, weight: 700, align: 'center', color: '#c8d4ff', shadow: false });
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      // the four seats
      for (const st of G.SEATS) {
        const i = st.id;
        const key = !cfg.humans[i] ? null : humansOf(cfg).length === 1 ? 'TAP ANYWHERE · ANY KEY' : 'CORNER ' + { bl: '↙', br: '↘', tl: '↖', tr: '↗' }[st.corner] + ' · KEY ' + st.keyName;
        seatCard(ctx, L, st, cfg.sleds[i], t, key);
      }
      for (let k = 0; k < this.buttons.length; k++) {
        const b = this.buttons[k];
        if (b.ghost) {
          if (kb && k === this.focus) UI().fillRR(ctx, b.x, b.y, b.w, b.h, 12 * u, 'rgba(255,211,106,0.06)', '#ffd36a', 2);
          continue;
        }
        UI().button(ctx, b, this.pressedBtn === b, kb && k === this.focus);
      }
    },
  });

  // ================= THE RACE =================
  const RV = (G.raceView = {
    reset(race) {
      const R = Rn(), lead = race.riders.reduce((a, b) => (b.x > a.x ? b : a));
      R.reset({ r: { x: lead.x - 4, y: lead.y } });
      R.owner = race;
      R.cam.z = 0.8; R.cam.ppm = R.basePPM() * 0.8;
      for (const rd of race.riders) { rd.scarf = null; rd.pom = { a: 0, v: 0 }; }
    },
    update(dt, race) {
      const R = Rn(), c = R.cam, T = race.t, W = G.W, H = G.H, bp = R.basePPM();
      R.t += dt;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, v = 0, n = 0;
      for (const rd of race.riders) {
        const bx = rd.x, by = rd.y;
        if (rd.fin && bx > race.XF + 25) continue;
        x0 = Math.min(x0, bx); x1 = Math.max(x1, bx);
        y0 = Math.min(y0, by - rd.S.hgt - 0.8); y1 = Math.max(y1, by + 0.5);
        v += rd.mode === 'ground' ? rd.s : Math.max(0, rd.vx); n++;
      }
      if (n === 0) { const l = race.riders[race.order[0]] || race.riders[0]; x0 = x1 = Math.min(l.x, race.XF + 25); y0 = l.y - 2; y1 = l.y + 0.5; }
      const gy = T.h(x1 + AHEAD);
      if (isFinite(gy)) { y1 = Math.max(y1, gy + 0.6); y0 = Math.min(y0, gy - 3); }
      const needW = x1 - x0 + AHEAD + BEHIND, needH = y1 - y0 + 2;
      const ZMIN = zmin(bp), ZMAX = zmax(bp);
      const zt = G.clamp(Math.min(W / (bp * needW), (H * 0.84) / (bp * needH)), ZMIN, ZMAX);
      c.z += (zt - c.z) * Math.min(1, dt * (zt < c.z ? 3.5 : 0.9));
      c.ppm = bp * c.z;
      const vw = W / c.ppm;
      let tx = (x0 - BEHIND + x1 + AHEAD) / 2;
      if (needW > vw) tx = x1 + AHEAD - vw / 2;
      const ty = (y0 + y1) / 2;
      c.ax = 0.5; c.ay = 0.5;
      const px = c.x;
      if (race.state === 'run') c.x += (n ? v / n : 0) * 0.94 * dt;
      c.x += (tx - c.x) * Math.min(1, dt * 4.5);
      c.y += (ty - c.y) * Math.min(1, dt * 4);
      c.vx = (c.x - px) / Math.max(dt, 1e-3);
      c.ySlow += (c.y - c.ySlow) * Math.min(1, dt * 0.35);
      if (c.shake > 0) { c.shake = Math.max(0, c.shake - dt * 3); const a = c.shake * 6; c.sx = (Math.random() - 0.5) * a; c.sy = (Math.random() - 0.5) * a; } else { c.sx = 0; c.sy = 0; }
      // what still fits at the widest zoom decides where "off the back" is (a network race has one number for all)
      if (!race.netView) race.viewBack = Math.max(18, W / (bp * zmin(bp)) - AHEAD - BEHIND - 1.5);
      // a guest's riders are drawn where they were before the host's latest snapshot, sliding over in a moment
      const ko = Math.exp(-dt * 10);
      for (const rd of race.riders) if (rd.rox || rd.roy) { rd.rox *= ko; rd.roy *= ko; if (Math.abs(rd.rox) + Math.abs(rd.roy) < 1e-3) { rd.rox = 0; rd.roy = 0; } }
      // snow from the runners, scarves, hat tips
      for (const rd of race.riders) {
        if (!rd.pom) rd.pom = { a: 0, v: 0 };
        if (rd.mode === 'ground' && rd.s > 9 && Math.random() < (rd.s - 8) * dt * 1.6) R.spray(rd.x - rd.S.len * 0.35, rd.y - 0.05, 1, -rd.vx * 0.12, -1.2 - Math.random() * 1.6, 1.2, 0.09, 0.6, 'snow');
        const k = rd.S.body, lean = 0.18 + rd.crouch * 0.32;
        const nx = (-0.2 + Math.sin(lean) * 0.47 - 0.04) * k, ny = (-0.34 - Math.cos(lean) * 0.47 + 0.06 + rd.S.oy) * k;
        const ca = Math.cos(rd.ang), sa = Math.sin(rd.ang);
        const ax = rd.x + nx * ca - ny * sa, ay = rd.y + nx * sa + ny * ca;
        R.scarfStep(rd, ax, ay, Math.hypot(rd.vx, rd.vy), 0, dt);
        const p = rd.pom;
        p.v += (-p.a * 60 - p.v * 6 + (rd.pomKick || 0) * 10) * dt;
        p.a = G.clamp(p.a + p.v * dt, -0.8, 0.8);
        rd.pomKick = 0;
      }
      for (const ch of T.chimneys) if (Math.abs(ch.x - c.x) < 45 && Math.random() < dt * 3) R.parts.push({ x: ch.x + (Math.random() - 0.5) * 0.2, y: ch.top - 0.2, vx: -0.4 + Math.random() * 0.3, vy: -0.9 - Math.random() * 0.4, t: 0, life: 3 + Math.random(), s: 0.5, kind: 'smoke' });
      R.stepParts(dt);
      R.stepSnow(dt);
    },
    draw(ctx, race) {
      const rs = race.riders, sv = rs.map((rd) => [rd.x, rd.y]);
      for (const rd of rs) if (rd.rox || rd.roy) { rd.x += rd.rox; rd.y += rd.roy; }
      Rn().draw(ctx, { t: race.t, r: rs[0], av: null }, { drawRiders: (cx) => this.fg(cx, race) });
      rs.forEach((rd, i) => { rd.x = sv[i][0]; rd.y = sv[i][1]; });
    },
    // riders outside the picture: a marker in their colour at the edge, pointing at them, with how far behind the
    // leader they are; one being pushed back into the race glows
    edges(ctx, race, B) {
      const R = Rn(), u = G.u, W = G.W, H = G.H, s = G.safe, ld = race.lead(), S = G.art.spr;
      for (const rd of race.riders) {
        if (rd.fin) continue;
        const [sx, sy] = R.toS(rd.x + (rd.rox || 0), rd.y + (rd.roy || 0) - rd.S.hgt * 0.5);
        const behind = sx < -4 * u, above = sy < -4 * u;
        if (!behind && !above) continue;
        const st = G.SEATS[rd.seat], r = 15 * u;
        let x, y, ang;
        if (behind) { x = s.l + r + 10 * u; y = G.clamp(sy, s.t + B + 44 * u, H - s.b - B - 44 * u); ang = Math.PI; }
        else { x = G.clamp(sx, s.l + B + 44 * u, W - s.r - B - 44 * u); y = s.t + 62 * u; ang = -Math.PI / 2; }
        if (rd.off) {
          const k = 0.6 + 0.4 * Math.sin(R.t * 12 + rd.seat);
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * k;
          ctx.drawImage(S.warm, x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        }
        const ca = Math.cos(ang), sa = Math.sin(ang);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(x + ca * (r + 10 * u), y + sa * (r + 10 * u));
        ctx.lineTo(x + ca * (r - 2 * u) - sa * 8 * u, y + sa * (r - 2 * u) + ca * 8 * u);
        ctx.lineTo(x + ca * (r - 2 * u) + sa * 8 * u, y + sa * (r - 2 * u) - ca * 8 * u);
        ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = st.col; ctx.fill();
        ctx.lineWidth = 2.2 * u; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        const d = Math.max(0, Math.round(ld.x - rd.x));
        UI().text(ctx, behind ? String(d) : '↑', x, y + 0.5, { size: (d > 99 ? 10 : 12) * u, weight: 900, align: 'center', shadow: false });
        if (behind && rd.off) UI().text(ctx, '»', x + r + 9 * u, y, { size: 18 * u, weight: 900, align: 'center', color: st.light, alpha: 0.6 + 0.4 * Math.sin(R.t * 12), shadow: false });
      }
    },
    fg(ctx, race) {
      this.drawGates(ctx, race);
      // riders on the ground first, flying ones on top
      const rs = race.riders.slice().sort((a, b) => (a.mode === 'air') - (b.mode === 'air') || a.x - b.x);
      for (const rd of rs) this.rider(ctx, race, rd);
      for (const rd of race.riders) {
        const [sx, sy] = Rn().toS(rd.x, rd.y - rd.S.hgt - 0.5);
        const tp = tagPic(rd.seat, rd.human), w = 18, h = 20.7;
        ctx.drawImage(tp, sx - w / 2, sy - h, w, h);
      }
    },
    rider(ctx, race, rd) {
      const R = Rn(), st = G.SEATS[rd.seat], S = rd.S, T = race.t;
      const eq = { hat: st.hat, scarf: st.scarf, coat: st.coat, sled: S.id };
      if (rd.stun > 0 && (Math.floor(rd.stun * 14) & 1)) ctx.globalAlpha = 0.4;
      R.drawShadow(ctx, T, rd.x, rd.y);
      R.drawScarfChain(ctx, rd.scarf, st.scarf);
      const [sx, sy] = R.toS(rd.x, rd.y);
      R.blitRot(ctx, R.sledPart(S.id, S.scale), sx, sy, rd.ang, 0, 0, 0);
      // the nisse in its own size (bigger on the big sled); kicking along: arms out and a pumping crouch
      R.rsc = S.body;
      R.drawRiderSprites(ctx, sx, sy, rd.ang, rd.crouch, rd.mode === 'air' || rd.kick ? 'out' : 'hold', eq, false, 0, S.oy, rd.pom ? rd.pom.a : 0);
      R.rsc = 1;
      G.baseT(ctx);
      ctx.globalAlpha = 1;
    },
    gatePic(owner) {
      // two candy-striped poles, a spruce garland with lights and a star on top (metres, cached per owner colour)
      const R = Rn();
      const key = 'gate' + owner;
      if (!R.cs) return null;
      const m = R.cs.race || (R.cs.race = new Map());
      let e = m.get(key);
      if (e) return e;
      e = R.meterSprite(-2.2, -5.6, 4.4, 5.8, (x) => {
        for (const px of [-1.75, 1.75]) {
          x.fillStyle = '#f4f2ee'; x.fillRect(px - 0.09, -4.0, 0.18, 4.05);
          x.fillStyle = '#d42634';
          for (let k = 0; k < 9; k++) { x.save(); x.beginPath(); x.rect(px - 0.09, -4.0, 0.18, 4.05); x.clip(); x.translate(px, -3.9 + k * 0.46); x.rotate(-0.6); x.fillRect(-0.3, -0.05, 0.6, 0.13); x.restore(); }
        }
        x.lineWidth = 0.22; x.strokeStyle = '#2a6a3a'; x.lineCap = 'round';
        x.beginPath(); x.moveTo(-1.75, -3.9); x.quadraticCurveTo(0, -5.1, 1.75, -3.9); x.stroke();
        x.lineWidth = 0.06; x.strokeStyle = 'rgba(240,248,255,0.85)';
        x.beginPath(); x.moveTo(-1.75, -4.02); x.quadraticCurveTo(0, -5.2, 1.75, -4.02); x.stroke();
        const cols = ['#ff5a6a', '#ffd34a', '#6aff9a', '#6ab0ff'];
        for (let k = 1; k < 9; k++) {
          const tt = k / 9, bx = -1.75 + 3.5 * tt, by = -3.9 - 4 * tt * (1 - tt) * 0.6 + 0.12;
          x.fillStyle = cols[k % 4]; x.beginPath(); x.arc(bx, by, 0.07, 0, TAU); x.fill();
        }
        if (owner >= 0) {
          // a ribbon in the colour of the one who took it
          x.fillStyle = G.SEATS[owner].col;
          x.beginPath(); x.moveTo(-0.5, -4.55); x.lineTo(0.5, -4.55); x.lineTo(0.5, -3.95); x.lineTo(0, -4.15); x.lineTo(-0.5, -3.95); x.closePath(); x.fill();
        }
      });
      m.set(key, e);
      return e;
    },
    finishPic() {
      const R = Rn();
      if (!R.cs) return null;
      const m = R.cs.race || (R.cs.race = new Map());
      let e = m.get('finish');
      if (e) return e;
      e = R.meterSprite(-2.4, -6.2, 4.8, 6.4, (x) => {
        for (const px of [-2.0, 2.0]) {
          for (let k = 0; k < 10; k++) { x.fillStyle = k & 1 ? '#111318' : '#f4f2ee'; x.fillRect(px - 0.11, -4.6 + k * 0.465, 0.22, 0.47); }
        }
        x.fillStyle = '#c41e34'; x.fillRect(-2.2, -5.9, 4.4, 1.25);
        x.save(); x.scale(0.01, 0.01);
        x.fillStyle = '#ffffff'; x.font = "900 82px system-ui, Roboto, 'Segoe UI', Arial, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
        if ('letterSpacing' in x) x.letterSpacing = '8px';
        x.fillText('MÅL', 0, -525);
        x.restore();
        for (let k = 0; k < 16; k++) { x.fillStyle = k & 1 ? '#111318' : '#f4f2ee'; x.fillRect(-2.2 + k * 0.275, -4.65, 0.275, 0.18); x.fillStyle = k & 1 ? '#f4f2ee' : '#111318'; x.fillRect(-2.2 + k * 0.275, -4.47, 0.275, 0.18); }
      });
      m.set('finish', e);
      return e;
    },
    drawGates(ctx, race) {
      const R = Rn(), c = R.cam, T = race.t, S = G.art.spr;
      const x0 = c.x - (c.ax * G.W) / c.ppm - 4, x1 = c.x + ((1 - c.ax) * G.W) / c.ppm + 4;
      for (const g of race.gates) {
        if (g.x < x0 || g.x > x1) continue;
        const e = this.gatePic(g.owner);
        if (!e) continue;
        const [sx, sy] = R.toS(g.x, T.h(g.x));
        R.blitMeter(ctx, e, sx, sy);
        if (g.owner < 0) {
          const s = 0.9 * c.ppm * (1 + Math.sin(R.t * 5 + g.k) * 0.06);
          ctx.drawImage(S.star, sx - s, sy - 4.75 * c.ppm - s, s * 2, s * 2);
        }
      }
      if (race.XF > x0 && race.XF < x1) {
        const e = this.finishPic();
        if (e) { const [sx, sy] = R.toS(race.XF, T.h(race.XF)); R.blitMeter(ctx, e, sx, sy); }
      }
    },
  });

  // ---------- four CPU nisser racing behind the title and the menus ----------
  const shuffled = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  G.raceAttract = {
    race: null, bots: null, endT: 0,
    ensure(force) {
      if (!this.race || force || this.endT > 3) this.make();
      if (Rn().owner !== this.race) RV.reset(this.race);
    },
    make() {
      const R = (this.race = new G.Race({ seed: (Math.random() * 4294967295) >>> 0, track: Math.floor(Math.random() * 4), sleds: shuffled(G.SLED_ORDER.slice()), grid: shuffled([0, 1, 2, 3]), viewBack: 40 }));
      this.bots = [0, 1, 2, 3].map((i) => new G.RaceBot(R, i, 2));
      R.start();
      // join the race a few seconds in, with the pack under way
      const n = 240 + Math.floor(Math.random() * 900);
      for (let i = 0; i < n && !R.over; i++) { for (const b of this.bots) b.update(); R.update(1 / 60); }
      R.events.length = 0;
      this.endT = 0;
      RV.reset(R);
    },
    update(dt) {
      this.ensure();
      const R = this.race, Rd = Rn();
      for (const b of this.bots) b.update();
      R.update(dt);
      for (const e of R.events) {
        if (e.type === 'gate') Rd.burst(e.gx, R.t.h(e.gx) - 4.75, 'star', 10);
        else if (e.type === 'land' && e.impact > 4) Rd.spray(e.x, e.y, 6, 0, -3, 4, 0.12, 0.7, 'snow');
        else if (e.type === 'finish' && e.place === 1) Rd.burst(e.x, e.y - 2, 'confetti', 30);
      }
      R.events.length = 0;
      if (R.over) this.endT += dt;
      RV.update(dt, R);
    },
    draw(ctx) { RV.draw(ctx, this.race); },
  };

  // a new race or championship, and where the next race is run and in what order the riders line up
  G.newRaceCup = (mode) => { const cup = mode === 'cup'; return { cup, n: cup ? 4 : 1, k: 0, totals: [0, 0, 0, 0], wins: [0, 0, 0, 0], placeSum: [0, 0, 0, 0], done: false }; };
  G.raceStartPlan = function (cup) {
    let track;
    if (cup.cup) track = cup.k;
    else { track = ((G.store.get('raceTrack', -1) | 0) + 1) % 4; G.store.set('raceTrack', track); }
    // the first race starts in a random order; later ones put the leader of the standings at the back
    let grid = shuffled([0, 1, 2, 3]);
    if (cup.cup && cup.k > 0) grid = [0, 1, 2, 3].sort((a, b) => cup.totals[a] - cup.totals[b] || b - a);
    return { track, grid, seed: (Math.random() * 4294967295) >>> 0 };
  };

  const S = (G.scenes.race = G.menuScene({
    // p.cfg / p.newCup: a race on this device; p.net: the host's start message (a race on several devices)
    enter(p) {
      p = p || {};
      this.net = p.net ? G.raceNet : null;
      this.lost = null; this.paused = false;
      if (this.net) {
        const m = p.net;
        this.cfg = { sleds: m.sleds.slice(), humans: m.kinds.map((k) => k !== 'cpu'), mode: m.cup.cup ? 'cup' : 'single', level: m.level };
        this.mine = this.net.mySeats();
        this.cup = this.net.host ? this.net.cup : JSON.parse(JSON.stringify(m.cup));
        this.startRace(m);
      } else {
        this.mine = null;
        if (p.cfg) this.cfg = p.cfg;
        if (!this.cfg) this.cfg = G.loadRaceSetup();
        if (p.newCup || !this.cup) this.newCup();
        this.startRace();
      }
      G.wakeLock.acquire();
      Rn().setDof(true);
    },
    exit() { G.audio.quiet(); G.wakeLock.release(); Rn().setDof(false); },
    newCup() { this.cup = G.newRaceCup(this.cfg.mode); },
    startRace(m) {
      const cfg = this.cfg, cup = this.cup, P = m || G.raceStartPlan(cup);
      this.race = new G.Race({ seed: P.seed, track: P.track, sleds: cfg.sleds, humans: cfg.humans, grid: P.grid, viewBack: m ? G.RACE_NET_VIEW : 32 });
      // on several devices the CPU riders live on the host; the guests see their presses
      const botsHere = !this.net || this.net.host;
      this.bots = botsHere ? [0, 1, 2, 3].filter((i) => !cfg.humans[i]).map((i) => new G.RaceBot(this.race, i, cfg.level)) : [];
      if (this.net) this.netStart(m);
      this.state = 'count'; this.countT = 0; this.lastCount = -1;
      this.pops = []; this.ticker = null; this.paused = false; this.overT = 0; this.flash = [0, 0, 0, 0];
      this.result = null; this.fw = [];
      this.banner = { text: this.race.track.name, sub: cup.cup ? RW.raceNo(cup.k + 1) : RW.mode(false), t: 0 };
      this.keyHeld = {};
      RV.reset(this.race);
      G.audio.ensureSong(G.music.main);
      G.audio.setIntensity(0.2);
      this.layout();
    },
    onResize() { this.layout(); },
    // the seats played on this device
    humans() { return this.net ? this.mine.slice() : humansOf(this.cfg); },

    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      this.B = Math.min(70 * u, Math.min(W, H) * 0.17);
      const pb = 40 * u;
      this.pauseBtn = { x: W / 2 - pb / 2, y: s.t + 30 * u, w: pb, h: pb, icon: 'pause', round: true, action: () => this.pause() };
      this.buttons = [];
      const guest = this.net && !this.net.host;
      if (this.lost) {
        const bw = Math.min(300 * u, W - 40), bh = 50 * u;
        this.buttons = [{ x: (W - bw) / 2, y: H / 2 + 30 * u, w: bw, h: bh, label: KAL.t('MENY', 'MENU'), primary: true, icon: 'back', sfx: 'back', action: () => this.toMenu() }];
        this.focus = 0;
      } else if (this.paused) {
        const bw = Math.min(300 * u, W - 40), bh = 50 * u, x = (W - bw) / 2, gap = 10 * u;
        const items = [
          { label: KAL.t('FORTSETT', 'RESUME'), primary: true, icon: 'play', action: () => this.resume() },
          this.net ? null : { label: KAL.t('START PÅ NYTT', 'RESTART'), icon: 'restart', action: () => { this.paused = false; this.startRace(); } },
          { label: () => 'MUSIC: ' + (G.settings.music ? 'ON' : 'OFF'), icon: 'music', action: () => { G.settings.music = !G.settings.music; G.saveSettings(); G.audio.applyVolumes(); } },
          { label: this.net ? KAL.t('FORLAT RENNET', 'LEAVE RACE') : KAL.t('MENY', 'MENU'), icon: 'back', sfx: 'back', action: () => this.toMenu() },
        ].filter(Boolean);
        const tot = items.length * bh + (items.length - 1) * gap;
        let y = Math.max(s.t + 70 * u, (H - tot) / 2 + 20 * u);
        this.buttons = items.map((it) => { const b = Object.assign({ x, y, w: bw, h: bh }, it); y += bh + gap; return b; });
        this.panelR = { x: x - 18 * u, y: this.buttons[0].y - 60 * u, w: bw + 36 * u, h: tot + 78 * u };
      } else if (this.state === 'results' || this.state === 'podium') {
        const P = (this.panel = this.panelRect());
        const narrow = P.w < 520 * u;
        const bh = (narrow ? 44 : 50) * u, gap = 10 * u, bw = narrow ? (P.w - 48 * u - gap) / 2 : (P.w - 48 * u - 2 * gap) / 3, y = P.y + P.h - bh - 16 * u;
        const cup = this.cup, last = cup.k >= cup.n - 1;
        const primary = this.state === 'podium' ? { label: KAL.t('NYTT MESTERSKAP', 'NEW CUP'), action: () => this.rematch() }
          : !cup.cup ? { label: KAL.t('NYTT RENN', 'NEW RACE'), action: () => this.rematch() }
            : last ? { label: KAL.t('PALLEN', 'PODIUM'), action: () => this.toPodium() } : { label: KAL.t('NESTE RENN', 'NEXT RACE'), action: () => this.nextRace() };
        if (guest) {
          // the host decides what comes next: a guest can only leave
          this.buttons = [{ x: P.x + 24 * u, y, w: bw, h: bh, label: KAL.t('FORLAT', 'LEAVE'), icon: 'back', sfx: 'back', fs: 13 * u, action: () => this.toMenu() }];
          this.btnTop = y; this.focus = 0;
          return;
        }
        this.buttons = [
          { x: P.x + 24 * u, y, w: bw, h: bh, label: KAL.t('MENY', 'MENU'), icon: 'back', sfx: 'back', fs: 13 * u, action: () => this.toMenu() },
          { x: P.x + 24 * u + bw + gap, y, w: bw, h: bh, label: KAL.t('OPPSETT', 'SETUP'), icon: 'gear', fs: 13 * u, action: () => (this.net ? this.net.toLobby() : G.setScene('raceSetup')) },
          Object.assign(narrow ? { x: P.x + 24 * u, y: y - bh - gap, w: P.w - 48 * u, h: bh } : { x: P.x + 24 * u + 2 * (bw + gap), y, w: bw, h: bh }, { primary: true, icon: 'play', fs: 13 * u }, primary),
        ];
        this.btnTop = narrow ? y - bh - gap : y;
        this.focus = 2;
      }
    },
    panelRect() {
      const u = G.u, W = G.W, H = G.H, s = G.safe;
      const w = Math.min(620 * u, W - 24), h = Math.min(H - s.t - s.b - 24, (this.state === 'podium' ? 470 : 440) * u);
      return { x: (W - w) / 2, y: Math.max(s.t + 12, (H - h) / 2), w, h };
    },

    // ---------- state changes ----------
    // on several devices the race goes on during the pause menu (nobody can stop it for the others)
    pause() { if (this.state !== 'run' && this.state !== 'count') return; this.paused = true; if (!this.net) G.audio.quiet(); this.layout(); },
    resume() { this.paused = false; this.layout(); },
    onHide() { if (!this.net) this.pause(); },
    onBack() { if (this.lost || this.state === 'results' || this.state === 'podium') { this.toMenu(); return; } if (this.paused) this.resume(); else this.pause(); },
    toMenu() { if (this.net) { this.net.close(); this.net = null; } G.setScene('title'); },
    rematch() { if (this.net) { this.net.newCup(); this.net.startRace(); return; } this.newCup(); this.startRace(); },
    nextRace() { this.cup.k++; if (this.net) { this.net.startRace(); return; } this.startRace(); },
    toPodium() {
      if (this.net && this.net.host) this.net.room.broadcast({ t: 'podium' });
      this.state = 'podium'; this.overT = 0; this.fw = []; this.fwT = 0; G.audio.sfx('levelup'); this.layout();
    },
    // fromHost: a guest gets the totals from the host instead of adding them up itself
    finishRace(fromHost) {
      const race = this.race, cup = this.cup;
      const rows = race.standings().map((rd) => ({ seat: rd.seat, sled: rd.S.id, place: rd.place, gates: rd.gatePts, fin: rd.finPts, pts: rd.pts }));
      if (!fromHost) for (const r of rows) { cup.totals[r.seat] += r.pts; cup.placeSum[r.seat] += r.place; if (r.place === 1) cup.wins[r.seat]++; }
      this.result = { rows, order: race.order.slice() };
      if (cup.k >= cup.n - 1) cup.done = true;
      if (this.net && this.net.host) this.net.room.broadcast({ t: 'res', cup });
      this.state = 'results'; this.overT = 0;
      G.audio.fadeOutSong(1.2);
      setTimeout(() => { if (G.sceneName === 'race' && this.state === 'results') G.audio.playSong(G.music.over); }, 1000);
      this.layout();
    },
    standings() {
      const c = this.cup;
      return [0, 1, 2, 3].sort((a, b) => c.totals[b] - c.totals[a] || c.wins[b] - c.wins[a] || c.placeSum[a] - c.placeSum[b]);
    },

    // ---------- input: four corners, four keys, four pads ----------
    seatAt(x, y) {
      const hs = this.humans();
      if (hs.length === 1) return hs[0];
      const corner = (y < G.H / 2 ? 't' : 'b') + (x < G.W / 2 ? 'l' : 'r');
      const st = G.SEATS.find((q) => q.corner === corner);
      return st && hs.indexOf(st.id) >= 0 ? st.id : -1;
    },
    jumpSeat(seat) {
      if (seat < 0 || this.lost) return;
      this.flash[seat] = 0.18;
      if (this.net && !this.net.host) {
        // a guest jumps at once on its own screen and tells the host; until the host's snapshots show the press,
        // it is pressed again after each one (see loadSnap)
        this.pn[seat]++;
        this.pend.push({ n: this.pn[seat], T: this.race.time, seat });
        if (this.pend.length > 40) this.pend.shift();
        this.net.room.toHost({ t: 'p', s: seat });
      }
      this.race.press(seat);
    },
    onPointerDown(ptr) {
      if (this.paused || this.state === 'results' || this.state === 'podium') { this.menuDown(ptr); ptr.menu = true; return; }
      const pb = this.pauseBtn;
      if (UI().inRect({ x: pb.x - 8, y: pb.y - 8, w: pb.w + 16, h: pb.h + 16 }, ptr.x, ptr.y)) { ptr.pause = true; return; }
      this.jumpSeat(this.seatAt(ptr.x, ptr.y));
    },
    onPointerUp(ptr, cancel) {
      if (ptr.pause) { if (!cancel) { G.audio.sfx('select'); this.pause(); } return; }
      if (ptr.menu) {
        const hit = this.menuUp(ptr, cancel);
        if (!hit && !cancel && !this.paused && !this.lost && this.overT > 0.8 && !(this.net && !this.net.host)) this.buttons[this.buttons.length - 1].action();
      }
    },
    keySeat(code, info) {
      const hs = this.humans();
      if (code === 'GpA') {
        if (hs.length === 1) return hs[0];
        const pad = info && info.pad != null ? info.pad : 0;
        return hs[pad] != null ? hs[pad] : -1;
      }
      const st = G.SEATS.find((q) => q.key === code);
      if (hs.length === 1 && (st || code === 'KeyW' || code === 'NumpadEnter')) return hs[0];
      return st && hs.indexOf(st.id) >= 0 ? st.id : -1;
    },
    onKey(code, down, info) {
      if (this.lost) { this.menuKey(code, down); return; }
      if ((code === 'KeyP' || code === 'Escape') && down) {
        if (this.state === 'results' || this.state === 'podium') { if (code === 'Escape') this.toMenu(); return; }
        if (this.paused) this.resume(); else this.pause();
        return;
      }
      if (this.paused || this.state === 'results' || this.state === 'podium') {
        if (this.menuKey(code, down)) return;
        if (down && (code === 'Space' || code === 'GpA') && this.overT > 0.8 && !this.paused && !(this.net && !this.net.host)) this.buttons[this.buttons.length - 1].action();
        return;
      }
      const seat = this.keySeat(code, info);
      if (seat < 0) return;
      const k = code + (info && info.pad != null ? info.pad : '');
      if (down && !this.keyHeld[k]) { this.keyHeld[k] = true; this.jumpSeat(seat); }
      if (!down) this.keyHeld[k] = false;
    },

    // ---------- several devices ----------
    // The host runs the real race: its own players, the CPU riders and the guests' presses (as they arrive). Every
    // press goes straight out to everyone, and 20 times a second a snapshot of the whole race. A guest runs its own
    // copy of the race from the same seed and the presses, and when a snapshot arrives it takes it over and runs it
    // forward to the host's "now" (the time the message spent on the way), pressing its own presses again that the
    // host had not got yet. Points (gates, the finish) only come from the host.
    netStart(m) {
      const N = this.net, R = this.race;
      this.at = m.at; this.snapT = 0; this.lastSnapH = -1; this.hostOver = false; this.awayBots = {}; this.resync = false;
      this.pend = []; this.pn = [0, 0, 0, 0]; this.pc = [0, 0, 0, 0];
      this.away = [0, 1, 2, 3].map((i) => !!(N.seats && N.seats[i] && (N.seats[i].away || N.seats[i].a)) && this.mine.indexOf(i) < 0);
      R.netView = true;
      if (N.host) {
        const press = (this.press0 = R.press.bind(R));
        R.press = (seat) => { press(seat); N.room.broadcast({ t: 'p', s: seat }); };
        N.room.locked = true;                 // nobody joins in the middle of a race
        // a seat whose device is away is ridden by a CPU rider until it is back
        for (let i = 0; i < 4; i++) if (this.away[i]) { this.awayBots[i] = new G.RaceBot(R, i, this.cfg.level); this.bots.push(this.awayBots[i]); }
      }
    },
    netTick(dt) {
      this.snapT -= dt;
      if (this.snapT > 0) return;
      this.snapT = 0.05;
      this.net.room.broadcast({ t: 's', h: this.net.room.now(), s: this.race.snap(), pc: this.pc }, true);
    },
    onNet(id, m) {
      const N = this.net, R = this.race;
      if (!N || !R) return;
      if (N.host) {
        if (m.t === 'p') {
          const seat = N.seatOf(id);
          if (seat < 0) return;
          this.pc[seat]++;
          this.flash[seat] = 0.18;
          this.press0(seat);
          N.room.broadcast({ t: 'p', s: seat }, false, id);
        }
        return;
      }
      switch (m.t) {
        case 'p': if (this.mine.indexOf(m.s) < 0) { R.press(m.s); this.flash[m.s] = 0.18; } break;
        case 's': this.loadSnap(m); break;
        case 'e': m.e.net = true; this.onEvent(m.e); break;
        case 'over':
          R.load(m.s); R.events.length = 0; this.hostOver = true;
          if (this.state === 'count' || this.state === 'run') { this.state = 'done'; this.overT = 0; }
          break;
        case 'res':
          if (!this.hostOver) break;
          this.cup = m.cup;
          if (this.state !== 'results' && this.state !== 'podium') this.finishRace(true);   // (sent again when we come back)
          break;
        case 'podium': if (this.state === 'results') this.toPodium(); break;
        case 'cpu': this.cfg.humans[m.s] = false; R.riders[m.s].human = false; break;
        case 'away':
          if (this.mine.indexOf(m.s) >= 0) break;
          this.away[m.s] = !!m.on;
          if (m.quiet) break;
          this.ticker = m.on ? { text: G.SEATS[m.s].name + KAL.t(' MISTET NETTET · CPU KJØRER SÅ LENGE', ' LOST THE NETWORK · CPU RIDES MEANWHILE'), col: G.SEATS[m.s].light, t: 0 }
            : { text: G.SEATS[m.s].name + KAL.t(' ER TILBAKE', ' IS BACK'), col: G.SEATS[m.s].light, t: 0 };
          break;
        default: break;
      }
    },
    loadSnap(m) {
      const R = this.race, N = this.net;
      if (this.hostOver || m.h <= this.lastSnapH) return;          // the fast channel may deliver out of order
      this.lastSnapH = m.h;
      // back after a lost link: the presses the host never got are gone; count ours from what it has
      if (this.resync) { this.resync = false; this.pend = []; for (const s of this.mine) this.pn[s] = (m.pc && m.pc[s]) || 0; }
      const old = R.riders.map((rd) => [rd.x, rd.y]);
      R.load(m.s);
      if (this.state === 'count' && R.state === 'run') { this.state = 'run'; this.countT = 2.4; }
      // run it forward to now, pressing again what the host had not had yet when it took the snapshot
      const T1 = R.time + G.clamp((N.room.now() - m.h) / 1000, 0, 0.25);
      this.pend = this.pend.filter((q) => q.n > (m.pc[q.seat] || 0));
      for (const q of this.pend) {
        if (q.T > R.time && q.T < T1) R.update(q.T - R.time);
        R.press(q.seat);
      }
      if (T1 > R.time + 1e-6) R.update(T1 - R.time);
      R.events.length = 0;
      // where the riders were drawn a moment ago: slide over from there (unless it is far)
      R.riders.forEach((rd, i) => {
        const dx = old[i][0] - rd.x + (rd.rox || 0), dy = old[i][1] - rd.y + (rd.roy || 0);
        if (dx * dx + dy * dy < 16) { rd.rox = dx; rd.roy = dy; } else { rd.rox = 0; rd.roy = 0; }
      });
    },
    // the host: a guest has gone, a CPU rider takes the seat
    onNetLeave(seat) {
      if (!this.race || seat < 0) return;
      this.cfg.humans[seat] = false;
      this.race.riders[seat].human = false;
      if (this.state === 'count' || this.state === 'run') this.bots.push(new G.RaceBot(this.race, seat, this.cfg.level));
      this.net.room.broadcast({ t: 'cpu', s: seat });
      this.ticker = { text: G.SEATS[seat].name + KAL.t(' FALT UT · CPU TAR OVER', ' LEFT · CPU TAKES OVER'), col: G.SEATS[seat].light, t: 0 };
    },
    // a link is down. Host: a guest's (a CPU rider rides its seat until it is back; everyone is told). Guest (seat < 0):
    // ours to the host: we ride on our own copy and say so on the screen
    onNetAway(seat) {
      if (!this.race || seat < 0 || !this.net) return;
      if (!this.awayBots) this.awayBots = {};
      this.away[seat] = true;
      if ((this.state === 'count' || this.state === 'run') && !this.awayBots[seat]) { this.awayBots[seat] = new G.RaceBot(this.race, seat, this.cfg.level); this.bots.push(this.awayBots[seat]); }
      this.net.room.broadcast({ t: 'away', s: seat, on: 1 });
      this.ticker = { text: G.SEATS[seat].name + KAL.t(' MISTET NETTET · CPU KJØRER SÅ LENGE', ' LOST THE NETWORK · CPU RIDES MEANWHILE'), col: G.SEATS[seat].light, t: 0 };
    },
    // (host) it is back: its seat is its own again, and it gets what it missed (the start comes first: a guest already
    // in this race rides on, one that missed the next race joins it now; the snapshots do the rest)
    onNetBack(seat, id) {
      const N = this.net;
      if (!N || !this.race) return;
      const b = this.awayBots && this.awayBots[seat];
      if (b) { this.bots = this.bots.filter((x) => x !== b); delete this.awayBots[seat]; }
      this.away[seat] = false;
      N.room.broadcast({ t: 'away', s: seat, on: 0 }, false, id);
      if (N.startMsg) N.room.send(id, N.startMsg);
      for (let i = 0; i < 4; i++) if (!this.cfg.humans[i] && N.startMsg && N.startMsg.kinds[i] !== 'cpu') N.room.send(id, { t: 'cpu', s: i });
      if (this.state === 'done' || this.state === 'results' || this.state === 'podium') N.room.send(id, { t: 'over', s: this.race.snap() });
      if (this.state === 'results' || this.state === 'podium') N.room.send(id, { t: 'res', cup: this.cup });
      if (this.state === 'podium') N.room.send(id, { t: 'podium' });
      this.ticker = { text: G.SEATS[seat].name + KAL.t(' ER TILBAKE', ' IS BACK'), col: G.SEATS[seat].light, t: 0 };
    },
    // (guest) the host is back: our own presses are counted afresh from the next snapshot
    onNetHostBack() { this.resync = true; },
    // a guest: the host is gone
    onNetLost() {
      this.net = null;
      this.lost = true; this.paused = false;
      G.audio.quiet();
      this.layout();
    },

    // ---------- update ----------
    update(dt) {
      if ((this.paused && !this.net) || this.lost) return;
      const race = this.race, N = this.net, guest = N && !N.host;
      for (let i = 0; i < 4; i++) if (this.flash[i] > 0) this.flash[i] -= dt;
      if (this.banner) { this.banner.t += dt; if (this.banner.t > 3.4) this.banner = null; }
      if (this.ticker) { this.ticker.t += dt; if (this.ticker.t > 2.4) this.ticker = null; }
      if (this.state === 'count') {
        // on several devices everyone counts down to the same moment on the host's clock
        if (N) this.countT = 2.4 - (this.at - N.room.now()) / 1000; else this.countT += dt;
        const k = Math.floor(this.countT / 0.8);
        if (this.countT >= 0 && k !== this.lastCount && k <= 2) { this.lastCount = k; G.audio.sfx('blip'); }
        if (this.countT >= 2.4) { this.state = 'run'; race.start(); }
      }
      if (this.state === 'run' || this.state === 'done') {
        for (const b of this.bots) b.update();
        race.update(dt);
        for (const e of race.events) this.onEvent(e);
        race.events.length = 0;
        if (N && N.host && this.state === 'run') this.netTick(dt);
        // a guest's race is over when the host says so
        if (this.state === 'run' && race.over && !guest) {
          this.state = 'done'; this.overT = 0;
          if (N) N.room.broadcast({ t: 'over', s: race.snap() });
        }
      }
      if (this.state === 'done') { this.overT += dt; if (this.overT > 1.6 && !guest) this.finishRace(); }
      else if (this.state === 'results' || this.state === 'podium') this.overT += dt;
      RV.update(this.state === 'results' || this.state === 'podium' ? dt * 0.3 : dt, race);
      for (const p of this.pops) p.t += dt;
      this.pops = this.pops.filter((p) => p.t < p.life);
      // the music and the snow hiss follow the pack
      let v = 0, ground = 0;
      for (const rd of race.riders) { v += rd.mode === 'ground' ? rd.s : rd.vx; if (rd.mode === 'ground') ground++; }
      v /= 4;
      if (this.state === 'run') {
        G.audio.setIntensity(G.clamp((v - 9) / 12, 0, 1) * 0.85);
        G.audio.ride(G.clamp((v - 5) / 20, 0, 1) * (ground / 4), 0, false, 0, false);
      } else G.audio.quiet();
      if (this.state === 'podium') this.updateFireworks(dt);
    },
    pan(x) { const c = Rn().cam; return G.clamp(((x - c.x) * c.ppm + c.ax * G.W) / G.W, 0, 0.999); },
    // a word over a rider's head (follows the rider)
    pop(text, col, seat, size, life) { this.pops.push({ text, col, seat, size: size || 1, t: 0, life: life || 1.3 }); if (this.pops.length > 10) this.pops.shift(); },
    onEvent(e) {
      const race = this.race, R = Rn(), A = G.audio;
      if (this.net && (e.type === 'gate' || e.type === 'finish' || e.type === 'respawn')) {
        if (!this.net.host && !e.net) return;                     // the guest's own copy only guesses these
        if (this.net.host) this.net.room.broadcast({ t: 'e', e });
      }
      const rd = e.seat >= 0 ? race.riders[e.seat] : null, st = rd ? G.SEATS[rd.seat] : null;
      const u = this.pan(e.x);
      switch (e.type) {
        case 'go': A.sfx('select'); break;
        case 'jump': A.sfx('jump', u, 0.7); R.spray(rd.x - 0.3, rd.y, 5, -2, -2, 3, 0.1, 0.6, 'snow'); break;
        case 'land': if (e.impact > 4) A.sfx('land', u, G.clamp(e.impact / 14, 0.15, 0.7)); R.spray(rd.x, rd.y, 6, rd.vx * 0.15, -3, 4, 0.12, 0.7, 'snow'); rd.pomKick = 6; break;
        case 'bump': {
          A.sfx('touch', u, G.clamp(e.close / 5, 0.2, 0.9)); R.spray(rd.x + rd.S.len * 0.5, rd.y - 0.3, 6, 0, -2, 3, 0.1, 0.5, 'snow'); rd.pomKick = 4;
          // the one hit from behind shoots off: snow from under its tail, and a word over it
          const hb = race.riders[e.other];
          if (hb && e.boost > 0.6) { R.spray(hb.x - hb.S.len * 0.5, hb.y - 0.1, 8, -3, -1.5, 3, 0.1, 0.6, 'snow'); hb.pomKick = 6; this.pop(KAL.t('DYTT!', 'SHOVE!'), G.SEATS[hb.seat].light, hb.seat, 0.7, 0.8); }
          break;
        }
        case 'stomp': {
          if (e.again) break;                                      // (sliding along the same sled: once is enough)
          A.sfx('bounce', u);
          // on the nose: a kick forward; on the tail: braked
          this.pop(e.front ? KAL.t('SPRETT!', 'BOING!') : KAL.t('DUNK!', 'BONK!'), st.light, rd.seat, 0.7, 0.9);
          if (e.front) R.spray(rd.x - rd.S.len * 0.3, rd.y + 0.2, 7, -2.5, -1, 3, 0.1, 0.5, 'snow');
          break;
        }
        case 'vault': {
          // leapfrog: a push off the other one's back (it ducks), and a word over the jumper
          A.sfx('bounce', u, 0.8);
          const ob = race.riders[e.other];
          if (ob) { R.spray(ob.x - ob.S.len * 0.2, ob.y - ob.S.hgt * 0.7, 7, 0, -1.5, 2.5, 0.1, 0.5, 'snow'); ob.pomKick = 6; }
          this.pop(KAL.t('BUKK!', 'LEAPFROG!'), st.light, rd.seat, 0.75, 0.9);
          break;
        }
        case 'kick': R.spray(rd.x - rd.S.len * 0.3, rd.y - 0.05, 3, -1.5, -1.2, 1.4, 0.09, 0.5, 'snow'); rd.pomKick = 2; break;
        case 'flyover': A.sfx('hop', u, 0.5); this.pop(KAL.t('FORBI!', 'PASSED!'), st.light, rd.seat, 0.75, 0.9); break;
        // the ski jump at the start: the length, as a ski jump is measured (past the K-point it is cheered)
        case 'hill': {
          const d = Math.round(e.d), k = d >= G.RACE_HILL_K;
          this.pop(d + ' m' + (k ? '!' : ''), st.light, rd.seat, k ? 1.05 : 0.85, 1.6);
          if (k) { A.sfx('star', u, 2); R.burst(rd.x, rd.y - 1.5, 'star', 8); }
          break;
        }
        // the one being leapfrogged jumped right away: the jumper is stopped
        case 'block': A.sfx('touch', u, 0.8); rd.pomKick = 6; this.pop(KAL.t('BLOKK!', 'BLOCKED!'), st.light, rd.seat, 0.8, 0.9); break;
        case 'respawn':
          A.sfx('hop', u); R.spray(rd.x, rd.y - 0.4, 22, 0, -1.5, 4, 0.22, 0.9, 'snow'); R.spray(rd.x, rd.y - 0.4, 6, 0, -0.5, 1.5, 0.6, 1.2, 'smoke');
          break;
        case 'gate': {
          A.sfx('star', u, 3); A.sfx('mission');
          const gy = race.t.h(e.gx) - 4.75;
          R.burst(e.gx, gy, 'star', 14);
          this.pop('+1', st.light, rd.seat, 1.2, 1.5);
          this.ticker = { text: KAL.t('PORT ', 'GATE ') + e.k + ' · ' + st.name, col: st.light, t: 0 };
          if (rd.human) G.vibrate(20);
          break;
        }
        case 'finish':
          if (e.place === 1) {
            A.sfx('record'); R.burst(rd.x, rd.y - 2, 'confetti', 50);
            this.pop(KAL.t('+3 MÅL!', '+3 WIN!'), st.light, rd.seat, 1.35, 2);
            this.ticker = { text: st.name + KAL.t(' VANT!', ' WINS!'), col: st.light, t: 0 };
          } else { A.sfx('hop', u); this.pop(KAL.t(e.place + '.', ord(e.place)), st.light, rd.seat, 0.9, 1.4); }
          break;
        default: break;
      }
    },

    // ---------- drawing ----------
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, race = this.race;
      RV.draw(ctx, race);
      this.drawPops(ctx);
      if (this.state === 'results') { this.drawResults(ctx); this.drawAway(ctx); return; }
      if (this.state === 'podium') { this.drawPodium(ctx); this.drawAway(ctx); return; }
      this.drawHud(ctx);
      this.drawAway(ctx);
      if (this.lost) {
        UI().dim(ctx, 0.6);
        const lost = KAL.t('MISTET KONTAKTEN MED VERTEN', 'LOST CONTACT WITH THE HOST'), why = KAL.t('verten har gått ut av rennet, eller nettet falt bort', 'the host left the race, or the network dropped');
        UI().text(ctx, lost, W / 2, H / 2 - 40 * u, { size: UI().fitSize(ctx, lost, 24 * u, W - 40 - lost.length * 2, 900), weight: 900, align: 'center', spacing: 2 });
        UI().text(ctx, why, W / 2, H / 2 - 8 * u, { size: UI().fitSize(ctx, why, 13 * u, W - 24, 700), weight: 700, align: 'center', color: '#c8d4ff' });
        this.drawButtons(ctx);
        return;
      }
      if (this.state === 'count' && this.countT < 0) {
        UI().text(ctx, KAL.t('KLAR?', 'READY?'), W / 2, H * 0.42, { size: 54 * u, weight: 900, align: 'center', sd: 3 });
      } else if (this.state === 'count') {
        const k = 3 - Math.floor(this.countT / 0.8), f = (this.countT % 0.8) / 0.8;
        const txt = k > 0 ? String(k) : RW.go;
        UI().text(ctx, txt, W / 2, H * 0.42, { size: (k > 0 ? 80 : 60) * u * (1.2 - f * 0.25), weight: 900, align: 'center', alpha: 1 - f * 0.5, sd: 3 });
        if (this.humans().length > 1) UI().text(ctx, 'tap your own corner to jump', W / 2, H * 0.42 + 64 * u, { size: 14 * u, weight: 800, align: 'center', color: '#c8d4ff' });
        else if (this.humans().length === 1) UI().text(ctx, 'tap anywhere to jump · no flips in this race', W / 2, H * 0.42 + 64 * u, { size: 14 * u, weight: 800, align: 'center', color: '#c8d4ff' });
      } else if (this.state === 'run' && this.race.runT < 0.7) {
        UI().text(ctx, RW.go, W / 2, H * 0.42, { size: 60 * u, weight: 900, align: 'center', alpha: 1 - this.race.runT / 0.7, sd: 3 });
      }
      if (this.paused) {
        UI().dim(ctx, 0.55);
        const p = this.panelR;
        UI().panel(ctx, p.x, p.y, p.w, p.h);
        UI().text(ctx, KAL.t('PAUSE', 'PAUSED'), W / 2, p.y + 32 * u, { size: 26 * u, weight: 900, align: 'center', spacing: 3 });
        this.drawButtons(ctx);
      }
    },
    // (guest) no link to the host: we ride on our own copy, and try to come back. Just under the pause button, above
    // the riders (the camera keeps them in the middle); the news line moves down under it meanwhile.
    awayPanel() { const N = this.net; return !!N && !N.host && N.awayNow && !this.lost; },
    drawAway(ctx) {
      const N = this.net;
      if (!this.awayPanel()) return;
      const u = G.u, W = G.W, left = Math.ceil(N.room.awayLeft()), y = G.safe.t + 96 * u;
      const txt = KAL.t('Mistet nettet – kobler til igjen …', 'Lost the network – reconnecting …');
      const fs = UI().fitSize(ctx, txt, 15 * u, W - 60 * u, 900), w = Math.min(W - 24 * u, UI().measure(ctx, txt, fs, 900) + 60 * u);
      UI().fillRR(ctx, W / 2 - w / 2, y - 20 * u, w, 50 * u, 12 * u, 'rgba(40,10,10,0.78)', 'rgba(255,170,150,0.6)', 1.5);
      UI().text(ctx, txt, W / 2, y, { size: fs, weight: 900, align: 'center', color: '#ffd0c0', alpha: 0.7 + 0.3 * Math.sin(G.time * 5), shadow: false });
      UI().text(ctx, left + ' s', W / 2, y + 19 * u, { size: 12 * u, weight: 800, align: 'center', color: '#ffe8de', shadow: false });
    },
    drawPops(ctx) {
      const u = G.u;
      const race = this.race;
      for (const p of this.pops) {
        const k = p.t / p.life, rd = race.riders[p.seat];
        const [sx, sy0] = Rn().toS(rd.x, rd.y - rd.S.hgt - 1.1);
        const a = k < 0.1 ? k / 0.1 : 1 - G.smooth((k - 0.6) / 0.4);
        const sc = 1 + (k < 0.12 ? (0.12 - k) * 3 : 0);
        UI().text(ctx, p.text, G.clamp(sx, 60 * u, G.W - 60 * u), sy0 - k * 40 * u, { size: 26 * u * p.size * sc, weight: 900, align: 'center', color: p.col, alpha: a, sd: 2 });
      }
    },
    drawHud(ctx) {
      const u = G.u, W = G.W, H = G.H, s = G.safe, race = this.race, cup = this.cup;
      RV.edges(ctx, race, this.B);
      // progress along the course: gates, the finish and a dot per rider
      const bw = Math.min(W * 0.44, 420 * u), bx = (W - bw) / 2, by = s.t + 16 * u;
      UI().fillRR(ctx, bx - 12 * u, by - 10 * u, bw + 24 * u, 20 * u, 10 * u, 'rgba(8,14,44,0.55)');
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(bx, by - 1, bw, 2);
      for (const g of race.gates) {
        const gx = bx + bw * (g.x - race.X0) / race.L;
        UI().icon(ctx, 'star', gx, by, (g.owner >= 0 ? 7 : 6) * u, g.owner >= 0 ? G.SEATS[g.owner].col : '#ffd34a');
      }
      UI().icon(ctx, 'flag', bx + bw, by, 7 * u, '#ffffff');
      const rs = race.riders.slice().sort((a, b) => a.x - b.x);
      for (const rd of rs) {
        const px = bx + bw * G.clamp((rd.x - race.X0) / race.L, 0, 1);
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, by, 5.5 * u, 0, TAU); ctx.fill();
        ctx.fillStyle = G.SEATS[rd.seat].col; ctx.beginPath(); ctx.arc(px, by, 4 * u, 0, TAU); ctx.fill();
      }
      // pause
      ctx.globalAlpha = 0.8; UI().button(ctx, this.pauseBtn, false, false); ctx.globalAlpha = 1;
      // the four corners: who is who, the jump button, points
      const B = this.B;
      const mine = this.humans();
      for (const st of G.SEATS) {
        const rd = race.riders[st.id], human = this.cfg.humans[st.id], here = mine.indexOf(st.id) >= 0;
        const left = st.corner[1] === 'l', top = st.corner[0] === 't';
        const Bs = here ? B : B * 0.7;
        const x = left ? s.l + 10 * u : W - s.r - 10 * u - Bs, y = top ? s.t + 10 * u : H - s.b - 10 * u - Bs;
        ctx.drawImage(cornerPic(st.id, rd.S.id, B, this.flash[st.id] > 0, human), x, y, Bs, Bs);
        const tx = left ? x + Bs + 8 * u : x - 8 * u, al = left ? 'left' : 'right';
        const pts = rd.gatePts + rd.finPts;
        UI().text(ctx, st.name, tx, y + Bs * 0.32, { size: 13 * u, weight: 900, spacing: 1, align: al, color: st.light });
        UI().text(ctx, '★ ' + pts + (cup.cup ? '   Σ ' + (cup.totals[st.id] + pts) : ''), tx, y + Bs * 0.66, { size: 14 * u, weight: 900, align: al, color: '#ffe08a' });
        if (here && G.input.lastDevice === 'keyboard' && mine.length > 1) UI().text(ctx, 'KEY ' + st.keyName, tx, y + Bs * 0.94, { size: 11 * u, weight: 800, align: al, color: '#c8d4ff', shadow: false });
        else if (this.net && human && !here) UI().text(ctx, this.away && this.away[st.id] ? KAL.t('BORTE · CPU', 'AWAY · CPU') : KAL.t('NETT', 'ONLINE'), tx, y + Bs * 0.94, { size: 10 * u, weight: 800, align: al, color: this.away && this.away[st.id] ? '#ffb0a0' : '#c8d4ff', shadow: false });
      }
      // start banner and the latest news
      if (this.banner) {
        const b = this.banner, a = b.t < 0.4 ? b.t / 0.4 : 1 - G.smooth((b.t - 2.6) / 0.8);
        UI().text(ctx, b.text, W / 2, H * (G.portrait ? 0.24 : 0.22), { size: 30 * u, weight: 900, align: 'center', spacing: 6, alpha: a, sd: 2 });
        UI().text(ctx, b.sub, W / 2, H * (G.portrait ? 0.24 : 0.22) + 30 * u, { size: 13 * u, weight: 800, align: 'center', spacing: 4, color: '#c8d4ff', alpha: a });
      }
      if (this.ticker) {
        const t = this.ticker, a = t.t < 0.2 ? t.t / 0.2 : 1 - G.smooth((t.t - 1.8) / 0.6);
        UI().text(ctx, t.text, W / 2, s.t + (this.awayPanel() ? 150 : 92) * u, { size: UI().fitSize(ctx, t.text, 20 * u, W - 24 * u - t.text.length * 2, 900), weight: 900, align: 'center', spacing: 2, color: t.col, alpha: a, sd: 2 });
      }
    },
    drawResults(ctx) {
      const u = G.u, W = G.W, res = this.result, cup = this.cup;
      const k = G.smooth(this.overT / 0.4);
      UI().dim(ctx, 0.45 * k);
      const P = this.panel;
      ctx.globalAlpha = k;
      UI().panel(ctx, P.x, P.y, P.w, P.h, 18 * u, 0.86);
      const w0 = res.rows[0];
      UI().text(ctx, G.SEATS[w0.seat].name + KAL.t(' VANT!', ' WINS!'), W / 2, P.y + 34 * u, { size: 28 * u, weight: 900, align: 'center', spacing: 2, color: G.SEATS[w0.seat].light });
      UI().text(ctx, this.race.track.name + (cup.cup ? '  ·  ' + RW.raceNo(cup.k + 1) : ''), W / 2, P.y + 62 * u, { size: 12 * u, weight: 900, align: 'center', spacing: 2, color: '#a8b4e0', shadow: false });
      const top = P.y + 84 * u, bottom = this.btnTop - 8 * u;
      const rowH = Math.min(52 * u, (bottom - top) / 4);
      const xs = { place: P.x + 30 * u, nisse: P.x + 60 * u, name: P.x + 110 * u, pts: P.x + P.w - 30 * u };
      const cPort = Math.max(P.x + P.w * 0.62, xs.pts - 150 * u), cMal = Math.max(P.x + P.w * 0.76, xs.pts - 100 * u);
      // header
      UI().text(ctx, KAL.t('PORT', 'GATES'), cPort, top - 4 * u, { size: 10 * u, weight: 900, align: 'center', spacing: 1.5, color: '#a8b4e0', shadow: false });
      UI().text(ctx, KAL.t('MÅL', 'FINISH'), cMal, top - 4 * u, { size: 10 * u, weight: 900, align: 'center', spacing: 1.5, color: '#a8b4e0', shadow: false });
      UI().text(ctx, cup.cup ? 'Σ' : '★', xs.pts - 10 * u, top - 4 * u, { size: 11 * u, weight: 900, align: 'right', color: '#a8b4e0', shadow: false });
      const rows = cup.cup ? this.standings().map((seat) => res.rows.find((r) => r.seat === seat)) : res.rows;
      rows.forEach((r, i) => {
        const y = top + 8 * u + i * rowH, st = G.SEATS[r.seat];
        UI().fillRR(ctx, P.x + 16 * u, y, P.w - 32 * u, rowH - 6 * u, (rowH - 6 * u) / 2, i === 0 ? 'rgba(255,211,74,0.16)' : 'rgba(255,255,255,0.05)');
        const cy = y + (rowH - 6 * u) / 2;
        UI().text(ctx, (i + 1) + '.', xs.place, cy, { size: 18 * u, weight: 900, align: 'center', color: i === 0 ? '#ffd34a' : '#ffffff' });
        const ic = sledIcon(r.sled, 44 * u);
        ctx.drawImage(ic, xs.nisse - 22 * u, cy - 11 * u, 44 * u, 22 * u);
        ctx.fillStyle = st.col; ctx.beginPath(); ctx.arc(xs.nisse + 26 * u, cy, 6 * u, 0, TAU); ctx.fill();
        UI().text(ctx, st.name, xs.name, cy - 7 * u, { size: 16 * u, weight: 900, color: st.light });
        const who = !this.cfg.humans[r.seat] ? ' · CPU' : this.net && this.mine.indexOf(r.seat) >= 0 ? KAL.t(' · DEG', ' · YOU') : '';
        const hd = Math.round(this.race.riders[r.seat].hillD || 0);       // the ski jump at the start
        const sub = G.SLEDS[r.sled].name + who + (cup.cup ? '   ' + KAL.t(r.place + '. i mål', 'finished ' + ord(r.place)) : '') + (hd > 0 ? '   ' + KAL.t('HOPP ', 'JUMP ') + hd + ' m' : '');
        UI().text(ctx, sub, xs.name, cy + 10 * u, { size: UI().fitSize(ctx, sub, 11 * u, cPort - xs.name - 22 * u, 800), weight: 800, color: '#a8b4e0', shadow: false });
        UI().text(ctx, r.gates ? '+' + r.gates : '–', cPort, cy, { size: 16 * u, weight: 900, align: 'center', color: '#ffe08a' });
        UI().text(ctx, r.fin ? '+' + r.fin : '–', cMal, cy, { size: 16 * u, weight: 900, align: 'center', color: '#ffe08a' });
        UI().text(ctx, String(cup.cup ? cup.totals[r.seat] : r.pts), xs.pts - 10 * u, cy, { size: 22 * u, weight: 900, align: 'right' });
      });
      ctx.globalAlpha = 1;
      if (this.net && !this.net.host) this.drawWait(ctx, P);
      else if (this.overT > 0.8) {
        const a = 0.5 + 0.5 * Math.sin(this.overT * 4);
        UI().text(ctx, 'tap anywhere: ' + this.buttons[2].label.toLowerCase(), W / 2, Math.min(G.H - 12 * u, P.y + P.h + 16 * u), { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff', alpha: a });
      }
      this.drawButtons(ctx);
    },
    drawPodium(ctx) {
      const u = G.u, W = G.W, cup = this.cup, t = G.sceneTime;
      UI().dim(ctx, 0.5);
      const P = this.panel;
      UI().panel(ctx, P.x, P.y, P.w, P.h, 18 * u, 0.8);
      const order = this.standings();
      const champ = KAL.t('MESTER: ', 'CHAMPION: ') + G.SEATS[order[0]].name + '!';
      UI().text(ctx, champ, W / 2, P.y + 36 * u, { size: UI().fitSize(ctx, champ, 30 * u, P.w - 40 * u, 900), weight: 900, align: 'center', spacing: 2, color: G.SEATS[order[0]].light });
      // the podium: 2 - 1 - 3
      const base = this.btnTop - 26 * u, sw = Math.min(150 * u, (P.w - 60 * u) / 3);
      const steps = [[1, -sw, 70], [0, 0, 110], [2, sw, 45]];
      for (const [rank, dx, hh] of steps) {
        const seat = order[rank], st = G.SEATS[seat];
        const x = W / 2 + dx - sw / 2 + 4 * u, h = hh * u;
        const g = ctx.createLinearGradient(0, base - h, 0, base);
        g.addColorStop(0, '#f4f2ee'); g.addColorStop(1, '#a8b4d8');
        ctx.fillStyle = g; ctx.fillRect(x, base - h, sw - 8 * u, h);
        ctx.fillStyle = st.col; ctx.fillRect(x, base - h, sw - 8 * u, 6 * u);
        UI().text(ctx, String(rank + 1), x + (sw - 8 * u) / 2, base - h / 2 + 4 * u, { size: 30 * u, weight: 900, align: 'center', color: '#3a4470', shadow: false });
        const ppm = Math.min(44 * u, sw * 0.32);
        const jump = rank === 0 ? Math.abs(Math.sin(t * 3)) * 14 * u : 0;
        drawRacer(ctx, x + (sw - 8 * u) / 2, base - h - 2 * u - jump, ppm, seat, this.cfg.sleds[seat], t, { arms: rank === 0 ? 'out' : 'hold' });
        UI().text(ctx, st.name + '  ' + cup.totals[seat], x + (sw - 8 * u) / 2, base - h - ppm * 2.1 - jump, { size: 15 * u, weight: 900, align: 'center', color: st.light });
      }
      const fourth = order[3];
      UI().text(ctx, '4. ' + G.SEATS[fourth].name + '  ' + cup.totals[fourth], W / 2, base + 14 * u, { size: 12 * u, weight: 800, align: 'center', color: '#a8b4e0', shadow: false });
      if (this.net && !this.net.host) this.drawWait(ctx, P);
      this.drawFireworks(ctx);
      this.drawButtons(ctx);
    },
    // a guest's results: the host picks what comes next
    drawWait(ctx, P) {
      const u = G.u, b = this.buttons[0], a = 0.6 + 0.4 * Math.sin(this.overT * 3);
      const x = b.x + b.w + (P.x + P.w - 24 * u - b.x - b.w) / 2;
      const wait = KAL.t('VERTEN VELGER HVA NÅ …', 'THE HOST PICKS WHAT’S NEXT …');
      UI().text(ctx, wait, x, b.y + b.h / 2, { size: UI().fitSize(ctx, wait, 14 * u, P.x + P.w - b.x - b.w - 40 * u, 900), weight: 900, align: 'center', color: '#c8d4ff', alpha: a, shadow: false });
    },
    updateFireworks(dt) {
      const W = G.W, H = G.H;
      this.fwT = (this.fwT || 0) - dt;
      if (this.fwT <= 0 && this.fw.length < 500) {
        this.fwT = 0.22 + Math.random() * 0.3;
        const cx = W * (0.15 + Math.random() * 0.7), cy = H * (0.12 + Math.random() * 0.3);
        const col = G.SEATS[Math.floor(Math.random() * 4)].light;
        for (let i = 0; i < 54; i++) { const a = (i / 54) * TAU, sp = (110 + Math.random() * 70) * G.u; this.fw.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 1.2 + Math.random() * 0.6, col }); }
        G.audio.sfx('star', cx / W, 2);
      }
      for (const p of this.fw) { p.t += dt; p.vy += 120 * G.u * dt; p.vx *= 1 - dt * 1.2; p.vy *= 1 - dt * 1.2; p.x += p.vx * dt; p.y += p.vy * dt; }
      this.fw = this.fw.filter((p) => p.t < p.life);
    },
    drawFireworks(ctx) {
      const S = G.art.spr;
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.fw) {
        const a = 1 - p.t / p.life, s = 11 * G.u * (0.6 + a * 0.4);
        ctx.globalAlpha = a;
        ctx.drawImage(S.warm, p.x - s, p.y - s, s * 2, s * 2);
        ctx.fillStyle = p.col; ctx.fillRect(p.x - 2 * G.u, p.y - 2 * G.u, 4 * G.u, 4 * G.u);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  }));
  void S;
})();
