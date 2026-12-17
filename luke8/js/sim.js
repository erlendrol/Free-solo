'use strict';
/* SIM — one night, deterministic: a fixed step of 1/60 s, a seeded generator kept in the state, and only + - * /
   and square roots (no sin/cos/exp), so every device that runs the same commands from the same start computes
   exactly the same night (that is how playing together works: see netgame.js). Everything that changes lives in
   `this.s`, plain data that can be copied (`snap`), restored (`load`) and fingerprinted (`hash`).

   The rules in short:
   - Creatures walk the roads (the nix swims the river, the riders fly straight) to the storehouse and steal cookies
     there. No cookies left = the night is lost. Survive until dawn = the night is won; at sunrise every troll still
     out turns to stone and the rest flee.
   - Waves come on a clock after START. NESTE (call) brings the next wave at once and pays for the time saved.
   - A defender only sees creatures that stand in light (see data.js). Bells, porridge and fire work in the dark.
   - Each player has a nisse with a lantern who walks where he is sent and throws snowballs, and two powers.
   Commands (from the player, or from the host in a game online): build, up, sell, aim, go, bell, sun, call. */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const G = (root.G = root.G || {});
  const DT = (G.DT = 1 / 60);
  const T = () => G.TOWERS, F = () => G.FOES;
  const HITS = { troll: 24, giant: 70, draug: 14 };   // what passing creatures do to a nisse standing in their way
  const MODES = ['first', 'strong', 'near'];
  G.AIM_MODES = MODES;

  function h32(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  G.h32 = h32;

  class Sim {
    // cfg: { map, level 0..2, seed, n players 1..4, endless }
    constructor(cfg) {
      this.cfg = Object.assign({ level: 1, seed: 1, n: 1, endless: false }, cfg);
      const c = this.cfg, M = (this.M = G.buildMap(c.map)), D = M.def, L = G.LEVELS[c.level];
      this.L = L;
      this.n = c.n;
      this.allowed = c.towers || (c.endless || c.n > 1 ? G.TOWER_ORDER.slice() : G.towersFor(D.n));
      this.share = c.n > 1 ? 0.65 : 1;
      this.hpMul = L.hp * (1 + 0.45 * (c.n - 1)) * (1 + 0.06 * (D.n - 1));
      this.goldMul = L.gold * (1 + 0.04 * (D.n - 1));
      this.ev = [];
      const g0 = Math.round(D.gold * L.gold * this.share);
      this.s = {
        t: 0, n: 0, rng: (c.seed >>> 0) || 1, nid: 1,
        started: false, wi: 0, next: 0, gap: 1, last: 0, dawn: -1, dawnT: 1, sunrise: -1, over: null,
        cookies: L.cookies, cookiesMax: L.cookies,
        gold: new Array(c.n).fill(g0), earned: new Array(c.n).fill(0),
        towers: [], foes: [], shots: [], flashes: [], statues: [], queue: [],
        heroes: [], pw: [],
        kills: 0, stolen: 0, leaked: 0, waveSpawned: 0,
      };
      for (let p = 0; p < c.n; p++) {
        const H = G.HERO, x = M.stab.x - 1.6 - p * 0.5, y = M.stab.y - 0.9 + (p % 2) * 0.6;
        this.s.heroes.push({ x, y, tx: x, ty: y, hp: H.hp, hpMax: H.hp, lv: 0, xp: 0, dead: 0, cd: 0, calm: 0, face: 1, walk: 0 });
        this.s.pw.push({ bell: 0, sun: 0 });
      }
    }
    get waves() { return this.cfg.endless ? null : this.M.def.waves; }
    waveCount() { return this.cfg.endless ? Infinity : this.M.def.waves.length; }
    wave(i) { return this.cfg.endless ? G.endlessWave(this.M, i) : this.M.def.waves[i]; }
    rand() {
      const s = this.s;
      s.rng = (s.rng + 0x6d2b79f5) >>> 0;
      let t = s.rng;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    emit(e) { this.ev.push(e); }

    // ---------- the clock: waves, dawn, sunrise ----------
    // how far the night has come, 0..1 (for the moon-to-sun bar)
    progress() {
      const s = this.s;
      if (this.cfg.endless) return 0;
      const n = this.waveCount();
      if (s.sunrise >= 0) return 1;
      if (!s.started) return 0;
      if (s.dawn >= 0) return Math.min(1, (n - 1 + (1 - s.dawn / s.dawnT)) / n);
      return Math.min(1, (s.wi - 1 + (1 - s.next / Math.max(1, s.gap))) / n);
    }
    spawnWave(i) {
      const s = this.s, w = this.wave(i);
      const mul = this.cfg.endless ? 1 + 0.11 * i + 0.004 * i * i : 1 + 0.03 * i;
      let span = 0;
      for (const g of w.g) {
        for (let k = 0; k < g.n; k++) {
          const at = s.t + g.d + k * g.gap + this.rand() * 0.15;
          s.queue.push({ at, kind: g.kind, p: g.p, mul, wave: i });
          span = Math.max(span, at - s.t);
        }
      }
      s.queue.sort((a, b) => a.at - b.at);
      s.last = span;
      s.waveSpawned = i + 1;
      this.emit({ e: 'wave', i, boss: w.g.some((g) => F()[g.kind].boss) });
    }
    spawn(q) {
      const s = this.s, M = this.M, d = F()[q.kind];
      const air = !!d.fly;
      const road = air ? q.p % M.air.length : Math.min(q.p, M.roads.length - 1);
      const hp = Math.round(d.hp * this.hpMul * q.mul);
      const f = {
        id: s.nid++, k: q.kind, air, r: road, d: q.d0 || 0, lane: air ? (this.rand() - 0.5) * 0.9 : (this.rand() - 0.5) * 0.42,
        x: 0, y: 0, ux: 1, uy: 0, hp, hpMax: hp, stun: 0, slow: 0, eat: 0, burn: 0, lit: 0,
        snuff: d.snuff ? d.snuff.every * (0.5 + this.rand() * 0.5) : 0, hcd: 0, heads: d.heads || 0, rage: 1,
        sum: d.summon ? d.summon.every : 0, born: s.t, wave: q.wave, hit: 0, gm: 1 + 0.5 * (q.mul - 1),
      };
      this.place(f);
      s.foes.push(f);
      this.emit({ e: 'spawn', id: f.id, k: f.k });
      return f;
    }
    roadOf(f) { return f.air ? this.M.air[f.r] : this.M.roads[f.r]; }
    place(f) { G.roadPos(this.roadOf(f), f.d, f.lane, f); }

    // ---------- light ----------
    lights() {
      const s = this.s, out = [];
      for (const l of this.M.lights) out.push(l.x, l.y, l.r);
      for (const t of s.towers) if (t.snuff <= 0) { const r = T()[t.type].lv[t.lv].light; if (r) out.push(t.x, t.y, r); }
      for (const h of s.heroes) if (h.dead <= 0) out.push(h.x, h.y, G.HERO.light);
      for (const fl of s.flashes) out.push(fl.x, fl.y, fl.r);
      return out;
    }
    allLit() { const s = this.s; return this.M.def.moon >= 1 || s.sunrise >= 0 || (s.dawn >= 0 && s.dawn < 12); }
    litAt(x, y, L) {
      for (let i = 0; i < L.length; i += 3) { const dx = x - L[i], dy = y - L[i + 1]; if (dx * dx + dy * dy < L[i + 2] * L[i + 2]) return true; }
      return false;
    }

    // ---------- damage ----------
    hurt(f, dmg, kind, by) {
      if (f.hp <= 0) return;
      const d = F()[f.k], res = d.res || {};
      let m = res[kind] != null ? res[kind] : 1;
      if (kind === 'sun' && res.sun == null && by !== 'power') m = 0;
      if (m <= 0) return;
      f.hp -= dmg * m;
      f.hit = 0.12;
      if (d.heads && f.hp > 0) {
        const left = Math.ceil((f.hp / f.hpMax) * d.heads - 1e-9);
        if (left < f.heads) { f.heads = left; f.rage *= 1.25; this.emit({ e: 'head', id: f.id, x: f.x, y: f.y }); }
      }
      if (f.hp <= 0) this.kill(f, by);
    }
    kill(f, by) {
      const s = this.s, d = F()[f.k];
      let gold = d.gold * this.goldMul * (f.gm || 1);
      if (f.eat) gold *= 1 + f.eat;
      gold = Math.round(gold * this.share);
      for (let p = 0; p < this.n; p++) { s.gold[p] += gold; s.earned[p] += gold; }
      s.kills++;
      if (typeof by === 'string' && by[0] === 'h') {
        const h = s.heroes[+by.slice(1)];
        if (h) { h.xp += d.gold; const X = G.HERO.xp; while (h.lv < X.length - 1 && h.xp >= X[h.lv + 1]) { h.lv++; h.hpMax = G.HERO.hp + G.HERO.lvHp * h.lv; h.hp = h.hpMax; this.emit({ e: 'level', p: +by.slice(1), lv: h.lv }); } }
      }
      this.emit({ e: 'kill', id: f.id, k: f.k, x: f.x, y: f.y, air: f.air, gold, big: !!d.boss });
    }

    // ---------- commands ----------
    // returns true when the command did something (the game uses it for sounds and messages)
    cmd(c, p) {
      const s = this.s, TT = T();
      p = p | 0;
      if (s.over || p < 0 || p >= this.n) return false;
      switch (c.k) {
        case 'call': {
          if (!s.started) { s.started = true; s.next = 0; s.gap = 1; this.emit({ e: 'start' }); return true; }
          if (s.dawn >= 0 || s.wi >= this.waveCount()) return false;
          const bonus = Math.floor(s.next * 0.6 * this.share);
          if (bonus > 0) for (let q = 0; q < this.n; q++) { s.gold[q] += bonus; s.earned[q] += bonus; }
          this.emit({ e: 'call', bonus, p });
          s.next = 0;
          return true;
        }
        case 'build': {
          const d = TT[c.type], i = c.i | 0, j = c.j | 0;
          if (!d || this.allowed.indexOf(c.type) < 0 || !this.M.canBuild(i, j) || this.towerAt(i, j)) return false;
          const cost = d.lv[0].cost;
          if (s.gold[p] < cost) return false;
          s.gold[p] -= cost;
          const t = { id: s.nid++, type: c.type, lv: 0, i, j, x: i + 0.5, y: j + 0.5, owner: p, cd: 0.3, mode: 0, snuff: 0, spent: cost, chill: 0, ang: 0, act: 0, aim: 0 };
          s.towers.push(t);
          this.emit({ e: 'build', id: t.id, type: t.type, x: t.x, y: t.y, p });
          return true;
        }
        case 'up': {
          const t = this.tower(c.id);
          if (!t || t.lv >= 2) return false;
          const cost = TT[t.type].lv[t.lv + 1].cost;
          if (s.gold[p] < cost) return false;
          s.gold[p] -= cost; t.spent += cost; t.lv++;
          this.emit({ e: 'up', id: t.id, lv: t.lv, x: t.x, y: t.y, p });
          return true;
        }
        case 'sell': {
          const t = this.tower(c.id);
          if (!t || (t.owner !== p && this.n > 1)) return false;
          const back = Math.floor(t.spent * (s.started ? G.SELL : 1));
          s.gold[p] += back;
          s.towers.splice(s.towers.indexOf(t), 1);
          this.emit({ e: 'sell', id: t.id, x: t.x, y: t.y, back, p });
          return true;
        }
        case 'aim': { const t = this.tower(c.id); if (!t) return false; t.mode = ((c.mode | 0) % 3 + 3) % 3; return true; }
        case 'go': {
          const h = s.heroes[p];
          if (!h) return false;
          h.tx = Math.max(0.3, Math.min(this.M.cols - 0.3, +c.x || 0));
          h.ty = Math.max(0.3, Math.min(this.M.rows - 0.3, +c.y || 0));
          return true;
        }
        case 'bell': {
          const w = s.pw[p];
          if (w.bell > 0) return false;
          w.bell = G.POWERS.bell.cd;
          for (const f of s.foes) if (!f.air) f.stun = Math.max(f.stun, G.POWERS.bell.stun * (F()[f.k].stun || 1));
          this.emit({ e: 'peal', p });
          return true;
        }
        case 'sun': {
          const w = s.pw[p], P = G.POWERS.sun;
          if (w.sun > 0) return false;
          w.sun = P.cd;
          const x = +c.x || 0, y = +c.y || 0, r2 = P.radius * P.radius;
          for (const f of s.foes.slice()) { const dx = f.x - x, dy = f.y - y; if (dx * dx + dy * dy < r2) this.hurt(f, P.dmg, 'sun', 'power'); }
          s.flashes.push({ x, y, r: P.radius + 0.6, t: P.light, k: 'sun' });
          this.emit({ e: 'sunbeam', x, y, p });
          this.sweep();
          return true;
        }
        default: return false;
      }
    }
    tower(id) { for (const t of this.s.towers) if (t.id === id) return t; return null; }
    towerAt(i, j) { for (const t of this.s.towers) if (t.i === i && t.j === j) return t; return null; }
    foe(id) { for (const f of this.s.foes) if (f.id === id) return f; return null; }

    // ---------- one step ----------
    step() {
      const s = this.s;
      if (s.over) return;
      // the clock
      if (s.started && s.dawn < 0 && s.sunrise < 0) {
        s.next -= DT;
        if (s.next <= 0 && s.wi < this.waveCount()) {
          this.spawnWave(s.wi);
          s.wi++;
          if (s.wi < this.waveCount()) { s.next = this.wave(s.wi).at; s.gap = s.next; }
          else { s.dawnT = s.last + 38; s.dawn = s.dawnT; }
        }
      } else if (s.dawn >= 0 && s.sunrise < 0) {
        s.dawn -= DT;
        if (s.dawn <= 0) { s.dawn = 0; s.sunrise = 0; this.emit({ e: 'sunrise' }); }
      }
      while (s.queue.length && s.queue[0].at <= s.t) this.spawn(s.queue.shift());

      const L = this.lights(), all = this.allLit();
      // porridge first: who is eating this step
      for (const f of s.foes) { f.slow = 0; f.eat = 0; }
      for (const t of s.towers) {
        if (t.type !== 'pot') continue;
        const lv = T().pot.lv[t.lv], r2 = lv.range * lv.range;
        t.act = 0;
        for (const f of s.foes) {
          if (f.air) continue;
          const dx = f.x - t.x, dy = f.y - t.y;
          if (dx * dx + dy * dy < r2) { if (!F()[f.k].noslow && lv.slow > f.slow) f.slow = lv.slow; if (lv.almond) f.eat = lv.almond; t.act = 1; }
        }
      }
      this.moveFoes(L, all);
      this.runTowers();
      this.runShots();
      this.runHeroes();
      for (const w of s.pw) { if (w.bell > 0) w.bell = Math.max(0, w.bell - DT); if (w.sun > 0) w.sun = Math.max(0, w.sun - DT); }
      for (let i = s.flashes.length - 1; i >= 0; i--) { s.flashes[i].t -= DT; if (s.flashes[i].t <= 0) s.flashes.splice(i, 1); }
      for (const t of s.towers) if (t.snuff > 0) t.snuff = Math.max(0, t.snuff - DT);
      this.sweep();
      if (s.sunrise >= 0) {
        s.sunrise += DT;
        if (s.sunrise > 1.2 && s.foes.length) {
          for (const f of s.foes) {
            const d = F()[f.k];
            if (d.stone && !f.air) { s.statues.push({ x: f.x, y: f.y, k: f.k, face: f.ux < 0 ? -1 : 1 }); this.emit({ e: 'stone', x: f.x, y: f.y, k: f.k }); }
            else this.emit({ e: 'flee', x: f.x, y: f.y, k: f.k, air: f.air });
          }
          s.foes.length = 0; s.queue.length = 0;
        }
        if (s.sunrise > 4.5) { s.over = 'win'; this.emit({ e: 'win' }); }
      }
      s.t += DT; s.n++;
    }
    sweep() { const s = this.s; for (let i = s.foes.length - 1; i >= 0; i--) if (s.foes[i].hp <= 0) s.foes.splice(i, 1); }

    moveFoes(L, all) {
      const s = this.s, FD = F();
      for (let i = s.foes.length - 1; i >= 0; i--) {
        const f = s.foes[i], d = FD[f.k];
        if (f.hp <= 0) continue;
        f.lit = all || d.glow || this.litAt(f.x, f.y, L) ? 1 : 0;
        if (f.hit > 0) f.hit -= DT;
        if (f.stun > 0) f.stun -= DT;
        if (f.burn > 0) { f.burn -= DT; this.hurt(f, 0.5 * (f.burnDps || 0) * DT, 'fire', 'burn'); if (f.hp <= 0) continue; }
        if (d.regen && !f.lit && f.hp < f.hpMax) f.hp = Math.min(f.hpMax, f.hp + d.regen * this.hpMul * DT);
        // the hulder blows out the nearest light she passes
        if (d.snuff) {
          f.snuff -= DT;
          if (f.snuff <= 0) {
            let best = null, bd = d.snuff.reach * d.snuff.reach;
            for (const t of s.towers) {
              const lv = T()[t.type].lv[t.lv];
              if (t.snuff > 0 || !lv.light || lv.nosnuff) continue;
              const dx = t.x - f.x, dy = t.y - f.y, q = dx * dx + dy * dy;
              if (q < bd) { bd = q; best = t; }
            }
            if (best) { best.snuff = d.snuff.time; f.snuff = d.snuff.every; this.emit({ e: 'snuff', id: best.id, x: best.x, y: best.y, fx: f.x, fy: f.y }); }
            else f.snuff = 0.5;
          }
        }
        // Lussi calls up riders
        if (d.summon) {
          f.sum -= DT;
          if (f.sum <= 0) {
            f.sum = d.summon.every;
            for (let k = 0; k < d.summon.n; k++) this.spawn({ kind: d.summon.kind, p: f.r, mul: 1 + 0.03 * f.wave, wave: f.wave, d0: Math.max(0, f.d - 0.4 - k * 0.5) });
            this.emit({ e: 'summon', x: f.x, y: f.y });
          }
        }
        // creatures that bump into a nisse hit him
        const hit = HITS[f.k];
        if (hit && !f.air) {
          if (f.hcd > 0) f.hcd -= DT;
          else for (let p = 0; p < s.heroes.length; p++) {
            const h = s.heroes[p];
            if (h.dead > 0) continue;
            const dx = h.x - f.x, dy = h.y - f.y, r = G.HERO.reach + d.size * 0.5;
            if (dx * dx + dy * dy < r * r) { h.hp -= hit; h.calm = 0; f.hcd = 1.2; this.emit({ e: 'bonk', p, x: h.x, y: h.y }); if (h.hp <= 0) this.heroDown(p); break; }
          }
        }
        let v = d.speed * f.rage;
        if (f.stun > 0) v = 0;
        else {
          if (!d.noslow) v *= 1 - f.slow;
          if (d.shy && f.lit) v *= 1 - d.shy;
        }
        f.d += v * DT;
        const road = this.roadOf(f);
        if (f.d >= road.len) {
          const n = Math.min(d.steal, s.cookies);
          s.cookies -= n; s.stolen += n; s.leaked++;
          this.emit({ e: 'steal', n, k: f.k, x: f.x, y: f.y });
          s.foes.splice(i, 1);
          if (s.cookies <= 0 && !s.over) { s.over = 'lose'; this.emit({ e: 'lose' }); }
          continue;
        }
        this.place(f);
      }
    }

    // a defender's choice among the creatures it can see
    pick(t, lv, air, except) {
      const s = this.s, r2 = lv.range * lv.range;
      let best = null, bv = 0, bestAir = false;
      const mode = MODES[t.mode];
      const pref = T()[t.type].airFirst;
      for (const f of s.foes) {
        if (f.hp <= 0 || !f.lit || (f.air && !air) || f === except) continue;
        const dx = f.x - t.x, dy = f.y - t.y, q = dx * dx + dy * dy;
        if (q > r2) continue;
        let v = mode === 'strong' ? f.hp : mode === 'near' ? -q : f.d - this.roadOf(f).len;
        if (pref && f.air !== bestAir && best) { if (f.air) { best = f; bv = v; bestAir = true; } continue; }
        if (!best || v > bv) { best = f; bv = v; bestAir = f.air; }
      }
      return best;
    }

    runTowers() {
      const s = this.s, TT = T(), FD = F();
      for (const t of s.towers) {
        const D = TT[t.type], lv = D.lv[t.lv];
        // the wet cold around a draug slows the nisses' hands
        let k = 1;
        for (const f of s.foes) { const c = FD[f.k].chill; if (!c) continue; const dx = f.x - t.x, dy = f.y - t.y; if (dx * dx + dy * dy < c.reach * c.reach) { k = c.k; break; } }
        t.chill = k < 1 ? 1 : 0;
        if (t.act > 0 && t.type !== 'pot') t.act = Math.max(0, t.act - DT);
        switch (t.type) {
          case 'lantern':
            if (lv.sun && t.snuff <= 0) {
              const r2 = lv.light * lv.light;
              for (const f of s.foes) { if (f.air || !(FD[f.k].res || {}).sun) continue; const dx = f.x - t.x, dy = f.y - t.y; if (dx * dx + dy * dy < r2) this.hurt(f, lv.sun * DT, 'sun', t.id); }
            }
            break;
          case 'fire': {
            const r2 = lv.range * lv.range;
            let any = 0;
            for (const f of s.foes) {
              if (f.air) continue;
              const dx = f.x - t.x, dy = f.y - t.y;
              if (dx * dx + dy * dy < r2) { this.hurt(f, lv.dps * DT, 'fire', t.id); any = 1; if (lv.burn) { f.burn = lv.burn; f.burnDps = lv.dps; } }
            }
            t.act = any;
            break;
          }
          case 'bell': {
            t.cd -= DT * k;
            if (t.cd > 0) break;
            const r2 = lv.range * lv.range;
            let any = false;
            for (const f of s.foes) { if (f.air) continue; const dx = f.x - t.x, dy = f.y - t.y; if (dx * dx + dy * dy < r2) { any = true; break; } }
            if (!any) { t.cd = 0; break; }
            for (const f of s.foes.slice()) {
              if (f.air || f.hp <= 0) continue;
              const dx = f.x - t.x, dy = f.y - t.y;
              if (dx * dx + dy * dy >= r2) continue;
              f.stun = Math.max(f.stun, lv.stun * (FD[f.k].stun || 1));
              if (lv.push && !FD[f.k].boss) { f.d = Math.max(0, f.d - lv.push); this.place(f); }
              this.hurt(f, lv.dmg, 'sound', t.id);
            }
            t.cd = lv.every; t.act = 0.6;
            this.emit({ e: 'ring', id: t.id, x: t.x, y: t.y, r: lv.range, lv: t.lv });
            break;
          }
          case 'snow': case 'smithy': case 'rocket': {
            t.cd -= DT * k;
            if (t.cd > 0) break;
            const f = this.pick(t, lv, D.air);
            if (!f) { t.cd = 0; break; }
            t.cd = 1 / lv.rate;
            t.act = 0.25; t.aim = f.x < t.x ? -1 : 1;
            if (t.type === 'snow') {
              this.shoot('snow', t, f, lv.dmg, 'snow', 9, 0, 0);
              if (lv.twin) { const g = this.pick(t, lv, true, f); this.shoot('snow', t, g || f, lv.dmg, 'snow', 9, 0, 0, 1); }
            } else if (t.type === 'smithy') {
              this.shoot('shoe', t, f, lv.dmg, 'steel', 6.5, 0, lv.bounce || 0);
            } else {
              const n = lv.volley || 1;
              let prev = null;
              for (let q = 0; q < n; q++) { const g = q === 0 ? f : this.pick(t, lv, true, prev) || f; this.shoot('rocket', t, g, lv.dmg, 'boom', 7, lv.splash, 0, q); prev = g; }
            }
            break;
          }
          default: break;
        }
      }
    }
    shoot(kind, t, f, dmg, dk, spd, splash, bounce, n) {
      const s = this.s;
      const x = t.x + (kind === 'snow' && n ? 0.18 : 0), y = t.y - 0.45;
      s.shots.push({ id: s.nid++, k: kind, x, y, x0: x, y0: y, tid: f.id, tx: f.x, ty: f.y, spd, dmg, dk, splash: splash || 0, bounce: bounce || 0, src: t.id, air: f.air ? 1 : 0, age: 0 });
      this.emit({ e: 'shoot', k: kind, x: t.x, y: t.y, id: t.id });
    }
    runShots() {
      const s = this.s;
      for (let i = s.shots.length - 1; i >= 0; i--) {
        const b = s.shots[i];
        const f = this.foe(b.tid);
        if (f && f.hp > 0) { b.tx = f.x; b.ty = f.y - (f.air ? 0.5 : 0.15); }
        b.age += DT;
        const dx = b.tx - b.x, dy = b.ty - b.y, q = Math.sqrt(dx * dx + dy * dy), st = b.spd * DT;
        if (q > st && b.age < 3) { b.x += (dx / q) * st; b.y += (dy / q) * st; continue; }
        s.shots.splice(i, 1);
        b.x = b.tx; b.y = b.ty;
        if (b.k === 'rocket') {
          const r2 = b.splash * b.splash;
          for (const g of s.foes.slice()) { const ex = g.x - b.x, ey = g.y - (g.air ? 0.5 : 0) - b.y; if (ex * ex + ey * ey < r2) this.hurt(g, b.dmg, 'boom', b.src); }
          s.flashes.push({ x: b.x, y: b.y, r: 1.5, t: 0.7, k: 'boom' });
          this.emit({ e: 'boom', x: b.x, y: b.y });
          continue;
        }
        if (!f || f.hp <= 0) { this.emit({ e: 'miss', k: b.k, x: b.x, y: b.y }); continue; }
        this.hurt(f, b.dmg, b.dk, b.src);
        this.emit({ e: 'hit', k: b.k, x: b.x, y: b.y, kill: f.hp <= 0 });
        if (b.bounce) {
          let best = null, bd = 1.8 * 1.8;
          for (const g of s.foes) { if (g === f || g.hp <= 0 || g.air || !g.lit) continue; const ex = g.x - f.x, ey = g.y - f.y, qq = ex * ex + ey * ey; if (qq < bd) { bd = qq; best = g; } }
          if (best) s.shots.push({ id: s.nid++, k: 'shoe', x: b.x, y: b.y, x0: b.x, y0: b.y, tid: best.id, tx: best.x, ty: best.y, spd: b.spd, dmg: b.dmg * b.bounce, dk: b.dk, splash: 0, bounce: 0, src: b.src, air: 0, age: 0 });
        }
      }
    }
    heroDown(p) {
      const h = this.s.heroes[p];
      h.hp = 0; h.dead = G.HERO.respawn;
      this.emit({ e: 'down', p, x: h.x, y: h.y });
    }
    runHeroes() {
      const s = this.s, H = G.HERO;
      for (let p = 0; p < s.heroes.length; p++) {
        const h = s.heroes[p];
        if (h.dead > 0) {
          h.dead -= DT;
          if (h.dead <= 0) { h.dead = 0; h.x = h.tx = this.M.stab.x - 1.6; h.y = h.ty = this.M.stab.y - 0.6; h.hp = h.hpMax; this.emit({ e: 'up_hero', p }); }
          continue;
        }
        const dx = h.tx - h.x, dy = h.ty - h.y, q = Math.sqrt(dx * dx + dy * dy);
        if (q > 0.02) { const st = Math.min(q, H.speed * DT); h.x += (dx / q) * st; h.y += (dy / q) * st; h.walk += st; if (Math.abs(dx) > 0.01) h.face = dx < 0 ? -1 : 1; }
        // throw at the nearest creature in sight
        if (h.cd > 0) h.cd -= DT;
        let near = false;
        if (h.cd <= 0) {
          let best = null, bd = H.range * H.range;
          for (const f of s.foes) {
            if (f.hp <= 0 || !f.lit) continue;
            const ex = f.x - h.x, ey = f.y - h.y, qq = ex * ex + ey * ey;
            if (qq < bd) { bd = qq; best = f; }
          }
          if (best) {
            h.cd = 1 / H.rate;
            h.face = best.x < h.x ? -1 : 1;
            s.shots.push({ id: s.nid++, k: 'hero', x: h.x, y: h.y - 0.4, x0: h.x, y0: h.y - 0.4, tid: best.id, tx: best.x, ty: best.y, spd: 9, dmg: H.dmg + H.lvDmg * h.lv, dk: 'snow', splash: 0, bounce: 0, src: 'h' + p, air: best.air ? 1 : 0, age: 0 });
            this.emit({ e: 'shoot', k: 'hero', x: h.x, y: h.y, p });
          }
        }
        for (const f of s.foes) { const ex = f.x - h.x, ey = f.y - h.y; if (ex * ex + ey * ey < 2.6) { near = true; break; } }
        h.calm = near ? 0 : h.calm + DT;
        if (h.calm > 2 && h.hp < h.hpMax) h.hp = Math.min(h.hpMax, h.hp + H.regen * DT);
      }
    }

    // ---------- copying ----------
    snap() { return JSON.parse(JSON.stringify(this.s)); }
    load(st) { this.s = JSON.parse(JSON.stringify(st)); this.ev = []; }
    hash() { return h32(JSON.stringify(this.s)); }
    // how the night went: 0..3 stars
    stars() { const s = this.s; if (s.over !== 'win') return 0; const lost = s.cookiesMax - s.cookies; return lost <= s.cookiesMax * 0.1 ? 3 : lost <= s.cookiesMax * 0.5 ? 2 : 1; }
  }
  G.Sim = Sim;
})();
