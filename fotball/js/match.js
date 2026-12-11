'use strict';
/* Match engine: physics, AI, rules, set pieces, replay */
(function () {
  const G = window.G;
  const { clamp, rand, angDiff } = G;
  const hyp = Math.hypot;

  // ---- pitch geometry (world px, 7 px per metre) ----
  const PW = 735, PH = 476, CY = PH / 2;
  const GOAL_HW = 26, GOAL_D = 14, BAR = 17;
  const BOX_D = 115, BOX_HW = 141, SIX_D = 38, SIX_HW = 64, SPOT = 77, CIRCLE = 64;
  const GRAV = 330;
  const BASE_SPEED = 56;
  const CONTROL_R = 5.5;
  const ROLL_A = 34, ROLL_B = 0.62;
  G.PITCH = { PW, PH, CY, GOAL_HW, GOAL_D, BAR, BOX_D, BOX_HW, SIX_D, SIX_HW, SPOT, CIRCLE };

  const FORMATION = [
    { role: 'GK', nx: 0.02, ny: 0.5 },
    { role: 'DF', nx: 0.17, ny: 0.13 }, { role: 'DF', nx: 0.14, ny: 0.38 }, { role: 'DF', nx: 0.14, ny: 0.62 }, { role: 'DF', nx: 0.17, ny: 0.87 },
    { role: 'MF', nx: 0.37, ny: 0.13 }, { role: 'MF', nx: 0.34, ny: 0.4 }, { role: 'MF', nx: 0.34, ny: 0.6 }, { role: 'MF', nx: 0.37, ny: 0.87 },
    { role: 'FW', nx: 0.55, ny: 0.41 }, { role: 'FW', nx: 0.56, ny: 0.6 },
  ];
  const NUMBERS = [1, 2, 5, 6, 3, 7, 4, 8, 11, 9, 10];
  // assist strength: against the CPU, and against another human
  G.ASSIST = {
    cpu: { chase: 0.6, tackle: 0.65, dribble: 0.6, autoShot: 50, keeper: 0.75, vsTackle: 0.65, vsSlide: 0.4, grab: 1, ownKeeper: 1, press: 0, magnet: 0.6, magnetA: 1, magnetR: 140, reach: 7 },
    human: { chase: 0.78, tackle: 1, dribble: 0.65, autoShot: 50, keeper: 0.75, vsTackle: 0.25, vsSlide: 0.4, grab: 0.6, ownKeeper: 1.25, press: 0, magnet: 0.6, magnetA: 1, magnetR: 140, reach: 7 },
  };
  const AS = (t) => (t.opp.human >= 0 ? G.ASSIST.human : G.ASSIST.cpu);
  const K_ROLE = { DF: 0.55, MF: 0.68, FW: 0.62, GK: 0 };
  const STATE_CODE = { run: 0, slide: 1, lie: 2, dive: 3, celebrate: 4, hold: 5, getup: 6 };
  const CODE_STATE = Object.keys(STATE_CODE);

  // speed needed for a ground pass to travel d px and still have ve px/s on arrival
  function rollDistance(v0, ve, w) {
    const k = ROLL_B * w, c = (ROLL_A * w) / k;
    if (v0 <= ve) return 0;
    const te = Math.log((v0 + c) / (ve + c)) / k;
    return (v0 - ve) / k - c * te;
  }
  function speedForDistance(d, ve, w) {
    let lo = ve, hi = 420;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (rollDistance(mid, ve, w) < d) lo = mid; else hi = mid;
    }
    return hi;
  }

  G.createMatch = function (o) {
    const M = {
      opts: o,
      weather: G.WEATHER[o.weather] || G.WEATHER.heavy,
      diff: G.DIFFICULTY[o.difficulty == null ? 2 : o.difficulty],
      halfLen: o.halfLen || 150,
      t: 0, half: 1, clock: 0,
      state: 'restart', stateT: 0,
      goals: [],
      stats: { shots: [0, 0], onTarget: [0, 0], poss: [0, 0], corners: [0, 0], fouls: [0, 0], passes: [0, 0], tackles: [0, 0], saves: [0, 0] },
      msg: null,
      pass: null,
      restart: null,
      excite: 0,
      wear: [],
      replayBuf: [],
      fx: [],
      rep: null,
      paused: false,
      demo: !!o.demo,
    };
    const kits = G.chooseKits(o.home, o.away);
    M.kits = kits;
    M.teams = [
      makeTeam(M, 0, o.home, kits.home, kits.homeGK, o.humanHome == null ? -1 : o.humanHome),
      makeTeam(M, 1, o.away, kits.away, kits.awayGK, o.humanAway == null ? -1 : o.humanAway),
    ];
    M.teams[0].opp = M.teams[1];
    M.teams[1].opp = M.teams[0];
    for (const t of M.teams) t.assist = t.human >= 0 && !!(o.assist && o.assist[t.i]);
    M.players = M.teams[0].players.concat(M.teams[1].players);
    M.ball = { x: PW / 2, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, after: null };
    // the referee (in December he dresses for the occasion)
    M.santa = o.santa != null ? o.santa : new Date().getMonth() === 11;
    M.ref = {
      x: PW / 2 - 30, y: CY - 50, vx: 0, vy: 0, dvx: 0, dvy: 0, dir: 0, animT: 0, moving: false, state: 'run', signal: 0, name: 'REF',
      look: {
        kit: M.santa
          ? { shirt: '#c8102e', shirt2: '#ffffff', pattern: 'trim', shorts: '#c8102e', socks: '#151515' }
          : { shirt: '#151515', shirt2: '#e8e8e8', pattern: 'trim', shorts: '#151515', socks: '#151515' },
        skin: G.SKINS[1], hair: G.HAIRS[6], keeper: false, santa: M.santa,
      },
    };
    M.firstKick = o.humanKicksOff ? 0 : Math.random() < 0.5 ? 0 : 1;
    M.pred = [];

    // ---------------- helpers ----------------
    const ball = M.ball;
    const attackX = (t) => (t.side === 0 ? PW : 0);
    const ownX = (t) => (t.side === 0 ? 0 : PW);
    const into = (t) => (t.side === 0 ? 1 : -1);
    const depth = (t, x) => (t.side === 0 ? x / PW : 1 - x / PW);
    const toWorld = (t, nx, ny) => ({ x: t.side === 0 ? nx * PW : (1 - nx) * PW, y: ny * PH });
    const dist = (a, b) => hyp(a.x - b.x, a.y - b.y);
    const inBox = (t, x, y, m = 0) => Math.abs(y - CY) < BOX_HW + m && depth(t, x) * PW < BOX_D + m && depth(t, x) > -0.03;
    const isHuman = (p) => p.team.human >= 0 && p.team.controlled === p;
    const padOf = (t) => (t.human >= 0 ? G.input.pads[t.human] : null);
    M.helpers = { attackX, ownX, into, depth, inBox };
    const log = (m) => { if (G.log && !M.demo) G.log(m); };
    const score = () => `${M.teams[0].score}-${M.teams[1].score}`;
    /** which half of the screen (0 left, 1 right) a team's controls sit on: follows the ends, frozen for a shootout */
    M.seat = (t) => (M.so && M.so.seat ? M.so.seat[t.i] : t.side);

    M.minute = function () {
      const m = Math.floor(((M.half - 1) * M.halfLen + Math.min(M.clock, M.halfLen)) / M.halfLen * 45) + 1;
      return Math.min(m, M.half * 45);
    };
    M.say = function (text, t = 1.6, color = '#ffffff', big = false) { M.msg = { text, t, max: t, color, big }; };

    // ---------------- kick functions ----------------
    function kick(p, vx, vy, vz, power, human) {
      const spotKick = M.restart && M.restart.type === 'penalty';
      ball.owner = null;
      ball.vx = vx; ball.vy = vy; ball.vz = vz;
      ball.z = Math.max(ball.z, vz > 0 ? 0.5 : 0);
      ball.last = p;
      const kp = human ? padOf(p.team) : null;
      ball.after = human && !spotKick ? { pad: kp, t: 0.42, x0: kp.x, y0: kp.y } : null;
      p.kickCd = M.so ? 99 : 0.3;
      p.charging = false;
      p.kickAnim = 0.18;
      G.audio.kick(power == null ? 0.5 : power);
      M.fx.push({ kind: 'kick', x: ball.x, y: ball.y, n: power > 0.6 ? 7 : 3, a: Math.atan2(-vy, -vx) });
      if (human) G.vibrate(power > 0.6 ? 18 : 8);
      if (M.state === 'restart') { M.state = 'play'; M.restart = null; }
    }

    function passTo(p, q, lofted, human) {
      const d0 = dist(p, q);
      let tx = q.x, ty = q.y;
      const lead = human ? 0.45 : 0.6;
      const approxT = d0 / (lofted ? 170 : 150);
      tx += q.vx * approxT * lead; ty += q.vy * approxT * lead;
      tx = clamp(tx, 4, PW - 4); ty = clamp(ty, 4, PH - 4);
      const dx = tx - p.x, dy = ty - p.y, d = Math.max(1, hyp(dx, dy));
      if (!lofted) {
        const v0 = speedForDistance(d, 45, M.weather.drag);
        kick(p, (dx / d) * v0, (dy / d) * v0, 0, 0.3, human);
      } else {
        const vh = clamp(d * 0.85 + 50, 110, 235);
        const T = d / vh;
        kick(p, (dx / d) * vh, (dy / d) * vh, (GRAV * T) / 2, 0.6, human);
      }
      M.pass = { team: p.team, from: p, target: q, t: 0, x: tx, y: ty };
      M.stats.passes[p.team.i]++;
      if (p.team.human >= 0 && q.role !== 'GK') setControlled(p.team, q);
    }

    function kickDir(p, dir, speed, vz, human) {
      kick(p, Math.cos(dir) * speed, Math.sin(dir) * speed, vz, Math.min(1, speed / 300), human);
      M.pass = null;
    }
    function loftDir(p, dir, d, human) {
      const vh = clamp(d * 0.85 + 50, 110, 240);
      const T = d / vh;
      kick(p, Math.cos(dir) * vh, Math.sin(dir) * vh, (GRAV * T) / 2, 0.7, human);
      M.pass = null;
    }

    function shoot(p, power, aimY, acc, human) {
      const t = p.team;
      const gx = attackX(t);
      const d0 = hyp(gx - p.x, CY - p.y);
      const spread = (1 - acc) * 20 + d0 / 55 + Math.max(0, d0 - 170) / 11 + (power < 0.3 ? 5 : 0);
      const ty = CY + aimY * (GOAL_HW - 5) + rand(-1, 1) * spread;
      const bx = ball.owner === p ? ball.x : p.x, by = ball.owner === p ? ball.y : p.y;
      const dx = gx - bx, dy = ty - by, d = Math.max(1, hyp(dx, dy));
      const speed = 195 + power * 150;
      const T = d / speed;
      let h = power < 0.22 ? 0.5 : 2 + power * 9 + rand(0, 5) * (1.2 - acc) + (d > 220 ? 4 : 0);
      if (d < 60) h *= 0.6;
      const vz = Math.max(0, (h + 0.5 * GRAV * T * T) / T);
      kick(p, (dx / d) * speed, (dy / d) * speed, vz, 0.6 + power * 0.4, human);
      M.pass = null;
      M.stats.shots[t.i]++;
      p.stat.sh++;
      M.lastShot = { team: t, t: M.t, ty, h, d: d0 };
      M.lastShot.counted = false;
    }

    // ---------------- teams ----------------
    function makeTeam(M, i, def, kit, gkKit, human) {
      const t = {
        i, def, kit, gkKit, human, side: i, score: 0, players: [], controlled: null,
        manualT: 0, selT: 0, thinkT: rand(0, 0.2), chaser: null, presser: null, attacking: false,
      };
      const names = G.squadNames(def, human === 0);
      const r = G.seeded(G.hash(def.id + 'look'));
      for (let idx = 0; idx < 11; idx++) {
        const f = FORMATION[idx];
        const sr = r();
        const skin = sr < 0.55 ? 0 : sr < 0.74 ? 1 : sr < 0.84 ? 2 : sr < 0.93 ? 3 : 4;
        const hr = r();
        let hair = Math.floor(hr * G.HAIRS.length);
        if (skin >= 3) hair = 5;
        const look = { kit: idx === 0 ? gkKit : kit, skin: G.SKINS[skin], hair: G.HAIRS[hair], keeper: idx === 0 };
        const skill = 0.78 + def.rating * 0.055 + r() * 0.07;
        t.players.push({
          team: t, idx, num: NUMBERS[idx], name: names[idx], role: f.role, base: f, look,
          x: 0, y: 0, vx: 0, vy: 0, dvx: 0, dvy: 0, dir: 0, moving: false,
          state: 'run', stateT: 0, animT: r() * 4, kickCd: 0, saveCd: 0, skill,
          speedBase: BASE_SPEED * (0.95 + def.rating * 0.015 + r() * 0.04),
          maxSpeed: BASE_SPEED, tx: 0, ty: 0, jx: 0, jy: 0, jitT: 0, runT: 0, charge: 0, charging: false,
          ownT: 0, thinkT: r() * 0.3, kickAnim: 0, stat: { g: 0, sv: 0, tk: 0, sh: 0 },
        });
      }
      return t;
    }

    function cpuFactor(t) {
      // difficulty only handicaps CPU sides when a human is playing
      const humanPlaying = M.teams.some((x) => x.human >= 0);
      return t.human < 0 && humanPlaying ? M.diff : G.AI_BASE;
    }

    function setControlled(t, p) {
      if (t.controlled === p) return;
      if (t.controlled) t.controlled.charging = false;
      t.controlled = p;
    }

    // ---------------- placement ----------------
    function placeKickoff(kt) {
      M.ball.owner = null;
      for (const t of M.teams) {
        for (const p of t.players) {
          const f = p.base;
          let nx = f.nx;
          if (p.role === 'FW') nx = 0.45; else if (p.role === 'MF') nx = Math.min(f.nx, 0.38);
          nx = Math.min(nx, 0.46);
          const w = toWorld(t, nx, f.ny);
          p.x = w.x; p.y = w.y; p.vx = p.vy = p.dvx = p.dvy = 0;
          p.state = 'run'; p.stateT = 0; p.kickCd = 0; p.charging = false;
          p.dir = t.side === 0 ? 0 : Math.PI;
        }
      }
      const t = M.teams[kt];
      const a = t.players[9], b = t.players[10];
      a.x = PW / 2 - into(t) * 3; a.y = CY;
      b.x = PW / 2 - into(t) * 6; b.y = CY - 16;
      ball.x = PW / 2; ball.y = CY; ball.z = 0; ball.vx = ball.vy = ball.vz = 0; ball.last = null; ball.after = null;
      ball.owner = a; ball.last = a;
      M.pass = null;
      M.state = 'restart';
      M.restart = { type: 'kickoff', team: t, taker: a, t: 0, phase: 'ready', readyT: 0, x: PW / 2, y: CY };
      log(`kick-off ${t.def.id} ${score()} half ${M.half}`);
      for (const tt of M.teams) {
        if (tt.human >= 0) setControlled(tt, tt === t ? a : tt.players[9]);
      }
      M.replayBuf.length = 0;
    }
    M.placeKickoff = placeKickoff;

    function beginRestart(type, team, x, y, msg) {
      M.state = 'restart';
      M.restart = { type, team, x, y, t: 0, phase: 'wait', taker: null, readyT: 0 };
      log(`${type} ${team.def.id} ${M.minute()}'`);
      M.pass = null;
      if (ball.owner) { ball.owner.charging = false; ball.owner = null; }
      ball.after = null;
      if (type !== 'penalty' && type !== 'freekick') G.audio.whistle('short');
      if (msg) M.say(msg, 1.4);
      for (const p of M.players) p.charging = false;
    }

    function setupRestart() {
      const R = M.restart, t = R.team;
      ball.x = R.x; ball.y = R.y; ball.z = 0; ball.vx = ball.vy = ball.vz = 0; ball.after = null;
      let taker;
      if (R.type === 'goalkick') taker = t.players[0];
      else if (R.type === 'penalty') {
        taker = t.players.filter((p) => p.role === 'FW' && p.state === 'run').sort((a, b) => b.skill - a.skill)[0] || t.players[9];
      } else {
        let bd = 1e9;
        for (const p of t.players) {
          if (p.role === 'GK') continue;
          const d = hyp(p.x - R.x, p.y - R.y);
          if (d < bd) { bd = d; taker = p; }
        }
      }
      // aim direction: into the pitch / at goal
      let aim = t.side === 0 ? 0 : Math.PI;
      if (R.type === 'throwin') aim = R.y < CY ? Math.PI / 2 : -Math.PI / 2;
      if (R.type === 'corner') aim = Math.atan2(CY - R.y, attackX(t) - into(t) * SPOT - R.x);
      taker.x = R.x - Math.cos(aim) * 3; taker.y = R.y - Math.sin(aim) * 3;
      if (R.type === 'throwin') taker.y = R.y < CY ? R.y - 2 : R.y + 2;
      taker.vx = taker.vy = 0; taker.dir = aim; taker.state = 'run'; taker.kickCd = 0;
      ball.owner = taker; ball.last = taker;
      R.taker = taker; R.phase = 'ready'; R.readyT = 0;
      // throw-ins and deep free kicks: two team-mates come short to offer a pass
      R.supports = [];
      if (R.type === 'throwin' || (R.type === 'freekick' && hyp(attackX(t) - R.x, CY - R.y) > 260)) {
        const cand = t.players.filter((q) => q !== taker && q.role !== 'GK' && q.state === 'run')
          .sort((a, b) => hyp(a.x - R.x, a.y - R.y) - hyp(b.x - R.x, b.y - R.y)).slice(0, 2);
        R.supports = cand;
        cand.forEach((q) => {
          const tg = supportSpot(R, cand.indexOf(q));
          q.x = G.lerp(q.x, tg.x, 0.65); q.y = G.lerp(q.y, tg.y, 0.65);
        });
      }
      if (t.human >= 0 && taker.role !== 'GK') setControlled(t, taker);
      if (R.type === 'penalty' || R.type === 'corner') {
        for (const p of M.players) {
          if (p === taker) continue;
          const tg = restartTarget(p);
          p.x = tg.x; p.y = tg.y; p.vx = p.vy = 0;
        }
      }
      if (R.type === 'penalty') {
        const k = t.opp.players[0];
        k.x = attackX(t) - into(t) * 2; k.y = CY; k.state = 'run';
        M.penalty = { t: 0, guess: G.pick([-1, -1, 0, 1, 1]), kicked: false };
      }
    }

    // ---------------- targets ----------------
    function formationTarget(p, bx, by, attacking) {
      const t = p.team, f = p.base;
      const bd = depth(t, bx), byN = by / PH;
      let nx = f.nx + (bd - 0.5) * K_ROLE[p.role] + (attacking ? 0.07 : -0.05);
      if (!attacking && p.role === 'DF') nx = Math.min(nx, Math.max(0.06, bd - 0.05));
      if (attacking && p.role === 'FW' && p.runT > 0) nx += 0.12;
      nx = clamp(nx, 0.05, attacking ? 0.9 : 0.8);
      let ny = f.ny + (byN - 0.5) * (attacking ? 0.25 : 0.42);
      if (attacking) ny = 0.5 + (ny - 0.5) * 1.12;
      ny = clamp(ny, 0.06, 0.94);
      const w = toWorld(t, nx, ny);
      w.x += p.jx; w.y += p.jy;
      return w;
    }

    function markTarget(p, base) {
      // defenders/midfielders pick up nearby attackers, staying goal-side
      const t = p.team;
      let best = null, bd = 70;
      for (const q of t.opp.players) {
        if (q.role === 'GK' || q === ball.owner) continue;
        const d = hyp(q.x - base.x, q.y - base.y);
        if (d < bd) { bd = d; best = q; }
      }
      if (!best) return base;
      const gx = ownX(t);
      const ang = Math.atan2(CY - best.y, gx - best.x);
      const mx = best.x + Math.cos(ang) * 9, my = best.y + Math.sin(ang) * 9;
      return { x: G.lerp(base.x, mx, 0.6), y: G.lerp(base.y, my, 0.6) };
    }

    function supportSpot(R, i) {
      const iv = into(R.team), inward = R.y < CY ? 1 : -1;
      const sx = i === 0 ? R.x + iv * 38 : R.x - iv * 22, sy = R.y + inward * (i === 0 ? 26 : 44);
      return { x: clamp(sx, 10, PW - 10), y: clamp(sy, 8, PH - 8) };
    }

    function restartTarget(p) {
      const R = M.restart, t = p.team;
      const att = t === R.team;
      if (att && R.supports && R.supports.includes(p)) return supportSpot(R, R.supports.indexOf(p));
      let w = formationTarget(p, R.x, R.y, att);
      if (p.role === 'GK') return keeperHome(p);
      if (R.type === 'kickoff') return { x: p.x, y: p.y };
      if (R.type === 'corner') {
        const gx = attackX(R.team), iv = into(R.team);
        const spots = [[SIX_D + 6, -30], [SIX_D + 18, 4], [SPOT + 8, -12], [SIX_D + 4, 34], [BOX_D - 10, 20], [BOX_D + 15, -40]];
        if (att) {
          const order = [9, 10, 6, 7, 2, 3];
          const k = order.indexOf(p.idx);
          if (k >= 0) { const s = spots[k]; w = { x: gx - iv * s[0], y: CY + s[1] }; }
        } else {
          const order = [2, 3, 6, 7, 1, 4];
          const k = order.indexOf(p.idx);
          if (k >= 0) { const s = spots[k]; w = { x: gx - iv * (s[0] - 6), y: CY + s[1] + (k % 2 ? 6 : -6) }; }
        }
      } else if (R.type === 'penalty') {
        const gx = attackX(R.team), iv = into(R.team);
        const slot = (p.idx + (t === R.team ? 0 : 11));
        const yy = CY - 150 + (slot % 11) * 28 + (t === R.team ? 0 : 12);
        w = { x: gx - iv * (BOX_D + 10 + (slot % 3) * 12), y: yy };
      } else if (R.type === 'goalkick' && !att) {
        const gx = attackX(t.opp);
        if (inBox(R.team, w.x, w.y, 6)) w.x = gx + into(R.team) * (BOX_D + 14);
      }
      // keep the opposition away from the ball
      if (!att) {
        const minD = R.type === 'throwin' ? 24 : 34;
        const dx = w.x - R.x, dy = w.y - R.y, d = hyp(dx, dy);
        if (d < minD) {
          const a = d > 0.1 ? Math.atan2(dy, dx) : Math.atan2(CY - R.y, ownX(t) - R.x);
          w = { x: R.x + Math.cos(a) * minD, y: R.y + Math.sin(a) * minD };
        }
      }
      return w;
    }

    function keeperHome(k) {
      const t = k.team, gx = ownX(t), iv = into(t);
      const bd = hyp(ball.x - gx, ball.y - CY);
      // tight angle near the byline: hug the near post
      if (depth(t, ball.x) * PW < 90 && Math.abs(ball.y - CY) > GOAL_HW) {
        return { x: gx + iv * 3, y: CY + Math.sign(ball.y - CY) * (GOAL_HW - 3) };
      }
      const ty = clamp(CY + (ball.y - CY) * 0.25, CY - GOAL_HW + 4, CY + GOAL_HW - 4);
      const out = 5 + clamp((260 - bd) / 260, 0, 1) * 15;
      return { x: gx + iv * out, y: ty };
    }

    /** predicted crossing of team t's goal line (time, y, height), from the shared ball prediction */
    function goalThreat(t) {
      if (ball.owner || hyp(ball.vx, ball.vy) < 80) return null;
      const P = M.pred;
      for (let k = 1; k < P.length; k++) {
        const a = P[k - 1], b = P[k];
        const da = depth(t, a.x), db = depth(t, b.x);
        if (da >= 0 && db < 0) {
          const f = da / (da - db);
          return { tc: (k - 1 + f) * 0.05, yc: a.y + (b.y - a.y) * f, zc: a.z + (b.z - a.z) * f };
        }
      }
      return null;
    }

    function moveTo(p, tx, ty, speed, arrive = 14) {
      const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
      if (d < 1.5) { p.dvx = 0; p.dvy = 0; return; }
      const s = Math.min(speed, (speed * d) / arrive);
      p.dvx = (dx / d) * s; p.dvy = (dy / d) * s;
    }

    // ---------------- prediction ----------------
    function predictBall() {
      const P = M.pred;
      P.length = 0;
      if (ball.owner) {
        const o = ball.owner;
        for (let k = 0; k <= 30; k++) {
          const tt = Math.min(k * 0.05, 0.6);
          P.push({ x: ball.x + o.vx * tt, y: ball.y + o.vy * tt, z: 0 });
        }
        return;
      }
      let x = ball.x, y = ball.y, z = ball.z, vx = ball.vx, vy = ball.vy, vz = ball.vz;
      const dt = 0.05, w = M.weather.drag;
      for (let k = 0; k <= 50; k++) {
        P.push({ x, y, z });
        if (z > 0 || vz > 0) {
          vz -= GRAV * dt; z += vz * dt;
          if (z <= 0) { z = 0; if (vz < -45) { vz = -vz * 0.42; vx *= 0.78; vy *= 0.78; } else vz = 0; }
        } else {
          const sp = hyp(vx, vy);
          if (sp > 0) { const ns = Math.max(0, sp - (ROLL_A + ROLL_B * sp) * w * dt); vx *= ns / sp; vy *= ns / sp; }
        }
        x += vx * dt; y += vy * dt;
      }
    }

    function intercept(p) {
      const P = M.pred, sp = p.maxSpeed;
      for (let k = 0; k < P.length; k++) {
        const b = P[k];
        const d = hyp(b.x - p.x, b.y - p.y) - CONTROL_R;
        if (b.z < 9 && d <= sp * k * 0.05 + 1) return { t: k * 0.05, x: b.x, y: b.y };
      }
      const l = P[P.length - 1];
      return { t: P.length * 0.05 + hyp(l.x - p.x, l.y - p.y) / sp, x: l.x, y: l.y };
    }

    function nearestOpp(p, x = p.x, y = p.y) {
      let bd = 1e9, best = null;
      for (const q of p.team.opp.players) {
        if (q.state === 'lie') continue;
        const d = hyp(q.x - x, q.y - y);
        if (d < bd) { bd = d; best = q; }
      }
      return { q: best, d: bd };
    }

    function laneRisk(p, tx, ty) {
      let risk = 0;
      const dx = tx - p.x, dy = ty - p.y, L = hyp(dx, dy) || 1;
      for (const q of p.team.opp.players) {
        const u = ((q.x - p.x) * dx + (q.y - p.y) * dy) / (L * L);
        if (u < 0.05 || u > 1.05) continue;
        const px = p.x + dx * u, py = p.y + dy * u;
        const d = hyp(q.x - px, q.y - py);
        const reach = 7 + u * L * 0.12;
        if (d < reach) risk += (reach - d) / reach;
      }
      return risk;
    }

    function bestPassTarget(p, dir, opts = {}) {
      const t = p.team;
      let best = null, bs = -1e9;
      const minCos = opts.minCos == null ? 0.6 : opts.minCos;
      for (const q of t.players) {
        if (q === p || q.state !== 'run') continue;
        const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy);
        if (d < (opts.minD || 14) || d > (opts.maxD || 330)) continue;
        if (q.role === 'GK' && !opts.allowGK) continue;
        const c = (dx * Math.cos(dir) + dy * Math.sin(dir)) / d;
        if (c < minCos) continue;
        const open = Math.min(60, nearestOpp(q).d);
        const s = c * 1.6 - d / 420 + open / 70 - laneRisk(p, q.x, q.y) * 0.5;
        if (s > bs) { bs = s; best = q; }
      }
      return best;
    }

    function evalPasses(p) {
      const t = p.team;
      let best = null, bs = -1e9, bestRisk = 0, bestProg = 0;
      const myDepth = depth(t, p.x);
      for (const q of t.players) {
        if (q === p || q.state !== 'run') continue;
        if (q.role === 'GK' && myDepth > 0.3) continue;
        const d = dist(p, q);
        if (d < 22 || d > 320) continue;
        const prog = (depth(t, q.x) - myDepth) * PW;
        const open = Math.min(60, nearestOpp(q).d);
        const risk = laneRisk(p, q.x, q.y);
        const s = prog / 90 + open / 36 - risk * 1.5 - d / 380 - (q.role === 'GK' ? 1 : 0) - (prog < -30 ? 0.5 : 0);
        if (s > bs) { bs = s; best = q; bestRisk = risk; bestProg = prog; }
      }
      return { q: best, s: bs, risk: bestRisk, prog: bestProg };
    }

    // ---------------- human control ----------------
    function stickDir(p, pad) {
      return hyp(pad.x, pad.y) > 0.3 ? Math.atan2(pad.y, pad.x) : p.dir;
    }

    function penAim(pad) {
      return Math.abs(pad.y) > 0.25 ? clamp(pad.y, -1, 1) * 0.7 : rand(-0.6, 0.6);
    }
    /** in 2-player games the other human chooses the keeper's dive */
    function humanKeeperGuess(o) {
      if (o.human < 0 || !M.penalty) return;
      const pad = padOf(o);
      M.penalty.guess = pad.y < -0.3 ? -1 : pad.y > 0.3 ? 1 : o.assist ? G.pick([-1, 1]) : 0;
    }

    function nearestMate(p, maxD = 400) {
      let best = null, bd = maxD;
      for (const q of p.team.players) {
        if (q === p || q.role === 'GK' || q.state !== 'run') continue;
        const d = dist(p, q);
        if (d < bd) { bd = d; best = q; }
      }
      return best;
    }
    function safestMate(p, maxD) {
      let best = null, bs = -1e9;
      for (const q of p.team.players) {
        if (q === p || q.role === 'GK' || q.state !== 'run') continue;
        const d = dist(p, q);
        if (d < 12 || d > maxD) continue;
        const s = Math.min(60, nearestOpp(q).d) / 25 - laneRisk(p, q.x, q.y) * 2 - d / 220 + (depth(p.team, q.x) - depth(p.team, p.x)) * 0.8;
        if (s > bs) { bs = s; best = q; }
      }
      return best;
    }
    function boxTarget(p, dir) {
      const t = p.team;
      const inside = t.players.filter((q) => q !== p && q.role !== 'GK' && q.state === 'run' && inBox(t.opp, q.x, q.y, 10));
      if (!inside.length) return null;
      let best = null, bs = -1e9;
      for (const q of inside) {
        const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy) || 1;
        const s = ((dx * Math.cos(dir) + dy * Math.sin(dir)) / d) + Math.min(60, nearestOpp(q).d) / 40;
        if (s > bs) { bs = s; best = q; }
      }
      return best;
    }

    function humanPass(p, pad) {
      const R = M.restart;
      const dir = stickDir(p, pad);
      if (R && R.type === 'corner') {
        const q = boxTarget(p, dir) || nearestMate(p);
        if (q) { passTo(p, q, inBox(p.team.opp, q.x, q.y, 10), true); return; }
      }
      const neutral = hyp(pad.x, pad.y) < 0.3;
      let q = R && neutral && R.type !== 'penalty' ? safestMate(p, R.type === 'throwin' ? 85 : 220) || (R.type === 'throwin' ? safestMate(p, 140) : null) : null;
      if (!q) q = bestPassTarget(p, dir, { allowGK: depth(p.team, p.x) < 0.3 });
      if (!q) q = bestPassTarget(p, dir, { minCos: 0.25, allowGK: false });
      if (!q && R) q = nearestMate(p, R.type === 'throwin' ? 140 : 400);
      if (q) passTo(p, q, R && R.type === 'throwin' ? dist(p, q) > 95 : false, true);
      else kickDir(p, dir, R && R.type === 'throwin' ? 110 : 150, 0, true);
    }

    function humanKick(p, power, pad) {
      const t = p.team;
      let dir = stickDir(p, pad);
      // a neutral stick never belts it back towards our own goal
      const fwd = t.side === 0 ? 0 : Math.PI;
      if (hyp(pad.x, pad.y) < 0.3 && Math.cos(dir - fwd) < 0) dir = fwd;
      const gx = attackX(t);
      const toGoal = Math.atan2(CY - p.y, gx - p.x);
      const dG = hyp(gx - p.x, CY - p.y);
      const R = M.restart;
      if (R && R.type === 'corner') {
        // a big cross towards the far post area
        const gx = attackX(t), iv = into(t);
        const far = R.y < CY ? 1 : -1;
        const tx = gx - iv * (SPOT - 10 + (1 - power) * 20), ty = CY + far * (18 + power * 22);
        loftDir(p, Math.atan2(ty - p.y, tx - p.x), hyp(tx - p.x, ty - p.y), true);
        return;
      }
      if (R && R.type === 'throwin') {
        const q = bestPassTarget(p, dir, { minCos: 0.5, maxD: 130 });
        if (q) passTo(p, q, true, true); else loftDir(p, dir, 50 + power * 70, true);
        return;
      }
      if (dG < 300 && Math.abs(angDiff(dir, toGoal)) < 1.15) {
        // no up/down given: aim for the far post area
        let aimY = Math.abs(pad.y) > 0.25 ? clamp(pad.y * 1.1, -1, 1) : -Math.sign(p.y - CY || 1) * rand(0.15, 0.65);
        const accuracy = M.diff.name === 'JUNIOR' && t.human >= 0 ? 1 : 0.85;
        shoot(p, power, aimY, accuracy, true);
        return;
      }
      const q = bestPassTarget(p, dir, { minCos: 0.7, minD: 50, maxD: 340 });
      if (q) passTo(p, q, true, true);
      else loftDir(p, dir, 70 + power * 210, true);
    }

    function manualSwitch(t) {
      let best = null, bd = 1e9;
      for (const p of t.players) {
        if (p.role === 'GK' || p === t.controlled || p.state !== 'run') continue;
        const d = hyp(p.x - ball.x, p.y - ball.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) { setControlled(t, best); t.manualT = 0.9; }
    }

    function humanControl(p, pad, dt) {
      const own = ball.owner === p;
      const R = M.restart;
      const locked = M.state === 'restart';
      const m = hyp(pad.x, pad.y);
      if (M.so && !(R && R.taker === p)) { p.dvx = p.dvy = 0; return; }
      if (locked && R && R.taker === p) {
        p.dvx = p.dvy = 0;
        if (m > 0.3 && R.type !== 'penalty') p.dir = Math.atan2(pad.y, pad.x);
        if (R.phase !== 'ready' || R.readyT < 0.25) return;
        if (R.type === 'kickoff' && !(pad.aP || pad.bP || p.charging)) return;
      } else if (locked && R && R.type === 'kickoff') {
        p.dvx = p.dvy = 0;
        return;
      } else if (m > 0.12) {
        const sp = p.maxSpeed * (own ? 0.9 : 1) * Math.min(1, m * 1.25);
        p.dvx = (pad.x / m) * sp; p.dvy = (pad.y / m) * sp;
        if (m > 0.5 && !p.moving) p.dir = Math.atan2(pad.y, pad.x);
      } else if (M.pass && M.pass.target === p && !own) {
        const ic = intercept(p);
        moveTo(p, ic.x, ic.y, p.maxSpeed);
      } else {
        p.dvx = 0; p.dvy = 0;
      }

      if (own) {
        if (p.state === 'hold') return;
        if (pad.aP) {
          if (R && R.type === 'penalty') { shoot(p, 0.45, penAim(pad), 0.9, true); M.penalty.kicked = true; humanKeeperGuess(p.team.opp); return; }
          humanPass(p, pad); return;
        }
        if (pad.bP) { p.charging = true; p.charge = 0; }
        if (p.charging) {
          p.charge += dt;
          if (!pad.b || p.charge >= 0.55) {
            const power = Math.min(1, p.charge / 0.55);
            if (R && R.type === 'penalty') {
              shoot(p, 0.4 + power * 0.6, penAim(pad), 0.88, true);
              M.penalty.kicked = true;
              humanKeeperGuess(p.team.opp);
            } else humanKick(p, power, pad);
            p.charging = false;
          }
        }
      } else {
        p.charging = false;
        if (locked) return;
        const arriving = M.pass && M.pass.target === p && hyp(ball.x - p.x, ball.y - p.y) < 40;
        if (arriving && pad.b) p.volleyT = M.t; // first-time shot when the ball arrives
        else if (pad.aP) manualSwitch(p.team);
        else if (pad.bP && p.state === 'run' && !(M.pass && M.pass.target === p)) {
          startSlide(p, m > 0.3 ? Math.atan2(pad.y, pad.x) : p.dir);
        }
      }
    }

    // ---------------- assisted control ----------------
    function shotChance(p) {
      const t = p.team, gx = attackX(t);
      const dG = hyp(gx - p.x, CY - p.y);
      const ang = Math.abs(Math.atan2(CY - p.y, (gx - p.x) * into(t)));
      return { dG, ang, ok: dG < 170 && ang < 1.1 };
    }
    function runStick(p, pad, m, own) {
      const sp = p.maxSpeed * (own ? 0.9 : 1) * Math.min(1, m * 1.25);
      p.dvx = (pad.x / m) * sp; p.dvy = (pad.y / m) * sp;
      if (m > 0.5 && !p.moving) p.dir = Math.atan2(pad.y, pad.x);
    }
    function assistShot(p, power) {
      const side = Math.abs(p.y - CY) < 8 ? G.pick([-1, 1]) : p.y < CY ? 1 : -1;
      shoot(p, power, side * rand(0.55, 0.85), 0.97, true);
      ball.after = null;
    }
    function assistTarget(p) {
      const t = p.team, myD = depth(t, p.x);
      let best = null, bs = -1e9;
      for (const q of t.players) {
        if (q === p || q.role === 'GK' || q.state !== 'run') continue;
        const d = dist(p, q);
        if (d < 24 || d > 300) continue;
        const prog = (depth(t, q.x) - myD) * PW;
        if (prog < -12) continue;
        const s = prog / 80 + Math.min(60, nearestOpp(q).d) / 30 - laneRisk(p, q.x, q.y) * 1.8 - d / 400 + (shotChance(q).ok ? 1 : 0);
        if (s > bs) { bs = s; best = q; }
      }
      return best || evalPasses(p).q;
    }
    function assistPass(p, pad) {
      const fwd = p.team.side === 0 ? 0 : Math.PI;
      let q = hyp(pad.x, pad.y) > 0.5 ? bestPassTarget(p, Math.atan2(pad.y, pad.x), { minCos: 0.5 }) : null;
      if (!q) q = assistTarget(p);
      if (q) passTo(p, q, dist(p, q) > 200 || laneRisk(p, q.x, q.y) > 0.6, true);
      else loftDir(p, fwd + rand(-0.3, 0.3), 150, true);
      ball.after = null;
    }
    function assistKick(p, pad) {
      const sc = shotChance(p), m = hyp(pad.x, pad.y);
      const toGoal = Math.atan2(CY - p.y, attackX(p.team) - p.x);
      if (sc.ok && (m < 0.5 || Math.abs(angDiff(Math.atan2(pad.y, pad.x), toGoal)) < 1.2)) { assistShot(p, sc.dG < 90 ? 0.65 : 0.85); return; }
      assistPass(p, pad);
    }
    function assistRestart(p, pad, R) {
      if (R.type === 'penalty') {
        const aim = Math.abs(pad.y) > 0.25 ? clamp(pad.y, -1, 1) * 0.7 : G.pick([-0.7, 0.7]);
        shoot(p, 0.75, aim, 0.95, true);
        M.penalty.kicked = true;
        humanKeeperGuess(p.team.opp);
        return;
      }
      if (R.type === 'freekick' && shotChance(p).ok) { assistShot(p, 0.85); return; }
      if (R.type === 'freekick') { assistKick(p, pad); return; }
      humanPass(p, pad);
      ball.after = null;
    }
    function assistDribble(p) {
      const t = p.team, gx = attackX(t);
      let dx = gx - p.x, dy = (CY - p.y) * (hyp(gx - p.x, CY - p.y) > 230 ? 0.35 : 0.9);
      let d = hyp(dx, dy) || 1; dx /= d; dy /= d;
      const n = nearestOpp(p);
      if (n.q && n.d < 40) {
        const rx = n.q.x - p.x, ry = n.q.y - p.y;
        if (rx * dx + ry * dy > -4) {
          const s = dx * ry - dy * rx > 0 ? -1 : 1, w = ((40 - n.d) / 40) * 0.9;
          const ndx = dx - dy * s * w, ndy = dy + dx * s * w;
          dx = ndx; dy = ndy;
        }
      }
      if (p.y < 26) dy += 0.5; if (p.y > PH - 26) dy -= 0.5;
      d = hyp(dx, dy) || 1;
      const sp = p.maxSpeed * AS(t).dribble;
      p.dvx = (dx / d) * sp; p.dvy = (dy / d) * sp;
    }
    /** defending with the stick: a stick roughly towards the ball is bent the rest of the way */
    function assistSteer(p, pad, m) {
      const o = ball.owner, A = AS(p.team);
      let tx, ty;
      if (o && o.team !== p.team && o.state !== 'hold') { tx = ball.x + o.vx * 0.15; ty = ball.y + o.vy * 0.15; }
      else if (!o && !(M.pass && M.pass.target === p)) { const ic = intercept(p); tx = ic.x; ty = ic.y; }
      if (tx == null || !A.magnet || hyp(tx - p.x, ty - p.y) > A.magnetR) { runStick(p, pad, m, false); return; }
      const sa = Math.atan2(pad.y, pad.x), diff = angDiff(sa, Math.atan2(ty - p.y, tx - p.x));
      if (Math.abs(diff) > A.magnetA) { runStick(p, pad, m, false); return; }
      const a = sa + diff * A.magnet, sp = p.maxSpeed * Math.min(1, m * 1.25);
      p.dvx = Math.cos(a) * sp; p.dvy = Math.sin(a) * sp;
      if (m > 0.5 && !p.moving) p.dir = a;
    }
    function assistChase(p) {
      const o = ball.owner;
      if (o && o.team !== p.team && o.state !== 'hold') moveTo(p, ball.x + o.vx * 0.15, ball.y + o.vy * 0.15, p.maxSpeed * AS(p.team).chase, 3);
      else if (!o) { const ic = intercept(p); moveTo(p, ic.x, ic.y, p.maxSpeed * AS(p.team).chase, 3); }
      else { const tg = formationTarget(p, ball.x, ball.y, o.team === p.team); moveTo(p, tg.x, tg.y, p.maxSpeed * 0.8, 18); }
    }
    function assistControl(p, pad, dt) {
      const own = ball.owner === p;
      const R = M.restart;
      const m = hyp(pad.x, pad.y);
      const press = pad.aP || pad.bP;
      p.charging = false;
      if (M.so && !(R && R.taker === p)) { p.dvx = p.dvy = 0; return; }
      if (M.state === 'restart') {
        if (R && R.taker === p) {
          p.dvx = p.dvy = 0;
          if (m > 0.3 && R.type !== 'penalty') p.dir = Math.atan2(pad.y, pad.x);
          if (own && press && R.phase === 'ready' && R.readyT >= 0.25) assistRestart(p, pad, R);
        } else if (!R || R.type === 'kickoff') p.dvx = p.dvy = 0;
        else if (m > 0.3) runStick(p, pad, m, own);
        else { const tg = restartTarget(p); moveTo(p, tg.x, tg.y, p.maxSpeed * 0.9); }
        return;
      }
      if (m > 0.3) { if (own) runStick(p, pad, m, own); else assistSteer(p, pad, m); }
      else if (own) assistDribble(p);
      else if (M.pass && M.pass.target === p) { const ic = intercept(p); moveTo(p, ic.x, ic.y, p.maxSpeed); }
      else assistChase(p);
      if (own) {
        if (p.state === 'hold') return;
        p.aOwnT = (p.aOwnT || 0) + dt;
        if (press || (p.aQueue && M.t - p.aQueue < 0.5)) { p.aQueue = 0; assistKick(p, pad); return; }
        if (m <= 0.3 && p.aOwnT > 0.8) {
          const sc = shotChance(p);
          if (sc.dG < AS(p.team).autoShot && sc.ang < 0.8) assistShot(p, 0.7);
        }
      } else {
        p.aOwnT = 0;
        if (!press) return;
        if (M.pass && M.pass.target === p) p.aQueue = M.t;
        else manualSwitch(p.team);
      }
    }
    /** what an assisted player's buttons will do right now */
    M.assistHint = function (t) {
      const p = t.controlled, R = M.restart;
      if (!p) return 'SWAP';
      if (M.state === 'restart' && R && R.taker === p) return R.type === 'penalty' || (R.type === 'freekick' && shotChance(p).ok) ? 'SHOOT' : 'PASS';
      if (ball.owner === p) return shotChance(p).ok ? 'SHOOT' : 'PASS';
      return 'SWAP';
    };

    function updateHumanSelection(t, dt) {
      if (M.so) return;
      t.manualT -= dt;
      if (ball.owner && ball.owner.team === t) {
        if (ball.owner.role !== 'GK') setControlled(t, ball.owner);
        return;
      }
      if (M.pass && M.pass.team === t && M.pass.target && M.pass.target.role !== 'GK') { setControlled(t, M.pass.target); return; }
      if (M.state === 'restart' && M.restart && M.restart.team === t && M.restart.taker && M.restart.taker.role !== 'GK') {
        setControlled(t, M.restart.taker); return;
      }
      if (t.manualT > 0) return;
      t.selT -= dt;
      if (t.selT > 0) return;
      t.selT = 0.1;
      let best = null, bt = 1e9;
      const cur = t.controlled;
      let ct = 1e9;
      for (const p of t.players) {
        if (p.role === 'GK' || (p.state !== 'run' && p.state !== 'slide')) continue;
        const it = intercept(p).t;
        if (p === cur) ct = it;
        if (it < bt) { bt = it; best = p; }
      }
      if (!best) return;
      if (!cur || cur.state === 'lie' || cur.role === 'GK') { setControlled(t, best); return; }
      if (best !== cur && bt + 0.2 < ct * 0.8) setControlled(t, best);
    }

    // ---------------- slide tackles ----------------
    function startSlide(p, dir) {
      p.state = 'slide'; p.stateT = 0.46; p.slideDir = dir; p.slideSp = 118;
      M.fx.push({ kind: 'slide', x: p.x, y: p.y, n: 6, a: dir + Math.PI });
      p.dir = dir; p.slideTouched = false; p.slideHit = [];
      p.charging = false;
      G.audio.tackle();
      if (isHuman(p)) G.vibrate(15);
    }

    function updateSlide(p, dt) {
      p.slideSp = Math.max(20, p.slideSp - 190 * dt);
      p.vx = Math.cos(p.slideDir) * p.slideSp; p.vy = Math.sin(p.slideDir) * p.slideSp;
      const fx = p.x + Math.cos(p.slideDir) * 4, fy = p.y + Math.sin(p.slideDir) * 4;
      if (!p.slideTouched && ball.z < 7 && hyp(fx - ball.x, fy - ball.y) < 7.5 && !(ball.owner && ball.owner.state === 'hold')) {
        p.slideTouched = true;
        const victim = ball.owner;
        if (victim && victim !== p) { victim.kickCd = 0.5; victim.charging = false; }
        ball.owner = null;
        const s = 85 + Math.random() * 55;
        const a = p.slideDir + rand(-0.35, 0.35);
        ball.vx = Math.cos(a) * s; ball.vy = Math.sin(a) * s; ball.vz = 22; ball.z = Math.max(ball.z, 0.5);
        ball.last = p; ball.after = null;
        M.pass = null;
        G.audio.kick(0.3);
      }
      for (const q of p.team.opp.players) {
        if (q.state !== 'run' && q.state !== 'hold') continue;
        if (p.slideHit.includes(q)) continue;
        if (hyp(q.x - fx, q.y - fy) < 6) {
          p.slideHit.push(q);
          if (q.state === 'hold') continue;
          const hadBall = ball.owner === q || hyp(q.x - ball.x, q.y - ball.y) < 30;
          q.state = 'lie'; q.stateT = 0.9; q.lieH = Math.cos(p.slideDir) > 0 ? 1 : -1;
          if (ball.owner === q) { ball.owner = null; ball.vx = q.vx * 0.5; ball.vy = q.vy * 0.5; }
          if (!p.slideTouched && hadBall && M.state === 'play') foul(p, q);
        }
      }
    }

    function foul(p, q) {
      const t = q.team;
      M.refSignal(1.1);
      M.stats.fouls[p.team.i]++;
      G.audio.whistle('double');
      const pen = inBox(p.team, q.x, q.y) && Math.abs(q.y - CY) < BOX_HW;
      const card = Math.random() < 0.3;
      if (pen) {
        beginRestart('penalty', t, attackX(t) - into(t) * SPOT, CY, 'PENALTY!');
        M.say('PENALTY!', 2, '#ffd23a', true);
      } else {
        const x = clamp(q.x, 6, PW - 6), y = clamp(q.y, 6, PH - 6);
        beginRestart('freekick', t, x, y, 'FREE KICK');
      }
      if (card) M.card = { name: p.name, team: p.team, t: 2.2 };
    }

    // ---------------- keeper ----------------
    function startDive(k, x, y) {
      k.state = 'dive'; k.stateT = 0.55;
      const dx = x - k.x, dy = y - k.y, d = Math.max(1, hyp(dx, dy));
      const sp = Math.min(150, d / 0.28);
      k.vx = (dx / d) * sp; k.vy = (dy / d) * sp;
      k.diveUp = dy < 0;
      k.dir = dy < 0 ? -Math.PI / 2 : Math.PI / 2;
    }

    function keeperControl(k, dt) {
      const t = k.team, gx = ownX(t), iv = into(t);
      if (k.state === 'hold') {
        k.dvx = k.dvy = 0;
        k.holdT -= dt;
        if (k.holdT <= 0 && M.state === 'play') keeperDistribute(k);
        return;
      }
      if (k.state !== 'run') return;
      if (M.restart && M.restart.taker === k) {
        k.dvx = k.dvy = 0;
        if (M.restart.phase === 'ready' && M.restart.readyT > 1.0 && ball.owner === k) keeperDistribute(k);
        return;
      }
      // penalty: guess a side and go
      if (M.penalty && M.restart == null && M.penalty.kicked && !M.penalty.dived && ball.last && ball.last.team !== t) {
        M.penalty.dived = true;
        if (M.penalty.guess !== 0) { startDive(k, gx + iv * 2, CY + M.penalty.guess * (GOAL_HW - 4)); return; }
      }
      if (M.state === 'restart' && M.restart && M.restart.type === 'penalty') { moveTo(k, gx + iv * 2, CY, k.maxSpeed); return; }
      if (M.penalty && M.penalty.kicked && !M.penalty.done) { k.dvx = k.dvy = 0; return; } // no time to react: the guess decides

      const th = M.state === 'play' ? goalThreat(t) : null;
      if (th) {
        const tc = th.tc, yc = th.yc, zc = th.zc;
        if (tc > 0 && tc < 1.6) {
          if (Math.abs(yc - CY) < GOAL_HW + 10 && zc < BAR + 8) {
            const ix = gx + iv * 3, iy = clamp(yc, CY - GOAL_HW, CY + GOAL_HW);
            const d = hyp(ix - k.x, iy - k.y);
            const reach = k.maxSpeed * 1.1 * tc;
            k.reactT = (k.reactT || 0) + dt;
            const delay = 0.12 / (cpuFactor(t).keeper || 1);
            if (k.reactT > delay) {
              if (d > reach - 3 && d < 46 && tc < 0.65) { startDive(k, ix, iy); return; }
              moveTo(k, ix, iy, k.maxSpeed * 1.15, 4);
              return;
            }
          }
        }
      } else k.reactT = 0;

      let tg = keeperHome(k);
      if (!ball.owner && M.state === 'play' && inBox(t, ball.x, ball.y, 2) && ball.z < 14) {
        let best = null, bt = 1e9;
        for (const p of M.players) {
          if (p.state !== 'run') continue;
          const it = intercept(p).t;
          if (it < bt) { bt = it; best = p; }
        }
        if (best === k) { const ic = intercept(k); tg = { x: ic.x, y: ic.y }; }
      } else if (ball.owner && ball.owner.team !== t && inBox(t, ball.owner.x, ball.owner.y) && hyp(ball.x - gx, ball.y - CY) < 95) {
        tg = { x: G.lerp(k.x, ball.x, 0.6), y: G.lerp(k.y, ball.y, 0.6) };
      }
      moveTo(k, tg.x, tg.y, k.maxSpeed, 8);
    }

    function keeperCatch(k) {
      if (k.saveCd > 0 || (k.state !== 'run' && k.state !== 'dive')) return false;
      if (ball.owner === k) return false;
      const t = k.team;
      if (!inBox(t, ball.x, ball.y, 4)) return false;
      const reach = k.state === 'dive' ? 11 : 6.5;
      const d = hyp(ball.x - k.x, ball.y - k.y);
      if (d > reach || ball.z > BAR + 4) return false;
      const skill = t.human >= 0 && t.opp.human < 0 ? 0.93 : cpuFactor(t).keeper;
      if (ball.owner) {
        if (ball.owner.team === t) return false;
        if (Math.random() < 0.07 * skill * (ball.owner.team.assist ? AS(ball.owner.team).grab : 1)) { keeperHold(k); return true; }
        return false;
      }
      if (ball.last && ball.last.team === t && ball.last !== k && hyp(ball.vx, ball.vy) < 260) {
        // back-pass: in 1991 the keeper may pick it up
        keeperHold(k); return true;
      }
      const s = hyp(ball.vx, ball.vy);
      k.saveCd = 0.35;
      if (s < 95 && ball.z < 10) { keeperHold(k); return true; }
      let p = clamp(1.25 - s / 420, 0.25, 0.95);
      if (M.lastShot && M.t - M.lastShot.t < 2 && ball.last && ball.last.team !== t) p += clamp((M.lastShot.d - 110) / 260, 0, 0.42);
      p = Math.min(0.97, p) * skill;
      if (ball.z > 12) p *= 0.85;
      if (M.penalty && M.penalty.kicked) p = k.state === 'dive' ? 0.66 : Math.max(p * 0.7, d < 4 ? 0.6 : 0);
      if (ball.last && ball.last.team !== t && ball.last.team.assist) p *= AS(ball.last.team).keeper;
      else if (t.assist && ball.last && ball.last.team === t.opp && t.opp.human >= 0) p = Math.min(0.97, p * AS(t).ownKeeper);
      const r = Math.random();
      if (r < p * 0.55) { if (shotOnTarget(t.opp)) { M.stats.saves[t.i]++; k.stat.sv++; } keeperHold(k); G.audio.cheer(0.4); return true; }
      if (r < p) {
        // parry: usually back into play, sometimes tipped round the post for a corner
        if (shotOnTarget(t.opp)) { M.stats.saves[t.i]++; k.stat.sv++; }
        const iv = into(t);
        if (Math.random() < 0.35 && Math.abs(ball.y - CY) < GOAL_HW + 10) {
          ball.vx = -iv * rand(25, 60);
          ball.vy = (ball.y < CY ? -1 : 1) * rand(110, 160);
        } else {
          ball.vx = iv * rand(50, 120);
          ball.vy = (ball.y < CY ? -1 : 1) * rand(70, 150);
        }
        ball.vz = rand(25, 70);
        ball.last = k; ball.after = null;
        M.pass = null;
        G.audio.kick(0.4);
        G.audio.ooh();
        M.say('SAVE!', 1.0, '#8fe08f');
        return true;
      }
      return false;
    }

    function shotOnTarget(team) {
      const s = M.lastShot;
      if (s && !s.counted && s.team === team && M.t - s.t < 2.5) { s.counted = true; M.stats.onTarget[team.i]++; return true; }
      return false;
    }

    function keeperHold(k) {
      ball.owner = k; ball.last = k; ball.vx = ball.vy = ball.vz = 0; ball.z = 0; ball.after = null;
      M.pass = null;
      k.state = 'hold'; k.holdT = 1.2; k.vx = k.vy = 0;
      if (M.penalty) M.penalty.done = true;
    }

    function keeperDistribute(k) {
      const t = k.team;
      k.state = 'run';
      k.kickCd = 0.4;
      // pick an open team-mate
      let best = null, bs = -1e9;
      for (const q of t.players) {
        if (q === k || q.state !== 'run') continue;
        const d = dist(k, q);
        if (d < 40 || d > 360) continue;
        const open = Math.min(70, nearestOpp(q).d);
        const s = open / 25 + depth(t, q.x) * 1.2 - laneRisk(k, q.x, q.y) * 1.2 + rand(0, 0.6);
        if (s > bs) { bs = s; best = q; }
      }
      const dir0 = t.side === 0 ? 0 : Math.PI;
      if (best && dist(k, best) < 150 && laneRisk(k, best.x, best.y) < 0.3) passTo(k, best, false, false);
      else if (best) passTo(k, best, true, false);
      else loftDir(k, dir0 + rand(-0.4, 0.4), 260, false);
    }

    // ---------------- CPU owner decisions ----------------
    function cpuOwner(p, dt) {
      const t = p.team, f = cpuFactor(t);
      p.ownT += dt;
      p.thinkT -= dt;
      if (M.state === 'restart') {
        const R = M.restart;
        p.dvx = p.dvy = 0;
        if (R.phase !== 'ready' || R.readyT < (R.type === 'kickoff' ? 1.1 : R.type === 'penalty' ? 1.4 : 0.9)) return;
        cpuRestartKick(p, R);
        return;
      }
      const gx = attackX(t);
      const dG = hyp(gx - p.x, CY - p.y);
      if (p.thinkT <= 0) {
        p.thinkT = f.think * rand(0.7, 1.3);
        const press = nearestOpp(p).d;
        // shot?
        if (dG < 240) {
          const ang = Math.abs(Math.atan2(CY - p.y, (gx - p.x) * into(t)));
          let block = laneRisk(p, gx, CY);
          let prob = dG < 110 ? 0.9 : dG < 170 ? 0.5 : dG < 210 ? 0.22 : 0.1;
          if (ang > 1.0) prob *= 0.3;
          prob *= f.shotRate || 1;
          if (block > 0.8) prob *= 0.5;
          if (Math.random() < prob) {
            const aimY = (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 0.95);
            shoot(p, rand(0.45, 1), aimY, f.shoot * clamp(p.skill, 0.8, 1.1), false);
            return;
          }
        }
        const ev = evalPasses(p);
        const crossZone = depth(t, p.x) > 0.83 && Math.abs(p.y - CY) > 95;
        if (crossZone && Math.random() < 0.55) {
          const inside = t.players.filter((q) => q !== p && q.role !== 'GK' && inBox(t.opp, q.x, q.y) && q.state === 'run');
          if (inside.length) { passTo(p, G.pick(inside), true, false); return; }
          loftDir(p, Math.atan2(CY + rand(-30, 30) - p.y, gx - into(t) * SPOT - p.x), hyp(gx - into(t) * SPOT - p.x, CY - p.y), false);
          return;
        }
        if (ev.q) {
          const lofted = ev.risk > 0.6 || dist(p, ev.q) > 210;
          if ((press < 11 && ev.s > -0.5) || (press < 20 && ev.s > 1.0 && ev.prog > -20) ||
              (ev.prog > 70 && ev.s > 1.4 && Math.random() < 0.3) || p.ownT > 4) {
            passTo(p, ev.q, lofted, false);
            return;
          }
        } else if (p.ownT > 4) {
          loftDir(p, t.side === 0 ? 0 : Math.PI, 200, false);
          return;
        }
      }
      // dribble
      let dx, dy;
      const ahead = gx - p.x;
      if (dG > 230) { dx = into(t); dy = (CY - p.y) / PH * 0.6; }
      else { dx = ahead; dy = (CY - p.y) * 0.9; }
      let d = hyp(dx, dy) || 1; dx /= d; dy /= d;
      for (const q of t.opp.players) {
        const rx = q.x - p.x, ry = q.y - p.y, rd = hyp(rx, ry);
        if (rd > 48 || rd < 0.1) continue;
        if (rx * dx + ry * dy < -6) continue;
        const w = ((48 - rd) / 48) * 1.5;
        const cross = dx * ry - dy * rx;
        const s = cross > 0 ? -1 : 1;
        dx += -dy * s * w; dy += dx * s * w;
      }
      if (p.y < 30) dy += 0.6; if (p.y > PH - 30) dy -= 0.6;
      d = hyp(dx, dy) || 1;
      const sp = p.maxSpeed * (f.dribble || 0.9);
      p.dvx = (dx / d) * sp; p.dvy = (dy / d) * sp;
    }

    function cpuRestartKick(p, R) {
      const t = p.team;
      if (R.type === 'goalkick' || p.role === 'GK') { keeperDistribute(p); return; }
      if (R.type === 'penalty') {
        const aim = G.pick([-0.85, -0.6, 0.6, 0.85, 0]);
        shoot(p, rand(0.55, 0.95), aim, 0.92, false);
        M.penalty.kicked = true;
        humanKeeperGuess(t.opp);
        return;
      }
      if (R.type === 'kickoff') {
        let best = null, bd = 1e9;
        for (const q of t.players) {
          if (q === p || q.role === 'GK') continue;
          const d = dist(p, q);
          if (d < bd) { bd = d; best = q; }
        }
        passTo(p, best, false, false);
        return;
      }
      if (R.type === 'corner') {
        const inside = t.players.filter((q) => q !== p && inBox(t.opp, q.x, q.y));
        if (inside.length && Math.random() < 0.85) passTo(p, G.pick(inside), true, false);
        else { const q = evalPasses(p).q; if (q) passTo(p, q, false, false); }
        return;
      }
      if (R.type === 'freekick') {
        const dG = hyp(attackX(t) - p.x, CY - p.y);
        if (dG < 240 && Math.random() < 0.6) { shoot(p, rand(0.6, 1), (Math.random() < 0.5 ? -1 : 1) * rand(0.4, 0.9), 0.85, false); return; }
      }
      const ev = evalPasses(p);
      if (ev.q) passTo(p, ev.q, R.type === 'throwin' ? dist(p, ev.q) > 70 : ev.risk > 0.5, false);
      else loftDir(p, t.side === 0 ? 0 : Math.PI, 160, false);
    }

    // ---------------- AI off-ball ----------------
    function teamThink(t) {
      const opp = t.opp;
      t.attacking = (ball.owner && ball.owner.team === t) || (M.pass && M.pass.team === t) ||
        (!ball.owner && ball.last && ball.last.team === t && hyp(ball.vx, ball.vy) > 40);
      t.chaser = null; t.presser = null;
      if (M.state !== 'play') return;
      if (ball.owner && ball.owner.team === t) return;
      if (ball.owner && ball.owner.state === 'hold') return;
      // pick chaser by intercept time (outfield only)
      const list = [];
      for (const p of t.players) {
        if (p.role === 'GK' || p.state !== 'run') continue;
        if (M.pass && M.pass.target === p) continue;
        list.push({ p, it: intercept(p).t });
      }
      list.sort((a, b) => a.it - b.it);
      if (!list.length) return;
      if (t.human >= 0) {
        // a human team gets AI help: loose balls far from the human, and pressing the opposition carrier
        const c = t.controlled;
        if (!ball.owner && c && list[0].p !== c) {
          const ct = intercept(c).t;
          if (list[0].it < ct * 0.55 && list[0].it < 0.9) t.chaser = list[0].p;
        }
        if (!ball.owner && !t.chaser && M.deadT > 2.5) {
          const help = list.find((x) => x.p !== c);
          if (help) t.chaser = help.p;
        } else if (ball.owner && ball.owner.team === opp) {
          // goal-side cover: meet the carrier on his way to our goal
          const gx = ownX(t);
          const dx = gx - ball.x, dy = CY - ball.y, dd = hyp(dx, dy) || 1;
          const k = Math.min(30, dd * 0.3);
          const px = ball.x + (dx / dd) * k, py = ball.y + (dy / dd) * k;
          let best = null, bd = 1e9;
          for (const p of t.players) {
            if (p === c || p.role === 'GK' || p.state !== 'run') continue;
            const d = hyp(p.x - px, p.y - py);
            if (d < bd) { bd = d; best = p; }
          }
          const prev = t.prevChaser;
          if (prev && prev !== c && prev.state === 'run' && hyp(prev.x - px, prev.y - py) < bd * 1.3 + 6) best = prev;
          const cDist = c ? hyp(c.x - ball.x, c.y - ball.y) : 999;
          if (best && (depth(t, ball.x) < 0.6 || cDist > 70)) { t.chaser = best; t.coverPt = { x: px, y: py }; }
          if (t.assist && AS(t).press) {
            const pr = list.find((x) => x.p !== c && x.p !== t.chaser);
            if (pr) t.presser = pr.p;
          }
        }
        t.prevChaser = t.chaser;
        return;
      }
      t.chaser = list[0].p;
      if (ball.owner && ball.owner.team === opp && list[1] && cpuFactor(t).tackle > 0.5) t.presser = list[1].p;
      void opp;
    }

    function aiControl(p, dt) {
      const t = p.team;
      if (M.so) {
        const kt = M.teams[M.so.turn];
        if (p === kt.opp.players[0]) keeperControl(p, dt);
        else if (ball.owner === p) cpuOwner(p, dt);
        else { p.dvx = p.dvy = 0; }
        return;
      }
      if (p.role === 'GK') { keeperControl(p, dt); return; }
      if (ball.owner === p) { cpuOwner(p, dt); return; }
      if (M.state === 'restart') {
        const tg = restartTarget(p);
        moveTo(p, tg.x, tg.y, p.maxSpeed * 0.95);
        if (M.restart && M.restart.type === 'kickoff') { p.dvx = p.dvy = 0; }
        return;
      }
      if (M.pass && M.pass.target === p) {
        const ic = intercept(p);
        moveTo(p, ic.x, ic.y, p.maxSpeed, 4);
        return;
      }
      if (t.chaser === p) {
        let tx, ty;
        if (ball.owner && t.human >= 0 && t.coverPt) {
          const gx = ownX(t);
          const goalSide = (p.x - ball.x) * (gx - ball.x) + (p.y - ball.y) * (CY - ball.y) > 0;
          if (!goalSide || hyp(ball.x - p.x, ball.y - p.y) > 45) {
            moveTo(p, t.coverPt.x, t.coverPt.y, p.maxSpeed * 0.95, 6);
            return;
          }
        }
        if (ball.owner) {
          const o = ball.owner;
          tx = ball.x + o.vx * 0.15; ty = ball.y + o.vy * 0.15;
          const d = hyp(ball.x - p.x, ball.y - p.y);
          const f = cpuFactor(t);
          if (t.human < 0 && d < 15 && d > 5 && Math.random() < f.slide * 0.35 * dt * (o.team.assist ? AS(o.team).vsSlide : 1) && p.kickCd <= 0) {
            startSlide(p, Math.atan2(ball.y - p.y, ball.x - p.x));
            return;
          }
        } else {
          const ic = intercept(p); tx = ic.x; ty = ic.y;
        }
        moveTo(p, tx, ty, p.maxSpeed * (t.human >= 0 ? 0.88 : 1), 3);
        return;
      }
      if (t.presser === p) {
        // cut off the route to goal
        const gx = ownX(t);
        const tx = G.lerp(ball.x, gx, 0.25), ty = G.lerp(ball.y, CY, 0.25);
        moveTo(p, tx, ty, p.maxSpeed * 0.9);
        return;
      }
      let tg = formationTarget(p, ball.x, ball.y, t.attacking);
      if (!t.attacking && p.role !== 'FW') tg = markTarget(p, tg);
      const far = hyp(tg.x - p.x, tg.y - p.y);
      moveTo(p, tg.x, tg.y, p.maxSpeed * (far > 60 ? 0.95 : 0.7), 18);
    }

    // ---------------- physics ----------------
    function movePlayer(p, dt) {
      const accel = 9 - (M.weather.drag - 1) * 12;
      switch (p.state) {
        case 'slide': updateSlide(p, dt); if (p.stateT <= 0) { p.state = 'getup'; p.stateT = 0.35; } break;
        case 'getup': p.vx *= 0.7; p.vy *= 0.7; if (p.stateT <= 0) p.state = 'run'; break;
        case 'lie': p.vx *= 0.85; p.vy *= 0.85; if (p.stateT <= 0) { p.state = 'getup'; p.stateT = 0.3; } break;
        case 'dive':
          p.vx *= 0.93; p.vy *= 0.93;
          if (p.stateT <= 0) { p.state = 'lie'; p.stateT = 0.45; p.lieH = p.team.side === 0 ? -1 : 1; }
          break;
        case 'hold': p.vx = p.vy = 0; break;
        default: {
          const k = Math.min(1, accel * dt);
          p.vx += (p.dvx - p.vx) * k; p.vy += (p.dvy - p.vy) * k;
        }
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.x = clamp(p.x, -26, PW + 26); p.y = clamp(p.y, -14, PH + 14);
      const sp = hyp(p.vx, p.vy);
      p.moving = sp > 6;
      if (p.state === 'run' || p.state === 'celebrate') {
        if (sp > 8) { p.animT += dt * sp * 0.11; p.dir = Math.atan2(p.vy, p.vx); }
        else if (ball.owner !== p && !isHuman(p)) {
          const a = Math.atan2(ball.y - p.y, ball.x - p.x);
          p.dir += angDiff(p.dir, a) * Math.min(1, dt * 4);
        }
      }
      if (p.kickAnim > 0) p.kickAnim -= dt;
      if (sp > 12 && p.x > -8 && p.x < PW + 8 && p.y > -8 && p.y < PH + 8 && Math.random() < 0.5) {
        M.wear.push(p.x, p.y, p.state === 'slide' ? 2 : 1);
      }
    }

    function goalFrame(prevX, prevY) {
      for (const gx of [0, PW]) {
        for (const py of [CY - GOAL_HW, CY + GOAL_HW]) {
          if (ball.z > BAR + 1) continue;
          // where this frame's path first touches the post (no tunnelling at shot speed)
          const R = 2.6;
          const sx = ball.x - prevX, sy = ball.y - prevY;
          const fx = prevX - gx, fy = prevY - py;
          const a = sx * sx + sy * sy, bq = 2 * (fx * sx + fy * sy), cq = fx * fx + fy * fy - R * R;
          let u = -1;
          if (cq <= 0) u = 0;
          else if (a > 1e-9) {
            const disc = bq * bq - 4 * a * cq;
            if (disc >= 0) { const u1 = (-bq - Math.sqrt(disc)) / (2 * a); if (u1 >= 0 && u1 <= 1) u = u1; }
          }
          const cx = prevX + sx * Math.max(0, u), cy = prevY + sy * Math.max(0, u);
          const dx = cx - gx, dy = cy - py, d = hyp(dx, dy);
          if (u >= 0 && d > 0.001) {
            const nx = dx / d, ny = dy / d;
            const vn = ball.vx * nx + ball.vy * ny;
            if (vn < 0) {
              ball.vx -= 1.6 * vn * nx; ball.vy -= 1.6 * vn * ny;
              ball.x = gx + nx * 2.7; ball.y = py + ny * 2.7;
              if (Math.abs(vn) > 40) { G.audio.post(); G.audio.ooh(); M.say('POST!', 0.9, '#ffd23a'); M.fx.push({ kind: 'shake', n: 0, s: 2 }); }
            }
          }
        }
        // crossbar
        const crossed = (gx === 0 && prevX >= 0 && ball.x < 0) || (gx === PW && prevX <= PW && ball.x > PW);
        if (crossed && Math.abs(ball.y - CY) < GOAL_HW && ball.z > BAR - 2 && ball.z < BAR + 3) {
          ball.vx = -ball.vx * 0.5;
          ball.vz = Math.abs(ball.vz) * 0.3 + 25;
          ball.x = gx === 0 ? 0.5 : PW - 0.5;
          G.audio.post(); G.audio.ooh(); M.say('CROSSBAR!', 1.0, '#ffd23a'); M.fx.push({ kind: 'shake', n: 0, s: 2 });
        }
        // net
        const inside = gx === 0 ? ball.x < 0 : ball.x > PW;
        if (inside && Math.abs(ball.y - CY) < GOAL_HW + 1 && ball.z < BAR) {
          const back = gx === 0 ? -GOAL_D + 1 : PW + GOAL_D - 1;
          if ((gx === 0 && ball.x < back) || (gx === PW && ball.x > back)) {
            ball.x = back; ball.vx *= -0.15; ball.vy *= 0.5;
            if (!M.netT || M.t - M.netT > 1) { G.audio.net(); M.netT = M.t; M.netGoal = gx; M.fx.push({ kind: 'net', x: ball.x, y: ball.y, n: 6, a: gx === 0 ? 0 : Math.PI }); }
          }
          if (Math.abs(ball.y - CY) > GOAL_HW - 1) { ball.y = CY + Math.sign(ball.y - CY) * (GOAL_HW - 1); ball.vy *= -0.3; }
        }
      }
    }

    function ballPhysics(dt) {
      const b = ball;
      if (b.owner) {
        const p = b.owner;
        if (p.state === 'hold') {
          b.x = p.x; b.y = p.y + 0.5; b.z = 6; b.vx = b.vy = b.vz = 0;
          return;
        }
        const off = 3.6 + Math.abs(Math.sin(p.animT * 1.57)) * 1.6 * (p.moving ? 1 : 0);
        b.x = p.x + Math.cos(p.dir) * off;
        b.y = p.y + Math.sin(p.dir) * off + 0.5;
        b.z = 0; b.vx = p.vx; b.vy = p.vy; b.vz = 0;
        return;
      }
      if (b.after && b.after.t > 0 && b.after.pad) {
        b.after.t -= dt;
        const sp = hyp(b.vx, b.vy), pad = b.after.pad;
        if (sp > 40) {
          const nx = -b.vy / sp, ny = b.vx / sp;
          // compare with the stick at the moment of the kick: holding the aim doesn't curl it
          const side = (pad.x - b.after.x0) * nx + (pad.y - b.after.y0) * ny;
          b.vx += nx * side * 200 * dt; b.vy += ny * side * 200 * dt;
        }
      }
      const prevX = b.x, prevY = b.y;
      if (b.z > 0 || b.vz > 0) {
        b.vz -= GRAV * dt; b.z += b.vz * dt;
        const dr = 1 - 0.1 * dt;
        b.vx *= dr; b.vy *= dr;
        b.vx += M.weather.wind * 0.12 * dt * (M.windDir || 1);
        if (b.z <= 0) {
          b.z = 0;
          if (b.vz < -45) { G.audio.bounce(-b.vz); M.fx.push({ kind: 'bounce', x: b.x, y: b.y, n: 3 }); b.vz = -b.vz * 0.42; b.vx *= 0.78; b.vy *= 0.78; M.wear.push(b.x, b.y, 2); }
          else b.vz = 0;
        }
      } else {
        const sp = hyp(b.vx, b.vy);
        if (sp > 0) {
          const ns = Math.max(0, sp - (ROLL_A + ROLL_B * sp) * M.weather.drag * dt);
          b.vx *= ns / sp; b.vy *= ns / sp;
          if (sp > 30 && Math.random() < 0.6) M.wear.push(b.x, b.y, 0);
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      goalFrame(prevX, prevY);
      // advertising boards and terraces stop the ball
      if (b.z < 9) {
        if (b.y < -22) { b.y = -22; b.vy = Math.abs(b.vy) * 0.3; }
        if (b.y > PH + 22) { b.y = PH + 22; b.vy = -Math.abs(b.vy) * 0.3; }
      }
      if (b.y < -60) { b.y = -60; b.vy = Math.abs(b.vy) * 0.2; }
      if (b.y > PH + 60) { b.y = PH + 60; b.vy = -Math.abs(b.vy) * 0.2; }
      if (b.x < -40) { b.x = -40; b.vx = Math.abs(b.vx) * 0.3; }
      if (b.x > PW + 40) { b.x = PW + 40; b.vx = -Math.abs(b.vx) * 0.3; }
    }

    function header(p) {
      const t = p.team;
      const gx = attackX(t);
      const dG = hyp(gx - p.x, CY - p.y);
      p.kickCd = 0.35;
      ball.last = p; ball.owner = null; ball.after = null;
      M.pass = null;
      if (dG < 170 && Math.random() < 0.9) {
        const ty = CY + rand(-1, 1) * (GOAL_HW - 3);
        const dx = gx - p.x, dy = ty - p.y, d = hyp(dx, dy);
        const s = rand(150, 200);
        ball.vx = (dx / d) * s; ball.vy = (dy / d) * s; ball.vz = rand(-10, 40);
        M.stats.shots[t.i]++;
        M.lastShot = { team: t, t: M.t, ty, h: 5 };
        M.say('HEADER!', 0.8);
      } else {
        const a = t.side === 0 ? rand(-0.8, 0.8) : Math.PI + rand(-0.8, 0.8);
        const s = rand(100, 150);
        ball.vx = Math.cos(a) * s; ball.vy = Math.sin(a) * s; ball.vz = rand(40, 80);
      }
      G.audio.kick(0.35);
    }

    function take(p) {
      ball.owner = p; ball.last = p; ball.z = 0; ball.vz = 0; ball.after = null;
      p.ownT = 0; p.thinkT = cpuFactor(p.team).think * rand(0.3, 1);
      const wasPassTarget = M.pass && M.pass.target === p;
      M.pass = null;
      if (p.team.human >= 0 && p.role !== 'GK') {
        setControlled(p.team, p);
        // first-time shot if fire was pressed as the ball arrived
        if (wasPassTarget && p.volleyT && M.t - p.volleyT < 0.35) {
          p.volleyT = 0;
          const pad = padOf(p.team);
          const gx = attackX(p.team);
          if (hyp(gx - p.x, CY - p.y) < 320 && hyp(pad.x, pad.y) < 0.3) {
            shoot(p, 0.85, -Math.sign(p.y - CY || 1) * rand(0.2, 0.6), 0.85, true);
            M.say('VOLLEY!', 0.8);
          } else humanKick(p, 0.85, pad);
        }
      }
    }

    function possession() {
      const b = ball;
      for (const t of M.teams) if (keeperCatch(t.players[0])) return;
      if (b.owner) {
        const o = b.owner;
        if (o.state === 'hold') return;
        if (o.state !== 'run') { b.owner = null; return; }
        for (const q of o.team.opp.players) {
          if (q.state !== 'run' || q.kickCd > 0 || q.role === 'GK') continue;
          const d = Math.min(hyp(q.x - b.x, q.y - b.y), hyp(q.x - o.x, q.y - o.y) + 1.5);
          if (d < (q.team.assist && isHuman(q) ? AS(q.team).reach : 7)) {
            const tq = q.team.human >= 0 && isHuman(q) ? (q.team.assist ? AS(q.team).tackle : 1.0) : cpuFactor(q.team).tackle;
            const dr = isHuman(o) ? 1.25 : 1.0;
            const prob = (0.055 * tq * q.skill) / (o.skill * dr) * (o.team.assist && isHuman(o) ? AS(o.team).vsTackle : 1);
            if (Math.random() < prob) {
              o.kickCd = 0.45; o.charging = false;
              b.owner = null;
              const a = q.dir + rand(-0.5, 0.5);
              b.vx = Math.cos(a) * 55 + o.vx * 0.3; b.vy = Math.sin(a) * 55 + o.vy * 0.3;
              b.last = q;
              M.pass = null;
              G.audio.tackle();
              M.stats.tackles[q.team.i]++;
              q.stat.tk++;
              return;
            }
          }
        }
        return;
      }
      if (b.z > 15) return;
      if (b.z >= 5) {
        let best = null, bd = 6.5;
        for (const p of M.players) {
          if (p.state !== 'run' || p.kickCd > 0 || p.role === 'GK') continue;
          const d = hyp(p.x - b.x, p.y - b.y);
          if (d < bd) { bd = d; best = p; }
        }
        if (best && Math.random() < 0.85) header(best);
        return;
      }
      let best = null, bd = CONTROL_R;
      for (const p of M.players) {
        if (p.state !== 'run' || p.kickCd > 0) continue;
        if (p.role === 'GK' && !inBox(p.team, b.x, b.y, 4)) { /* keepers can still play it with feet */ }
        const d = hyp(p.x - b.x, p.y - b.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) return;
      const sp = hyp(b.vx, b.vy);
      if (sp > 235 && Math.random() < 0.5) {
        b.vx *= -0.25; b.vy = b.vy * 0.3 + rand(-60, 60);
        best.kickCd = 0.2; b.last = best;
        return;
      }
      take(best);
    }

    function separate() {
      const P = M.players;
      for (let i = 0; i < P.length; i++) {
        const a = P[i];
        if (a.state === 'lie') continue;
        for (let j = i + 1; j < P.length; j++) {
          const b = P[j];
          if (b.state === 'lie') continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy);
          if (d < 4.5 && d > 0.01) {
            const push = (4.5 - d) / 2, nx = dx / d, ny = dy / d;
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
          }
        }
      }
    }

    // ---------------- rules ----------------
    function checkRules() {
      const b = ball;
      const last = b.last;
      // goal?
      for (const t of M.teams) {
        const gx = attackX(t);
        const over = gx === 0 ? b.x < -1.5 : b.x > PW + 1.5;
        if (over && Math.abs(b.y - CY) < GOAL_HW && b.z < BAR) { scoreGoal(t); return; }
      }
      // goal line
      if (b.x < 0 || b.x > PW) {
        if (Math.abs(b.y - CY) < GOAL_HW && b.z < BAR + 3) return; // in the goal mouth: let it cross
        const defending = M.teams.find((t) => ownX(t) === (b.x < 0 ? 0 : PW));
        const attacking = defending.opp;
        if (M.lastShot && M.t - M.lastShot.t < 2 && Math.abs(b.y - CY) < GOAL_HW + 45) G.audio.ooh();
        if (last && last.team === defending) {
          M.stats.corners[attacking.i]++;
          beginRestart('corner', attacking, b.x < 0 ? 1 : PW - 1, b.y < CY ? 1 : PH - 1, 'CORNER');
        } else {
          beginRestart('goalkick', defending, ownX(defending) + into(defending) * SIX_D, CY + (b.y < CY ? -SIX_HW * 0.6 : SIX_HW * 0.6), 'GOAL KICK');
        }
        return;
      }
      if (b.y < 0 || b.y > PH) {
        const team = last ? last.team.opp : M.teams[0];
        beginRestart('throwin', team, clamp(b.x, 4, PW - 4), b.y < 0 ? 0 : PH, 'THROW-IN');
      }
    }

    function scoreGoal(t) {
      t.score++;
      const scorer = ball.last;
      const own = scorer && scorer.team !== t;
      if (scorer && !own) scorer.stat.g++;
      M.goals.push({ team: t.i, name: scorer ? scorer.name : '?', min: M.minute(), own });
      log(`GOAL ${t.def.id} ${score()} ${scorer ? scorer.name : '?'}${own ? ' (OG)' : ''} ${M.minute()}'${t.assist ? ' assist' : ''}`);
      if (!own) shotOnTarget(t);
      M.state = 'goal'; M.stateT = 0;
      M.goalTeam = t;
      M.scorer = own ? null : scorer;
      M.nextKick = t.opp.i;
      M.restart = null; M.pass = null; M.penalty = null;
      ball.owner = null; ball.after = null;
      for (const p of M.players) { p.charging = false; if (p.state === 'hold') p.state = 'run'; }
      G.audio.cheer(1.4);
      M.refSignal(1.0);
      M.fx.push({ kind: 'shake', n: 0, s: 3 });
      if (M.teams.some((x) => x.human >= 0)) G.vibrate(t.human >= 0 ? [40, 60, 40, 60, 140] : [120]);
      M.say('GOAL!', 3, '#ffd23a', true);
      if (M.scorer) M.scorer.state = 'celebrate';
      if (t.assist) { M.fx.push({ kind: 'joy', n: 0, x: 0, y: 0 }); if (G.audio.yay) G.audio.yay(); }
    }

    // ---------------- replay ----------------
    const PSTRIDE = 7;
    function record() {
      const P = M.players;
      const f = new Float32Array(3 + P.length * PSTRIDE + 5);
      f[0] = ball.x; f[1] = ball.y; f[2] = ball.z;
      const ro = 3 + P.length * PSTRIDE, r = M.ref;
      f[ro] = r.x; f[ro + 1] = r.y; f[ro + 2] = r.dir; f[ro + 3] = r.animT; f[ro + 4] = r.moving ? 1 : 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], o = 3 + i * PSTRIDE;
        f[o] = p.x; f[o + 1] = p.y; f[o + 2] = p.dir; f[o + 3] = p.animT;
        f[o + 4] = STATE_CODE[p.state] || 0; f[o + 5] = p.moving ? 1 : 0;
        f[o + 6] = p.state === 'dive' ? (p.diveUp ? 1 : 0) : (p.lieH || 1);
      }
      M.replayBuf.push(f);
      if (M.replayBuf.length > 60 * 6) M.replayBuf.shift();
    }
    function applyFrame(f) {
      const P = M.players;
      ball.x = f[0]; ball.y = f[1]; ball.z = f[2];
      const ro = 3 + P.length * PSTRIDE, r = M.ref;
      r.x = f[ro]; r.y = f[ro + 1]; r.dir = f[ro + 2]; r.animT = f[ro + 3]; r.moving = f[ro + 4] > 0; r.state = 'run';
      for (let i = 0; i < P.length; i++) {
        const p = P[i], o = 3 + i * PSTRIDE;
        p.x = f[o]; p.y = f[o + 1]; p.dir = f[o + 2]; p.animT = f[o + 3];
        p.state = CODE_STATE[f[o + 4]] || 'run'; p.moving = f[o + 5] > 0;
        if (p.state === 'dive') p.diveUp = f[o + 6] > 0; else p.lieH = f[o + 6];
      }
    }

    // ---------------- referee ----------------
    function updateRef(dt) {
      const r = M.ref;
      let tx, ty;
      if (M.state === 'goal' || (M.state === 'restart' && M.restart && M.restart.type === 'kickoff')) { tx = PW / 2 + 24; ty = CY - 44; }
      else if (M.so) { tx = PW - SPOT + 10; ty = CY - BOX_HW + 20; }
      else {
        const ax = PW / 2 - ball.x, ay = CY - ball.y, ad = hyp(ax, ay) || 1;
        tx = ball.x + (ax / ad) * 34 + 14; ty = ball.y + (ay / ad) * 26 - 18;
      }
      tx = clamp(tx, 8, PW - 8); ty = clamp(ty, 6, PH - 6);
      // never stand on the ball
      const bd = hyp(r.x - ball.x, r.y - ball.y);
      if (bd < 12 && bd > 0.1) { tx = r.x + ((r.x - ball.x) / bd) * 20; ty = r.y + ((r.y - ball.y) / bd) * 20; }
      const dx = tx - r.x, dy = ty - r.y, d = hyp(dx, dy);
      const sp = d > 60 ? 58 : d > 14 ? 40 : 0;
      r.dvx = d > 1 ? (dx / d) * sp : 0; r.dvy = d > 1 ? (dy / d) * sp : 0;
      const k = Math.min(1, 5 * dt);
      r.vx += (r.dvx - r.vx) * k; r.vy += (r.dvy - r.vy) * k;
      r.x += r.vx * dt; r.y += r.vy * dt;
      const v = hyp(r.vx, r.vy);
      r.moving = v > 6;
      if (v > 8) { r.animT += dt * v * 0.11; r.dir = Math.atan2(r.vy, r.vx); }
      else r.dir += angDiff(r.dir, Math.atan2(ball.y - r.y, ball.x - r.x)) * Math.min(1, dt * 3);
      r.signal -= dt;
      r.state = r.signal > 0 ? 'celebrate' : 'run';
    }
    M.refSignal = (t = 1) => { M.ref.signal = t; };

    // ---------------- main update ----------------
    function simulate(dt, opts) {
      predictBall();
      for (const p of M.players) {
        p.kickCd -= dt; p.stateT -= dt; p.saveCd -= dt;
        p.maxSpeed = p.speedBase * (p.team.human < 0 ? cpuFactor(p.team).speed : 1) * (ball.owner === p ? 0.92 : 1);
        p.jitT -= dt;
        if (p.jitT <= 0) { p.jitT = rand(1.5, 3); p.jx = rand(-10, 10); p.jy = rand(-12, 12); if (p.role === 'FW' && Math.random() < 0.35) p.runT = rand(1.2, 2.2); }
        p.runT -= dt;
      }
      for (const t of M.teams) {
        t.thinkT -= dt;
        if (t.thinkT <= 0) { t.thinkT = 0.12; teamThink(t); }
        if (t.human >= 0) updateHumanSelection(t, dt);
      }
      if (opts.control) {
        // one human-controlled player per team per frame (a switch mustn't be undone by the new player in the same frame)
        const ctl = [M.teams[0].controlled, M.teams[1].controlled];
        for (const p of M.players) {
          if (p.state !== 'run' && p.state !== 'hold') continue;
          if (p.team.human >= 0 && ctl[p.team.i] === p && p.role !== 'GK') (p.team.assist ? assistControl : humanControl)(p, padOf(p.team), dt);
          else aiControl(p, dt);
        }
      }
      for (const p of M.players) movePlayer(p, dt);
      ballPhysics(dt);
      if (opts.possession) possession();
      separate();
      updateRef(dt);
      M.deadT = !ball.owner && hyp(ball.vx, ball.vy) < 5 && M.state === 'play' ? (M.deadT || 0) + dt : 0;
      if (M.pass) { M.pass.t += dt; if (M.pass.t > 3) M.pass = null; }
    }

    function celebrate(dt) {
      const sc = M.scorer;
      for (const p of M.players) {
        if (p.state === 'dive' || p.state === 'lie' || p.state === 'getup') continue;
        if (p === sc) {
          const cx = attackX(p.team) - into(p.team) * 10, cy = p.y < CY ? 10 : PH - 10;
          moveTo(p, cx, cy, p.speedBase * 1.05, 10);
          p.state = 'celebrate';
        } else if (sc && p.team === sc.team && p.role !== 'GK') {
          moveTo(p, sc.x - into(p.team) * 6, sc.y, p.speedBase * 0.95, 12);
        } else {
          const tg = formationTarget(p, PW / 2, CY, false);
          moveTo(p, tg.x, tg.y, p.speedBase * 0.35, 20);
        }
        if (p.state === 'celebrate' && p !== sc) p.state = 'run';
        const k = Math.min(1, 7 * dt);
        p.vx += (p.dvx - p.vx) * k; p.vy += (p.dvy - p.vy) * k;
      }
    }

    M.update = function (dt) {
      M.t += dt;
      if (M.fx.length > 300) M.fx.splice(0, M.fx.length - 300);
      if (M.wear.length > 30000) M.wear.length = 0;
      if (M.msg) { M.msg.t -= dt; if (M.msg.t <= 0) M.msg = null; }
      if (M.card) { M.card.t -= dt; if (M.card.t <= 0) M.card = null; }
      M.stateT += dt;
      switch (M.state) {
        case 'restart': {
          const R = M.restart;
          R.t += dt;
          if (R.phase === 'wait') {
            simulate(dt, { control: true, possession: false });
            if (ball.owner) ball.owner = null;
            if (R.t > 0.75) setupRestart();
          } else {
            R.readyT += dt;
            simulate(dt, { control: true, possession: false });
            if (M.state === 'restart' && R.taker && ball.owner !== R.taker) { ball.owner = R.taker; }
            if (M.state === 'restart' && R.readyT > (R.team.assist ? 4.5 : 8) && R.taker) cpuRestartKick(R.taker, R);
          }
          if (M.state === 'play') record();
          break;
        }
        case 'play': {
          if (M.so) { soPlay(dt); break; }
          M.clock += dt;
          M.lineVis = Math.max(0.3, M.lineVis - M.weather.refill * dt * 0.00012);
          if (ball.owner) M.stats.poss[ball.owner.team.i] += dt;
          simulate(dt, { control: true, possession: true });
          if (M.state === 'play') checkRules();
          if (M.state === 'play' || M.state === 'goal') record();
          if (M.penalty && M.penalty.kicked && (M.t - (M.penalty.kt || (M.penalty.kt = M.t))) > 2) M.penalty = null;
          if (M.state === 'play' && M.clock >= M.halfLen) {
            const nearGoal = Math.min(hyp(ball.x, ball.y - CY), hyp(ball.x - PW, ball.y - CY)) < 170;
            if (!nearGoal || M.clock > M.halfLen + 6) endHalf();
          }
          break;
        }
        case 'goal': {
          simulate(dt, { control: false, possession: false });
          celebrate(dt);
          if (M.stateT < 0.5) record();
          if (M.stateT > 2.6) {
            if (G.settings.replays && M.replayBuf.length > 90 && !M.demo) {
              M.state = 'replay'; M.stateT = 0;
              M.rep = { frames: M.replayBuf.slice(-60 * 5), i: 0 };
            } else afterGoal();
          }
          break;
        }
        case 'replay': {
          const R = M.rep;
          const n = R.frames.length;
          const slow = R.i > n - 75 ? 0.5 : 1;
          R.i += slow;
          const f = R.frames[Math.min(n - 1, Math.floor(R.i))];
          applyFrame(f);
          if (R.i >= n - 1 + 40) afterGoal();
          break;
        }
        case 'soresult':
          simulate(dt, { control: true, possession: false });
          if (M.stateT > 1.8) {
            if (M.so.done) { G.audio.whistle('end'); M.state = 'fulltime'; M.stateT = 0; }
            else soSetup();
          }
          break;
        case 'halftime':
        case 'fulltime':
        case 'prepens':
          for (const p of M.players) { p.dvx = p.dvy = 0; }
          for (const p of M.players) movePlayer(p, dt);
          ballPhysics(dt);
          break;
      }
      // excitement → crowd
      const dg = Math.min(hyp(ball.x, ball.y - CY), hyp(ball.x - PW, ball.y - CY));
      M.excite += (clamp(1 - dg / 320, 0, 1) - M.excite) * Math.min(1, dt * 1.5);
      M.crowdT = (M.crowdT || 0) - dt;
      if (M.crowdT <= 0) { M.crowdT = 0.3; G.audio.crowdLevel(M.excite); }
    };

    function afterGoal() {
      M.rep = null;
      M.replayBuf.length = 0;
      placeKickoff(M.nextKick);
    }
    M.skipReplay = function () { if (M.state === 'replay') afterGoal(); };

    function endHalf() {
      ball.after = null;
      log(`end of half ${M.half} ${score()}`);
      if (M.half === 1) {
        G.audio.whistle('long');
        M.state = 'halftime'; M.stateT = 0;
      } else if (M.opts.needWinner && M.teams[0].score === M.teams[1].score) {
        G.audio.whistle('end');
        M.state = 'prepens'; M.stateT = 0;
        M.say('PENALTIES!', 3, '#ffd23a', true);
      } else {
        G.audio.whistle('end');
        M.state = 'fulltime'; M.stateT = 0;
      }
      for (const p of M.players) p.charging = false;
    }

    // ---------------- penalty shootout ----------------
    M.so = null;
    M.startShootout = function () {
      M.so = { kicks: [[], []], turn: M.firstKick, order: [0, 0], done: false, winner: -1, seat: [M.teams[0].side, M.teams[1].side] };
      M.msg = null;
      log('shootout');
      soSetup();
    };
    function soSetup() {
      const so = M.so, t = M.teams[so.turn], o = t.opp;
      t.side = 0; o.side = 1; // always shoot at the right-hand goal
      const takers = t.players.filter((p) => p.role !== 'GK').sort((a, b) => b.skill - a.skill);
      const taker = takers[so.order[t.i] % takers.length];
      so.order[t.i]++;
      const k = o.players[0];
      const idle = [0, 0];
      for (const p of M.players) {
        p.state = 'run'; p.vx = p.vy = p.dvx = p.dvy = 0; p.charging = false; p.kickCd = 0; p.saveCd = 0; p.reactT = 0;
        if (p === taker || p === k) continue;
        const n = idle[p.team.i]++;
        p.x = PW / 2 + (p.team.i ? 7 : -7); p.y = CY - 92 + n * 17 + (p.team.i ? 8 : 0); p.dir = 0;
      }
      const sx = PW - SPOT;
      ball.x = sx; ball.y = CY; ball.z = 0; ball.vx = ball.vy = ball.vz = 0; ball.after = null;
      taker.x = sx - 4; taker.y = CY; taker.dir = 0;
      k.x = PW - 2; k.y = CY; k.dir = Math.PI;
      ball.owner = taker; ball.last = taker;
      M.pass = null;
      M.restart = { type: 'penalty', team: t, taker, t: 0, phase: 'ready', readyT: 0, x: sx, y: CY };
      M.penalty = { t: 0, guess: G.pick([-1, -1, 0, 1, 1]), kicked: false };
      M.state = 'restart'; M.stateT = 0;
      M.soKickT = 0;
      for (const tt of M.teams) if (tt.human >= 0) setControlled(tt, tt === t ? taker : tt.players[0]);
    }
    function soPlay(dt) {
      M.soKickT += dt;
      simulate(dt, { control: true, possession: true });
      const so = M.so, t = M.teams[so.turn], k = t.opp.players[0];
      if (ball.x > PW + 1.5 && Math.abs(ball.y - CY) < GOAL_HW && ball.z < BAR) return soResult(true, false);
      if (ball.x > PW + 1.5 || ball.y < 0 || ball.y > PH) return soResult(false, ball.last === k);
      if (ball.owner === k) return soResult(false, true);
      if (M.soKickT > 2.6) return soResult(false, ball.last === k);
    }
    function soResult(scored, saved) {
      const so = M.so, t = M.teams[so.turn];
      so.kicks[t.i].push(scored);
      log(`pen ${t.def.id} ${scored ? 'scored' : saved ? 'saved' : 'missed'}`);
      if (scored) { G.audio.cheer(1); M.say('SCORED!', 1.7, '#40ff70'); if (t.human >= 0) G.vibrate([30, 40, 60]); }
      else { G.audio.ooh(); M.say(saved ? 'SAVED!' : 'MISSED!', 1.7, '#ff6a50'); }
      const a = so.kicks[0], b = so.kicks[1];
      const ga = a.filter(Boolean).length, gb = b.filter(Boolean).length;
      if (a.length <= 5 && b.length <= 5) {
        if (ga + (5 - a.length) < gb || gb + (5 - b.length) < ga) so.done = true;
      } else if (a.length === b.length && ga !== gb) so.done = true;
      if (!so.done && a.length === 5 && b.length === 5 && ga !== gb) so.done = true;
      if (so.done) so.winner = ga > gb ? 0 : 1;
      so.turn = 1 - so.turn;
      M.state = 'soresult'; M.stateT = 0;
      M.restart = null; M.penalty = null;
      if (ball.owner && ball.owner.state === 'hold') ball.owner.holdT = 99;
    }
    M.manOfMatch = function () {
      const w = M.winner();
      let best = null, bs = -1;
      for (const p of M.players) {
        const sc = p.stat.g * 3 + p.stat.sv * 0.8 + p.stat.tk * 0.5 + p.stat.sh * 0.3 + (p.team.i === w ? 0.6 : 0) + p.skill * 0.1;
        if (sc > bs) { bs = sc; best = p; }
      }
      return best;
    };
    M.pens = function () {
      if (!M.so) return null;
      return [M.so.kicks[0].filter(Boolean).length, M.so.kicks[1].filter(Boolean).length];
    };
    /** index of the winning team, -1 for a draw */
    M.winner = function () {
      const a = M.teams[0].score, b = M.teams[1].score;
      if (a !== b) return a > b ? 0 : 1;
      if (M.so && M.so.done) return M.so.winner;
      return -1;
    };

    M.startSecondHalf = function () {
      M.half = 2; M.clock = 0;
      M.lineVis = 1;
      for (const t of M.teams) t.side = 1 - t.side;
      placeKickoff(1 - M.firstKick);
      G.audio.whistle('short');
      if (M.opts.touch2p) M.say('CHANGE ENDS - SWAP SEATS!', 3, '#ffd23a');
    };

    M.kickoffWhistle = function () { G.audio.whistle('short'); };

    // ---------------- light: a 3pm kick-off on 26 December gets dark ----------------
    M.lineVis = 1;
    M.dark = function () {
      const g = ((M.half - 1) * M.halfLen + Math.min(M.clock, M.halfLen)) / (2 * M.halfLen);
      return 0.04 + clamp(g, 0, 1) * 0.42 + (M.so ? 0.06 : 0);
    };
    M.lightsOn = () => M.half === 2 || !!M.so;

    // ---------------- start ----------------
    M.windDir = Math.random() < 0.5 ? -1 : 1;
    placeKickoff(M.firstKick);
    return M;
  };
})();
