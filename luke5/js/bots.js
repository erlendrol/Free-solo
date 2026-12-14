'use strict';
/* BOTS — simulated players with a human model, driving the same Controls as a finger does (press / move / release).
   Used by the tests (skill gradient, control-scheme comparison), for the CPU rivals' jumps and for demos.
   A bot perceives the jump with a reaction delay and noise, times the take-off with a personal error, re-touches
   after a delay, steers the attack angle towards a plan (none / constant / the attack-float-land schedule), reacts
   (or not) to gusts, and starts the landing at a noisy time before the snow.

   Skill levels (G.BOT_SKILLS): random, novice, good, expert. Rivals blend between good and expert. */
(function () {
  const G = (window.G = window.G || {});
  const gauss = (rng) => { let u = 0; for (let i = 0; i < 6; i++) u += rng(); return (u - 3) * 1.41; };

  // the "attack - float - land" schedule (attack angle by flight progress x/K); found with an optimiser over the sim
  G.PLAN_EXPERT = [[0, 20], [0.25, 26], [0.5, 33], [0.75, 38], [1.0, 32]];
  G.PLAN_GOOD = [[0, 25], [0.4, 29], [0.8, 33], [1.0, 31]];
  G.planAt = (plan, u) => {
    if (u <= plan[0][0]) return plan[0][1];
    for (let i = 1; i < plan.length; i++) if (u <= plan[i][0]) { const f = (u - plan[i - 1][0]) / (plan[i][0] - plan[i - 1][0]); return plan[i - 1][1] + (plan[i][1] - plan[i - 1][1]) * f; }
    return plan[plan.length - 1][1];
  };

  G.BOT_SKILLS = {
    // tBias/tSd: take-off error (s, + = late); retouch: s after the take-off; react: s; aNoise: deg; prep: s before the
    // snow; plan: attack-angle plan; gain: how hard they correct an angle error; gust: reacts to gusts; wait: picks
    // the wind at the gate; motor: finger noise (px)
    random: { random: true },
    // (balance scheme: corr = seconds between corrections, bgain = share of the error corrected, antic = how much of
    // the drift they anticipate, over = random over/undershoot of a correction)
    novice: { tBias: -0.04, tSd: 0.075, retouch: [0.42, 0.14], react: 0.38, aNoise: 6, prep: [0.75, 0.4], plan: null, gain: 0, gust: false, wait: false, motor: 6, corr: 0.36, bgain: 0.6, antic: 0, over: 0.4, two: 0 },
    good: { tBias: -0.012, tSd: 0.034, retouch: [0.24, 0.06], react: 0.26, aNoise: 3, prep: [0.48, 0.16], plan: 'good', gain: 0.5, gust: true, wait: false, motor: 3, corr: 0.24, bgain: 0.75, antic: 0.5, over: 0.25, two: 0.5 },
    expert: { tBias: -0.002, tSd: 0.016, retouch: [0.16, 0.03], react: 0.19, aNoise: 1.5, prep: [0.4, 0.07], plan: 'expert', gain: 0.8, gust: true, wait: true, motor: 1.5, corr: 0.14, bgain: 0.85, antic: 1, over: 0.12, two: 1 },
  };
  // a skill between two levels (0 = a, 1 = b)
  G.blendSkill = function (a, b, f) {
    const A = G.BOT_SKILLS[a], B = G.BOT_SKILLS[b], o = {};
    for (const k in A) {
      if (Array.isArray(A[k])) o[k] = A[k].map((v, i) => G.lerp(v, B[k][i], f));
      else if (typeof A[k] === 'number') o[k] = G.lerp(A[k], B[k], f);
      else o[k] = f < 0.5 ? A[k] : B[k];
    }
    o.planMix = f;
    return o;
  };

  class Bot {
    // J: Jump, C: Controls (same jump), skill: name or object, seed
    constructor(J, C, skill, seed) {
      this.J = J; this.C = C;
      this.S = typeof skill === 'string' ? G.BOT_SKILLS[skill] : skill;
      this.rng = G.RNG((seed || 1) * 2654435761 + 99);
      const S = this.S, r = this.rng;
      this.hist = [];
      this.fy = 300;                         // finger y (px)
      this.state = 'gate';
      this.tErr = S.random ? 0 : (S.tBias || 0) + gauss(r) * (S.tSd || 0);
      this.retouch = S.random ? 0 : Math.max(0.08, S.retouch[0] + gauss(r) * S.retouch[1]);
      this.prepAt = S.random ? 0 : Math.max(0.05, S.prep[0] + gauss(r) * S.prep[1]);
      this.startAt = 0.2 + r() * 1.2;
      this.nextToggle = 0.3 + r();
      this.lastPulse = 0; this.tapLen = 0.1; this.moves = [];
    }
    plan(u) {
      const S = this.S;
      if (!S.plan) return null;
      if (S.planMix != null) return G.lerp(G.planAt(G.PLAN_GOOD, u), G.planAt(G.PLAN_EXPERT, u), S.planMix);
      return G.planAt(S.plan === 'expert' ? G.PLAN_EXPERT : G.PLAN_GOOD, u);
    }
    // call once per sim step, before J.step()
    step(dt) {
      const J = this.J, C = this.C, S = this.S, r = this.rng;
      if (S.random) return this.stepRandom(dt);
      // (what a player sees of the flight: the body's attitude; in the balance scheme that is what they steer)
      this.hist.push([J.t, C.scheme === 'balance' && J.bal != null ? J.bal : J.alpha, J.timeToTouch(), J.timeToEdge()]);
      if (this.hist.length > 120) this.hist.shift();
      const seen = this.seen(S.react);
      switch (J.phase) {
        case 'gate': {
          if (!J.isGreen()) break;
          const waited = J.t - J.greenAt;
          let go = waited >= this.startAt;
          if (S.wait) {
            // wait (up to ~8 s) for the anemometers to show a head wind better than the jump's average
            const m = J.meanWind();
            go = waited >= this.startAt && (m >= J.cond.wind + 0.15 || waited > 7.5);
          }
          if (go && !C.down) C.press(this.fy);
          break;
        }
        case 'inrun': {
          if (!C.down && J.tucked === false && J.jumpT == null) C.press(this.fy);
          // release at the planned moment: tErr after the best moment (negative = before the edge)
          const e = G.JP.T_OPT + this.tErr;
          if (C.down && e < 0 && J.timeToEdge() <= -e) { C.release(); this.relT = J.t; }
          break;
        }
        case 'air': {
          const e = G.JP.T_OPT + this.tErr;
          // (a release planned a hair before the edge that fell between two steps goes now)
          if (C.down && J.jumpT == null && J.edgeT != null && this.relT == null && J.t - J.edgeT >= Math.max(0, e)) { C.release(); this.relT = J.t; break; }
          if (J.landT != null) {
            if (C.down && C.scheme !== 'pulse') C.release();
            else if (this.twoTap && !C.down) { this.twoTap = false; C.press(this.fy); C.release(); }
            break;
          }
          const sinceRel = this.relT == null ? J.airT : J.t - this.relT;
          if (C.scheme === 'glide') this.flyGlide(sinceRel, seen, dt);
          else if (C.scheme === 'balance') this.flyBalance(sinceRel, seen, dt);
          else this.flyPulse(sinceRel, seen, dt);
          break;
        }
        default: if (C.down) C.release(); break;
      }
    }
    seen(delay) {
      const h = this.hist, t = this.J.t - delay;
      for (let i = h.length - 1; i >= 0; i--) if (h[i][0] <= t) return h[i];
      return h[0];
    }
    want(J) {
      const S = this.S, u = G.clamp(J.x / J.hill.K, 0, 1.1);
      let a = this.plan(u);
      return a == null ? null : a;
    }
    flyGlide(sinceRel, seen, dt) {
      const J = this.J, C = this.C, S = this.S, r = this.rng;
      if (!C.down) {
        if (this.twoTap && J.landT != null) { this.twoTap = false; C.press(this.fy); C.release(); return; }
        if (sinceRel >= this.retouch && J.landT == null) { this.fy = 300; C.press(this.fy); this.ref = this.fy; }
        return;
      }
      if (this.ref == null) this.ref = this.fy;
      // landing: lift the finger when the snow is prepAt away (as seen, with the reaction delay)
      const ttt = seen[2] - S.react * 0.6;
      if (J.airT > 0.8 && ttt < this.prepAt) { this.twoTap = J.x > J.hill.hsX * (1 - 0.02 * (S.two || 0)) && r() < (S.two || 0); C.release(); return; }
      const want = this.want(J);
      let lean = 0;
      if (want != null) {
        const perceived = seen[1] + gauss(r) * S.aNoise;
        lean = (G.JP.NEUTRAL - want) / G.JP.LEAN_RANGE;
        // feedback on the angle error (a gust pushing the tips down = pull back)
        if (S.gust) lean += S.gain * (perceived - want) / G.JP.LEAN_RANGE;
        lean = G.clamp(lean, -1, 1);
      }
      const target = this.ref - lean * (C.R + C.dead) + gauss(r) * S.motor * C.R / 64;
      const maxStep = 600 * dt;
      this.fy += G.clamp(target - this.fy, -maxStep, maxStep);
      C.move(this.fy);
    }
    // balance: discrete nudges of the finger (a human corrects in small steps), reaction delay, perception noise
    flyBalance(sinceRel, seen, dt) {
      const J = this.J, C = this.C, S = this.S, r = this.rng;
      if (!C.down) {
        if (this.twoTap && J.landT != null) { this.twoTap = false; C.press(this.fy); C.release(); return; }
        if (sinceRel >= this.retouch && J.landT == null) { this.fy = 300; C.press(this.fy); this.nextCorr = J.t + S.corr * 0.5; this.moveTo = null; }
        return;
      }
      const ttt = seen[2] - S.react * 0.6;
      if (J.airT > 0.8 && ttt < this.prepAt) {
        // far past HS a careful jumper chooses the safe two-footed landing (lift + quick tap)
        this.twoTap = J.x > J.hill.hsX * (1 - 0.02 * (S.two || 0)) && r() < (S.two || 0);
        C.release(); return;
      }
      // the finger glides towards where the last decision put it (every move is remembered: a human knows what
      // they just did, so corrections still on their way through the reaction delay are not repeated)
      if (this.moveTo != null) { const st = 700 * dt, d = G.clamp(this.moveTo - this.fy, -st, st); this.fy += d; C.move(this.fy); this.moves.push([J.t, d * C.sens]); if (Math.abs(this.moveTo - this.fy) < 0.5) this.moveTo = null; }
      if (J.t < (this.nextCorr || 0) || this.moveTo != null) return;
      this.nextCorr = J.t + S.corr * (0.7 + r() * 0.6);
      if (J.bal == null) return;
      const want = this.want(J) == null ? G.JP.NEUTRAL - 2 + gauss(r) * 3 : this.want(J);
      const pending = this.moves.reduce((a, m) => a + (m[0] > J.t - S.react ? m[1] : 0), 0);
      this.moves = this.moves.filter((m) => m[0] > J.t - 1);
      const perceived = seen[1] + pending + gauss(r) * S.aNoise;
      const older = this.seen(S.react + 0.15);
      const rate = J.bal != null && older ? (seen[1] - older[1]) / 0.15 : 0;
      const err = want - (perceived + rate * S.antic * S.corr);
      if (Math.abs(err) < 1) return;
      const deg = err * S.bgain * (1 + gauss(r) * S.over);
      this.moveTo = this.fy + deg / C.sens + gauss(r) * S.motor;
    }
    flyPulse(sinceRel, seen, dt) {
      const J = this.J, C = this.C, S = this.S, r = this.rng;
      const ttt = seen[2] - S.react * 0.6;
      if (J.airT > 0.7 && ttt < Math.min(0.55, this.prepAt) && J.landT == null) {
        // the landing press (needs a fresh press)
        if (C.down) { C.release(); return; }
        C.press(this.fy); C.release(); return;
      }
      if (sinceRel < this.retouch) return;
      // a human with a reaction delay steers an integrating control with short taps, not long holds
      const want = this.want(J) == null ? G.JP.NEUTRAL - 2 : this.want(J);
      const perceived = seen[1] + gauss(r) * S.aNoise;
      const band = 1.5 + S.aNoise * 0.5;
      if (C.down && J.t - this.lastPulse >= this.tapLen) C.release();
      else if (!C.down && perceived > want + band && J.t - this.lastPulse > this.tapLen + S.react * 0.8) {
        C.press(this.fy); this.lastPulse = J.t;
        this.tapLen = G.clamp(0.04 + (perceived - want) * 0.012 + gauss(r) * 0.02, 0.04, 0.25);
      }
    }
    stepRandom(dt) {
      const J = this.J, C = this.C, r = this.rng;
      if (J.phase === 'gate') { if (J.isGreen() && J.t - J.greenAt > this.startAt && !C.down) C.press(300); return; }
      this.nextToggle -= dt;
      if (this.nextToggle <= 0) {
        if (C.down) C.release(); else C.press(250 + r() * 100);
        this.nextToggle = 0.05 + r() * 1.4;
      }
      if (C.down && r() < 0.1) C.move(200 + r() * 200);
    }
  }
  G.Bot = Bot;

  // play a whole jump with a bot (CPU rivals, tests). o: { hill, gate, seed, cond, scheme, skill, jumper }
  G.botJump = function (o) {
    const J = new G.Jump(o);
    const C = new G.Controls(J, o.scheme || 'glide');
    const B = new Bot(J, C, o.skill || 'good', o.seed);
    let n = 0;
    while (J.phase !== 'done' && n++ < 120 * 60) { B.step(G.Jump.STEP); C.tick(); J.step(G.Jump.STEP); }
    J.bot = B; J.ctl = C;
    return J;
  };
})();
