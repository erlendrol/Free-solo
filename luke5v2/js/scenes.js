'use strict';
/* SCENES — title (the three events, over the arena at night from a slow crane camera), 'hopp' (the ski-jump menu:
   contest, practice, hill choice), settings, how to jump, the contest's final standings, and 'view' (preset cameras
   for the tools). The jump itself is in game.js; skiskyting and curling are their own scenes (biathlon.js,
   curling.js) and come back here through onExit. */
(function () {
  const G = window.G;
  const UI = G.ui;
  G.venues = {};
  G.getVenue = function (id) {
    const key = id + ':' + G.QSTEPS[G.perf.start || 0].id;
    if (G.venues[key]) return G.venues[key];
    // keep only one venue on the GPU at a time (memory on a tablet)
    for (const k in G.venues) delete G.venues[k];
    const Q = G.QSTEPS[G.perf.start || 0];
    const V = new G.Venue(G.HILLS[id], { trees: Q.trees, crowd: Q.crowd, terrain: 1, beams: 1, snow: 1 }).build().upload();
    G.log(`venue ${id} built in ${V.buildTime} ms: ` + JSON.stringify(V.counts));
    G.venues[key] = V;
    return V;
  };
  const CAMS = {
    inrun: (H, V) => { const P = H.inrun(32), B = H.inrun(39); return { eye: [B.x, B.y + 3.4, 0.6], at: [P.x + 60, P.y - 42, 0], fov: 64 }; },
    table: (H) => ({ eye: [6, 1.5, 14], at: [-2, 0.5, 0], fov: 45 }),
    side: (H) => { const x = H.kX * 0.45; return { eye: [x - 6, H.groundY(x) + 9, 22], at: [x + 4, H.groundY(x) + 4, 0], fov: 55 }; },
    wide: (H) => ({ eye: [H.kX + 120, H.groundY(H.kX) + 40, 160], at: [H.kX * 0.4, H.groundY(H.kX * 0.4) + 10, 0], fov: 55 }),
    outrun: (H) => ({ eye: [H.outEndX - 10, H.outY + 5, 8], at: [H.kX * 0.7, H.groundY(H.kX * 0.7) + 5, 0], fov: 58 }),
    top: (H, V) => ({ eye: [V.top.x - 14, V.top.y + 16, 12], at: [H.kX, H.groundY(H.kX), 0], fov: 60 }),
    knoll: (H) => ({ eye: [H.kX + 18, H.groundY(H.kX + 18) + 1.6, 18], at: [H.kX * 0.6, H.groundY(H.kX * 0.6) + 6, 0], fov: 50 }),
    aurora: (H) => ({ eye: [H.kX * 0.5, H.groundY(H.kX * 0.5) + 10, 30], at: [H.kX * 0.6 + 200, 400, -900], fov: 65 }),
  };
  G.CAMS = CAMS;
  // the title's slow crane: from the stadium up the hill to the tower and the sky (loops)
  function titleCam(H, V, t) {
    const k = (t % 48) / 48, a = k * Math.PI * 2;
    const cx = H.kX * 0.55, cy = H.groundY(cx);
    const r = 150 + 40 * Math.sin(a * 2);
    return { eye: [cx + Math.cos(a * 0.5 + 0.6) * r * 0.8 + 40, cy + 45 + 25 * Math.sin(a), Math.sin(a * 0.5 + 0.6) * r], at: [cx - 10 + 30 * Math.sin(a), cy + 20 + 20 * Math.sin(a * 0.7), 0], fov: 52 };
  }

  // The crane's clock is shared by the title and the ski-jump menu, so the camera never jumps between them.
  let craneT = 6;
  // the night hill behind both menus: the chosen hill's venue, its lines and the record board
  function hillBackdrop(S) {
    S.hill = G.HILLS[G.settings.hill] || G.HILLS.stor;
    S.V = G.getVenue(S.hill.id); G.R.setVenue(S.V);
    const hr = G.scenes.jump.hillRecord.call({ hill: S.hill });
    G.R.lines = [S.hill.K, S.hill.HS, 0, hr.d]; G.R.lineA = [1, 0, 0.8, 0];
    G.R.recordBoard(hr.d, hr.who);
    G.R.storm = 0; G.R.cheer = 0.15; G.R.wave = 0; G.R.aurI = 1;
  }
  function savedContest() { const s = G.Contest.load(G.store.get('contest', null)); return s && !s.finished() ? s : null; }
  const MENU_AUDIO = { phase: 'none', v: 0, crowd: 0.3, cheer: 0.05 };

  // ---------- title: the three events ----------
  const EVENTS = [
    { id: 'hopp', label: 'SKIHOPP', icon: 'jump', col: '#ff8a6a', tag: 'Tre bakker · ti rivaler' },
    { id: 'skiskyting', label: 'SKISKYTING', icon: 'target', col: '#6fd2ff', tag: 'Sprint 10 km · to skytinger', wait: 'Lysløypa tennes …' },
    { id: 'curling', label: 'CURLING', icon: 'stone', col: '#7dffc0', tag: '1–4 spillere på isen', wait: 'Isen feies …' },
  ];
  const lower = (s) => s.charAt(0) + s.slice(1).toLowerCase();
  // the line under each event: what you have done there so far, or else what it is
  function eventNote(E) {
    try {
      if (E.id === 'hopp') {
        if (savedContest()) return 'Konkurranse pågår';
        let best = null;
        for (const id of ['normal', 'stor', 'fly']) { const b = G.Records.best(id); if (b && (!best || b.dist > best.dist)) best = { dist: b.dist, hill: G.HILLS[id].name }; }
        if (best) return 'Lengst: ' + G.fmtD(best.dist) + ' · ' + lower(best.hill);
      } else if (E.id === 'skiskyting' && G.BI && G.BI.records) {
        const r = G.BI.records();
        let rank = 0, time = 0;
        for (const k in r.bestRank) if (!rank || r.bestRank[k] < rank) rank = r.bestRank[k];
        for (const k in r.best) if (!time || r.best[k] < time) time = r.best[k];
        if (r.races && rank) return 'Beste: ' + rank + '. plass' + (time ? ' · ' + G.BI.fmtTime(time) : '');
      } else if (E.id === 'curling') {
        const r = G.store.get('curl_records', null);
        if (r && r.played) {
          let won = 0;
          for (const k in r.won || {}) won += r.won[k];
          const played = r.played + (r.played === 1 ? ' kamp' : ' kamper');
          if (won) return played + ' · ' + won + (won === 1 ? ' seier' : ' seire');
          return r.bestPct ? played + ' · beste treff ' + r.bestPct + ' %' : played;
        }
      }
    } catch (e) { /* a note is never worth a crash */ }
    return E.tag;
  }
  G.scenes.title = Object.assign(G.menuScene({}), {
    enter() {
      this.launch = null; this.pressedBtn = null;
      hillBackdrop(this);
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, b = [], port = G.portrait;
      const bw = port ? Math.min(W - 40 * u, 360 * u) : Math.min(300 * u, W * 0.31);
      const x = port ? W / 2 - bw / 2 : W - G.safe.r - bw - 28 * u;
      // three cards and a row of two small buttons (258 u in all), pressed together on a low screen
      const top = port ? H * 0.42 : G.safe.t + 14 * u, room = H - G.safe.b - 14 * u - top;
      const k = Math.min(1, room / (258 * u));
      const ch = 62 * u * k, sh = 42 * u * k, gap = 10 * u * k;
      let y = port ? top : top + (room - 258 * u * k) / 2;
      for (const E of EVENTS) { b.push({ x, y, w: bw, h: ch, label: E.label, card: E, note: eventNote(E), action: () => this.open(E) }); y += ch + gap; }
      const hw = (bw - gap) / 2;
      b.push({ x, y, w: hw, h: sh, label: 'INNSTILLINGER', icon: 'gear', action: () => G.setScene('settings', { from: 'title' }) });
      b.push({ x: x + hw + gap, y, w: hw, h: sh, label: 'KALENDER', icon: 'cal', action: () => G.toCalendar() });
      this.focus = this.buttons.length === b.length ? this.focus : 0;
      this.buttons = b;
    },
    open(E) {
      if (this.launch) return;
      if (E.id === 'hopp') { G.setScene('hopp'); return; }
      this.launch = { E, n: 0 };
    },
    // the other arenas take a moment to build: the event's name is on screen first, then the scene changes
    go() {
      const E = this.launch.E, back = () => G.setScene('title');
      this.launch = null;
      G.audio.quiet();
      G.setScene(E.id, E.id === 'skiskyting' ? { mode: 'menu', onExit: back } : { onExit: back });
    },
    onResize() { this.layout(); },
    onPointerDown(p) { if (!this.launch) this.menuDown(p); },
    onPointerUp(p, c) { if (this.launch) { this.pressedBtn = null; return; } this.menuUp(p, c); },
    onKey(c, d) { if (!this.launch) this.menuKey(c, d); },
    update(dt) { craneT += dt; G.R.t += dt; G.audio.update(MENU_AUDIO, dt); },
    simOnly() { if (this.launch) this.go(); },
    render3d() { G.R.frame(titleCam(this.hill, this.V, craneT), { snow: 0.8 }); },
    // an event card: the button's body, a stripe and an icon in the event's colour, the name and one line under it
    card(ctx, b, pressed, focused) {
      const u = G.u, E = b.card, k = b.h / (62 * u), y = b.y + (pressed ? 2 : 0);
      const e = UI.buttonBody(b.w, b.h, Math.min(13 * u, b.h / 3), false, !!pressed, !!focused, false, false);
      ctx.drawImage(e.c, b.x - e.m, y - e.m, b.w + 2 * e.m, b.h + 2 * e.m);
      UI.fillRR(ctx, b.x + 7 * u, y + b.h * 0.2, 4 * u, b.h * 0.6, 2 * u, E.col);
      UI.icon(ctx, E.icon, b.x + 37 * u, y + b.h / 2, 13 * u * k, E.col);
      const tx = b.x + 64 * u, tw = b.w - 64 * u - 30 * u;
      const ts = UI.fitSize(ctx, E.label, 20 * u * k, tw - 1.6 * E.label.length, 900);
      UI.text(ctx, E.label, tx, y + b.h * 0.37, { size: ts, weight: 900, spacing: 1.6 });
      UI.text(ctx, b.note, tx, y + b.h * 0.71, { size: UI.fitSize(ctx, b.note, 11.5 * u * Math.max(k, 0.85), tw, 700), weight: 700, color: '#bfd0f0', sd: 1 });
      UI.icon(ctx, 'continue', b.x + b.w - 19 * u, y + b.h / 2, 6.5 * u, '#8fa3d8');
    },
    render(ctx) {
      const u = G.u, port = G.portrait;
      // the logo has the width of the screen (portrait) or the space to the left of the cards, and never more
      const l = G.safe.l + 12 * u, r = port ? G.W - G.safe.r - 12 * u : this.buttons[0].x - 16 * u;
      const lx = (l + r) / 2, ly = port ? G.H * 0.2 : G.H * 0.36;
      const size = Math.min(port ? G.W / 7.5 : G.W / 12, 92 * u, (r - l) / (UI.logoRatio() + 0.12));
      UI.logo(ctx, lx, ly, size, craneT);
      UI.text(ctx, 'VINTERLEKER UNDER NORDLYSET', lx, ly + size * 0.75, { size: 14 * u, weight: 800, align: 'center', color: '#bfe4ff', spacing: 3 });
      UI.text(ctx, 'SKIHOPP · SKISKYTING · CURLING', lx, ly + size * 0.75 + 24 * u, { size: 11 * u, weight: 700, align: 'center', color: '#a9b8e0', spacing: 1 });
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      this.buttons.forEach((b, i) => {
        const pressed = this.pressedBtn === b, focused = kb && i === this.focus;
        if (b.card) this.card(ctx, b, pressed, focused); else UI.button(ctx, b, pressed, focused);
      });
      UI.text(ctx, 'v' + G.VERSION, G.W - G.safe.r - 8 * u, G.H - G.safe.b - 10 * u, { size: 10 * u, align: 'right', color: '#6f7ba3', shadow: false });
      if (this.launch) {
        // the same words, in the same place, as the event's own loading screen
        const E = this.launch.E;
        UI.dim(ctx, 0.88);
        UI.text(ctx, E.label, G.W / 2, G.H / 2 - 12 * u, { size: 26 * u, weight: 900, align: 'center' });
        UI.text(ctx, E.wait, G.W / 2, G.H / 2 + 18 * u, { size: 13 * u, weight: 700, align: 'center', color: '#9fb0d8' });
        if (++this.launch.n >= 2) this.go();
      }
    },
  });

  // ---------- ski jumping: the event's own menu ----------
  G.scenes.hopp = Object.assign(G.menuScene({}), {
    enter() {
      hillBackdrop(this);
      this.saved = savedContest();
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, b = [];
      const port = G.portrait;
      const bw = port ? Math.min(W - 40 * u, 340 * u) : Math.min(280 * u, W * 0.3), bh = 46 * u, gap = 10 * u;
      const x = port ? W / 2 - bw / 2 : W - G.safe.r - bw - 28 * u;
      let y = port ? H * 0.42 : Math.max(G.safe.t + 30 * u, H / 2 - 150 * u);
      if (this.saved) { b.push({ x, y, w: bw, h: bh, label: 'FORTSETT KONKURRANSEN', primary: true, icon: 'continue', action: () => { G.contest = this.saved; G.setScene('jump', { mode: 'contest' }); } }); y += bh + gap; }
      b.push({ x, y, w: bw, h: bh, label: 'KONKURRANSE', primary: !this.saved, icon: 'trophy', action: () => { G.contest = new G.Contest({ hill: this.hill.id }); G.store.set('contest', G.contest.save()); G.setScene('jump', { mode: 'contest' }); } }); y += bh + gap;
      b.push({ x, y, w: bw, h: bh, label: 'TRENING', icon: 'play', action: () => G.setScene('jump', { mode: 'practice' }) }); y += bh + gap;
      b.push({ x, y, w: bw, h: bh, label: () => 'BAKKE: ' + this.hill.name, icon: 'flag', action: () => this.nextHill() }); y += bh + gap;
      const hw = (bw - gap) / 2;
      b.push({ x, y, w: hw, h: bh, label: 'SLIK HOPPER DU', icon: 'help', action: () => G.setScene('help') });
      b.push({ x: x + hw + gap, y, w: hw, h: bh, label: 'INNSTILLINGER', icon: 'gear', action: () => G.setScene('settings', { from: 'hopp' }) }); y += bh + gap;
      b.push({ x, y, w: bw, h: bh, label: 'TILBAKE', icon: 'back', action: () => G.setScene('title') });
      // the same number of buttons = the same menu (a new hill, a turned screen): the keyboard focus stays where it was
      this.focus = this.buttons.length === b.length ? this.focus : 0;
      this.buttons = b;
    },
    nextHill() {
      const ids = ['normal', 'stor', 'fly'];
      const id = ids[(ids.indexOf(this.hill.id) + 1) % ids.length];
      G.settings.hill = id; G.saveSettings();
      this.enter();
    },
    onResize() { this.layout(); },
    onPointerDown(p) { this.menuDown(p); },
    onPointerUp(p, c) { this.menuUp(p, c); },
    onKey(c, d) { if (d && (c === 'Escape' || c === 'GpB')) { G.setScene('title'); return; } this.menuKey(c, d); },
    onBack() { G.setScene('title'); },
    update(dt) { craneT += dt; G.R.t += dt; G.audio.update(MENU_AUDIO, dt); },
    render3d() { G.R.frame(titleCam(this.hill, this.V, craneT), { snow: 0.8 }); },
    render(ctx) {
      const u = G.u, port = G.portrait;
      const lx = port ? G.W / 2 : G.safe.l + Math.min(G.W * 0.33, 330 * u), ly = port ? G.H * 0.2 : G.H * 0.36;
      const size = Math.min(port ? G.W / 7.5 : G.W / 14, 58 * u);
      UI.text(ctx, 'FROSTLEKENE', lx, ly - size * 0.78, { size: 12 * u, weight: 900, align: 'center', color: '#8fe0ff', spacing: 3, shadow: false });
      UI.text(ctx, 'SKIHOPP', lx, ly, { size, weight: 900, align: 'center', spacing: 3, sd: 2.5 });
      UI.text(ctx, this.hill.name + ' · FROSTHEIM', lx, ly + size * 0.82, { size: 14 * u, weight: 800, align: 'center', color: '#bfe4ff', spacing: 3 });
      const H = this.hill, best = G.Records.best(H.id), rec = G.scenes.jump.hillRecord.call({ hill: H });
      const info = 'K ' + H.K + ' · HS ' + H.HS + (rec ? ' · BAKKEREKORD ' + G.fmtD(rec.d) : '') + (best ? ' · DIN BESTE ' + G.fmtD(best.dist) : '');
      UI.text(ctx, info, lx, ly + size * 0.82 + 24 * u, { size: 11 * u, weight: 700, align: 'center', color: '#a9b8e0' });
      this.drawButtons(ctx);
    },
  });

  // ---------- settings ----------
  const OPTS = [
    { k: 'scheme', label: 'KONTROLL', vals: ['balance', 'glide', 'pulse'], names: { balance: 'BALANSE (ekspert)', glide: 'GLI (lett)', pulse: 'PULS (klassisk)' } },
    { k: 'balance', label: 'BALANSE', vals: ['calm', 'normal', 'wild'], names: { calm: 'ROLIG', normal: 'NORMAL', wild: 'VILL' } },
    { k: 'sens', label: 'FØLSOMHET', vals: ['low', 'mid', 'high'], names: { low: 'LAV', mid: 'MIDDELS', high: 'HØY' } },
    { k: 'flightCam', label: 'KAMERA I LUFTA', vals: ['auto', 'tv', 'side'], names: { auto: 'AUTO', tv: 'TV (wire-cam)', side: 'SIDE (klassisk)' } },
    { k: 'aids', label: 'HJELPELINJER', vals: [true, false], names: { true: 'PÅ', false: 'AV' } },
    { k: 'replays', label: 'REPRISER', vals: [true, false], names: { true: 'PÅ', false: 'AV' } },
    { k: 'quality', label: 'GRAFIKK', vals: ['auto', 'high', 'medium', 'low'], names: { auto: 'AUTO', high: 'HØY', medium: 'MIDDELS', low: 'LAV' } },
    { k: 'sfx', label: 'LYD', vals: [0, 2, 4, 6, 8, 10], names: null },
    { k: 'haptics', label: 'VIBRASJON', vals: [true, false], names: { true: 'PÅ', false: 'AV' } },
    { k: 'fullscreen', label: 'FULLSKJERM', vals: [true, false], names: { true: 'PÅ', false: 'AV' } },
  ];
  // what holds for all three events; the rest is how the ski jump is steered and shown
  const SHARED = ['quality', 'sfx', 'haptics', 'fullscreen'];
  G.scenes.settings = Object.assign(G.menuScene({}), {
    // from the title: only the shared ones (skiskyting and curling have their own choices in their own menus)
    enter(p) {
      this.from = p && (p.from === 'title' || p.from === 'hopp') ? p.from : 'hopp';
      this.opts = this.from === 'title' ? OPTS.filter((o) => SHARED.includes(o.k)) : OPTS;
      this.taps = 0; this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, b = [];
      const n = this.opts.length + 1, bh = Math.min(44 * u, (H - G.safe.t - G.safe.b - 90 * u) / n - 8 * u), bw = Math.min(W - 40 * u, 460 * u), x = W / 2 - bw / 2;
      // a short list sits in the middle of the screen, a long one starts under the heading
      let y = Math.max(G.safe.t + 64 * u, (H - n * (bh + 8 * u)) / 2);
      this.headY = y - 30 * u;
      for (const o of this.opts) {
        b.push({ x, y, w: bw, h: bh, label: () => o.label + ': ' + (o.names ? o.names[String(G.settings[o.k])] : String(G.settings[o.k])), action: () => {
          const i = o.vals.indexOf(G.settings[o.k]); G.settings[o.k] = o.vals[(i + 1) % o.vals.length]; G.saveSettings();
          if (o.k === 'quality') G.applyQuality(true);
          if (o.k === 'sfx') G.audio.applyVolumes();
        } });
        y += bh + 8 * u;
      }
      b.push({ x, y, w: bw, h: bh, label: 'TILBAKE', primary: true, icon: 'back', action: () => G.setScene(this.from) });
      this.buttons = b; this.focus = 0;
      this.verRect = { x: W - 120 * u, y: H - 40 * u, w: 120 * u, h: 40 * u };
    },
    onResize() { this.layout(); },
    onPointerDown(p) {
      if (UI.inRect(this.verRect, p.x, p.y)) { if (++this.taps >= 5) { this.taps = 0; G.settings.fps = !G.settings.fps; G.saveSettings(); } return; }
      this.menuDown(p);
    },
    onPointerUp(p, c) { this.menuUp(p, c); },
    onKey(c, d) { if (d && (c === 'Escape' || c === 'GpB')) { G.setScene(this.from); return; } this.menuKey(c, d); },
    onBack() { G.setScene(this.from); },
    update(dt) { G.R.t += dt; },
    render3d() { const H = G.R.V.H; G.R.frame(CAMS.aurora(H, G.R.V), { snow: 0.6 }); },
    render(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.35);
      UI.text(ctx, 'INNSTILLINGER', G.W / 2, this.headY, { size: 24 * u, weight: 900, align: 'center' });
      this.drawButtons(ctx);
      UI.text(ctx, 'v' + G.VERSION + (G.settings.fps ? ' · FPS PÅ' : ''), G.W - G.safe.r - 10 * u, G.H - G.safe.b - 14 * u, { size: 11 * u, align: 'right', color: '#8892b8' });
    },
  });

  // ---------- how to jump: the four beats ----------
  G.scenes.help = Object.assign(G.menuScene({}), {
    enter() { this.layout(); },
    layout() { const u = G.u, w = Math.min(G.W - 40 * u, 280 * u); this.buttons = [{ x: G.W / 2 - w / 2, y: G.H - G.safe.b - 60 * u, w, h: 46 * u, label: 'SKJØNNER!', primary: true, icon: 'check', action: () => G.setScene('hopp') }]; },
    onResize() { this.layout(); },
    onPointerDown(p) { this.menuDown(p); }, onPointerUp(p, c) { this.menuUp(p, c); }, onKey(c, d) { if (d && (c === 'Escape' || c === 'GpB')) { G.setScene('hopp'); return; } this.menuKey(c, d); }, onBack() { G.setScene('hopp'); },
    update(dt) { G.R.t += dt; },
    render3d() { const H = G.R.V.H; G.R.frame(CAMS.side(H, G.R.V), { snow: 0.5 }); },
    render(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.62);
      UI.text(ctx, 'SLIK HOPPER DU – ÉN FINGER, FIRE TAKTER', G.W / 2, G.safe.t + 34 * u, { size: Math.min(22 * u, G.W / 26), weight: 900, align: 'center' });
      const beats = G.settings.scheme === 'balance' ? [
        ['1', 'TRYKK OG HOLD', 'på grønt lys: ut fra porten, sitt i hukken (du velger når – vent på motvind!)'],
        ['2', 'SLIPP VED KANTEN', 'satsen – tidspunktet er alt (beste: et øyeblikk før kanten)'],
        ['3', 'TRYKK IGJEN – OG BALANSER', 'små bevegelser: litt opp = len deg fram, litt ned = sitt i lufta. Kroppen glir av seg selv – flytt litt, vent, se, rett opp igjen. For mye, og du tipper.'],
        ['4', 'SLIPP = TELEMARK', 'slipp et øyeblikk før snøen. Slipp + et raskt trykk (eller to fingre) = trygg landing på to bein.'],
      ] : G.settings.scheme === 'pulse' ? [
        ['1', 'TRYKK OG HOLD', 'på grønt lys: ut fra porten, sitt i hukken'],
        ['2', 'SLIPP VED KANTEN', 'satsen – tidspunktet er alt'],
        ['3', 'TRYKK = LEN DEG FRAM', 'slipp, så skyver lufta deg tilbake'],
        ['4', 'TRYKK RETT FØR SNØEN', 'telemark'],
      ] : [
        ['1', 'TRYKK OG HOLD', 'på grønt lys: ut fra porten, sitt i hukken (du velger når – vent på motvind!)'],
        ['2', 'SLIPP VED KANTEN', 'satsen – tidspunktet er alt (beste: et øyeblikk før kanten)'],
        ['3', 'TRYKK IGJEN OG HOLD', 'jo fortere, jo fortere åpner du V-en. Skyv opp = len fram (mindre luftmotstand, men tuppene kan falle), dra ned = sitt i lufta (mer løft)'],
        ['4', 'SLIPP = LANDING', 'slipp et lite øyeblikk før snøen for telemark'],
      ];
      const bw = Math.min(G.W - 40 * u, 760 * u), x = G.W / 2 - bw / 2;
      let y = G.safe.t + 70 * u;
      const lh = Math.min(70 * u, (G.H - y - 90 * u) / 4.6);
      for (const [n, a, b] of beats) {
        G.hud.plate(ctx, x, y, bw, lh - 8 * u, { fill: 'rgba(8,14,38,0.8)' });
        UI.text(ctx, n, x + 26 * u, y + (lh - 8 * u) / 2, { size: 26 * u, weight: 900, color: '#ffd36a', align: 'center' });
        UI.text(ctx, a, x + 50 * u, y + (lh - 8 * u) * 0.32, { size: 15 * u, weight: 900 });
        const lines = UI.wrap(ctx, b, bw - 70 * u, 11.5 * u, 700);
        lines.slice(0, 2).forEach((l, i) => UI.text(ctx, l, x + 50 * u, y + (lh - 8 * u) * 0.62 + i * 13 * u, { size: 11.5 * u, weight: 700, color: '#bfd0f0' }));
        y += lh;
      }
      UI.text(ctx, 'Lengst flyr den som angriper tidlig og svever sent. Tastatur: mellomrom + piltaster. Spillkontroll: A + venstre stikke.', G.W / 2, y + 10 * u, { size: 11 * u, weight: 700, align: 'center', color: '#8fe0ff' });
      this.drawButtons(ctx);
    },
  });

  // ---------- the contest's final standings ----------
  G.scenes.final = Object.assign(G.menuScene({}), {
    enter() {
      this.C = G.contest; this.t = 0;
      const st = this.C.standings(), me = st.find((s) => s.id === 'you');
      this.st = st; this.me = me;
      G.store.del('contest');
      const tot = G.store.get('totals', { jumps: 0 }); tot.contests = (tot.contests || 0) + 1; if (me && me.rank === 1) tot.wins = (tot.wins || 0) + 1; G.store.set('totals', tot);
      G.audio.sfx('fanfare', { big: me && me.rank <= 3 });
      this.layout();
    },
    layout() {
      const u = G.u, w = Math.min((G.W - 60 * u) / 2, 260 * u), y = G.H - G.safe.b - 60 * u;
      this.buttons = [
        { x: G.W / 2 + 10 * u, y, w, h: 46 * u, label: 'NY KONKURRANSE', primary: true, icon: 'trophy', action: () => { G.contest = new G.Contest({ hill: this.C.hillId }); G.store.set('contest', G.contest.save()); G.setScene('jump', { mode: 'contest' }); } },
        { x: G.W / 2 - w - 10 * u, y, w, h: 46 * u, label: 'MENY', icon: 'back', action: () => G.setScene('hopp') },
      ];
    },
    onResize() { this.layout(); },
    onPointerDown(p) { this.menuDown(p); }, onPointerUp(p, c) { this.menuUp(p, c); }, onKey(c, d) { if (d && (c === 'Escape' || c === 'GpB')) { G.setScene('hopp'); return; } this.menuKey(c, d); }, onBack() { G.setScene('hopp'); },
    update(dt) { this.t += dt; G.R.t += dt; G.R.cheer = 0.8; G.audio.update({ phase: 'none', v: 0, crowd: 0.7, cheer: 0.6 }, dt); },
    render3d() { const H = G.R.V.H; G.R.frame(CAMS.outrun(H, G.R.V), { snow: 0.6 }); },
    render(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.3);
      const me = this.me;
      G.hud.banner(ctx, me && me.rank === 1 ? 'DU VANT!' : me ? me.rank + '. PLASS' : 'RESULTATER', this.C.hill.name + ' · ' + G.fmt1(me ? me.total : 0) + ' poeng', me && me.rank === 1 ? '#ffd36a' : '#56c8ff', this.t);
      G.hud.board(ctx, this.st, { n: Math.min(11, Math.floor((G.H * 0.5) / (22 * u))), x: G.W / 2 - Math.min(G.W - 24 * u, 380 * u) / 2, y: G.H * 0.38 + 50 * u, title: 'SLUTTRESULTAT' });
      this.drawButtons(ctx);
    },
  });

  // ---------- view (tools) ----------
  G.scenes.view = {
    enter(p) {
      this.hill = G.HILLS[p.hill || 'stor'];
      this.V = G.getVenue(this.hill.id);
      G.R.setVenue(this.V);
      this.cam = p.cam || 'side';
      this.jumper = new G.Jumper({ num: 31 });
      this.pose = p.pose || 'fly';
      this.t = +(p.t || 0);
    },
    update(dt) { this.t += dt; G.R.t = this.t; },
    render3d() {
      const H = this.hill, V = this.V;
      const cam = (CAMS[this.cam] || CAMS.side)(H, V);
      let x = H.kX * 0.45, y = H.groundY(x) + 3.5, th = -8;
      if (this.cam === 'table' || this.pose === 'extend') { x = 1.2; y = 0.6; th = -8; }
      if (this.cam === 'inrun') { const P = H.inrun(32); x = P.x; y = P.y; th = -P.a * 180 / Math.PI; }
      const J = this.jumper;
      J.solve(G.JPOSES[this.pose] || G.JPOSES.fly);
      J.place([x, y, 0], th);
      J.worldJoints(); J.build(J.W);
      G.R.frame(cam, { jumper: J, jumperPos: [x, y + 0.8, 0] });
    },
    render() {},
  };
})();
