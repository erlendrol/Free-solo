'use strict';
/* CURLING — the event: setup (1-4 players on two teams, CPU level, ends, stones, assist), the match flow (hammer,
   free guard zone, ends, extra end), one-finger controls, sweeping, the CPU skips, cameras, replays, the HUD and
   the results. Entry point: G.events.curling (also registered as the scene 'curling'):
     G.setScene('curling', { setup: true })             -> the setup menu
     G.setScene('curling', { seats: [{ name, team, human }], ends, stones, level, assist, onDone(result) })
   result = { winner, score, endPts, seats: [{ name, team, human, shots, pct }], level, ends, stones, buttons }.
   onExit(result) is where the setup menu's back button goes (the FROSTLEKENE title; without it: the calendar). After
   a match it is only used together with onDone (a tour): otherwise MENY goes back to the setup menu.
   CONTROLS (chosen after comparing schemes, see IKKE_KIKK.md):
   - SIKTE (aim): touch anywhere and pull back like a slingshot. Pulling down sends the stone further (the length
     of the pull is WHERE it stops, ~19 px per metre on a tablet, then hit weights); pulling sideways moves the
     skip's broom the other way (the line). The position 60 ms before lift-off is used (no lift-off jitter).
     The turn: tap the stone button (or T): IN (clockwise, curls right) / UT. Release = throw, back to the start = cancel.
   - SVEIP (sweep): rub the screen while the stone runs: rub speed = sweep intensity; two sweepers who tire. Two
     fingers = two sweepers. The skip calls HARD! / WHOA! (with the assist on). Keys: Space = sweep, arrows/T/Enter. */
