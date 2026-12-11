'use strict';
/* Game rules: scoring, modes, lock multiball, the NORDLYS wizard mode, combos, ball save, tilt, bonus,
   stuck-ball rescue. Pure logic on top of the physics world (also runs headless).
   Presentation hooks via game.fx(type, data). */
(function () {
  const G = (window.G = window.G || {});
  const LETTERS = 'NORDLYS';
  const PHYS_DT = 1 / 480;
  const SAVE_V = 3;
  const LOCKS = 2; // balls to lock for MIDNIGHT MULTIBALL (the third ball is the one in play)
  // the seven aurora shots of the NORDLYS finale (one per letter)
  const SHOTS = ['ski', 'bridge', 'loop', 'chimney', 'lock', 'snowball', 'tram'];
  const SHOT_NAME = { ski: 'SKI JUMP', bridge: 'BRIDGE', loop: 'SLEIGH LOOP', chimney: 'CHIMNEY', lock: 'CATHEDRAL', snowball: 'SNOWBALL', sleigh: 'SLEIGH', drops: 'PRESENTS', bells: 'BELLS', tram: 'TRAM', reindeer: 'REINDEER' };
  const STATIONS = ['ST.OLAV', 'MUNKVOLL', 'LIAN']; // Gråkallbanen stops (three rides = end of the line)
  const JACKPOTS = ['ski', 'bridge', 'tram'];
  const COMBO_T = 5; // seconds between major shots for a combo (the table runs 10% slow)
  // the four timed modes, started at the chimney once the presents are down
  const MODES = [
    { id: 'hunt', name: 'PRESENT HUNT', short: 'HUNT', time: 40, easyTime: 60, goal: 3, easyGoal: 2 },
    { id: 'ride', name: 'SLEIGH RIDE', short: 'RIDE', time: 40, easyTime: 60, goal: 4, easyGoal: 3 },
    { id: 'jump', name: 'GRANASEN', short: 'JUMP', time: 45, easyTime: 60, goal: 3, easyGoal: 2 },
    { id: 'rush', name: 'CHIMNEY RUSH', short: 'RUSH', time: 40, easyTime: 60, goal: 3, easyGoal: 2 },
    { id: 'tram', name: 'TRAM RUN', short: 'TRAM', time: 45, easyTime: 60, goal: 3, easyGoal: 2 },
  ];
  const NM = MODES.length;
  const RIDE_SHOTS = ['loop', 'ski', 'bridge', 'sleigh', 'tram'];
  const RUSH_SHOTS = ['chimney', 'lock'];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  class Game {
    constructor(opts) {
      opts = opts || {};
      this.mode = opts.mode || 'normal';
      this.demo = !!opts.demo;
      this.fxHook = opts.fx || null;
      this.T = G.TABLE;
      this.w = new G.World(this.T);
      this.w.onEvent = (t, a, b, c) => this.onPhys(t, a, b, c);
      this.acc = 0;
      this.time = 0;
      this.stats = {
        stuckNudges: 0, stuckMoves: 0, escapes: 0, drains: 0, saves: 0, ramps: 0, rampFails: 0, bridges: 0, saucers: 0, orbits: 0,
        locks: 0, jackpots: 0, supers: 0, multiballs: 0, modesStarted: 0, modesDone: 0, wizards: 0, snowballs: 0, toyHits: 0,
        extraBalls: 0, tilts: 0, combos: 0, skills: 0, upperFlips: 0, trams: 0, tramFails: 0, helixes: 0, deliveries: 0, renDone: 0,
        sleighLit: 0, tramSpins: 0,
      };
      this.score = 0;
      this.ball = 1;
      this.maxBalls = 3;
      this.extraBalls = 0;
      this.state = 'serve';
      this.timers = [];
      this.pending = 0;
      this.over = false;
      this.resetGameProgress();
      this.startBall(true);
      if (opts.restore) this.restore(opts.restore);
    }

    // ---------- save / continue (the ball goes back to the shooter lane) ----------
    serialize() {
      return {
        v: SAVE_V, mode: this.mode, score: this.score, ball: this.ball, extraBalls: this.extraBalls, bonus: this.bonus, bonusX: this.bonusX,
        lanes: this.lanes.slice(), bells: this.bells.slice(), letters: this.letters.slice(), modes: this.modes.slice(), modeLetter: this.modeLetter.slice(),
        modeLit: this.modeLit || !!this.cur, presents: this.presents, jumps: this.jumps, bestJump: this.bestJump, loops: this.loops,
        bridges: this.bridges, snowTops: this.snowTops, extraBallLit: this.extraBallLit, extraBallGiven: this.extraBallGiven,
        lockLit: this.lockLit, locked: this.locked, feats: Object.assign({}, this.feats), wizardLit: this.wizardLit || this.mb === 'wizard',
        jackpotValue: this.jackpotValue, mbCount: this.mbCount, cycles: this.cycles,
        ren: this.ren.slice(), stations: this.stations, trams: this.trams, sleighLit: this.sleighLit, deliveries: this.deliveries,
        drops: this.w.drops.map((d) => d.active), kickback: this.w.kickbackLit, t: Date.now(),
      };
    }
    restore(o) {
      if (!o || o.v !== SAVE_V) return;
      const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
      const bool = (v) => !!v;
      this.score = Math.max(0, num(o.score, 0));
      this.ball = clamp(Math.round(num(o.ball, 1)), 1, this.maxBalls);
      this.extraBalls = clamp(Math.round(num(o.extraBalls, 0)), 0, 3);
      this.bonus = Math.max(0, num(o.bonus, 0));
      this.bonusX = clamp(Math.round(num(o.bonusX, 1)), 1, 6);
      const arr = (a, n, f) => (Array.isArray(a) ? Array.from({ length: n }, (_, i) => f(a[i])) : null);
      this.lanes = arr(o.lanes, 3, bool) || this.lanes;
      this.bells = arr(o.bells, 3, bool) || this.bells;
      this.letters = arr(o.letters, 7, bool) || this.letters;
      this.modes = arr(o.modes, NM, (v) => clamp(Math.round(num(v, 0)), 0, 2)) || this.modes;
      this.modeLetter = arr(o.modeLetter, NM, bool) || this.modeLetter;
      this.modeLit = bool(o.modeLit);
      this.ren = arr(o.ren, 3, bool) || this.ren;
      for (const k of ['presents', 'jumps', 'bestJump', 'loops', 'bridges', 'snowTops', 'extraBallGiven', 'mbCount', 'cycles', 'trams', 'deliveries']) this[k] = Math.max(0, num(o[k], this[k]));
      this.stations = clamp(Math.round(num(o.stations, 0)), 0, STATIONS.length - 1);
      this.sleighLit = bool(o.sleighLit);
      this.jackpotValue = clamp(num(o.jackpotValue, 500000), 500000, 1e9);
      this.extraBallLit = bool(o.extraBallLit);
      this.lockLit = bool(o.lockLit);
      this.locked = clamp(Math.round(num(o.locked, 0)), 0, LOCKS - 1);
      if (o.feats && typeof o.feats === 'object') for (const k of Object.keys(this.feats)) this.feats[k] = bool(o.feats[k]);
      this.wizardLit = bool(o.wizardLit) || this.letters.every(Boolean);
      if (Array.isArray(o.drops)) this.w.drops.forEach((d, i) => { d.active = o.drops[i] !== false; });
      if (this.w.drops.every((d) => !d.active)) for (const d of this.w.drops) d.active = true;
      if (o.kickback !== undefined) this.w.kickbackLit = !!o.kickback;
      this.ballSaveArmed = true;
      this.restored = true;
    }

    fx(type, data) { if (this.fxHook) this.fxHook(type, data || {}); }
    get easy() { return this.mode === 'easy'; }
    get multiball() { return !!this.mb; }
    get lettersLit() { return this.letters.filter(Boolean).length; }

    resetGameProgress() {
      this.letters = [false, false, false, false, false, false, false];
      this.feats = { mb: false, jackpot: false, super: false, sleigh: false };
      this.modes = MODES.map(() => 0); // 0 not played, 1 played (failed), 2 completed
      this.modeLetter = MODES.map(() => false);
      this.cur = null;           // running mode
      this.modeLit = false;
      this.presents = 0;
      this.jumps = 0;
      this.bestJump = 0;
      this.loops = 0;
      this.bridges = 0;
      this.snowTops = 0;
      this.extraBallLit = false;
      this.extraBallGiven = 0;
      this.mb = null;
      this.mbCount = 0;
      this.lockLit = false;
      this.locked = 0;
      this.jackpotValue = 500000;
      this.jackpotLit = { ski: false, bridge: false, tram: false };
      this.superLit = false;
      this.mbJackpots = 0;
      this.jpRound = 0;
      this.ren = [false, false, false];
      this.stations = 0;   // Gråkallbanen stops reached (3 = end of the line -> sleigh)
      this.trams = 0;
      this.sleighLit = false;
      this.deliveries = 0;
      this.wizardLit = false;
      this.wiz = null;
      this.cycles = 0;
      this.combo = 0;
      this.lastShotT = -9;
    }

    startBall(first) {
      this.bonus = 0;
      this.bonusX = 1;
      this.lanes = [false, false, false];
      this.bells = this.bells && !first ? this.bells : [false, false, false];
      this.ren = this.ren && !first ? this.ren : [false, false, false];
      this.tiltMeter = 0;
      this.tilted = false;
      this.w.flipperPower = true;
      this.w.kickbackLit = true;
      this.ballSave = 0;
      this.ballSaveArmed = true;
      this.skillLane = Math.floor(Math.random() * 3);
      this.skillLive = true;
      this.launchT = -99;
      this.orbitT = -9;
      this.combo = 0;
      for (const d of this.w.drops) d.active = true;
      this.state = 'serve';
      this.serve(false);
      if (!first) this.fx('ballStart', { ball: this.ball });
    }

    serve(auto) {
      const b = this.w.serveBall();
      b.auto = auto ? 0.55 : 0;
      b.stuckT = 0; b.ax = b.x; b.ay = b.y;
      return b;
    }

    // ---------- what to shoot for: text for the display + shots whose arrows flash ----------
    goals() {
      if (this.over) return { text: 'GAME OVER', shots: [] };
      if (this.tilted) return { text: 'TILT', shots: [] };
      if (this.state === 'serve' && this.ballInLane() && !this.laneBallAuto()) {
        const ph = Math.floor(this.time / 2.5) % 3;
        return { text: ph === 0 ? 'HOLD, THEN RELEASE' : ph === 1 ? 'SKILL: LIT J-U-L LANE' : 'SUPER SKILL: SOFT PLUNGE', shots: ['plunger'] };
      }
      if (this.mb === 'wizard') {
        const left = SHOTS.filter((s) => !this.wiz.got[s]);
        return { text: 'AURORA: ' + left.length + ' SHOTS LEFT', shots: left };
      }
      if (this.mb === 'midnight') {
        const js = JACKPOTS.filter((s) => this.jackpotLit[s]);
        if (this.superLit) return { text: 'SUPER JACKPOT: CATHEDRAL', shots: ['lock'].concat(js) };
        return { text: js.length === 3 ? 'JACKPOTS: SKI/BRIDGE/TRAM' : 'JACKPOT: ' + js.map((s) => SHOT_NAME[s]).join('+'), shots: js };
      }
      if (this.cur) {
        const m = this.cur;
        const lit = this.modeShots();
        const left = m.goal - m.n;
        const what = m.def.id === 'hunt' ? 'FIND IT: ' + SHOT_NAME[lit[0]] : m.def.id === 'jump' ? 'JUMP ' + left + ' MORE' : m.def.id === 'rush' ? left + ' MORE CHIMNEYS' : m.def.id === 'tram' ? 'RIDE THE TRAM ' + left + ' MORE' : left + ' MORE LOOPS/RAMPS';
        return { text: what, shots: lit, timer: m.t, mode: m.def };
      }
      if (this.wizardLit) return { text: 'NORDLYS IS LIT: CHIMNEY!', shots: ['chimney'] };
      if (this.lockLit) return { text: 'LOCK: BRIDGE/CATHEDRAL', shots: ['lock', 'bridge'] };
      if (this.modeLit) return { text: 'CHIMNEY: START ' + this.nextMode().short, shots: ['chimney'] };
      if (this.sleighLit) return { text: 'SLEIGH WAITS: RIDE THE TRAM', shots: ['tram'] };
      if (this.extraBallLit) return { text: 'EXTRA BALL: SLEIGH LOOP', shots: ['loop'] };
      const down = this.w.drops.filter((d) => !d.active).length;
      if (down > 0) return { text: down === 2 ? 'HIT THE LAST PRESENT' : 'HIT ' + (3 - down) + ' MORE PRESENTS', shots: ['drops'] };
      const bells = this.bells.filter(Boolean).length;
      if (bells > 0) return { text: 'RING ' + (3 - bells) + ' MORE BELL' + (bells === 2 ? '' : 'S'), shots: ['bells'] };
      const ren = this.ren.filter(Boolean).length;
      if (ren > 0) return { text: 'R-E-N: ' + (3 - ren) + ' MORE REINDEER', shots: ['reindeer'] };
      if (this.stations === STATIONS.length - 1) return { text: 'TRAM TO LIAN LIGHTS SLEIGH', shots: ['tram'] };
      if (this.lanes.filter(Boolean).length === 2) return { text: '1 MORE J-U-L LANE', shots: ['lanes'] };
      const rot = Math.floor(this.time / 4) % 7;
      return [
        { text: 'PRESENTS LIGHT A MODE', shots: ['drops'] },
        { text: 'BELLS LIGHT THE LOCK', shots: ['bells'] },
        { text: 'SHOOT THE SKI JUMP', shots: ['ski'] },
        { text: 'RIDE THE TRAM', shots: ['tram'] },
        { text: 'RIDE THE SLEIGH LOOP', shots: ['loop'] },
        { text: 'R-E-N CALLS THE SLEIGH', shots: ['reindeer'] },
        { text: 'CROSS THE BRIDGE', shots: ['bridge'] },
      ][rot];
    }

    nextMode() {
      // first unplayed, then failed ones; completed modes are done for this cycle
      let i = this.modes.indexOf(0);
      if (i < 0) i = this.modes.indexOf(1);
      if (i < 0) i = 0;
      return MODES[i];
    }
    modeShots() {
      const m = this.cur;
      if (!m) return [];
      if (m.def.id === 'hunt') return [m.target];
      if (m.def.id === 'ride') return RIDE_SHOTS;
      if (m.def.id === 'jump') return ['ski'];
      if (m.def.id === 'tram') return ['tram'];
      return RUSH_SHOTS;
    }

    // ---------- input ----------
    flip(side, down) {
      let was = false;
      for (const f of this.w.flippers) if (f.group === side) { was = was || f.pressed; f.pressed = down; }
      if (down && !was) {
        if (!this.tilted) {
          // lane change: rotate the lit top lanes (and the skill-shot lane before launch)
          const l = this.lanes;
          if (side === 0) this.lanes = [l[1], l[2], l[0]]; else this.lanes = [l[2], l[0], l[1]];
          if (this.state === 'serve') this.skillLane = (this.skillLane + (side === 0 ? 2 : 1)) % 3;
        }
        this.fx('flip', { side });
      } else if (!down && was) this.fx('flipUp', { side });
    }

    plunger(down) {
      this.pulling = !!down && this.ballInLane() && !this.laneBallAuto();
      if (!down && this.w.plungerPull > 0) {
        const pull = this.w.plungerPull;
        if (this.w.releasePlunger()) {
          this.fx('launch', { pull });
          if (this.state === 'serve') { this.state = 'play'; this.launchT = this.time; this.skillDone = false; }
        }
      }
    }

    nudge(dx, dy) {
      if (this.over) return;
      this.w.nudge(dx, dy);
      this.fx('nudge', { dx, dy });
      if (this.easy || this.tilted || this.demo) return;
      this.tiltMeter += 1;
      if (this.tiltMeter > 2.6) this.tilt();
      else if (this.tiltMeter > 1.4) this.fx('tiltWarn', {});
    }

    tilt() {
      this.tilted = true;
      this.w.flipperPower = false;
      this.w.kickbackLit = false;
      this.w.sleighLit = false;
      this.ballSave = 0;
      this.stats.tilts++;
      if (this.cur) this.endMode(false, true);
      this.fx('tilt', {});
    }

    ballInLane() { return this.w.balls.some((b) => this.w.inLane(b)); }
    laneBallAuto() { return this.w.balls.some((b) => this.w.inLane(b) && b.auto > 0); }
    ballsInPlay() { return this.w.balls.length; }

    // ---------- scoring ----------
    add(points, bonus) {
      if (this.tilted || this.over) return;
      this.score += points;
      if (bonus) this.bonus += bonus;
    }

    // light the next NORDLYS letter for a feat; all seven light the wizard mode
    awardLetter(src) {
      const i = this.letters.indexOf(false);
      if (i < 0) return;
      this.letters[i] = true;
      this.fx('letter', { n: i + 1, ch: LETTERS[i], src });
      if (this.letters.every(Boolean) && !this.wizardLit && this.mb !== 'wizard') {
        this.wizardLit = true;
        this.fx('wizardLit', {});
      }
    }

    after(sec, fn) { this.timers.push({ t: sec, fn }); }

    onPhys(type, a, b, c) {
      switch (type) {
        case 'bumper': this.add(1000, 100); this.fx('bumper', { id: a.id, x: a.x, y: a.y }); break;
        case 'sling': this.add(110, 10); this.fx('sling', { id: a.id, x: (a.ax + a.bx) / 2, y: (a.ay + a.by) / 2 }); break;
        case 'hit': this.fx('hit', { what: a, x: b.x, y: b.y, v: c }); break;
        case 'rollover': this.onRollover(a, b); break;
        case 'drop': this.onDrop(a, b); break;
        case 'standup': this.onStandup(a); break;
        case 'spin':
          if (a === 'tramSpin') { this.stats.tramSpins++; this.add(this.cur && this.cur.def.id === 'tram' ? 900 : 300, 30); this.fx('spin', { id: a }); }
          else { this.add(this.orbitT > this.time - 3 ? 400 : 200, 20); this.fx('spin', { id: a }); }
          break;
        case 'spinStart': break;
        case 'boost': this.fx('boost', {}); break;
        case 'trigger': this.onTrigger(a, b, c); break;
        case 'rampEnter': this.fx('rampEnter', { v: a }); break;
        case 'rampTop': this.onJump(a, b); break;
        case 'rampFail': this.stats.rampFails++; this.fx('rampFail', {}); break;
        case 'rampLand': this.fx('rampLand', {}); break;
        case 'rampExit': this.fx('rampExit', { x: a.x }); break;
        case 'bridgeEnter': this.fx('bridgeEnter', {}); break;
        case 'bridgeTop': this.onBridge(); break;
        case 'bridgeFail': this.fx('rampFail', { bridge: true }); break;
        case 'bridgeExit': this.fx('bridgeExit', {}); break;
        case 'saucer': this.onSaucer(a, c); break;
        case 'tramEnter': this.fx('tramEnter', { v: b }); break;
        case 'tramClimb': this.fx('tramClimb', {}); break;
        case 'tramFail': this.stats.tramFails++; this.fx('tramFail', {}); break;
        case 'tramTop': this.onTram(a, b); break;
        case 'helix': this.stats.helixes++; this.add(5000, 500); this.fx('helix', {}); break;
        case 'tramWire': this.fx('tramWire', {}); break;
        case 'sleighBoard': this.onBoard(a); break;
        case 'sleighDrop': this.fx('sleighDrop', {}); break;
        case 'sleighHome': this.fx('sleighHome', {}); break;
        case 'saucerEject': this.fx('saucerEject', {}); break;
        case 'vukExit': this.fx('vukExit', {}); break;
        case 'lock': this.onLock(a, c); break;
        case 'lockEject': this.fx('lockEject', {}); break;
        case 'captiveHit': this.add(2500, 250); this.fx('captiveHit', {}); break;
        case 'snowballTop': this.onSnowball(); break;
        case 'toyHit': this.onToy(); break;
        case 'kickback': this.add(5000, 0); this.fx('kickback', {}); break;
        case 'launch': break;
        case 'drain': this.onDrain(a); break;
        case 'escape': this.stats.escapes++; this.rescue(a, 'escape:' + b); break;
        default: break;
      }
    }

    // ---------- the major shots all funnel through here: modes, combos, jackpots, wizard ----------
    shot(name, base) {
      const t = this.time;
      // combos: major shots in quick succession
      if (t - this.lastShotT < COMBO_T && name !== 'sleigh') {
        this.combo++;
        if (this.combo >= 1) {
          const val = 25000 * (this.combo + 1);
          this.add(val, 2500);
          this.stats.combos++;
          this.fx('combo', { n: this.combo + 1, val });
        }
      } else if (name !== 'sleigh') this.combo = 0;
      if (name !== 'sleigh') this.lastShotT = t;
      // skill shots after a launch
      if (this.time - this.launchT < 6 && name === 'lock' && !this.skillDone) {
        this.skillDone = true; this.stats.skills++;
        this.add(250000, 5000); this.fx('superSkill', {});
      }
      // wizard: every lit shot is an aurora jackpot
      if (this.mb === 'wizard' && SHOTS.indexOf(name) >= 0 && !this.wiz.got[name]) {
        this.wiz.got[name] = true;
        const v = this.wiz.value;
        this.wiz.value += 250000;
        this.wiz.total += v;
        this.add(v, 0);
        this.fx('aurora', { shot: name, value: v, left: SHOTS.filter((s) => !this.wiz.got[s]).length });
        if (SHOTS.every((s) => this.wiz.got[s])) {
          const sv = 10000000;
          this.wiz.total += sv; this.add(sv, 0);
          this.fx('superAurora', { value: sv });
          this.after(1.2, () => { if (this.mb === 'wizard') { for (const s of SHOTS) this.wiz.got[s] = false; this.fx('auroraRelit', {}); } });
        }
      }
      // midnight multiball jackpots
      if (this.mb === 'midnight' && JACKPOTS.indexOf(name) >= 0 && this.jackpotLit[name]) {
        this.jackpotLit[name] = false;
        this.mbJackpots++;
        this.jpRound++;
        this.stats.jackpots++;
        const v = this.jackpotValue;
        this.add(v, 0);
        this.jackpotValue += 100000;
        this.fx('jackpot', { value: v, where: name });
        if (!this.feats.jackpot) { this.feats.jackpot = true; this.awardLetter('jackpot'); }
        // any two jackpots light the super jackpot at the cathedral (the third stays lit)
        if (this.jpRound >= 2 && !this.superLit) { this.superLit = true; this.fx('superLit', {}); }
      }
      // running mode
      if (this.cur) this.modeShot(name);
      return base;
    }

    onRollover(r, b) {
      if (r.group === 'top') {
        const i = ['J', 'U', 'Lt'].indexOf(r.id);
        if (this.skillLive && b.age < 8) {
          this.skillLive = false;
          if (i === this.skillLane) { this.add(75000, 2000); this.stats.skills++; this.fx('skill', { lane: i }); }
        }
        this.skillLive = false;
        if (this.lanes[i]) { this.add(2000, 200); this.fx('lane', { i, lit: true }); return; }
        this.lanes[i] = true;
        this.add(5000, 500);
        this.fx('lane', { i, lit: false });
        if (this.lanes.every(Boolean)) {
          this.bonusX = Math.min(6, this.bonusX + 1);
          this.add(25000, 2500);
          this.fx('lanesDone', { x: this.bonusX });
          this.after(0.6, () => { this.lanes = [false, false, false]; });
        }
      } else if (r.group === 'inlane') {
        this.add(1000, 500); this.fx('inlane', { id: r.id });
      } else if (r.group === 'outlane') {
        this.add(5000, 0); this.fx('outlane', { id: r.id, kick: r.id === 'outL' && this.w.kickbackLit });
      } else if (r.group === 'upper') {
        this.add(2000, 200); this.fx('upperLane', { id: r.id });
      }
    }

    onDrop(s) {
      this.add(5000, 1000);
      this.fx('drop', { id: s.id });
      if (this.cur && this.cur.def.id === 'hunt' && this.cur.target === 'drops') this.modeShot('drops');
      if (this.w.drops.every((d) => !d.active)) {
        this.add(25000, 5000);
        const wasLit = this.modeLit;
        this.modeLit = true;
        this.fx('bank', { mode: this.nextMode().name, already: wasLit || !!this.cur });
        this.after(1.4, () => this.resetDrops());
      }
    }

    resetDrops() {
      // wait until no ball is sitting where a target pops up
      for (const b of this.w.balls) {
        if (b.mode !== 'play') continue;
        for (const d of this.w.drops) {
          const mx = (d.ax + d.bx) / 2, my = (d.ay + d.by) / 2;
          if (Math.hypot(b.x - mx, b.y - my) < 12) { this.after(0.5, () => this.resetDrops()); return; }
        }
      }
      for (const d of this.w.drops) d.active = true;
      this.fx('dropReset', {});
    }

    onStandup(s) {
      if (s.id === 'K') {
        this.add(5000, 500);
        const was = this.w.kickbackLit;
        this.w.kickbackLit = !this.tilted;
        this.fx('standup', { id: 'K', relit: !was });
        return;
      }
      const ri = ['R', 'E', 'N'].indexOf(s.id);
      if (ri >= 0) { this.onReindeer(ri); return; }
      const i = ['L', 'Y', 'S'].indexOf(s.id);
      this.add(5000, 500);
      this.bells[i] = true;
      this.fx('standup', { id: s.id, i });
      if (this.cur && this.cur.def.id === 'hunt' && this.cur.target === 'bells') this.modeShot('bells');
      if (this.bells.every(Boolean)) {
        this.add(25000, 2500);
        this.after(0.5, () => { this.bells = [false, false, false]; });
        if (!this.mb && !this.lockLit) { this.lockLit = true; this.fx('lockLit', { n: this.locked + 1 }); }
        else this.fx('bellsDone', {});
      }
    }

    onTrigger(id, b) {
      if (id === 'orbitIn') { this.orbitT = this.time; this.fx('orbitIn', {}); }
      else if (id === 'orbitTop') {
        if (this.time - this.orbitT < 3.5) {
          this.orbitT = -9;
          this.loops++;
          this.stats.orbits++;
          const val = 20000 * Math.min(5, this.loops);
          this.add(val, 2000);
          this.fx('orbit', { n: this.loops, val });
          if (this.extraBallLit) this.giveExtraBall();
          this.shot('loop');
        }
      } else if (id === 'laneExit') {
        if (this.state === 'serve') { this.state = 'play'; }
        if (this.ballSaveArmed && !this.tilted) {
          this.ballSaveArmed = false;
          this.ballSave = this.easy ? 25 : this.ball === 1 ? 15 : 10;
        }
      }
    }

    // ---------- R-E-N, Gråkallbanen and the reindeer sleigh ----------
    onReindeer(i) {
      this.add(5000, 500);
      const was = this.ren[i];
      this.ren[i] = true;
      this.fx('reindeer', { i, again: was });
      if (this.cur && this.cur.def.id === 'hunt' && this.cur.target === 'reindeer') this.modeShot('reindeer');
      if (this.ren.every(Boolean)) {
        this.add(25000, 2500);
        this.stats.renDone++;
        this.after(0.5, () => { this.ren = [false, false, false]; });
        if (!this.sleighLit) this.lightSleigh('ren'); else this.fx('renDone', {});
      }
    }
    lightSleigh(src) {
      if (this.sleighLit || this.tilted) return;
      this.sleighLit = true;
      this.stats.sleighLit++;
      this.w.sleighLit = true;
      this.fx('sleighLit', { src });
    }
    onTram(b, v) {
      this.trams++;
      this.stats.trams++;
      const val = 20000 * Math.min(6, this.trams);
      this.add(val, 2500);
      // the next stop on the line; the last one (LIAN) calls the sleigh
      const stop = STATIONS[this.stations];
      const end = this.stations === STATIONS.length - 1;
      this.stations = end ? 0 : this.stations + 1;
      this.fx('tram', { n: this.trams, val, stop, end, boarding: this.w.sleighLit });
      if (end) { this.add(100000, 5000); if (!this.sleighLit) this.lightSleigh('lian'); }
      this.shot('tram');
    }
    onBoard() {
      this.sleighLit = false;
      this.w.sleighLit = false;
      this.fx('sleighBoard', {});
    }
    // the sleigh landed the ball in the chimney: Santa's delivery
    onDelivery() {
      this.deliveries++;
      this.stats.deliveries++;
      const val = 150000 + 50000 * Math.min(5, this.deliveries);
      this.add(val, 10000);
      this.fx('delivery', { n: this.deliveries, val });
      if (!this.feats.sleigh) { this.feats.sleigh = true; this.awardLetter('sleigh'); }
      // a delivered present lights the next mode, so the chimney starts it straight away
      if (!this.mb && !this.cur && !this.wizardLit) this.modeLit = true;
    }

    giveExtraBall() {
      this.extraBallLit = false;
      this.extraBalls++;
      this.extraBallGiven++;
      this.stats.extraBalls++;
      this.fx('extraBall', {});
    }
    lightExtraBall() {
      if (this.extraBallLit || this.extraBallGiven >= 2) return;
      this.extraBallLit = true;
      this.fx('extraBallLit', {});
    }

    onJump(b, v) {
      this.jumps++;
      this.stats.ramps++;
      const m = Math.round(Math.min(147.5, 88 + v * 0.065 + Math.random() * 2.5) * 10) / 10;
      const record = m > this.bestJump;
      if (record) this.bestJump = m;
      this.add(10000 + Math.round(m) * 500, 3000);
      this.lastJump = m;
      this.fx('jump', { m, record, n: this.jumps });
      this.shot('ski');
    }

    onBridge() {
      this.bridges++;
      this.stats.bridges++;
      const val = 15000 * Math.min(6, this.bridges);
      this.add(val, 2500);
      this.fx('bridge', { n: this.bridges, val });
      this.shot('bridge');
    }

    onSnowball() {
      this.snowTops++;
      this.stats.snowballs++;
      const val = 10000 * Math.min(10, this.snowTops);
      this.add(val, 1500);
      this.fx('snowball', { n: this.snowTops, val });
      if (this.snowTops % 5 === 0) this.lightExtraBall();
      if (this.snowTops % 3 === 0 && !this.lockLit && !this.mb) { this.lockLit = true; this.fx('lockLit', { n: this.locked + 1 }); }
      this.shot('snowball');
    }

    onToy() {
      this.stats.toyHits++;
      this.add(7500, 750);
      this.fx('toy', {});
      if (this.cur && this.cur.def.id === 'ride') this.modeShot('sleigh');
    }

    // ---------- chimney: modes, wizard, presents ----------
    onSaucer(b, via) {
      this.stats.saucers++;
      let hold = 0.7;
      if (via === 'sleigh' && !this.tilted) { this.onDelivery(); hold = 1.2; }
      this.shot('chimney');
      if (this.tilted) hold = 0.5;
      else if (this.wizardLit && !this.mb && !this.cur) { this.startWizard(); hold = 3.0; }
      else if (this.modeLit && !this.mb && !this.cur) {
        this.modeLit = false;
        this.presents++;
        this.add(25000 * Math.min(8, this.presents), 5000);
        if (this.presents === 3) this.lightExtraBall();
        this.startMode();
        hold = 2.2;
      } else if (this.modeLit && (this.cur || this.mb)) {
        // a present is still delivered; the mode waits for later
        this.add(25000, 2500);
        this.fx('chimney', { waiting: true });
      } else {
        this.add(5000, 500);
        this.fx('chimney', {});
      }
      this.saucerHold = hold;
    }

    startMode() {
      const def = this.nextMode();
      const i = MODES.indexOf(def);
      this.cur = { def, i, t: this.easy ? def.easyTime : def.time, n: 0, goal: this.easy ? def.easyGoal : def.goal, chain: 0, lastT: -9, total: 0, best: 0, target: null };
      if (def.id === 'hunt') this.cur.target = this.pickHunt(null);
      this.stats.modesStarted++;
      this.fx('modeStart', { mode: def, i });
    }
    pickHunt(prev) {
      const pool = ['ski', 'bridge', 'loop', 'chimney', 'lock', 'snowball', 'drops', 'bells', 'tram', 'reindeer'].filter((s) => s !== prev);
      return pool[Math.floor(Math.random() * pool.length)];
    }
    modeShot(name) {
      const m = this.cur;
      if (!m) return;
      const id = m.def.id;
      let val = 0;
      if (id === 'hunt' && name === m.target) {
        m.n++; val = 100000 + 25000 * m.n;
        m.target = this.pickHunt(name);
      } else if (id === 'ride' && RIDE_SHOTS.indexOf(name) >= 0) {
        m.chain = this.time - m.lastT < 5 ? m.chain + 1 : 1;
        m.lastT = this.time;
        m.n++; val = 60000 * m.chain;
      } else if (id === 'jump' && name === 'ski') {
        m.n++; const d = this.lastJump || 100; m.best = Math.max(m.best, d); val = Math.round(d * 1500);
      } else if (id === 'rush' && RUSH_SHOTS.indexOf(name) >= 0) {
        m.n++; val = 150000 + 50000 * m.n;
      } else if (id === 'tram' && name === 'tram') {
        m.n++; val = 120000 + 40000 * m.n;
      } else return;
      m.total += val;
      this.add(val, 5000);
      this.fx('modeProgress', { mode: m.def, n: m.n, goal: m.goal, val, chain: m.chain, target: m.target, dist: this.lastJump });
      if (m.n >= m.goal) this.endMode(true);
    }
    endMode(done, quiet) {
      const m = this.cur;
      if (!m) return;
      this.cur = null;
      const was = this.modes[m.i];
      this.modes[m.i] = done ? 2 : Math.max(1, was);
      if (done) {
        this.stats.modesDone++;
        const bonus = 250000 + m.total / 2;
        this.add(bonus, 10000);
        this.fx('modeComplete', { mode: m.def, total: m.total + bonus, best: m.best });
      } else if (!quiet) this.fx('modeEnd', { mode: m.def, total: m.total });
      // completed modes light a NORDLYS letter (EASY: playing one is enough)
      if ((done || this.easy) && !this.modeLetter[m.i]) { this.modeLetter[m.i] = true; this.awardLetter('mode'); }
    }

    // ---------- cathedral lock / midnight multiball ----------
    onLock(b, via) {
      this.stats.locks++;
      if (via !== 'bridge') this.shot('lock');
      const w = this.w;
      if (this.tilted) { this.after(0.5, () => w.ejectLock()); return; }
      if (this.mb === 'midnight' && this.superLit) {
        this.superLit = false;
        this.stats.supers++;
        const v = 1500000 + this.mbJackpots * 250000;
        this.add(v, 0);
        this.fx('superJackpot', { value: v });
        if (!this.feats.super) { this.feats.super = true; this.awardLetter('super'); }
        this.after(1.0, () => { if (this.mb === 'midnight') { this.jackpotLit = { ski: true, bridge: true, tram: true }; this.jpRound = 0; this.fx('jackpotLit', {}); } });
        this.after(1.6, () => w.ejectLock());
        return;
      }
      if (this.lockLit && !this.mb) {
        this.lockLit = this.easy; // EASY: the lock stays lit
        this.locked++;
        this.add(50000 * this.locked, 5000);
        if (this.locked >= LOCKS) { this.fx('lock', { n: this.locked, of: LOCKS }); this.startMidnight(); return; }
        this.fx('lock', { n: this.locked, of: LOCKS });
        // the ball stays in the cathedral; a new one comes to the shooter lane
        this.after(1.4, () => { if (w.keepLock()) this.serve(false); this.state = 'serve'; this.skillLive = true; this.launchT = -99; });
        return;
      }
      this.add(10000, 1000);
      this.fx('lockHold', {});
      this.after(this.mb ? 0.4 : 0.8, () => w.ejectLock());
    }

    startMidnight() {
      this.mb = 'midnight';
      this.mbCount++;
      this.stats.multiballs++;
      this.locked = 0;
      this.lockLit = false;
      this.superLit = false;
      this.mbJackpots = 0;
      this.jackpotLit = { ski: true, bridge: true, tram: true };
      this.jpRound = 0;
      this.ballSave = Math.max(this.ballSave, this.easy ? 25 : 15);
      if (this.cur) this.endMode(false);
      this.fx('mbStart', {});
      if (!this.feats.mb) { this.feats.mb = true; this.awardLetter('mb'); }
      // the locked balls come back out of the cathedral one by one
      this.releaseFromLock(1.6, 2);
    }
    releaseFromLock(delay, n) {
      const w = this.w;
      this.after(delay, () => w.ejectLock());
      for (let k = 0; k < n; k++) {
        this.pending++;
        this.after(delay + 0.7 * (k + 1), () => {
          this.pending--;
          if (this.over) return;
          if (w.lock.ball) w.ejectLock();
          const b = w.addBall(w.lock.x, w.lock.y, 0, 0);
          b.mode = 'lock'; w.lock.ball = b; w.lock.ignore = 0;
          b.stuckT = 0;
          w.ejectLock();
        });
      }
    }

    // ---------- NORDLYS wizard ----------
    startWizard() {
      this.wizardLit = false;
      this.mb = 'wizard';
      this.stats.wizards++;
      if (this.cur) this.endMode(false, true);
      this.wiz = { got: {}, value: 1000000, total: 0 };
      this.lockLit = false;
      this.ballSave = Math.max(this.ballSave, this.easy ? 35 : 25);
      this.fx('wizardStart', {});
      this.releaseFromLock(2.4, 2);
      this.pending++;
      this.after(4.2, () => { this.pending--; if (!this.over) this.serve(true); });
    }
    endMultiball() {
      const was = this.mb;
      this.mb = null;
      this.jackpotLit = { ski: false, bridge: false, tram: false };
      this.superLit = false;
      if (was === 'wizard') {
        const total = this.wiz ? this.wiz.total : 0;
        this.fx('wizardEnd', { total });
        // a new cycle: modes and letters start over
        this.cycles++;
        this.letters = [false, false, false, false, false, false, false];
        this.feats = { mb: false, jackpot: false, super: false, sleigh: false };
        this.modes = MODES.map(() => 0);
        this.modeLetter = MODES.map(() => false);
        this.wiz = null;
      } else this.fx('mbEnd', {});
    }

    onDrain(b) {
      this.w.removeBall(b);
      this.stats.drains++;
      if (this.over) return;
      if (this.ballSave > 0 && !this.tilted) {
        this.stats.saves++;
        this.fx('ballSaved', {});
        this.scheduleServe(0.4);
        return;
      }
      if (this.mb) {
        const live = this.w.balls.length + this.pending;
        if (live <= 1) this.endMultiball();
        if (live > 0) return;
      }
      if (this.w.balls.length > 0 || this.pendingServes()) return;
      // ball over
      this.state = 'drained';
      if (this.mb) this.endMultiball();
      if (this.cur) this.endMode(false);
      this.fx('drain', { tilted: this.tilted });
      const total = this.tilted ? 0 : this.bonus * this.bonusX;
      this.bonusTotal = total;
      this.fx('bonus', { bonus: this.bonus, x: this.bonusX, total, tilted: this.tilted });
      this.after(this.demo ? 1.2 : 2.8, () => {
        this.score += total;
        this.nextBall();
      });
    }

    pendingServes() { return this.pending > 0; }
    scheduleServe(delay) {
      this.pending++;
      this.after(delay, () => { this.pending--; if (!this.over) this.serve(true); });
    }

    nextBall() {
      if (this.extraBalls > 0) {
        this.extraBalls--;
        this.fx('shootAgain', {});
        this.startBall(false);
        return;
      }
      if (this.ball >= this.maxBalls) {
        this.over = true;
        this.state = 'over';
        this.fx('gameOver', { score: this.score });
        return;
      }
      this.ball++;
      this.startBall(false);
    }

    // put a ball back into play if it is lost/stuck
    rescue(b, why, x, y) {
      this.fx('rescue', { why, x, y });
      const S = this.w.saucer;
      if (!S.ball && b.mode === 'play' && why !== 'nan') {
        b.mode = 'saucer'; b.x = S.x; b.y = S.y; b.vx = 0; b.vy = 0; b.z = 0; b.rail = null; S.ball = b; this.saucerHold = 0.8;
      } else {
        this.w.removeBall(b);
        const nb = this.serve(true);
        nb.auto = 0.5;
      }
    }

    // ---------- per frame ----------
    update(dt) {
      if (this.over) { this.stepPhysics(dt); return; }
      this.time += dt;
      // timers
      for (let i = this.timers.length - 1; i >= 0; i--) {
        const t = this.timers[i];
        t.t -= dt;
        if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); }
      }
      if (this.ballSave > 0) this.ballSave = Math.max(0, this.ballSave - dt);
      if (this.tiltMeter > 0) this.tiltMeter = Math.max(0, this.tiltMeter - dt * 0.4);
      const w = this.w;
      // mode timer (paused while no ball is rolling free, e.g. during the chimney intro)
      if (this.cur) {
        const rolling = w.balls.some((b) => b.mode === 'play' && !w.inLane(b));
        if (rolling) {
          const before = Math.ceil(this.cur.t);
          this.cur.t -= dt;
          const now = Math.ceil(this.cur.t);
          if (now !== before && now <= 5 && now > 0) this.fx('modeTick', { s: now });
          if (this.cur.t <= 0) this.endMode(false);
        }
      }
      // plunger
      if (this.pulling && this.ballInLane()) w.plungerPull = Math.min(1, w.plungerPull + dt * 1.15);
      // auto-launch for served balls (multiball / saves / rescue)
      for (const b of w.balls) {
        if (b.auto > 0 && w.inLane(b)) {
          b.auto -= dt;
          if (b.auto <= 0) {
            w.plungerPull = 0.66 + Math.random() * 0.12;
            w.releasePlunger();
            this.fx('launch', { pull: 0.7, auto: true });
            if (this.state === 'serve') this.state = 'play';
          }
        }
      }
      w.divert = this.lockLit && !this.mb && !this.tilted;
      w.sleighLit = this.sleighLit && !this.tilted;
      // chimney
      if (w.saucer.ball) {
        this.saucerHold -= dt;
        if (this.saucerHold <= 0) w.ejectSaucer();
      }
      this.stepPhysics(dt);
      this.checkStuck(dt);
    }

    stepPhysics(dt) {
      this.acc += dt * G.PHYS.timeScale;
      let n = 0;
      while (this.acc >= PHYS_DT && n < 64) { this.w.step(PHYS_DT); this.acc -= PHYS_DT; n++; }
      if (n >= 64) this.acc = 0;
    }

    checkStuck(dt) {
      const w = this.w;
      for (const b of w.balls) {
        if (b.mode !== 'play' || w.inLane(b)) { b.stuckT = 0; b.ax = b.x; b.ay = b.y; continue; }
        if (b.nudgeX !== undefined && Math.hypot(b.x - b.nudgeX, b.y - b.nudgeY) > 90) b.nudgeX = undefined;
        if (b.ax === undefined || Math.hypot(b.x - b.ax, b.y - b.ay) > 6) { b.ax = b.x; b.ay = b.y; b.stuckT = 0; continue; }
        // a ball cradled on a raised flipper is not stuck
        let cradled = false;
        for (const f of w.flippers) if (f.pressed && Math.hypot(b.x - f.x, b.y - f.y) < f.len + 10) cradled = true;
        if (cradled) { b.stuckT = 0; continue; }
        b.stuckT += dt;
        if (b.stuckT > 3) {
          b.stuckT = 0;
          if (b.nudgeX === undefined) {
            b.nudgeX = b.x; b.nudgeY = b.y;
            b.vy -= 260; b.vx += (Math.random() < 0.5 ? -1 : 1) * 140;
            this.stats.stuckNudges++;
            this.fx('autoNudge', { x: b.x, y: b.y });
          } else {
            this.stats.stuckMoves++;
            b.nudgeX = undefined;
            this.rescue(b, 'stuck', b.x, b.y);
          }
        }
      }
    }
  }

  // ---------- simple flipper bot (attract mode + soak tests) ----------
  class Bot {
    constructor(game, skill) {
      this.g = game;
      this.skill = skill == null ? 0.8 : skill;
      this.hold = [0, 0];
      this.wait = 0.6 + Math.random();
      this.pull = 0;
    }
    update(dt) {
      const g = this.g, w = g.w;
      for (let side = 0; side < 2; side++) {
        if (this.hold[side] > 0) { this.hold[side] -= dt; if (this.hold[side] <= 0) g.flip(side, false); continue; }
        let go = false;
        for (const f of w.flippers) {
          if (f.group !== side || go) continue;
          for (const b of w.balls) {
            if (b.mode !== 'play') continue;
            const dx = b.x - f.x, dy = b.y - f.y;
            const d = Math.hypot(dx, dy);
            if (d > f.len + 9 || d < 4) continue;
            const along = (dx * f.dx + dy * f.dy) / f.len;
            if (along < (f.upper ? 0.35 : 0.25) || along > 1.15) continue;
            if (b.vy < -80) continue;
            if (Math.random() > this.skill) continue;
            go = true;
            if (f.upper) g.stats.upperFlips++;
            break;
          }
        }
        if (go) { g.flip(side, true); this.hold[side] = 0.18 + Math.random() * 0.1; }
      }
      if (g.ballInLane() && !g.laneBallAuto() && w.balls.some((b) => w.ballOnPlunger(b))) {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (!this.pulling) { this.pulling = true; this.target = 0.5 + Math.random() * 0.5; g.plunger(true); }
          if (w.plungerPull >= this.target) { g.plunger(false); this.pulling = false; this.wait = 0.5 + Math.random(); }
        }
      }
    }
  }

  G.Game = Game;
  G.Bot = Bot;
  G.LETTERS = LETTERS;
  G.MODES = MODES;
  G.SHOTS = SHOTS;
  G.SHOT_NAME = SHOT_NAME;
  G.SAVE_V = SAVE_V;
  G.STATIONS = STATIONS;
  G.JACKPOTS = JACKPOTS;
  G.LOCKS = LOCKS;
})();
