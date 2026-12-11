'use strict';
/* NISSERENNET: four nisser race down one course. Pure logic (no DOM), so it runs headless in node:
   the course, the riders (one jump button each, no flips), sleds bumping in the single lane (heavier pushes
   lighter, you only get past by jumping over), a catch-up rule that keeps the pack together, star gates and the
   finish, short tumbles (never out of the race), the rear-edge rule and the CPU riders. */
(function () {
  const G = (window.G = window.G || {});
  const P = G.PHYS;
  const STEP = 1 / 240;
  const TAU = Math.PI * 2;
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

  // ---------- sleds: size against hop ----------
  // len/hgt: the box another sled bumps into (m); mass: who pushes whom; jump: take-off speed (m/s);
  // pile: how hard snow piles throw it; drag: air drag factor (equal: tested, any edge here decides races).
  G.SLEDS = {
    ratt: { id: 'ratt', name: 'RATTKJELKE', mass: 1.55, len: 2.0, hgt: 1.3, jump: 5.7, pile: 0.82, drag: 1, scale: 1.25, oy: -0.1, block: 1, hop: 0.25 },
    kjelke: { id: 'kjelke', name: 'TREKJELKE', mass: 1.25, len: 1.65, hgt: 1.18, jump: 6.35, pile: 0.92, drag: 1, scale: 1, oy: 0, block: 0.72, hop: 0.5 },
    akebrett: { id: 'akebrett', name: 'AKEBRETT', mass: 0.95, len: 1.4, hgt: 1.05, jump: 7.0, pile: 1.02, drag: 1, scale: 0.95, oy: 0.17, block: 0.48, hop: 0.75 },
    rumpe: { id: 'rumpe', name: 'RUMPEBRETT', mass: 0.76, len: 0.95, hgt: 0.92, jump: 7.8, pile: 1.14, drag: 1, scale: 1, oy: 0.25, block: 0.22, hop: 1 },
  };
  G.SLED_ORDER = ['ratt', 'kjelke', 'akebrett', 'rumpe'];

  // ---------- seats: one per screen corner ----------
  G.SEATS = [
    { id: 0, name: 'RØD', col: '#e8303e', light: '#ff8a90', hat: 'lue', scarf: 'rod', corner: 'bl', key: 'KeyA', keyName: 'A' },
    { id: 1, name: 'BLÅ', col: '#2f74e8', light: '#8ab8ff', hat: 'lue_b', scarf: 'bla', corner: 'br', key: 'ArrowUp', keyName: '↑' },
    { id: 2, name: 'GRØNN', col: '#2eae5c', light: '#8ae8aa', hat: 'lue_g', scarf: 'gronn', corner: 'tl', key: 'Space', keyName: 'SPACE' },
    { id: 3, name: 'GULL', col: '#e8b42a', light: '#ffe08a', hat: 'lue_y', scarf: 'gull', corner: 'tr', key: 'Enter', keyName: 'ENTER' },
  ];

  // ---------- courses: four places along the way down ----------
  G.RACE_TRACKS = [
    { name: 'GRÅKALLEN', x0: 40 },
    { name: 'BYMARKA', x0: 700 },
    { name: 'BYÅSEN', x0: 2150 },
    { name: 'BAKKLANDET', x0: 2860 },
  ];
  G.RACE_LEN = 1000;          // metres from the start line to the finish
  G.RACE_GATES = 4;           // star gates on the way (1 point to the first one through)

  // reaction (s), timing noise (s), chance to miss an obstacle, willingness to hop over a rider ahead
  G.RACE_LEVELS = [
    { id: 0, name: 'LETT', react: 0.3, sd: 0.085, miss: 0.14, hop: 0.7 },
    { id: 1, name: 'MIDDELS', react: 0.18, sd: 0.05, miss: 0.05, hop: 0.85 },
    { id: 2, name: 'VANSKELIG', react: 0.1, sd: 0.025, miss: 0.012, hop: 0.95 },
  ];

  // catch-up: the leader carries a little extra drag, the ones behind get a gentle push
  const CU = { lead: 0.35, leadK: 0.07, help: 1.7, span: 16 };
  const VMIN = 7.5;

  const SECTION_W = {
    fjell: { roll: 3, kicker: 2, ice: 2.2, pile: 1.5, house: 0.5, drop: 1 },
    skog: { roll: 3, kicker: 1.6, ice: 2.2, pile: 1.5, house: 1.2, drop: 0.8 },
    vann: { roll: 2.5, kicker: 1.6, ice: 2.4, pile: 1.6, house: 1, drop: 0.6 },
    grend: { house: 3, roll: 2, kicker: 1.4, ice: 1.8, pile: 1.4, drop: 0.6 },
    by: { house: 3.2, roll: 1.8, kicker: 1.4, ice: 1.8, pile: 1.4, drop: 0.7 },
  };

  // ---------- the course ----------
  function buildCourse(seed, X0, L) {
    const T = new G.Terrain(seed, { intro: false });
    const r = T.rng;
    T.pieces.length = 0; T.cliffs.length = 0; T.items.length = 0;
    T.cur = { x: X0 - 90, y: 0, m: 0.05 };
    T.seg(64, 0.08);                 // flat-ish ground behind the start
    T.seg(26, 0.22);                 // the start line is at X0
    T.seg(24, 0.34);
    let last = 'start', quiet = 0;
    while (T.cur.x < X0 + L + 10) {
      const z = G.zoneAt(T.cur.x).id;
      const w = SECTION_W[z] || SECTION_W.skog;
      let tot = 0; const opts = [];
      for (const k in w) { let wt = w[k]; if (k === last) wt *= 0.3; opts.push([k, wt]); tot += wt; }
      let q = r() * tot, type = opts[0][0];
      for (const [k, wt] of opts) { q -= wt; if (q <= 0) { type = k; break; } }
      // after something that throws the sleds, an obstacle needs a longer run-up
      const runup = (last === 'kicker' || last === 'drop' || last === 'house' || last === 'pile') ? 20 : 12;
      sec[type](T, r, runup, z);
      last = type;
      if (++quiet > 200) break;
    }
    // the finish straight and a long run-out
    T.seg(30, 0.3); T.seg(60, 0.2); T.seg(80, 0.12); T.seg(80, 0.08);
    T.items.length = 0;             // no pickups in a race
    T.clearUntil = 1e9;
    T.ensure = function () {};      // the course is complete; never add random sections
    T.prune = function () {};
    return T;
  }
  const sec = {
    roll(T, r) {
      const n = r.int(2, 3);
      for (let i = 0; i < n; i++) { T.seg(r.range(10, 14), r.range(0.36, 0.55)); T.seg(r.range(8, 12), r.range(-0.04, 0.1)); }
      T.seg(r.range(8, 10), r.range(0.28, 0.36));
    },
    kicker(T, r) {
      T.seg(r.range(8, 11), r.range(0.14, 0.22));
      T.seg(r.range(3, 4), -r.range(0.2, 0.3));
      const mL = r.range(0.45, 0.6);
      T.kink(mL);
      T.seg(r.range(14, 18), mL);
      T.seg(r.range(8, 10), r.range(0.3, 0.36));
    },
    drop(T, r) {
      T.seg(r.range(8, 10), r.range(0.1, 0.18));
      T.step(r.range(1.3, 2.3));
      const mL = r.range(0.5, 0.65);
      T.kink(mL);
      T.seg(r.range(12, 16), mL);
      T.seg(r.range(8, 10), r.range(0.3, 0.36));
    },
    ice(T, r, runup) {
      const mS = r.range(0.26, 0.34);
      T.seg(runup, mS);
      const n = r.int(1, 2);
      for (let i = 0; i < n; i++) {
        const x0 = T.cur.x + r.range(2, 4);
        T.seg(r.range(20, 26), mS);
        T.addRock('ice', x0, r.range(0.8, 1.15), r.range(0.42, 0.58));
      }
      T.seg(r.range(8, 11), r.range(0.3, 0.36));
    },
    pile(T, r, runup) {
      const m = r.range(0.2, 0.26);
      T.seg(Math.max(6, runup - 6), m);
      const n = r.int(1, 2);
      for (let i = 0; i < n; i++) {
        const L = r.range(14, 18), x0 = T.cur.x;
        T.seg(L, m);
        const px = x0 + L * 0.4;
        T.piles.push({ x: px, w: 1.3, h: 0.75, y: T.h(px), id: T.nid++ });
      }
      T.seg(r.range(8, 10), r.range(0.3, 0.36));
    },
    house(T, r, runup, z) {
      T.seg(Math.max(6, runup - 6), r.range(0.24, 0.32));
      T.sec_house(0, { id: z === 'grend' || z === 'by' ? z : 'skog' });
    },
  };

  // ---------- the race ----------
  class Race {
    // opts: seed, track (0-3), sleds [4 ids], humans [4 bools], grid (seat ids from the front), level, maxSpread
    constructor(opts) {
      this.o = opts = Object.assign({ seed: 1, track: 0, sleds: ['ratt', 'kjelke', 'akebrett', 'rumpe'], humans: [false, false, false, false], grid: [0, 1, 2, 3], maxSpread: 32 }, opts || {});
      this.seed = opts.seed >>> 0;
      this.track = G.RACE_TRACKS[((opts.track | 0) % 4 + 4) % 4];
      this.X0 = this.track.x0;
      this.L = opts.length || G.RACE_LEN;
      this.XF = this.X0 + this.L;
      this.t = buildCourse(this.seed, this.X0, this.L);
      this.gates = [];
      for (let k = 1; k <= G.RACE_GATES; k++) this.gates.push({ k, x: this.X0 + (this.L * k) / (G.RACE_GATES + 1), owner: -1 });
      this.maxSpread = opts.maxSpread;
      this.time = 0; this.runT = 0;
      this.state = 'wait';           // wait (lined up) -> run -> over
      this.events = [];
      this.order = [];               // seats in finishing order
      this.firstFinT = null;
      this.over = false;
      this.rng = G.RNG(this.seed ^ 0x5EA7);
      this.riders = [0, 1, 2, 3].map((seat) => this.newRider(seat, opts.sleds[seat] || 'kjelke', !!opts.humans[seat]));
      // the grid: one behind the other
      let gx = this.X0 - 1.5;
      for (const seat of opts.grid) {
        const rd = this.riders[seat];
        gx -= rd.S.len / 2;
        this.place(rd, gx);
        gx -= rd.S.len / 2 + 1.1;
      }
      this.packV = 0;
    }
    newRider(seat, sled, human) {
      return {
        seat, S: G.SLEDS[sled] || G.SLEDS.kjelke, human, x: 0, y: 0, vx: 0, vy: 0, s: 0, ang: 0, mode: 'wait',
        airT: 0, coyote: 9, jumped: false, buffer: 0, crouch: 0, cool: 0, stun: 0, crash: null, fin: false, finT: 0,
        place: 0, gatePts: 0, finPts: 0, pts: 0, gatesWon: [], jumps: 0, bumps: 0, crashes: 0, respawns: 0, stomps: 0,
        pb: 0, pt: 0, bumpT: {}, holdT: 0,
      };
    }
    place(rd, x) {
      rd.x = x; rd.y = this.t.h(x); rd.ang = Math.atan(this.t.slope(x));
      const m = this.t.slope(x), c = 1 / Math.sqrt(1 + m * m);
      rd.vx = rd.s * c; rd.vy = rd.s * m * c;
    }
    emit(type, rd, o) { const e = Object.assign({ type, seat: rd ? rd.seat : -1, x: rd ? rd.x : 0, y: rd ? rd.y : 0 }, o || {}); this.events.push(e); if (this.events.length > 300) this.events.shift(); return e; }

    start() {
      if (this.state !== 'wait') return;
      this.state = 'run';
      for (const rd of this.riders) { rd.mode = 'ground'; rd.s = 5.5; this.place(rd, rd.x); }
      this.emit('go', null);
    }

    // ---------- input ----------
    press(seat) {
      const rd = this.riders[seat];
      if (!rd || this.state !== 'run') return;
      rd.holdT = 0.18;
      if (rd.mode === 'crash' || rd.stun > 0) return;
      if (rd.mode === 'ground' || (rd.mode === 'air' && !rd.jumped && rd.coyote < 0.12)) this.jump(rd);
      else if (rd.mode === 'air') rd.buffer = 0.13;        // pressed a moment early: jump on landing
    }
    jump(rd) {
      let vx = rd.vx, vy = rd.vy;
      if (rd.mode === 'ground') { const m = this.t.slope(rd.x), c = 1 / Math.sqrt(1 + m * m); vx = rd.s * c; vy = rd.s * m * c; }
      rd.vx = vx; rd.vy = Math.min(vy, vy * 0.5) - rd.S.jump;
      rd.mode = 'air'; rd.jumped = true; rd.coyote = 9; rd.airT = 0; rd.buffer = 0;
      rd.jumps++;
      this.emit('jump', rd);
    }

    // ---------- simulation ----------
    update(dt) {
      if (this.over) return;
      const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n;
      for (let i = 0; i < n && !this.over; i++) this.step(h);
    }
    lead() {
      let x = -1e9, x2 = -1e9, seat = -1, v = 0, k = 0;
      for (const rd of this.riders) {
        if (rd.mode === 'crash' || rd.fin) continue;
        v += rd.mode === 'ground' ? rd.s : rd.vx; k++;
        if (rd.x > x) { x2 = x; x = rd.x; seat = rd.seat; } else if (rd.x > x2) x2 = rd.x;
      }
      if (seat < 0) for (const rd of this.riders) if (rd.x > x) { x = rd.x; seat = rd.seat; }
      return { x, x2: x2 < -1e8 ? x : x2, seat, v: k ? v / k : 10 };
    }
    catchup(rd, ld) {
      if (rd.fin || this.state !== 'run') return 0;
      const behind = ld.x - rd.x;
      if (behind < 0.3) return -(CU.lead + CU.leadK * Math.min(Math.max(0, rd.x - ld.x2), 12));
      return CU.help * Math.min(1, behind / CU.span);
    }
    step(dt) {
      this.time += dt;
      if (this.state !== 'run') return;
      this.runT += dt;
      const ld = this.lead();
      this.packV += (ld.v - this.packV) * Math.min(1, dt * 2);
      for (const rd of this.riders) { rd.pb = rd.y; rd.pt = rd.y - rd.S.hgt; }
      for (const rd of this.riders) {
        if (rd.stun > 0) rd.stun -= dt;
        if (rd.holdT > 0) rd.holdT -= dt;
        if (rd.cool > 0) rd.cool -= dt;
        if (rd.mode === 'crash') { this.stepCrash(rd, dt); continue; }
        if (rd.mode === 'ground') this.stepGround(rd, dt, ld);
        else this.stepAir(rd, dt, ld);
        if (rd.mode !== 'crash') this.checkIce(rd);
      }
      this.checkRear(ld);
      this.collide(dt);
      this.checkGates();
      this.checkFinish();
      if (this.firstFinT != null && (this.order.length === 4 || this.time - this.firstFinT > 6)) this.finishRace();
      else if (this.runT > 200) this.finishRace();
    }

    stepGround(rd, dt, ld) {
      const T = this.t, S = rd.S;
      const p = T.pieceAt(rd.x);
      if (!p || p.kind === 'gap') { this.toAir(rd); return; }
      const m = G.pieceM(p, rd.x), c = 1 / Math.sqrt(1 + m * m), sn = m * c;
      const mu = p.surf === 'ice' ? P.muIce : p.surf === 'ridge' ? P.muRidge : P.mu;
      let a = P.g * sn - mu * P.g * c - P.drag * S.drag * rd.s * rd.s + this.catchup(rd, ld);
      if (rd.fin) a -= rd.s > 6 ? 2.5 : 0;
      if (rd.stun > 0) a -= 1.5;
      rd.s += a * dt;
      if (rd.s > P.vmax) rd.s -= (rd.s - P.vmax) * Math.min(1, 1.6 * dt);
      const vmin = rd.fin ? 4 : VMIN;
      if (rd.s < vmin) rd.s = vmin;
      const nx = rd.x + rd.s * c * dt;
      if (nx >= p.x1) {
        const i = T.pieces.indexOf(p), q = T.pieces[i + 1];
        const mEnd = p.m1, cE = 1 / Math.sqrt(1 + mEnd * mEnd);
        if (!q || q.kind === 'gap' || q.y0 > p.y1 + 0.02 || q.m0 > mEnd + 0.03) {
          rd.x = p.x1; rd.y = p.y1; rd.vx = rd.s * cE; rd.vy = rd.s * mEnd * cE;
          this.toAir(rd);
          return;
        }
        if (q.m0 < mEnd - 0.03) { const d = Math.atan(mEnd) - Math.atan(q.m0); rd.s = Math.max(vmin, rd.s * Math.cos(d)); }
        rd.x = nx; rd.y = T.h(nx);
      } else {
        const k = G.pieceM2(p, rd.x) * c * c * c;
        if (k > 0 && rd.s * rd.s * k > P.g * c * 1.02) { rd.vx = rd.s * c; rd.vy = rd.s * sn; this.toAir(rd); return; }
        rd.x = nx; rd.y = G.pieceY(p, nx);
      }
      const m2 = T.slope(rd.x);
      rd.vx = rd.s / Math.sqrt(1 + m2 * m2); rd.vy = rd.vx * m2;
      rd.ang += wrap(Math.atan(m2) - rd.ang) * Math.min(1, 14 * dt);
      rd.crouch += ((rd.holdT > 0 || rd.stun > 0 ? 1 : 0) - rd.crouch) * Math.min(1, 12 * dt);
      for (const pl of T.piles) if (rd.x >= pl.x - pl.w * 0.75 && rd.x <= pl.x + pl.w * 0.4 && rd.cool <= 0) { this.bounce(rd); return; }
    }
    toAir(rd) { rd.mode = 'air'; rd.coyote = 0; rd.jumped = false; rd.airT = 0; }
    stepAir(rd, dt, ld) {
      const T = this.t, S = rd.S;
      rd.airT += dt; rd.coyote += dt;
      if (rd.buffer > 0) rd.buffer -= dt;
      const ahead = rd.x + Math.max(0, rd.vx) * 0.25;
      const d = wrap(rd.ang - Math.atan(T.slope(ahead)));
      rd.ang -= Math.sign(d) * Math.min(Math.abs(d), 3.2 * dt);
      rd.crouch += (0.25 - rd.crouch) * Math.min(1, 10 * dt);
      const sp = Math.hypot(rd.vx, rd.vy);
      rd.vx += (-P.drag * S.drag * sp * rd.vx + this.catchup(rd, ld) * 0.5) * dt;
      rd.vy += (P.g - P.drag * S.drag * sp * rd.vy) * dt;
      if (rd.vx < 3) rd.vx = 3;
      rd.x += rd.vx * dt; rd.y += rd.vy * dt;
      for (const pl of T.piles) if (Math.abs(rd.x - pl.x) < pl.w && rd.y >= pl.y - pl.h * 0.8 && rd.cool <= 0) { this.bounce(rd); return; }
      const gy = T.h(rd.x);
      if (isFinite(gy) && rd.y >= gy) { rd.y = gy; this.land(rd); }
    }
    land(rd) {
      const T = this.t, m = T.slope(rd.x), c = 1 / Math.sqrt(1 + m * m);
      const s = rd.vx * c + rd.vy * m * c;
      const impact = Math.max(0, rd.vy * c - rd.vx * m * c);
      rd.s = G.clamp(s, rd.fin ? 4 : VMIN, P.boostMax);
      rd.mode = 'ground';
      rd.ang = Math.atan(m) + wrap(rd.ang - Math.atan(m)) * 0.5;
      if (rd.airT > 0.25) this.emit('land', rd, { impact, air: rd.airT });
      if (rd.buffer > 0 && rd.stun <= 0) this.jump(rd);
    }
    bounce(rd) {
      if (rd.mode === 'ground') { const m = this.t.slope(rd.x), c = 1 / Math.sqrt(1 + m * m); rd.vx = rd.s * c; }
      rd.vx = Math.max(rd.vx, VMIN * 0.9);
      rd.vy = -9.6 * rd.S.pile;
      rd.mode = 'air'; rd.jumped = true; rd.coyote = 9; rd.airT = 0;
      rd.cool = 0.35;
      this.emit('bounce', rd);
    }
    checkIce(rd) {
      const half = rd.S.len * 0.42;
      for (const k of this.t.rocks) {
        if (k.x1 < rd.x - 3 || k.x0 > rd.x + 3) continue;
        if (rd.x + half > k.x0 + 0.08 && rd.x - half < k.x1 - 0.08 && rd.y > k.top + 0.08) { this.doCrash(rd, k); return; }
      }
    }
    doCrash(rd, k) {
      const sp = Math.max(6, Math.hypot(rd.vx, rd.vy)), dir = Math.atan2(rd.vy, rd.vx);
      const r = this.rng;
      rd.crash = {
        t: 0, k,
        body: { x: rd.x, y: rd.y - 0.6, vx: Math.cos(dir) * sp * 0.5, vy: Math.min(-3, Math.sin(dir) * sp * 0.4 - 4), a: rd.ang, va: -8 - r() * 4 },
        sled: { x: rd.x, y: rd.y, vx: Math.cos(dir) * sp * 0.7, vy: Math.sin(dir) * sp * 0.4 - 2, a: rd.ang, va: 6 },
      };
      rd.mode = 'crash'; rd.crashes++;
      this.emit('crash', rd);
    }
    stepCrash(rd, dt) {
      const c = rd.crash, T = this.t;
      c.t += dt;
      for (const b of [c.body, c.sled]) {
        b.vy += P.g * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        const gy = T.h(b.x);
        if (isFinite(gy) && b.y > gy) {
          b.y = gy;
          if (b.vy > 2) b.vy = -b.vy * 0.3; else b.vy = 0;
          b.vx *= 1 - Math.min(1, 2.2 * dt);
          b.va *= 1 - Math.min(1, 4 * dt);
          if (Math.abs(b.va) < 1.5) b.a += wrap(Math.atan(T.slope(b.x)) - b.a) * Math.min(1, 5 * dt);
        }
      }
      rd.x = c.body.x; rd.y = c.body.y + 0.6;
      if (c.t >= 1.0) this.recover(rd, Math.max(c.body.x, c.k ? c.k.x1 + rd.S.len * 0.5 + 0.3 : c.body.x));
    }
    recover(rd, x) {
      rd.crash = null; rd.mode = 'ground';
      rd.s = Math.max(VMIN, this.packV * 0.8);
      this.place(rd, x);
      // never back on top of an ice block
      for (const k of this.t.rocks) if (rd.x + rd.S.len * 0.45 > k.x0 && rd.x - rd.S.len * 0.45 < k.x1) this.place(rd, k.x1 + rd.S.len * 0.5 + 0.3);
      rd.stun = 0.25;
      this.emit('recover', rd);
    }

    // ---------- sleds bump into each other ----------
    collide(dt) {
      const rs = this.riders;
      // a few passes, so a chain of sleds (one pushed into the next) settles within the step
      for (let pass = 0; pass < 5; pass++) {
        let any = false;
        for (let i = 0; i < 4; i++) {
          for (let j = i + 1; j < 4; j++) {
            let a = rs[i], b = rs[j];
            if (a.mode === 'crash' || b.mode === 'crash' || a.mode === 'wait' || b.mode === 'wait') continue;
            if (a.x > b.x) { const t = a; a = b; b = t; }                // a behind, b ahead
            const minD = (a.S.len + b.S.len) / 2;
            const dx = b.x - a.x;
            if (dx >= minD) continue;
            // the boxes only meet if they overlap in height too
            const ab = a.y, at = a.y - a.S.hgt * 0.85, bb = b.y, bt = b.y - b.S.hgt * 0.85;
            if (ab <= bt + 0.02 || bb <= at + 0.02) continue;
            // coming down from above onto the other one: bounce off its back
            const aAbove = a.mode === 'air' && a.vy > 0 && a.pb <= b.pt + 0.25;
            const bAbove = b.mode === 'air' && b.vy > 0 && b.pb <= a.pt + 0.25;
            any = true;
            if (aAbove || bAbove) { this.stomp(aAbove ? a : b, aAbove ? b : a); continue; }
            this.bump(a, b, minD - dx, dt);
          }
        }
        if (!any) break;
      }
    }
    stomp(up, low) {
      up.y = Math.min(up.y, low.y - low.S.hgt * 0.85);
      up.vy = -Math.max(4.5, Math.min(7, 0.6 * up.vy + 3.5));
      up.jumped = true; up.coyote = 9; up.airT = 0;
      if (low.mode === 'ground') low.s = Math.max(VMIN, low.s * 0.93); else low.vx *= 0.95;
      up.stomps++;
      this.emit('stomp', up, { other: low.seat });
    }
    bump(a, b, pen, dt) {
      const ma = a.S.mass, mb = b.S.mass, tot = ma + mb;
      // push apart, heavier moves less
      a.x -= pen * (mb / tot); b.x += pen * (ma / tot);
      for (const r of [a, b]) if (r.mode === 'ground') { r.y = this.t.h(r.x); }
      const va = a.mode === 'ground' ? a.s / Math.sqrt(1 + Math.pow(this.t.slope(a.x), 2)) : a.vx;
      const vb = b.mode === 'ground' ? b.s / Math.sqrt(1 + Math.pow(this.t.slope(b.x), 2)) : b.vx;
      const close = va - vb;
      if (close > 0) {
        const e = 0.25, p = ma * va + mb * vb;
        let na = (p - mb * e * close) / tot, nb = (p + ma * e * close) / tot;
        na -= 0.35 * Math.min(1, close / 3);           // bumping into someone costs a little extra
        this.setVx(a, na); this.setVx(b, nb);
        const key = Math.min(a.seat, b.seat) * 4 + Math.max(a.seat, b.seat);
        if (close > 0.6 && !(a.bumpT[key] > this.time - 0.35)) { a.bumpT[key] = this.time; a.bumps++; this.emit('bump', a, { other: b.seat, close }); }
      }
    }
    setVx(r, vx) {
      if (r.mode === 'ground') {
        const m = this.t.slope(r.x), c = 1 / Math.sqrt(1 + m * m);
        r.s = Math.max(r.fin ? 4 : VMIN * 0.85, vx / c);
        r.vx = r.s * c; r.vy = r.vx * m;
      } else r.vx = Math.max(3, vx);
    }

    // ---------- gates, finish, the rear edge ----------
    checkGates() {
      for (const g of this.gates) {
        if (g.owner >= 0) continue;
        let best = null;
        for (const rd of this.riders) if (rd.mode !== 'crash' && rd.x >= g.x && (!best || rd.x > best.x)) best = rd;
        if (best) { g.owner = best.seat; best.gatePts++; best.gatesWon.push(g.k); this.emit('gate', best, { k: g.k, gx: g.x }); }
      }
    }
    checkFinish() {
      for (const rd of this.riders) {
        if (rd.fin || rd.x < this.XF) continue;
        rd.fin = true; rd.finT = this.runT;
        this.order.push(rd.seat);
        rd.place = this.order.length;
        if (rd.place === 1) { rd.finPts = 3; this.firstFinT = this.time; }
        this.emit('finish', rd, { place: rd.place });
      }
    }
    checkRear(ld) {
      const lim = ld.x - this.maxSpread;
      for (const rd of this.riders) {
        if (rd.fin || rd.x >= lim) continue;
        // back at the rear edge in a puff of snow, a moment slower
        let x = lim + 2;
        rd.crash = null; rd.mode = 'ground'; rd.s = Math.max(VMIN, this.packV * 0.9);
        this.place(rd, x);
        for (const k of this.t.rocks) if (rd.x + rd.S.len * 0.45 > k.x0 - 1 && rd.x - rd.S.len * 0.45 < k.x1) this.place(rd, k.x1 + rd.S.len * 0.5 + 0.3);
        x = rd.x;
        rd.stun = 0.7; rd.respawns++;
        this.emit('respawn', rd);
      }
    }
    finishRace() {
      const rest = this.riders.filter((r) => !r.fin).sort((a, b) => b.x - a.x);
      for (const rd of rest) { rd.fin = true; rd.finT = this.runT; this.order.push(rd.seat); rd.place = this.order.length; }
      for (const rd of this.riders) rd.pts = rd.gatePts + rd.finPts;
      this.over = true;
      this.state = 'over';
      this.emit('over', null);
    }
    // points for this race, then finishing order as the tie-break
    standings() { return this.riders.slice().sort((a, b) => b.pts - a.pts || a.place - b.place); }
  }
  G.Race = Race;
  G.buildRaceCourse = buildCourse;

  // ---------- CPU riders ----------
  // Plans each ice block once: tries jumping after 0..1.6 s, keeps the middle of the window that clears it,
  // and adds the level's timing noise (or misses it now and then). Riders ahead get hopped over when the
  // sled can clear them, after a reaction delay.
  class RaceBot {
    constructor(race, seat, level) {
      this.race = race; this.seat = seat; this.L = G.RACE_LEVELS[level | 0] || G.RACE_LEVELS[1];
      this.rng = G.RNG((race.seed * 7 + seat * 977 + 13) >>> 0);
      this.plan = null; this.hopAt = null; this.hopFor = -1; this.hopSeen = {};
      this.gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += this.rng(); return (s - 2) * 1.732; };
    }
    update() {
      const R = this.race, rd = R.riders[this.seat];
      if (R.state !== 'run' || rd.mode === 'crash') { this.plan = null; this.hopAt = null; return; }
      const now = R.time;
      // the next ice block
      let k = null;
      for (const q of R.t.rocks) if (q.x1 + rd.S.len * 0.5 > rd.x && q.x0 - rd.x < 45) { k = q; break; }
      if (k && (!this.plan || this.plan.id !== k.id)) {
        if (rd.mode === 'ground' && k.x0 - rd.x < rd.s * 2.2) {
          const win = this.window(rd, k);
          const skip = this.rng() < this.L.miss;
          let at;
          if (win) at = now + (win[0] + win[1]) / 2 + this.gauss() * this.L.sd;
          else at = now + Math.max(0, (k.x0 - rd.x - rd.S.len * 0.5 - rd.s * 0.3) / Math.max(rd.s, 1));
          at = Math.max(at, now + Math.min(this.L.react * 0.5, win ? win[1] : 0));
          this.plan = { id: k.id, at, skip, done: false };
        }
      }
      const blockSoon = this.plan && !this.plan.done && this.plan.at - now < 0.9;
      if (this.plan && !this.plan.done && now >= this.plan.at) {
        this.plan.done = true;
        if (!this.plan.skip) R.press(this.seat);
        return;
      }
      // hop over the rider ahead
      if (rd.mode !== 'ground' || blockSoon || rd.stun > 0) return;
      if (this.hopAt != null) {
        if (now >= this.hopAt) { this.hopAt = null; R.press(this.seat); }
        return;
      }
      let ahead = null, best = 1e9;
      for (const o of R.riders) {
        if (o === rd || o.mode === 'crash') continue;
        const d = o.x - rd.x - (o.S.len + rd.S.len) / 2;
        if (d > -0.2 && d < best) { best = d; ahead = o; }
      }
      if (!ahead) return;
      const close = rd.s - (ahead.mode === 'ground' ? ahead.s : ahead.vx);
      if (best > Math.max(0.6, rd.s * 0.28) || close < -0.5) return;
      const apex = (rd.S.jump * rd.S.jump) / (2 * P.g);
      if (apex < ahead.S.hgt * 0.85 + 0.12) return;
      const key = ahead.seat + ':' + Math.floor(now / 2);
      if (this.hopSeen[key]) return;
      this.hopSeen[key] = 1;
      if (this.rng() < this.L.hop) this.hopAt = now + this.L.react * (0.6 + this.rng() * 0.8);
    }
    // delays (s) from now that clear the block, assuming the rider stays on the ground until it jumps
    window(rd, k) {
      const T = this.race.t, S = rd.S, dt = 1 / 60;
      let a = null, b = null;
      let x = rd.x, s = rd.s;
      for (let tau = 0; tau <= 1.6; tau += 1 / 30) {
        if (tau > 0) {
          for (let i = 0; i < 2; i++) {
            const m = T.slope(x), c = 1 / Math.sqrt(1 + m * m);
            s = Math.max(VMIN, s + (P.g * m * c - P.mu * P.g * c - P.drag * S.drag * s * s) * dt);
            x += s * c * dt;
          }
        }
        if (x + S.len * 0.42 > k.x0 + 0.08) break;
        const ok = this.clears(x, s, k);
        if (ok && a == null) a = tau;
        if (ok) b = tau;
        else if (a != null) break;
      }
      return a == null ? null : [a, b];
    }
    clears(x0, s, k) {
      const T = this.race.t, S = this.race.riders[this.seat].S, dt = 1 / 90, half = S.len * 0.42;
      const m = T.slope(x0), c = 1 / Math.sqrt(1 + m * m);
      let x = x0, y = T.h(x0), vx = s * c, vy = s * m * c;
      vy = Math.min(vy, vy * 0.5) - S.jump;
      for (let i = 0; i < 400; i++) {
        const sp = Math.hypot(vx, vy);
        vx -= P.drag * S.drag * sp * vx * dt; vy += (P.g - P.drag * S.drag * sp * vy) * dt;
        x += vx * dt; y += vy * dt;
        if (x + half > k.x0 + 0.02 && x - half < k.x1 - 0.02 && y > k.top - 0.06) return false;
        const gy = T.h(x);
        if (y >= gy) return x - half > k.x1 + 0.1;
      }
      return false;
    }
  }
  G.RaceBot = RaceBot;
})();
