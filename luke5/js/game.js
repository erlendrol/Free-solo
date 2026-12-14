'use strict';
/* GAME — the ski-jump scene. Modes: 'practice' (free jumps, gate +/-, your best as a ghost), 'contest' (two rounds
   against the rivals, the green line to beat, the leader's jump as a ghost in round two) and 'demo' (a bot jumps:
   title screen and the capture tools). States: live (gate -> inrun -> air -> snow) -> replay (auto, skippable) ->
   results. The sim runs in fixed 120 Hz steps (input and bots are applied per step), so a demo is deterministic. */
(function () {
  const G = window.G;
  const V3 = G.v3;
  const STEP = 1 / 120;
  const LTYPE = { 1: 'telemark', 2: 'two', 3: 'hand', 4: 'fall' };
  // the two kinds of line to beat (also the tag under the green line)
  const MINE = KAL.t('DIN REKORD', 'YOUR RECORD'), LEAD = KAL.t('TIL LEDELSE', 'TO LEAD');
  const GATE = KAL.t('PORT ', 'GATE '), KMH = KAL.t('km/t', 'km/h');
  const round = (n) => KAL.t(n + '. OMGANG', 'ROUND ' + n);

  const S = (G.scenes.jump = Object.assign(G.menuScene({}), {
    enter(p) {
      this.p = p;
      this.mode = p.mode || 'practice';
      this.hill = G.HILLS[p.hill || (this.mode === 'contest' && G.contest ? G.contest.hillId : G.settings.hill)] || G.HILLS.stor;
      this.V = G.getVenue(this.hill.id);
      G.R.setVenue(this.V);
      this.jumpN = 0;
      this.practiceGate = null;
      this.paused = false;
      G.wakeLock.acquire();
      this.newJump(p);
    },
    exit() { G.wakeLock.release(); if (G.audio.ok()) G.audio.update({ phase: 'none', v: 0, crowd: 0.2, cheer: 0 }, 0.016); },
    newJump(p) {
      p = p || {};
      const H = this.hill, Cn = this.mode === 'contest' ? G.contest : null;
      this.jumpN++;
      this.seed = +(p.seed || 0) || ((Date.now() / 7) | 0) % 1e6 + this.jumpN * 7919;
      if (Cn) { this.cpuDone = Cn.runCpu(); this.cond = Cn.cond[Math.min(Cn.round, Cn.rounds - 1)]; this.gate = Cn.gate[Math.min(Cn.round, Cn.rounds - 1)]; }
      else {
        const r = G.RNG(this.seed);
        this.cond = p.cond ? Object.assign({ wind: 0, gust: 0.4, temp: -10, snow: 0.6 }, typeof p.cond === 'string' ? JSON.parse(p.cond) : p.cond) : G.makeConditions(r, H.id);
        if (this.practiceGate == null) this.practiceGate = p.gate ? +p.gate : G.juryGate(H, { wind: 0, gust: 0.3, temp: -10 }, 5);
        this.gate = this.practiceGate;
      }
      const scheme = p.scheme || G.settings.scheme;
      const J = (this.J = new G.Jump({ hill: H, gate: this.gate, seed: this.seed, cond: this.cond, scheme, balD: G.BALANCE_D[G.settings.balance], greenAt: p.greenAt != null ? +p.greenAt : 2.0 }));
      this.C = new G.Controls(J, scheme, { range: 64 * G.u, sens: G.SENS[G.settings.sens] });
      this.bot = null;
      if (this.mode === 'demo') this.bot = new G.Bot(J, this.C, p.skill && G.BOT_SKILLS[p.skill] ? p.skill : (p.skillObj || 'expert'), this.seed);
      this.dir = new G.Director(H, this.V);
      const look = this.mode === 'demo' && p.look ? p.look : G.PLAYER.look;
      this.model = new G.Jumper(Object.assign({ num: this.mode === 'contest' ? 31 : this.mode === 'demo' ? p.num : 1 }, look));
      this.fx = new G.FX();
      this.fx.onBoom = (q) => G.audio.sfx('boom', { pan: G.clamp((q[2]) / 60, -1, 1) });
      this.acc = 0; this.evI = 0; this.ts = 1; this.slowT = 0; this.slowK = 1; this.state = 'live'; this.stateT = 0;
      this.prevF = null; this.prevS = null; this.view = null; this.JV = null;
      this.rag = null; this.ragAcc = 0; this.ragInit = null; this.getUp = 0;
      this.touchT = null; this.result = null; this.standings = null; this.cardT = 0; this.banners = []; this.tags = [];
      this.storm = 0; this.stormOn = false; this.stormDone = false; this.record = null;
      this.cheer = 0; this.crowd = 0.35; this.flashRate = 0; this.wave = 0;
      this.hintT = 0; this.hint = '';
      this.phases = {};
      this.knockT = 0;
      // the lines on the snow: K, HS, the line to beat (green), the hill record (gold)
      const HR = this.hillRecord();
      this.toBeat = null;
      if (Cn) this.toBeat = Cn.toBeat(J.meanWind(0));
      else { const best = G.Records.best(H.id); if (best) this.toBeat = { d: best.dist, who: MINE }; }
      if (this.mode === 'demo' && p.beat) this.toBeat = { d: +p.beat, who: p.beatWho || LEAD };
      G.R.lines = [H.K, H.HS, this.toBeat ? this.toBeat.d : 0, HR.d];
      G.R.recordBoard(HR.d, HR.who);
      G.R.lineA = [1, this.toBeat ? 1 : 0, 0.85, 0];
      G.R.storm = 0; G.R.aurI = 0.85; G.R.cheer = 0.1; G.R.wave = 0;
      // the ghost: your best jump (practice) or the leader's (contest, round two)
      this.ghost = null;
      if (this.mode !== 'demo' && G.settings.ghost !== false) {
        let g = null;
        if (Cn && Cn.round > 0 && Cn.leadRec) g = { f: Cn.leadRec };
        else if (!Cn) g = G.Ghost.load(H.id);
        if (g && g.f && g.f.length) { const e = g.f.find((f) => f[1] === 2); if (e) this.ghost = { f: g.f, edgeT: e[0], model: new G.Jumper({ suit: [0.5, 0.8, 1], suit2: [0.5, 0.8, 1], suit3: [0.5, 0.8, 1], helmet: [0.6, 0.85, 1] }) }; }
      }
      this.buttons = [];
      this.layout();
    },
    hillRecord() {
      const H = this.hill, base = G.HILL_RECORD[H.id] || { d: H.HS + 5, who: '' };
      const mine = G.store.get('hillrec', {})[H.id];
      // (the stored record is always the player's: named in today's language, whatever it was saved in)
      return mine && mine.d > base.d ? { d: mine.d, who: G.PLAYER.name } : base;
    },
    // ---------- input ----------
    onPointerDown(ptr) {
      if (this.paused) { this.menuDown(ptr); return; }
      if (this.menuDown(ptr)) return;
      if (this.state === 'replay') { this.skipReplay = true; return; }
      if (this.state !== 'live' || this.bot) return;
      G.maybeFullscreen();
      // a second finger in the air = the safe two-footed landing
      if (this.C.down) { this.C.second(); return; }
      ptr.finger = true;
      this.C.press(ptr.y);
      if (this.C.hint === 'red') { this.flashHint(KAL.t('VENT PÅ GRØNT LYS', 'WAIT FOR THE GREEN LIGHT')); this.C.hint = ''; }
    },
    onPointerMove(ptr) { if (ptr.finger) this.C.move(ptr.y); },
    onPointerUp(ptr, cancel) {
      if (ptr.btn) { this.menuUp(ptr, cancel); return; }
      if (ptr.finger) this.C.release();
    },
    onKey(code, down) {
      if (down && (code === 'KeyP' || code === 'Escape' || code === 'GpStart')) { this.togglePause(); return; }
      if (this.paused || this.state === 'results') { this.menuKey(code, down); return; }
      if (this.state === 'replay') { if (down) this.skipReplay = true; return; }
      if (this.bot) return;
      if (code === 'Space' || code === 'Enter' || code === 'GpA' || code === 'NumpadEnter') { if (down) this.C.press(300); else this.C.release(); }
      if (down && (code === 'KeyX' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'GpB')) this.C.second();
      if (code === 'ArrowUp' || code === 'KeyW' || code === 'ArrowDown' || code === 'KeyS') {
        const k = G.input.keys;
        this.C.setKeyLean(((k.has('ArrowUp') || k.has('KeyW')) ? 1 : 0) - ((k.has('ArrowDown') || k.has('KeyS')) ? 1 : 0));
      }
    },
    onBack() { if (this.state === 'results') this.toMenu(); else this.togglePause(); },
    onHide() { if (this.state === 'live' && !this.paused && !this.bot) this.togglePause(); },
    togglePause() {
      if (this.bot && !this.paused) return;
      this.paused = !this.paused;
      if (this.paused) { G.input.releaseAll(); if (this.C.down) this.C.release(); }
      this.layout();
    },
    flashHint(s) { this.hint = s; this.hintT = 1.8; },
    toMenu() { G.setScene('hopp'); },
    // ---------- buttons ----------
    layout() {
      const u = G.u, b = [];
      const W = G.W, Hh = G.H;
      if (this.paused) {
        const w = Math.min(300 * u, W - 40 * u), h = 50 * u, x = W / 2 - w / 2, y0 = Hh / 2 - 90 * u;
        b.push({ x, y: y0, w, h, label: KAL.t('FORTSETT', 'RESUME'), primary: true, icon: 'play', action: () => this.togglePause() });
        if (this.mode !== 'contest' || this.state === 'live') b.push({ x, y: y0 + 62 * u, w, h, label: KAL.t('START HOPPET PÅ NYTT', 'RESTART THE JUMP'), icon: 'restart', action: () => { this.paused = false; this.newJump({ seed: this.seed }); } });
        b.push({ x, y: y0 + 124 * u, w, h, label: KAL.t('MENY', 'MENU'), icon: 'back', action: () => this.toMenu() });
      } else if (this.state === 'results') {
        const w = Math.min(230 * u, (W - 60 * u) / 3), h = 48 * u, y = Hh - G.safe.b - h - 14 * u;
        const Cn = this.mode === 'contest' ? G.contest : null;
        const nextLabel = Cn ? (Cn.finished() ? KAL.t('RESULTATER', 'RESULTS') : KAL.t('NESTE HOPP', 'NEXT JUMP')) : KAL.t('HOPP IGJEN', 'JUMP AGAIN');
        // three in a row share one text size; on a narrow screen they go without icons, so the words keep theirs
        const ic = w >= 130 * u;
        b.push({ x: W / 2 + w / 2 + 10 * u, y, w, h, label: nextLabel, primary: true, icon: ic ? 'continue' : null, action: () => this.next() });
        b.push({ x: W / 2 - w / 2, y, w, h, label: KAL.t('REPRISE', 'REPLAY'), icon: ic ? 'restart' : null, action: () => this.startReplay() });
        b.push({ x: W / 2 - w * 1.5 - 10 * u, y, w, h, label: KAL.t('MENY', 'MENU'), icon: ic ? 'back' : null, action: () => this.toMenu() });
        for (const q of b) q.mates = b;
      } else if (this.state === 'live' && !this.bot) {
        const s = 44 * u;
        b.push({ x: W - G.safe.r - s - 10 * u, y: G.safe.t + 10 * u, w: s, h: s, icon: 'pause', round: true, action: () => this.togglePause() });
        if (this.mode === 'practice' && this.J.phase === 'gate') {
          const gw = 46 * u, gy = Hh - G.safe.b - 140 * u, gx = G.safe.l + 14 * u;
          b.push({ x: gx, y: gy, w: gw, h: 38 * u, label: '−', fs: 22 * u, action: () => this.setGate(-1) });
          b.push({ x: gx + gw + 70 * u, y: gy, w: gw, h: 38 * u, label: '+', fs: 22 * u, action: () => this.setGate(1) });
          this.gateUI = { x: gx + gw + 35 * u, y: gy + 19 * u };
        } else this.gateUI = null;
      }
      this.buttons = b;
      this.focus = 0;
    },
    onResize() { this.layout(); },
    setGate(d) {
      const H = this.hill;
      this.practiceGate = G.clamp(this.practiceGate + d, 1, H.gates);
      const keep = { seed: this.seed };
      this.jumpN--;
      this.newJump(keep);
    },
    next() {
      const Cn = this.mode === 'contest' ? G.contest : null;
      if (Cn) {
        if (Cn.finished()) { G.setScene('final'); return; }
        this.newJump({});
      } else this.newJump({});
    },
    // ---------- update ----------
    update(dt) {
      G.R.t += dt;
      if (this.paused) return;
      this.stateT += dt;
      if (this.hintT > 0) this.hintT -= dt;
      if (this.state === 'live') this.updateLive(dt);
      else if (this.state === 'replay') this.updateReplay(dt);
      else { this.cardT += dt; this.stepRag(dt); this.fx.update(dt); }
      for (const b of this.banners) b.t += dt;
      for (const tg of this.tags) tg.t += dt;
      this.banners = this.banners.filter((b) => b.t < b.dur);
      // the arena reacts
      this.cheer = Math.max(0, this.cheer - dt * 0.12);
      this.wave = Math.max(0, this.wave - dt * 0.1);
      G.R.cheer = G.damp(G.R.cheer, this.cheer, 4, dt);
      G.R.wave = this.wave > 0.05 ? Math.min(1, this.wave) : 0;
      G.R.storm = G.damp(G.R.storm, this.storm, this.storm > G.R.storm ? 2.5 : 0.6, dt);
      G.R.aurI = 0.85 + G.R.storm * 0.9;
      G.R.emis = 1 + this.fx.flash * 0.6;
      if (this.flashRate > 0) { this.flashRate = Math.max(0, this.flashRate - dt * 15); this.fx.flashes(this.flashSpots(), Math.floor(this.flashRate * dt + Math.random())); }
      const J = this.J;
      const live = this.state === 'live';
      G.audio.update({ h: live && J.phase === 'air' ? J.hPerp() : 0, phase: live ? J.phase : this.state === 'replay' ? 'replay' : 'none', v: live ? (J.phase === 'inrun' ? J.v : J.phase === 'landed' || J.phase === 'fall' ? J.outV : Math.hypot(J.vx, J.vy)) : 0, alpha: J.alpha, airT: J.airT, slow: this.ts, crowd: this.crowd, cheer: this.cheer, dive: live && J.phase === 'air' && J.airT > 0.4 ? G.clamp((G.JP.A_DIVE + 2 - J.alpha) / 8, 0, 1) : 0 }, dt);
    },
    updateLive(dt) {
      const J = this.J, H = this.hill;
      // slow motion (a beat after a good take-off, the record moment)
      if (this.slowT > 0) { this.slowT -= dt; this.ts = G.damp(this.ts, this.slowK, 12, dt); } else this.ts = G.damp(this.ts, 1, 5, dt);
      const sdt = dt * this.ts;
      this.acc += Math.min(sdt, 0.1);
      let n = 0;
      while (this.acc >= STEP && n < 30) {
        this.acc -= STEP; n++;
        if (this.bot) this.bot.step(STEP);
        this.C.tick();
        this.prevF = this.liveFrame(); this.prevS = J.s;   // (what the picture blends from: see render3d)
        J.step(STEP);
        this.events();
        if (this.rag) this.stepRagFixed();
        if (this.state !== 'live') return;
      }
      this.fx.update(sdt);
      if (J.phase === 'gate') {
        if (this.wasRed && J.isGreen()) G.audio.sfx('green');
        this.wasRed = !J.isGreen();
        if (!this.gateBeep && J.greenLeft() < 3.2 && J.isGreen()) { this.gateBeep = 1; }
      }
      if (J.phase === 'gate' && this.buttons.length < 2 && this.mode === 'practice' && !this.bot) this.layout();
      if (J.phase !== 'gate' && this.gateUI) this.layout();
      // the crowd builds up as the jumper flies towards them
      if (J.phase === 'air') {
        const f = H.dist(Math.max(0, J.x)) / H.K;
        this.crowd = 0.35 + Math.min(0.4, f * 0.35);
        this.cheer = Math.max(this.cheer, G.clamp((f - 0.55) * 1.4, 0, 0.75) * (this.stormOn ? 0 : 1));
        this.checkStorm();
      }
      // after the snow: a few seconds of the outrun, then the replay or the results
      if (this.touchT != null) {
        const since = J.t - this.touchT;
        if (since > (J.fallWhy ? 4.2 : 3.6) || J.phase === 'done') this.endJump();
      }
    },
    flashSpots() {
      const V = this.V, st = V.stadium, out = [];
      for (let i = 0; i < 8; i++) { const x = G.lerp(st.x0, st.x1, i / 7); out.push([x, this.hill.outY + 3, -(st.w + 10)]); out.push([x, this.hill.outY + 3, st.w + 10]); }
      return out;
    },
    // ---------- sim events -> sound, effects, camera ----------
    events() {
      const J = this.J, H = this.hill;
      while (this.evI < J.events.length) {
        const e = J.events[this.evI++];
        this.phases[e.name] = e.t;
        switch (e.name) {
          case 'go': case 'autogo': G.audio.sfx('push'); this.layout(); break;
          case 'standup': this.flashHint(KAL.t('FOR TIDLIG! HOLD TIL KANTEN', 'TOO EARLY! HOLD TO THE EDGE')); break;
          case 'takeoff': {
            const q = e.data.q;
            G.audio.sfx('takeoff', { q });
            G.vibrate(15);
            this.fx.spray([J.x - 0.5, J.y, 0], [0.4, 0.3, 0], 4, 25, 1.2, { size: 0.09 });
            this.tags.push({ big: KAL.t('SATS ', 'TAKE-OFF ') + e.data.label, small: (e.data.err >= 0 ? '+' : '−') + Math.abs(e.data.err).toFixed(3).replace('.', G.DEC) + ' s · ' + G.fmt1(e.data.kmh) + ' ' + KMH, col: q > 0.95 ? '#46f08a' : q > 0.75 ? '#ffffff' : '#ffd36a', t: 0, dur: 2.2 });
            if (q >= 0.9) { this.slowT = 0.45; this.slowK = 0.3; }
            break;
          }
          case 'touch': {
            const L = e.data;
            this.touchT = J.t;
            const k = G.clamp(L.vn / 5, 0.3, 1.4);
            G.audio.sfx('land', { k, tele: L.type === 'telemark' });
            G.vibrate(L.type === 'fall' ? [40, 30, 70] : Math.round(20 + k * 30));
            this.dir.kick(0.25 + k * 0.35);
            const dir = [Math.cos(H.slope(J.x)), 0.25, 0];
            this.fx.spray([J.x, J.y, 0], dir, 12 + L.vt * 0.25, L.type === 'fall' ? 90 : 55, 1.0, { size: 0.12 });
            this.landed(L);
            break;
          }
          case 'crash': this.startRag(true); G.audio.sfx('gasp'); this.crowd = 0.6; this.cheer = 0; break;
          case 'fall': this.startRag(false); G.audio.sfx('groan'); this.cheer = 0; this.storm = 0; break;
          default: break;
        }
      }
    },
    landed(L) {
      const H = this.hill, d = L.dist;
      const HR = this.hillRecord();
      if (L.type === 'fall') return;
      // the crowd: by distance against K/HS and the line to beat
      const f = d / H.K;
      this.cheer = G.clamp(0.35 + (f - 0.85) * 2.2, 0.25, 1);
      if (this.toBeat && d >= this.toBeat.d) this.cheer = 1;
      this.crowd = 0.7;
      // hemmelighet #2: beyond the hill size
      if (d > H.HS) { this.wave = 1.6; this.flashRate = 60; this.cheer = 1; }
      else if (f > 1) this.flashRate = 25;
      // hemmelighet #1 resolves
      if (d > HR.d) {
        this.record = { d, old: HR };
        this.cheer = 1; this.crowd = 1; this.flashRate = 90; this.wave = 2.2;
        const cols = [[1, 0.3, 0.3], [0.4, 1, 0.5], [0.4, 0.7, 1], [1, 0.85, 0.3], [1, 0.4, 0.9], [1, 1, 1]];
        for (let i = 0; i < 16; i++) {
          const rx = H.xAt(H.K * (0.55 + (i % 5) * 0.12)), side = i % 2 ? 1 : -1, rz = side * (H.halfWidth(rx) + 26 + (i * 7) % 20);
          this.fx.rocket([rx, this.V.terrainY(rx, rz) + 1, rz], 0.3 + i * 0.28, cols[i % cols.length]);
        }
        const all = G.store.get('hillrec', {}); all[H.id] = { d, who: G.PLAYER.name }; G.store.set('hillrec', all);
        setTimeout(() => { G.R.recordBoard(d, G.PLAYER.name); G.R.lines[3] = d; }, 1500);
        setTimeout(() => G.audio.sfx('record'), 300);
        this.banners.push({ s: KAL.t('BAKKEREKORD!', 'HILL RECORD!'), sub: G.fmtD(d) + KAL.t(' – forrige ', ' – previous ') + G.fmtD(HR.d) + (HR.who ? ' (' + HR.who + ')' : ''), col: '#ffd36a', t: -0.6, dur: 6 });
        this.storm = 1;
        setTimeout(() => { this.storm = 0.35; }, 5000);
      } else { this.storm = 0; if (this.stormOn) G.audio.sfx('gasp'); }
    },
    // hemmelighet #1: when a jump is about to go past the hill record, the night holds its breath
    checkStorm() {
      const J = this.J, H = this.hill;
      if (this.stormDone || J.fallWhy) return;
      const HR = this.hillRecord(), d = H.dist(Math.max(0, J.x));
      if (d > HR.d - 7 * H.K / 125 && J.hPerp() > 0.9 && J.landT == null) {
        this.stormDone = true; this.stormOn = true;
        this.storm = 1; this.slowT = 1.1; this.slowK = 0.42;
        this.crowd = 0.05; this.cheer = 0;
        G.audio.sfx('gasp');
      }
    },
    endJump() {
      const J = this.J, H = this.hill;
      if (J.phase !== 'done') J.runOut(30);
      const r = (this.result = J.result);
      this.storm = this.record ? this.storm : 0;
      // records, ghost, contest
      if (this.mode !== 'demo') {
        const entry = { dist: r.dist, total: r.total, landing: r.landing, date: new Date().toISOString().slice(0, 10), gate: r.gate };
        const before = G.Records.best(H.id);
        this.rank = r.fall ? 0 : G.Records.add(H.id, entry);
        if (!r.fall && (!before || r.dist > before.dist)) { G.Ghost.save(H.id, J.rec, { dist: r.dist }); this.pb = true; }
        const tot = G.store.get('totals', { jumps: 0, falls: 0, tele: 0 }); tot.jumps++; if (r.fall) tot.falls++; if (r.landing === 'telemark') tot.tele++; G.store.set('totals', tot);
        if (this.mode === 'contest' && G.contest) {
          const Cn = G.contest;
          Cn.record('you', r, J);
          Cn.runCpu();
          G.store.set('contest', Cn.save());
          const st = Cn.standings(), me = st.find((s) => s.id === 'you');
          this.rankLabel = me ? G.ORD(me.rank) + KAL.t(' PLASS', ' PLACE') : '';
          this.standings = st;
        }
      }
      G.audio.sfx('fanfare', { big: !r.fall && r.dist > H.HS, good: !r.fall && r.dist >= H.K });
      this.analysis = this.analyse();
      const worth = G.settings.replays !== false && (r.fall || r.dist >= H.K * 0.97 || this.record || this.p.replay === '1');
      if (worth && this.mode !== 'demo-noreplay') this.startReplay(); else this.toResults();
    },
    analyse() {
      const J = this.J, t = J.take, S = J.st, L = J.landing || {};
      const parts = [];
      if (t) parts.push(KAL.t('SATS ', 'TAKE-OFF ') + (t.err >= 0 ? '+' : '−') + Math.round(Math.abs(t.err) * 1000) + ' ms');
      else parts.push(KAL.t('INGEN SATS', 'NO TAKE-OFF'));
      // (the English words are as short as the Norwegian: the line fits the card on a narrow phone)
      if (S.trT != null) parts.push(KAL.t('INN I V ', 'V IN ') + G.fmt1(S.trT) + ' s');
      // flight: how close the attack angle stayed to the record holder's line
      const fe = this.flightScore();
      if (fe != null) parts.push(KAL.t('SVEV ' + fe + ' %', 'FLIGHT ' + fe + '%'));
      if (L.prepT != null && L.prepT >= 0) parts.push(KAL.t('NEDSLAG ' + G.fmt1(L.prepT) + ' s før', 'LANDING −' + G.fmt1(L.prepT) + ' s'));
      return parts.join(' · ');
    },
    flightScore() {
      const J = this.J, H = this.hill;
      let sum = 0, n = 0;
      for (const f of J.rec) {
        if (f[1] !== 2 || f[6] > 0.05) continue;
        const u = f[2] / H.K; if (u < 0.05) continue;
        const want = G.planAt(G.PLAN_EXPERT, u);
        sum += Math.min(20, Math.abs(f[7] - want)); n++;
      }
      return n ? Math.round(G.clamp(100 - sum / n * 6, 0, 100)) : null;
    },
    toResults() {
      this.state = 'results'; this.stateT = 0; this.cardT = 0;
      this.dir.cut('result');
      this.layout();
    },
    // ---------- rag doll ----------
    startRag(inAir) {
      const J = this.J;
      const W = this.model.W;
      if (!W.pel) return;
      const vel = [J.vx, J.vy, 0];
      const spin = inAir ? (J.fallWhy === 'dive' ? -6 : 5) : -3.5;
      const snap = {}; for (const k in W) if (Array.isArray(W[k])) snap[k] = W[k].slice();
      this.ragInit = { t: J.t, W: snap, vel, spin, seed: this.seed };
      this.rag = new G.Jumper(this.model.look);
      this.rag.startRag(snap, vel, spin, this.seed);
      this.ragAcc = 0;
    },
    stepRagFixed() {
      const R = this.rag;
      R.stepRag(this.hill, STEP, (p, v, i) => {
        if (v < 2.5) return;
        this.fx.spray(p, [0.3, 0.5, 0], Math.min(9, v * 0.6), Math.min(18, 3 + v * 1.2), 1.4, { size: 0.12 });
        if (this.J.t - this.knockT > 0.09) { this.knockT = this.J.t; G.audio.sfx('knock', { k: G.clamp(v / 10, 0.2, 1) }); this.dir.kick(Math.min(0.4, v * 0.03)); }
      });
    },
    stepRag(dt) {
      if (!this.rag) return;
      this.ragAcc += dt;
      while (this.ragAcc >= STEP) { this.ragAcc -= STEP; this.rag.stepRag(this.hill, STEP, null); }
    },
    // ---------- replay ----------
    startReplay() {
      const J = this.J;
      this.segs = G.replayPlan(J);
      if (!this.segs.length) { this.toResults(); return; }
      this.state = 'replay'; this.stateT = 0; this.segI = 0; this.rt = this.segs[0].t0; this.skipReplay = false;
      this.rRag = null;
      this.buttons = [];
      this.fx.clear();
    },
    updateReplay(dt) {
      if (this.skipReplay) { this.toResults(); return; }
      const seg = this.segs[this.segI];
      this.rt += dt * seg.speed;
      if (this.rt >= seg.t1) {
        this.segI++;
        if (this.segI >= this.segs.length) { this.toResults(); return; }
        this.rt = this.segs[this.segI].t0;
      }
      this.fx.update(dt * seg.speed);
    },
    // a frame of the recorded jump at time t (interpolated)
    frameAt(t) {
      const rec = this.J.rec;
      let lo = 0, hi = rec.length - 1;
      if (t <= rec[0][0]) return rec[0];
      if (t >= rec[hi][0]) return rec[hi];
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rec[m][0] < t) lo = m; else hi = m; }
      const a = rec[lo], b = rec[hi], u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return this.mixFrame(a, b, u);
    },
    mixFrame(a, b, u) { return a.map((v, i) => (i === 1 || i === 10 || i === 11 ? (u < 0.5 ? v : b[i]) : v + (b[i] - v) * u)); },
    // the jump as it stands, as a replay frame
    liveFrame() {
      const J = this.J;
      return [J.t, G.JPH[J.phase], J.x, J.y, J.th, J.tr, J.prep, J.alpha, J.speedKmh(), J.cmd, J.landing ? ({ telemark: 1, two: 2, hand: 3, fall: 4 })[J.landing.type] : 0, J.tucked ? 1 : 0];
    },
    // the jump as the camera shall see it: where the picture is (frame f, blended by u), the rest as it stands
    viewOf(J, f, u) {
      const V = this.JV && Object.getPrototypeOf(this.JV) === J ? this.JV : (this.JV = Object.create(J));
      V.t = f[0]; V.x = f[2]; V.y = f[3];
      V.s = typeof J.s === 'number' && typeof this.prevS === 'number' ? this.prevS + (J.s - this.prevS) * u : J.s;
      return V;
    },
    // pose the model from a frame (shared by live and replay)
    poseModel(M, f, t, isLive) {
      const J = this.J, H = this.hill;
      const ph = f[1];
      const o = { airT: J.edgeT != null ? t - (this.phases.takeoff != null ? this.phases.takeoff : J.edgeT) : 0, tPhase: t - (ph === 3 || ph === 4 ? (this.phases.touch || t) : ph === 2 ? (this.phases.edge || this.phases.takeoff || t) : t), comp: ph === 1 ? (isLive ? J.compress || 0 : 0) : ph === 3 ? Math.min(1, (J.landing ? J.landing.vn : 4) / 7) : 0, cheer: this.result ? this.result.dist >= H.K : (J.landing && J.landing.dist >= H.K) };
      if (ph === 0) {
        const P = H.inrun(J.hill.gateS(J.gate));
        M.solve(G.JPOSES.sit);
        M.place([P.x + 0.35, P.y + 0.05, 0], -P.a * 180 / Math.PI);
      } else if (ph === 1) {
        M.solve(G.poseFor(f, o));
        M.place([f[2], f[3], 0], f[4]);
      } else if (ph === 2) {
        o.wobble = Math.sin(t * 9) * Math.min(4, Math.abs(f[7] - f[9]) * 0.25);
        M.solve(G.poseFor(f, o));
        M.place([f[2], f[3], 0], f[4]);
      } else {
        // on the snow: skis along the slope; in the end a hockey stop (turn sideways)
        const b = H.slope(Math.max(0, f[2])) * 180 / Math.PI;
        const kmh = f[8];
        const yaw = kmh < 25 ? G.smooth((25 - kmh) / 20) * 75 : 0;
        M.solve(G.poseFor(f, o));
        M.place([f[2], H.groundY(f[2]), 0], -b, yaw);
      }
      M.worldJoints();
      return M.W;
    },
    // (capture tools step without rendering: keep what render3d would advance)
    simOnly(dt) {
      if (this.state === 'live' && !this.rag) { const fc = this.p.cam || G.settings.flightCam; this.dir.live(this.J, dt * this.ts, { side: fc === 'side' || (fc === 'auto' && this.hill.id === 'fly'), V: this.V }); }
      if (this.rag && this.state === 'live') this.rag.ragJoints();
    },
    // ---------- 3D ----------
    render3d(dt) {
      const J = this.J, H = this.hill, M = this.model;
      let cam, jp, showModel = M, vf = null, vu = 1;
      if (this.state === 'replay') {
        const seg = this.segs[this.segI], f = this.frameAt(this.rt);
        if (this.ragInit && this.rt >= this.ragInit.t) {
          // re-run the rag doll deterministically from the crash
          if (!this.rRag || this.rRagT > this.rt) { this.rRag = new G.Jumper(M.look); this.rRag.startRag(this.ragInit.W, this.ragInit.vel, this.ragInit.spin, this.ragInit.seed); this.rRagT = this.ragInit.t; }
          while (this.rRagT + STEP <= this.rt) { this.rRag.stepRag(H, STEP, null); this.rRagT += STEP; }
          this.rRag.ragJoints(); showModel = this.rRag;
          jp = this.rRag.W.pel;
        } else { this.poseModel(M, f, this.rt, false); jp = [f[2], f[3], 0]; }
        const c = seg.cam(f, H);
        if (this.ragInit && this.rt >= this.ragInit.t && seg.id !== 'takeoff') c.at = [jp[0], jp[1] + 0.4, jp[2]];
        cam = c;
      } else {
        if (this.rag) {
          this.rag.ragJoints(); showModel = this.rag;
          jp = this.rag.W.pel;
          // get up after lying still a moment, and wave: blend from the rag doll to a standing pose
          const R = this.rag.rag;
          if (R.settled > 1.0 || R.t > 5) this.getUp = Math.min(1, this.getUp + dt * 0.9);
          if (this.getUp > 0) {
            const p = R.p[0];
            M.solve(G.mixPose(G.JPOSES.stand, G.JPOSES.wave, G.smooth((this.getUp - 0.5) * 2)));
            M.place([p[0], H.groundY(p[0]), p[2]], -H.slope(p[0]) * 57.3, 75);
            M.worldJoints();
            const k = G.smooth(this.getUp);
            for (const key in this.rag.W) if (Array.isArray(this.rag.W[key]) && M.W[key] && key.length > 2) this.rag.W[key] = V3.lerp([], this.rag.W[key], M.W[key], k);
          }
        } else {
          // The simulation goes in steps of 1/120 s, the screen at its own pace: draw the moment between the last
          // two steps that the clock has reached. Without it a screen that is not exactly 60 Hz (a tablet at 60.2)
          // gets a frame with half the movement every few seconds, and slow motion stands still every other frame.
          const fr = this.liveFrame();
          vu = this.prevF ? G.clamp(this.acc / STEP, 0, 1) : 1;
          vf = this.prevF ? this.mixFrame(this.prevF, fr, vu) : fr;
          this.poseModel(M, vf, vf[0], true);
          jp = [vf[2], vf[3], 0];
        }
        this.view = vf;
        const fc = this.p.cam || G.settings.flightCam;
        cam = this.dir.live(vf ? this.viewOf(J, vf, vu) : J, dt * this.ts, { ragC: this.rag ? this.rag.W.pel : null, storm: G.R.storm, side: fc === 'side' || (fc === 'auto' && H.id === 'fly'), V: this.V });
        if ((this.dir.shot === 'wire' || this.dir.shot === 'side') && G.R.storm > 0.05) {
          // the storm: the camera pulls back and looks up into the sky
          const s = G.R.storm;
          cam.eye = [cam.eye[0] - 4 * s, cam.eye[1] + 2.5 * s, cam.eye[2] + 7 * s];
          cam.at = [cam.at[0] + 2 * s, cam.at[1] + 5 * s, cam.at[2] - 4 * s];
          cam.fov += 10 * s;
        }
      }
      showModel.build(showModel.W);
      // ghost
      let ghostOn = 0;
      if (this.ghost && this.state === 'live' && J.edgeT != null && J.phase === 'air') {
        const vt = vf ? vf[0] : J.t;
        const gt = this.ghost.edgeT + (vt - J.edgeT);
        const gf = G.Ghost.at(this.ghost.f, gt);
        if (gf && gf[1] === 2) {
          const GM = this.ghost.model;
          const o = { airT: vt - J.edgeT, tPhase: 1 };
          GM.solve(G.poseFor(gf, o)); GM.place([gf[2], gf[3], 0.9], gf[4]); GM.worldJoints(); GM.build(GM.W, true);
          ghostOn = 0.6;
        }
      }
      const jpos = [jp[0], jp[1] + 0.9, jp[2] || 0];
      G.R.mark = this.J.landing ? this.J.landing.dist : 0;
      G.R.lineA[3] = this.J.landing && this.J.landing.type !== 'fall' && (this.state !== 'live' || this.touchT != null) ? 0.9 : 0;
      G.R.lineA[1] = this.toBeat && (this.state === 'live' ? (this.touchT == null || this.J.t - this.touchT < 1.5) : 0) ? 1 : 0;
      this.cam = cam;
      G.R.frame(cam, { jumper: showModel, jumperPos: jpos, ghost: ghostOn ? this.ghost.model : null, ghostOn, parts: this.fx, wind: this.J.cond.wind, snow: this.cond.snow == null ? 0.7 : this.cond.snow });
    },
    // ---------- 2D: TV graphics ----------
    // where the result screen's parts go: the length on its plate over the score card, the standings beside the card
    // when the screen is wide enough for both, all of it between the title in the corner and the buttons
    resultsLayout() {
      const u = G.u, sf = G.safe, cardH = G.hud.CARD_H * u, plateH = 60 * u, pg = 8 * u, gap = 14 * u;
      const availW = G.W - sf.l - sf.r - 24 * u;
      const two = !!this.standings && availW >= 640 * u;
      const bw = two ? G.clamp(availW * 0.4, 250 * u, 330 * u) : 0;
      const cw = Math.min(460 * u, two ? availW - gap - bw : availW);
      const x = sf.l + 12 * u + (availW - cw - (two ? gap + bw : 0)) / 2;
      const top = sf.t + 70 * u, bot = (this.buttons.length ? this.buttons[0].y : G.H - sf.b) - 12 * u;
      const withPlate = bot - top >= plateH + pg + cardH;
      const h = withPlate ? plateH + pg + cardH : cardH;
      const y = bot - top >= h ? top + (bot - top - h) / 2 : Math.max(sf.t + 6 * u, bot - h);
      const cy = withPlate ? y + plateH + pg : y;
      return {
        card: { x, y: cy, w: cw },
        plate: withPlate ? { cx: x + cw / 2, y: y + plateH / 2 } : null,
        board: two ? { x: x + cw + gap, y: cy, w: bw, h: cardH } : null,
      };
    },
    render(ctx) {
      const J = this.J, H = this.hill, u = G.u, HUD = G.hud;
      const Cn = this.mode === 'contest' ? G.contest : null;
      const title = H.name + '  HS ' + H.HS;
      const sub = this.mode === 'contest' && Cn ? round(Math.min(Cn.round, Cn.rounds - 1) + 1) : this.mode === 'practice' ? KAL.t('TRENING', 'PRACTICE') : '';
      if (this.paused) {
        G.ui.dim(ctx, 0.55); HUD.bug(ctx, title, sub);
        if (this.buttons.length) G.ui.text(ctx, KAL.t('PAUSE', 'PAUSED'), G.W / 2, this.buttons[0].y - 30 * u, { size: 30 * u, weight: 900, align: 'center', spacing: 3 });
        this.drawButtons(ctx); return;
      }
      if (this.state === 'replay') {
        const seg = this.segs[this.segI];
        HUD.bug(ctx, title, sub);
        HUD.replayTag(ctx, seg.name, this.stateT);
        return;
      }
      if (this.p.clean) return;
      HUD.bug(ctx, title, sub);
      if (this.state === 'live') {
        const sensors = [0, 1, 2, 3, 4].map((i) => J.sensor(i));
        let windB = G.safe.t + 62 * u;
        if (J.phase === 'gate' || J.phase === 'inrun') windB = HUD.wind(ctx, J.meanWind(), J.gate, sensors, this.bot ? G.W - G.safe.r - 10 * u : null);
        if (J.phase === 'gate') {
          const best = G.Records.best(H.id);
          const beat = this.toBeat ? (this.toBeat.who === MINE ? MINE : LEAD) + ' ' + G.fmtD(this.toBeat.d) : (best ? '' : 'K ' + H.K + ' · HS ' + H.HS);
          const green = J.isGreen();
          const hint = this.bot ? null : green ? KAL.t('HOLD FINGEREN NEDE FOR Å STARTE', 'HOLD YOUR FINGER DOWN TO START') : KAL.t('VENT PÅ GRØNT LYS', 'WAIT FOR THE GREEN LIGHT');
          // the standings so far hang under the wind in the corner; the hint in the middle keeps clear of them
          const lead = Cn && Cn.leader() ? HUD.board(ctx, Cn.standings(), { n: 5, title: round(Math.min(Cn.round, Cn.rounds - 1) + 1), y: windB + 4 * u, w: Math.min(300 * u, G.W - 24 * u) }) : null;
          HUD.start(ctx, { bib: this.mode === 'contest' ? 31 : 1, name: this.mode === 'demo' ? (this.p.name || 'DEMO') : G.PLAYER.name, sub: GATE + J.gate + ' · K ' + H.K + ' · HS ' + H.HS + ' · ' + J.cond.temp + ' °C', beat, green, left: green ? J.greenLeft() : null, hint: this.hintT > 0 ? this.hint : hint, avoid: lead });
          if (this.gateUI) HUD.t(ctx, GATE + J.gate, this.gateUI.x, this.gateUI.y, 13 * u, { a: 'center', w: 900, sh: true });
        }
        if (J.phase === 'inrun') {
          HUD.speed(ctx, J.speedKmh());
          if (G.settings.aids) HUD.takeoffRing(ctx, J.timeToEdge());
          if (this.jumpN <= 2 && !this.bot && J.timeToEdge() < 1.4) HUD.tag(ctx, KAL.t('SLIPP VED KANTEN', 'RELEASE AT THE EDGE'), null, '#ffd36a', G.W / 2, G.H * 0.3, 1);
        }
        if (J.phase === 'air') HUD.flight(ctx, Math.max(0, J.hPerp()), J.speedKmh(), J.airT, H.dist(Math.max(0, J.x)));
        // the take-off verdict during the slow beat
        for (const tg of this.tags) { if (tg.t < tg.dur) HUD.tag(ctx, tg.big, tg.small, tg.col, G.W / 2, G.H * 0.8, G.clamp((tg.dur - tg.t) * 2, 0, 1)); }
        this.tags = this.tags.filter((t) => t.t < t.dur);
        if (J.phase === 'air' && !this.bot) {
          if (G.settings.aids && J.landT == null) {
            const sp = G.R.toScreen([J.x, J.y + 1.2, 0]);
            if (sp) HUD.angleGauge(ctx, sp.x - 60 * u, sp.y - 30 * u, J.scheme === 'balance' && J.bal != null ? J.bal : J.alpha, G.planAt(G.PLAN_EXPERT, J.x / H.K), J.alpha < G.JP.A_DIVE);
          }
          if (!J.engaged && J.airT > 0.25 && J.airT < 2 && this.jumpN <= 3) HUD.tag(ctx, KAL.t('TRYKK IGJEN – FLY!', 'PRESS AGAIN – FLY!'), J.scheme === 'balance' ? KAL.t('hold, og balanser med små bevegelser opp/ned', 'hold, and balance with small moves up/down') : KAL.t('hold, og skyv opp for å lene deg fram', 'hold, and push up to lean forward'), '#56c8ff', G.W / 2, G.H * 0.3, 1);
          else if (G.settings.aids && J.landT == null && J.airT > 1 && J.timeToTouch() < 0.85) HUD.tag(ctx, KAL.t('SLIPP = TELEMARK', 'RELEASE = TELEMARK'), KAL.t('slipp + trykk = to bein (tryggere)', 'release + tap = two feet (safer)'), '#ffd36a', G.W / 2, G.H * 0.3, 1);
        }
        if (this.toBeat && J.phase === 'air' && G.R.lineA[1] > 0) {
          const bx = H.xAt(this.toBeat.d), sp = G.R.toScreen([bx, H.groundY(bx) + 0.5, H.halfWidth(bx) * 0.7]);
          HUD.beatTag(ctx, sp, this.toBeat.d, this.toBeat.who);
        }
        if (this.touchT != null && J.landing) {
          const since = J.t - this.touchT;
          if (since > 0.5) HUD.distance(ctx, J.landing.dist, J.landing.type, G.clamp((since - 0.5) * 4, 0, 1), !!this.record);
        }
        if (this.hintT > 0 && J.phase !== 'gate') HUD.tag(ctx, this.hint, null, '#ffd36a', G.W / 2, G.H * 0.3, G.clamp(this.hintT * 2, 0, 1));
      }
      if (this.state === 'results' && this.result) {
        const r = this.result, L = this.resultsLayout();
        // the big plate glides from where it stood after the landing to its place over the card (or fades, when a
        // low screen has no room for both: the card's heading carries the length then)
        const k = G.smooth(G.clamp(this.cardT / 0.35, 0, 1));
        if (L.plate) HUD.distance(ctx, r.dist, r.landing, 1, !!this.record, { cx: G.lerp(G.W / 2, L.plate.cx, k), y: G.lerp(G.H * 0.2, L.plate.y, k), label: k < 0.5 });
        else if (k < 1) HUD.distance(ctx, r.dist, r.landing, 1 - k, !!this.record);
        if (this.cardT > 0.35) {
          ctx.globalAlpha = G.clamp((this.cardT - 0.35) * 4, 0, 1);
          const rank = this.mode === 'contest' ? this.rankLabel : this.rank === 1 ? KAL.t('PERSONLIG REKORD!', 'PERSONAL BEST!') : this.rank ? G.ORD(this.rank) + KAL.t(' BESTE', ' BEST') : '';
          HUD.card(ctx, r, { x: L.card.x, y: L.card.y, w: L.card.w, dist: !L.plate, name: this.mode === 'demo' ? (this.p.name || 'DEMO') : G.PLAYER.name, rank, analysis: this.analysis });
          if (L.board) HUD.board(ctx, this.standings, { n: 7, x: L.board.x, y: L.board.y, w: L.board.w, h: L.board.h, title: KAL.t('RESULTATER', 'RESULTS') });
          ctx.globalAlpha = 1;
        }
        this.drawButtons(ctx);
      }
      for (const b of this.banners) if (b.t > 0) HUD.banner(ctx, b.s, b.sub, b.col, b.t);
      if (this.state === 'live' && !this.bot) this.drawButtons(ctx);
    },
  }));
})();