(function () {
  const G = window.G;
  const C = G.CURL, V3 = G.v3, UI = G.ui;
  const TEAMS = [{ name: 'RØD', col: '#ff4a3a', dim: '#a8281e', rgb: [0.85, 0.08, 0.06] }, { name: 'GUL', col: '#ffcc22', dim: '#a8841a', rgb: [0.98, 0.78, 0.05] }];
  const W2 = (x, y, h) => [x, h || 0, -y];
  // (the team names above also go on the scoreboard in the hall, so they stay Norwegian; the HUD has its own)
  const KT = (no, en) => KAL.t(no, en), PLAYER = KT('SPILLER ', 'PLAYER ');
  const SHOTNAME = { draw: KT('PLASSERING', 'DRAW'), guard: KT('GARD', 'GUARD'), hit: KT('UTSLAG', 'TAKE-OUT'), roll: KT('UTSLAG OG RULL', 'HIT AND ROLL'), peel: 'PEEL', freeze: KT('FRYS', 'FREEZE'), tap: KT('DYTT', 'TAP-BACK'), raise: KT('DYTT OPP', 'RAISE'), double: KT('DOBBELT UTSLAG', 'DOUBLE TAKE-OUT'), around: KT('RUNDT GARDEN', 'COME-AROUND'), away: KT('KAST BORT', 'THROW-AWAY') };
  const LEVELS = ['lett', 'middels', 'vanskelig'];
  const STORE_SETUP = 'curl_setup', STORE_REC = 'curl_records';

  let VEN = null;
  function venue() {
    if (VEN) return VEN;
    const Q = G.q();
    VEN = new G.CurlVenue({ trees: Q.trees, crowd: Q.crowd }).build().upload();
    G.log(`curling venue built in ${VEN.buildTime} ms: ` + JSON.stringify(VEN.counts));
    return VEN;
  }

  // ---------- camera with springs ----------
  class Cam {
    constructor() { this.eye = new G.Spring(3.2); this.at = new G.Spring(4); this.fov = 40; this.snap = true; this.shake = 0; this.t = 0; }
    cut() { this.snap = true; }
    step(t, dt, k) {
      this.t += dt;
      if (this.snap) { this.eye.snap(t.eye); this.at.snap(t.at); this.fov = t.fov; this.snap = false; }
      else {
        this.eye.k = k || 3.2; this.at.k = (k || 3.2) * 1.25;
        this.eye.step(t.eye, dt); this.at.step(t.at, dt); this.fov = G.damp(this.fov, t.fov, 3, dt);
      }
      const sh = this.shake; this.shake = Math.max(0, sh - dt * 2.2);
      const j = sh > 0.001 ? [Math.sin(this.t * 51) * sh * 0.03, Math.sin(this.t * 63 + 1) * sh * 0.03, 0] : [0, 0, 0];
      return { eye: V3.add([], this.eye.p, j), at: V3.add([], this.at.p, V3.scale([], j, 0.3)), fov: this.fov, focus: t.focus || this.at.p };
    }
  }
  // the vertical fov that shows a horizontal angle h (deg) on a narrow screen
  const fitFov = (fovV, minH) => { const a = G.W / G.H, hv = 2 * Math.atan(Math.tan(minH * Math.PI / 360) / a) * 180 / Math.PI; return Math.max(fovV, hv); };

  const ev = {
    id: 'curling', name: 'CURLING',
    defaults: { n: 1, teams: [0, 1, 0, 1], ends: 4, stones: 8, level: 'middels', assist: 'full', sweep: 'selv' },
    enter(p) {
      p = p || {};
      this.p = p;
      G.CR.init();
      this.V = venue();
      G.CR.setVenue(this.V);
      this.people = new G.CurlPeople();
      this.fx = new G.FX();
      this.cam = new Cam();
      this.t = 0; this.msgs = []; this.calls = []; this.slowT = 0; this.ff = false; this.storm = 0; this.cheer = 0;
      this.ptrs = new Map(); this.rub = 0; this.rubT = 0; this.keySweep = 0; this.resetSweep();
      this.cfg = Object.assign({}, this.defaults, G.store.get(STORE_SETUP, {}));
      this.focus = 0;
      if (p.scen) this.scenario(p.scen, p);
      else if (p.seats) this.start(p);
      else if (p.demo) this.start({ seats: [{ name: 'CPU', team: 0, human: false }, { name: 'CPU', team: 1, human: false }], ends: 2, stones: +p.stones || 4, level: p.level || 'vanskelig', seed: +p.seed || 7, demo: true });
      else this.setState('setup');
      G.wakeLock.acquire();
    },
    exit() { G.wakeLock.release(); this.think = null; if (G.curlAudio) G.curlAudio.silence(); },
    setState(s) { this.st = s; this.stT = 0; this.buttons = []; this.layout(); },

    // ---------- setup ----------
    seatsFromCfg() {
      const c = this.cfg, seats = [];
      for (let i = 0; i < c.n; i++) seats.push({ name: PLAYER + (i + 1), team: c.teams[i] || 0, human: true });
      const humanTeams = new Set(seats.map((s) => s.team));
      if (humanTeams.size === 1) seats.push({ name: 'CPU', team: 1 - seats[0].team, human: false });
      return seats;
    },
    start(p) {
      this.seats = p.seats.map((s, i) => Object.assign({ shots: 0, sum: 0, id: i }, s));
      this.level = p.level || 'middels'; this.assist = p.assist || 'full'; this.autoSweep = p.sweep === 'auto';
      this.demo = !!p.demo;
      const seed = p.seed || ((Date.now() / 1000) | 0) % 100000;
      this.rng = G.RNG(seed * 13 + 1);
      this.m = new C.Match({ seed, ends: p.ends || 4, stones: p.stones || 8, hammer: this.rng() < 0.5 ? 0 : 1 });
      this.cpu = [0, 1].map((t) => this.seats.some((s) => s.team === t && s.human) ? null : new C.Skip(this.level, this.m.ice, seed + t * 101));
      this.reader = new C.Reader(this.m.ice.nominal(), 0.5);
      this.lastHuman = -1; this.buttonsHit = 0; this.log = [];
      this.names = [0, 1].map((t) => { const h = this.seats.filter((s) => s.team === t); return h.length === 1 && h[0].human && this.seats.filter((s) => s.human).length > 1 ? h[0].name.replace(PLAYER, 'S') : TEAMS[t].name; });
      G.CR.updateBoard(this.m, [TEAMS[0].name, TEAMS[1].name]);
      this.setState('intro');
      if (G.curlAudio) G.curlAudio.init();
    },
    // which seat throws stone k (0-based) of a team: each player throws consecutive stones
    seatFor(team, k) {
      const list = this.seats.filter((s) => s.team === team);
      const n = list.length;
      return list[Math.min(n - 1, Math.floor(k * n / this.m.per))];
    },
    humanTurn() { const s = this.seatFor(this.m.team(), this.m.stoneNo()); return s && s.human; },

    // ---------- the flow ----------
    nextShot() {
      const m = this.m;
      this.resetSweep();
      this.shotInfo = null;
      const team = m.team(), seat = this.seatFor(team, m.stoneNo());
      this.seat = seat;
      if (seat.human) {
        const humans = this.seats.filter((s) => s.human).length;
        if (humans > 1 && this.lastHuman !== seat.id) { this.setState('pass'); return; }
        this.beginAim();
      } else this.beginThink();
    },
    beginAim() {
      const m = this.m, team = m.team();
      this.seat = this.seatFor(team, m.stoneNo());
      this.setState('aim');
      this.cam.cut();
      const ice = this.aimIce();
      // the skip puts the broom on the line of a draw to the button for the current turn
      const turn = this.aimTurn == null ? 1 : this.aimTurn;
      this.aim = { w: C.vToW(C.vForDist(-C.REL_Y, ice), ice) * 0.995, broom: this.drawLine(turn), turn, pulling: false, dirty: true, team, lastPred: -1, hist: [] };
      this.aimShown = 0;
      this.predict();
    },
    // the ice the help line is worked out on. Full help: tonight's real ice (its patches, fall and turn bias), so the
    // line is the path the stone takes, all but the small throw-to-throw variation (C.THROW_SIG); half help: the skip's
    // reading of it, which improves through the match; no help: the announced ice
    aimIce() { return this.assist === 'full' ? this.m.ice : this.assist === 'off' ? this.reader.base : this.reader.model(); },
    drawLine(turn) {
      if (!this.linePaths || this.linePaths.ver !== this.reader.ver || this.linePaths.off !== (this.assist === 'off')) {
        this.linePaths = { ver: this.reader.ver, off: this.assist === 'off', P: null };
      }
      // a draw on the model ice to the button: where it ends sideways tells the broom
      const ice = this.aimIce(), s = new C.Sim(ice);
      s.deliver(0, 0, { v: C.vForDist(-C.REL_Y, ice), broom: 0, turn });
      s.run(60);
      return G.clamp(-s.x[0] * 1.02, -2.2, 2.2);
    },
    shotFromAim() { const a = this.aim; return { v: C.wToV(a.w, this.aimIce()), broom: a.broom, turn: a.turn }; },
    // the assist: simulate the shot on the skip's model of the ice (all stones) and record the path
    predict() {
      const m = this.m, a = this.aim;
      if (!a) return;
      const shot = this.shotFromAim(), team = m.team(), id = m.stoneId(team, m.stoneNo());
      const sim = m.sim.clone(); sim.ice = this.aimIce();
      sim.deliver(id, team, shot);
      const pts = [{ x: 0, y: C.REL_Y }];
      const start = [];
      for (let i = 0; i < 16; i++) start.push([sim.state[i], sim.x[i], sim.y[i]]);
      let lastY = C.REL_Y, first = null, n = 0;
      while (sim.anyMoving() && n < 9000) {
        sim.step(1 / 120); n++;
        if (!first && sim.events.length) { const e = sim.events.find((q) => q.kind === 'hit'); if (e) first = { i: e.i === id ? e.j : e.i, x: e.x, y: e.y }; }
        if (sim.state[id] === 1 && (Math.abs(sim.y[id] - lastY) > 0.35 || !sim.mov[id])) { pts.push({ x: sim.x[id], y: sim.y[id] }); lastY = sim.y[id]; }
      }
      const moved = [];
      for (let i = 0; i < 16; i++) if (i !== id && start[i][0] === 1 && (Math.hypot(sim.x[i] - start[i][1], sim.y[i] - start[i][2]) > 0.05 || sim.state[i] !== 1)) moved.push({ i, x0: start[i][1], y0: start[i][2], x1: sim.x[i], y1: sim.y[i], out: sim.state[i] !== 1 });
      const inPlay = sim.state[id] === 1 && !(sim.y[id] - C.R <= C.HOG && !sim.hit[id]);
      a.pred = { pts, stop: inPlay ? { x: sim.x[id], y: sim.y[id] } : null, first, moved, shot, hogged: sim.state[id] === 1 && !inPlay };
      this.updatePath();
    },
    updatePath() {
      const a = this.aim, P = a && a.pred;
      if (!P || this.assist === 'off' || this.st !== 'aim') { G.CR.clearPath(); return; }
      const col = TEAMS[a.team].rgb.map((v) => 0.35 + v * 0.65);
      let pts = P.pts;
      if (this.assist === 'half') pts = pts.filter((q) => q.y < C.HOG + 1).map((q) => Object.assign({}, q, { a: G.clamp((C.HOG + 1 - q.y) / 5, 0, 1) }));
      G.CR.setPath(pts, col, this.assist === 'full' ? P.stop : null, this.assist === 'full' ? C.THROW_SIG : null);
    },
    throwShot(shot, human) {
      const m = this.m;
      this.shot = shot;
      this.shotHuman = human;
      this.dlv = { t: 0, v: shot.v };
      const y0 = C.HACK + 0.62, D = C.REL_Y - y0, v1 = shot.v * 1.1 + 0.2;
      this.dlv.y0 = y0; this.dlv.v1 = v1; this.dlv.T = 0.75 + 2 * D / (v1 + shot.v); this.dlv.D = D;
      this.dlv.stoneId = m.stoneId(m.team(), m.stoneNo());
      // intended result (for the skip's calls and the shot rating)
      const P = this.aim && this.aim.pred;
      this.intent = human ? { stop: P && P.stop && shot.v < C.wToV(C.W_DRAW, this.aimIce()) ? P.stop : null, first: P && P.first ? P.first.i : null, draw: !!(P && P.stop && !P.first) }
        : { stop: this.plan && this.plan.tx != null ? { x: this.plan.tx, y: this.plan.ty } : null, first: this.plan && this.plan.target != null ? this.plan.target : null, type: this.plan && this.plan.type };
      G.CR.clearPath();
      this.setState('deliver');
      this.cam.cut();
      if (G.curlAudio) G.curlAudio.slide();
    },
    startRun() {
      const m = this.m;
      const id = m.deliver(this.shot);
      this.runId = id;
      this.acc = 0; this.sweepRec = []; this.rec = []; this.recK = 0; this.nextCall = 0.6; this.callState = '';
      this.bigHit = 0; this.hits = 0; this.impact = null; this.outsSeen = new Set();
      this.prevState = Array.from(m.snap.state);
      this.setState('run');
      if (G.curlAudio) G.curlAudio.release();
      this.record();
    },
    record() {
      const s = this.m.sim, f = new Float32Array(16 * 4 + 2);
      f[0] = s.t; f[1] = this.sweepFx || 0;
      for (let i = 0; i < 16; i++) { f[2 + i * 4] = s.x[i]; f[3 + i * 4] = s.y[i]; f[4 + i * 4] = s.ang[i]; f[5 + i * 4] = s.state[i]; }
      this.rec.push(f);
    },
    settled() {
      const m = this.m, id = this.runId, s = m.sim;
      const touched = !!s.hit[id];
      const fx = s.x[id], fy = s.y[id];
      const before = this.prevState;
      const res = m.finishShot();
      this.lastHuman = this.shotHuman ? this.seat.id : this.lastHuman;
      // reading the ice: only clean throws teach anything
      if (!touched && (s.state[id] === 1 || res.hog)) {
        this.reader.learn(this.shot, this.sweepRec, fx, fy);
        for (const sk of this.cpu) if (sk) sk.reader.learn(this.shot, this.sweepRec, fx, fy);
      }
      // rate the shot (0..4) for the statistics
      const rating = this.rate(res, fx, fy, before);
      this.seat.shots++; this.seat.sum += rating;
      this.log.push({ end: m.end, n: m.n - 1, team: res.team, seat: this.seat.id, rating, type: this.intent.type || (this.intent.first != null ? 'hit' : 'draw') });
      // surprise: a draw that comes to rest dead on the button
      const d = Math.hypot(fx, fy);
      this.special = null;
      if (s.state[id] === 1 && d < 0.04 && !touched) { this.special = 'sing'; this.buttonsHit++; }
      const removedOpp = res.removed.filter((i) => s.team[i] !== res.team).length;
      const great = this.special || removedOpp >= 2 || (this.bigHit > 1.8 && res.removed.length >= 1 && s.state[id] === 1 && Math.hypot(fx, fy) < C.HOUSE) || (rating === 4 && this.hits >= 3);
      this.great = great && !this.demo;
      this.settleInfo = { res, rating, removedOpp, fgz: res.fgz, hog: res.hog };
      if (res.fgz) this.say(KT('FRISONE! STEINEN TAS UT', 'FREE GUARD ZONE! STONE REMOVED'), '#ffd36a', 2.4);
      else if (res.hog) this.say(KT('KOM IKKE OVER HOGLINJA', 'DID NOT CROSS THE HOG LINE'), '#ffb0a0', 2);
      else if (removedOpp >= 2) this.say(removedOpp >= 3 ? KT('TRIPPEL!', 'TRIPLE!') : KT('DOBBEL!', 'DOUBLE!'), TEAMS[res.team].col, 2.2, true);
      if (this.special === 'sing') this.sing();
      this.cheer = Math.max(this.cheer, great ? 1 : rating >= 3 ? 0.5 : 0.15);
      G.CR.updateBoard(m, [TEAMS[0].name, TEAMS[1].name]);
      this.setState('settle');
      this.cam.cut();
    },
    rate(res, x, y, before) {
      const s = this.m.sim, I = this.intent;
      if (I.type === 'away') return res.removed.length ? 1 : 4;
      if (I.first != null) {
        const t = I.first;
        if (before[t] === 1 && s.state[t] !== 1) return 4;
        if (s.hit[t]) return 2;
        return 0;
      }
      if (s.state[res.id] !== 1 || res.hog || res.fgz) return 0;
      if (!I.stop) return 2;
      const e = Math.hypot(x - I.stop.x, y - I.stop.y);
      return e < 0.3 ? 4 : e < 0.6 ? 3 : e < 1.0 ? 2 : e < 1.6 ? 1 : 0;
    },
    afterSettle() {
      const m = this.m;
      if (this.great && G.settings.replays !== false && this.rec.length > 20) { this.startReplay(); return; }
      if (m.endDone()) { this.endResult = m.scoreEnd(); this.onEnd(); return; }
      this.nextShot();
    },
    onEnd() {
      const r = this.endResult, m = this.m;
      G.CR.updateBoard(m, [TEAMS[0].name, TEAMS[1].name]);
      if (G.curlAudio) G.curlAudio.jingle(r.team < 0 ? 'blank' : r.over ? 'win' : 'score');
      if (r.team >= 0 && r.pts >= 4) this.fireworks(r.pts);
      this.cheer = r.team >= 0 ? 0.6 + r.pts * 0.1 : 0.1;
      this.setState(m.over ? 'result' : 'endsum');
      if (m.over) this.finishMatch();
      this.cam.cut();
    },
    finishMatch() {
      const m = this.m, w = m.winner();
      const res = { winner: w, score: m.score.slice(), endPts: m.endPts.map((r) => r.slice()), level: this.level, ends: m.baseEnds, stones: m.per, buttons: this.buttonsHit,
        seats: this.seats.map((s) => ({ name: s.name, team: s.team, human: s.human, shots: s.shots, pct: s.shots ? Math.round(100 * s.sum / (4 * s.shots)) : 0 })) };
      this.result = res;
      if (!this.demo) {
        const R = G.store.get(STORE_REC, {});
        R.played = (R.played || 0) + 1;
        R.won = R.won || {};
        const humanTeams = new Set(this.seats.filter((s) => s.human).map((s) => s.team));
        if (humanTeams.size === 1 && humanTeams.has(w)) R.won[this.level] = (R.won[this.level] || 0) + 1;
        for (const s of res.seats) if (s.human && s.shots >= 6 && s.pct > (R.bestPct || 0)) { R.bestPct = s.pct; R.bestName = s.name; }
        R.buttons = (R.buttons || 0) + this.buttonsHit;
        let big = 0; for (const e of res.endPts) big = Math.max(big, e[0], e[1]);
        R.bigEnd = Math.max(R.bigEnd || 0, big);
        G.store.set(STORE_REC, R);
        this.records = R;
      }
      if (G.curlAudio) G.curlAudio.jingle('win');
      this.fireworks(5);
      if (this.p.onDone) try { this.p.onDone(res); } catch (e) { G.log('onDone ' + e.message); }
    },
    // ---------- scripted scenes for the capture tools (deterministic) ----------
    scenario(name, p) {
      const seed = +p.seed || 11;
      const seats = [{ name: PLAYER + 1, team: 0, human: true }, { name: PLAYER + 2, team: 1, human: true }];
      this.start({ seats, ends: 4, stones: 8, level: 'vanskelig', assist: p.assist || 'full', seed });
      const m = this.m;
      m.ice = new C.Ice({ T: 24, curl: 1.15, asym: 0.04, fall: 0.05, map: 1, noise: 1, seed });
      m.sim.ice = m.ice; this.reader = new C.Reader(m.ice.nominal(), 0.5);
      m.hammer = 1; m.n = 6;
      const place = (i, x, y) => m.sim.place(i, i < 8 ? 0 : 1, x, y);
      const P = new C.Paths(this.reader.model());
      this.lastHuman = 0;
      if (name === 'draw' || name === 'sweep') {
        place(8, 0.55, -3.6); place(0, -0.7, 0.9); place(9, 0.9, 1.1);
        const sh = P.drawTo(-0.05, 0.02, 1);
        this.script = { t: 1.4, aim: { w: C.vToW(sh.v, this.reader.model()), broom: sh.broom, turn: 1 }, vMul: name === 'sweep' ? 0.976 : 1 };
        // the sweepers obey the skip's calls
        if (name === 'sweep') this.scriptSweep = () => (this.callState === 'HARD' ? 1 : 0);
      } else if (name === 'takeout') {
        place(8, 0.12, 0.05); place(9, -0.32, 0.42); place(10, 0.75, -0.75); place(0, -0.9, -0.2); place(13, -0.95, -3.4); place(1, 1.0, 1.0);
        // a double: hit the shot stone thin on its right so it flies into the stone behind it
        const v = 3.4, b = P.aimThrough(v, -1, 0.30, -0.137);
        this.script = { t: 1.4, aim: { w: C.vToW(v, this.reader.model()), broom: b, turn: -1 } };
      }
      this.setState('pass'); this.beginAim();
    },
    // ---------- the CPU ----------
    beginThink() {
      this.seat = this.seatFor(this.m.team(), this.m.stoneNo());
      this.setState('think');
      this.cam.cut();
      const sk = this.cpu[this.m.team()];
      this.think = sk.think(this.m);
      this.plan = null;
      this.thinkT = 0;
      this.aim = { w: 0.45, broom: this.drawLine(1), turn: 1, team: this.m.team() };
    },
    // ---------- sweeping ----------
    resetSweep() { this.swPos = [null, null]; this.sweepers = new C.Sweepers(); this.rub = 0; this.sweepFx = 0; this.strokes = [0, 0]; this.brushPh = [0, 0]; },
    say(text, col, dur, big) { this.msgs.push({ text, col: col || '#fff', t: 0, dur: dur || 1.6, big: !!big }); if (this.msgs.length > 3) this.msgs.shift(); },
    call(word) {
      const txt = { HARD: 'HARD!', WHOA: 'WHOA!', JA: KT('JA!', 'YES!') }[word];
      this.calls.push({ text: txt, t: 0, team: this.m.team() });
      if (this.calls.length > 2) this.calls.shift();
      if (G.curlAudio) G.curlAudio.call(word, 0.15, word === 'WHOA' ? 165 : 180);
    },
    sing() {
      this.say(KT('ISEN SYNGER', 'THE ICE SINGS'), '#a8ffd8', 4.5, true);
      this.say(KT('RETT PÅ KNAPPEN', 'RIGHT ON THE BUTTON'), '#ffffff', 4.5);
      this.storm = 1.6; this.waveT = 0;
      if (G.curlAudio) G.curlAudio.sing();
      this.cheer = 1;
    },
    fireworks(n) {
      const K = this.V.club;
      for (let i = 0; i < Math.min(8, n + 2); i++) this.fx.rocket([K.x + (this.rng() - 0.5) * 30, 2, K.z - 20 - this.rng() * 20], i * 0.45, [[1, 0.4, 0.3], [1, 0.85, 0.3], [0.5, 1, 0.6], [0.6, 0.7, 1]][i % 4]);
      this.fx.onBoom = (p) => { if (G.audio && G.audio.ok()) G.audio.sfx('boom', { pan: G.clamp(p[0] / 40, -1, 1) }); };
    },
    // ---------- replays ----------
    startReplay() {
      this.rp = { t: 0, f: 0, speed: 1 };
      this.rpTeam = this.settleInfo ? this.settleInfo.res.team : 0;
      // the biggest impact: slow motion around it
      const s = this.m.sim;
      void s;
      this.setState('replay');
      this.cam.cut();
    },
    // ---------- per frame ----------
    update(dt) {
      this.t += dt; this.stT += dt;
      const m = this.m;
      G.CR.t += dt * (this.slowT > 0 ? 0.35 : 1);
      // the aurora breathes; storms (the surprise) decay
      this.storm = Math.max(0, this.storm - dt * 0.22);
      this.cheer = Math.max(0, this.cheer - dt * 0.18);
      G.CR.storm = this.storm * 0.8; G.CR.aurI = 0.9 + 0.15 * Math.sin(this.t * 0.07); G.CR.cheer = this.cheer;
      if (this.waveT != null) { this.waveT += dt; G.CR.wave = [0, 0, this.waveT * 9, Math.max(0, 1 - this.waveT / 5)]; if (this.waveT > 5.5) { this.waveT = null; G.CR.wave = [0, 0, 0, 0]; } }
      for (const q of this.msgs) q.t += dt; this.msgs = this.msgs.filter((q) => q.t < q.dur);
      for (const q of this.calls) q.t += dt; this.calls = this.calls.filter((q) => q.t < 1.2);
      this.fx.update(dt);
      // smoke from the chimney, sparks from the fire
      const R = this.fx.rng;
      if (this.V.chimney && R() < dt * 6) { const c = this.V.chimney; const q = this.fx.add([c[0], c[1], c[2]], [0.15 + R() * 0.1, 0.6, -0.05], { life: 4, size: 0.5, bright: 0.12, c: [0.6, 0.62, 0.7], drag: 0.3, g: -0.05, grow: 0.5 }); void q; }
      if (R() < dt * 4) { const f = this.V.fire; this.fx.add([f[0] + (R() - 0.5) * 0.3, 0.7, f[2] + (R() - 0.5) * 0.3], [(R() - 0.5) * 0.4, 1.5 + R(), (R() - 0.5) * 0.4], { life: 1 + R(), size: 0.05, bright: 2, c: [1, 0.6, 0.2], kind: 1, drag: 0.6, g: -0.3 }); }
      const S = this.st;
      if (S === 'think') this.updThink(dt);
      else if (S === 'deliver') this.updDeliver(dt);
      else if (S === 'run') this.updRun(dt);
      else if (S === 'settle') { if (this.stT > (this.special ? 5.5 : this.settleInfo && this.settleInfo.fgz ? 2.6 : this.demo ? 1.2 : 1.9)) this.afterSettle(); }
      else if (S === 'replay') this.updReplay(dt);
      else if (S === 'intro') { if (this.stT > (this.demo ? 0.8 : 3.4)) this.nextShot(); }
      else if (S === 'endsum') { if (this.demo && this.stT > 1) this.nextShot(); }
      else if (S === 'aim' && this.script && this.stT > this.script.t) { const sc = this.script; Object.assign(this.aim, sc.aim); this.predict(); this.script = sc.next || null; const sh = this.shotFromAim(); sh.v *= sc.vMul || 1; this.throwShot(sh, true); }
      else if (S === 'aim') { if (this.aim && this.aim.dirty && this.t - this.aim.lastPred > 0.07) { this.aim.dirty = false; this.aim.lastPred = this.t; this.predict(); } this.keysAim(dt); }
      this.updAudio(dt);
      void m;
    },
    keysAim(dt) {
      const K = G.input.keys, a = this.aim;
      if (!a) return;
      let ch = false;
      const fast = K.has('ShiftLeft') || K.has('ShiftRight') ? 4 : 1;
      if (K.has('ArrowLeft') || K.has('KeyA')) { a.broom = G.clamp(a.broom - 0.25 * dt * fast, -2.4, 2.4); ch = true; }
      if (K.has('ArrowRight') || K.has('KeyD')) { a.broom = G.clamp(a.broom + 0.25 * dt * fast, -2.4, 2.4); ch = true; }
      if (K.has('ArrowUp') || K.has('KeyW')) { a.w = G.clamp(a.w + 0.04 * dt * fast, 0, 1); ch = true; }
      if (K.has('ArrowDown') || K.has('KeyS')) { a.w = G.clamp(a.w - 0.04 * dt * fast, 0, 1); ch = true; }
      const pad = G.input.pad;
      if (pad.active && (Math.abs(pad.x) > 0.15 || Math.abs(pad.y) > 0.15)) { a.broom = G.clamp(a.broom + pad.x * 0.3 * dt, -2.4, 2.4); a.w = G.clamp(a.w - pad.y * 0.05 * dt, 0, 1); ch = true; }
      if (ch) a.dirty = true;
    },
    updThink(dt) {
      this.thinkT += dt;
      if (this.think) {
        const t0 = performance.now();
        let r;
        do { r = this.think.next(); } while (!r.done && performance.now() - t0 < 7);
        if (r.done) { this.plan = this.cpu[this.m.team()].plan; this.think = null; this.say(SHOTNAME[this.plan.type] || SHOTNAME.draw, TEAMS[this.m.team()].col, 2.2); }
      }
      // the skip's broom moves to the plan
      if (this.plan) { this.aim.broom = G.damp(this.aim.broom, this.plan.shot.broom, 4, dt); this.aim.turn = this.plan.shot.turn; }
      if (this.plan && this.thinkT > (this.demo ? 0.3 : 1.6)) {
        const shot = this.cpu[this.m.team()].execute(this.rng);
        this.throwShot(shot, false);
      }
    },
    updDeliver(dt) {
      const d = this.dlv;
      d.t += dt * (this.ff || this.demo ? 3 : 1);
      if (d.t >= d.T) this.startRun();
    },
    // the stone's position during the delivery (sheet y), the thrower's pose blend
    dlvPos() {
      const d = this.dlv, t = d.t;
      if (t < 0.75) { const k = t / 0.75; return { y: d.y0 - 0.25 * Math.sin(k * Math.PI) * (1 - k * 0.5), k: 0 }; }
      const tt = t - 0.75, T2 = d.T - 0.75, a = (d.v1 - d.v) / T2;
      return { y: d.y0 + d.v1 * tt - 0.5 * a * tt * tt, k: Math.min(1, tt / 0.5) };
    },
    updRun(dt) {
      const m = this.m, s = m.sim, id = this.runId;
      // time: slow motion after a big hit, fast forward when asked (or a CPU stone in the demo)
      let scale = 1;
      if (this.slowT > 0) { this.slowT -= dt; scale = 0.3; }
      else if (this.ff || this.demo) scale = 3.2;
      // sweeping input for this team
      const team = m.team();
      const human = this.shotHuman;
      let cmd = 0;
      if (human && !this.autoSweep) {
        // rub intensity decays fast without movement
        this.rub = Math.max(0, this.rub - dt * 2.8);
        cmd = Math.max(this.rub, this.keySweep);
        if (this.scriptSweep) { const k = this.scriptSweep(s, id); this.rub = Math.max(this.rub, k); cmd = Math.max(cmd, k); if (k > 0.05) { this.brushPh[0] += dt * scale * 10; this.brushPh[1] += dt * scale * 9.6; } }
      } else {
        this.cpuSweepT = (this.cpuSweepT || 0) - dt * scale;
        if (this.cpuSweepT <= 0) {
          const sk = this.cpu[team] || null;
          const tgt = this.intent.stop;
          if (sk) { sk.ensurePaths(); this.cpuCmd = sk.sweepCall(s, id, tgt && (this.intent.type === 'draw' || this.intent.type === 'guard' || this.intent.type === 'around' || this.intent.type === 'freeze') ? tgt : null, this.rng); }
          else this.cpuCmd = this.callState === 'HARD' ? 1 : 0;      // auto sweep for a human team: obey the skip
          this.cpuSweepT = 0.25;
        }
        cmd = this.cpuCmd || 0;
      }
      if (s.state[id] !== 1 || !s.mov[id] || (s.hit[id] && !human)) cmd = 0;
      this.acc += dt * scale;
      let steps = 0;
      while (this.acc >= C.STEP && steps < 60) {
        const eff = this.sweepers.update(C.STEP, cmd);
        s.sweep = s.mov[id] && s.state[id] === 1 ? eff : 0;
        this.sweepRec.push(s.sweep);
        const ne = s.events.length;
        s.step(C.STEP);
        for (let k = ne; k < s.events.length; k++) this.onSimEvent(s.events[k]);
        if (++this.recK % 4 === 0) this.record();
        this.acc -= C.STEP; steps++;
        if (!s.anyMoving()) break;
      }
      this.sweepFx = s.sweep;
      // brush animation phase for the CPU (or keyboard) sweeping rhythm
      if (cmd > 0.05 && (!human || this.keySweep || this.autoSweep)) {
        this.brushPh[0] += dt * scale * 9.5; this.brushPh[1] += dt * scale * 9.2;
        if (Math.floor(this.brushPh[0] / Math.PI) !== Math.floor((this.brushPh[0] - dt * scale * 9.5) / Math.PI) && G.curlAudio) G.curlAudio.brush(cmd * 0.8, this.panOf(s.x[id], s.y[id]));
      }
      // the skip's calls (assist on, a human throw that is meant to stop somewhere)
      this.nextCall -= dt * scale;
      if (human && this.assist !== 'off' && this.nextCall <= 0 && s.mov[id] && s.state[id] === 1 && !s.hit[id] && this.intent.stop) {
        this.nextCall = 0.35;
        const r = C.reach(this.aimIce(), s, id);
        const want = this.intent.stop.y;
        let c = this.callState;
        if (r[1] < want - 0.22 && r[3] > want - 0.6) c = 'HARD';
        else if (r[1] > want - 0.05) c = this.callState === 'HARD' ? 'WHOA' : this.callState;
        this.reach = r;
        if (c !== this.callState && c) { this.callState = c; this.call(c); }
      }
      if (!s.anyMoving()) this.settled();
    },
    onSimEvent(e) {
      const s = this.m.sim;
      if (e.kind === 'hit') {
        this.hits++;
        if (G.curlAudio) G.curlAudio.clack(e.v, this.panOf(e.x, e.y));
        this.bigHit = Math.max(this.bigHit, e.v);
        // ice chips
        const p = W2(e.x, e.y, 0.05);
        const R = this.fx.rng;
        for (let k = 0; k < Math.min(14, 3 + e.v * 6); k++) this.fx.add(p, [(R() - 0.5) * e.v * 0.9, 0.3 + R() * e.v * 0.6, (R() - 0.5) * e.v * 0.9], { life: 0.4 + R() * 0.4, size: 0.025, bright: 0.9, c: [0.85, 0.92, 1], drag: 1.5, g: 6 });
        if (e.v > 1.2 && this.slowT <= 0 && !this.demo && !this.ff) { this.slowT = 1.1; this.impact = { x: e.x, y: e.y, t: 0 }; this.cam.cut(); this.cam.shake = Math.min(1, e.v * 0.3); }
        if (e.v > 1.5 && G.curlAudio) G.curlAudio.ooh(0.6);
      } else if (e.kind === 'out') {
        const v = Math.hypot(s.vx[e.i], s.vy[e.i]);
        if (G.curlAudio) G.curlAudio.thud(v, this.panOf(e.x, e.y), e.why === 'back');
        const p = W2(e.x, e.y, 0.15);
        for (let k = 0; k < 12; k++) this.fx.spray(p, [Math.sign(e.x) * (e.why === 'side' ? 1 : 0), 0.6, e.why === 'back' ? -1 : 0], 1 + v, 1, 1.2, { size: 0.08, bright: 0.4 });
      }
    },
    panOf(x, y) {
      // stereo from the camera's point of view
      const c = this.lastCam;
      if (!c) return G.clamp(x / 3, -1, 1);
      const p = W2(x, y), f = V3.norm([], V3.sub([], c.at, c.eye)), r = V3.norm([], V3.cross([], f, [0, 1, 0]));
      const d = V3.sub([], p, c.eye);
      return G.clamp(V3.dot(d, r) / Math.max(1, Math.hypot(d[0], d[2])) * 1.6, -1, 1);
    },
    updReplay(dt) {
      const rp = this.rp, rec = this.rec;
      const last = rec[rec.length - 1][0];
      // slow down near the big moment(s)
      const f = rec[Math.min(rec.length - 1, rp.f | 0)];
      let sp = 1.6;
      if (this.impact) { const dtI = Math.abs(f[0] - this.impactT()); if (dtI < 0.8) sp = 0.35; }
      if (this.special === 'sing' && f[0] > last - 4) sp = 0.6;
      rp.t += dt * sp;
      while (rp.f < rec.length - 1 && rec[rp.f | 0][0] < rp.t) rp.f++;
      if (rp.t > last + 1.2) this.endReplay();
    },
    impactT() { const e = this.m.sim.events.find((q) => q.kind === 'hit' && q.v > 1.2); return e ? e.t : -99; },
    endReplay() {
      this.great = false;
      this.setState('settle'); this.stT = 99;
      this.cam.cut();
      this.afterSettle();
    },
    updAudio(dt) {
      const CA = G.curlAudio;
      if (!CA || !CA.ok()) return;
      const s = this.m ? this.m.sim : null, list = [];
      const c = this.lastCam;
      let slow = this.slowT > 0 ? 0.35 : 1;
      if (s && (this.st === 'run')) {
        for (let i = 0; i < 16; i++) if (s.mov[i] && s.state[i] === 1) {
          const v = Math.hypot(s.vx[i], s.vy[i]);
          const p = W2(s.x[i], s.y[i]);
          const d = c ? V3.dist(p, c.eye) : 10;
          list.push({ v, pan: this.panOf(s.x[i], s.y[i]), near: G.clamp(4 / Math.max(2, d), 0.12, 1) });
        }
      } else if (this.st === 'deliver') {
        const v = this.dlv.t < 0.75 ? 0 : this.dlv.v;
        list.push({ v, pan: 0, near: 1 });
      } else if (this.st === 'replay' && this.rp) {
        const f = this.rec[this.rp.f | 0], g = this.rec[Math.max(0, (this.rp.f | 0) - 1)];
        if (f && g && f[0] > g[0]) for (let i = 0; i < 16; i++) { const v = Math.hypot(f[2 + i * 4] - g[2 + i * 4], f[3 + i * 4] - g[3 + i * 4]) / (f[0] - g[0]); if (v > 0.02 && f[5 + i * 4] === 1) list.push({ v, pan: 0, near: 0.7 }); }
        slow = 0.6;
      }
      // the torches nearest the camera crackle
      let fire = 0, firePan = 0;
      if (c) for (const T of this.V.torches) { const d = V3.dist(T.p, c.eye); const k = 1.5 / Math.max(1.5, d); if (k > fire) { fire = k; firePan = this.panOf(T.p[0], -T.p[2]); } }
      CA.update(dt, { stones: list, crowd: this.st === 'setup' ? 0.15 : 0.3, cheer: this.cheer, slow, fire: fire * 0.8, firePan, wind: 0.5 });
    },

    // ---------- 3D ----------
    render3d(dt) {
      const cam = this.camera(dt);
      this.lastCam = cam;
      this.placeStones();
      this.placePeople(dt);
      G.CR.frame(cam, { people: this.people, parts: this.fx });
    },
    camTarget() {
      const S = this.st, m = this.m, port = G.H > G.W * 1.05;
      const aimC = () => port ? { eye: W2(0, -9.0, 8.6), at: W2(0, -0.4, 0), fov: fitFov(46, 34) } : { eye: W2(0, -13.2, 5.0), at: W2(0, -1.0, 0), fov: 31 };
      if (S === 'setup' || !m) {
        const a = this.t * 0.045;
        return { eye: [Math.sin(a) * 26 + 2, 6.5 + Math.sin(a * 0.7) * 1.5, -4 + Math.cos(a) * 30], at: [-2, 1.5, -6], fov: fitFov(50, 60), k: 1.2 };
      }
      if (S === 'intro') return { eye: W2(6, -16, 3.2), at: W2(-1, -2, 1.4), fov: fitFov(44, 50), k: 0.6 };
      if (S === 'aim' || S === 'think' || S === 'pass') return Object.assign(aimC(), { k: 2.2 });
      if (S === 'deliver') {
        const p = this.dlvPos();
        return { eye: W2(1.05, p.y - 3.9, 1.05), at: W2(-0.15, p.y + 8, 0.2), fov: fitFov(44, 46), focus: W2(0, p.y + 5), k: 6 };
      }
      if (S === 'run') {
        const s = m.sim, id = this.runId;
        if (this.slowT > 0 && this.impact) {
          const I = this.impact, side = I.x > 0 ? -1 : 1;
          return { eye: W2(I.x + side * 2.5, I.y - 1.3, 0.62), at: W2(I.x - side * 0.2, I.y + 0.35, 0.08), fov: 42, k: 9 };
        }
        // follow the fastest moving stone; near the house, the house camera
        let f = id, vb = -1;
        for (let i = 0; i < 16; i++) if (s.mov[i] && s.state[i] === 1) { const v = Math.hypot(s.vx[i], s.vy[i]); if (v > vb + 0.3 || (i === id && v > vb - 0.3)) { vb = v; f = i; } }
        const x = s.state[f] === 1 ? s.x[f] : 0, y = s.state[f] === 1 ? s.y[f] : 0;
        const k = G.smooth((y + 12) / 7);
        const track = { eye: W2(x * 0.5 + 0.3, y - 6.2, 2.7), at: W2(x * 0.75, y + 7.5, 0) };
        // approaching the house: keep the stone and the sweepers in the lower part, the house above
        const ey = Math.min(y - 5.4, port ? -7.0 : -7.4);
        const house = port ? { eye: W2(x * 0.2, ey + 0.4, 6.2), at: W2(x * 0.3, Math.max(y + 2.2, -0.6), 0) } : { eye: W2(x * 0.2, ey, 3.9), at: W2(x * 0.35, Math.max(y + 3.2, -0.3), 0) };
        return { eye: V3.lerp([], track.eye, house.eye, k), at: V3.lerp([], track.at, house.at, k), fov: fitFov(G.lerp(46, 40, k), G.lerp(50, 44, k)), focus: W2(x, y + 2 * (1 - k)), k: 3.5 };
      }
      if (S === 'settle' || S === 'endsum' || S === 'result') {
        const top = port ? { eye: W2(0, -3.2, 11.5), at: W2(0, 0.0, 0), fov: fitFov(42, 30) } : { eye: W2(0, -4.4, 8.6), at: W2(0, 0.1, 0), fov: 31 };
        if (this.special === 'sing' && this.stT < 5.5) { const a = this.stT * 0.12; return { eye: W2(Math.sin(a) * 1.6, -2.2 + Math.cos(a) * 0.3, 0.55 + this.stT * 0.12), at: W2(0, 0, 0.25 + this.stT * 0.35), fov: 42, k: 1.4 }; }
        if (S === 'result') { const a = this.t * 0.05; return { eye: [Math.sin(a) * 9, 4.2, -2 + Math.cos(a) * 9 + 6], at: [0, 0.6, -2], fov: fitFov(46, 50), k: 0.8 }; }
        return Object.assign(top, { k: 2.4 });
      }
      if (S === 'replay') {
        const f = this.rec[Math.min(this.rec.length - 1, this.rp.f | 0)];
        const id = this.runId;
        const x = f[2 + id * 4], y = f[3 + id * 4];
        if (y < -11) return { eye: W2(x + 2.4, y + 5.5, 2.6), at: W2(x, y + 0.5, 0.2), fov: 38, k: 5 };   // a crane ahead of the stone, looking back at it
        return { eye: W2(1.2, 3.6, 2.4), at: W2(x * 0.4, y - 0.6, 0.1), fov: 40, k: 3 };               // from behind the house
      }
      return aimC();
    },
    camera(dt) {
      const t = this.camTarget();
      const c = this.cam.step(t, dt, t.k);
      return c;
    },
    // stones: in play, sliding, waiting by the hack, gone
    placeStones() {
      const list = [];
      const m = this.m;
      if (!m) {
        // the setup: a scattered end in the house for the beauty shots
        const demo = [[0.1, 0.25, 0], [-0.5, -0.4, 1], [0.6, 0.9, 0], [-0.2, -3.3, 1], [0.9, -0.2, 1], [-1.1, 0.6, 0]];
        for (let i = 0; i < 16; i++) list.push(null);
        demo.forEach(([x, y, t], k) => { list[t * 8 + k] = { x, y, ang: k * 1.3, show: 1 }; });
        G.CR.setStones(list); return;
      }
      const s = this.st === 'replay' ? null : m.sim;
      const f = this.st === 'replay' ? this.rec[Math.min(this.rec.length - 1, this.rp.f | 0)] : null;
      const team = m.team(), k = m.stoneNo();
      const thrown = (t) => (t === team ? m.n >> 1 : (m.n + 1) >> 1);
      for (let i = 0; i < 16; i++) {
        const t = i < 8 ? 0 : 1, j = i % 8;
        if (j >= m.per) { list.push(null); continue; }
        if (f) { const st = f[5 + i * 4]; list.push(st === 1 || st === 2 ? { x: f[2 + i * 4], y: f[3 + i * 4], ang: f[4 + i * 4], show: 1 } : null); continue; }
        const st = s.state[i];
        if (st === 1 || st === 2) { list.push({ x: s.x[i], y: s.y[i], ang: s.ang[i], show: 1 }); continue; }
        if (st === 3) { const out = Math.abs(s.x[i]) > C.HALF_W - 0.1 || s.y[i] > C.BACK; list.push(out && s.y[i] > C.HOG ? { x: s.x[i], y: s.y[i], ang: s.ang[i], show: 1 } : null); continue; }
        // not thrown yet: the delivered stone in the hand, the rest waiting beside the near end
        const cur = (this.st === 'deliver' || this.st === 'aim' || this.st === 'think' || this.st === 'pass') && i === m.stoneId(team, k);
        if (cur) {
          if (this.st === 'deliver') { const p = this.dlvPos(); list.push({ x: 0, y: p.y, ang: this.dlv.t * (this.shot.turn > 0 ? 0.0 : 0), show: 1 }); }
          else list.push({ x: 0, y: C.HACK + 0.62, ang: this.aim && this.aim.turn > 0 ? 0 : 0, show: 1 });
          continue;
        }
        if (j >= thrown(t)) {
          const n = j - thrown(t);
          list.push({ x: (t === 0 ? -1 : 1) * (C.HALF_W + 0.55), y: C.NEAR_TEE - 3.0 + n * 0.34, ang: 0.3 * n, show: 1 });
          continue;
        }
        list.push(null);
      }
      G.CR.setStones(list);
    },
    // the players: thrower, two sweepers, the skip (and the other skip), posed for the moment
    placePeople(dt) {
      const P = G.CURL_POSES, Pe = G.CurlPeople, m = this.m, out = [];
      const yawDown = 0, yawUp = Math.PI;
      if (!m) {
        // setup: a team practising at the far house
        out.push({ team: 0, x: 0.2, z: 1.3, yaw: yawUp, pose: P.skip });
        out.push({ team: 1, x: 1.1, z: -2.6, yaw: yawUp - 0.3, pose: P.watch });
        out.push({ team: 0, x: -2.1, z: 4.5, yaw: 0.4, pose: P.watch });
        this.people.build(out).upload(); return;
      }
      const team = (this.st === 'replay' || this.st === 'settle') && this.settleInfo ? this.settleInfo.res.team : m.team(), other = 1 - team;
      const S = this.st;
      const skipT = this.st === 'settle' || this.st === 'endsum' ? (m.n > 0 ? 1 - m.team() : team) : team;
      // the skip of the throwing team at the far house holding the broom on the line
      const broom = this.aim ? this.aim.broom : 0;
      if (S === 'aim' || S === 'think' || S === 'pass' || S === 'deliver') out.push({ team, x: broom - 0.05, z: -0.55 + 0.0, yaw: yawUp, pose: P.skip });
      else out.push({ team: skipT, x: 0.9, z: -2.6, yaw: yawUp, pose: this.cheer > 0.5 ? P.cheer : P.watch });
      // the other team's skip waits behind the back line
      out.push({ team: other, x: -1.4, z: -2.8, yaw: yawUp + 0.25, pose: this.cheer > 0.7 && other === skipT ? P.cheer : P.watch });
      // the thrower and the sweepers
      if (S === 'aim' || S === 'think' || S === 'pass') {
        out.push({ team, x: 0, z: -(C.HACK + 0.62) + 0.62, yaw: yawDown, pose: P.hack });
        out.push({ team, x: -1.25, z: -(C.NEAR_HOG - 1.5), yaw: yawUp - 0.6, pose: P.watch });
        out.push({ team, x: 1.25, z: -(C.NEAR_HOG - 1.2), yaw: yawUp + 0.6, pose: P.watch });
      } else if (S === 'deliver') {
        const p = this.dlvPos();
        const pose = p.k < 1 ? Pe.blend(P.hack, P.slide, G.smooth(p.k)) : P.slide;
        out.push({ team, x: -0.06, z: -(p.y - 0.86), yaw: yawDown, pose });
        // sweepers ready by the near hog line, starting to walk as the stone comes
        for (const side of [-1, 1]) out.push({ team, x: side * 1.15, z: -(Math.max(C.NEAR_HOG + 1.5, p.y + 3.6)), yaw: yawDown + side * -0.35, pose: p.y + 3.6 > C.NEAR_HOG + 1.5 ? this.people.walkPose(p.y * 2.6 + side) : P.watch });
      } else if (S === 'run' || S === 'settle' || S === 'replay') {
        // the thrower stays down after the release, then gets up
        const relY = C.REL_Y;
        const tAfter = S === 'run' ? this.m.sim.t : 9;
        const k = G.smooth((tAfter - 0.4) / 1.4);
        out.push({ team, x: -0.06 - 0.9 * k, z: -(relY - 0.86 + Math.min(1.1, tAfter * 0.8)), yaw: yawDown - 0.5 * k, pose: k >= 1 ? P.stand : Pe.blend(P.after, P.stand, k) });
        // sweepers alongside the stone (until it is past the tee line)
        const s = m.sim, id = this.runId;
        let sx = 0, sy = C.HOG, moving = false;
        if (S === 'replay') { const f = this.rec[Math.min(this.rec.length - 1, this.rp.f | 0)]; sx = f[2 + id * 4]; sy = f[3 + id * 4]; moving = true; }
        else if (s.state[id] === 1 || s.state[id] === 2) { sx = s.x[id]; sy = s.y[id]; moving = !!s.mov[id]; }
        const sweepY = Math.min(sy, -0.5);
        const amt = S === 'run' ? this.sweepFx : 0;
        for (const [k2, side] of [[0, -1], [1, 1]]) {
          const ph = this.brushPh[k2] || 0;
          const stroke = amt > 0.05 ? Math.sin(ph) * 0.22 : 0;
          const brushL = [-side * (0.55 - 0.08), 0.03, 0.55 + 0.05 * k2];
          brushL[0] += stroke * (side > 0 ? 1 : -1);
          const pose = amt > 0.05 ? this.people.sweepPose(brushL, side, sy * 2.6, amt) : this.people.sweepPose([-side * 0.3, 0.03, 0.35], side, sy * 2.6, 0);
          const px = sx + side * 0.58, pz = -(sweepY - 0.35);
          const hitAlready = S === 'run' ? !!s.hit[id] : false;
          if (moving && sy < 1.2 && !hitAlready) { this.swPos[k2] = [px, pz]; out.push({ team, x: px, z: pz, yaw: yawDown, pose }); }
          else {
            // step aside to the edge of the sheet in front of the house and watch
            const tgt = [side * 1.95, -(-3.4 - k2 * 0.4)], cur = this.swPos[k2] || tgt;
            const k = Math.min(1, (dt || 0.016) * 2.2);
            cur[0] += (tgt[0] - cur[0]) * k; cur[1] += (tgt[1] - cur[1]) * k;
            // (arrived: stand still, so the figure is not rebuilt every frame)
            if (Math.abs(tgt[0] - cur[0]) + Math.abs(tgt[1] - cur[1]) < 0.004) { cur[0] = tgt[0]; cur[1] = tgt[1]; }
            this.swPos[k2] = cur;
            out.push({ team, x: cur[0], z: cur[1], yaw: yawUp + side * 0.5, pose: this.cheer > 0.5 ? P.cheer : P.watch });
          }
        }
      } else {
        out.push({ team, x: -0.9, z: 2.4, yaw: yawUp, pose: this.cheer > 0.4 ? P.cheer : P.watch });
        out.push({ team: other, x: 1.1, z: 2.1, yaw: yawUp, pose: P.watch });
      }
      this.people.build(out).upload();
      void dt;
    },

    // ---------- input ----------
    onPointerDown(ptr) {
      G.maybeFullscreen && this.st !== 'setup' && 0;
      if (this.menuDown(ptr)) return;
      const S = this.st;
      if (S === 'aim') {
        if (this.turnBtn && UI.inRect(this.turnBtn, ptr.x, ptr.y)) { this.toggleTurn(); ptr.used = true; return; }
        if (this.aim.pulling) { this.cancelPull(); return; }
        const a = this.aim;
        a.pulling = true; a.pid = ptr.id; a.x0 = ptr.x; a.y0 = ptr.y; a.b0 = a.broom; a.w0 = a.w; a.hist = [[performance.now(), ptr.x, ptr.y]];
        a.w = 0; a.dirty = true;
        this.shownHelp = true;
        return;
      }
      if (S === 'run') { this.ptrs.set(ptr.id, { x: ptr.x, y: ptr.y, dx: 0, dy: 0, t: performance.now() }); return; }
      if (S === 'deliver' || S === 'think') { this.ff = true; return; }
      if (S === 'intro') { this.nextShot(); return; }
      if (S === 'pass') { this.beginAim(); return; }
      if (S === 'settle') { if (this.stT > 0.5) this.afterSettle(); return; }
      if (S === 'replay') { if (this.rp.t > 0.4) this.endReplay(); return; }
      if (S === 'endsum') { if (this.stT > 0.6) this.nextShot(); return; }
    },
    onPointerMove(ptr) {
      const S = this.st;
      if (S === 'aim' && this.aim.pulling && ptr.id === this.aim.pid) {
        const a = this.aim, now = performance.now();
        a.hist.push([now, ptr.x, ptr.y]); if (a.hist.length > 24) a.hist.shift();
        this.applyPull(ptr.x, ptr.y);
        return;
      }
      if (S === 'run') {
        const q = this.ptrs.get(ptr.id);
        if (!q) return;
        const now = performance.now(), dx = ptr.x - q.x, dy = ptr.y - q.y, d = Math.hypot(dx, dy);
        const dtm = Math.max(1, now - q.t) / 1000;
        // a stroke reversal = one brush stroke
        if (q.dx * dx + q.dy * dy < 0 && d > 2) {
          const k = [...this.ptrs.keys()].indexOf(ptr.id) % 2;
          this.strokes[k]++; this.brushPh[k] += Math.PI;
          if (G.curlAudio && this.shotHuman) G.curlAudio.brush(G.clamp(this.rub, 0.2, 1), this.panOf(this.m.sim.x[this.runId], this.m.sim.y[this.runId]) + (k ? 0.25 : -0.25));
        } else { const k = [...this.ptrs.keys()].indexOf(ptr.id) % 2; this.brushPh[k] += Math.min(Math.PI * 0.5, d / (60 * G.u) * Math.PI); }
        if (d > 0.5) { q.dx = dx; q.dy = dy; }
        q.x = ptr.x; q.y = ptr.y; q.t = now;
        const speed = d / dtm / (900 * G.u);
        this.rub = Math.max(this.rub, G.clamp(G.lerp(this.rub, speed, 0.35), 0, 1));
      }
    },
    onPointerUp(ptr, cancel) {
      if (this.menuUp(ptr, cancel)) return;
      const S = this.st;
      if (S === 'aim' && this.aim.pulling && ptr.id === this.aim.pid) {
        const a = this.aim;
        a.pulling = false;
        if (cancel) { a.w = a.w0; a.dirty = true; return; }
        // the position ~60 ms before lift-off (no lift-off jitter)
        const tUp = performance.now();
        let pick = a.hist[a.hist.length - 1];
        for (let i = a.hist.length - 1; i >= 0; i--) { if (tUp - a.hist[i][0] >= 60) { pick = a.hist[i]; break; } pick = a.hist[i]; }
        if (pick) this.applyPull(pick[1], pick[2]);
        if (a.w < 0.03) { a.w = a.w0; a.broom = a.b0; a.dirty = true; this.say(KT('AVBRUTT', 'CANCELLED'), '#c8d0e8', 0.9); return; }
        this.predict();
        this.throwShot(this.shotFromAim(), true);
        return;
      }
      if (S === 'run') this.ptrs.delete(ptr.id);
      if (S === 'deliver' || S === 'think') this.ff = false;
      if (this.ffBtnHeld) this.ffBtnHeld = false;
    },
    applyPull(x, y) {
      const a = this.aim, L = this.pullLen();
      a.w = G.clamp((y - a.y0) / L, 0, 1);
      a.broom = G.clamp(a.b0 - (x - a.x0) * this.broomGain(), -2.4, 2.4);
      a.dirty = true;
    },
    pullLen() { return Math.max(220, G.H * 0.56); },
    broomGain() { return 2.4 / Math.max(190, G.W * 0.3); },
    cancelPull() { const a = this.aim; a.pulling = false; a.w = a.w0; a.broom = a.b0; a.dirty = true; },
    toggleTurn() {
      const a = this.aim;
      a.turn = -a.turn; this.aimTurn = a.turn;
      // keep the same aim relative to the draw line: mirror the broom about the centre line
      a.broom = G.clamp(-a.broom, -2.4, 2.4);
      a.dirty = true;
      G.audio.sfx('blip');
    },
    onKey(code, down) {
      if (this.menuKey(code, down)) return;
      const S = this.st;
      if (code === 'Escape' || code === 'KeyP' || code === 'GpStart') { if (down) this.onBack(); return; }
      if (S === 'aim' && down) {
        if (code === 'KeyT' || code === 'KeyQ' || code === 'KeyE' || code === 'GpX' || code === 'Tab') this.toggleTurn();
        if (code === 'Space' || code === 'Enter' || code === 'GpA') { this.predict(); this.throwShot(this.shotFromAim(), true); }
        return;
      }
      if (S === 'run') { if (code === 'Space' || code === 'GpA' || code === 'ArrowUp') this.keySweep = down ? 1 : 0; if (code === 'KeyF') this.ff = down; return; }
      if (!down) return;
      if (code === 'Space' || code === 'Enter' || code === 'GpA') this.onPointerDown({ x: -1, y: -1, id: -1 });
    },
    // after a match (MENY, or the back key): a tour (onDone + onExit) gets the result, otherwise the setup menu again
    afterMatch() { if (this.p.onDone && this.p.onExit) this.p.onExit(this.result); else { this.m = null; this.setState('setup'); } },
    onBack() {
      if (this.st === 'pause') { this.resume(); return; }
      if (this.st === 'setup') { if (this.p.onExit) this.p.onExit(); else G.toCalendar(); return; }
      if (this.st === 'result') { this.afterMatch(); return; }
      this.paused = { st: this.st, stT: this.stT };
      this.setState('pause');
    },
    onHide() { if (this.st !== 'pause' && this.st !== 'setup' && this.st !== 'result') this.onBack(); },
    resume() { const p = this.paused; this.st = p.st; this.stT = p.stT; this.buttons = []; this.layout(); this.paused = null; },
    onResize() { this.layout(); },
    menuDown(ptr) { return G.Menu.menuDown.call(this, ptr); },
    menuUp(ptr, cancel) { return G.Menu.menuUp.call(this, ptr, cancel); },
    menuKey(code, down) { if (!this.buttons || !this.buttons.length || this.st === 'aim' || this.st === 'run') return false; return G.Menu.menuKey.call(this, code, down); },
  };
  G.events = G.events || {};
  G.events.curling = ev;
  G.scenes.curling = ev;
})();
