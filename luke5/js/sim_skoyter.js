'use strict';
/* SKØYTER 500 M — pure logic (also runs in node). Two skaters race side by side.
   Each skater has two feet (left/right half of their touch area):
     straights: alternate left/right on the rhythm — a push lands best when the previous stride has run its
                course (the ring on the next foot shows it). Too quick = slip, same foot twice = nothing.
     curves:    press as you enter the curve and keep holding = lean in (crossovers go by themselves);
                release as you come out = a slingshot. Not leaning = you drift wide and lose speed.
   Start: "PÅ PLASS – KLAR – shot". A press after KLAR but before the shot is a false start. */
(function () {
  const G = (window.G = window.G || {});
  const STEP = 1 / 120;
  // the 500 m: start straight, inner curve, back straight (lane change), outer curve, finishing straight
  const TRACK = (G.SKATE_TRACK = [
    { t: 's', s0: 0, len: 100 }, { t: 'c', s0: 100, len: 80 }, { t: 's', s0: 180, len: 110 },
    { t: 'c', s0: 290, len: 80 }, { t: 's', s0: 370, len: 130 },
  ]);
  const LEN = (G.SKATE_LEN = 500);
  const K = (G.SKATE_K = { C0: 0.22, C1: 0.0042, P0: 2.5, VMAX: 19.5, WIDE: 1.25, LEAN_SAVE: 0.42, CROSS: 0.62, QX: 2 });
  G.skateT = (v) => 0.24 + 0.012 * v;       // the stride rhythm (s) at speed v (m/s)
  G.skateSeg = (s) => { for (let i = TRACK.length - 1; i >= 0; i--) if (s >= TRACK[i].s0) return i; return 0; };

  class Skater {
    constructor(i) {
      this.i = i; this.s = 0; this.v = 0; this.lastFoot = -1; this.lastPush = -1e9; this.slipT = 0;
      this.lean = null; this.held = 0; this.falseStarts = 0; this.time = null; this.split = null;
      this.firstPush = true; this.lastInput = 0; this.auto = false; this.autoT = 0; this.q = 0; this.pushes = 0;
      this.qSum = 0; this.slips = 0; this.wides = 0; this.slings = 0; this.lane = i % 2; this.dist = 0; this.stride = 0;
      this.curveDone = {};
    }
  }

  class SkateSim {
    constructor(o) {
      o = o || {};
      this.rng = G.RNG(o.seed || 1);
      this.n = o.n || 2;
      this.k = this.n;
      this.sk = [];
      for (let i = 0; i < this.n; i++) this.sk.push(new Skater(i));
      this.events = [];
      this.t = 0; this.acc = 0;
      this.autoHelp = o.autoHelp !== false;    // a skater who does nothing still crawls round (no soft-lock)
      this.restart(true);
    }
    restart(first) {
      this.phase = 'ready';     // ready -> set -> race -> over
      this.t = 0;
      this.tSet = 1.3;
      this.tGun = this.tSet + 1.0 + this.rng() * 0.9;
      this.tStart = null;
      for (const k of this.sk) { const f = k.falseStarts; Object.assign(k, new Skater(k.i)); k.falseStarts = f; }
      if (!first) this.events.push({ type: 'restart' });
    }
    // input: a foot press (0 = left, 1 = right) and the number of fingers held on this skater's area
    press(i, foot) {
      const k = this.sk[i];
      if (!k || k.time != null) return;
      k.lastInput = this.t;
      if (this.phase === 'ready') return;
      if (this.phase === 'set') {
        if (k.falseStarts >= 2) return;           // after two false starts the gun is simply waited for
        k.falseStarts++;
        this.events.push({ type: 'false', i, n: k.falseStarts });
        this.restart(false);
        return;
      }
      if (this.phase !== 'race') return;
      this.stride(k, foot, false);
    }
    setHeld(i, n) {
      const k = this.sk[i];
      if (!k) return;
      const was = k.held;
      k.held = n;
      if (was > 0 && n === 0 && this.phase === 'race') this.releaseLean(k);
    }
    // what the next correct action is (for the hint rings): 'foot' (with which), 'lean', 'hold', 'release'
    want(i) {
      const k = this.sk[i];
      const seg = G.skateSeg(k.s), S = TRACK[seg];
      const nxt = TRACK[seg + 1];
      if (k.lean) {
        if (k.s < TRACK[k.lean.seg].s0) return { act: 'hold', q: k.lean.q };
        return { act: S.t === 'c' ? (this.exitIn(k) < 0.35 ? 'release' : 'hold') : 'release', q: k.lean.q };
      }
      if (nxt && nxt.t === 'c' && k.v > 0.5 && (nxt.s0 - k.s) / k.v < 0.55) return { act: 'lean', tIn: (nxt.s0 - k.s) / k.v };
      if (S.t === 'c') return { act: 'lean', tIn: 0 };
      const T = G.skateT(k.v);
      return { act: 'foot', foot: k.lastFoot === 0 ? 1 : k.lastFoot === 1 ? 0 : -1, phase: G.clamp((this.t - k.lastPush) / T, 0, 2), T };
    }
    exitIn(k) { const S = TRACK[G.skateSeg(k.s)]; return k.v > 0.3 ? (S.s0 + S.len - k.s) / k.v : 99; }
    stride(k, foot, auto) {
      const t = this.t;
      const seg = G.skateSeg(k.s), S = TRACK[seg], nxt = TRACK[seg + 1];
      // presses near/in a curve start the lean instead of a stride
      const tIn = nxt && nxt.t === 'c' && k.v > 0.5 ? (nxt.s0 - k.s) / k.v : 99;
      if (!k.lean && (tIn < 0.45 || (S.t === 'c' && !k.curveDone[seg]))) {
        const cs = S.t === 'c' ? seg : seg + 1;
        const d = S.t === 'c' ? (k.s - S.s0) / Math.max(1, k.v) : -tIn;    // seconds after the curve start
        const q = G.clamp(1 - (Math.abs(d) - 0.08) / 0.4, auto ? 0.2 : 0.1, 1);
        k.lean = { seg: cs, q, d, cross: t }; k.lastGood = t;
        if (!auto) k.auto = false;
        k.curveDone[cs] = true;
        this.events.push({ type: 'lean', i: k.i, q, d });
        return;
      }
      if (S.t === 'c') {
        // inside a curve without the lean: only weak, scrabbling crossovers (never a dead stop)
        if (k.slipT > 0 || t - k.lastPush < 0.25) return;
        k.v += K.P0 * 0.25 * Math.max(0, 1 - k.v / K.VMAX) * 0.5;
        k.lastPush = t; k.stride++;
        this.events.push({ type: 'cross', i: k.i, weak: true });
        return;
      }
      if (k.lean) return;           // still holding out of the curve
      if (k.slipT > 0) return;
      const T = G.skateT(k.v);
      let q;
      if (k.firstPush) {
        const rt = t - this.tStart;
        q = auto ? 0.3 : G.clamp(1 - (rt - 0.12) / 0.5, 0.3, 1);
        k.firstPush = false;
        this.events.push({ type: 'react', i: k.i, rt });
      } else if (k.lastFoot === -2) {
        q = 0.9;                     // first stride after a curve: either foot, no rhythm to keep yet
      } else {
        if (foot === k.lastFoot && !auto) { this.events.push({ type: 'wrong', i: k.i }); return; }
        const dt = t - k.lastPush;
        if (dt < 0.5 * T && !auto && k.v >= 6) {
          k.v = Math.max(0, k.v - 0.25); k.slipT = 0.25; k.lastPush = t; k.lastFoot = foot; k.slips++;
          this.events.push({ type: 'slip', i: k.i });
          return;
        }
        if (dt < 0.5 * T) q = 0.25;               // quick little running steps at low speed
        else if (dt >= T) q = Math.max(0.5, 1 - Math.max(0, dt - T - 0.05) / Math.max(0.6 * T, 0.32));     // late: a slow but steady skater still gets going
        else q = G.clamp(1 - Math.max(0, T - dt - 0.05) / (0.4 * T), 0, 1);
        if (auto) q = 0.3;
      }
      const dv = K.P0 * Math.pow(q, K.QX) * Math.max(0, 1 - k.v / K.VMAX);
      k.v += dv;
      k.lastPush = t; k.lastFoot = foot; k.q = q; k.pushes++; k.qSum += q; k.stride++; k.lastGood = t;
      if (!auto) k.auto = false;
      this.events.push({ type: 'push', i: k.i, foot, q, perfect: q > 0.93 });
    }
    releaseLean(k) {
      if (!k.lean) return;
      const S = TRACK[k.lean.seg];
      // let go before the curve even began: no harm done, the lean can be started again
      if (k.s < S.s0) { k.curveDone[k.lean.seg] = false; k.lean = null; return; }
      const dx = (k.s - (S.s0 + S.len)) / Math.max(1, k.v);    // seconds after the curve exit
      if (dx >= -0.35 && dx <= 0.3) {
        const q = G.clamp(1 - (Math.abs(dx) - 0.06) / 0.3, 0, 1);
        const dv = 0.75 * q * k.lean.q;
        k.v += dv; k.slings++;
        this.events.push({ type: 'sling', i: k.i, q, dv });
      } else if (dx < -0.35) {
        this.events.push({ type: 'early', i: k.i });
      }
      k.lean = null;
      k.lastFoot = -2; k.lastPush = this.t;
    }
    update(dt) {
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
    }
    step(dt) {
      this.t += dt;
      if (this.phase === 'ready' && this.t >= this.tSet) { this.phase = 'set'; this.events.push({ type: 'set' }); }
      if (this.phase === 'set' && this.t >= this.tGun) { this.phase = 'race'; this.tStart = this.t; this.events.push({ type: 'gun' }); for (const k of this.sk) k.lastInput = this.t; }
      if (this.phase !== 'race' && this.phase !== 'over') return;
      let allDone = true;
      for (const k of this.sk) {
        if (k.slipT > 0) k.slipT -= dt;
        const seg = G.skateSeg(k.s), S = TRACK[seg];
        let decel = K.C0 + K.C1 * k.v * k.v;
        if (S.t === 'c' && k.time == null) {
          if (k.lean && k.lean.seg === seg) {
            decel *= 1 - K.LEAN_SAVE * k.lean.q;
            // crossovers go by themselves while leaning
            const T = G.skateT(k.v) * 1.1;
            if (this.t - k.lean.cross >= T) {
              k.lean.cross = this.t;
              k.v += K.CROSS * K.P0 * k.lean.q * Math.max(0, 1 - k.v / K.VMAX) * 0.45;
              k.stride++; k.lastGood = this.t;
              this.events.push({ type: 'cross', i: k.i });
            }
          } else if (this.exitIn(k) > 0.3) {
            decel += K.WIDE;
            if (k.wideFlag !== seg && (k.s - S.s0) / Math.max(1, k.v) > 0.3) { k.wideFlag = seg; k.wides++; this.events.push({ type: 'wide', i: k.i }); }
          }
        }
        // the lean ends a little after the curve if the finger is still down
        if (k.lean && k.s > TRACK[k.lean.seg].s0 + TRACK[k.lean.seg].len + Math.max(1, k.v) * 0.3) { k.lean = null; k.lastFoot = -2; k.lastPush = this.t; }
        if (k.time != null) decel = 1.2 + 0.02 * k.v * k.v;
        k.v = Math.max(0, k.v - decel * dt);
        // help for a skater who stopped pressing (children, a phone ringing): a slow automatic shuffle
        if (this.autoHelp && k.time == null && this.phase === 'race' && (k.auto || this.t - Math.max(k.lastGood || 0, this.tStart) > 2.5)) {
          k.auto = true;
          k.autoT -= dt;
          if (k.autoT <= 0) {
            k.autoT = 0.7;
            const S2 = TRACK[G.skateSeg(k.s)];
            if (k.lean && S2.t !== 'c' && k.s > TRACK[k.lean.seg].s0) { k.lean = null; k.lastFoot = -2; }
            this.stride(k, k.lastFoot === 0 ? 1 : 0, true);
          }
        }
        const s0 = k.s;
        k.s += k.v * dt;
        k.dist += k.v * dt;
        if (k.split == null && s0 < 100 && k.s >= 100) { k.split = this.t - (k.s - 100) / Math.max(0.1, k.v) - this.tStart; this.events.push({ type: 'split', i: k.i, t: k.split }); }
        if (k.time == null && k.s >= LEN) {
          k.time = this.t - (k.s - LEN) / Math.max(0.1, k.v) - this.tStart;
          k.lean = null;
          this.events.push({ type: 'finish', i: k.i, time: k.time });
        }
        if (k.time == null && this.t - this.tStart > 120) { k.time = 120; k.dnf = true; this.events.push({ type: 'finish', i: k.i, time: 120 }); }
        if (k.time == null) allDone = false;
        // lane: the skaters swap lanes on the back straight
        const ln = k.s > 200 && k.s < 280 ? G.smooth((k.s - 200) / 80) : k.s >= 280 ? 1 : 0;
        k.laneY = (k.i % 2) ? 1 - ln : ln;
      }
      if (allDone && this.phase === 'race') { this.phase = 'over'; this.tOver = this.t; this.events.push({ type: 'over' }); }
    }
  }
  G.SkateSim = SkateSim;

  // ---------- CPU / test bot for one skater ----------
  const BOT = [
    { rt: 0.16, sd: 0.12, lean: 0.24, rel: 0.24, wrong: 0.02 },
    { rt: 0.1, sd: 0.075, lean: 0.15, rel: 0.15, wrong: 0.008 },
    { rt: 0.06, sd: 0.042, lean: 0.08, rel: 0.08, wrong: 0.0 },
  ];
  class SkateBot {
    constructor(sim, i, level, seed, skill) {
      this.sim = sim; this.i = i;
      const P = Object.assign({}, BOT[G.clamp(level == null ? 1 : level, 0, 2)]);
      const kk = 1 - (skill || 0) * 6;
      for (const key of ['sd', 'lean', 'rel']) P[key] *= kk;
      this.P = P;
      this.r = G.RNG(seed || 3);
      this.plan();
    }
    plan() {
      this.rt = 0.16 + Math.abs(this.r.gauss()) * this.P.rt;
      this.off = this.r.gauss() * this.P.sd;
      this.leanAt = this.r.gauss() * this.P.lean;
      this.relAt = this.r.gauss() * this.P.rel;
      this.holding = false;
    }
    update() {
      const s = this.sim, k = s.sk[this.i];
      if (k.time != null) { if (this.holding) { this.holding = false; s.setHeld(this.i, 0); } return; }
      if (s.phase !== 'race') { this.started = false; this.holding = false; return; }
      if (!this.started) { if (s.t - s.tStart >= this.rt) { this.started = true; s.press(this.i, 0); this.plan(); } return; }
      const w = s.want(this.i);
      if (w.act === 'lean') {
        const S = TRACK[G.skateSeg(k.s)];
        const late = S.t === 'c' ? (k.s - S.s0) / Math.max(1, k.v) : -w.tIn;
        if (late >= this.leanAt) {
          if (!this.holding) { this.holding = true; s.setHeld(this.i, 1); s.press(this.i, 0); this.relAt = this.r.gauss() * this.P.rel; }
        }
        return;
      }
      if (w.act === 'hold' || w.act === 'release') {
        if (!this.holding) { this.holding = true; s.setHeld(this.i, 1); }
        const onStraight = TRACK[G.skateSeg(k.s)].t !== 'c' && k.s > TRACK[k.lean ? k.lean.seg : 0].s0;
        if ((TRACK[G.skateSeg(k.s)].t === 'c' && s.exitIn(k) <= -this.relAt) || (w.act === 'release' && onStraight)) { this.holding = false; s.setHeld(this.i, 0); this.leanAt = this.r.gauss() * this.P.lean; }
        return;
      }
      if (this.holding) { this.holding = false; s.setHeld(this.i, 0); }
      if (w.act === 'foot') {
        if (k.lastFoot === -2) { s.press(this.i, 0); return; }
        if (s.t - k.lastPush >= w.T + this.off) {
          const foot = this.r() < this.P.wrong ? k.lastFoot : (k.lastFoot === 0 ? 1 : 0);
          s.press(this.i, foot);
          this.off = this.r.gauss() * this.P.sd;
        }
      }
    }
  }
  G.SkateBot = SkateBot;
})();
