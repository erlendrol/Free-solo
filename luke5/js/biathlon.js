'use strict';
/* SKISKYTING — the event: menu, the sprint (start, three laps, two range stages, penalty loops, the finish, the
   results), range practice, the TV director, input (one finger; keyboard/gamepad too), the surprises, records.
   Entry point for the tour: G.events.skiskyting.enter({ mode: 'menu'|'sprint'|'range', level, seed, onDone(result) });
   it is also registered as the scene 'skiskyting' (dev launcher: skiskyting-dev.html, or index.html?scene=skiskyting).
   Leaving: onDone(result) is for a tour that runs the event once and wants the result back; onExit(result) is for a
   menu above this one (the FROSTLEKENE title): only the event's own menu leaves through it, the results go back to
   that menu. With neither, the menu's last button goes to the calendar. Pure race logic lives in biathlon_sim.js. */
(function () {
  const G = window.G;
  const BI = G.BI;
  const UI = G.ui, H = BI.H, V3 = G.v3;
  const TAU = Math.PI * 2;

  // ---------- settings and records (own keys) ----------
  const SET_DEF = { level: 'middels', scheme: 'stav', aids: true, cam: 'tv', hints: true };
  BI.loadSet = () => Object.assign({}, SET_DEF, G.store.get('bi_set', {}));
  BI.saveSet = (s) => G.store.set('bi_set', s);
  BI.records = () => Object.assign({ races: 0, best: {}, bestRank: {}, shots: 0, hits: 0, prone: [0, 0], stand: [0, 0], clean: 0, elk: 0, storm: 0, wins: 0 }, G.store.get('bi_rec', {}));
  BI.saveRecords = (r) => G.store.set('bi_rec', r);
  const T = (no, en) => KAL.t(no, en);
  const LEVEL_NAME = { lett: T('LETT', 'EASY'), middels: T('MIDDELS', 'MEDIUM'), vanskelig: T('VANSKELIG', 'HARD') };
  const PRONE = T('LIGGENDE', 'PRONE'), STANDING = T('STÅENDE', 'STANDING'), MENU = T('MENY', 'MENU'), YOU = T('DU', 'YOU');
  // the TV's lower thirds name the split; the big screen in the arena keeps its Norwegian name (e.name)
  const splitName = (e) => (!KAL.en ? e.name : e.id[0] === 's' ? 'AFTER RANGE ' + e.id.slice(1) : e.id === 'fin' ? 'FINISH' : e.name.replace(',', '.'));

  // ---------- the venue (built once per quality step) ----------
  BI.getVenue = function () {
    if (!BI.course) BI.course = BI.makeCourse();
    const key = 'bi:' + G.q().id;
    BI.venues = BI.venues || {};
    if (!BI.venues[key]) {
      const Q = G.q();
      const V = new BI.Venue(BI.course, { trees: Q.trees, crowd: Q.crowd, beams: 1, snow: 1 }).build().upload();
      G.log(`skiskyting venue built in ${V.buildTime} ms: ${JSON.stringify(V.counts)} trees ${V.treeN} fans ${V.fanN}`);
      BI.venues[key] = V;
    }
    if (!BI.R.P) BI.R.init();
    BI.R.setVenue(BI.venues[key]);
    return BI.venues[key];
  };

  const lerp = G.lerp, clamp = G.clamp;
  // the figures: vertices per detail level, the most the rivals may use in a frame, the time all figures may take (ms)
  const FIG_COST = [800, 3080, 6600], FIG_MAX = 24000, FIG_MS = 3;
  const ease = (t) => G.smooth(t);

  const EV = {
    id: 'skiskyting', name: 'SKISKYTING',
    enter(p) {
      p = p || {};
      this.params = p;
      this.set = BI.loadSet();
      if (p.level && BI.LEVELS[p.level]) this.set.level = p.level;
      this.onDone = typeof p.onDone === 'function' ? p.onDone : null;
      this.onExit = typeof p.onExit === 'function' ? p.onExit : null;
      this.st = 'load'; this.loadFrames = 0;
      this.want = p.mode || p.event_mode || 'menu';
      this.buttons = []; this.focus = 0;
      this.gt = 0; this.ts = 1; this.paused = false;
      this.fx = new G.FX();
      this.tv = []; this.toast = null;
      this.ecg = new Float32Array(90); this.ecgT = 0; this.beatGlow = 0;
      this.cam = { eye: [0, 10, 60], at: [0, 0, 0], fov: 50, shot: '', shotT: 0, hd: [1, 0] };
      this.ptr = null; this.keys = {};
      this.flash = 0; this.flashCol = H.GREEN;
      G.wakeLock && G.wakeLock.acquire && G.wakeLock.acquire();
    },
    exit() { if (BI.A.on) BI.A.silence(); G.wakeLock && G.wakeLock.release && G.wakeLock.release(); },
    // ======================================================================== flow
    toMenu() {
      this.st = 'menu'; this.race = null; this.prac = null; this.paused = false; this.ts = 1;
      BI.R.storm = 0; this.stormT = 0;
      const u = G.u;
      this.menuButtons();
      this.cam.shot = 'menu'; this.gt = 0;
      void u;
    },
    menuButtons() {
      const u = G.u, bw = Math.min(330 * u, G.W - 40 * u), bh = (G.H < 560 * u ? 33 : 40) * u, gap = (G.H < 560 * u ? 7 : 9) * u;
      const x = G.W / 2 - bw / 2;
      const list = [
        { label: 'SPRINT 10 KM', primary: true, action: () => this.startRace() },
        { label: T('SKYTEBANE  (TRENING)', 'SHOOTING RANGE  (PRACTICE)'), action: () => this.startPractice() },
        { label: () => T('NIVÅ: ', 'LEVEL: ') + LEVEL_NAME[this.set.level], action: () => { const L = ['lett', 'middels', 'vanskelig']; this.set.level = L[(L.indexOf(this.set.level) + 1) % 3]; BI.saveSet(this.set); } },
        { label: () => T('STYRING: ', 'CONTROLS: ') + (this.set.scheme === 'stav' ? T('STAV (TAKT)', 'POLES (RHYTHM)') : T('SKYV (DRA)', 'PUSH (DRAG)')), action: () => { this.set.scheme = this.set.scheme === 'stav' ? 'drag' : 'stav'; BI.saveSet(this.set); } },
        { label: () => T('HJELPELINJER: ', 'GUIDES: ') + (this.set.aids ? T('PÅ', 'ON') : T('AV', 'OFF')), action: () => { this.set.aids = !this.set.aids; BI.saveSet(this.set); } },
        { label: this.onDone || this.onExit ? T('TILBAKE', 'BACK') : T('KALENDER', 'CALENDAR'), icon: 'back', action: () => this.leave() },
      ];
      const total = list.length * (bh + gap);
      let y = Math.max(G.safe.t + 112 * u, (G.H - total) / 2 + 46 * u);
      if (y + total > G.H - 30 * u) y = Math.max(G.safe.t + 100 * u, G.H - 30 * u - total);
      this.buttons = list.map((b) => { const o = Object.assign({ x, y, w: bw, h: bh }, b); y += bh + gap; return o; });
      this.focus = 0;
    },
    leave() {
      if (this.onDone) { const f = this.onDone; this.onDone = null; f(this.lastResult || null); return; }
      if (this.onExit) { this.onExit(this.lastResult || null); return; }
      if (G.toCalendar) G.toCalendar(); else location.href = '../';
    },
    startRace(seed) {
      const V = this.V;
      const rec = BI.records();
      this.seed = seed || this.params.seed || ((Date.now() / 1000) | 0) % 100000;
      this.race = new BI.Race({ seed: this.seed, level: this.set.level });
      this.ctrl = new BI.SkiCtrl(this.set.scheme, { range: 62 * G.u });
      this.st = 'race'; this.gt = 0; this.ts = 1; this.paused = false;
      this.race.clock = this.race.player.start - 8.5;
      this.tv = []; this.fx.clear(); this.shotsShown = 0; this.lastBeep = 99;
      this.stormT = 0; BI.R.storm = 0;
      this.analysis = null; this.rangeView = null; this.finishT = -1;
      this.hintT = this.set.hints ? 0 : 99;
      this.cam.shot = ''; this.cam.hd = null;
      this.plan = this.makePlan();
      // the surprise in the forest (first race: always)
      const r = G.RNG(this.seed * 7 + 1);
      const L = BI.course.lap;
      const ES = BI.course.elk;
      this.elk = (rec.races === 0 || r() < 0.6) ? { lap: r() < 0.5 ? 2 : 3, s: ES.s, side: ES.side, state: 'wait', t: 0, p: ES.p.slice(), hd: ES.hd.slice() } : null;
      if (this.elk) this.elk.p[1] = V.groundY(this.elk.p[0], this.elk.p[2]);
      void L;
      this.lowerAt(0.3, { tag: 'START', text: T('START NR ', 'BIB ') + this.race.player.bib + '  ·  ' + YOU, nat: 'NOR', right: LEVEL_NAME[this.set.level], sub: this.race.field.length + T(' løpere · 3 runder · liggende og stående skyting', ' racers · 3 laps · prone and standing shooting') }, 6.5);
      this.screenPaint({ title: 'SPRINT 10 KM', right: 'DIREKTE', big: 'START ' + this.race.player.bib, bigSub: 'Neste ut: DU' });
      this.buttons = this.hudButtons();
    },
    startPractice() {
      this.st = 'practice'; this.paused = false; this.ts = 1;
      this.prac = { pos: 'prone', hrSet: 'rolig', series: [], lane: 15 };
      this.newSeries();
      this.buttons = this.hudButtons();
    },
    newSeries() {
      const P = this.prac, r = G.RNG(((Date.now() / 7) | 0) % 1e6);
      const hr = P.hrSet === 'rolig' ? 112 : 176;
      P.R = new BI.Range({ pos: P.pos, hr, wf: P.hrSet === 'rolig' ? 1 : 0.45, rng: r, wind: { mean: +((r() - 0.5) * 4.4).toFixed(1), gust: 0.5 + r() * 0.4 }, setup: 1.6 });
      P.t0 = this.gt; P.done = false;
      this.rangeView = { t0: this.gt, lane: P.lane, stage: P.pos === 'prone' ? 0 : 1, zoom: 1, practice: true };
      this.analysis = null;
      this.buttons = this.hudButtons();
    },
    hudButtons() {
      const u = G.u, s = 42 * u, y = G.safe.t + 8 * u, x = G.W - G.safe.r - s - 8 * u;
      const b = [{ x, y, w: s, h: s, icon: 'pause', round: true, action: () => this.pause(true), hud: true }];
      return b;
    },
    pause(on) {
      if (on === this.paused) return;
      this.paused = on;
      if (on) {
        if (this.ptr) this.pointerCancel();
        BI.A.silence();
        const u = G.u, bw = Math.min(300 * u, G.W - 40 * u), bh = 40 * u, gap = 9 * u, x = G.W / 2 - bw / 2;
        const list = [
          { label: T('FORTSETT', 'RESUME'), primary: true, icon: 'play', action: () => this.pause(false) },
          { label: () => T('KAMERA: ', 'CAMERA: ') + (this.set.cam === 'tv' ? 'TV' : T('BAK', 'CHASE')), action: () => { this.set.cam = this.set.cam === 'tv' ? 'chase' : 'tv'; BI.saveSet(this.set); } },
          { label: T('START PÅ NYTT', 'RESTART'), icon: 'restart', action: () => { this.paused = false; if (this.st === 'practice') this.newSeries(); else this.startRace(); } },
          { label: MENU, icon: 'list', action: () => { this.paused = false; this.toMenu(); } },
        ];
        let y = (G.H - list.length * (bh + gap)) / 2 + 20 * u;
        this.pauseButtons = list.map((b) => { const o = Object.assign({ x, y, w: bw, h: bh }, b); y += bh + gap; return o; });
        this.pfocus = 0;
      }
    },
    onBack() {
      if (this.st === 'menu') { this.leave(); return; }
      if (this.st === 'results') { this.toMenu(); return; }
      if (this.paused) { this.pause(false); return; }
      this.pause(true);
    },
    onHide() { if ((this.st === 'race' || this.st === 'practice') && !this.paused) this.pause(true); },
    onResize() {
      if (this.st === 'menu') this.menuButtons();
      else if (this.st === 'results') this.resultButtons();
      else if (this.st === 'race' || this.st === 'practice') { this.buttons = this.hudButtons(); if (this.paused) { this.paused = false; this.pause(true); } }
    },
    // ======================================================================== TV graphics queue
    lowerAt(delay, o, dur) { this.tv.push({ o, t0: this.gt + delay, dur: dur || 4.5 }); },
    screenPaint(o) { H.paintScreen(BI.R.screenCtx, o); BI.R.updateScreen(); },
    // ======================================================================== the director's plan for a lap
    makePlan() {
      const C = BI.course, L = C.lap, plan = [];
      let s = 0, k = 0;
      const V = this.V;
      while (s < L.len) {
        const len = 34;
        let g = 0, cmax = 0, n = 0;
        for (let q = s; q < Math.min(L.len, s + len); q += 2) { const p = L.at(q); g += p.grade; cmax = Math.max(cmax, Math.abs(p.curv)); n++; }
        g /= Math.max(1, n);
        let type;
        const fans = V.fanSpots.some((f) => s + len > f.s0 && s < f.s1);
        if (s < 22) type = 'chase';
        else if (fans) type = 'side';
        else if (g > 0.035) type = k % 2 ? 'chase' : 'front';
        else if (g < -0.025) type = cmax > 0.03 ? 'post' : 'heli';
        else type = k % 2 ? 'side' : 'chase';
        const sm = Math.min(L.len - 1, s + len * 0.6), p = L.at(sm), cs = Math.sign(L.at(sm).curv) || 1;
        // fixed corner cameras stand on the inside of the bend, on the trail's edge (no trees there)
        const post = [p.x - p.hz * cs * 3.4, p.y + 2.6, p.z + p.hx * cs * 3.4];
        // the side camera stays on the trail side away from the fans (they stand in the snow on the other side)
        const fan = V.fanSpots.find((f) => s + len > f.s0 && s < f.s1);
        plan.push({ s0: s, s1: s + len, type, post, side: fan ? -fan.side : k % 2 ? 1 : -1 });
        s += len; k++;
      }
      return plan;
    },
    // ======================================================================== update
    update(dt) {
      if (this.st === 'load') {
        if (++this.loadFrames >= 2) {
          this.V = BI.getVenue();
          this.st = 'menu';
          if (this.want === 'sprint') this.startRace(); else if (this.want === 'range') this.startPractice(); else this.toMenu();
        }
        return;
      }
      const R3 = BI.R;
      if (this.paused) { R3.t += 0; return; }
      const dtG = dt * this.ts;
      this.gt += dtG;
      R3.t += dtG;
      this.fx.update(dtG);
      this.flash = Math.max(0, this.flash - dt * 3);
      this.beatGlow = Math.max(0, this.beatGlow - dt * 6);
      if (this.st === 'race') this.updateRace(dt, dtG);
      else if (this.st === 'practice') this.updatePractice(dt, dtG);
      else if (this.st === 'results') { this.cheer = Math.max(0.1, (this.cheer || 0) - dt * 0.2); }
      // the aurora storm (earned) eases in
      R3.storm = G.damp(R3.storm, this.stormT || 0, 0.35, dt);
      R3.cheer = G.damp(R3.cheer, this.cheer || 0, 3, dt);
      this.audioUpdate(dt);
    },
    // ---------- the race ----------
    updateRace(dt, dtG) {
      const race = this.race, P = race.player, C = this.ctrl;
      if (this.dev && this.dev.auto) this.autoplay(dtG);
      this.keyInput(dtG);
      // countdown beeps
      if (P.state === 'pre') {
        const left = P.start - race.clock;
        const n = Math.ceil(left);
        if (n !== this.lastBeep && n <= 5 && n >= 1) { BI.A.beep(880); this.lastBeep = n; }
      }
      const wasPre = P.state === 'pre';
      if (P.state === 'ski') {
        const g = race.playerGeom();
        C.update(this.gt, dtG, P.body.v, g.grade);
        race.step(dtG, C);
      } else race.step(dtG, null);
      if (wasPre && P.state === 'ski') { BI.A.beep(1320, true); this.cheer = 0.8; G.vibrate(30); }
      // strokes -> sound, haptics, the cue flash, breath
      for (const e of C.events) {
        const side = (C.strokes % 2) ? 1 : -1;
        BI.A.stroke(e.q, side, P.body.e, e.attack);
        if (e.attack) {
          this.flash = 1; this.flashCol = e.q > 0.8 ? H.GREEN : e.q > 0.45 ? H.AMBER : H.RED;
          if (e.q > 0.8) G.vibrate(8);
          BI.A.breath(0.05 + 0.06 * clamp((P.body.hr - 60) / 120, 0, 1), 1, true);
          this.vapor();
        }
      }
      C.events.length = 0;
      // events from the race
      for (const e of race.events) this.raceEvent(e);
      race.events.length = 0;
      // the range in first person
      if (race.range) this.updateRangeView(dtG, race.range, false);
      // rivals' shots on the range (heard when you are in the stadium)
      this.rivalShots();
      // spray when flying downhill in the tuck
      if (P.state === 'ski' && P.body.v > 8 && P.body.tuck > 0.5 && Math.random() < dtG * 20) {
        const g = race.playerGeom();
        this.fx.spray([g.x, g.y + 0.05, g.z], [-g.hx * 0.6, 0.4, -g.hz * 0.6], 2.5, 2, 0.6, { size: 0.07, bright: 0.35 });
      }
      // crowd: near the fan groups and in the stadium
      const g = P.state === 'ski' ? race.playerGeom() : null;
      if (g) {
        let near = 0;
        for (const f of this.V.fanSpots) near += Math.exp(-Math.hypot(g.x - f.p[0], g.z - f.p[2]) / 28);
        if (this.V.inStadium(g.x, g.z, 5)) near += 0.55;
        this.crowdNear = clamp(near, 0, 1);
        const att = C.mode === 'attack' ? 0.35 : 0;
        this.cheer = G.damp(this.cheer || 0, clamp(near * (0.4 + att), 0, 1), 1.5, dtG);
      } else this.cheer = G.damp(this.cheer || 0, 0.25, 0.8, dtG);
      // the elk
      if (this.elk) this.elkUpdate(dtG);
      // finish: slow motion, then the board
      if (this.finishT >= 0) {
        this.finishT += dt;
        this.ts = this.finishT < 1.6 ? 0.3 : Math.min(1, this.ts + dt * 0.8);
        if (this.finishT > 6.2) this.toResults();
      }
      // first-race hint fades
      if (P.state === 'ski') this.hintT += dt;
      // ECG
      this.ecgStep(dt, P.state === 'mat' && race.range ? race.range : null, P.body.hr);
    },
    raceEvent(e) {
      const race = this.race, P = race.player;
      switch (e.type) {
        case 'split': {
          const tag = e.id === 'fin' ? T('MÅL', 'FINISH') : e.id[0] === 's' ? T('ETTER SKYTING', 'AFTER THE RANGE') : T('MELLOMTID', 'SPLIT TIME');
          if (e.id === 'fin') break;
          const leader = e.leader && e.rank > 1 ? T('Leder: ', 'Leader: ') + e.leader.name + ' (' + e.leader.nat + ')' : e.of > 1 ? T('Beste tid så langt!', 'Fastest so far!') : T('Første mann gjennom', 'First one through');
          this.lowerAt(e.id[0] === 's' ? 2.2 : 0, { tag, text: G.ord(e.rank) + '  ' + YOU + '  ·  ' + splitName(e), nat: 'NOR', right: e.rank === 1 ? BI.fmtTime(e.time) : BI.fmtBehind(e.behind), rightCol: e.rank === 1 ? H.GREEN : H.GOLD, sub: leader + (e.id[0] === 's' ? T('  ·  skyting ', '  ·  shooting ') + e.misses.slice(0, e.id === 's1' ? 1 : 2).join('+') : ''), accent: e.rank === 1 ? H.GREEN : H.ICE }, 4.8);
          // the big screen follows the race
          const b = race.board(e.id).slice(0, 6);
          this.screenPaint({ title: e.name, right: 'DIREKTE', rows: b });
          break;
        }
        case 'lap': if (e.lap === 3) this.lowerAt(0.5, { tag: T('SISTE RUNDE', 'LAST LAP'), text: T('Siste runde! Tøm tanken på oppløpet', 'Last lap! Empty the tank on the home stretch'), accent: H.GOLD }, 3.5); break;
        case 'rangeIn': BI.A.chime(); break;
        case 'mat': {
          this.rangeView = { t0: this.gt, lane: e.lane, stage: e.stage, zoom: 0 };
          this.lowerAt(0.6, { tag: e.stage ? STANDING : PRONE, text: T('SKYTEBANE · SKIVE ', 'SHOOTING RANGE · LANE ') + e.lane, right: Math.round(e.hr) + ' bpm', rightCol: e.hr > 175 ? H.RED : e.hr > 160 ? '#ffb347' : H.GREEN, sub: e.hr > 172 ? T('Høy puls inn på standplass — ta deg tid?', 'High pulse coming onto the range — take your time?') : e.hr < 150 ? T('Rolig inn på matta', 'Calm onto the mat') : '' }, 3.6);
          this.cheer = 0.55;
          break;
        }
        case 'stageDone': {
          const R = race.range;
          // the replay: the first miss (else the last shot) again through the sight, in slow motion
          const RV = this.rangeView;
          if (RV && RV.rec && R.shots.length) {
            const i = Math.max(0, R.shots.findIndex((q) => !q.hit)), sh = R.shots[i >= 0 && !R.shots[i].hit ? i : R.shots.length - 1];
            RV.replay = { shot: sh, t0: sh.t - 1.05, t1: sh.t + 0.35, start: this.gt + 0.35, speed: 0.5 };
          }
          this.analysis = { R, t0: this.gt, stage: e.stage, misses: e.misses };
          const clean = e.misses === 0;
          if (clean) {
            this.cheer = 1; BI.A.roar(1);
            if (e.stage === 1) {
              this.stormT = 1;
              this.lowerAt(1.0, { tag: T('FEILFRI!', 'CLEAN!'), text: T('Fem av fem stående — og himmelen svarer', 'Five for five standing — and the sky answers'), accent: H.GREEN, right: '5/5', rightCol: H.GREEN, sub: T('Nordlyset blusser opp over stadion', 'The northern lights flare up over the stadium') }, 6);
              this.screenPaint({ title: 'STÅENDE', right: 'FEILFRI', big: '5 / 5', bigCol: H.GREEN, bigSub: 'DU · NOR' });
            } else this.screenPaint({ title: 'LIGGENDE', right: 'FEILFRI', big: '5 / 5', bigCol: H.GREEN, bigSub: 'DU · NOR' });
          } else {
            this.lowerAt(1.0, { tag: T('STRAFFERUNDE', 'PENALTY LOOP'), text: T(e.misses + ' bom — ' + e.misses + ' × 150 m strafferunde', e.misses + (e.misses > 1 ? ' misses — ' : ' miss — ') + e.misses + ' × 150 m penalty loop'), accent: H.RED, right: (5 - e.misses) + '/5', rightCol: H.RED }, 4.2);
            this.screenPaint({ title: e.stage ? 'STÅENDE' : 'LIGGENDE', right: 'DU · NOR', big: (5 - e.misses) + ' / 5', bigCol: '#ff8a7a', bigSub: e.misses + ' strafferund' + (e.misses > 1 ? 'er' : 'e') });
          }
          break;
        }
        case 'loop': if (e.n === 1 || e.n === e.of) this.lowerAt(0, { tag: T('STRAFFERUNDE', 'PENALTY LOOP'), text: T('Strafferunde ' + e.n + ' av ' + e.of, 'Penalty loop ' + e.n + ' of ' + e.of), accent: H.RED }, 2.6); break;
        case 'finish': {
          this.finishT = 0;
          BI.A.roar(1.2); this.cheer = 1; G.vibrate([40, 60, 40]);
          for (let i = 0; i < 3; i++) this.fx.flashes([[-20 + i * 20, 3, 34]], 12);
          const res = race.results(), me = res.find((r) => r.A.player);
          this.final = { res, me };
          this.lowerAt(0.4, { tag: T('MÅL', 'FINISH'), text: G.ord(me.rank) + '  ' + YOU + '  ·  ' + BI.fmtTime(P.total), nat: 'NOR', right: me.rank === 1 ? T('VINNER!', 'WINNER!') : BI.fmtBehind(me.behind), rightCol: me.rank === 1 ? H.GREEN : H.GOLD, sub: T('Skyting ', 'Shooting ') + P.misses.join('+') + '  ·  ' + (10 - P.misses[0] - P.misses[1]) + T('/10 treff', '/10 hits'), accent: me.rank <= 3 ? H.GOLD : H.ICE }, 5.5);
          this.screenPaint({ title: 'MÅL', right: 'RESULTATER', rows: res.slice(0, 6) });
          break;
        }
        default: break;
      }
    },
    // ---------- the range seen by the player (race or practice) ----------
    updateRangeView(dtG, R, practice) {
      const RV = this.rangeView;
      if (!RV) return;
      // shots: sound, flaps, crowd, haptics
      for (const e of R.events) {
        if (e.type === 'shot') {
          const s = e.shot;
          BI.A.shot({ own: true, gain: 1 });
          G.vibrate(22);
          this.recoilKick = 1;
          if (s.hit) { BI.A.clank({ delay: 0.3 }); this.later(0.45, () => { this.cheer = Math.min(1, (this.cheer || 0) + 0.35); BI.A.cheer(0.6 + 0.1 * R.shots.filter((q) => q.hit).length); }); }
          else {
            BI.A.thump({ delay: 0.3 });
            this.later(0.45, () => BI.A.sigh(0.9));
            // a puff of snow in the berm behind the plate
            const tx = BI.laneX(RV.lane) + (s.i - 2) * BI.TGT.spacing / 1000 + s.x / 1000 * 1.6;
            this.later(0.16, () => this.fx.spray([tx, 0.82 - s.y / 1000 - 0.1, BI.TARGET_Z - 1.4], [0, 0.8, 0.3], 1.6, 14, 1.2, { size: 0.05, bright: 0.5 }));
          }
          RV.lastShot = this.gt;
        } else if (e.type === 'beat') { const k = clamp((R.hr - 70) / 110, 0.1, 1); BI.A.heart(0.35 + k * 0.65 * (R.holding ? 1.2 : 0.8)); this.beatGlow = 1; }
        else if (e.type === 'starve') { this.toastAt(T('Du må puste!', 'You have to breathe!'), H.RED); BI.A.breath(0.12, 1, false); }
        else if (e.type === 'cancel') { BI.A.breath(0.08, 0.6, true); }
      }
      R.events.length = 0;
      // record the sight for the replay
      if (!R.done && R.t > R.setup - 0.6) { (RV.rec = RV.rec || []).push([R.t, R.target, R.view[0], R.view[1]]); if (RV.rec.length > 9000) RV.rec.shift(); }
      // breathing you can hear, in step with the sway
      if (!R.holding && !R.done) {
        const ph = R.breathPh % TAU;
        if (RV.lastPh != null) {
          if (RV.lastPh > ph) BI.A.breath(0.035 + 0.05 * R.hrn, R.hrn, false);
        }
        RV.lastPh = ph;
      }
      // zoom into the sight when the shooter is in position; back out when done
      const tIn = R.t - (R.setup - 1.45);
      if (!R.done) RV.zoom = clamp(tIn / 1.35, 0, 1);
      else {
        if (RV.doneGt == null) RV.doneGt = this.gt;
        const out = RV.replay ? RV.replay.start + (RV.replay.t1 - RV.replay.t0) / RV.replay.speed : RV.doneGt + 0.95;
        RV.zoom = clamp(1 - (this.gt - out) / 0.7, 0, 1);
      }
      if (practice && R.done && !this.analysis) { this.analysis = { R, t0: this.gt, stage: RV.stage, misses: R.shots.filter((s) => !s.hit).length, practice: true }; this.prac.series.push(R.shots.filter((s) => s.hit).length); this.buttons = this.hudButtons().concat(this.practiceButtons()); }
    },
    later(dt, fn) { (this.timers = this.timers || []).push({ t: this.gt + dt, fn }); },
    runTimers() { if (!this.timers) return; const now = this.gt; const due = this.timers.filter((q) => q.t <= now); this.timers = this.timers.filter((q) => q.t > now); for (const q of due) q.fn(); },
    toastAt(text, col) { this.toast = { text, col, t0: this.gt }; },
    updatePractice(dt, dtG) {
      const P = this.prac, R = P.R;
      this.keyInput(dtG);
      if (this.dev && this.dev.auto) this.autoplay(dtG);
      R.step(dtG);
      this.updateRangeView(dtG, R, true);
      this.ecgStep(dt, R, R.hr);
      this.cheer = G.damp(this.cheer || 0, 0.2, 1, dt);
      this.crowdNear = 0.4;
    },
    practiceButtons() {
      const u = G.u, bw = Math.min(200 * u, (G.W - 50 * u) / 2), bh = 38 * u, gap = 8 * u;
      const y0 = G.H - G.safe.b - 12 * u - bh * 2 - gap;
      const x0 = G.W / 2 - bw - gap / 2, x1 = G.W / 2 + gap / 2;
      return [
        { x: x0, y: y0, w: bw, h: bh, label: T('NY SERIE', 'NEW SERIES'), primary: true, action: () => this.newSeries() },
        { x: x1, y: y0, w: bw, h: bh, label: () => (this.prac.pos === 'prone' ? PRONE : STANDING), action: () => { this.prac.pos = this.prac.pos === 'prone' ? 'standing' : 'prone'; this.newSeries(); } },
        { x: x0, y: y0 + bh + gap, w: bw, h: bh, label: () => T('PULS: ', 'PULSE: ') + (this.prac.hrSet === 'rolig' ? T('ROLIG', 'CALM') : T('HØY', 'HIGH')), action: () => { this.prac.hrSet = this.prac.hrSet === 'rolig' ? 'hoy' : 'rolig'; this.newSeries(); } },
        { x: x1, y: y0 + bh + gap, w: bw, h: bh, label: MENU, icon: 'list', action: () => this.toMenu() },
      ];
    },
    ecgStep(dt, R, hr) {
      // a scrolling ECG: a spike at each beat (from the range model, or at the heart rate while skiing)
      this.ecgT += dt;
      const iv = 60 / Math.max(40, hr);
      this.ecgPh = (this.ecgPh || 0) + dt / iv;
      if (this.ecgPh >= 1 && !R) { this.ecgPh -= 1; this.beatGlow = 1; }
      if (R) this.ecgPh = (R.t - R.lastBeat) / iv;
      const ph = this.ecgPh % 1, k = ph * iv;
      const v = k < 0.04 ? -0.15 : k < 0.08 ? 1 : k < 0.12 ? -0.35 : k < 0.3 ? Math.sin((k - 0.12) / 0.18 * Math.PI) * 0.18 : 0;
      if (this.ecgT > 1 / 40) { this.ecgT = 0; this.ecg.copyWithin(0, 1); this.ecg[this.ecg.length - 1] = v; }
    },
    vapor() {
      const g = this.race.playerGeom();
      for (let i = 0; i < 3; i++) this.fx.add([g.x + g.hx * 0.45, g.y + 1.55, g.z + g.hz * 0.45], [g.hx * 0.6 + (Math.random() - 0.5) * 0.3, 0.25, g.hz * 0.6 + (Math.random() - 0.5) * 0.3], { life: 0.9 + Math.random() * 0.4, size: 0.35, bright: 0.12, c: [0.9, 0.94, 1], kind: 2, drag: 2.5, g: -0.2, grow: 0.5 });
    },
    // rivals' shots: you hear the lanes around you (and from the trail when you pass the stadium)
    rivalShots() {
      const race = this.race, t1 = race.clock, t0 = this.lastClock == null ? t1 : this.lastClock;
      this.lastClock = t1;
      if (t1 <= t0) return;
      const P = race.player;
      const meX = P.state === 'mat' ? BI.laneX(P.lanes[race.rangeStage]) : null;
      const g = P.state === 'ski' ? race.playerGeom() : null;
      if (!meX && !(g && this.V.inStadium(g.x, g.z, 40))) return;
      for (const A of race.field) {
        if (A.player || !A.ranges) continue;
        for (const rr of A.ranges) {
          if (rr.t1 < t0 || rr.t0 > t1) continue;
          const lx = BI.laneX(rr.lane);
          for (const s of rr.shots) {
            if (s.t > t0 && s.t <= t1) {
              const dx = meX != null ? lx - meX : lx - (g ? g.x : 0);
              const dist = meX != null ? Math.abs(dx) : Math.hypot(dx, g ? g.z - 2 : 10);
              const gain = clamp(1.6 / (1 + dist * 0.12), 0.04, 0.8);
              const pan = clamp(dx / 10, -0.9, 0.9);
              BI.A.shot({ gain, pan });
              if (s.hit) BI.A.clank({ delay: 0.3, gain: gain * 0.7, pan }); else BI.A.thump({ delay: 0.3, gain: gain * 0.6, pan });
              if (meX == null && Math.random() < 0.5) { if (s.hit) BI.A.cheer(0.25); }
            }
          }
        }
      }
    },
    elkUpdate(dtG) {
      const E = this.elk, race = this.race, P = race.player;
      E.t += dtG;
      if (E.state === 'wait') {
        if (P.state === 'ski') {
          const leg = race.legNow;
          if (leg.kind === 'lap' && leg.lap === E.lap) {
            const s = race.playerGeom().s;
            if (s > E.s - 46 && s < E.s - 10) { E.state = 'show'; E.t = 0; BI.A.grunt(E.side * 0.6); this.lowerAt(0.4, { tag: T('DIREKTE', 'LIVE'), text: T('ELG VED LØYPA', 'MOOSE BY THE TRAIL'), right: T('PUBLIKUMSREKORD?', 'RECORD CROWD?'), rightCol: H.GOLD, sub: T('Den har stått og fulgt rennet fra skogkanten hele kvelden', 'It has watched the race from the forest edge all evening') }, 4.5); const rec = BI.records(); rec.elk++; BI.saveRecords(rec); }
          }
        }
      } else if (E.state === 'show') {
        const s = P.state === 'ski' ? race.playerGeom().s : 1e9;
        E.look = Math.sin(E.t * 0.8) * 0.25 + (s < E.s ? -0.6 : 0.5) * E.side;
        if (s > E.s + 14 || race.legNow.kind !== 'lap') { E.state = 'leave'; E.t = 0; }
      } else if (E.state === 'leave') {
        // walks off into the forest
        const k = dtG * 1.1;
        E.p[0] += -E.hd[1] * E.side * k; E.p[2] += E.hd[0] * E.side * k;
        E.p[1] = this.V.groundY(E.p[0], E.p[2]);
        if (E.t > 9) E.state = 'gone';
      }
    },
    // ---------- autoplay (tests and captures): bots drive the controls ----------
    autoplay(dtG) {
      const D = this.dev;
      if (this.st === 'practice') {
        const R = this.prac.R;
        if (!D.shooter || D.shooterR !== R) { D.shooter = new BI.ShootBot(D.shoot || 'good', G.RNG(5), 0.5); D.shooterR = R; }
        this.botShoot(R, dtG);
        return;
      }
      const race = this.race, P = race.player;
      if (P.state === 'ski' && !D.noSki) {
        if (!D.skibot) D.skibot = new BI.SkiBot(D.ski || 'good', G.RNG(9));
        const g = race.playerGeom(), lg = g.leg, L = race.LEN;
        const toStop = lg.kind === 'in' ? lg.real - P.sr : lg.kind === 'lap' && lg.lap < 3 ? lg.real - P.sr + L.in : lg.kind === 'finish' ? lg.real - P.sr : lg.kind === 'lap' ? lg.real - P.sr + L.finish : 1e9;
        const fin = lg.kind === 'finish' || (lg.kind === 'lap' && lg.lap === 3);
        D.skibot.act(this.gt, dtG, this.ctrl, P.body, { grade: g.grade, ahead: g.ahead, toStop, finish: fin, last: fin });
      } else if (P.state === 'mat' && race.range && !D.noShoot) {
        const R = race.range;
        if (!D.shooter || D.shooterR !== R) { D.shooter = new BI.ShootBot(D.shoot || 'good', G.RNG(3 + race.rangeStage), 0.5); D.shooterR = R; }
        this.botShoot(R, dtG);
      }
    },
    botShoot(R, dtG) {
      const D = this.dev;
      // forced misses for the capture tool: aim 45 mm off for the listed shots
      const want = D.miss && D.miss.indexOf(R.target + (R.prone ? 0 : 5)) >= 0;
      if (want && R.holding) R.aim[0] += (45 + R.rHit - R.aim[0]) * Math.min(1, dtG * 20);
      if (want && R.holding && R.holdT > 0.6) { R.fire(0, 0); return; }
      D.shooter.act(dtG, R);
    },
    // ======================================================================== input
    hitButtons(list, ptr) { const b = (list || []).find((q) => !q.hidden && UI.inRect(q, ptr.x, ptr.y)); return b || null; },
    onPointerDown(ptr) {
      G.maybeFullscreen && G.maybeFullscreen();
      if (this.st === 'load') return;
      const list = this.paused ? this.pauseButtons : this.buttons;
      const b = this.hitButtons(list, ptr);
      if (b) { ptr.btn = b; this.pressedBtn = b; return; }
      if (this.paused) return;
      if (this.st === 'race' || this.st === 'practice') {
        if (this.ptr && this.ptr.id !== ptr.id) {
          // a second finger while holding the breath = lower the rifle
          const R = this.curRange();
          if (R && R.holding) { R.cancel(); this.ptr.cancelled = true; }
          return;
        }
        this.ptr = { id: ptr.id, x: ptr.x, y: ptr.y, hist: [[performance.now(), ptr.x, ptr.y]] };
        this.fingerDown(ptr.x, ptr.y);
      }
    },
    onPointerMove(ptr) {
      if (!this.ptr || this.ptr.id !== ptr.id) return;
      const dx = ptr.x - this.ptr.x, dy = ptr.y - this.ptr.y;
      this.ptr.x = ptr.x; this.ptr.y = ptr.y;
      const h = this.ptr.hist; h.push([performance.now(), ptr.x, ptr.y]); if (h.length > 30) h.shift();
      this.fingerMove(dx, dy, ptr.y);
    },
    onPointerUp(ptr, cancel) {
      if (ptr.btn) {
        const b = ptr.btn; this.pressedBtn = null;
        if (!cancel && UI.inRect({ x: b.x - 12, y: b.y - 12, w: b.w + 24, h: b.h + 24 }, ptr.x, ptr.y)) { G.audio.sfx && G.audio.sfx(b.sfx || 'select'); b.action(); }
        return;
      }
      if (!this.ptr || this.ptr.id !== ptr.id) return;
      const P = this.ptr; this.ptr = null;
      this.fingerUp(cancel || P.cancelled, P);
    },
    pointerCancel() { if (this.ptr) { const P = this.ptr; this.ptr = null; this.fingerUp(true, P); } },
    curRange() { return this.st === 'practice' ? this.prac && this.prac.R : this.race && this.race.range; },
    inSight() { const R = this.curRange(); return !!(R && this.rangeView && R.t >= R.setup - 0.4 && !R.done); },
    // during a replay the input does nothing
    fingerDown(x, y) {
      const R = this.curRange();
      if (R && this.rangeView) { if (R.ready || R.t > R.setup - 0.4) { R.hold(true); this.sightGrab = true; } return; }
      if (this.race && this.race.player.state === 'ski') this.ctrl.press(this.gt, y);
      else if (this.race && this.race.player.state === 'pre') this.ctrl.press(this.gt, y);
      this.hintSeen = true;
    },
    fingerMove(dx, dy, y) {
      const R = this.curRange();
      if (R && this.rangeView) { if (R.holding) { const k = this.sightGain(); R.drag(dx * k, dy * k); } return; }
      if (this.race) this.ctrl.move(this.gt, y);
    },
    fingerUp(cancel, P) {
      const R = this.curRange();
      if (R && this.rangeView) {
        if (!R.holding) return;
        if (cancel) { R.cancel(); return; }
        // a quick swipe down = lower the rifle (no shot); else fire with the finger's speed at the lift
        const h = P.hist, now = performance.now();
        const old = h.find((q) => q[0] >= now - 230) || h[0];
        const sw = (P.y - old[2]) / Math.max(0.03, (now - old[0]) / 1000);
        if (P.y - old[2] > 34 * G.u && sw > 380) { R.cancel(); return; }
        const a = h.filter((q) => q[0] >= now - 140 && q[0] <= now - 30);
        let vx = 0, vy = 0;
        if (a.length >= 2) { const q0 = a[0], q1 = a[a.length - 1], dt = Math.max(0.02, (q1[0] - q0[0]) / 1000); vx = (q1[1] - q0[1]) / dt; vy = (q1[2] - q0[2]) / dt; }
        const k = this.sightGain();
        R.fire(vx * k, vy * k);
        return;
      }
      if (this.race) this.ctrl.release(this.gt);
    },
    // finger px -> mm at the target (the sight scale with a 0.55 gain: fine control)
    sightGain() { return 0.55 / this.pxPerMm(); },
    pxPerMm() { return (0.105 * Math.min(G.W, G.H)) / (2 * BI.TGT.rBlack); },
    onKey(code, down) {
      const fingerKeys = { Space: 1, Enter: 1, NumpadEnter: 1, ArrowUp: 0, KeyW: 0, GpA: 1 };
      if (this.st === 'menu' || this.st === 'results' || this.paused) {
        if (!down) return;
        if (code === 'Escape' || code === 'KeyP' || code === 'GpB' || code === 'GpStart') { if (this.paused) this.pause(false); else if (this.st === 'results') this.toMenu(); else this.leave(); return; }
        const list = this.paused ? this.pauseButtons : this.buttons;
        const key = this.paused ? 'pfocus' : 'focus';
        const vis = list.filter((b) => !b.hidden && !b.hud);
        let i = Math.max(0, vis.indexOf(list[this[key]]));
        if (code === 'ArrowDown' || code === 'ArrowRight' || code === 'Tab') { i = (i + 1) % vis.length; this[key] = list.indexOf(vis[i]); }
        else if (code === 'ArrowUp' || code === 'ArrowLeft') { i = (i - 1 + vis.length) % vis.length; this[key] = list.indexOf(vis[i]); }
        else if (code === 'Enter' || code === 'Space' || code === 'GpA' || code === 'NumpadEnter') { const b = vis[i]; if (b) b.action(); }
        return;
      }
      if (code === 'Escape' || code === 'KeyP' || code === 'GpStart') { if (down) this.pause(true); return; }
      if (code in fingerKeys) {
        if (down && !this.keyFinger) { this.keyFinger = true; this.fingerDown(G.W / 2, G.H / 2); }
        else if (!down && this.keyFinger) { this.keyFinger = false; this.fingerUp(false, { hist: [[performance.now(), 0, 0]], y: 0 }); }
        return;
      }
      if (code === 'ArrowDown' && down && this.inSight()) { const R = this.curRange(); if (R.holding) { R.cancel(); this.keyFinger = false; } }
      if (code === 'KeyC' && down) { this.set.cam = this.set.cam === 'tv' ? 'chase' : 'tv'; BI.saveSet(this.set); }
    },
    keyInput(dtG) {
      // arrow keys / the left stick move the aim while the breath is held
      const R = this.curRange();
      if (!R || !R.holding) return;
      const I = G.input, k = 90 * dtG;
      let dx = 0, dy = 0;
      if (I.keys.has('ArrowLeft') || I.keys.has('KeyA')) dx -= k;
      if (I.keys.has('ArrowRight') || I.keys.has('KeyD')) dx += k;
      if (I.keys.has('KeyS')) dy += k;
      if (I.keys.has('KeyW')) dy -= k;
      if (I.pad && I.pad.active) { dx += I.pad.x * k * 1.4; dy += I.pad.y * k * 1.4; }
      if (dx || dy) R.drag(dx, dy);
    },
    // ======================================================================== results
    toResults() {
      const race = this.race, P = race.player;
      this.st = 'results'; this.ts = 1; this.finishT = -1;
      const res = this.final ? this.final.res : race.results(), me = res.find((r) => r.A.player);
      const hits = 10 - P.misses[0] - P.misses[1];
      const rec = BI.records(), lv = this.set.level;
      rec.races++; rec.shots += 10; rec.hits += hits; rec.prone[0] += 5 - P.misses[0]; rec.prone[1] += 5; rec.stand[0] += 5 - P.misses[1]; rec.stand[1] += 5;
      if (P.misses[0] === 0) rec.clean++; if (P.misses[1] === 0) rec.clean++;
      if (P.misses[1] === 0) rec.storm++;
      if (me.rank === 1) rec.wins++;
      const newBest = !rec.best[lv] || P.total < rec.best[lv];
      if (newBest) rec.best[lv] = P.total;
      if (!rec.bestRank[lv] || me.rank < rec.bestRank[lv]) rec.bestRank[lv] = me.rank;
      BI.saveRecords(rec);
      this.resultInfo = { res, me, hits, newBest, rec, courseRank: this.courseRank(res) };
      this.lastResult = { event: 'skiskyting', mode: 'sprint', level: lv, rank: me.rank, of: res.length, time: P.total, misses: P.misses.slice(), hits, shootPct: hits * 10, rangeT: P.rangeT.slice(), seed: this.seed, newBest };
      EV.lastResult = this.lastResult;
      this.resultButtons();
      this.cam.shot = '';
    },
    courseRank(res) {
      // ski time without the range and the penalty loops (a TV favourite: "løpstid")
      const loopT = (A) => (A.misses[0] + A.misses[1]) * 24;
      const rows = res.map((r) => ({ A: r.A, t: r.time - (r.A.rangeT ? r.A.rangeT[0] + r.A.rangeT[1] : 0) - loopT(r.A) }));
      rows.sort((a, b) => a.t - b.t);
      return 1 + rows.findIndex((r) => r.A.player);
    },
    resultButtons() {
      const u = G.u, bw = Math.min(210 * u, (G.W - 50 * u) / 2), bh = 40 * u, gap = 10 * u;
      const y = G.H - G.safe.b - bh - 12 * u;
      this.buttons = [
        { x: G.W / 2 - bw - gap / 2, y, w: bw, h: bh, label: T('NYTT RENN', 'NEW RACE'), primary: true, icon: 'restart', action: () => this.startRace() },
        { x: G.W / 2 + gap / 2, y, w: bw, h: bh, label: this.onDone ? T('FERDIG', 'DONE') : MENU, icon: 'list', action: () => (this.onDone ? this.leave() : this.toMenu()) },
      ];
      this.focus = 0;
    },
    // ======================================================================== audio per frame
    audioUpdate(dt) {
      if (this.paused) return;
      const st = { mode: 'quiet', crowd: this.crowdNear == null ? 0.3 : this.crowdNear, cheer: this.cheer || 0 };
      if (this.st === 'menu' || this.st === 'results') { st.mode = 'menu'; st.crowd = 0.45; st.wind = 1.5; }
      else if (this.st === 'practice') { st.mode = 'range'; st.wind = this.prac.R.wind; st.hr = this.prac.R.hr; st.crowd = 0.2; }
      else if (this.st === 'race') {
        const P = this.race.player;
        if (P.state === 'ski') { st.mode = 'ski'; st.v = P.body.v; st.tuck = P.body.tuck > 0.5; st.hr = P.body.hr; st.strokeBreath = this.ctrl.mode === 'attack'; }
        else if (P.state === 'mat' || P.state === 'up') { st.mode = 'range'; st.wind = this.race.range ? this.race.range.wind : 0; st.hr = P.body.hr; st.crowd = 0.55; }
        else st.mode = 'quiet';
        if (P.state === 'pre' || P.state === 'done') { st.crowd = 0.6; }
      }
      BI.A.update(st, dt);
      this.runTimers();
    },
    // ======================================================================== the camera
    director(dt) {
      const race = this.race, P = race.player, C = this.cam, V = this.V;
      let want = 'chase', o = null;
      const g = P.state === 'ski' || P.state === 'pre' || P.state === 'done' ? race.playerGeom() : null;
      if (P.state === 'pre') want = 'start';
      else if (this.finishT >= 0 || P.state === 'done') want = 'finish';
      else if (P.state === 'mat' || P.state === 'up' || (this.replayNow() && P.state === 'ski')) want = 'range';
      else {
        const leg = race.legNow;
        if (this.elk && this.elk.state === 'show' && this.elk.t < 3.4) want = 'elk';
        else if (this.set.cam !== 'tv') want = 'chase';
        else if (leg.kind === 'lap') { const s = g.s; o = this.plan.find((q) => s >= q.s0 && s < q.s1); want = o ? o.type : 'chase'; if (leg.lap === 1 && s < 20) want = 'chase'; }
        else if (leg.kind === 'start') want = race.clock - P.start < 2.5 ? 'start' : 'chase';
        else if (leg.kind === 'in') want = 'rangeIn';
        else if (leg.kind === 'loop') want = 'loop';
        else if (leg.kind === 'finish') want = P.sr > leg.real - 70 ? 'finish' : 'chase';
        else want = 'chase';
      }
      const key = want + (o ? ':' + o.s0 : '');
      if (key !== C.key) { C.key = key; C.shot = want; C.shotT = 0; C.cut = true; }
      C.shotT += dt;
      let eye, at, fov = 55, near = 0.25;
      if (g) {
        // a smoothed heading (no jitter in the bends)
        if (!C.hd || C.cut) C.hd = [g.hx, g.hz];
        const k = 1 - Math.exp(-dt * 2.6);
        C.hd[0] += (g.hx - C.hd[0]) * k; C.hd[1] += (g.hz - C.hd[1]) * k;
        const l = Math.hypot(C.hd[0], C.hd[1]) || 1; C.hd[0] /= l; C.hd[1] /= l;
      }
      const hx = C.hd ? C.hd[0] : 1, hz = C.hd ? C.hd[1] : 0, rx = -hz, rz = hx;
      const p = g ? [g.x, g.y, g.z] : [0, 0, 0];
      switch (want) {
        case 'start': {
          // in front of the start, on the range side: the athlete, the start hut and the stands behind
          const k2 = ease(C.shotT / 7);
          eye = [p[0] + hx * (5.5 - k2 * 1.2) + rx * 2.6, p[1] + 1.35, p[2] + hz * (5.5 - k2 * 1.2) + rz * 2.6];
          at = [p[0] - hx * 0.6, p[1] + 1.05, p[2] - hz * 0.6]; fov = 40 - k2 * 5; break;
        }
        case 'chase': eye = [p[0] - hx * 6.5, p[1] + 2.7, p[2] - hz * 6.5]; at = [p[0] + hx * 9, p[1] + 0.8, p[2] + hz * 9]; fov = 58 + Math.min(10, P.body.v * 0.6); break;
        case 'side': { const s = o ? o.side : 1; eye = [p[0] + rx * 4.2 * s - hx * 1.6, p[1] + 1.8, p[2] + rz * 4.2 * s - hz * 1.6]; at = [p[0] + hx * 3 - rx * s * 0.8, p[1] + 1.0, p[2] + hz * 3 - rz * s * 0.8]; fov = 52; break; }
        case 'front': eye = [p[0] + hx * 7.5 + rx * 1.4, p[1] + 2.1, p[2] + hz * 7.5 + rz * 1.4]; at = [p[0] - hx * 1.5, p[1] + 0.95, p[2] - hz * 1.5]; fov = 44; break;
        case 'heli': eye = [p[0] - hx * 11 + rx * 2, p[1] + 13, p[2] - hz * 11 + rz * 2]; at = [p[0] + hx * 16, p[1] - 1.5, p[2] + hz * 16]; fov = 54; break;
        case 'post': { eye = o.post.slice(); at = [p[0], p[1] + 0.9, p[2]]; const d = V3.dist(eye, at); fov = clamp(2 * Math.atan(3.2 / d) * 180 / Math.PI, 16, 52); break; }
        case 'elk': {
          // from the far side of the trail, a little beyond the elk, looking back at the skier coming: the elk big in
          // the foreground in the floodlight
          const E = this.elk, q = BI.course.lap.at(E.s + 10), off = -E.side * 4.4;
          eye = [q.x - q.hz * off, q.y + 1.3, q.z + q.hx * off];
          const k4 = ease(C.shotT / 3.4) * 0.25;
          at = [lerp(E.p[0], p[0], 0.18 + k4), lerp(E.p[1] + 1.5, p[1] + 1, 0.4), lerp(E.p[2], p[2], 0.18 + k4)];
          fov = 50; break;
        }
        case 'rangeIn': eye = [-46, 2.4, 11.5]; at = [p[0] + 4, 0.8, 6]; fov = clamp(2 * Math.atan(5 / Math.max(5, Math.hypot(p[0] + 46, p[2] - 11.5))) * 180 / Math.PI, 18, 50); break;
        case 'loop': { const LC = BI.course.loopC; eye = [LC[0] + 16, 8.5, LC[1] + 17]; at = [lerp(LC[0], p[0], 0.5), 0.5, lerp(LC[1], p[2], 0.5)]; fov = 46; break; }
        case 'finish': {
          // low beyond the line, looking back at the skier coming in; after the line it follows
          const fx = this.finishT >= 0 ? -15 : -17;
          eye = [fx, 0.5, 19.4]; at = [p[0] + 1, p[1] + 0.9, p[2]]; fov = clamp(2 * Math.atan(2.4 / Math.max(2, Math.abs(p[0] - fx))) * 180 / Math.PI, 14, 58);
          if (P.state === 'done' && this.finishT > 1.6) { const k3 = ease((this.finishT - 1.6) / 2); eye = [lerp(fx, p[0] - 3.5, k3), lerp(0.55, 1.6, k3), lerp(20.8, p[2] + 3.2, k3)]; at = [p[0], p[1] + 1.0, p[2]]; fov = lerp(fov, 38, k3); }
          break;
        }
        case 'range': return this.rangeCam(dt);
        default: break;
      }
      // never under the ground
      const gy = V.groundY(eye[0], eye[2]) + 0.6;
      if (eye[1] < gy) eye[1] = gy;
      C.cut = false;
      C.eye = eye; C.at = at; C.fov = G.damp(C.fov || fov, fov, 8, dt);
      return { eye, at, fov: C.fov, near };
    },
    // the range: arrive (wide over the shoulder), the zoom into the sight, first person, back out
    rangeCam(dt) {
      const RV = this.rangeView, R = this.curRange();
      const lane = RV ? RV.lane : 15, lx = BI.laneX(lane), prone = RV ? RV.stage === 0 : true;
      const eyeY = prone ? 0.33 : 1.58, eyeZ = prone ? BI.MAT_Z - 0.55 : BI.MAT_Z - 0.05;
      const fp = [lx - 0.02, eyeY, eyeZ];
      const k = this.pxPerMm();
      const fovS = 2 * Math.atan((G.H / k / 1000) / 2 / 50) * 180 / Math.PI;
      const tgt = (i) => [lx + (G.clamp(i, 0, 4) - 2) * BI.TGT.spacing / 1000, this.V.targetY, BI.TARGET_Z];
      let view = R ? R.view : [0, 0];
      let ti = R ? (R.done ? 4 : R.target) : 2;
      const rp = this.replayNow();
      if (rp) { view = [rp.v[0], rp.v[1]]; ti = rp.i; }
      const T = tgt(ti);
      const aim = [T[0] + view[0] / 1000, T[1] - view[1] / 1000, T[2]];
      // the wide shot: behind and beside the mat, the range beyond
      // the TV camera behind the mat: the shooter, the neighbours, the lit targets far down the range
      const wideEye = [lx + 0.7, prone ? 1.75 : 2.3, BI.MAT_Z + (prone ? 4.4 : 3.6)], wideAt = [lx - 0.1, prone ? 0.2 : 1.0, BI.MAT_Z - 2.5];
      const z = rp ? 1 : RV ? RV.zoom : 1, ze = ease(z);
      const eye = V3.lerp([], wideEye, fp, ze), at = V3.lerp([], wideAt, aim, Math.pow(ze, 0.6));
      // log-interpolated zoom feels like a lens
      const fov = Math.exp(lerp(Math.log(46), Math.log(fovS), Math.pow(ze, 1.6)));
      this.cam.eye = eye; this.cam.at = at; this.cam.fov = fov;
      return { eye, at, fov, near: z > 0.9 ? 3 : 0.25, sight: z };
    },
    // the replay's sample now: { rt (stage time), v (view), i (target) } or null
    replayNow() {
      const RV = this.rangeView;
      if (!RV || !RV.replay || !RV.rec) return null;
      const P = RV.replay, rt = P.t0 + (this.gt - P.start) * P.speed;
      if (this.gt < P.start || rt > P.t1) return null;
      const rec = RV.rec;
      let lo = 0, hi = rec.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rec[m][0] <= rt) lo = m; else hi = m; }
      const a = rec[lo];
      // after the shot: hold the picture at the moment of the release (the impact shows)
      const q = rt > P.shot.t ? rec[Math.max(0, rec.findIndex((e) => e[0] >= P.shot.t) - 1)] || a : a;
      return { rt, v: [q[2], q[3]], i: q[1], shot: P.shot };
    },
    menuCam() {
      // over the range from behind the targets: the lit plates, the mats, the stands; drifting slowly
      // high over the stands: the lit range, the forest and the aurora to the north; drifting slowly
      const t = this.gt * 0.05;
      const eye = [-92 + Math.sin(t) * 6, 11 + Math.sin(t * 0.7) * 1.5, -4 + Math.cos(t) * 12];
      return { eye, at: [0, 2.5, -14 + Math.sin(t * 0.6) * 8], fov: 50 };
    },
    // ======================================================================== render (3D)
    render3d(dt) {
      if (this.st === 'load') { const gl = G.gl3d.gl; gl.clearColor(0.02, 0.03, 0.06, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); return; }
      const R3 = BI.R, D = R3.dyn;
      D.begin(); R3.beginShadows();
      let cam, sight = null;
      if (this.st === 'menu' || (this.st === 'results' && !this.race)) cam = this.menuCam();
      else if (this.st === 'practice') { cam = this.rangeCam(dt); sight = cam.sight; }
      else if (this.st === 'results') cam = this.resultCam();
      else { cam = this.director(dt); if (cam.sight != null) sight = cam.sight; }
      // narrow screens (portrait): widen the vertical field so the horizontal framing survives
      const asp = G.W / G.H;
      if (asp < 1.3 && !(sight > 0.02)) cam = Object.assign({}, cam, { fov: 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.pow(1.3 / asp, 0.72)) * 180 / Math.PI });
      this.drawDynamics(D, cam);
      const o = { dyn: D, parts: this.fx, wind: this.curWind(), snow: 1 };
      if (sight != null && sight > 0.02) {
        const u = this.sightGeom();
        o.sight = { k: clamp((sight - 0.55) / 0.4, 0, 1), cx: u.cx, cy: u.cy, ap: u.ap, ring: u.ring, eye: this.sightEye() };
        o.snow = 1 - sight * 0.7; o.snowSize = 1; o.fogD = lerp(0.0042, 0.0012, clamp(sight, 0, 1));
      }
      R3.frame(cam, o);
      this.lastCam = cam;
    },
    resultCam() {
      const t = this.gt * 0.05;
      return { eye: [Math.sin(t) * 12, 4.2, -4 + Math.cos(t) * 2], at: [Math.sin(t) * 4, 3.4, 30], fov: 52 };
    },
    curWind() { const R = this.curRange(); return R ? R.wind : this.race ? this.race.wind.mean : 1; },
    sightGeom() {
      const m = Math.min(G.W, G.H), k = this.pxPerMm(), rB = BI.TGT.rBlack * k;
      return { cx: G.W / 2, cy: G.H / 2, ap: m * 0.45, ring: [rB * 1.34, rB * 1.34 + Math.max(3, rB * 0.36)] };
    },
    sightEye() {
      // the eye is never quite centred in the rear sight: a small drift with the sway
      const R = this.curRange();
      if (!R) return [0, 0];
      const k = this.pxPerMm() * 0.18;
      return [clamp(R.ou[0] * k, -8, 8), clamp(R.ou[1] * k, -8, 8)];
    },
    // athletes, flags, flaps, elk -> the dynamic buffer; shadows
    drawDynamics(D, cam) {
      const V = this.V, R3 = BI.R, t = this.gt;
      const race = this.race;
      const wind = this.curWind();
      // flags on the range (streaming with the range wind) and the streamers over the targets
      for (let i = 0; i < V.flagPoles.length; i++) {
        const fp = V.flagPoles[i];
        if (V3.dist(fp, cam.eye) > 160) continue;
        D.light(this.lights(fp), 0);
        BI.drawFlag(D, fp, wind, t, 0.9, 0.55, [[0.95, 0.35, 0.1, 0.15], [0.98, 0.98, 0.98, 0.1]], i);
      }
      const focusLane = this.rangeView ? this.rangeView.lane : 15;
      for (let k = Math.max(1, focusLane - 6); k <= Math.min(BI.LANES, focusLane + 6); k++) {
        const x = BI.laneX(k), tp = [x, V.targetY + 0.3, BI.TARGET_Z + 0.02];
        if (V3.dist(tp, cam.eye) > 120 && !this.rangeView) continue;
        D.light(this.lights(tp), 0);
        BI.drawFlag(D, [x + 0.62, V.targetY + 0.42, BI.TARGET_Z + 0.05], wind, t, 0.22, 0.05, [[1, 0.42, 0.12, 0.3]], k);
      }
      // hit flaps: the player's lane and the rivals on the mats now
      const flaps = [];
      const addFlaps = (lane, hits) => { const x = BI.laneX(lane); hits.forEach((h, i) => { if (h) flaps.push([x + (i - 2) * BI.TGT.spacing / 1000, V.targetY, BI.TARGET_Z + 0.012]); }); };
      const myR = this.curRange();
      const rpl = this.replayNow();
      if (myR && this.rangeView) addFlaps(this.rangeView.lane, myR.shots.map((s) => s.hit && (rpl ? rpl.rt : myR.t) - s.t > 0.15));
      if (race) {
        for (const A of race.field) if (!A.player && A.ranges) for (const rr of A.ranges) {
          if (race.clock < rr.t0 || race.clock > rr.t1 + 12) continue;
          addFlaps(rr.lane, rr.shots.map((s) => s.hit && race.clock > s.t + 0.15));
        }
      }
      if (flaps.length) {
        D.light([{ dir: [0, 0.5, 0.86], c: [1.1, 1.08, 1.0] }], 0);
        for (const f of flaps) BI.drawDisc(D, f, BI.TGT.rBlack / 1000 * 1.02, [0.96, 0.97, 0.98, 0.25]);
      }
      // athletes
      if (race) this.drawAthletes(D, cam);
      else if (this.st === 'practice') {
        // you on the mat (seen while zooming)
        const RV = this.rangeView;
        if (RV && RV.zoom < 0.95) {
          const x = BI.laneX(RV.lane), pl = { x, y: 0.03, z: BI.MAT_Z, hx: 0, hz: -1, grade: 0 };
          const J = BI.poseJoints({ mode: this.prac.pos === 'prone' ? 'prone' : 'standing', aim: [0, 0] });
          D.light(this.lights([x, 1, BI.MAT_Z]), 0.3);
          BI.drawSkier(D, J, pl, { suit: BI.NATS.NOR, hat: [0.75, 0.08, 0.12, 0] }, 2);
        }
      }
      // the elk
      if (this.elk && (this.elk.state === 'show' || this.elk.state === 'leave')) {
        const E = this.elk;
        const turn = E.state === 'leave' ? E.side : 0;
        const hx = E.state === 'leave' ? -E.hd[1] * E.side : E.hd[0], hz = E.state === 'leave' ? E.hd[0] * E.side : E.hd[1];
        D.light(this.lights([E.p[0], E.p[1] + 1.8, E.p[2]]), 0.15);
        BI.drawElk(D, { x: E.p[0], y: E.p[1], z: E.p[2], hx, hz }, { t: this.gt, walk: E.state === 'leave' ? 1 : 0, look: E.state === 'show' ? E.look : 0 });
        this.shadowFor([E.p[0], E.p[1], E.p[2]], 2.2, 0.9, 0);
        void turn;
      }
    },
    lights(p) {
      const Ls = this.V.lightAt(p, 3);
      return Ls.map((L) => ({ dir: L.dir, c: [L.col[0] * Math.min(2.4, L.e * 4.2), L.col[1] * Math.min(2.4, L.e * 4.2), L.col[2] * Math.min(2.4, L.e * 4.2)] }));
    },
    shadowFor(p, h, w, grade) {
      const Ls = this.V.lightAt([p[0], p[1] + 1, p[2]], 1);
      if (!Ls.length) return;
      const L = Ls[0];
      let dx = -L.dir[0], dz = -L.dir[2];
      const l = Math.hypot(dx, dz);
      if (l < 0.05) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
      const elev = Math.max(0.25, L.dir[1]);
      const len = clamp(h * Math.sqrt(1 - elev * elev) / elev, 0.5, 2.6);
      BI.R.shadow([p[0], p[1], p[2]], dx, dz, len, w, clamp(L.e * 1.2, 0.12, 0.38), grade);
    },
    drawAthletes(D, cam) {
      const race = this.race, P = race.player, C = BI.course;
      const list = [];
      const tmp = {};
      // the player
      let pg = null;
      if (P.state === 'ski' || P.state === 'pre' || P.state === 'done') {
        pg = race.playerGeom();
        let mode, J;
        const Cc = this.ctrl;
        const climbing = pg.grade > 0.045;
        if (P.state === 'pre') mode = 'glide';
        else if (P.state === 'done') mode = this.finishT > 0.8 ? (this.final && this.final.me.rank <= 3 ? 'cheer' : 'bent') : 'tuck';
        else if (Cc.mode === 'glide') mode = P.body.tuck > 0.5 ? 'tuck' : 'glide';
        else mode = climbing ? 'v1' : 'skate';
        const ph = Cc.mode === 'glide' ? 0.65 : Math.min(1, Cc.phase);
        J = BI.poseJoints({ mode, ph, leg: Cc.strokes % 2 ? 1 : -1, effort: P.body.e, t: this.gt });
        if (this.lastJ && this.lastMode !== mode) this.poseBlend = 0;
        this.poseBlend = Math.min(1, (this.poseBlend == null ? 1 : this.poseBlend) + 0.12);
        if (this.lastJ && this.poseBlend < 1) J = BI.blendJoints(this.lastJ, J, this.poseBlend);
        this.lastJ = J; this.lastMode = mode;
        const roll = clamp(-pg.curv * P.body.v * P.body.v * 0.012, -0.35, 0.35);
        list.push({ me: true, J, pl: { x: pg.x, y: pg.y, z: pg.z, hx: pg.hx, hz: pg.hz, grade: pg.grade, roll }, look: { suit: BI.NATS.NOR, hat: [0.75, 0.08, 0.12, 0], num: P.bib }, bib: P.bib, A: P });
      } else if (P.state === 'mat' || P.state === 'up') {
        const st = race.rangeStage, x = BI.laneX(P.lanes[st]), R = race.range;
        let mode = st === 0 ? 'prone' : 'standing';
        let J = BI.poseJoints({ mode, aim: R ? [R.view[0] / 4000, -R.view[1] / 4000] : [0, 0] });
        const tIn = R ? R.t : 99;
        if (P.state === 'mat' && tIn < 1.6) J = BI.blendJoints(BI.poseJoints({ mode: 'glide' }), J, ease(tIn / 1.6));
        if (P.state === 'up') J = BI.blendJoints(J, BI.poseJoints({ mode: 'glide' }), ease(race.upT / 1.6));
        list.push({ me: true, J, pl: { x, y: 0.03, z: BI.MAT_Z + (st === 0 ? 0.55 : 0), hx: 0, hz: -1, grade: 0 }, look: { suit: BI.NATS.NOR, hat: [0.75, 0.08, 0.12, 0], num: P.bib }, bib: P.bib, A: P });
      }
      // the rivals around the camera
      const eye = cam.eye, fwd = V3.norm([], V3.sub([], cam.at, cam.eye));
      const cands = [];
      for (const A of race.field) {
        if (A.player) continue;
        const s = race.rivalAt(A, race.clock, tmp);
        if (s.state !== 'race') continue;
        let pos, mode, hd = [1, 0], grade = 0, curv = 0, pg2 = null;
        const lg = s.leg >= 0 ? A.legsDef[s.leg] : null;
        if (s.mode === 2 && lg) {
          const rr = A.ranges.find((q) => q.stage === lg.stage);
          if (!rr) continue;
          const x = BI.laneX(rr.lane), prone = lg.stage === 0;
          pos = [x, 0.03, BI.MAT_Z + (prone ? 0.55 : 0)]; hd = [0, -1];
          const since = race.clock - rr.t0, left = rr.t1 - race.clock;
          mode = prone ? 'prone' : 'standing';
          cands.push({ A, pos, hd, mode, blend: since < 1.6 ? ease(since / 1.6) : left < 2 ? ease(left / 2) : 1, grade: 0, curv: 0 });
          continue;
        }
        if (s.leg < 0) { pg2 = C.loop.at(s.sr / C.loop.D); }
        else {
          const lane = lg.stage != null && A.ranges ? (A.ranges.find((q) => q.stage === lg.stage) || {}).lane : null;
          pg2 = race.legInfo(lg, s.sr, lane);
        }
        pos = [pg2.x, pg2.y, pg2.z]; hd = [pg2.hx, pg2.hz]; grade = pg2.grade; curv = pg2.curv;
        mode = s.mode === 1 ? 'tuck' : grade > 0.045 ? 'v1' : 'skate';
        cands.push({ A, pos, hd, mode, v: s.v, grade, curv });
      }
      // nearest first, only what the camera can see
      for (const c of cands) { const d = V3.sub([], c.pos, eye); c.d = V3.len(d); c.front = V3.dot(d, fwd) / Math.max(0.01, c.d); }
      const vis = cands.filter((c) => c.d < 150 && (c.front > 0.2 || c.d < 6)).sort((a, b) => a.d - b.d).slice(0, 14);
      for (const c of vis) {
        // keep clear of the player and each other sideways (visual only)
        let lat = (((c.A.bib * 0.618) % 1) - 0.5) * 2.4;
        if (pg && c.mode !== 'prone' && c.mode !== 'standing') { const dd = Math.hypot(c.pos[0] - pg.x, c.pos[2] - pg.z); if (dd < 5) lat = (lat >= 0 ? 1 : -1) * Math.max(Math.abs(lat), 1.4 * (1 - dd / 6) + 0.6); }
        if (c.mode !== 'prone' && c.mode !== 'standing') { c.pos[0] += -c.hd[1] * lat; c.pos[2] += c.hd[0] * lat; }
        const T = 0.82, ph = ((this.gt + c.A.bib * 0.37) / T) % 1, leg = Math.floor((this.gt + c.A.bib * 0.37) / T) % 2 ? 1 : -1;
        let J;
        if (c.mode === 'prone' || c.mode === 'standing') { J = BI.poseJoints({ mode: c.mode, aim: [0, 0] }); if (c.blend < 1) J = BI.blendJoints(BI.poseJoints({ mode: 'glide' }), J, c.blend); }
        else J = BI.poseJoints({ mode: c.mode, ph, leg, effort: 0.9 });
        const roll = clamp(-c.curv * (c.v || 6) * (c.v || 6) * 0.012, -0.3, 0.3);
        const nat = BI.NATS[c.A.nat] || BI.NATS.NOR;
        // (detail by distance: the full figure only close to the camera)
        list.push({ J, pl: { x: c.pos[0], y: c.pos[1], z: c.pos[2], hx: c.hd[0], hz: c.hd[1], grade: c.grade, roll }, look: { suit: nat, hat: nat[1], num: c.A.bib }, bib: c.A.bib, A: c.A, d: c.d, lod: c.d > 32 ? 0 : c.d > 9 ? 1 : 2 });
      }
      this.visible = list;
      // (the figures are rebuilt every frame. You are always drawn in full; the others share a budget of vertices,
      // nearest first, that follows how fast this device builds them - a crowded range must not cost the frame rate.
      // FIG_COST = the vertices of a figure at detail 0 / 1 / 2)
      const fq = G.q().fig, cap = fq > 1 ? 2 : fq > 0 ? 1 : 0;
      let left = G.capture ? FIG_MAX : clamp(FIG_MS / (this.figRate || 1e-4) - FIG_COST[2], 3000, FIG_MAX);
      let rest = 0;
      for (const it of list) if (!it.me) rest++;
      const n0 = D.n, t0 = performance.now();
      for (const it of list) {
        const p = [it.pl.x, it.pl.y + 1, it.pl.z];
        let lod = fq > 0 ? 2 : 1;
        if (!it.me) {
          rest--;
          lod = Math.min(it.lod, cap);
          while (lod > 0 && FIG_COST[lod] + rest * FIG_COST[0] > left) lod--;
          left -= FIG_COST[lod];
        }
        D.light(this.lights(p), 0.35);
        BI.drawSkier(D, it.J, it.pl, it.look, lod);
        if ((it.d || 0) < 60) this.shadowFor([it.pl.x, it.pl.y, it.pl.z], 1.7, 0.42, (it.pl.grade || 0) * BI.VEX);
      }
      // (timers are coarse on some browsers: measure over many frames before trusting the rate)
      this.figT = (this.figT || 0) + performance.now() - t0; this.figN = (this.figN || 0) + D.n - n0;
      if (this.figN > 120000) { const r = this.figT / this.figN; this.figRate = this.figRate ? (this.figRate + r) / 2 : r; this.figT = this.figN = 0; }
    },
    // ======================================================================== render (2D)
    render(ctx) {
      const u = G.u;
      if (this.st === 'load') { H.t(ctx, T('SKISKYTING', 'BIATHLON'), G.W / 2, G.H / 2 - 12 * u, 26 * u, { a: 'center', w: 900 }); H.t(ctx, T('Lysløypa tennes …', 'Lighting the trail …'), G.W / 2, G.H / 2 + 18 * u, 13 * u, { a: 'center', c: H.DIM }); return; }
      if (this.st === 'menu') this.renderMenu(ctx);
      else if (this.st === 'race') this.renderRace(ctx);
      else if (this.st === 'practice') this.renderPractice(ctx);
      else if (this.st === 'results') this.renderResults(ctx);
      if (this.paused) this.renderPause(ctx);
    },
    drawBtns(ctx, list, focus) {
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      list.forEach((b, i) => { if (!b.hidden) UI.button(ctx, b, this.pressedBtn === b, kb && i === focus && !b.hud); });
    },
    renderMenu(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.25);
      const ty = Math.max(G.safe.t + 22 * u, this.buttons[0].y - 92 * u);
      UI.text(ctx, 'FROSTLEKENE', G.W / 2, ty, { size: 12 * u, weight: 900, color: H.ICE, spacing: 3, align: 'center', shadow: false });
      UI.text(ctx, T('SKISKYTING', 'BIATHLON'), G.W / 2, ty + 34 * u, { size: 40 * u, weight: 900, align: 'center', spacing: 2 });
      UI.text(ctx, T('Sprint 10 km under lyskasterne', 'Sprint 10 km under the floodlights'), G.W / 2, ty + 64 * u, { size: 13 * u, weight: 700, align: 'center', color: H.DIM });
      this.drawBtns(ctx, this.buttons, this.focus);
      const rec = BI.records(), lv = this.set.level;
      const parts = [], pc = KAL.t(' %', '%');
      if (rec.best[lv]) parts.push(T('Beste tid (', 'Best time (') + LEVEL_NAME[lv].toLowerCase() + '): ' + BI.fmtTime(rec.best[lv]) + (rec.bestRank[lv] ? T('  ·  beste plass ', '  ·  best place ') + G.ord(rec.bestRank[lv]) : ''));
      if (rec.shots) parts.push(T('Treff: ', 'Hits: ') + Math.round((rec.hits / rec.shots) * 100) + pc + T('  ·  liggende ', '  ·  prone ') + Math.round((rec.prone[0] / Math.max(1, rec.prone[1])) * 100) + pc + T('  ·  stående ', '  ·  standing ') + Math.round((rec.stand[0] / Math.max(1, rec.stand[1])) * 100) + pc);
      const last = this.buttons[this.buttons.length - 1];
      parts.forEach((s, i) => UI.text(ctx, s, G.W / 2, last.y + last.h + 16 * u + i * 16 * u, { size: 11.5 * u, weight: 700, align: 'center', color: H.DIM }));
    },
    renderRace(ctx) {
      const race = this.race, P = race.player, u = G.u, C = BI.course;
      const inSight = this.rangeView && race.range && this.lastCam && this.lastCam.sight > 0.6;
      const rpl = this.replayNow();
      // name tags (not in the sight)
      if (!inSight && this.visible) {
        let n = 0;
        for (const it of this.visible) {
          if (it.me && (this.cam.shot === 'chase' || this.cam.shot === 'range')) continue;
          const d = V3.dist([it.pl.x, it.pl.y, it.pl.z], this.cam.eye);
          if (d > 55 || n > 5) continue;
          const sp = BI.R.toScreen([it.pl.x, it.pl.y + 2.05, it.pl.z]);
          if (!sp || sp.x < 0 || sp.x > G.W || sp.y < 0 || sp.y > G.H) continue;
          if (sp.y < G.safe.t + 104 * u && (sp.x < 270 * u || sp.x > G.W - 270 * u)) continue;
          if (sp.y > G.H - G.safe.b - 90 * u) continue;
          H.tag(ctx, sp.x, sp.y, it.bib, it.A.name.split(' ').slice(-1)[0], it.A.nat, it.me, clamp(1.4 - d / 45, 0.3, 1));
          n++;
        }
      }
      // the bug and the clock
      const leg = race.legNow;
      const lap = leg ? (leg.lap || (leg.kind === 'finish' ? 3 : leg.kind === 'start' ? 1 : null)) : 3;
      let sub = T('RUNDE ', 'LAP ') + (lap || (P.leg >= 6 ? 3 : P.leg >= 2 ? 2 : 1)) + '/3';
      if (P.state === 'mat' || P.state === 'up') sub = race.rangeStage ? STANDING + T(' · SKIVE ', ' · LANE ') + P.lanes[1] : PRONE + T(' · SKIVE ', ' · LANE ') + P.lanes[0];
      if (leg && leg.kind === 'loop') sub = T('STRAFFERUNDE ', 'PENALTY LOOP ') + leg.n + '/' + leg.of;
      H.bug(ctx, T('SKISKYTING · SPRINT', 'BIATHLON · SPRINT'), sub);
      const tRace = P.state === 'pre' ? 0 : P.state === 'done' ? P.total : race.clock - P.start;
      const right = this.buttons[0] ? this.buttons[0].x - 8 * u : G.W - 60 * u;
      H.clock(ctx, P.state === 'pre' ? '−' + Math.max(0, Math.ceil(P.start - race.clock)) : BI.fmtTime(tRace), P.state === 'pre' ? T('START OM', 'START IN') : null, right);
      this.drawBtns(ctx, this.buttons, -1);
      if (rpl) this.renderReplayHud(ctx, rpl, race.range);
      else if (inSight) { this.renderSightHud(ctx, race.range, false); }
      else if (P.state !== 'done') {
        // vitals and the profile
        const Cc = this.ctrl;
        H.vitals(ctx, { hr: P.body.hr, wf: P.body.wf, blown: P.body.blown, mode: P.state === 'ski' ? Cc.mode : 'glide', tuck: P.body.tuck > 0.5, beat: this.beatGlow, ecg: this.ecg, cue: P.state === 'ski' && this.set.scheme === 'stav' && (Cc.mode !== 'glide' || this.gt < Cc.strideUntil) ? Cc.phase : null, flash: this.flash, flashCol: this.flashCol });
        const rivals = [];
        if (leg && leg.kind === 'lap') {
          const tmp = {};
          for (const A of race.field) { if (A.player) continue; const s = race.rivalAt(A, race.clock, tmp); if (s.state === 'race' && s.leg >= 0 && A.legsDef[s.leg].kind === 'lap' && A.legsDef[s.leg].lap === leg.lap) rivals.push({ s: s.sr / C.lap.D }); }
        }
        H.profile(ctx, C, { s: leg && leg.kind === 'lap' ? P.sr / C.lap.D : null, rivals, label: leg && leg.kind === 'lap' ? T('RUNDE ', 'LAP ') + leg.lap + ' · ' + (race.LEN.lap / 1000).toFixed(1).replace('.', G.DEC) + ' KM' : T('STADION', 'STADIUM') });
      }
      if (this.analysis && !inSight && this.gt - this.analysis.t0 < 7) {
        const A = this.analysis, w = Math.min(G.W - 40 * u, 420 * u), a = clamp((7 - (this.gt - A.t0)) * 2, 0, 1);
        ctx.globalAlpha = a;
        H.analysis(ctx, A.R, (G.W - w) / 2, G.safe.t + 92 * u, w, (A.stage ? STANDING : PRONE) + '  ·  ' + (5 - A.misses) + '/5  ·  ' + G.fmt1(A.R.t) + ' s');
        ctx.globalAlpha = 1;
      }
      // lower thirds (one at a time)
      this.renderTV(ctx);
      // the first-race hint
      if (this.hintT < 9 && P.state !== 'mat') {
        const a = clamp(Math.min(this.hintT < 0.3 ? 1 : 1, (9 - this.hintT) / 1.5), 0, 1) * (P.state === 'pre' ? 1 : 1);
        const glide = [T('SLIPP', 'RELEASE'), T('= gli / hukk i utforbakkene', '= glide / tuck on the downhills')];
        const lines = this.set.scheme === 'stav' ? [['HOLD', T('= fart (jevnt tempo)', '= speed (steady pace)')], [T('TRYKK I TAKT', 'TAP IN TIME'), T('= angrep (stavtak når ringen er full)', '= attack (pole plant at a full ring)')], glide] : [[T('HOLD OG DRA OPP/NED', 'HOLD AND DRAG UP/DOWN'), T('= mer / mindre innsats', '= more / less effort')], glide];
        H.hint(ctx, lines, a, G.safe.t + (G.portrait ? 130 : 96) * u);
      }
      if (this.toast && this.gt - this.toast.t0 < 1.6) H.t(ctx, this.toast.text, G.W / 2, G.H * 0.22, 22 * u, { a: 'center', c: this.toast.col, w: 900, sh: true, alpha: clamp((1.6 - (this.gt - this.toast.t0)) * 2, 0, 1) });
    },
    renderTV(ctx) {
      const now = this.gt;
      this.tv = this.tv.filter((q) => now < q.t0 + q.dur + 0.4 || now < q.t0);
      const cur = this.tv.find((q) => now >= q.t0);
      if (!cur) return;
      // later entries wait while one is showing
      for (const q of this.tv) if (q !== cur && q.t0 < cur.t0 + cur.dur && q.t0 > cur.t0) q.t0 = cur.t0 + cur.dur + 0.2;
      const k = now - cur.t0, a = clamp(Math.min(k * 5, (cur.dur - k) * 3), 0, 1);
      H.lower(ctx, cur.o, a);
    },
    renderSightHud(ctx, R, practice) {
      const u = G.u, S = this.sightGeom();
      // breath arc, the wind dot (aid), the five targets, wind, pulse
      const f = R.holding ? R.holdT / (R.holdOk + 2.4) : 0;
      H.breath(ctx, S.cx, S.cy, S.ring[1] + 16 * u, f, R.holding, R.holding && R.holdT > R.holdOk);
      if (this.set.aids && R.ready) {
        const k = this.pxPerMm();
        const dx = -R.drift * k;
        ctx.strokeStyle = 'rgba(86,200,255,0.85)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(S.cx + dx, S.cy, Math.max(3, R.rHit * k * 0.35), 0, TAU); ctx.stroke();
      }
      const r = 9 * u, ty = G.H - G.safe.b - 26 * u;
      const tw = r * 2.6 * 4;
      ctx.fillStyle = 'rgba(8,14,38,0.7)'; ctx.fillRect(G.W / 2 - tw / 2 - r * 2, ty - r * 2, tw + r * 4, r * 4);
      const shownShots = R.shots.map((s) => (R.t - s.t > 0.15 ? s : null));
      H.targets(ctx, null, shownShots, G.W / 2 - tw / 2, ty, r, R.done ? -1 : R.target);
      H.wind(ctx, R.wind, G.W - G.safe.r - 152 * u, G.safe.t + 58 * u);
      // pulse + ECG small, bottom left
      const x = G.safe.l + 10 * u, y = G.H - G.safe.b - 50 * u;
      H.plate(ctx, x, y, 150 * u, 40 * u, { accent: R.hr > 160 ? '#ff4d4d' : R.hr > 140 ? '#ffb347' : '#46f08a' });
      H.t(ctx, Math.round(R.hr) + '', x + 24 * u, y + 20 * u, 19 * u, { w: 900 });
      H.t(ctx, T('PULS', 'BPM'), x + 24 * u + UI.measure(ctx, Math.round(R.hr) + '', 19 * u, 900) + 4 * u, y + 24 * u, 9 * u, { c: H.DIM });
      H.ecg(ctx, this.ecg, x + 80 * u, y + 6 * u, 62 * u, 26 * u);
      if (!R.ready && !R.done) H.t(ctx, R.t < R.setup ? T('KLAR …', 'READY …') : T('PUST …', 'BREATHE …'), S.cx, S.cy - S.ring[1] - 26 * u, 14 * u, { a: 'center', c: H.DIM, w: 900, sh: true });
      // first time: the gestures
      if (this.set.hints && (BI.records().shots < 10) && !R.done) H.hint(ctx, [['HOLD', T('= hold pusten', '= hold your breath')], [T('DRA', 'DRAG'), T('= sikt (fint)', '= aim (fine)')], [T('SLIPP', 'RELEASE'), T('= skudd', '= shoot')], [T('SVEIP NED', 'SWIPE DOWN'), T('= senk og pust', '= lower and breathe')]], 0.85, G.portrait ? G.H - G.safe.b - 200 * u : G.safe.t + 96 * u, G.portrait ? null : G.safe.l + 10 * u);
      void practice;
    },
    renderReplayHud(ctx, rp, R) {
      const u = G.u, S = this.sightGeom();
      const lab = T('REPRISE · SKUDD ', 'REPLAY · SHOT ') + (rp.shot.i + 1) + (rp.shot.hit ? T(' · TREFF', ' · HIT') : T(' · BOM', ' · MISS'));
      H.plate(ctx, S.cx - 120 * u, S.cy - S.ap + 8 * u, 240 * u, 28 * u, { fill: H.NAVY2, accent: rp.shot.hit ? H.GREEN : H.RED });
      H.t(ctx, lab, S.cx + 4 * u, S.cy - S.ap + 22.5 * u, 13 * u, { a: 'center', w: 900 });
      // where the bullet went (after the release)
      if (rp.rt > rp.shot.t + 0.15) {
        const k = this.pxPerMm(), x = S.cx + (rp.shot.x - rp.v[0]) * k, y = S.cy + (rp.shot.y - rp.v[1]) * k;
        ctx.strokeStyle = rp.shot.hit ? H.GREEN : H.RED; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, 6 * u, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 10 * u, y); ctx.lineTo(x + 10 * u, y); ctx.moveTo(x, y - 10 * u); ctx.lineTo(x, y + 10 * u); ctx.stroke();
      }
      H.t(ctx, T('puls ', 'pulse ') + Math.round(rp.shot.hr) + T('  ·  pusten holdt ', '  ·  breath held ') + G.fmt1(rp.shot.hold) + T(' s  ·  vind ', ' s  ·  wind ') + G.fmt1(Math.abs(rp.shot.wind)) + ' m/s', S.cx, S.cy + S.ap - 18 * u, 12 * u, { a: 'center', c: H.DIM, w: 800, sh: true });
      void R;
    },
    renderPractice(ctx) {
      const P = this.prac, R = P.R, u = G.u;
      H.bug(ctx, T('SKYTEBANE · TRENING', 'RANGE · PRACTICE'), (P.pos === 'prone' ? PRONE : STANDING) + T(' · PULS ', ' · PULSE ') + (P.hrSet === 'rolig' ? T('ROLIG', 'CALM') : T('HØY', 'HIGH')));
      this.drawBtns(ctx, this.buttons, -1);
      if (!R.done || (this.lastCam && this.lastCam.sight > 0.6)) this.renderSightHud(ctx, R, true);
      if (this.analysis) {
        const w = Math.min(G.W - 40 * u, 420 * u);
        const hits = R.shots.filter((s) => s.hit).length;
        H.analysis(ctx, R, (G.W - w) / 2, G.safe.t + 100 * u, w, (5 - (5 - hits)) + T('/5 treff  ·  ', '/5 hits  ·  ') + G.fmt1(R.t - R.setup) + ' s');
        const ser = P.series;
        if (ser.length > 1) UI.text(ctx, T('Serier: ', 'Series: ') + ser.join(' · ') + T('   (snitt ', '   (avg ') + G.fmt1(ser.reduce((a, b) => a + b, 0) / ser.length) + ')', G.W / 2, G.safe.t + 100 * u + w * 0.42 + 18 * u, { size: 12 * u, align: 'center', color: H.DIM, weight: 700 });
      }
    },
    renderResults(ctx) {
      const I = this.resultInfo, u = G.u;
      UI.dim(ctx, 0.35);
      const rows = [];
      const res = I.res;
      const n = G.portrait ? 12 : Math.max(6, Math.min(12, Math.floor((G.H - 210 * u) / (22 * u)) - 1));
      for (let i = 0; i < Math.min(n, res.length); i++) rows.push(res[i]);
      if (I.me.rank > n) { rows.push({ gap: true, A: {}, rank: 0 }); rows[rows.length - 1] = { gap: true, A: { nat: '' }, rank: '…' }; rows.push(I.me); }
      const top = G.safe.t + 14 * u;
      const end = H.board(ctx, rows.map((r) => (r.gap ? { gap: true, A: { nat: '' }, rank: 0 } : r)), { title: T('SPRINT 10 KM · RESULTAT', 'SPRINT 10 KM · RESULTS'), sub: LEVEL_NAME[this.set.level], y: top });
      // your race in numbers
      const P = this.race.player, y = end + 10 * u, w = Math.min(G.W - 24 * u, 640 * u), x = (G.W - w) / 2;
      ctx.fillStyle = 'rgba(8,14,38,0.82)'; ctx.fillRect(x, y, w, 50 * u);
      const cols = [
        [T('PLASS', 'PLACE'), G.ord(I.me.rank) + T(' av ', ' of ') + res.length],
        [T('TID', 'TIME'), BI.fmtTime(P.total)],
        [T('SKYTING', 'SHOOTING'), P.misses.join('+') + '  (' + I.hits * 10 + T(' %)', '%)')],
        [T('LØPSTID', 'SKI TIME'), G.ord(I.courseRank) + T(' beste', ' best')],
      ];
      cols.forEach((c, i) => { const cx = x + (i + 0.5) * w / cols.length; H.t(ctx, c[0], cx, y + 15 * u, 9.5 * u, { a: 'center', c: H.DIM }); H.t(ctx, c[1], cx, y + 34 * u, UI.fitSize(ctx, c[1], 15 * u, w / cols.length - 8 * u, 900), { a: 'center', w: 900, c: i === 0 && I.me.rank <= 3 ? H.GOLD : H.WHITE }); });
      if (I.newBest) H.t(ctx, T('NY PERSONLIG REKORD!', 'NEW PERSONAL BEST!'), G.W / 2, y + 64 * u, 13 * u, { a: 'center', c: H.GOLD, w: 900, sh: true });
      this.drawBtns(ctx, this.buttons, this.focus);
    },
    renderPause(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.6);
      UI.text(ctx, T('PAUSE', 'PAUSED'), G.W / 2, this.pauseButtons[0].y - 34 * u, { size: 28 * u, weight: 900, align: 'center' });
      this.drawBtns(ctx, this.pauseButtons, this.pfocus);
    },
  };

  // dev hooks for the tools (deterministic captures, fast-forward)
  BI.dev = {
    ev: EV,
    // run the logic only (no rendering) for n frames of dt
    ff(n, dt) { dt = dt || 1 / 30; for (let i = 0; i < n; i++) { EV.update(dt); G.time += dt; } },
    until(fn, maxS, dt) { dt = dt || 1 / 30; let t = 0; while (!fn() && t < maxS) { EV.update(dt); G.time += dt; t += dt; } return t; },
    auto(o) { EV.dev = Object.assign({ auto: true }, o || {}); },
  };

  window.BI = BI;   // for the tools' page.evaluate
  G.events = G.events || {};
  G.events.skiskyting = EV;
  G.scenes = G.scenes || {};
  G.scenes.skiskyting = EV;
})();
