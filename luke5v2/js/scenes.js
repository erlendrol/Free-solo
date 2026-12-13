'use strict';
/* SCENES — title (the arena at night from a slow crane camera), hill choice, settings, how to jump, the contest's
   final standings, and 'view' (preset cameras for the tools). The jump itself is in game.js. */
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

  // ---------- title ----------
  G.scenes.title = Object.assign(G.menuScene({}), {
    enter() {
      this.t = 0;
      this.hill = G.HILLS[G.settings.hill] || G.HILLS.stor;
      this.V = G.getVenue(this.hill.id); G.R.setVenue(this.V);
      const hr = G.scenes.jump.hillRecord.call({ hill: this.hill });
      G.R.lines = [this.hill.K, this.hill.HS, 0, hr.d]; G.R.lineA = [1, 0, 0.8, 0];
      G.R.recordBoard(hr.d, hr.who);
      G.R.storm = 0; G.R.cheer = 0.15; G.R.wave = 0; G.R.aurI = 1;
      const saved = G.Contest.load(G.store.get('contest', null));
      this.saved = saved && !saved.finished() ? saved : null;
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
      b.push({ x: x + hw + gap, y, w: hw, h: bh, label: 'INNSTILLINGER', icon: 'gear', action: () => G.setScene('settings') }); y += bh + gap;
      b.push({ x, y, w: bw, h: bh, label: 'KALENDER', icon: 'cal', action: () => G.toCalendar() });
      this.buttons = b; this.focus = 0;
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
    onKey(c, d) { this.menuKey(c, d); },
    update(dt) { this.t += dt; G.R.t += dt; G.audio.update({ phase: 'none', v: 0, crowd: 0.3, cheer: 0.05 }, dt); },
    render3d() { G.R.frame(titleCam(this.hill, this.V, this.t + 6), { snow: 0.8 }); },
    render(ctx) {
      const u = G.u, port = G.portrait;
      const lx = port ? G.W / 2 : G.safe.l + Math.min(G.W * 0.33, 330 * u), ly = port ? G.H * 0.2 : G.H * 0.36;
      const size = Math.min(port ? G.W / 7.5 : G.W / 12, 92 * u);
      UI.logo(ctx, lx, ly, size, this.t);
      UI.text(ctx, 'SKIHOPP UNDER NORDLYSET', lx, ly + size * 0.75, { size: 14 * u, weight: 800, align: 'center', color: '#bfe4ff', spacing: 3 });
      const H = this.hill, best = G.Records.best(H.id), rec = G.scenes.jump.hillRecord ? G.scenes.jump.hillRecord.call({ hill: H }) : null;
      const info = 'K ' + H.K + ' · HS ' + H.HS + (rec ? ' · BAKKEREKORD ' + G.fmtD(rec.d) : '') + (best ? ' · DIN BESTE ' + G.fmtD(best.dist) : '');
      UI.text(ctx, info, lx, ly + size * 0.75 + 24 * u, { size: 11 * u, weight: 700, align: 'center', color: '#a9b8e0' });
      this.drawButtons(ctx);
      UI.text(ctx, 'v' + G.VERSION, G.W - G.safe.r - 8 * u, G.H - G.safe.b - 10 * u, { size: 10 * u, align: 'right', color: '#6f7ba3', shadow: false });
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
  G.scenes.settings = Object.assign(G.menuScene({}), {
    enter() { this.taps = 0; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, b = [];
      const n = OPTS.length + 1, bh = Math.min(44 * u, (H - G.safe.t - G.safe.b - 90 * u) / n - 8 * u), bw = Math.min(W - 40 * u, 460 * u), x = W / 2 - bw / 2;
      let y = G.safe.t + 64 * u;
      for (const o of OPTS) {
        b.push({ x, y, w: bw, h: bh, label: () => o.label + ': ' + (o.names ? o.names[String(G.settings[o.k])] : String(G.settings[o.k])), action: () => {
          const i = o.vals.indexOf(G.settings[o.k]); G.settings[o.k] = o.vals[(i + 1) % o.vals.length]; G.saveSettings();
          if (o.k === 'quality') G.applyQuality(true);
          if (o.k === 'sfx') G.audio.applyVolumes();
        } });
        y += bh + 8 * u;
      }
      b.push({ x, y, w: bw, h: bh, label: 'TILBAKE', primary: true, icon: 'back', action: () => G.setScene('title') });
      this.buttons = b; this.focus = 0;
      this.verRect = { x: W - 120 * u, y: H - 40 * u, w: 120 * u, h: 40 * u };
    },
    onResize() { this.layout(); },
    onPointerDown(p) {
      if (UI.inRect(this.verRect, p.x, p.y)) { if (++this.taps >= 5) { this.taps = 0; G.settings.fps = !G.settings.fps; G.saveSettings(); } return; }
      this.menuDown(p);
    },
    onPointerUp(p, c) { this.menuUp(p, c); },
    onKey(c, d) { if (d && (c === 'Escape' || c === 'GpB')) { G.setScene('title'); return; } this.menuKey(c, d); },
    onBack() { G.setScene('title'); },
    update(dt) { G.R.t += dt; },
    render3d() { const H = G.R.V.H; G.R.frame(CAMS.aurora(H, G.R.V), { snow: 0.6 }); },
    render(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.35);
      UI.text(ctx, 'INNSTILLINGER', G.W / 2, G.safe.t + 34 * u, { size: 24 * u, weight: 900, align: 'center' });
      this.drawButtons(ctx);
      UI.text(ctx, 'v' + G.VERSION + (G.settings.fps ? ' · FPS PÅ' : ''), G.W - G.safe.r - 10 * u, G.H - G.safe.b - 14 * u, { size: 11 * u, align: 'right', color: '#8892b8' });
    },
  });

  // ---------- how to jump: the four beats ----------
  G.scenes.help = Object.assign(G.menuScene({}), {
    enter() { this.layout(); },
    layout() { const u = G.u, w = Math.min(G.W - 40 * u, 280 * u); this.buttons = [{ x: G.W / 2 - w / 2, y: G.H - G.safe.b - 60 * u, w, h: 46 * u, label: 'SKJØNNER!', primary: true, icon: 'check', action: () => G.setScene('title') }]; },
    onResize() { this.layout(); },
    onPointerDown(p) { this.menuDown(p); }, onPointerUp(p, c) { this.menuUp(p, c); }, onKey(c, d) { this.menuKey(c, d); }, onBack() { G.setScene('title'); },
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
        { x: G.W / 2 - w - 10 * u, y, w, h: 46 * u, label: 'MENY', icon: 'back', action: () => G.setScene('title') },
      ];
    },
    onResize() { this.layout(); },
    onPointerDown(p) { this.menuDown(p); }, onPointerUp(p, c) { this.menuUp(p, c); }, onKey(c, d) { this.menuKey(c, d); }, onBack() { G.setScene('title'); },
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
      this.jumper = new G.Jumper();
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
