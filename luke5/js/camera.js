'use strict';
/* CAMERA — the TV director. Live: GATE (beside the bench) -> INRUN (behind and above, the edge rushing at you) ->
   TAKE-OFF (side camera at the table, a short slow-motion beat on a good pop) -> WIRE-CAM (flies alongside the jumper,
   from the +z side so the flight goes left to right; drops towards the snow for the landing) -> OUTRUN (stadium
   camera, crowd in front) -> RESULT (close-up). Replays use the recorded frames from several angles.
   Springs smooth the moving cameras; cuts snap them. Shake from speed, the transition curve and the landing. */
(function () {
  const G = window.G;
  const V3 = G.v3;

  class Spring {
    constructor(k) { this.k = k || 6; this.p = null; this.v = [0, 0, 0]; }
    snap(p) { this.p = p.slice(); this.v = [0, 0, 0]; }
    step(t, dt) {
      if (!this.p) { this.snap(t); return this.p; }
      const k = this.k, c = 2 * Math.sqrt(k * k) ;
      for (let i = 0; i < 3; i++) {
        const a = (t[i] - this.p[i]) * k * k - this.v[i] * c;
        this.v[i] += a * dt; this.p[i] += this.v[i] * dt;
      }
      return this.p;
    }
  }

  class Director {
    constructor(H, V) {
      this.H = H; this.V = V;
      this.shot = 'gate'; this.shotT = 0;
      this.eye = new Spring(5); this.at = new Spring(7);
      this.fov = 50; this.roll = 0; this.shake = 0; this.shakeT = 0;
      this.slowReq = null;
      this.rng = G.RNG(99);
    }
    cut(name) { if (this.shot !== name) { this.shot = name; this.shotT = 0; this.snapNext = true; } }
    kick(a) { this.shake = Math.max(this.shake, a); }
    // live camera from the sim state J (Jump) and the scene's extra info
    live(J, dt, o) {
      const H = this.H;
      this.shotT += dt;
      let eye, at, fov = 50, roll = 0;
      const ph = J.phase;
      // which shot
      if (ph === 'gate') this.want('gate');
      else if (ph === 'inrun') this.want('inrun');
      else if (ph === 'air') { if (this.shot === 'inrun' || this.shot === 'gate') this.cut('takeoff'); else if (this.shot === 'takeoff' && J.airT > (o.takeoffShot || 0.55)) this.cut(o.side ? 'side' : 'wire'); }
      else if (ph === 'landed' || ph === 'fall') { if (this.shot !== 'outrun' && this.shot !== 'result' && this.shot !== 'crash' && J.phaseT > (ph === 'fall' ? (this.shot === 'side' ? 1.2 : 0.05) : this.shot === 'side' ? 1.4 : 0.9)) this.cut(ph === 'fall' ? 'crash' : 'outrun'); }
      else if (ph === 'done') { if (this.shot !== 'result' && this.shot !== 'crash') this.cut('result'); }
      const p = [J.x, J.y, 0];
      switch (this.shot) {
        case 'gate': {
          const P = H.inrun(J.s);
          const k = G.smooth(this.shotT / 4);
          eye = [P.x + 3.2 - k * 0.6, P.y + 1.4 + k * 0.2, 2.6 - k * 0.5];
          at = [P.x - 0.3, P.y + 0.7, 0];
          fov = 46 - k * 4;
          break;
        }
        case 'inrun': {
          const s = J.s;
          const B = H.inrun(s + 6.5), A = H.inrun(Math.max(0, s - 20));
          eye = [B.x, B.y + 2.3 + Math.min(1.2, s * 0.02), 0.35];
          // look down the track; near the edge the view drops to show the knoll and the hill
          const near = 1 - G.smooth(s / 40);
          at = [A.x + 4 + near * 26, A.y - 1.5 - near * 16, 0];
          fov = 58 + Math.min(16, J.v * 0.5);
          this.shake = Math.max(this.shake, J.v * J.v * 0.00012 + (J.compress || 0) * 0.05);
          break;
        }
        case 'takeoff': {
          eye = [3.5, 1.1, 10.5];
          at = [J.x + 1.5, J.y + 0.3, 0];
          fov = 40;
          break;
        }
        case 'wire': {
          // flies beside the jumper, a little behind and above, framing the snow ahead
          const vx = Math.max(10, J.vx);
          const ahead = H.groundY(J.x + 18);
          const h = J.y - H.groundY(J.x);
          eye = [J.x - 3.2 - vx * 0.04, J.y + 1.4 + h * 0.15, 9.5 + h * 0.18];
          at = [J.x + 4.5, G.lerp(J.y - 0.9, ahead + 2, 0.25), -0.5];
          fov = 52;
          roll = G.clamp(-J.vy * 0.15, -4, 4) * 0;
          break;
        }
        case 'side': {
          // the classic side view: square on to the hill, a long lens, the slope's profile below the jumper
          // just outside the snow bank, inside the line of floodlight masts
          const cx = J.x + 7;
          const D = H.halfWidth(Math.max(0, cx)) + 10;
          const cy = G.lerp(J.y, H.groundY(J.x + 12), 0.38) + 1.2;
          at = [cx, cy, 0];
          const ground = o.V ? o.V.terrainY(cx, D) : -1e9;
          eye = [cx, Math.max(cy + 1.5, ground + 2.2), D];
          fov = 40;
          break;
        }
        case 'outrun': {
          // a stadium camera at the far end of the outrun, crowd in front; follows the jumper in
          const ex = H.outEndX - 6;
          eye = [ex, H.outY + 3.2, 9];
          at = [J.x - 4, J.y + 1.2, 0];
          fov = G.clamp(55 - (ex - J.x) * -0.0 - Math.max(0, 70 - (ex - J.x)) * 0.25, 30, 55);
          break;
        }
        case 'crash': {
          // beside and a little ahead of the tumbling body
          const c = o.ragC || [J.x, J.y, 0];
          const ex = c[0] + 9;
          eye = [ex, Math.max(H.groundY(ex), c[1]) + 2.6, c[2] + 9];
          at = [c[0], c[1] + 0.5, c[2]];
          fov = 46;
          break;
        }
        default: {   // result: close-up in the outrun
          const jp = o.ragC || p;
          eye = [jp[0] + 5.5, jp[1] + 1.5, 3.8];
          at = [jp[0], jp[1] + 0.9, 0];
          fov = 38;
          break;
        }
      }
      return this.finish(eye, at, fov, roll, dt);
    }
    want(name) { if (this.shot !== name) this.cut(name); }
    finish(eye, at, fov, roll, dt) {
      if (this.snapNext) { this.eye.snap(eye); this.at.snap(at); this.snapNext = false; this.fov = fov; }
      const moving = this.shot === 'inrun' || this.shot === 'gate';
      if (this.shot === 'side') { this.eye.k = 9; this.at.k = 9; } else { this.eye.k = 5; this.at.k = 7; }
      const e = moving ? (this.eye.snap(eye), eye) : this.eye.step(eye, dt);
      const a = moving ? (this.at.snap(at), at) : this.at.step(at, dt);
      this.fov = G.damp(this.fov, fov, 6, dt);
      // shake (decays)
      this.shakeT += dt;
      const sh = this.shake;
      this.shake = Math.max(0, this.shake - dt * 2.5);
      const r = this.rng;
      const jit = sh > 0.001 ? [Math.sin(this.shakeT * 53) * sh * 0.25 + (r() - 0.5) * sh * 0.1, Math.sin(this.shakeT * 61 + 1) * sh * 0.25, 0] : [0, 0, 0];
      return { eye: [e[0] + jit[0], e[1] + jit[1], e[2]], at: [a[0] + jit[0] * 0.3, a[1] + jit[1] * 0.3, a[2]], fov: this.fov, roll };
    }
  }

  // ---------- replays: segments over the recorded frames ----------
  // frames: J.rec (t, phase, x, y, th, ...). Returns a list of segments { t0, t1, speed, cam(f, H) }.
  G.replayPlan = function (J) {
    const rec = J.rec, H = J.hill;
    if (!rec.length) return [];
    const tEdge = J.edgeT || rec[0][0];
    const land = J.events.find((e) => e.name === 'touch');
    const tLand = land ? land.t : rec[rec.length - 1][0];
    const crash = !!J.fallWhy;
    const segs = [];
    // 1. the take-off from the side of the table, slow
    segs.push({ id: 'takeoff', name: KAL.t('SATSEN', 'TAKE-OFF'), t0: tEdge - 0.55, t1: tEdge + 0.75, speed: 0.33, cam: (f) => ({ eye: [2.4, 0.9, 7.5], at: [f[2] + 0.6, f[3] + 0.4, 0], fov: 32 }) });
    // 2. from behind and above, the whole flight at full speed
    segs.push({ name: KAL.t('SVEVET', 'FLIGHT'), t0: tEdge + 0.3, t1: Math.max(tEdge + 1.5, tLand - 0.9), speed: 1, cam: (f) => ({ eye: [f[2] - 9, f[3] + 4.5, -2.5], at: [f[2] + 8, f[3] - 2.5, 0.5], fov: 55 }) });
    // 3. the landing seen from the knoll side, low and slow
    const lx = land ? land.data.x : rec[rec.length - 1][2];
    segs.push({ name: crash ? KAL.t('FALLET', 'THE FALL') : KAL.t('NEDSLAGET', 'LANDING'), t0: tLand - 1.1, t1: tLand + (crash ? 2.6 : 1.2), speed: crash ? 0.5 : 0.4, cam: (f) => ({ eye: [lx + 16, H.groundY(lx + 16) + 1.1, -7.5], at: [f[2], f[3] + 0.6, 0], fov: 34 }) });
    return segs;
  };
  G.Director = Director;
  G.Spring = Spring;
})();
