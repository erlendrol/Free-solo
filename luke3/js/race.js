'use strict';
/* NISSERENNET: four nisser race down one course. Pure logic (no DOM), so it runs headless in node:
   the course (no obstacles: rolling hills, kickers, drops, rooftops and climbs), the riders (one jump button each,
   no flips), sleds bumping in the single lane (heavier pushes lighter, you only get past by jumping over: right
   behind someone, the jump is a leapfrog off its back), a
   catch-up rule that keeps the pack together, climbs where a slow nisse kicks its way to the top and a fast one
   flies off the crest, star gates and the finish, riders who fall off the back of the screen (they stay out there,
   with an extra push until they are back in the picture) and the CPU riders. */
(function () {
  const G = (window.G = window.G || {});
  const P = G.PHYS;
  const STEP = 1 / 240;
  const TAU = Math.PI * 2;
  const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  // names shown on screen: English when the calendar says so (js/lang.js); Norwegian without it (node)
  const say = (no, en) => (window.KAL ? window.KAL.t(no, en) : no);

  // ---------- sleds: size against hop ----------
  // len/hgt: the box another sled bumps into (m); mass: who pushes whom; jump: take-off speed (m/s); drag: air drag
  // factor (small differences, tuned with race_test.js so each sled wins about as often with equal CPU skill; retuned
  // when the jumps got higher: the big sleds glide a little better).
  // Drawing: scale = the sled picture, body = the nisse, oy = where the nisse sits (in its own scale).
  // BLOKK and HOPP on the setup screen are worked out from these.
  // SPENST: every sled jumps 50 % higher than in the first version (take-off speed x sqrt 1.5; jump = that version).
  const SPENST = Math.sqrt(1.5);
  G.RACE_SPENST = SPENST;
  G.SLEDS = {
    ratt: { id: 'ratt', name: say('RATTKJELKE', 'WHEEL SLED'), mass: 2.3, len: 2.5, hgt: 1.6, jump: 5.0 * SPENST, drag: 0.94, scale: 1.7, body: 1.15, oy: -0.16 },
    kjelke: { id: 'kjelke', name: say('TREKJELKE', 'WOOD SLED'), mass: 1.45, len: 1.75, hgt: 1.28, jump: 6.6 * SPENST, drag: 0.965, scale: 1.15, body: 1, oy: -0.04 },
    akebrett: { id: 'akebrett', name: say('AKEBRETT', 'TOBOGGAN'), mass: 0.95, len: 1.35, hgt: 1.05, jump: 7.6 * SPENST, drag: 1, scale: 0.95, body: 0.92, oy: 0.15 },
    rumpe: { id: 'rumpe', name: say('RUMPEBRETT', 'BUM BOARD'), mass: 0.55, len: 0.72, hgt: 0.82, jump: 8.8 * SPENST, drag: 1.035, scale: 0.6, body: 0.82, oy: 0.24 },
  };
  {
    const all = Object.values(G.SLEDS);
    const bMax = Math.max(...all.map((q) => q.mass * q.len)), hMax = Math.max(...all.map((q) => q.jump * q.jump));
    for (const q of all) { q.block = (q.mass * q.len) / bMax; q.hop = (q.jump * q.jump) / hMax; }
  }
  G.SLED_ORDER = ['ratt', 'kjelke', 'akebrett', 'rumpe'];

  // ---------- seats: one per screen corner (hat, scarf and coat in the seat's colour) ----------
  G.SEATS = [
    { id: 0, name: say('RØD', 'RED'), col: '#e8303e', light: '#ff8a90', hat: 'lue', scarf: 'rod', coat: 'rod', corner: 'bl', key: 'KeyA', keyName: 'A' },
    { id: 1, name: say('BLÅ', 'BLUE'), col: '#2f74e8', light: '#8ab8ff', hat: 'lue_b', scarf: 'bla', coat: 'bla', corner: 'br', key: 'ArrowUp', keyName: '↑' },
    { id: 2, name: say('GRØNN', 'GREEN'), col: '#2eae5c', light: '#8ae8aa', hat: 'lue_g', scarf: 'gronn', coat: 'gronn', corner: 'tl', key: 'Space', keyName: 'SPACE' },
    { id: 3, name: say('GULL', 'GOLD'), col: '#e8b42a', light: '#ffe08a', hat: 'lue_y', scarf: 'gull', coat: 'gull', corner: 'tr', key: 'Enter', keyName: 'ENTER' },
  ];

  // ---------- courses: four places along the way down ----------
  G.RACE_TRACKS = [
    { name: 'GRÅKALLEN', x0: 40 },
    { name: 'BYMARKA', x0: 700 },
    { name: 'BYÅSEN', x0: 2150 },
    { name: 'BAKKLANDET', x0: 2860 },
  ];
  G.RACE_LEN = 1400;          // metres from the start line to the finish (1100 before økt 28)
  G.RACE_GATES = 4;           // star gates on the way (1 point to the first one through)

  // reaction (s), timing noise at an edge (s), chance to let an edge go by without a jump, willingness to hop over
  // a rider ahead, chance to block a rider leapfrogging it (it still has to react in time)
  G.RACE_LEVELS = [
    { id: 0, name: say('LETT', 'EASY'), react: 0.3, sd: 0.09, skip: 0.45, hop: 0.6, block: 0.12 },
    { id: 1, name: say('MIDDELS', 'MEDIUM'), react: 0.18, sd: 0.055, skip: 0.2, hop: 0.8, block: 0.25 },
    { id: 2, name: say('VANSKELIG', 'HARD'), react: 0.1, sd: 0.03, skip: 0.06, hop: 0.95, block: 0.4 },
  ];

  // catch-up: the leader is held back a little, the ones behind get a push (more of both on a climb, where the
  // leader ploughs fresh snow and the others ride in its track; base = the share any follower gets at once)
  const CU = { lead: 0.4, leadK: 0.06, help: 3.0, span: 12, base: 0.2, upLead: 4.5, upHelp: 2.2 };
  // off the back of the screen (more than viewBack metres behind the leader): an extra push on top of that, growing
  // with the distance, until the rider is back in the picture. Nobody is moved; far = a last safety net only.
  const OFF = { base: 3, k: 0.25, max: 8, up: 1.6, far: 140 };
  G.RACE_OFF = OFF;
  // nobody stops: on a climb a slow nisse kicks along at walking pace; on flat or downhill ground it pushes off
  // with its feet below VPUSH
  const VCRAWL = 2.6, VPUSH = 7.5, PUSH = 3.2;
  G.RACE_SPEED = { VCRAWL, VPUSH };
  // hit from behind: the one in front gets the whole momentum exchange (share), and on a real hit (the 'bump' event)
  // a kick forward on top: up to boost m/s, full at a closing speed of full m/s, times the hitter's weight against
  // the pair (2 ma / (ma + mb), kept within 0.4..1.2: a little one hardly moves a big one)
  const BUMP = { share: 1, boost: 1.5, full: 3 };
  // landing on another sled (centres compared): on its front half a kick forward (at least kick m/s faster than it,
  // and it is pressed down: slow) and a short hop off its nose; on its back half braked to brake m/s below it, and it
  // gets a push (hit from behind). hop = the bounce (m/s off the slope; it used to be 4.5-7 m/s straight up, and on a
  // downhill the one below ran off meanwhile). again = s in which landing on the same sled again gives no new kick or push.
  const STOMP = { kick: 2.2, brake: 1.0, push: 1.0, slow: 0.92, hop: 3.2, again: 0.4 };
  G.RACE_BUMP = BUMP; G.RACE_STOMP = STOMP;
  // jumps: the leap just after a crest or lip pushes forward (fwd m/s, the same for every sled) and up (up = share
  // of the sled's jump); landing on a downslope turns a share (land) of the fall into speed; snow friction goes on in
  // the air (airf); each push-off costs a little (cost m/s); a press up to buf seconds before an edge waits for it
  const LEAP = { fwd: 3.5, up: 0.45, airf: 1, cost: 0.3, buf: 0.2, reach: 9, low: 3.2 * SPENST };
  G.RACE_LEAP = LEAP;
  // the race's snow: a little less slippery than on the sled ride (P.mu 0.035)
  const MU = 0.045;
  G.RACE_MU = MU;
  // Landing (from økt 28): the fall's speed into the snow, less the jump's own push (jn), carries on along it
  // (sqrt(along² + fall²)): flying over a hump, a drop or down the ski jump neither brakes nor speeds a sled up
  // compared with riding the ground. Only the face of a climb takes the fall (as before): a hop does not make a
  // climb cheaper. (Before: the part of the speed into the snow was lost, and 60 % of it came back on a downslope; at
  // race speed the sleds fly off every small hump, so they were braked over each one.)
  // leapfrog («bukkesprang»): a jump from the ground with someone in front (its tail at most reach0 + reachK x HOPP
  // + reachV x the speed we close in with, metres from our nose; not pulling away from us faster than -close m/s,
  // neither of us on a climb, it on the snow) pushes off its back. Up: enough to clear its top by clear m (a big
  // sled's own jump does not even reach the top of another big one); forward: enough to come down past its nose
  // (past m). The arc's speed is borrowed: landing, the jumper keeps what it had (less the jump's cost), but at least
  // lead m/s more than the one below, which is pressed down (press m/s). The two do not bump while it is in the air.
  // (On a downhill the one below gains speed from the slope while the jumper flies: the push forward allows for
  // that.) Blocking: the one below jumps within block s of the push-off - the vault is off (the jumper flies on at
  // just under its speed and comes down on it or behind it), «BLOKK!».
  // (økt 28: the window was 0.45 + 1.1 x HOPP m and -0.3 m/s; at race speed a sled catching up was in it for well
  // under half a second and bumped into the back of the other first - the bump shoves the one in front away.)
  const VAULT = { reach0: 1.5, reachK: 2.4, reachV: 0.35, clear: 0.3, past: 0.5, lead: 0.6, press: 0.6, close: 0.6, block: 0.35 };
  G.RACE_VAULT = VAULT;
  G.RACE_CU = CU;          // (objects, so the balance tools can try other numbers)

  const SECTION_W = {
    fjell: { roll: 2.4, climb: 3.2, kicker: 1.6, drop: 1, house: 0.4, steep: 1.6 },
    skog: { roll: 2.4, climb: 3.2, kicker: 1.4, drop: 0.8, house: 1, steep: 1.3 },
    vann: { roll: 2.2, climb: 3.2, kicker: 1.4, drop: 0.6, house: 0.8, steep: 1.1 },
    grend: { house: 2.4, climb: 2.8, roll: 1.8, kicker: 1.2, drop: 0.6, steep: 1 },
    by: { house: 2.6, climb: 2.8, roll: 1.6, kicker: 1.2, drop: 0.7, steep: 1 },
  };

  // ---------- the course ----------
  // No obstacles: the duel is about the riders, their jumps and the shape of the ground. T.climbs lists the climbs
  // ({x0 foot, xc crest, x1 end of the landing, h height}); T.edges every place where the ground drops away under
  // a sled (crests, kicker lips, drops, roof ridges) - the CPU riders jump there.
  function buildCourse(seed, X0, L) {
    const T = new G.Terrain(seed, { intro: false });
    const r = T.rng;
    T.pieces.length = 0; T.cliffs.length = 0; T.items.length = 0;
    T.climbs = [];
    // the start is a ski jump (GRANÅSEN, see HILL): the riders wait on the bench at the top of the in-run (the start
    // bar is at X0), slide down the in-run and fly off the table; a press at the edge is a longer jump
    const J = HILL;
    T.cur = { x: X0 - J.top - J.bench, y: 0, m: J.mTop };
    T.seg(J.top, J.mTop, 'hill');            // the platform behind the bench (the start house stands on it)
    T.seg(J.bench, J.mBench, 'hill');        // the start bench, where the riders line up
    T.seg(J.drop0, J.mIn, 'hill');           // the in-run drops away
    T.seg(J.inrun, J.mIn, 'hill');
    T.seg(J.curve, J.mTable, 'hill');        // the curve into the take-off
    T.seg(J.table, J.mTable, 'hill');
    const xt = T.cur.x, yt = T.cur.y;
    T.step(J.lip, 'table');                  // the front of the table
    T.kink(J.mKnoll);
    T.seg(J.knoll, J.mLand, 'hill');         // the knoll, rounding into the landing slope
    T.seg(J.land, J.mLand, 'hill');
    const xl = T.cur.x;
    T.seg(J.trans, J.mOut, 'hill');          // the bottom of the landing hill
    T.seg(J.out, J.mOut, 'hill');            // the outrun, on into the course
    T.hill = { xTop: X0 - J.top - J.bench, x0: X0 - J.bench, xs: X0, xt, yt, lip: J.lip, xl, x1: T.cur.x };
    hillLength(T);
    let last = 'start', quiet = 0, lastClimb = T.cur.x - 120, lastSteep = T.cur.x - 200;
    while (T.cur.x < X0 + L + 10) {
      const z = G.zoneAt(T.cur.x).id;
      const w = SECTION_W[z] || SECTION_W.skog;
      let tot = 0; const opts = [];
      for (const k in w) { let wt = w[k]; if (k === last) wt *= 0.3; opts.push([k, wt]); tot += wt; }
      let q = r() * tot, type = opts[0][0];
      for (const [k, wt] of opts) { q -= wt; if (q <= 0) { type = k; break; } }
      if (T.cur.x - lastClimb > 230 && last !== 'climb') type = 'climb';      // a climb at least every ~250 m
      if (T.cur.x - lastSteep > 400 && last !== 'steep' && type !== 'climb') type = 'steep';  // and a steep pitch now and then
      if (type === 'climb') lastClimb = T.cur.x;
      if (type === 'steep') lastSteep = T.cur.x;
      sec[type](T, r, z);
      last = type;
      if (++quiet > 200) break;
    }
    // the finish straight and a long run-out
    T.seg(30, 0.3); T.seg(60, 0.2); T.seg(80, 0.12); T.seg(80, 0.08);
    // nothing on the course: no pickups, rocks, piles or rails
    T.items.length = 0; T.rocks.length = 0; T.piles.length = 0; T.rails.length = 0; T.posts.length = 0;
    T.clearUntil = 1e9;
    T.ensure = function () {};      // the course is complete; never add random sections
    T.prune = function () {};
    T.edges = [];
    const ps = T.pieces;
    for (let i = 0; i + 1 < ps.length; i++) {
      const p = ps[i], q2 = ps[i + 1];
      if (q2.y0 > p.y1 + 0.02 || q2.m0 > p.m1 + 0.03) {
        const hill = Math.abs(p.x1 - T.hill.xt) < 0.01;
        T.edges.push({ x: p.x1, id: i, hill, crest: hill || T.climbs.some((c) => Math.abs(c.xc - p.x1) < 0.01) });
      }
    }
    T.crests = T.edges.filter((e) => e.crest);
    // on a climb (from its foot to the crest): the leader ploughs, the others ride in its track, nobody leapfrogs
    const CL = T.climbs.slice().sort((a, b) => a.x0 - b.x0);
    T.climbAt = (x) => { for (const c of CL) { if (x < c.x0) return false; if (x <= c.xc) return true; } return false; };
    return T;
  }
  // the jump's length as a ski jump is measured: along the hill from the edge of the table (the knoll's top)
  function hillLength(T) {
    const H = T.hill, xs = [], ds = [];
    let d = 0, px = H.xt, py = T.h(H.xt + 1e-6);
    for (let x = H.xt; x < H.x1 - 1e-6; x += 0.25) {           // (the course ends at x1 while this runs)
      const y = T.h(Math.max(x, H.xt + 1e-6));
      d += Math.hypot(x - px, y - py); px = x; py = y;
      xs.push(x); ds.push(d);
    }
    H.dist = (x) => {
      if (x <= H.xt) return 0;
      const i = Math.min(xs.length - 1, Math.floor((x - H.xt) / 0.25));
      return ds[i];
    };
    H.xAt = (dd) => { for (let i = 0; i < ds.length; i++) if (ds[i] >= dd) return xs[i]; return H.x1; };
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
    // a run-in that builds speed, a dip, a climb and a crest with a steep landing behind it
    climb(T, r) {
      T.seg(r.range(12, 17), r.range(0.42, 0.56));
      T.seg(r.range(5, 7), r.range(-0.02, 0.06));
      const m = -r.range(CLIMB.m0, CLIMB.m1), hgt = r.range(CLIMB.h0, CLIMB.h1);
      const x0 = T.cur.x, y0 = T.cur.y;
      T.seg(4, m);
      const ml = m - CLIMB.lip, hl = 3 * -(m + ml) / 2;           // a steeper lip at the top throws fast sleds up
      T.seg(Math.max(2, (hgt - 2 * -m - hl) / -m), m);
      if (CLIMB.lip > 0) T.seg(3, ml);
      const xc = T.cur.x;
      const mL = r.range(CLIMB.mL0, CLIMB.mL1);
      T.kink(mL);
      T.seg(r.range(15, 20), mL);
      T.seg(r.range(8, 10), r.range(0.3, 0.36));
      T.climbs.push({ x0, xc, x1: xc + 24, h: y0 - T.h(xc - 0.01), m });
    },
    // a steep pitch (from økt 28): it falls away at 40-45 degrees for 20-30 m, then rounds out
    steep(T, r) {
      T.seg(r.range(8, 12), r.range(0.3, 0.38));
      T.seg(r.range(6, 8), r.range(0.84, 0.95));
      T.seg(r.range(14, 22), r.range(0.86, 1.0));
      T.seg(r.range(16, 20), r.range(0.3, 0.36));
    },
    house(T, r, z) {
      T.seg(r.range(6, 9), r.range(0.24, 0.32));
      T.sec_house(0, { id: z === 'grend' || z === 'by' ? z : 'skog' });
    },
  };
  const CLIMB = { h0: 5, h1: 10, m0: 0.34, m1: 0.46, lip: 0.3, mL0: 0.55, mL1: 0.7 };
  G.RACE_CLIMB = CLIMB;
  // the ski jump at the start (lengths in metres along x, m = slopes): platform, bench, in-run, curve, table, the
  // lip under the table's edge, knoll, landing slope, the bottom and the outrun
  const HILL = {
    top: 14, mTop: 0.08, bench: 22, mBench: 0.16, drop0: 9, mIn: 0.62, inrun: 46, curve: 14, mTable: 0.19, table: 7,
    lip: 2.4, mKnoll: 0.32, knoll: 16, mLand: 0.74, land: 58, trans: 32, mOut: 0.22, out: 22,
  };
  G.RACE_HILL = HILL;
  G.RACE_HILL_K = 50;     // the K-point (m along the hill), red on the landing slope

  // ---------- the race ----------
  class Race {
    // opts: seed, track (0-3), sleds [4 ids], humans [4 bools], grid (seat ids from the front), level,
    // viewBack (metres from the leader to the back edge of the picture; the camera keeps it up to date)
    constructor(opts) {
      this.o = opts = Object.assign({ seed: 1, track: 0, sleds: ['ratt', 'kjelke', 'akebrett', 'rumpe'], humans: [false, false, false, false], grid: [0, 1, 2, 3], viewBack: 32 }, opts || {});
      if (opts.maxSpread != null && opts.viewBack === 32) opts.viewBack = opts.maxSpread;
      this.seed = opts.seed >>> 0;
      this.track = G.RACE_TRACKS[((opts.track | 0) % 4 + 4) % 4];
      this.X0 = this.track.x0;
      this.L = opts.length || G.RACE_LEN;
      this.XF = this.X0 + this.L;
      this.t = buildCourse(this.seed, this.X0, this.L);
      this.gates = [];
      for (let k = 1; k <= G.RACE_GATES; k++) this.gates.push({ k, x: this.X0 + (this.L * k) / (G.RACE_GATES + 1), owner: -1 });
      this.viewBack = opts.viewBack;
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
      this.flyT = {};
    }
    newRider(seat, sled, human) {
      return {
        seat, S: G.SLEDS[sled] || G.SLEDS.kjelke, human, x: 0, y: 0, px: 0, vx: 0, vy: 0, s: 0, ang: 0, mode: 'wait',
        airT: 0, coyote: 9, jumped: false, buffer: 0, crouch: 0, cool: 0, stun: 0, fin: false, finT: 0,
        place: 0, gatePts: 0, finPts: 0, pts: 0, gatesWon: [], jumps: 0, bumps: 0, respawns: 0, stomps: 0, flyovers: 0, off: false, offT: 0, offN: 0, offMax: 0,
        kick: false, kickT: 0.25, kicks: 0, upJump: null, jn: 0, edgeBuf: 0, landT: -9, pb: 0, pt: 0, bumpT: {}, holdT: 0,
        vO: -1, vS: 0, vT: -9, vaults: 0, blocked: 0, blocks: 0, hj: 0, hillD: 0,
      };
    }
    place(rd, x) {
      rd.x = x; rd.px = x; rd.y = this.t.h(x); rd.ang = Math.atan(this.t.slope(x));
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
      if (rd.stun > 0) return;
      // being leapfrogged: jumping right as the other pushes off our back blocks it
      if (rd.mode === 'ground') for (const v of this.riders) if (v.vO === rd.seat && this.time - v.vT <= VAULT.block) this.block(v, rd);
      // pressed a moment before a crest or a lip: the jump waits for the edge, so early is as good as on time
      if (rd.mode === 'ground' && this.edgeAhead(rd, Math.max(0.5, rd.s * LEAP.buf))) { rd.edgeBuf = LEAP.buf + 0.05; return; }
      if (rd.mode === 'ground' || (rd.mode === 'air' && !rd.jumped && rd.coyote < 0.12)) this.jump(rd);
      else if (rd.mode === 'air') rd.buffer = 0.13;        // pressed a moment early: jump on landing
    }
    edgeAhead(rd, d) {
      const E = this.t.edges;
      let lo = 0, hi = E.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (E[mid].x < rd.x) lo = mid + 1; else hi = mid; }
      return lo < E.length && E[lo].x - rd.x <= d ? E[lo] : null;
    }
    // From the ground the push-off is at right angles to the slope, so a hop neither costs nor gains speed along it.
    // On a climb it is straight up (never backwards), and the landing is held to what the sled would have had on
    // the ground, so hopping never makes a climb cheaper. Just after a crest or a lip (in the air) it is straight up:
    // the well-timed jump that carries a sled far down the other side.
    jump(rd) {
      const J = rd.S.jump;
      rd.upJump = null;
      const o = this.vaultOf(rd);                          // (before the jump's cost: is it closing in?)
      // every push-off costs a little (a jump is never free speed)
      if (rd.mode === 'ground') rd.s = Math.max(rd.fin ? 3 : VCRAWL, rd.s - LEAP.cost); else rd.vx = Math.max(2, rd.vx - LEAP.cost);
      if (rd.mode === 'ground') {
        const m = this.t.slope(rd.x), c = 1 / Math.sqrt(1 + m * m);
        const vx = rd.s * c, vy = rd.s * m * c;
        this.hillOff(rd);
        rd.jn = J;
        if (m < -0.05 && this.t.climbAt(rd.x)) { rd.upJump = { s: rd.s, a: P.g * m * c - MU * P.g * c + this.catchup(rd, this.lead(), true) }; rd.vx = vx; rd.vy = vy - J; }
        else if (o) {
          // leapfrog: high enough to clear it, and the time in the air carries us past its nose
          const Jv = Math.max(J, Math.sqrt(2 * P.g * c * (this.lift(o) + o.S.hgt * 0.85 + VAULT.clear)));
          this.setVx(o, this.vxOf(o) - VAULT.press); o.crouch = 1;
          rd.vy = vy - Jv * c;
          rd.vx = this.vaultVx(rd, o, vx + Jv * m * c, rd.vy);
          rd.vO = o.seat; rd.vS = rd.s; rd.vT = this.time; rd.vaults++; rd.jn = Jv;
          this.flyT[rd.seat * 4 + o.seat] = this.time + 0.6;      // (no FORBI! on top of it)
        } else { rd.vx = vx + J * m * c; rd.vy = vy - J * c; }
      } else { rd.vx += LEAP.fwd; rd.vy -= J * LEAP.up; rd.jn = J * LEAP.up; }
      rd.mode = 'air'; rd.jumped = true; rd.coyote = 9; rd.airT = 0; rd.buffer = 0;
      rd.jumps++;
      this.emit('jump', rd);
      if (rd.vO >= 0) this.emit('vault', rd, { other: rd.vO });
    }
    // the one right in front to leapfrog (see VAULT), or null
    vaultOf(rd) {
      if (rd.mode !== 'ground' || rd.fin) return null;
      const T = this.t, climb = (x) => T.slope(x) < -0.05 && T.climbAt(x);
      if (climb(rd.x) || T.slope(rd.x) < -0.3) return null;
      const v = this.vxOf(rd);
      let best = null, bd = 1e9;
      for (const o of this.riders) {
        if (o === rd || o.fin || o.mode === 'wait' || o.x <= rd.x) continue;
        const gap = o.x - rd.x - (o.S.len + rd.S.len) / 2, closing = v - this.vxOf(o);
        if (gap > VAULT.reach0 + VAULT.reachK * rd.S.hop + VAULT.reachV * Math.max(0, closing) || gap >= bd) continue;
        if (this.lift(o) > 0.4 || climb(o.x) || closing < -VAULT.close) continue;
        best = o; bd = gap;
      }
      return best;
    }
    // A leapfrog's speed forward: the least (at least vxMin, and at least the other's) that brings it down past the
    // other's nose, worked out on the real ground ahead (the snow may round off or fall away under the arc) with the
    // other riding on meanwhile. (Before økt 28 it assumed the slope went on unchanged: where it rounded off the
    // jumper came down short, on the other's back.)
    vaultVx(rd, o, vxMin, vy0) {
      const T = this.t, dt = 1 / 60, N = 150, need = (rd.S.len + o.S.len) / 2 + VAULT.past;
      const ox = this.vxPath || (this.vxPath = new Float64Array(N + 1));
      {
        let x = o.x, s = o.mode === 'ground' ? o.s : Math.hypot(o.vx, o.vy);
        ox[0] = x;
        for (let k = 1; k <= N; k++) {
          const m = T.slope(x), c = 1 / Math.sqrt(1 + m * m);
          s = Math.max(VCRAWL, s + (P.g * m * c - MU * P.g * c - P.drag * o.S.drag * s * s) * dt);
          x += s * c * dt; ox[k] = x;
        }
      }
      const ahead = (vx) => {
        let x = rd.x, y = rd.y, ux = vx, uy = vy0;
        for (let k = 1; k <= N; k++) {
          const sp = Math.hypot(ux, uy), mb = T.slope(x), cb = 1 / Math.sqrt(1 + mb * mb);
          ux += (-P.drag * rd.S.drag * sp * ux - MU * P.g * cb * cb * LEAP.airf) * dt;
          uy += (P.g - P.drag * rd.S.drag * sp * uy) * dt;
          x += ux * dt; y += uy * dt;
          if (k > 2 && y >= T.h(x)) return x - ox[k];
        }
        return 1e9;
      };
      let lo = Math.max(vxMin, this.vxOf(o));
      if (ahead(lo) >= need) return lo;
      let hi = lo + 14;
      if (ahead(hi) < need) return hi;
      for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (ahead(mid) >= need) hi = mid; else lo = mid; }
      return hi;
    }
    // the one being leapfrogged jumped right away: the vault is off
    block(v, o) {
      v.vO = -1;
      v.vx = Math.max(2, Math.min(v.vx, this.vxOf(o) - 0.3));
      v.blocked++; o.blocks++;
      this.emit('block', o, { other: v.seat });
    }
    // leaving the ground on the ski jump's table: the flight is measured when it lands
    hillOff(rd) { const H = this.t.hill; if (H && rd.x > H.xt - 8 && rd.x <= H.xt + 0.01) rd.hj = 1; }

    // ---------- simulation ----------
    update(dt) {
      if (this.over) return;
      const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n;
      for (let i = 0; i < n && !this.over; i++) this.step(h);
    }
    lead() {
      let x = -1e9, x2 = -1e9, seat = -1, v = 0, k = 0;
      for (const rd of this.riders) {
        if (rd.fin) continue;
        v += rd.mode === 'ground' ? rd.s : rd.vx; k++;
        if (rd.x > x) { x2 = x; x = rd.x; seat = rd.seat; } else if (rd.x > x2) x2 = rd.x;
      }
      if (seat < 0) for (const rd of this.riders) if (rd.x > x) { x = rd.x; seat = rd.seat; }
      return { x, x2: x2 < -1e8 ? x : x2, seat, v: k ? v / k : 10 };
    }
    // on a climb the leader ploughs fresh snow (held back harder) and the ones behind ride in its track
    catchup(rd, ld, up) {
      if (rd.fin || this.state !== 'run') return 0;
      const behind = ld.x - rd.x;
      if (behind < 0.3) return -(CU.lead + CU.leadK * Math.min(Math.max(0, rd.x - ld.x2), 12)) * (up ? CU.upLead : 1);
      let a = CU.help * Math.min(1, CU.base + behind / CU.span) * (up ? CU.upHelp : 1);
      const out = behind - this.viewBack;
      if (out > 0) a += Math.min(OFF.max, OFF.base + OFF.k * out) * (up ? OFF.up : 1);
      return a;
    }
    step(dt) {
      this.time += dt;
      if (this.state !== 'run') return;
      this.runT += dt;
      const ld = this.lead();
      this.packV += (ld.v - this.packV) * Math.min(1, dt * 2);
      // heights are measured from the ground under each sled (a long sled behind a short one on a steep slope still
      // meets it)
      for (const rd of this.riders) {
        rd.pb = this.lift(rd); rd.pt = rd.pb + rd.S.hgt; rd.px = rd.x;
        // off the back of the picture?
        const off = !rd.fin && ld.x - rd.x > this.viewBack;
        if (off) { if (!rd.off) { rd.offN++; this.emit('off', rd); } rd.offT += dt; rd.offMax = Math.max(rd.offMax, ld.x - rd.x - this.viewBack); }
        else if (rd.off) this.emit('back', rd);
        rd.off = off;
      }
      for (const rd of this.riders) {
        if (rd.stun > 0) rd.stun -= dt;
        if (rd.holdT > 0) rd.holdT -= dt;
        if (rd.edgeBuf > 0) { rd.edgeBuf -= dt; if (rd.edgeBuf <= 0 && rd.mode === 'ground') { rd.edgeBuf = 0; this.jump(rd); } }
        if (rd.cool > 0) rd.cool -= dt;
        if (rd.mode === 'ground') this.stepGround(rd, dt, ld);
        else this.stepAir(rd, dt, ld);
      }
      this.checkRear(ld);
      this.collide(dt);
      this.checkFly();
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
      const mu = p.surf === 'ice' ? P.muIce : p.surf === 'ridge' ? P.muRidge : MU;
      const up = m < -0.05;
      let a = P.g * sn - mu * P.g * c - P.drag * S.drag * rd.s * rd.s + this.catchup(rd, ld, up && T.climbAt(rd.x));
      if (rd.fin) a -= rd.s > 6 ? 2.5 : 0;
      if (rd.stun > 0) a -= 0.8;
      let kick = false;
      if (!rd.fin && !up && rd.s < VPUSH && a < PUSH) { a = PUSH; kick = true; }    // pushing off on the flat
      rd.s += a * dt;
      if (rd.s > P.vmax) rd.s -= (rd.s - P.vmax) * Math.min(1, 1.6 * dt);
      const vmin = rd.fin ? 3 : VCRAWL;
      if (rd.s <= vmin) { rd.s = vmin; kick = !rd.fin; }                            // kicking up the climb
      rd.kick = kick || (up && !rd.fin && rd.s < VCRAWL + 0.8);
      if (rd.kick) { rd.kickT += dt; if (rd.kickT >= 0.3) { rd.kickT = 0; rd.kicks++; this.emit('kick', rd); } } else rd.kickT = 0.22;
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
      // crouched when pressing; pumping with each kick when kicking along
      const want = rd.holdT > 0 || rd.stun > 0 ? 1 : rd.kick ? (rd.kickT < 0.13 ? 0.9 : 0.15) : 0;
      rd.crouch += (want - rd.crouch) * Math.min(1, (rd.kick ? 20 : 12) * dt);
    }
    toAir(rd) {
      rd.mode = 'air'; rd.coyote = 0; rd.jumped = false; rd.airT = 0; rd.upJump = null; rd.kick = false;
      this.hillOff(rd);
      if (rd.edgeBuf > 0) { rd.edgeBuf = 0; this.jump(rd); }
    }
    stepAir(rd, dt, ld) {
      const T = this.t, S = rd.S;
      rd.airT += dt; rd.coyote += dt;
      if (rd.buffer > 0) rd.buffer -= dt;
      const ahead = rd.x + Math.max(0, rd.vx) * 0.25;
      const d = wrap(rd.ang - Math.atan(T.slope(ahead)));
      rd.ang -= Math.sign(d) * Math.min(Math.abs(d), 3.2 * dt);
      rd.crouch += (0.25 - rd.crouch) * Math.min(1, 10 * dt);
      const sp = Math.hypot(rd.vx, rd.vy);
      // the catch-up rule and snow friction act in the air as on the ground below, so flying is no way around them
      const below = T.slope(rd.x), cb = 1 / Math.sqrt(1 + below * below);
      rd.vx += (-P.drag * S.drag * sp * rd.vx + this.catchup(rd, ld, below < -0.05 && T.climbAt(rd.x)) * cb - MU * P.g * cb * cb * LEAP.airf) * dt;
      rd.vy += (P.g - P.drag * S.drag * sp * rd.vy) * dt;
      if (rd.vx < 2) rd.vx = 2;
      rd.x += rd.vx * dt; rd.y += rd.vy * dt;
      const gy = T.h(rd.x);
      if (isFinite(gy) && rd.y >= gy) { rd.y = gy; this.land(rd); }
    }
    land(rd) {
      const T = this.t, m = T.slope(rd.x), c = 1 / Math.sqrt(1 + m * m);
      let s = rd.vx * c + rd.vy * m * c;
      const impact = Math.max(0, rd.vy * c - rd.vx * m * c);
      // the fall into the snow (not the jump's own push) carries on along it, except on the face of a climb (MU)
      const fall = Math.max(0, impact - (rd.jn || 0));
      if (s > 0 && !(m < -0.05 && T.climbAt(rd.x))) s = Math.sqrt(s * s + fall * fall);
      rd.jn = 0;
      if (rd.hj) {
        rd.hj = 0;
        const H = T.hill;
        if (rd.x > H.xt + 1) { rd.hillD = H.dist(rd.x); this.emit('hill', rd, { d: rd.hillD }); }
      }
      const vmin = rd.fin ? 3 : VCRAWL;
      if (rd.upJump && m < -0.05) s = Math.min(s, rd.upJump.s + Math.min(0, rd.upJump.a) * rd.airT);
      rd.upJump = null;
      if (rd.vO >= 0) {
        // (a leapfrog's arc was borrowed: what we had, or a little more than the one we went over)
        const o = this.riders[rd.vO];
        s = Math.min(s, Math.max(rd.vS, (o.mode === 'ground' ? o.s : Math.hypot(o.vx, o.vy)) + VAULT.lead));
        rd.vO = -1;
      }
      rd.s = G.clamp(s, vmin, P.boostMax);
      rd.mode = 'ground'; rd.landT = this.time;
      rd.ang = Math.atan(m) + wrap(rd.ang - Math.atan(m)) * 0.5;
      if (rd.airT > 0.25) this.emit('land', rd, { impact, air: rd.airT });
      if (rd.buffer > 0 && rd.stun <= 0) this.jump(rd);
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
            if (a.mode === 'wait' || b.mode === 'wait' || a.vO === b.seat || b.vO === a.seat) continue;
            if (a.x > b.x) { const t = a; a = b; b = t; }                // a behind, b ahead
            const minD = (a.S.len + b.S.len) / 2;
            const dx = b.x - a.x;
            if (dx >= minD) continue;
            // the boxes only meet if they overlap in height too
            const ha = this.lift(a), hb = this.lift(b);
            if (ha >= hb + b.S.hgt * 0.85 - 0.02 || hb >= ha + a.S.hgt * 0.85 - 0.02) continue;
            // coming down from above onto the other one: bounce off its back
            const aAbove = a.mode === 'air' && a.vy > 0 && a.pb >= b.pb + b.S.hgt * 0.85 - 0.25;
            const bAbove = b.mode === 'air' && b.vy > 0 && b.pb >= a.pb + a.S.hgt * 0.85 - 0.25;
            any = true;
            if (aAbove || bAbove) { this.stomp(aAbove ? a : b, aAbove ? b : a); continue; }
            // landed deep inside another sled (came down at a slant, or the ground of a climb rose under it): it
            // bounces off on top, not through the queue
            if (minD - dx > 0.45 * minD) {
              const fresh = (r) => (r.mode === 'air' && this.lift(r) < r.pb) || (r.mode === 'ground' && this.time - r.landT < 0.06);
              const up = fresh(a) ? a : fresh(b) ? b : null;
              if (up) { this.stomp(up, up === a ? b : a); continue; }
            }
            this.bump(a, b, minD - dx, dt);
          }
        }
        if (!any) return;
      }
      // still squeezed (one sled shoved into the next one, which a heavy one holds back): line them up from the
      // front, each one just behind the one ahead
      const order = rs.filter((r) => r.mode !== 'wait').sort((p, q2) => q2.x - p.x);
      for (let i = 1; i < order.length; i++) {
        const b = order[i];
        for (let j = 0; j < i; j++) {
          const a = order[j], minD = (a.S.len + b.S.len) / 2;
          if (a.x - b.x >= minD - 0.01 || a.vO === b.seat || b.vO === a.seat) continue;
          const ha = this.lift(a), hb = this.lift(b);
          if (ha >= hb + b.S.hgt * 0.85 - 0.02 || hb >= ha + a.S.hgt * 0.85 - 0.02) continue;
          b.x = a.x - minD;
          if (b.mode === 'ground') b.y = this.t.h(b.x);
        }
      }
    }
    // height of the sled above the ground under it
    lift(rd) { const g = this.t.h(rd.x); return isFinite(g) ? Math.max(0, g - rd.y) : 0; }
    stomp(up, low) {
      const top = this.lift(low) + low.S.hgt * 0.85, g = this.t.h(up.x);
      if (isFinite(g)) up.y = Math.min(up.y, g - top);
      if (up.mode === 'ground') { up.mode = 'air'; up.airT = 0; up.upJump = null; up.kick = false; }
      const vLow = this.vxOf(low), front = up.x >= low.x;
      const key = 16 + Math.min(up.seat, low.seat) * 4 + Math.max(up.seat, low.seat), again = up.bumpT[key] > this.time - STOMP.again;
      up.bumpT[key] = this.time;
      if (front) {
        // on its nose: off you go, ahead of it
        up.vx = again ? Math.max(up.vx, vLow + STOMP.kick) : Math.max(up.vx, vLow) + STOMP.kick;
        if (!again) this.setVx(low, vLow * STOMP.slow);
      } else {
        // on its back: you lose your speed to it and slide off behind
        up.vx = Math.max(2, Math.min(up.vx, vLow - STOMP.brake));
        if (!again) this.setVx(low, vLow + STOMP.push);
      }
      // the hop is off the slope, not straight up (on a downhill the snow falls away under a straight hop, and the
      // one below runs on meanwhile)
      up.vy = up.vx * this.t.slope(up.x) - STOMP.hop;
      up.jumped = true; up.coyote = 9; up.airT = 0; up.upJump = null; up.jn = STOMP.hop;
      if (!again) up.stomps++;
      this.emit('stomp', up, { other: low.seat, front, again });
    }
    // speed along x (on the ground: along the slope)
    vxOf(r) { return r.mode === 'ground' ? r.s / Math.sqrt(1 + Math.pow(this.t.slope(r.x), 2)) : r.vx; }
    bump(a, b, pen, dt) {
      const ma = a.S.mass, mb = b.S.mass, tot = ma + mb;
      // push apart, heavier moves less
      a.x -= pen * (mb / tot); b.x += pen * (ma / tot);
      for (const r of [a, b]) if (r.mode === 'ground') { r.y = this.t.h(r.x); }
      const va = this.vxOf(a), vb = this.vxOf(b);
      const close = va - vb;
      if (close > 0) {
        const e = 0.25, p = ma * va + mb * vb;
        let na = (p - mb * e * close) / tot, nb = (p + ma * e * close) / tot;
        na -= 0.35 * Math.min(1, close / 3);           // bumping into someone costs a little extra
        nb = vb + (nb - vb) * BUMP.share;              // ...and shoves the one in front along
        const key = Math.min(a.seat, b.seat) * 4 + Math.max(a.seat, b.seat);
        const hit = close > 0.6 && !(a.bumpT[key] > this.time - 0.35);
        // a real hit: the one in front gets a kick forward too
        const boost = hit ? BUMP.boost * Math.min(1, close / BUMP.full) * G.clamp(2 * ma / tot, 0.4, 1.2) : 0;
        this.setVx(a, na); this.setVx(b, nb + boost);
        if (hit) { a.bumpT[key] = this.time; a.bumps++; this.emit('bump', a, { other: b.seat, close, boost }); }
      }
    }
    setVx(r, vx) {
      if (r.mode === 'ground') {
        const m = this.t.slope(r.x), c = 1 / Math.sqrt(1 + m * m);
        r.s = Math.max(r.fin ? 3 : VCRAWL, vx / c);
        r.vx = r.s * c; r.vy = r.vx * m;
      } else r.vx = Math.max(2, vx);
    }
    // flying past someone (over their head)
    checkFly() {
      for (const a of this.riders) {
        if (a.mode !== 'air' || a.fin) continue;
        for (const b of this.riders) {
          if (b === a || b.fin) continue;
          if (a.px < b.px && a.x >= b.x && this.lift(a) > this.lift(b) + b.S.hgt * 0.5) {
            const key = a.seat * 4 + b.seat;
            if (this.flyT[key] > this.time - 1) continue;
            this.flyT[key] = this.time;
            a.flyovers++;
            this.emit('flyover', a, { other: b.seat });
          }
        }
      }
    }

    // ---------- gates, finish, the rear edge ----------
    checkGates() {
      for (const g of this.gates) {
        if (g.owner >= 0) continue;
        let best = null;
        for (const rd of this.riders) if (rd.x >= g.x && (!best || rd.x > best.x)) best = rd;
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
      // a last safety net only (the push off the screen brings riders back long before this)
      const lim = ld.x - this.viewBack - OFF.far;
      for (const rd of this.riders) {
        if (rd.fin || rd.x >= lim) continue;
        rd.mode = 'ground'; rd.s = Math.max(VPUSH, this.packV); rd.upJump = null;
        this.place(rd, ld.x - this.viewBack + 2);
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

    // ---------- the network race: the whole moving state as plain numbers (the course is rebuilt from the seed) ----------
    snap() {
      return {
        T: this.time, rT: this.runT, st: this.state, ov: this.over ? 1 : 0, fF: this.firstFinT, pv: this.packV, vb: this.viewBack,
        or: this.order.slice(), g: this.gates.map((g) => g.owner), fl: this.flyT,
        r: this.riders.map((rd) => {
          const a = SNUM.map((k) => rd[k]);
          a.push(SBOOL.reduce((m, k, i) => m | (rd[k] ? 1 << i : 0), 0), SMODE.indexOf(rd.mode), rd.upJump ? rd.upJump.s : null, rd.upJump ? rd.upJump.a : null, rd.gatesWon.slice(), rd.bumpT, rd.vO, rd.vS);
          return a;
        }),
      };
    }
    load(s) {
      this.time = s.T; this.runT = s.rT; this.state = s.st; this.over = !!s.ov; this.firstFinT = s.fF; this.packV = s.pv; this.viewBack = s.vb;
      this.order = s.or.slice(); this.flyT = Object.assign({}, s.fl);
      s.g.forEach((o, i) => { if (this.gates[i]) this.gates[i].owner = o; });
      s.r.forEach((a, i) => {
        const rd = this.riders[i], n = SNUM.length;
        SNUM.forEach((k, j) => { rd[k] = a[j]; });
        SBOOL.forEach((k, j) => { rd[k] = !!(a[n] & (1 << j)); });
        rd.mode = SMODE[a[n + 1]] || 'ground';
        rd.upJump = a[n + 2] == null ? null : { s: a[n + 2], a: a[n + 3] };
        rd.gatesWon = a[n + 4].slice(); rd.bumpT = Object.assign({}, a[n + 5]);
        rd.vO = a[n + 6] == null ? -1 : a[n + 6]; rd.vS = a[n + 7] || 0;
      });
    }
  }
  const SNUM = ['x', 'y', 'px', 'vx', 'vy', 's', 'ang', 'airT', 'coyote', 'buffer', 'crouch', 'cool', 'stun', 'finT', 'place', 'gatePts', 'finPts', 'pts',
    'jumps', 'bumps', 'respawns', 'stomps', 'flyovers', 'kickT', 'kicks', 'jn', 'edgeBuf', 'landT', 'pb', 'pt', 'holdT', 'offT', 'offN', 'offMax',
    'vT', 'blocked', 'blocks', 'hj', 'hillD'];
  const SBOOL = ['jumped', 'fin', 'kick', 'off'];
  const SMODE = ['wait', 'ground', 'air'];
  // metres behind the leader that count as "off the screen" in a network race (the same on every device)
  G.RACE_NET_VIEW = 36;
  G.Race = Race;
  G.buildRaceCourse = buildCourse;

  // ---------- CPU riders ----------
  // Leaps off the top of each climb: it sees the crest coming, works out when the sled gets there and presses with
  // the level's timing noise (or lets one go by now and then). A rider ahead that it is catching up with gets
  // leapfrogged: it presses when the gap will be inside its window (VAULT), after a reaction delay and with the
  // level's timing noise. (Leaps off every lip and drop were tried: in a pack they cost more than they gave.)
  class RaceBot {
    constructor(race, seat, level) {
      this.race = race; this.seat = seat; this.L = G.RACE_LEVELS[level | 0] || G.RACE_LEVELS[1];
      this.rng = G.RNG((race.seed * 7 + seat * 977 + 13) >>> 0);
      this.ei = 0; this.plan = null; this.hopAt = null; this.hopSeen = {}; this.blockSeen = -9; this.blockAt = null;
      this.gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += this.rng(); return (s - 2) * 1.732; };
    }
    update() {
      const R = this.race, rd = R.riders[this.seat], E = R.t.crests;
      if (R.state !== 'run' || rd.fin) { this.plan = null; this.hopAt = null; return; }
      const now = R.time;
      // being leapfrogged: now and then it jumps right away and blocks it (if it reacts in time)
      if (rd.mode === 'ground' && rd.stun <= 0) {
        for (const v of R.riders) {
          if (v.vO !== this.seat || v.vT === this.blockSeen) continue;
          this.blockSeen = v.vT;
          const at = v.vT + this.L.react * (0.6 + this.rng() * 0.8);
          if (this.rng() < this.L.block && at - v.vT <= VAULT.block) this.blockAt = at;
        }
        if (this.blockAt != null && now >= this.blockAt) { this.blockAt = null; R.press(this.seat); return; }
      } else this.blockAt = null;
      // the next edge
      while (this.ei < E.length && E[this.ei].x < rd.x - 0.3) this.ei++;
      const e = E[this.ei];
      if (e && rd.mode === 'ground' && (!this.plan || this.plan.id !== e.id)) {
        const tr = this.reach(rd, e.x);
        if (tr != null && tr < 0.8) {
          // aims a little early: a press just before the edge waits for it
          this.plan = { id: e.id, at: now + Math.max(0, tr - 0.06 + this.gauss() * this.L.sd), skip: this.rng() < this.L.skip * (e.hill ? 0.4 : 1), done: false, x: e.x, crest: e.crest, hill: e.hill };
        }
      }
      if (this.plan && !this.plan.done && now >= this.plan.at) {
        this.plan.done = true;
        // leaps off a crest to fly over someone just beyond it (not into the back of someone it cannot clear)
        // (the ski jump: always, for the longest jump)
        if (!this.plan.skip && rd.x < this.plan.x + 6 && (this.plan.hill || (this.target(rd) && !this.blocked(rd, this.plan.crest)))) R.press(this.seat);
        return;
      }
      const edgeSoon = this.plan && !this.plan.done && this.plan.at - now < 0.6;
      // leapfrog the rider ahead
      if (rd.mode !== 'ground' || edgeSoon || rd.stun > 0) return;
      if (this.hopAt != null) {
        if (now >= this.hopAt) { this.hopAt = null; R.press(this.seat); }
        return;
      }
      let ahead = null, best = 1e9;
      for (const o of R.riders) {
        if (o === rd || o.fin) continue;
        const d = o.x - rd.x - (o.S.len + rd.S.len) / 2;
        if (d > -0.2 && d < best) { best = d; ahead = o; }
      }
      if (!ahead) return;
      // not on a climb (no leapfrog there: a hop only lands it back in the queue) and not at walking pace
      if (rd.s < 8 || R.t.slope(rd.x) < -0.05 || R.t.slope(rd.x + 2) < -0.05 || R.t.slope(ahead.x) < -0.05) return;
      const close = rd.s - (ahead.mode === 'ground' ? ahead.s : ahead.vx);
      if (close < 0.3 || ahead.mode !== 'ground') return;
      // when the gap will be at a point inside the window
      const reach = VAULT.reach0 + VAULT.reachK * rd.S.hop, aim = reach * (0.3 + 0.4 * this.rng());
      const wait = Math.max(0, best - aim) / close;
      if (wait > 1.2) return;
      const key = ahead.seat + ':' + Math.floor(now / 2);
      if (this.hopSeen[key]) return;
      this.hopSeen[key] = 1;
      if (this.rng() < this.L.hop) this.hopAt = now + Math.max(wait, this.L.react * (0.6 + this.rng() * 0.8)) + this.gauss() * this.L.sd;
    }
    // worth a leap: someone a few metres ahead to fly over, or (big sleds, whose leap is mostly the push forward)
    // always
    target(rd) {
      if (rd.S.jump * LEAP.up < LEAP.low) return true;
      for (const o of this.race.riders) if (o !== rd && !o.fin && o.x > rd.x - 0.5 && o.x < rd.x + LEAP.reach) return true;
      return false;
    }
    // someone just ahead that the leap would only crash into (off a crest, a much faster sled flies over anyway)
    blocked(rd, crest) {
      const lift = Math.pow(rd.S.jump * LEAP.up, 2) / (2 * P.g), v = Math.max(rd.vx, rd.s);
      for (const o of this.race.riders) {
        if (o === rd || o.fin) continue;
        const d = o.x - rd.x;
        if (d <= 0 || d > Math.max(3, v * 0.7) || lift >= o.S.hgt * 0.85 + 0.25) continue;
        if (crest && v - (o.mode === 'ground' ? o.s : o.vx) > 3.5) continue;
        return true;
      }
      return false;
    }
    // seconds until the sled reaches x on the ground (slopes, friction, drag and the catch-up rule), or null
    reach(rd, x) {
      const R = this.race, T = R.t, S = rd.S, dt = 1 / 60, ld = R.lead();
      let px = rd.x, s = rd.s;
      for (let t = 0; t < 1.5; t += dt) {
        if (px >= x) return t;
        const m = T.slope(px), c = 1 / Math.sqrt(1 + m * m);
        let a = P.g * m * c - MU * P.g * c - P.drag * S.drag * s * s + R.catchup(rd, ld, m < -0.05 && T.climbAt(px));
        if (m >= -0.05 && s < VPUSH) a = Math.max(a, PUSH);
        s = Math.max(VCRAWL, s + a * dt);
        px += s * c * dt;
      }
      return null;
    }
  }
  G.RaceBot = RaceBot;
})();
