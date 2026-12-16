'use strict';
/* SIM — the battle: teams take turns; on your turn one of your fighters can walk, hop and throw one thing.
   Fixed steps of 1/120 s and a seeded generator, so a battle is the same everywhere from the same commands.
   The view and the sounds learn what happened from battle.events (drained by the play scene).
   Pure logic; runs in node (tools/sim_test.js plays whole battles CPU against CPU).

   Phases: start (the banner, the camera finds the fighter; a buried fighter digs out) -> act (walk, hop,
   aim; the turn clock runs) -> fly (until everything thrown has landed) -> settle (everyone lands, snow
   stops sliding) -> ko (fighters out of strength faint) -> the next team's turn, or over. */
(function () {
  const G = (typeof window !== 'undefined' ? window : globalThis).G;
  const T = G.T, DT = G.DT, GRAV = G.GRAV, HW = G.CHW, HH = G.CHH;

  // ---------- the flight of one projectile (also used by the CPU players to look ahead) ----------
  // p: { k (weapon id), x, y, vx, vy, t, owner, drilled, mode }. Returns null while it flies, or
  // { e: 'hit'|'water'|'out'|'fuse'|'char'|'land'|'bounce'|'moon', x, y, ch } for what happened this step.
  G.MOON = { x: 1010, y: -1150, r: 70 };
  G.projStep = function (p, Tr, wind, dt, chars, ignoreChars) {
    const W = p.k === 'shard' ? G.SHARD : G.WP[p.k];
    if (W.thrust && p.t < W.burn) {
      const sp = Math.hypot(p.vx, p.vy) || 1;
      p.vx += (p.vx / sp) * W.thrust * dt; p.vy += (p.vy / sp) * W.thrust * dt;
    }
    p.vx += wind * W.wind * dt;
    p.vy += GRAV * dt;
    const x0 = p.x, y0 = p.y, x1 = p.x + p.vx * dt, y1 = p.y + p.vy * dt;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    let px = x0, py = y0;
    for (let k = 1; k <= n; k++) {
      const qx = x0 + ((x1 - x0) * k) / n, qy = y0 + ((y1 - y0) * k) / n;
      if (qy >= Tr.water) { p.x = qx; p.y = qy; return { e: 'water', x: qx, y: Tr.water }; }
      if (qx < -40 || qx > Tr.w + 40) { p.x = qx; p.y = qy; return { e: 'out', x: qx, y: qy }; }
      if (qy < G.MOON.y + 200 && Math.hypot(qx - G.MOON.x, qy - G.MOON.y) < G.MOON.r) { p.x = qx; p.y = qy; return { e: 'moon', x: qx, y: qy }; }
      const ty = Tr.at(qx, qy);
      if (ty) {
        if (W.drill && (ty === T.SNOW || ty === T.PACK || ty === T.TREE) && p.drilled < W.drill) {
          p.drilled = (p.drilled || 0) + 1;
          (p.path || (p.path = [])).push(qx, qy);
        } else if (W.bounce && p.mode !== 'rest') {
          // reflect off the surface: its normal from the solid cells around the hit
          let nx = 0, ny = 0;
          for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (Tr.at(qx + dx, qy + dy)) { nx -= dx; ny -= dy; }
          const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) { p.vx -= 2 * vn * nx; p.vy -= 2 * vn * ny; }
          p.vx *= W.bounce; p.vy *= W.bounce;
          p.x = px; p.y = py;
          if (Math.hypot(p.vx, p.vy) < 40) { p.vx = 0; p.vy = 0; p.mode = 'rest'; }
          p.t += dt;
          if (W.fuse && p.t >= W.fuse) return { e: 'fuse', x: p.x, y: p.y };
          return { e: 'bounce', x: p.x, y: p.y, v: Math.abs(vn) };
        } else if (W.roll) {
          p.x = px; p.y = py; p.mode = 'roll';
          return { e: 'land', x: px, y: py };
        } else {
          p.x = px; p.y = py;
          return { e: 'hit', x: px, y: py };
        }
      }
      if (!ignoreChars && chars) {
        const r = W.r || 3;
        for (const c of chars) {
          if (c.dead || (c.id === p.owner && p.t < 0.25)) continue;
          if (qx > c.x - HW - r && qx < c.x + HW + r && qy > c.y - HH - r && qy < c.y + r * 0.5) { p.x = qx; p.y = qy; return { e: 'char', x: qx, y: qy, ch: c }; }
        }
      }
      px = qx; py = qy;
    }
    p.x = x1; p.y = y1; p.t += dt;
    if (W.fuse && p.t >= W.fuse) return { e: 'fuse', x: p.x, y: p.y };
    return null;
  };
  // a cone at rest: it only falls if the ground under it goes away
  G.restStep = function (p, Tr, dt) {
    const W = G.WP[p.k];
    p.t += dt;
    if (!Tr.at(p.x, p.y + 4) && !Tr.at(p.x - 2, p.y + 4) && !Tr.at(p.x + 2, p.y + 4)) { p.mode = null; p.vy = 0; }
    if (W.fuse && p.t >= W.fuse) return { e: 'fuse', x: p.x, y: p.y };
    return null;
  };
  // the avalanche ball rolling along the ground: downhill it gathers speed (and snow: it grows)
  G.rollStep = function (p, Tr, dt) {
    p.t += dt; p.rt = (p.rt || 0) + dt;
    p.R = Math.min(22, (p.R || 7) + dt * 7);
    const surf = (x) => {
      // the ground near the ball: scan down from above its top
      let y = Math.round(p.y - p.R - 8);
      if (Tr.at(x, y)) { while (y > p.y - 60 && Tr.at(x, y)) y--; return y + 1; }
      const s = Tr.surface(x, y);
      return s;
    };
    const x = p.x, s0 = surf(Math.round(x));
    if (s0 > p.y + 30) { p.mode = 'fly'; p.vy = 0; return null; } // a cliff: off it goes
    const sl = surf(Math.round(x - 7)), sr = surf(Math.round(x + 7));
    const slope = (sr - sl) / 14, sinA = slope / Math.sqrt(1 + slope * slope);
    p.vx += GRAV * 0.85 * sinA * dt;
    p.vx *= 1 - 0.5 * dt;
    if (!p.vx) p.vx = p.dir * 10;
    const nx = x + p.vx * dt, s1 = surf(Math.round(nx + Math.sign(p.vx) * p.R * 0.6));
    if (s1 < s0 - p.R * 0.9) return { e: 'stop', x, y: s0 - 1 };          // a wall
    p.x = nx; p.y = surf(Math.round(nx)) - 1;
    if (p.y >= Tr.water) return { e: 'water', x: p.x, y: Tr.water };
    if (p.x < -30 || p.x > Tr.w + 30) return { e: 'out', x: p.x, y: p.y };
    if (Math.abs(p.vx) < 18) p.slow = (p.slow || 0) + dt; else p.slow = 0;
    if (p.slow > 0.35 || p.rt > 4.5) return { e: 'stop', x: p.x, y: p.y };
    return null;
  };

  // ---------- the battle ----------
  // cfg: { theme, seed, teams: [{ faction, color, ctrl: 'human'|'cpu'|'none', level, name }], per, hp,
  //        turnTime (s, 0 = none), crates, sudden (round number, 0 = never), wind (factor), ammo: { id: n },
  //        dummies: n (practice targets), noMove }
  function Battle(cfg) {
    this.cfg = cfg = Object.assign({ per: 3, hp: 100, turnTime: 45, crates: true, sudden: 12, wind: 1 }, cfg);
    this.seed = cfg.seed >>> 0;
    this.rng = G.RNG(this.seed ^ 0x5bd1e995);
    this.map = cfg.map || G.Maps.build(cfg.theme, this.seed);
    this.T = this.map.terrain;
    this.events = [];
    this.proj = []; this.crates = [];
    this.t = 0; this.acc = 0; this.turn = 0; this.round = 1;
    this.phase = 'start'; this.phaseT = 0; this.timer = cfg.turnTime || 0;
    this.input = { walk: 0, jump: false };
    this.wind = 0; this.thrown = 0; this.over = false; this.winner = -1;
    this.moonHit = false;
    this.waterTo = this.T.water; this.riseT = 0;   // in the storm the sea rises, a little every turn
    // teams and their fighters, spread over the map's standing places
    this.teams = cfg.teams.map((tc, i) => ({
      i, faction: tc.faction, color: tc.color == null ? i : tc.color, ctrl: tc.ctrl || 'cpu', level: tc.level == null ? 1 : tc.level,
      name: tc.name || G.factionName(tc.faction), next: 0, ammo: this.makeAmmo(tc), chars: [],
      stats: { dmg: 0, kos: 0, lost: 0, throws: 0, hits: 0, best: 0 },
    }));
    const nPer = this.teams.map((tm, i) => (cfg.teams[i].per || (tm.ctrl === 'none' ? cfg.dummies || 3 : cfg.per)));
    const total = nPer.reduce((a, b) => a + b, 0);
    const spots = G.Maps.pickSpawns(this.map, total, this.seed);
    this.chars = [];
    const nameRng = G.RNG(this.seed + 99);
    let k = 0;
    // interleave the teams over the spots so nobody gets all the high ground
    const maxPer = Math.max(...nPer);
    for (let j = 0; j < maxPer; j++) for (const tm of this.teams) {
      if (j >= nPer[tm.i]) continue;
      const sp = spots[k++] || { x: 100 + k * 50, y: 200 };
      const F = G.FACTIONS[tm.faction];
      const pool = F.names.filter((n) => !this.chars.some((c) => c.name === n && c.team === tm.i));
      const name = tm.ctrl === 'none' ? F.names[0] : pool[Math.floor(nameRng() * pool.length)] || F.names[0];
      const hp = tm.ctrl === 'none' ? 1 : cfg.teams[tm.i].hp || cfg.hp;
      const c = { id: this.chars.length, team: tm.i, name, x: sp.x, y: sp.y, vx: 0, vy: 0, face: sp.x < this.T.w / 2 ? 1 : -1,
        hp, maxHp: hp, shown: hp, dead: false, ground: false, buried: false, climb: 0, rest: 0, walkAcc: 0, hurtT: 0, koT: 0, drowned: false, air: 0, fallV: 0, aim: -0.8 };
      this.chars.push(c); tm.chars.push(c);
    }
    // turn order: a random start, then round the table
    this.order = this.teams.filter((tm) => tm.ctrl !== 'none').map((tm) => tm.i);
    for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
    if (cfg.firstTeam != null && this.order.indexOf(cfg.firstTeam) >= 0) while (this.order[0] !== cfg.firstTeam) this.order.push(this.order.shift());
    this.oi = 0;
    // let everyone settle onto the ground before the first turn
    for (let i = 0; i < 240; i++) for (const c of this.chars) this.charStep(c, DT);
    this.beginTurn(true);
    this.n = 0;              // steps taken (on several devices, commands are stamped with it)
    this.newTurn = false;    // set when a turn begins (the devices compare their battles then)
  }
  G.Battle = Battle;
  const B = Battle.prototype;

  B.makeAmmo = function (tc) {
    const a = {};
    for (const w of G.WEAPONS) a[w.id] = w.ammo;
    if (this.cfg.ammo) Object.assign(a, this.cfg.ammo);
    if (tc.ammo) Object.assign(a, tc.ammo);
    return a;
  };
  B.emit = function (e) { this.events.push(e); if (this.events.length > 400) this.events.shift(); };
  B.team = function () { return this.teams[this.order[this.oi]]; };
  B.active = function () { return this.cur; };
  B.living = function (tm) { return tm.chars.filter((c) => !c.dead && c.hp > 0); };
  B.aliveTeams = function () { return this.teams.filter((tm) => this.living(tm).length > 0); };
  B.isHumanTurn = function () { const tm = this.team(); return !this.over && tm && tm.ctrl === 'human'; };

  // ---------- turns ----------
  B.beginTurn = function (first) {
    const tm = this.team();
    // the next living fighter of this team, round the team
    const n = tm.chars.length;
    let c = null;
    for (let k = 0; k < n; k++) { const cc = tm.chars[(tm.next + k) % n]; if (!cc.dead && cc.hp > 0) { c = cc; tm.next = (tm.next + k + 1) % n; break; } }
    this.cur = c;
    this.phase = 'start'; this.phaseT = 0;
    this.timer = this.cfg.turnTime || 0;
    this.input.walk = 0; this.input.jump = false;
    this.thrown = 0;
    // a new wind every turn (stronger in the storm at the end)
    const storm = this.storm();
    const r = this.rng() * 2 - 1;
    this.wind = Math.round(Math.sign(r) * Math.pow(Math.abs(r), 1.3) * 105 * (this.cfg.wind == null ? 1 : this.cfg.wind) * (storm ? 1.4 : 1));
    if (this.cfg.wind === 0) this.wind = 0;
    if (!first) {
      // presents float down now and then
      if (this.cfg.crates && this.rng() < 0.32 && this.crates.filter((k) => !k.gone).length < 4) this.dropCrate();
      if (storm) this.snowfall();
    }
    this.emit({ e: 'turn', team: tm.i, ch: c ? c.id : -1, wind: this.wind, storm, round: this.round });
    this.newTurn = true;
  };
  B.storm = function () { return !!this.cfg.sudden && this.round >= this.cfg.sudden; };
  B.nextTurn = function () {
    const alive = this.aliveTeams().filter((tm) => tm.ctrl !== 'none');
    const dummies = this.teams.filter((tm) => tm.ctrl === 'none');
    const practiceDone = dummies.length && dummies.every((tm) => this.living(tm).length === 0);
    const out = dummies.length ? practiceDone || !alive.length : alive.length <= 1;
    if (out || (this.cfg.maxTurns && this.turn + 1 >= this.cfg.maxTurns)) {
      this.over = true; this.phase = 'over'; this.phaseT = 0;
      this.winner = dummies.length ? (practiceDone && alive.length ? alive[0].i : -1) : alive.length === 1 ? alive[0].i : -1;
      this.emit({ e: 'over', winner: this.winner });
      return;
    }
    this.turn++;
    for (let k = 0; k < this.order.length; k++) {
      this.oi = (this.oi + 1) % this.order.length;
      if (this.oi === 0) this.round++;
      if (this.living(this.team()).length) break;
    }
    this.beginTurn(false);
  };
  // player commands
  B.walk = function (d) { this.input.walk = d; };
  B.jump = function (back) { if (this.phase === 'act') this.input.jump = back ? 'back' : 'fwd'; };
  B.canThrow = function (id) { const tm = this.team(); return this.phase === 'act' && this.cur && tm.ammo[id] !== 0; };
  B.throwIt = function (id, angle, power) {
    const c = this.cur, tm = this.team();
    if (this.phase !== 'act' || !c || c.dead) return false;
    if (!tm.ammo[id] || !G.WP[id]) return false;
    const W = G.WP[id];
    power = G.clamp(power, 0.05, 1);
    if (tm.ammo[id] > 0) tm.ammo[id]--;
    c.face = Math.cos(angle) < 0 ? -1 : 1;
    const hx = c.x + c.face * 5, hy = c.y - HH + 7;
    const sp = W.speed * (W.thrust ? 0.35 + 0.65 * power : power);
    this.proj.push({ k: id, x: hx, y: hy, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp, t: 0, owner: c.id, drilled: 0, mode: null, x0: hx, y0: hy, R: 7, dir: c.face, hitChars: [] });
    c.throwT = 0.001; c.aim = angle;
    tm.stats.throws++;
    this.thrown = 1;
    this.input.walk = 0;
    this.phase = 'fly'; this.phaseT = 0;
    this.emit({ e: 'throw', k: id, x: hx, y: hy, ch: c.id, power });
    return true;
  };
  B.skip = function () { if (this.phase === 'act') { this.phase = 'settle'; this.phaseT = 0; this.emit({ e: 'skip' }); } };
  B.surrender = function (ti) {
    for (const c of this.teams[ti].chars) if (!c.dead) { c.hp = 0; c.dead = true; c.koT = 0.001; this.emit({ e: 'ko', ch: c.id, x: c.x, y: c.y }); }
    if (this.team().i === ti && !this.over) { this.proj.length = 0; this.phase = 'settle'; this.phaseT = 0; }
  };

  // ---------- the clock ----------
  B.update = function (dt) {
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= DT && n < 30) { this.acc -= DT; this.tick(); n++; }
  };
  B.tick = function () {
    const dt = DT;
    this.t += dt; this.phaseT += dt;
    for (const c of this.chars) this.charStep(c, dt);
    this.projTick(dt);
    this.crateTick(dt);
    this.T.step();
    if (this.T.water > this.waterTo) { this.riseT += dt; while (this.riseT >= 0.05 && this.T.water > this.waterTo) { this.riseT -= 0.05; this.T.water--; } }
    const c = this.cur;
    switch (this.phase) {
      case 'start':
        if (this.phaseT >= (this.cfg.fast ? 0.2 : 1.1)) {
          if (c && c.buried) this.digOut(c);
          this.phase = 'act'; this.phaseT = 0;
        }
        break;
      case 'act':
        if (this.cfg.turnTime) {
          this.timer -= dt;
          if (this.timer <= 0) { this.timer = 0; this.emit({ e: 'timeout' }); this.phase = 'settle'; this.phaseT = 0; }
        }
        if (!c || c.dead || c.hp <= 0) { this.phase = 'settle'; this.phaseT = 0; }
        break;
      case 'fly':
        if (!this.proj.length) { this.phase = 'settle'; this.phaseT = 0; }
        else if (this.phaseT > 14) { this.proj.length = 0; this.phase = 'settle'; this.phaseT = 0; }
        break;
      case 'settle': {
        // presents still floating down do not hold up the game
        const still = this.chars.every((cc) => cc.dead || (cc.ground && Math.abs(cc.vx) < 1 && cc.rest > 0.15));
        const snow = !this.T.anyAwake || this.phaseT > 2.6;
        if ((still && snow && this.phaseT > 0.45) || this.phaseT > 7) this.resolveKOs();
        break;
      }
      case 'ko':
        if (this.phaseT >= 1.15) this.nextTurn();
        break;
      default: break;
    }
    this.n++;
  };
  B.resolveKOs = function () {
    let any = false;
    for (const c of this.chars) if (!c.dead && c.hp <= 0) {
      c.dead = true; c.koT = 0.001; any = true;
      this.teams[c.team].stats.lost++;
      this.emit({ e: 'ko', ch: c.id, x: c.x, y: c.y });
    }
    this.phase = 'ko'; this.phaseT = any ? 0 : 1.15;
  };

  // ---------- fighters ----------
  B.bodyHit = function (x, y) { return this.T.box(Math.round(x) - HW, Math.round(y) - HH, Math.round(x) + HW, Math.round(y) - 1); };
  B.feet = function (x, y) { return this.T.box(Math.round(x) - 3, Math.round(y), Math.round(x) + 3, Math.round(y)); };
  // one step sideways on the ground: up to 6 cells up, down to 7 cells down; false when blocked
  B.stepWalk = function (c, dir) {
    const nx = c.x + dir;
    for (let up = 0; up <= 6; up++) {
      if (this.bodyHit(nx, c.y - up)) continue;
      let yy = c.y - up, k = 0;
      while (k < 8 && !this.feet(nx, yy)) { yy++; k++; }
      c.x = nx;
      if (k >= 8) { c.y = c.y - up; c.ground = false; c.vy = 30; c.air = 0; c.fallV = 0; return true; }
      c.y = yy;
      return true;
    }
    return false;
  };
  B.charStep = function (c, dt) {
    const Tr = this.T;
    if (c.koT) c.koT += dt;
    if (c.hurtT > 0) c.hurtT -= dt;
    if (c.throwT) { c.throwT += dt; if (c.throwT > 0.5) c.throwT = 0; }
    if (c.dead) {
      if (c.gone) return;
      // the marker left where a fighter fainted sinks with the ground under it
      if (!this.feet(c.x, c.y) && c.y < Tr.h) c.y += 90 * dt;
      if (c.y >= Tr.water + 6 || c.x < -30 || c.x > Tr.w + 30) c.gone = true;
      return;
    }
    if (c.y - 6 >= Tr.water || c.x < -24 || c.x > Tr.w + 24 || c.y > Tr.h + 40) {
      // in the fjord or off the edge of the world: out of the battle at once
      const drowned = c.y - 6 >= Tr.water, wasAlive = c.hp > 0;
      c.dead = true; c.drowned = drowned; c.hp = 0; c.koT = 0.001; c.gone = !drowned;
      this.teams[c.team].stats.lost++;
      const by = this.lastHitBy && this.lastHitBy[c.id];
      if (wasAlive && by != null && this.teams[by] && by !== c.team) this.teams[by].stats.kos++;
      this.emit({ e: drowned ? 'drown' : 'outside', ch: c.id, x: c.x, y: Math.min(c.y, Tr.water) });
      return;
    }
    const me = this.cur === c && this.phase === 'act';
    if (c.ground) {
      if (!this.feet(c.x, c.y)) { c.ground = false; c.air = 0; c.fallV = 0; }
    }
    if (c.ground) {
      c.vy = 0;
      // snow piling up around the fighter: climb out of it, unless it came over the head
      // (only the middle of the body counts: snow at the shoulders, as in a narrow hollow, is fine)
      const inBody = Tr.count(Math.round(c.x) - 3, Math.round(c.y) - HH, Math.round(c.x) + 3, Math.round(c.y) - 1);
      if (inBody) {
        const head = Tr.count(Math.round(c.x) - HW + 2, Math.round(c.y) - HH, Math.round(c.x) + HW - 2, Math.round(c.y) - HH + 7);
        if (head > 30) { if (!c.buried) { c.buried = true; this.emit({ e: 'buried', ch: c.id, x: c.x, y: c.y }); } }
        else {
          c.climb += dt;
          if (c.climb > 0.03) { c.climb = 0; let up = 1; while (up < 12 && this.bodyHit(c.x, c.y - up)) up++; if (up < 12) c.y -= 1; }
        }
      } else c.buried = false;
      if (!c.buried) {
        if (me && this.input.walk) {
          c.face = this.input.walk;
          c.walkAcc += G.WALK * dt;
          while (c.walkAcc >= 1) {
            c.walkAcc -= 1;
            if (!this.stepWalk(c, this.input.walk)) { c.walkAcc = 0; c.blocked = 0.2; break; }
            c.walkPh = (c.walkPh || 0) + 1;
            if (!c.ground) break;
          }
        } else c.walkAcc = 0;
        if (me && this.input.jump) {
          const back = this.input.jump === 'back';
          this.input.jump = false;
          c.ground = false; c.air = 0; c.fallV = 0;
          c.vx = back ? -c.face * 60 : c.face * 125; c.vy = back ? -300 : -215;
          c.y -= 1;
          this.emit({ e: 'jump', ch: c.id, x: c.x, y: c.y });
        } else if (c.ground && Math.abs(c.vx) > 1) {
          // sliding after a landing
          const dir = Math.sign(c.vx);
          c.slide = (c.slide || 0) + Math.abs(c.vx) * dt;
          while (c.slide >= 1) { c.slide -= 1; if (!this.stepWalk(c, dir)) { c.vx = 0; break; } if (!c.ground) break; }
          c.vx = Math.sign(c.vx) * Math.max(0, Math.abs(c.vx) - 420 * dt);
        }
      }
      if (c.ground && !(me && this.input.walk)) c.rest += dt; else c.rest = 0;
      return;
    }
    // in the air
    c.rest = 0; c.air += dt;
    c.vy = Math.min(c.vy + GRAV * dt, 900);
    const sx = c.vx * dt, sy = c.vy * dt;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(sx), Math.abs(sy))));
    for (let i = 0; i < n; i++) {
      // sideways (only when moving sideways: a body already touching the snow must not climb on the spot)
      if (sx) {
        const nx = c.x + sx / n;
        if (this.bodyHit(nx, c.y) && !this.bodyHit(c.x, c.y)) {
          if (!this.bodyHit(nx, c.y - 3) && c.vy > -50) { c.x = nx; c.y -= 3; } else c.vx = -c.vx * 0.25;
        } else c.x = nx;
      }
      const ny = c.y + (c.vy * dt) / n;
      if (c.vy >= 0) {
        if (this.feet(c.x, ny)) {
          // landed
          const v = c.vy;
          c.y = Math.round(ny);
          while (this.bodyHit(c.x, c.y) && this.feet(c.x, c.y - 1)) c.y--;
          c.ground = true; c.vy = 0; c.vx *= 0.35;
          if (v > 345) this.hurt(c, Math.round((v - 345) * 0.09), null, 'fall');
          this.emit({ e: 'land', ch: c.id, x: c.x, y: c.y, v });
          break;
        }
        c.y = ny;
      } else {
        if (this.bodyHit(c.x, ny)) c.vy = 0; else c.y = ny;
      }
    }
  };
  B.hurt = function (c, dmg, byTeam, why) {
    if (c.dead || dmg <= 0) return;
    dmg = Math.min(dmg, Math.max(0, c.hp));
    c.hp -= dmg; c.hurtT = 0.45;
    if (byTeam != null) {
      (this.lastHitBy || (this.lastHitBy = {}))[c.id] = byTeam;
      if (byTeam !== c.team) {
        const st = this.teams[byTeam].stats;
        st.dmg += dmg;
        if (c.hp <= 0) st.kos++;
      }
    }
    this.emit({ e: 'hurt', ch: c.id, x: c.x, y: c.y - HH, dmg, why });
  };
  B.digOut = function (c) {
    const s = this.T.clearRect(Math.round(c.x) - HW - 2, Math.round(c.y) - HH - 3, Math.round(c.x) + HW + 2, Math.round(c.y) - 1);
    c.buried = false;
    this.emit({ e: 'dig', ch: c.id, x: c.x, y: c.y, samples: s });
    this.hurt(c, 8, null, 'frost');
  };

  // ---------- projectiles ----------
  B.projTick = function (dt) {
    const Tr = this.T;
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const p = this.proj[i];
      let r;
      if (p.mode === 'roll') {
        r = G.rollStep(p, Tr, dt);
        // the ball sweeps fighters out of its way
        if (!r) for (const c of this.chars) {
          if (c.dead || p.hitChars.indexOf(c.id) >= 0) continue;
          if (Math.abs(c.x - p.x) < p.R + HW && Math.abs(c.y - HH / 2 - (p.y - p.R)) < p.R + HH / 2) {
            p.hitChars.push(c.id);
            c.ground = false; c.air = 0; c.vx = Math.sign(p.vx || 1) * 230; c.vy = -200; c.y -= 2;
            this.hurt(c, 12, this.chars[p.owner].team, 'roll');
            p.vx *= 0.75;
            this.emit({ e: 'thump', x: c.x, y: c.y - HH / 2 });
          }
        }
      } else if (p.mode === 'rest') r = G.restStep(p, Tr, dt);
      else r = G.projStep(p, Tr, this.wind, dt, this.chars);
      if (p.path && p.path.length) {
        // the iceball drills a tunnel
        for (let k = 0; k < p.path.length; k += 2) Tr.carve(p.path[k], p.path[k + 1], 3.2, { loosen: 0, samples: 2 });
        this.emit({ e: 'drill', x: p.path[0], y: p.path[1] });
        p.path.length = 0;
      }
      if (!r) continue;
      const W = p.k === 'shard' ? G.SHARD : G.WP[p.k];
      const owner = this.chars[p.owner], ot = owner ? owner.team : null;
      const dist = Math.hypot(r.x - p.x0, r.y - p.y0);
      switch (r.e) {
        case 'bounce': if (r.v > 60) this.emit({ e: 'bounce', x: r.x, y: r.y, v: r.v }); continue;
        case 'land': this.emit({ e: 'rollstart', x: r.x, y: r.y }); continue;
        case 'water':
          this.emit({ e: 'splash', x: r.x, y: Tr.water, big: p.k === 'avalanche' || p.k === 'rocket' });
          this.proj.splice(i, 1); continue;
        case 'out': this.proj.splice(i, 1); continue;
        case 'moon':
          this.moonHit = true;
          this.emit({ e: 'moon', x: r.x, y: r.y, team: ot });
          this.proj.splice(i, 1); continue;
        default: break;
      }
      // it went off: what it does depends on what it is
      this.proj.splice(i, 1);
      if (ot != null && p.k !== 'shard') this.teams[ot].stats.best = Math.max(this.teams[ot].stats.best, Math.round(dist));
      if (W.build) { this.buildWall(r.x, r.y); continue; }
      if (W.roll) { this.avalanche(p, r); continue; }
      this.boom(r.x, r.y, W.boom, ot, p.k);
      if (W.cluster) {
        for (let k = 0; k < W.cluster; k++) {
          const a = -Math.PI / 2 + (this.rng() - 0.5) * 2.4;
          const sp = 170 + this.rng() * 170;
          this.proj.push({ k: 'shard', x: r.x - Math.cos(a) * 2, y: r.y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0.3, owner: p.owner, drilled: 0, mode: null, x0: r.x, y0: r.y, hitChars: [] });
        }
      }
    }
  };
  B.boom = function (x, y, spec, byTeam, kind) {
    const Tr = this.T;
    const res = Tr.carve(x, y, spec.r);
    this.emit({ e: 'boom', x, y, r: spec.r, k: kind, samples: res.samples, by: res.by });
    let hits = 0;
    for (const c of this.chars) {
      if (c.dead) continue;
      const cx = c.x, cy = c.y - HH / 2;
      const d = Math.max(0, Math.hypot(cx - x, cy - y) - 8);
      const R = spec.r + 12;
      if (d >= R) continue;
      const k = 1 - d / R;
      const dmg = Math.max(1, Math.round(spec.dmg * (0.35 + 0.65 * k)));
      let dx = cx - x, dy = cy - y - 6;
      const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const kb = spec.kb * (0.4 + 0.6 * k);
      c.vx = dx * kb; c.vy = Math.min(-90, dy * kb - kb * 0.45);
      c.ground = false; c.air = 0; c.y -= 1; c.buried = false;
      this.hurt(c, dmg, byTeam, kind);
      if (byTeam != null && byTeam !== c.team) hits++;
    }
    if (hits && byTeam != null) this.teams[byTeam].stats.hits++;
    for (const k of this.crates) if (!k.gone && Math.hypot(k.x - x, k.y - 8 - y) < spec.r + 10) { k.gone = true; this.emit({ e: 'cratepop', x: k.x, y: k.y - 8, kind: k.kind }); }
  };
  B.buildWall = function (x, y) {
    const Tr = this.T, cx = Math.round(x), top = Math.round(y) - 46;
    const skip = (xx, yy) => this.chars.some((c) => !c.dead && Math.abs(xx - c.x) <= HW + 1 && yy >= c.y - HH - 2 && yy <= c.y);
    let n = 0;
    for (let xx = cx - 6; xx <= cx + 6; xx++) {
      const bot = Math.min(Tr.surface(xx, top), Math.round(y) + 30, Tr.water);
      n += Tr.fillRect(xx, top + (Math.abs(xx - cx) > 4 ? 2 : 0), xx, bot - 1, T.PACK, skip, (px, py) => G.tcol(T.PACK, px, py * 3, 9));
    }
    this.emit({ e: 'build', x: cx, y: Math.round(y), n });
  };
  B.avalanche = function (p, r) {
    const Tr = this.T, R = Math.max(10, p.R || 10);
    const ot = this.chars[p.owner] ? this.chars[p.owner].team : null;
    this.boom(r.x, r.y - R * 0.6, { r: R * 0.55, dmg: 14, kb: 150 }, ot, 'avalanche');
    const n = Tr.fillCircle(r.x, r.y - R * 1.6, R * 2.1, T.SNOW);
    this.emit({ e: 'avalanche', x: r.x, y: r.y - R, r: R * 2.1, n });
  };

  // ---------- presents ----------
  B.dropCrate = function () {
    const Tr = this.T;
    for (let tries = 0; tries < 20; tries++) {
      const x = 60 + this.rng() * (Tr.w - 120);
      if (Tr.surface(Math.round(x), 0) >= Tr.water - 20) continue;
      const heal = this.rng() < 0.4;
      const pool = ['iceball', 'cone', 'rocket', 'bauble', 'avalanche', 'wall', 'cone', 'iceball'];
      const w = pool[Math.floor(this.rng() * pool.length)];
      this.crates.push({ x, y: Math.max(-20, Tr.surface(Math.round(x), 0) - 300), vy: 0, kind: heal ? 'heal' : 'ammo', w, landed: false, para: true, gone: false, t: 0 });
      this.emit({ e: 'crate', x });
      return;
    }
  };
  B.crateTick = function (dt) {
    const Tr = this.T;
    for (const k of this.crates) {
      if (k.gone) continue;
      k.t += dt;
      const sup = Tr.box(Math.round(k.x) - 5, Math.round(k.y), Math.round(k.x) + 5, Math.round(k.y));
      if (sup) { if (!k.landed) this.emit({ e: 'crateland', x: k.x, y: k.y }); k.landed = true; k.para = false; k.vy = 0; while (Tr.box(Math.round(k.x) - 5, Math.round(k.y) - 10, Math.round(k.x) + 5, Math.round(k.y) - 1) && k.y > 0) k.y--; }
      else {
        k.landed = false;
        if (k.para) { k.vy = 80; k.x += this.wind * 0.2 * dt; } else k.vy = Math.min(k.vy + GRAV * dt, 600);
        k.y += k.vy * dt;
        if (k.y >= Tr.water) { k.gone = true; this.emit({ e: 'splash', x: k.x, y: Tr.water }); continue; }
        if (k.x < -20 || k.x > Tr.w + 20) { k.gone = true; continue; }
      }
      // picked up by whoever touches it
      for (const c of this.chars) {
        if (c.dead || Math.abs(c.x - k.x) > HW + 7 || k.y < c.y - HH - 10 || k.y > c.y + 6) continue;
        const tm = this.teams[c.team];
        k.gone = true;
        if (k.kind === 'heal') { const add = Math.min(25, c.maxHp - c.hp); c.hp += add; this.emit({ e: 'pickup', ch: c.id, kind: 'heal', add, x: k.x, y: k.y }); }
        else { if (tm.ammo[k.w] >= 0) tm.ammo[k.w]++; this.emit({ e: 'pickup', ch: c.id, kind: 'ammo', w: k.w, x: k.x, y: k.y }); }
        break;
      }
    }
  };
  // the storm at the end: snow falls over the whole field every turn
  B.snowfall = function () {
    const Tr = this.T;
    for (let x = 0; x < Tr.w; x++) {
      const n = 4 + Math.floor(this.rng() * 4);
      const top = Tr.surface(x, 0);
      if (top >= Tr.water) continue;
      for (let k = 0; k < n; k++) Tr.set(x, Math.max(0, top - 30 - k * 2 - Math.floor(this.rng() * 30)), T.SNOW);
    }
    Tr.changed(0, 0, Tr.w - 1, Tr.h - 1);
    // and the sea rises (faster than the snow piles up), so that nobody can hide for ever
    this.waterTo = Math.max(140, Math.min(this.waterTo, Tr.water) - 14);
    this.emit({ e: 'snowfall' });
  };

  // ---------- commands (the same on every device: on several devices they are stamped with the step) ----------
  // { k: 'walk', d } · { k: 'jump', b (back flip), f (facing) } · { k: 'throw', w, a, p } · { k: 'skip' } ·
  // { k: 'give', ti } (a side gives up) · { k: 'end' } (every player's side is out) · { k: 'gold', ti } (the moon's gift).
  // Returns whether it did anything; a command that does nothing changes nothing.
  B.cmd = function (c) {
    switch (c.k) {
      case 'walk': this.walk(c.d > 0 ? 1 : c.d < 0 ? -1 : 0); return true;
      case 'jump':
        if (this.phase !== 'act' || !this.cur || this.cur.dead) return false;
        this.cur.face = c.f < 0 ? -1 : 1;
        this.jump(!!c.b);
        return true;
      case 'throw': return this.throwIt(c.w, +c.a, +c.p);
      case 'skip': if (this.phase !== 'act') return false; this.skip(); return true;
      case 'give': if (this.over || !this.teams[c.ti]) return false; this.surrender(c.ti); return true;
      case 'end': {
        if (this.over) return false;
        const alive = this.aliveTeams().filter((tm) => tm.ctrl !== 'none');
        this.over = true; this.phase = 'over'; this.phaseT = 0; this.walk(0);
        this.winner = alive.length === 1 ? alive[0].i : -1;
        this.emit({ e: 'over', winner: this.winner });
        return true;
      }
      case 'gold': { const tm = this.teams[c.ti]; if (!tm || tm.ammo.gold > 0) return false; tm.ammo.gold = 1; return true; }
      default: return false;
    }
  };

  // ---------- the same battle on several devices: a fingerprint, and an exact copy ----------
  // The fingerprint covers what the game plays out from (not the facing or the arm: those come with the commands).
  const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
  B.hash = function () {
    let h = 2166136261;
    const I = (v) => { h = Math.imul(h ^ (v | 0), 16777619); };
    const F = (v) => { F64[0] = v || 0; I(U32[0]); I(U32[1]); };
    I(this.n); I(this.turn); I(this.round); I(this.oi); I(this.rng.state()); F(this.wind); I(this.T.water); I(this.waterTo); F(this.timer);
    I(this.T.frame); I(this.T.stamp);
    for (const c of this.chars) { F(c.x); F(c.y); F(c.vx); F(c.vy); F(c.hp); I(c.dead ? 1 : 0); }
    for (const tm of this.teams) for (const w of G.WEAPONS) I(tm.ammo[w.id]);
    for (const k of this.crates) { F(k.x); F(k.y); I(k.gone ? 1 : 0); }
    I(this.proj.length);
    const t = this.T.t, q = new Int32Array(t.buffer, t.byteOffset, t.length >> 2);
    for (let i = 0; i < q.length; i++) h = Math.imul(h ^ q[i], 16777619);
    return h >>> 0;
  };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray(i, i + 4096)); return btoa(s); };
  const unb64 = (s) => { const t = atob(s), u8 = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u8[i] = t.charCodeAt(i); return u8; };
  // the cells that differ from the field as it was at the start: (gap, run, material) triples, gap and run as varints
  function diffCells(t, t0) {
    const out = [];
    const put = (v) => { while (v >= 128) { out.push((v & 127) | 128); v = Math.floor(v / 128); } out.push(v); };
    let i = 0, last = 0;
    const N = t.length;
    while (i < N) {
      if (t[i] === t0[i]) { i++; continue; }
      const ty = t[i];
      let j = i + 1;
      while (j < N && t[j] === ty && t[j] !== t0[j]) j++;
      put(i - last); put(j - i); out.push(ty);
      last = j; i = j;
    }
    return Uint8Array.from(out);
  }
  function undiffCells(d, t0) {
    const t = t0.slice();
    let k = 0, i = 0;
    const get = () => { let v = 0, m = 1, b; do { b = d[k++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
    while (k < d.length) { i += get(); const n = get(), ty = d[k++]; t.fill(ty, i, i + n); i += n; }
    return t;
  }
  // everything, so that a device that went astray (or was away) plays on exactly from here. base = { t, c }: the field
  // as it was at the start (every device keeps it).
  B.snap = function (base) {
    const T = this.T;
    return {
      n: this.n, t: this.t, turn: this.turn, round: this.round, phase: this.phase, phaseT: this.phaseT, timer: this.timer,
      input: Object.assign({}, this.input), wind: this.wind, thrown: this.thrown, over: this.over, winner: this.winner,
      moonHit: this.moonHit, waterTo: this.waterTo, riseT: this.riseT, oi: this.oi, order: this.order.slice(),
      rng: this.rng.state(), cur: this.cur ? this.cur.id : -1, lastHitBy: this.lastHitBy || null,
      teams: this.teams.map((tm) => ({ next: tm.next, ammo: tm.ammo, stats: tm.stats })),
      chars: this.chars, proj: this.proj, crates: this.crates,
      T: { d: b64(diffCells(T.t, base.t)), water: T.water, frame: T.frame, stamp: T.stamp, aw: b64(T.awake), any: T.anyAwake },
    };
  };
  B.applySnap = function (s, base) {
    s = JSON.parse(JSON.stringify(s));
    const T = this.T, t = T.t, c = T.c, w = T.w;
    const nt = undiffCells(unb64(s.T.d), base.t);
    for (let i = 0; i < nt.length; i++) if (nt[i] !== t[i]) { t[i] = nt[i]; c[i] = !nt[i] ? 0 : nt[i] === base.t[i] ? base.c[i] : G.tcol(nt[i], i % w, (i / w) | 0, T.seed); }
    T.water = s.T.water; T.frame = s.T.frame; T.stamp = s.T.stamp; T.awake.set(unb64(s.T.aw)); T.anyAwake = s.T.any;
    T.mv.fill(0); T.pd.fill(1); T.version++;
    for (const k of ['n', 't', 'turn', 'round', 'phase', 'phaseT', 'timer', 'input', 'wind', 'thrown', 'over', 'winner', 'moonHit', 'waterTo', 'riseT', 'oi', 'order', 'lastHitBy']) this[k] = s[k];
    if (!this.lastHitBy) delete this.lastHitBy;
    this.rng.set(s.rng);
    s.teams.forEach((q, i) => { const tm = this.teams[i]; tm.next = q.next; tm.ammo = q.ammo; tm.stats = q.stats; });
    s.chars.forEach((q, i) => { const ch = this.chars[i]; for (const k of Object.keys(ch)) if (!(k in q)) delete ch[k]; Object.assign(ch, q); });
    this.proj = s.proj; this.crates = s.crates;
    this.cur = s.cur >= 0 ? this.chars[s.cur] : null;
    this.acc = 0; this.newTurn = false; this.events.length = 0;
  };

  // ---------- save / restore at the start of a turn ----------
  B.save = function () {
    return {
      v: 1, cfg: Object.assign({}, this.cfg, { map: null }), turn: this.turn, round: this.round, oi: this.oi, order: this.order.slice(), rng: this.rng.state(),
      t: this.T.encode(), teams: this.teams.map((tm) => ({ next: tm.next, ammo: tm.ammo, stats: tm.stats })),
      chars: this.chars.map((c) => [c.x, c.y, c.hp, c.dead ? 1 : 0, c.gone ? 1 : 0, c.drowned ? 1 : 0, c.face, c.buried ? 1 : 0]),
      crates: this.crates.filter((k) => !k.gone).map((k) => [k.x, k.y, k.kind, k.w, k.landed ? 1 : 0]), moon: this.moonHit, water: this.waterTo,
      cur: this.cur ? this.cur.id : -1, wind: this.wind, timer: this.timer,
    };
  };
  G.Battle.restore = function (s) {
    const b = new Battle(s.cfg);
    const fresh = b.T;
    const keep = fresh.c.slice(), keepT = fresh.t.slice();
    fresh.decode(s.t, (v, x, y) => (keepT[y * fresh.w + x] === v ? keep[y * fresh.w + x] : G.tcol(v, x, y, fresh.seed)));
    b.turn = s.turn; b.round = s.round; b.oi = s.oi; b.order = s.order; b.rng.set(s.rng); b.moonHit = !!s.moon;
    if (s.water) fresh.water = b.waterTo = s.water;
    s.teams.forEach((t, i) => Object.assign(b.teams[i], t));
    s.chars.forEach((a, i) => { const c = b.chars[i]; if (!c) return; c.x = a[0]; c.y = a[1]; c.hp = a[2]; c.shown = a[2]; c.dead = !!a[3]; c.gone = !!a[4]; c.drowned = !!a[5]; c.face = a[6]; c.buried = !!a[7]; c.ground = false; if (c.dead) c.koT = 5; });
    b.crates = s.crates.map((a) => ({ x: a[0], y: a[1], kind: a[2], w: a[3], landed: !!a[4], para: false, gone: false, vy: 0, t: 9 }));
    fresh.settle(600);
    for (let i = 0; i < 120; i++) for (const c of b.chars) b.charStep(c, DT);
    b.events.length = 0;
    // the turn that was about to start
    b.cur = b.chars[s.cur] || null; b.wind = s.wind;
    b.phase = 'start'; b.phaseT = 0; b.timer = b.cfg.turnTime || 0;
    b.emit({ e: 'turn', team: b.team().i, ch: s.cur, wind: b.wind, storm: b.storm(), round: b.round });
    return b;
  };
})();
