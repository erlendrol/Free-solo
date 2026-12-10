'use strict';
/* Game rules: scoring, missions, multiball, ball save, tilt, bonus, stuck-ball rescue.
   Pure logic on top of the physics world (also runs headless). Presentation hooks via game.fx(). */
(function () {
  const G = (window.G = window.G || {});
  const LETTERS = 'NORDLYS';
  const PHYS_DT = 1 / 480;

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
      this.stats = { stuckNudges: 0, stuckMoves: 0, escapes: 0, drains: 0, saves: 0, ramps: 0, rampFails: 0, saucers: 0, orbits: 0, jackpots: 0, multiballs: 0, extraBalls: 0, tilts: 0 };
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
        v: 1, mode: this.mode, score: this.score, ball: this.ball, extraBalls: this.extraBalls, bonus: this.bonus, bonusX: this.bonusX,
        lanes: this.lanes.slice(), lys: this.lys.slice(), letters: this.multiball ? 0 : this.letters, presents: this.presents, jumps: this.jumps,
        bestJump: this.bestJump, orbits: this.orbits, extraBallLit: this.extraBallLit, extraBallGiven: this.extraBallGiven,
        presentReady: this.presentReady, mbCount: this.mbCount, jackpotValue: this.jackpotValue, lysDone: this.lysDone,
        drops: this.w.drops.map((d) => d.active), kickback: this.w.kickbackLit, t: Date.now(),
      };
    }
    restore(o) {
      const keys = ['score', 'ball', 'extraBalls', 'bonus', 'bonusX', 'letters', 'presents', 'jumps', 'bestJump', 'orbits', 'extraBallLit', 'extraBallGiven', 'presentReady', 'mbCount', 'jackpotValue', 'lysDone'];
      for (const k of keys) if (o[k] !== undefined) this[k] = o[k];
      if (Array.isArray(o.lanes)) this.lanes = o.lanes.slice(0, 3);
      if (Array.isArray(o.lys)) this.lys = o.lys.slice(0, 3);
      if (Array.isArray(o.drops)) this.w.drops.forEach((d, i) => { d.active = o.drops[i] !== false; });
      if (this.w.drops.every((d) => !d.active)) for (const d of this.w.drops) d.active = true;
      if (o.kickback !== undefined) this.w.kickbackLit = !!o.kickback;
      this.ballSaveArmed = true;
      this.restored = true;
    }

    // what is worth shooting for right now: text for the display + shots whose arrows flash
    goals() {
      if (this.over) return { text: 'GAME OVER', shots: [] };
      if (this.tilted) return { text: 'TILT', shots: [] };
      if (this.state === 'serve' && this.ballInLane() && !this.laneBallAuto()) return { text: 'HOLD, THEN RELEASE', shots: ['plunger'] };
      if (this.multiball) return this.jackpotLit ? { text: 'SKI JUMP = JACKPOT!', shots: ['ramp'] } : { text: 'CHIMNEY RELIGHTS JACKPOT', shots: ['saucer', 'orbit'] };
      if (this.letters >= LETTERS.length) return { text: 'SHOOT THE CHIMNEY!', shots: ['saucer'] };
      if (this.extraBallLit) return { text: 'EXTRA BALL: SLEIGH ORBIT', shots: ['orbit'] };
      if (this.presentReady) return { text: 'PRESENT: SHOOT CHIMNEY', shots: ['saucer'] };
      const down = this.w.drops.filter((d) => !d.active).length;
      if (down > 0) return { text: down === 2 ? 'HIT THE LAST PRESENT' : 'HIT ' + (3 - down) + ' MORE PRESENTS', shots: ['drops'] };
      if (this.lanes.filter(Boolean).length === 2) return { text: '1 MORE J-U-L LANE', shots: ['lanes'] };
      const rot = Math.floor(this.time / 4) % 3;
      return [
        { text: 'SHOOT THE SKI JUMP', shots: ['ramp'] },
        { text: 'HIT THE 3 PRESENTS', shots: ['drops'] },
        { text: 'RIDE THE SLEIGH ORBIT', shots: ['orbit'] },
      ][rot];
    }

    fx(type, data) { if (this.fxHook) this.fxHook(type, data || {}); }
    get easy() { return this.mode === 'easy'; }

    resetGameProgress() {
      this.letters = 0;
      this.presents = 0;
      this.jumps = 0;
      this.bestJump = 0;
      this.orbits = 0;
      this.extraBallLit = false;
      this.extraBallGiven = 0;
      this.multiball = false;
      this.mbCount = 0;
      this.jackpotValue = 250000;
      this.jackpots = 0;
      this.presentReady = false;
      this.lysDone = 0;
    }

    startBall(first) {
      this.bonus = 0;
      this.bonusX = 1;
      this.lanes = [false, false, false];
      this.lys = [false, false, false];
      this.tiltMeter = 0;
      this.tilted = false;
      this.w.flipperPower = true;
      this.w.kickbackLit = true;
      this.ballSave = 0;
      this.ballSaveArmed = true;
      this.skillLane = Math.floor(Math.random() * 3);
      this.skillLive = true;
      this.lastTop = -1;
      this.orbitT = -9;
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

    // ---------- input ----------
    flip(side, down) {
      const f = this.w.flippers[side];
      if (!f) return;
      const was = f.pressed;
      f.pressed = down;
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
          if (this.state === 'serve') this.state = 'play';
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
      this.ballSave = 0;
      this.stats.tilts++;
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

    awardLetter(src) {
      if (this.multiball || this.letters >= LETTERS.length) return;
      this.letters++;
      this.fx('letter', { n: this.letters, ch: LETTERS[this.letters - 1], src });
      if (this.letters >= LETTERS.length) this.fx('mbReady', {});
    }

    after(sec, fn) { this.timers.push({ t: sec, fn }); }

    onPhys(type, a, b, c) {
      const w = this.w;
      switch (type) {
        case 'bumper': this.add(1000, 100); this.fx('bumper', { id: a.id, x: a.x, y: a.y }); break;
        case 'sling': this.add(110, 10); this.fx('sling', { id: a.id, x: (a.ax + a.bx) / 2 }); break;
        case 'hit': this.fx('hit', { what: a, x: b.x, y: b.y, v: c }); break;
        case 'rollover': this.onRollover(a, b); break;
        case 'drop': this.onDrop(a, b); break;
        case 'standup': this.onStandup(a); break;
        case 'spin': this.add(this.orbitT > this.time - 3 ? 400 : 200, 20); this.fx('spin', {}); break;
        case 'spinStart': break;
        case 'trigger': this.onTrigger(a, b, c); break;
        case 'rampEnter': this.fx('rampEnter', { v: a }); break;
        case 'rampTop': this.onJump(a, b); break;
        case 'rampFail': this.stats.rampFails++; this.fx('rampFail', {}); break;
        case 'rampLand': this.fx('rampLand', {}); break;
        case 'rampExit': this.fx('rampExit', { x: a.x }); break;
        case 'saucer': this.onSaucer(a); break;
        case 'saucerEject': this.fx('saucerEject', {}); break;
        case 'kickback': this.add(5000, 0); this.fx('kickback', {}); break;
        case 'launch': break;
        case 'drain': this.onDrain(a); break;
        case 'escape': this.stats.escapes++; this.rescue(a, 'escape:' + b); break;
        default: break;
      }
    }

    onRollover(r, b) {
      if (r.group === 'top') {
        const i = ['J', 'U', 'Lt'].indexOf(r.id);
        if (this.skillLive && b.age < 8) {
          this.skillLive = false;
          if (i === this.skillLane) { this.add(75000, 2000); this.fx('skill', { lane: i }); }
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
          this.awardLetter('jul');
        }
      } else if (r.group === 'inlane') {
        this.add(1000, 500); this.fx('inlane', { id: r.id });
      } else if (r.group === 'outlane') {
        this.add(5000, 0); this.fx('outlane', { id: r.id, kick: r.id === 'outL' && this.w.kickbackLit });
      }
    }

    onDrop(s) {
      this.add(5000, 1000);
      this.fx('drop', { id: s.id });
      if (this.w.drops.every((d) => !d.active)) {
        this.add(25000, 5000);
        this.presentReady = true;
        this.fx('bank', {});
        this.awardLetter('gaver');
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
      const i = ['L', 'Y', 'S'].indexOf(s.id);
      this.add(5000, 500);
      this.lys[i] = true;
      this.fx('standup', { id: s.id });
      if (this.lys.every(Boolean)) {
        this.lysDone++;
        this.add(25000, 2500);
        this.fx('lysDone', {});
        this.after(0.5, () => { this.lys = [false, false, false]; });
        this.awardLetter('lys');
      }
    }

    onTrigger(id, b, v) {
      if (id === 'orbitIn') { this.orbitT = this.time; this.fx('orbitIn', {}); }
      else if (id === 'orbitTop') {
        if (this.time - this.orbitT < 3) {
          this.orbitT = -9;
          this.orbits++;
          this.stats.orbits++;
          const val = 20000 * Math.min(5, this.orbits);
          this.add(val, 2000);
          this.fx('orbit', { n: this.orbits, val });
          if (this.extraBallLit) {
            this.extraBallLit = false;
            this.extraBalls++;
            this.extraBallGiven++;
            this.stats.extraBalls++;
            this.fx('extraBall', {});
          }
          if (this.multiball) this.relightJackpot();
          else this.awardLetter('orbit');
        }
      } else if (id === 'laneExit') {
        if (this.state === 'serve') this.state = 'play';
        if (this.ballSaveArmed && !this.tilted) {
          this.ballSaveArmed = false;
          this.ballSave = this.easy ? 25 : this.ball === 1 ? 15 : 10;
        }
      }
    }

    onJump(b, v) {
      this.jumps++;
      this.stats.ramps++;
      const m = Math.round(Math.min(147.5, 88 + v * 0.065 + Math.random() * 2.5) * 10) / 10;
      const record = m > this.bestJump;
      if (record) this.bestJump = m;
      this.add(10000 + Math.round(m) * 500, 3000);
      this.fx('jump', { m, record, n: this.jumps });
      if (this.multiball && this.jackpotLit) {
        this.jackpots++;
        this.stats.jackpots++;
        this.add(this.jackpotValue, 0);
        this.fx('jackpot', { value: this.jackpotValue });
        this.jackpotValue += 100000;
        this.jackpotLit = false;
        this.after(this.easy ? 0.5 : 4, () => { if (this.multiball) this.relightJackpot(); });
      } else if (!this.multiball) this.awardLetter('jump');
    }

    relightJackpot() {
      if (!this.jackpotLit) { this.jackpotLit = true; this.fx('jackpotLit', {}); }
    }

    onSaucer(b) {
      this.stats.saucers++;
      const w = this.w;
      let hold = 1.0;
      if (this.tilted) hold = 0.6;
      else if (this.letters >= LETTERS.length && !this.multiball) {
        this.startMultiball();
        hold = 2.6;
      } else if (this.presentReady) {
        this.presentReady = false;
        this.presents++;
        const val = 25000 * Math.min(8, this.presents);
        this.add(val, 5000);
        this.fx('present', { n: this.presents, val });
        this.awardLetter('present');
        if (this.presents === 3 && !this.extraBallLit && this.extraBallGiven === 0) {
          this.extraBallLit = true;
          this.fx('extraBallLit', {});
        }
        hold = 1.8;
      } else if (this.multiball) {
        this.add(50000, 0);
        this.relightJackpot();
        this.fx('chimney', { mb: true });
      } else {
        this.add(5000, 500);
        this.fx('chimney', {});
      }
      this.saucerHold = hold;
    }

    startMultiball() {
      this.multiball = true;
      this.mbCount++;
      this.stats.multiballs++;
      this.letters = 0;
      this.jackpotLit = true;
      this.fx('mbStart', {});
      this.ballSave = Math.max(this.ballSave, this.easy ? 20 : 12);
      // two more balls through the shooter lane
      this.scheduleServe(0.8);
      this.scheduleServe(1.9);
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
      if (this.multiball) {
        if (this.w.balls.length <= 1 && !this.pendingServes()) {
          this.multiball = false;
          this.jackpotLit = false;
          this.fx('mbEnd', {});
        }
        if (this.w.balls.length > 0 || this.pendingServes()) return;
      }
      if (this.w.balls.length > 0 || this.pendingServes()) return;
      // ball over
      this.state = 'drained';
      this.multiball = false;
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
        b.mode = 'saucer'; b.x = S.x; b.y = S.y; b.vx = 0; b.vy = 0; S.ball = b; this.saucerHold = 0.8;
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
      // plunger
      const w = this.w;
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
      // saucer
      if (w.saucer.ball) {
        this.saucerHold -= dt;
        if (this.saucerHold <= 0) w.ejectSaucer();
      }
      this.stepPhysics(dt);
      this.checkStuck(dt);
    }

    stepPhysics(dt) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= PHYS_DT && n < 64) { this.w.step(PHYS_DT); this.acc -= PHYS_DT; n++; }
      if (n >= 64) this.acc = 0;
    }

    checkStuck(dt) {
      const w = this.w;
      for (const b of w.balls) {
        if (b.mode !== 'play' || w.inLane(b)) { b.stuckT = 0; b.ax = b.x; b.ay = b.y; continue; }
        // forget an earlier nudge once the ball has really travelled away from that spot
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
      for (let i = 0; i < 2; i++) {
        const f = w.flippers[i];
        if (this.hold[i] > 0) { this.hold[i] -= dt; if (this.hold[i] <= 0) g.flip(i, false); continue; }
        for (const b of w.balls) {
          if (b.mode !== 'play') continue;
          const dx = b.x - f.x, dy = b.y - f.y;
          const d = Math.hypot(dx, dy);
          if (d > f.len + 9 || d < 4) continue;
          const along = (dx * f.dx + dy * f.dy) / f.len;
          if (along < 0.25 || along > 1.15) continue;
          if (b.vy < -80) continue;
          if (Math.random() > this.skill) continue;
          g.flip(i, true);
          this.hold[i] = 0.18 + Math.random() * 0.1;
          break;
        }
      }
      if (g.ballInLane() && !g.laneBallAuto() && w.balls.some((b) => w.ballOnPlunger(b))) {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (!this.pulling) { this.pulling = true; this.target = 0.62 + Math.random() * 0.38; g.plunger(true); }
          if (w.plungerPull >= this.target) { g.plunger(false); this.pulling = false; this.wait = 0.5 + Math.random(); }
        }
      }
    }
  }

  G.Game = Game;
  G.Bot = Bot;
  G.LETTERS = LETTERS;
})();
