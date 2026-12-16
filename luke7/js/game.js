'use strict';
/* GAME — a battle being played. G.Match ties together the battle (sim.js), the picture (view.js), the CPU players
   (ai.js: they think a slice per frame, turn, raise the arm and pull visibly before they throw), the sounds and
   effects of everything that happens, and the hands of the players: drag anywhere and pull back like a slingshot
   (the dotted arc shows the flight without the wind), hold the arrows to walk, tap the jump button (hold it for a
   high back flip), pick what to throw; two fingers pan and pinch-zoom. Keyboard: arrows walk and aim, Space held
   charges, Enter/Backspace jump, Tab/Q/E or 1-8 pick, O overview, Esc pause. Gamepad: left stick walks, right
   stick aims, RT charges, A/B jump, LB/RB pick, Y overview, Start pause.
   The play scene draws the HUD on top: the wind, the clock, the teams' strength, the turn banners, the weapon
   picker, the pause menu and the result. The title screen runs a Match too, CPU against CPU, as its backdrop. */
(function () {
  const G = window.G, UI = G.ui, HH = G.CHH, TAU = Math.PI * 2;
  const say = G.say;
  const elevOf = (a) => Math.atan2(-Math.sin(a), Math.abs(Math.cos(a)));
  const angOf = (face, e) => (face > 0 ? -e : -Math.PI + e);
  G.elevOf = elevOf; G.angOf = angOf;

  const WORDS = {
    snowball: [['SPLAT!', 'SPLAT!'], ['PLOFF!', 'PLOP!'], ['SMASK!', 'SMACK!']],
    iceball: [['KLONK!', 'CLONK!']], cone: [['PANG!', 'BANG!']], rocket: [['KABOOM!', 'KABOOM!']], bauble: [['KLIRR!', 'CLINK!']],
    gold: [['GULL!', 'GOLD!']], avalanche: [['RUMMEL!', 'RUMBLE!']],
  };

  // ======================================================================================
  function Match(o) {
    this.o = o;
    this.demo = !!o.demo;
    this.b = o.save ? G.Battle.restore(o.save) : new G.Battle(o.cfg);
    G.fx.reset();
    this.view = new G.View(this.b);
    this.t = 0;
    this.rng = G.RNG((this.b.seed ^ 0x2545f491) >>> 0);
    this.sel = {};
    this.ai = null;
    this.banner = null;
    this.focusPt = null;
    this.power = 0; this.charging = false;
    this.aim = null;         // a slingshot drag in progress
    this.walkBtn = 0;
    this.drillT = 0; this.fuseT = 0; this.warnS = -1;
    this.humans = this.b.teams.filter((tm) => tm.ctrl === 'human').length;
    this.stormShown = false;
    this.overT = -1;
    for (const c of this.b.chars) { c.elev = 0.72; }
    // on several devices (netgame.js): the battle runs in step with the host's
    this.net = o.net && G.Lock ? new G.Lock(this, o.net) : null;
    this.sentWalk = 0; this.sentTurn = -1; this.thrownTurn = -1; this.remote = null;
    this.drain();
    this.view.snapToTarget();
  }
  G.Match = Match;
  const M = Match.prototype;

  M.isHumanTurn = function () { const b = this.b; return !this.demo && !b.over && b.team() && b.team().ctrl === 'human'; };
  // a side played on this device (on several devices: this player's own side)
  M.mine = function (ti) { const tm = this.b.teams[ti]; return !this.demo && !!tm && (this.net ? this.net.mine(ti) : tm.ctrl === 'human'); };
  M.myTurn = function () { const b = this.b; return !b.over && !!b.team() && this.mine(b.team().i); };
  M.canAct = function () {
    const b = this.b;
    if (this.net) return this.myTurn() && b.phase === 'act' && b.cur && !b.cur.dead && this.thrownTurn !== b.turn && !(this.net.N && this.net.N.awayNow);
    return this.isHumanTurn() && b.phase === 'act' && b.cur && !b.cur.dead;
  };
  // the CPU plays this side here (on several devices only the host thinks, also for a player who is away or gone)
  M.aiTeam = function (tm) { if (this.net) return this.net.aiPlays(tm.i); return tm.ctrl === 'cpu'; };
  // a command from this device's hands (on several devices it goes to the host, and comes back at a step)
  M.cmd = function (c) {
    c.turn = this.b.turn;
    if (this.net) return this.net.cmd(c);
    return this.b.cmd(c);
  };
  M.aiCmd = function (c) { if (this.net) { c.src = 'cpu'; return this.cmd(c); } return this.b.cmd(c); };
  M.setWalk = function (d) {
    if (!this.net) { this.b.walk(d); return; }
    if (d === this.sentWalk && this.sentTurn === this.b.turn) return;
    this.sentWalk = d; this.sentTurn = this.b.turn;
    this.cmd({ k: 'walk', d });
  };
  M.jumpCmd = function (back) { const c = this.b.cur; if (c && this.canAct()) this.cmd({ k: 'jump', b: !!back, f: c.face }); };
  // where another device's player points (or the host's CPU player): only shown
  M.remoteAim = function (a) { a.at = G.time; this.remote = a; };
  M.afterSnap = function () { this.ai = null; this.aim = null; this.charging = false; this.power = 0; this.remote = null; this.view.release(); };
  M.weapon = function (ti) {
    const b = this.b, tm = b.teams[ti == null ? b.team().i : ti];
    let id = this.sel[tm.i] || 'snowball';
    if (!tm.ammo[id]) id = 'snowball';
    return id;
  };
  M.setWeapon = function (id) {
    const tm = this.b.team();
    if (!tm || !tm.ammo[id]) return false;
    this.sel[tm.i] = id;
    return true;
  };
  // the weapons a team can see in the picker: the gold one only once found
  M.arsenal = function (ti) {
    const tm = this.b.teams[ti];
    return G.WEAPONS.filter((w) => !w.secret || tm.ammo[w.id] > 0 || (G.store.get('gold', false) && w.id === 'gold'));
  };
  M.cycleWeapon = function (d) {
    const tm = this.b.team(), list = this.arsenal(tm.i).filter((w) => tm.ammo[w.id]);
    if (!list.length) return;
    let i = list.findIndex((w) => w.id === this.weapon());
    i = (i + d + list.length) % list.length;
    this.sel[tm.i] = list[i].id;
    G.audio.sfx('pick');
  };

  // the dotted arc: the flight as it would go without wind
  M.guide = function (id, angle, power) {
    const b = this.b, c = b.cur, W = G.WP[id];
    if (!c || G.settings.guide === 'off') return null;
    const face = Math.cos(angle) < 0 ? -1 : 1;
    const sp = W.speed * (W.thrust ? 0.35 + 0.65 * power : power);
    const p = { k: id, x: c.x + face * 5, y: c.y - HH + 7, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp, t: 0, owner: c.id, drilled: 0, mode: null, R: 7, dir: face };
    const pts = [p.x, p.y];
    const maxT = G.settings.guide === 'short' ? 0.42 : 5, dt = 1 / 60;
    for (let i = 1; i < maxT / dt; i++) {
      const r = G.projStep(p, b.T, 0, dt, b.chars);
      if (p.path) p.path.length = 0;
      if (r) { pts.push(r.x, r.y); break; }
      if (i % 3 === 0) pts.push(p.x, p.y);
      if (p.y < -1500) break;
    }
    return pts;
  };

  M.doThrow = function (angle, power) {
    const b = this.b, c = b.cur, id = this.weapon();
    if (this.net) {
      if (!this.canAct()) return false;
      this.cmd({ k: 'throw', w: id, a: angle, p: G.clamp(power, 0.05, 1) });
      this.thrownTurn = b.turn;
      c.face = Math.cos(angle) < 0 ? -1 : 1;
    } else if (!b.throwIt(id, angle, power)) return false;
    c.elev = elevOf(angle);
    this.aim = null; this.charging = false; this.power = 0;
    G.vibrate(12);
    return true;
  };

  // ---------- what happened: sounds, effects, words, the camera ----------
  M.pan = function (x) { return G.clamp((this.view.sx(x) / G.W) * 2 - 1, -1, 1) * 0.75; };
  M.near = function (x, y) { return this.view.inView(x, y, -120) ? 1 : 0.45; };
  M.sfx = function (name, x, y, o) { if (this.demo) return; o = o || {}; o.pan = x == null ? 0 : this.pan(x); if (x != null) o.k = (o.k == null ? 1 : o.k) * this.near(x, y); G.audio.sfx(name, o); };
  M.voice = function (kind, ch, k) {
    if (this.demo || !ch) return;
    const F = G.FACTIONS[this.b.teams[ch.team].faction];
    G.audio.voice(kind, F.voice, this.pan(ch.x), (k == null ? 1 : k) * this.near(ch.x, ch.y));
  };
  M.word = function (x, y, ws, col, size, life) {
    const w = Array.isArray(ws[0]) ? ws[Math.floor(Math.random() * ws.length)] : ws;
    G.fx.word(x, y, say(w[0], w[1]), col, size, life);
  };
  M.drain = function () {
    const ev = this.b.events;
    while (ev.length) this.handle(ev.shift());
  };
  M.handle = function (e) {
    const b = this.b, ch = e.ch != null && e.ch >= 0 ? b.chars[e.ch] : null;
    const tc = ch ? G.COLORS[b.teams[ch.team].color] : null;
    switch (e.e) {
      case 'turn': {
        const tm = b.teams[e.team];
        this.ai = null; this.aim = null; this.charging = false; this.power = 0; this.walkBtn = 0; this.warnS = -1;
        this.focusPt = null; this.remote = null;
        if (!this.demo) {
          const human = this.mine(tm.i);
          const col = G.COLORS[tm.color];
          let text = tm.name, sub = ch ? ch.name : '';
          if (human && (this.humans === 1 || this.net)) { text = say('DIN TUR', 'YOUR TURN'); sub = ch ? ch.name : ''; }
          else if (human) sub = (ch ? ch.name + '  ·  ' : '') + say('DIN TUR', 'YOUR TURN');
          else if (this.net && this.net.away(tm.i)) sub = (ch ? ch.name + '  ·  ' : '') + say('CPU SPILLER FOR DEM', 'THE CPU PLAYS FOR THEM');
          this.banner = { text, sub, col: col.c, light: col.l, t: 0, d: 1.7 };
          G.audio.sfx(human ? 'myturn' : 'turn');
          if (human) G.vibrate(20);
          if (e.storm && !this.stormShown) {
            this.stormShown = true;
            this.banner2 = { text: say('SNØSTORM!', 'BLIZZARD!'), sub: say('Det snør over hele slagmarken, og sjøen stiger', 'Snow falls everywhere, and the sea is rising'), col: '#bfe0ff', t: 0, d: 3 };
            G.audio.sfx('storm');
          }
          this.saveGame();
        }
        if (ch && this.view) { this.view.release(); }
        break;
      }
      case 'throw': {
        this.voice('hey', ch, 0.8);
        this.sfx(e.k === 'rocket' ? 'launch' : 'throw', e.x, e.y, { k: 0.5 + e.power * 0.6 });
        break;
      }
      case 'boom': {
        const kind = e.k, big = kind === 'cone' || kind === 'rocket' || kind === 'gold';
        G.fx.spray(e.x, e.y, e.samples, big ? 260 : kind === 'shard' ? 110 : 170);
        G.fx.ring(e.x, e.y, e.r * 1.1, big ? 'rgba(255,220,170,0.85)' : 'rgba(255,255,255,0.8)');
        G.fx.puff(e.x, e.y, big ? 14 : kind === 'shard' ? 2 : 7, 'rgba(240,246,255,0.75)', big ? 90 : 60, big ? 5 : 3.5);
        if (big) G.fx.sparks(e.x, e.y, kind === 'gold' ? 44 : 18, kind === 'gold' ? ['#ffe58a', '#fff6d0', '#ffc24a'] : ['#ffd27a', '#ff8a3a', '#fff1c4'], kind === 'gold' ? 260 : 200, 0.9);
        if (kind === 'bauble') G.fx.sparks(e.x, e.y, 16, ['#e8483c', '#ffd34a', '#3cc05e', '#a9cbff'], 160, 0.8);
        G.fx.kick(big ? 7 : kind === 'shard' ? 0.5 : kind === 'avalanche' ? 1 : 2.5);
        if (big) G.fx.flash = Math.max(G.fx.flash, kind === 'gold' ? 0.7 : 0.25);
        const snd = { snowball: 'splat', shard: 'splat', iceball: 'ice', bauble: 'glass', cone: 'boom', rocket: 'boom', gold: 'boom' }[kind];
        if (snd) this.sfx(snd, e.x, e.y, { k: kind === 'shard' ? 0.35 : 1 });
        if (kind === 'gold') this.sfx('gold', e.x, e.y);
        if (WORDS[kind] && kind !== 'avalanche') this.word(e.x, e.y - e.r - 6, WORDS[kind], big ? '#ffe2a0' : '#ffffff', big ? 1.4 : 1);
        this.focusPt = { x: e.x, y: e.y };
        if (big) G.vibrate(30);
        break;
      }
      case 'hurt': {
        if (!ch) break;
        G.fx.word(ch.x, ch.y - HH - 12, '-' + e.dmg, tc.l, e.dmg >= 30 ? 1.2 : 0.9, 1.6);
        if (e.why !== 'frost') this.voice('ouch', ch, Math.min(1, 0.5 + e.dmg / 40));
        break;
      }
      case 'ko': {
        if (!ch) break;
        G.fx.puff(ch.x, ch.y - 10, 12, 'rgba(240,246,255,0.85)', 70, 4);
        G.fx.word(ch.x, ch.y - HH - 22, ch.name + ' ' + say('ER UTE!', 'IS OUT!'), tc.l, 1, 2.2);
        this.voice('noo', ch, 0.9);
        this.sfx('ko', ch.x, ch.y);
        this.focusPt = { x: ch.x, y: ch.y - 20 };
        break;
      }
      case 'drown': {
        G.fx.splash(e.x, b.T.water, true);
        this.word(e.x, b.T.water - 40, ['PLASK!', 'SPLASH!'], '#bfe0ff', 1.3, 1.8);
        if (ch) { this.voice('noo', ch, 0.9); G.fx.word(e.x, b.T.water - 62, ch.name + ' ' + say('BADER', 'TAKES A SWIM'), tc.l, 0.9, 2.2); }
        this.sfx('splash', e.x, e.y, { big: true });
        this.focusPt = { x: e.x, y: b.T.water - 60 };
        break;
      }
      case 'outside': {
        this.word(G.clamp(e.x, 40, b.T.w - 40), e.y - 30, ['BORTE!', 'GONE!'], '#ffffff', 1.2, 1.8);
        if (ch) this.voice('noo', ch, 0.6);
        break;
      }
      case 'splash': G.fx.splash(e.x, b.T.water, e.big); this.sfx('splash', e.x, e.y, { big: e.big }); this.focusPt = { x: e.x, y: b.T.water - 40 }; break;
      case 'bounce': this.sfx('bounce', e.x, e.y, { k: Math.min(1, e.v / 300) }); G.fx.puff(e.x, e.y, 2, 'rgba(240,246,255,0.7)', 30, 2); break;
      case 'rollstart': this.sfx('roll', e.x, e.y); break;
      case 'drill': if (this.t - this.drillT > 0.05) { this.drillT = this.t; this.sfx('drill', e.x, e.y); G.fx.sparks(e.x, e.y, 2, ['#e0f4ff', '#ffffff'], 60, 0.4); } break;
      case 'moon': {
        G.fx.flash = 0.9;
        this.focusPt = { x: G.MOON.x, y: G.MOON.y };
        G.fx.sparks(e.x, e.y, 40, ['#fff6c8', '#ffe58a', '#ffffff'], 260, 1.4);
        const tm = e.team != null ? b.teams[e.team] : null;
        this.banner2 = { text: say('MÅNETREFF!', 'YOU HIT THE MOON!'), sub: '', col: '#ffe58a', t: 0, d: 3.6 };
        if (this.net && tm) {
          // on several devices the gift is a command from the host (every battle must get it at the same step)
          this.net.gift(tm.i);
          if (!this.mine(tm.i)) { this.banner2.text = say('MÅNETREFF!', 'MOON HIT!'); this.banner2.sub = tm.name + ' ' + say('traff månen!', 'hit the moon!'); }
        }
        if (!this.demo && tm && this.mine(tm.i)) {
          const had = G.store.get('gold', false);
          G.store.set('gold', true);
          if (!had) { this.banner2.sub = say('Du fant GULLBALLEN. Den er med i hver kamp fra nå av.', 'You found the GOLDEN BALL. It comes with you to every battle now.'); if (!this.net && !(tm.ammo.gold > 0)) tm.ammo.gold = 1; }
          else this.banner2.sub = say('Det er nesten ikke mulig. Men du gjorde det igjen.', 'That is almost impossible. But you did it again.');
        }
        G.audio.sfx('moon');
        break;
      }
      case 'build': G.fx.puff(e.x, e.y - 20, 12, 'rgba(240,246,255,0.8)', 60, 4); this.sfx('build', e.x, e.y); this.focusPt = { x: e.x, y: e.y - 20 }; break;
      case 'avalanche': {
        G.fx.puff(e.x, e.y, 22, 'rgba(240,246,255,0.85)', 120, 6); G.fx.kick(5);
        this.word(e.x, e.y - e.r - 10, WORDS.avalanche, '#ffffff', 1.3);
        this.sfx('avalanche', e.x, e.y); this.focusPt = { x: e.x, y: e.y }; G.vibrate(40);
        break;
      }
      case 'crate': {
        this.sfx('crate', e.x, 0, { k: 0.8 });
        break;
      }
      case 'crateland': this.sfx('thud', e.x, e.y, { k: 0.4 }); break;
      case 'cratepop': G.fx.sparks(e.x, e.y, 14, ['#e8483c', '#ffd34a', '#ffffff'], 150, 0.8); this.sfx('glass', e.x, e.y, { k: 0.5 }); break;
      case 'pickup': {
        const text = e.kind === 'heal' ? '+' + e.add : G.weaponName(e.w) + ' +1';
        G.fx.word(e.x, e.y - 26, text, e.kind === 'heal' ? '#a6efb8' : '#ffe39a', 1, 1.8);
        G.fx.sparks(e.x, e.y - 6, 14, ['#ffd34a', '#ffffff', '#e8483c'], 120, 0.8);
        this.sfx('pickup', e.x, e.y, { heal: e.kind === 'heal' });
        break;
      }
      case 'buried': if (ch) { this.word(ch.x, ch.y - HH - 16, ['BEGRAVD!', 'BURIED!'], '#bfe0ff', 1); this.sfx('bury', ch.x, ch.y); } break;
      case 'dig': if (ch) { G.fx.spray(ch.x, ch.y - 12, e.samples, 120); this.word(ch.x, ch.y - HH - 14, ['BRRR!', 'BRRR!'], '#bfe0ff', 1); this.sfx('build', ch.x, ch.y); } break;
      case 'jump': if (ch) { this.voice('hup', ch, 0.6); this.sfx('step', ch.x, ch.y); } break;
      case 'land': if (ch) { if (e.v > 345) { this.sfx('thud', ch.x, ch.y, { k: 1 }); G.fx.puff(ch.x, ch.y, 6, 'rgba(240,246,255,0.8)', 50, 3); } else if (e.v > 120) this.sfx('step', ch.x, ch.y); } break;
      case 'thump': this.sfx('thud', e.x, e.y); break;
      case 'timeout': if (!this.demo) { G.fx.word(b.cur ? b.cur.x : e.x || 0, b.cur ? b.cur.y - HH - 30 : 200, say('TIDEN ER UTE', 'TIME IS UP'), '#ffd0c8', 1.1, 1.6); G.audio.sfx('timeout'); } break;
      case 'skip': if (b.cur) G.fx.word(b.cur.x, b.cur.y - HH - 26, say('STÅR OVER', 'PASSES'), '#ffffff', 1); break;
      case 'over': {
        this.overT = this.t;
        if (this.demo) break;
        const w = e.winner >= 0 ? b.teams[e.winner] : null;
        if (this.net) { G.audio.sfx(w && this.mine(w.i) ? 'win' : 'lose'); if (w) for (const c of w.chars) if (!c.dead) setTimeout(() => this.voice('yay', c, 0.7), 200 + Math.random() * 500); break; }
        G.store.del('battle');
        const humanWon = w && w.ctrl === 'human';
        const anyHuman = b.teams.some((tm) => tm.ctrl === 'human');
        G.audio.sfx(humanWon || (!anyHuman && w) || (w && this.humans > 1) ? 'win' : 'lose');
        if (w) for (const c of w.chars) if (!c.dead) setTimeout(() => this.voice('yay', c, 0.7), 200 + Math.random() * 500);
        break;
      }
      default: break;
    }
  };
  M.saveGame = function () {
    const o = this.o;
    if (this.demo || !this.humans || this.b.over || o.mode === 'demo' || this.net) return;
    try { G.store.set('battle', { mode: o.mode, camp: o.camp, s: this.b.save() }); } catch (e) { G.log('save failed ' + e.message); }
  };

  // ---------- the CPU players ----------
  M.aiUpdate = function (dt) {
    const b = this.b, c = b.cur, tm = b.team();
    if (this.net && !this.net.host) return;
    if (b.phase !== 'act' || !c || !tm || !this.aiTeam(tm)) { if (this.ai) this.aiCmd({ k: 'walk', d: 0 }); this.ai = null; return; }
    let A = this.ai;
    if (!A || A.c !== c || A.turn !== b.turn) A = this.ai = { c, turn: b.turn, st: 'think', t: 0, gen: G.AI.planner(b, c, tm.level, this.rng), plan: null, walked: false };
    A.t += dt;
    if (A.st === 'think') {
      const t0 = performance.now();
      while (!A.plan && performance.now() - t0 < 6) { const r = A.gen.next(); if (r.done) A.plan = r.value; }
      if (A.plan && A.t > 0.55) {
        if (A.plan.score <= 0 && tm.level >= 1 && !A.walked && b.timer > 12) {
          A.walked = true;
          const x = G.AI.scout(b, c, tm.level, this.rng);
          if (x != null) { A.st = 'walk'; A.tx = x; A.wt = 0; A.lx = c.x; A.still = 0; return; }
        }
        A.st = 'aim'; A.t = 0; A.e0 = c.elev; A.w = A.plan.w;
        this.sel[tm.i] = A.plan.w;
        if (A.plan.w !== 'snowball') G.audio && this.sfx('pick', c.x, c.y, { k: 0.6 });
      }
    } else if (A.st === 'walk') {
      A.wt += dt;
      const d = A.tx - c.x;
      if (Math.abs(c.x - A.lx) < 0.01) A.still += dt; else A.still = 0;
      A.lx = c.x;
      if (Math.abs(d) < 2 || A.wt > 3.5 || A.still > 0.4 || !c.ground && A.wt > 0.2 && c.air > 0.3) {
        this.aiWalk(0);
        A.st = 'think'; A.t = 0.2; A.plan = null; A.gen = G.AI.planner(b, c, tm.level, this.rng);
      } else this.aiWalk(Math.sign(d));
    } else if (A.st === 'aim') {
      const pa = A.plan.angle, pe = elevOf(pa);
      c.face = Math.cos(pa) < 0 ? -1 : 1;
      const k = Math.min(1, A.t / 0.65);
      c.elev = G.lerp(A.e0, pe, G.smooth(k));
      this.power = A.t < 0.65 ? 0 : Math.min(A.plan.power, ((A.t - 0.65) / 0.55) * A.plan.power);
      if (A.t >= 1.25) {
        if (this.net) this.aiCmd({ k: 'throw', w: tm.ammo[A.w] ? A.w : 'snowball', a: pa, p: A.plan.power });
        else if (!b.throwIt(A.w, pa, A.plan.power)) b.throwIt('snowball', pa, A.plan.power);
        c.elev = pe; this.power = 0; A.st = 'done';
      }
    }
  };
  // (walking on several devices: only when it changes)
  M.aiWalk = function (d) {
    if (!this.net) { this.b.walk(d); return; }
    const A = this.ai;
    if (A && A.wd === d) return;
    if (A) A.wd = d;
    this.aiCmd({ k: 'walk', d });
  };
  M.cpuAiming = function () { const A = this.ai; return A && (A.st === 'aim'); };

  // ---------- per frame ----------
  M.update = function (dt, ctl) {
    const b = this.b, v = this.view;
    this.t += dt;
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.d) this.banner = null; }
    if (this.banner2) { this.banner2.t += dt; if (this.banner2.t > this.banner2.d) this.banner2 = null; }
    // the hands of a human player
    if (this.canAct()) {
      const c = b.cur;
      const walk = ctl ? ctl.walk : 0;
      this.setWalk(this.aim || this.charging ? 0 : walk);
      if (ctl && ctl.aimV) c.elev = G.clamp(c.elev + ctl.aimV * 1.15 * dt, -1.35, 1.52);
      if (ctl && ctl.stick != null) { c.face = Math.cos(ctl.stick) < 0 ? -1 : 1; c.elev = G.clamp(elevOf(ctl.stick), -1.35, 1.52); }
      if (this.charging) this.power = Math.min(1, this.power + dt * 0.72);
      // the turn clock ticks in the last seconds
      if (b.cfg.turnTime && b.timer < 5.5) { const s = Math.ceil(b.timer); if (s !== this.warnS) { this.warnS = s; G.audio.sfx('warn'); } }
      if (this.net) { const A = this.aim; this.net.sendAim({ f: c.face, e: Math.round(c.elev * 1000) / 1000, p: Math.round((A ? (A.valid ? A.power : 0) : this.power) * 100) / 100, w: this.weapon(), d: A && A.valid ? 1 : 0 }); }
    } else if (!this.cpuAiming()) {
      this.charging = false; if (!this.ai) this.power = 0;
      if (this.net && this.sentWalk && b.team() && this.sentTurn === b.turn && this.myTurn()) this.setWalk(0);
    }
    if (this.net && this.cpuAiming() && b.cur) this.net.sendAim({ f: b.cur.face, e: Math.round(b.cur.elev * 1000) / 1000, p: Math.round(this.power * 100) / 100, w: this.weapon(), d: 0 });
    // another device's player aiming (only shown): the arm, the pull, what is in the hand
    const R = this.remote;
    if (this.net && R && b.cur && b.phase === 'act' && R.turn === b.turn && !this.canAct() && !this.cpuAiming()) {
      const c = b.cur;
      c.face = R.f < 0 ? -1 : 1;
      c.elev = G.damp(c.elev, G.clamp(+R.e || 0, -1.35, 1.52), 18, dt);
      if (G.WP[R.w] && b.team().ammo[R.w]) this.sel[b.team().i] = R.w;
    }
    this.aiUpdate(dt);
    if (this.net) this.net.step(dt); else b.update(dt);
    this.drain();
    if (this.net) this.net.checkEnd();
    // every human side is out (given up, or the others are still at it): the battle is over for the players
    else if (!this.demo && this.humans && !b.over && (b.phase === 'start' || b.phase === 'act') && !b.teams.some((tm) => tm.ctrl === 'human' && b.living(tm).length)) {
      const alive = b.aliveTeams().filter((tm) => tm.ctrl !== 'none');
      b.over = true; b.phase = 'over'; b.phaseT = 0; b.walk(0);
      b.winner = alive.length === 1 ? alive[0].i : -1;
      b.emit({ e: 'over', winner: b.winner });
      this.drain();
    }
    // the cone's fuse
    for (const p of b.proj) if (p.k === 'cone') {
      const left = G.WP.cone.fuse - p.t, gap = left > 1.2 ? 0.45 : left > 0.5 ? 0.22 : 0.1;
      if (this.t - this.fuseT > gap) { this.fuseT = this.t; this.sfx('fuse', p.x, p.y, { k: 0.8 }); }
    }
    // the camera
    if (!v.free || v.free <= 0) {
      const c = b.cur;
      if (b.phase === 'fly' && b.proj.length) {
        const p = b.proj[0];
        v.focus(p.x + (p.vx || 0) * 0.22, p.y + (p.vy || 0) * 0.18, 4.5, 0.5);
      } else if ((b.phase === 'settle' || b.phase === 'ko' || b.phase === 'over') && this.focusPt) {
        v.focus(this.focusPt.x, this.focusPt.y, 2.6, 0.5);
      } else if (c && !c.dead) v.focus(c.x, c.y - HH, b.phase === 'start' ? 2.4 : 3.5, 0.56);
    }
    v.update(dt);
    if (!this.demo) {
      let hiss = 0, rumble = 0;
      for (const p of b.proj) { if (p.k === 'rocket' && p.t < G.WP.rocket.burn) hiss = Math.max(hiss, this.near(p.x, p.y)); if (p.mode === 'roll') rumble = Math.max(rumble, Math.min(1, (p.R || 8) / 18) * this.near(p.x, p.y)); }
      G.audio.update({ wind: b.wind / 150, storm: b.storm(), hiss, rumble }, dt);
    }
  };

  // aim for the picture and the arc
  M.aimState = function () {
    const b = this.b, c = b.cur;
    if (!c || c.dead || b.over) return null;
    if (this.cpuAiming()) return { angle: angOf(c.face, c.elev), power: this.power, cpu: true };
    const R = this.remote;
    if (this.net && R && !this.canAct() && b.phase === 'act' && R.turn === b.turn && G.time - R.at < 1 && (R.p > 0 || R.d)) return { angle: angOf(c.face, c.elev), power: R.p, cpu: true };
    if (!this.canAct()) return null;
    if (this.aim) return this.aim.valid ? { angle: this.aim.angle, power: this.aim.power, drag: true } : null;
    const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
    if (kb || this.charging) return { angle: angOf(c.face, c.elev), power: this.power, kb: true };
    return null;
  };
  M.draw = function (ctx, dt, tags) {
    const st = this.aimState();
    let guide = null;
    if (st && !st.cpu && (st.drag || st.kb)) guide = this.guide(this.weapon(), st.angle, st.drag ? st.power : Math.max(this.power, 0.55));
    this.view.draw(ctx, dt, { aim: st ? st.angle : null, guide, tags, moving: this.b.input.walk !== 0 });
    return st;
  };

  // ======================================================================================
  // the play scene
  const S = (G.scenes.play = G.menuScene({}));
  S.enter = function (p) {
    this.p = p;
    this.state = 'play';
    this.picker = false; this.pinch = null; this.panPtr = null; this.jumpPtr = null; this.walkPtrs = new Map();
    this.pad = { aimDown: false };
    let o;
    if (p.save) o = { save: p.save.s, mode: p.save.mode, camp: p.save.camp };
    else o = { cfg: p.cfg, mode: p.mode || 'free', camp: p.camp, net: p.net };
    this.m = new Match(o);
    this.resultShown = false;
    this.netMsg = null;
    this.layout();
    this.m.view.padB = G.portrait ? 96 * G.u : 0;
    G.audio.music(true, 0.32);
    G.wakeLock.acquire();
  };
  S.exit = function () { G.wakeLock.release(); G.audio.quiet(); };
  S.onResize = function () { if (this.m) { this.m.view.resize(); this.m.view.padB = G.portrait ? 96 * G.u : 0; } this.layout(); };
  S.onHide = function () { if (this.state === 'play') this.pause(); };
  S.pause = function () {
    if (this.state !== 'play') return;
    this.state = 'pause'; this.picker = false; this.cancelAim();
    this.m.setWalk(0); this.m.charging = false;
    if (!this.m.net) G.audio.quiet();
    this.layout();
  };
  S.resume = function () { this.state = 'play'; this.layout(); };
  S.onBack = function () {
    if (this.picker) { this.picker = false; return; }
    if (this.state === 'play') this.pause();
    else if (this.state === 'pause') this.resume();
    else if (this.state === 'result') this.quit();
  };
  S.quit = function () {
    const m = this.m.o.mode, N = G.krig;
    if (m === 'net') {
      // the host takes everyone back to the room; a guest leaves it (a CPU player takes its side)
      if (N && N.host) N.toLobby();
      else { if (N) N.close(); G.setScene('net', {}); }
      return;
    }
    if (m === 'camp') G.setScene('camp', {}); else G.setScene('title', {});
  };

  // ---------- several devices: what the room tells the battle ----------
  S.onNet = function (id, msg) { if (this.m && this.m.net) this.m.net.msg(id, msg); };
  S.netNote = function (text, col) { this.netMsg = { text, col: col || '#ffd0a0', t: 0, d: 3.2 }; };
  // (host) a guest's link went down / came back / it left
  S.onNetAway = function (seat) {
    const L = this.m.net;
    if (!L) return;
    if (seat < 0) { this.netNote(say('Mistet nettet – kobler til igjen …', 'Lost the network – reconnecting …'), '#ffb0a0'); return; }
    const ti = L.seatAway(seat, true);
    if (ti >= 0) this.netNote(this.m.b.teams[ti].name + ' ' + say('mistet nettet · CPU spiller så lenge', 'lost the network · the CPU plays meanwhile'));
  };
  S.onNetBack = function (seat, id) {
    const L = this.m.net;
    if (!L) return;
    const ti = L.seatAway(seat, false);
    L.welcome(id);
    if (ti >= 0) this.netNote(this.m.b.teams[ti].name + ' ' + say('er tilbake', 'is back'), '#a6efb8');
  };
  S.onNetHostBack = function () { this.netNote(say('Tilbake på nett', 'Back online'), '#a6efb8'); };
  S.onNetLeave = function (seat) {
    const L = this.m.net;
    if (!L) return;
    const ti = L.seatLeft(seat);
    if (ti >= 0) this.netNote(this.m.b.teams[ti].name + ' ' + say('gikk · CPU spiller videre', 'left · the CPU plays on'));
  };
  S.onNetLost = function (why) { G.setScene('net', { msg: (why === 'bye' ? G.NET_WHY.bye : G.NET_WHY.lost)() }); };
  S.onNetLobby = function () {};

  S.layout = function () {
    const u = G.u, W = G.W, H = G.H, sf = G.safe;
    const s = Math.round(Math.min(64 * u, H * 0.13, W * 0.15)), m = 12 * u, r = 44 * u;
    this.hud = {
      pause: { x: sf.l + m, y: sf.t + m, w: r, h: r, icon: 'pause', round: true },
      eye: { x: sf.l + m + r + 8 * u, y: sf.t + m, w: r, h: r, icon: 'eye', round: true },
      left: { x: sf.l + m, y: H - sf.b - m - s, w: s, h: s, icon: 'left', round: true },
      right: { x: sf.l + m + s + 12 * u, y: H - sf.b - m - s, w: s, h: s, icon: 'right', round: true },
      jump: { x: W - sf.r - m - s, y: H - sf.b - m - s, w: s, h: s, icon: 'jump', round: true },
      weapon: { x: W - sf.r - m - s - 12 * u - s * 1.3, y: H - sf.b - m - s, w: s * 1.3, h: s },
    };
    this.buttons = [];
    const it = (label, icon, action, primary) => ({ label, icon, action, primary });
    if (this.state === 'pause') {
      const m2 = this.m, human = (m2.net ? m2.canAct() : m2.isHumanTurn()) && m2.b.phase === 'act';
      const anyHuman = m2.b.teams.some((tm) => m2.mine(tm.i) && m2.b.living(tm).length);
      const net = m2.net, host = net && net.host;
      this.buttons = [it(say('FORTSETT', 'CONTINUE'), 'play', () => this.resume(), true)];
      if (human) this.buttons.push(it(say('STÅ OVER TUREN', 'PASS THE TURN'), 'skip', () => { this.resume(); m2.cmd({ k: 'skip' }); }));
      if (anyHuman && !m2.b.over) this.buttons.push(it(say('GI OPP', 'GIVE UP'), 'white', () => { this.resume(); this.surrender(); }));
      this.buttons.push(it(say('LYD', 'SOUND') + ': ' + (G.settings.sfx ? say('PÅ', 'ON') : say('AV', 'OFF')), 'sound', () => { const on = G.settings.sfx > 0; G.settings.sfx = on ? 0 : 8; G.settings.music = on ? 0 : 6; G.saveSettings(); G.audio.applyVolumes(); this.layout(); }));
      this.buttons.push(it(!net ? say('AVSLUTT', 'QUIT') : host ? say('AVSLUTT KAMPEN', 'END THE BATTLE') : say('FORLAT ROMMET', 'LEAVE THE ROOM'), 'back', () => this.quit()));
      const w = Math.min(320 * u, W - 40 * u), h = 50 * u, gap = 10 * u;
      let y = H / 2 - (this.buttons.length * (h + gap) - gap) / 2 + 24 * u;
      for (const b of this.buttons) { Object.assign(b, { x: W / 2 - w / 2, y, w, h }); y += h + gap; }
      this.focus = 0;
    } else if (this.state === 'result') {
      this.buttons = this.resultButtons();
    }
  };
  S.surrender = function () {
    const m = this.m, b = m.b, tm = b.team();
    let ti = tm && m.mine(tm.i) && b.living(tm).length ? tm.i : -1;
    if (ti < 0) { const h = b.teams.find((t) => m.mine(t.i) && b.living(t).length); if (h) ti = h.i; }
    if (ti >= 0) m.cmd({ k: 'give', ti });
  };

  // ---------- controls ----------
  S.cancelAim = function () { if (this.m) this.m.aim = null; };
  S.hudVisible = function () { return this.state === 'play' && this.m.canAct() && !this.m.aim; };
  S.touchUI = function () { const d = G.input.lastDevice; return d === 'touch' || d === 'mouse'; };
  S.onPointerDown = function (ptr) {
    G.maybeFullscreen();
    const u = G.u, m = this.m;
    if (this.state !== 'play') { this.menuDown(ptr); return; }
    if (this.picker) { ptr.picker = true; return; }
    const H = this.hud;
    if (UI.inRect(H.pause, ptr.x, ptr.y)) { ptr.hud = 'pause'; return; }
    if (UI.inRect(H.eye, ptr.x, ptr.y)) { ptr.hud = 'eye'; return; }
    if (m.canAct() && !m.aim && this.touchUI()) {
      for (const k of ['left', 'right', 'jump', 'weapon']) {
        const r = H[k];
        if (UI.inRect({ x: r.x - 6 * u, y: r.y - 6 * u, w: r.w + 12 * u, h: r.h + 12 * u }, ptr.x, ptr.y)) {
          ptr.hud = k;
          if (k === 'left' || k === 'right') { this.walkPtrs.set(ptr.id, k === 'left' ? -1 : 1); }
          if (k === 'jump') ptr.t0 = G.time;
          return;
        }
      }
    }
    // two fingers: pan and zoom
    const free = [...G.input.pointers.values()].filter((q) => !q.hud && !q.picker);
    if (free.length >= 2) {
      this.cancelAim(); this.panPtr = null;
      const a = free[0], b = free[1];
      this.pinch = { a, b, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    if (m.canAct()) { m.aim = { ptr, sx: ptr.x, sy: ptr.y, valid: false, angle: 0, power: 0 }; return; }
    this.panPtr = { ptr, x: ptr.x, y: ptr.y };
  };
  S.onPointerMove = function (ptr) {
    const m = this.m, u = G.u;
    if (this.state !== 'play') return;
    const P = this.pinch;
    if (P && (ptr === P.a || ptr === P.b)) {
      const d = Math.hypot(P.a.x - P.b.x, P.a.y - P.b.y) || 1, mx = (P.a.x + P.b.x) / 2, my = (P.a.y + P.b.y) / 2;
      m.view.pan(mx - P.mx, my - P.my);
      m.view.zoomAt(d / P.d, mx, my);
      P.d = d; P.mx = mx; P.my = my;
      return;
    }
    if (m.aim && m.aim.ptr === ptr) {
      const A = m.aim, dx = ptr.x - A.sx, dy = ptr.y - A.sy, pull = Math.hypot(dx, dy);
      const dead = 16 * u, full = 150 * u;
      A.valid = pull > dead;
      if (A.valid) {
        A.angle = Math.atan2(-dy, -dx);
        A.power = G.clamp((pull - dead) / (full - dead), 0.04, 1);
        const c = m.b.cur;
        if (c) { c.face = Math.cos(A.angle) < 0 ? -1 : 1; c.elev = elevOf(A.angle); }
      }
      return;
    }
    if (this.panPtr && this.panPtr.ptr === ptr) {
      m.view.pan(ptr.x - this.panPtr.x, ptr.y - this.panPtr.y);
      this.panPtr.x = ptr.x; this.panPtr.y = ptr.y;
    }
  };
  S.onPointerUp = function (ptr, cancel) {
    const m = this.m;
    this.walkPtrs.delete(ptr.id);
    if (this.state !== 'play') { this.menuUp(ptr, cancel); return; }
    if (ptr.picker) { if (!cancel) this.pickerTap(ptr.x, ptr.y); return; }
    if (this.pinch && (ptr === this.pinch.a || ptr === this.pinch.b)) { this.pinch = null; return; }
    if (ptr.hud) {
      const H = this.hud, r = H[ptr.hud];
      const inside = r && UI.inRect({ x: r.x - 14, y: r.y - 14, w: r.w + 28, h: r.h + 28 }, ptr.x, ptr.y);
      if (cancel || !inside) return;
      if (ptr.hud === 'pause') { G.audio.sfx('blip'); this.pause(); }
      else if (ptr.hud === 'eye') { G.audio.sfx('blip'); this.toggleOverview(); }
      else if (ptr.hud === 'weapon' && m.canAct()) { G.audio.sfx('blip'); this.picker = true; this.pickFocus = null; }
      else if (ptr.hud === 'jump' && m.canAct()) m.jumpCmd(G.time - (ptr.t0 || 0) > 0.28);
      return;
    }
    if (m.aim && m.aim.ptr === ptr) {
      const A = m.aim;
      m.aim = null;
      if (!cancel && A.valid && A.power > 0.05 && m.canAct()) m.doThrow(A.angle, A.power);
      return;
    }
    if (this.panPtr && this.panPtr.ptr === ptr) this.panPtr = null;
  };
  S.onWheel = function (dy) { if (this.state === 'play' && this.m) this.m.view.zoomAt(Math.exp(-dy * 0.0012), G.W / 2, G.H / 2); };
  S.toggleOverview = function () {
    const v = this.m.view;
    if (v.userZ && v.userZ <= v.zf * 1.02) { v.userZ = null; v.release(); } else { v.userZ = v.zf; v.free = 0; }
  };
  S.onKey = function (code, down) {
    const m = this.m;
    if (this.state !== 'play') {
      if (down && (code === 'Escape' || code === 'GpStart' || code === 'KeyP' || code === 'GpB') && this.state === 'pause') { this.resume(); return; }
      this.menuKey(code, down);
      return;
    }
    if (this.picker) {
      if (!down) return;
      const list = m.arsenal(m.b.team().i);
      let i = list.findIndex((w) => w.id === (this.pickFocus || m.weapon()));
      const cols = this.pickCols || 4;
      if (code === 'ArrowRight' || code === 'KeyD') i = (i + 1) % list.length;
      else if (code === 'ArrowLeft' || code === 'KeyA') i = (i - 1 + list.length) % list.length;
      else if (code === 'ArrowDown' || code === 'KeyS') i = Math.min(list.length - 1, i + cols);
      else if (code === 'ArrowUp' || code === 'KeyW') i = Math.max(0, i - cols);
      else if (code === 'Enter' || code === 'Space' || code === 'GpA') { if (m.setWeapon(list[i].id)) { G.audio.sfx('pick'); this.picker = false; } return; }
      else if (code === 'Escape' || code === 'GpB' || code === 'Tab' || code === 'GpY') { this.picker = false; return; }
      this.pickFocus = list[Math.max(0, i)].id; G.audio.sfx('blip');
      return;
    }
    if (down && (code === 'Escape' || code === 'KeyP' || code === 'GpStart')) { this.pause(); return; }
    if (down && (code === 'KeyO' || code === 'KeyV' || code === 'GpY')) { this.toggleOverview(); return; }
    if (!m.canAct()) return;
    if (code === 'Space' || code === 'GpRT') {
      if (down) { m.charging = true; m.power = 0; m.aim = null; }
      else if (m.charging) { m.charging = false; const c = m.b.cur; if (m.power > 0.03) m.doThrow(angOf(c.face, c.elev), Math.max(0.06, m.power)); else m.power = 0; }
      return;
    }
    if (!down) return;
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'GpA') m.jumpCmd(false);
    else if (code === 'Backspace' || code === 'GpB') m.jumpCmd(true);
    else if (code === 'Tab' || code === 'KeyE' || code === 'GpRB') m.cycleWeapon(1);
    else if (code === 'KeyQ' || code === 'GpLB') m.cycleWeapon(-1);
    else if (code === 'KeyW' && false) { /* reserved */ }
    else if (/^Digit[1-8]$/.test(code)) { const list = m.arsenal(m.b.team().i), w = list[+code.slice(5) - 1]; if (w && m.setWeapon(w.id)) G.audio.sfx('pick'); }
    else if (code === 'KeyX') { this.picker = true; this.pickFocus = null; }
  };
  S.controls = function () {
    const k = G.input.keys, pad = G.input.pad;
    let walk = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) walk -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) walk += 1;
    if (pad.active && Math.abs(pad.x) > 0.5) walk = Math.sign(pad.x);
    for (const d of this.walkPtrs.values()) walk = d;
    let aimV = 0;
    if (k.has('ArrowUp') || k.has('KeyW')) aimV += 1;
    if (k.has('ArrowDown') || k.has('KeyS')) aimV -= 1;
    let stick = null;
    if (pad.active && Math.hypot(pad.rx, pad.ry) > 0.55) stick = Math.atan2(pad.ry, pad.rx);
    if (pad.active && Math.abs(pad.y) > 0.6 && !walk) aimV = -Math.sign(pad.y);
    return { walk: G.clamp(walk, -1, 1), aimV, stick };
  };

  // ---------- update ----------
  S.update = function (dt) {
    const m = this.m;
    // (on several devices the battle never stops: the pause menu is only this device's)
    if (this.state === 'pause' && !m.net) { G.audio.update({ wind: 0 }, dt); return; }
    m.update(dt, this.state === 'play' && !this.picker ? this.controls() : null);
    if (this.netMsg) { this.netMsg.t += dt; if (this.netMsg.t > this.netMsg.d) this.netMsg = null; }
    if (this.picker && !m.canAct()) this.picker = false;
    if (m.b.over && m.overT >= 0 && m.t - m.overT > 2.2 && (this.state === 'play' || (m.net && this.state === 'pause'))) {
      this.state = 'result'; this.picker = false; this.resultT = 0; this.st0 = this.st1 = this.st2 = false;
      this.result = this.makeResult();
      this.layout();
    }
    if (this.state === 'result') this.resultT += dt;
  };

  // ---------- result ----------
  S.makeResult = function () {
    const b = this.m.b, o = this.m.o;
    const w = b.winner >= 0 ? b.teams[b.winner] : null;
    const r = { winner: w, stars: 0, camp: o.camp, practice: b.teams.some((tm) => tm.ctrl === 'none'), net: o.mode === 'net' };
    if (o.mode === 'camp' && G.CAMP) {
      const res = G.CAMP.finish(o.camp, b);
      r.stars = res.stars; r.best = res.best; r.next = res.next; r.won = res.won; r.note = res.note;
    }
    return r;
  };
  S.resultButtons = function () {
    const u = G.u, W = G.W, H = G.H, o = this.m.o, r = this.result || {};
    const it = (label, icon, action, primary) => ({ label, icon, action, primary });
    let list;
    if (o.mode === 'net') {
      // the host chooses what comes next for everyone; a guest can only leave
      const N = G.krig;
      if (N && N.host) list = [
        it(say('NY KAMP', 'NEW BATTLE'), 'restart', () => N.start(true), true),
        it(say('ROMMET', 'THE ROOM'), 'list', () => N.toLobby()),
        it(say('STENG', 'CLOSE'), 'back', () => { N.close(); G.setScene('title', {}); }),
      ];
      else list = [it(say('FORLAT ROMMET', 'LEAVE THE ROOM'), 'back', () => { if (N) N.close(); G.setScene('net', {}); })];
    } else if (o.mode === 'camp') {
      list = [];
      if (r.won && r.next != null) list.push(it(say('NESTE', 'NEXT'), 'continue', () => G.setScene('play', { cfg: G.CAMP.cfg(r.next), mode: 'camp', camp: r.next }), true));
      list.push(it(say('PRØV IGJEN', 'TRY AGAIN'), 'restart', () => G.setScene('play', { cfg: G.CAMP.cfg(o.camp), mode: 'camp', camp: o.camp }), !(r.won && r.next != null)));
      list.push(it(say('FELTTOGET', 'CAMPAIGN'), 'list', () => G.setScene('camp', {})));
    } else {
      list = [
        it(say('NY KAMP', 'NEW BATTLE'), 'restart', () => { const cfg = Object.assign({}, this.m.b.cfg, { map: null, seed: (Math.random() * 1e9) >>> 0 }); G.setScene('play', { cfg, mode: 'free' }); }, true),
        it(say('OPPSETT', 'SETUP'), 'list', () => G.setScene('setup', {})),
        it(say('MENY', 'MENU'), 'back', () => G.setScene('title', {})),
      ];
    }
    const n = list.length, gap = 10 * u, bh = 48 * u;
    const w = Math.min(n === 1 ? 260 * u : 200 * u, (Math.min(W - 30 * u, 680 * u) - gap * (n - 1)) / n);
    const x0 = W / 2 - (w * n + gap * (n - 1)) / 2, y = H - G.safe.b - 16 * u - bh;
    list.forEach((q, i) => Object.assign(q, { x: x0 + i * (w + gap), y, w, h: bh, mates: list }));
    return list;
  };

  // ---------- drawing ----------
  S.render = function (ctx) {
    const m = this.m, u = G.u, W = G.W, H = G.H, b = m.b;
    const st = m.draw(ctx, G.frameDt.length ? G.frameDt[G.frameDt.length - 1] / 1000 : 1 / 60, true);
    this.drawTop(ctx);
    if (this.state === 'play') {
      this.drawAim(ctx, st);
      this.drawBottom(ctx);
      this.drawBanners(ctx);
      this.drawNet(ctx);
      if (this.picker) this.drawPicker(ctx);
    } else if (this.state === 'pause') {
      UI.dim(ctx, 0.55);
      const top = this.buttons[0].y - 64 * u;
      UI.text(ctx, say('PAUSE', 'PAUSED'), W / 2, top, { size: 30 * u, weight: 900, align: 'center', spacing: 3 });
      const nm = G.Maps.name(b.map.theme);
      UI.text(ctx, nm + '  ·  ' + say('RUNDE ', 'ROUND ') + b.round, W / 2, top + 30 * u, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      // online: the battle goes on behind the menu; the room's notes take that line (a panel would cover the menu)
      if (m.net) {
        const q = this.netText() || { text: say('Kampen går videre for de andre', 'The battle goes on for the others'), col: '#a8b4e0', a: 1 };
        UI.text(ctx, q.text, W / 2, top + 52 * u, { size: UI.fitSize(ctx, q.text, 12 * u, W - 40 * u, 700), weight: 700, align: 'center', color: q.col, alpha: q.a });
      }
      this.drawButtons(ctx);
    } else if (this.state === 'result') this.drawResult(ctx);
  };
  S.drawTop = function (ctx) {
    const m = this.m, b = m.b, u = G.u, W = G.W, H = G.H, sf = G.safe;
    if (this.state === 'play') {
      UI.button(ctx, this.hud.pause, false, false);
      const v = m.view, on = v.userZ && v.userZ <= v.zf * 1.02;
      UI.button(ctx, Object.assign({}, this.hud.eye, { primary: on }), false, false);
    }
    // the wind and the clock
    const pw = Math.min(250 * u, W * 0.42), ph = 40 * u, px = W / 2 - pw / 2, py = sf.t + 10 * u;
    UI.panel(ctx, px, py, pw, ph, ph / 2, 0.6);
    const human = m.isHumanTurn() && (b.phase === 'act' || b.phase === 'start');
    const tm = b.team();
    const col = tm ? G.COLORS[tm.color] : G.COLORS[0];
    const cr = ph / 2 - 4 * u, cx = px + ph / 2, cy = py + ph / 2;
    if (b.cfg.turnTime && tm) {
      const left = b.phase === 'act' || b.phase === 'start' ? Math.ceil(b.timer) : '·';
      const warn = b.phase === 'act' && b.timer < 5.5;
      UI.fillRR(ctx, cx - cr, cy - cr, cr * 2, cr * 2, cr, warn && Math.sin(G.time * 12) > 0 ? '#c8202a' : col.d, col.c, 1.5);
      UI.text(ctx, String(left), cx, cy + 1, { size: 15 * u, weight: 900, align: 'center', shadow: false });
    } else if (tm) UI.fillRR(ctx, cx - cr * 0.6, cy - cr * 0.6, cr * 1.2, cr * 1.2, cr * 0.6, col.c, null, 0);
    // the wind bar: from the middle, out to the side the wind blows, with arrows
    const wx0 = px + ph + 4 * u, wx1 = px + pw - 14 * u, wm = (wx0 + wx1) / 2, wy = cy + 5 * u, half = (wx1 - wx0) / 2;
    UI.text(ctx, say('VIND', 'WIND'), wm, py + 11 * u, { size: 9.5 * u, weight: 800, align: 'center', color: '#a9b8e8', spacing: 2, shadow: false });
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(wx0, wy - 3 * u, wx1 - wx0, 6 * u);
    const wv = G.clamp(b.wind / 150, -1, 1), wl = Math.abs(wv) * half;
    if (wl > 0.5) {
      const g = ctx.createLinearGradient(wm, 0, wm + Math.sign(wv) * half, 0);
      g.addColorStop(0, '#8fc6ff'); g.addColorStop(1, b.storm() ? '#ffffff' : '#d8ecff');
      ctx.fillStyle = g; ctx.fillRect(Math.min(wm, wm + Math.sign(wv) * wl), wy - 3 * u, wl, 6 * u);
      // little moving chevrons
      const dir = Math.sign(wv), n = Math.max(1, Math.round(Math.abs(wv) * 4));
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < n; i++) {
        const f = ((G.time * (0.6 + Math.abs(wv)) + i / n) % 1);
        const x = wm + dir * f * wl;
        ctx.globalAlpha = Math.sin(f * Math.PI);
        ctx.beginPath(); ctx.moveTo(x + dir * 4 * u, wy); ctx.lineTo(x - dir * 1 * u, wy - 5 * u); ctx.lineTo(x - dir * 1 * u, wy + 5 * u); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(wm - 0.75, wy - 6 * u, 1.5, 12 * u);
    // the teams' strength, top right
    const teams = b.teams.filter((t) => t.ctrl !== 'none');
    const bw = Math.min(120 * u, (W - pw) / 2 - 30 * u), bh = 9 * u, gap = 15 * u;
    let by = sf.t + 14 * u;
    const bx = W - sf.r - 12 * u - bw;
    if (bw > 40 * u) for (const t of teams) {
      const max = t.chars.reduce((s, c) => s + c.maxHp, 0), now = t.chars.reduce((s, c) => s + Math.max(0, c.dead ? 0 : c.shown), 0);
      const tc = G.COLORS[t.color], cur = t === tm;
      UI.text(ctx, t.name, bx, by, { size: 9.5 * u, weight: 800, color: cur ? '#ffffff' : '#c8d0f0', sd: 1 });
      const alive = b.living(t).length;
      UI.text(ctx, alive + '/' + t.chars.length, bx + bw, by, { size: 9.5 * u, weight: 800, align: 'right', color: '#c8d0f0', sd: 1 });
      UI.fillRR(ctx, bx, by + 6 * u, bw, bh, bh / 2, 'rgba(0,0,10,0.5)', cur ? '#ffffff' : null, cur ? 1 : 0);
      const fw = Math.max(0, (bw - 2) * (now / max));
      if (fw > 1) UI.fillRR(ctx, bx + 1, by + 7 * u, fw, bh - 2, (bh - 2) / 2, tc.c, null, 0);
      by += gap + bh;
    }
  };
  S.drawBottom = function (ctx) {
    const m = this.m, b = m.b, u = G.u, W = G.W, H = G.H, sf = G.safe;
    const tm = b.team();
    if (!tm || b.over) return;
    const Hd = this.hud;
    if (m.canAct() && !m.aim) {
      const id = m.weapon();
      if (this.touchUI()) {
        const wl = this.walkPtrs.size ? [...this.walkPtrs.values()].pop() : 0;
        UI.button(ctx, Hd.left, wl < 0, false); UI.button(ctx, Hd.right, wl > 0, false);
        const jp = [...G.input.pointers.values()].find((q) => q.hud === 'jump');
        const held = jp && G.time - (jp.t0 || 0) > 0.28;
        UI.button(ctx, Hd.jump, !!jp, false);
        if (held) { ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(Hd.jump.x + Hd.jump.w / 2, Hd.jump.y + Hd.jump.h / 2, Hd.jump.w / 2 + 4 * u, 0, TAU); ctx.stroke(); }
        const wb = Hd.weapon;
        UI.button(ctx, Object.assign({ label: '' }, wb, { primary: true }), false, false);
        G.art.weaponIcon(ctx, id, wb.x + wb.w * 0.36, wb.y + wb.h / 2, wb.h * 0.62);
        const a = tm.ammo[id];
        UI.text(ctx, a < 0 ? '∞' : '×' + a, wb.x + wb.w * 0.78, wb.y + wb.h / 2 + 1, { size: (a < 0 ? 22 : 15) * u, weight: 900, align: 'center' });
        // a hint the first few turns
        if (b.turn < 4 && !this.aimedOnce) {
          // between the buttons if there is room, above them if not
          const hint = say('Dra og slipp hvor som helst for å kaste', 'Drag and release anywhere to throw'), hu = this.hud;
          const gap = hu.weapon.x - (hu.right.x + hu.right.w) - 16 * u, low = UI.measure(ctx, hint, 13 * u, 700) < gap;
          UI.text(ctx, hint, low ? (hu.right.x + hu.right.w + hu.weapon.x) / 2 : W / 2, low ? H - sf.b - 24 * u : hu.left.y - 16 * u, { size: 13 * u, weight: 700, align: 'center', color: '#e8eeff' });
        }
      } else {
        // keyboard / gamepad: the weapon in a chip, the keys
        const pad = G.input.lastDevice === 'gamepad';
        const chipW = 190 * u, chipH = 40 * u, x = W - sf.r - 12 * u - chipW, y = H - sf.b - 12 * u - chipH;
        UI.panel(ctx, x, y, chipW, chipH, chipH / 2, 0.6);
        G.art.weaponIcon(ctx, id, x + chipH / 2 + 2 * u, y + chipH / 2, chipH * 0.7);
        const a = tm.ammo[id];
        UI.text(ctx, G.weaponName(id) + (a < 0 ? '' : '  ×' + a), x + chipH + 6 * u, y + chipH / 2 + 1, { size: 13 * u, weight: 800 });
        const keys = pad ? say('Venstre spak: gå  ·  Høyre spak: sikt  ·  RT: kast  ·  A/B: hopp  ·  LB/RB: våpen', 'Left stick: walk  ·  Right stick: aim  ·  RT: throw  ·  A/B: jump  ·  LB/RB: weapon')
          : say('←→ gå  ·  ↑↓ sikt  ·  Mellomrom: hold og slipp  ·  Enter/⌫ hopp  ·  Tab: våpen', '←→ walk  ·  ↑↓ aim  ·  Space: hold and release  ·  Enter/⌫ jump  ·  Tab: weapon');
        const ks = UI.fitSize(ctx, keys, 12 * u, W - chipW - 50 * u, 700);
        UI.text(ctx, keys, sf.l + 14 * u, H - sf.b - 12 * u - chipH / 2, { size: ks, weight: 700, color: '#c8d4ff' });
      }
    } else if (!this.m.demo && (b.phase === 'act' || b.phase === 'start') && (m.net ? !m.myTurn() : !m.isHumanTurn() && tm.ctrl === 'cpu')) {
      const col = G.COLORS[tm.color], dots = '.'.repeat(1 + (Math.floor(G.time * 3) % 3));
      let txt = tm.name + ' ' + say('TENKER', 'IS THINKING') + dots;
      if (m.net && tm.ctrl === 'human') {
        if (m.net.away(tm.i)) txt = tm.name + ' · ' + say('CPU SPILLER', 'THE CPU PLAYS') + dots;
        else if (m.remote && m.remote.turn === b.turn && (m.remote.p > 0 || m.remote.d)) txt = tm.name + ' ' + say('SIKTER', 'IS AIMING') + dots;
        else txt = tm.name + say(' HAR TUREN', "'S TURN");
      }
      const pw = Math.min(UI.measure(ctx, txt, 14 * u, 800) + 40 * u, W - 20 * u), ph = 34 * u;
      UI.panel(ctx, W / 2 - pw / 2, H - sf.b - 12 * u - ph, pw, ph, ph / 2, 0.55);
      UI.text(ctx, txt, W / 2 - pw / 2 + 20 * u, H - sf.b - 12 * u - ph / 2 + 1, { size: 14 * u, weight: 800, color: col.l });
      const id = m.weapon(tm.i);
      if (id !== 'snowball') G.art.weaponIcon(ctx, id, W / 2 + pw / 2 + 22 * u, H - sf.b - 12 * u - ph / 2, ph * 0.9);
    }
  };
  // the slingshot and the aim
  S.drawAim = function (ctx, st) {
    const m = this.m, b = m.b, c = b.cur, u = G.u, v = m.view;
    if (!st || !c) return;
    const hx = v.sx(c.x + c.face * 5), hy = v.sy(c.y - HH + 7);
    if (st.drag && m.aim) {
      this.aimedOnce = true;
      const A = m.aim, p = A.ptr;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2 * u; ctx.setLineDash([6 * u, 6 * u]);
      ctx.beginPath(); ctx.moveTo(A.sx, A.sy); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(A.sx, A.sy, 7 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(p.x, p.y, 5 * u, 0, TAU); ctx.fill();
    } else if (!st.drag && !st.cpu) {
      // a crosshair for keys and pads
      const d = 46 * m.view.cam.z, ax = hx + Math.cos(st.angle) * Math.max(40 * u, d), ay = hy + Math.sin(st.angle) * Math.max(40 * u, d);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.arc(ax, ay, 7 * u, 0, TAU); ctx.moveTo(ax - 11 * u, ay); ctx.lineTo(ax - 4 * u, ay); ctx.moveTo(ax + 4 * u, ay); ctx.lineTo(ax + 11 * u, ay); ctx.moveTo(ax, ay - 11 * u); ctx.lineTo(ax, ay - 4 * u); ctx.moveTo(ax, ay + 4 * u); ctx.lineTo(ax, ay + 11 * u); ctx.stroke();
    }
    // the power ring around the fighter
    const pw = st.power || 0;
    if (st.drag || pw > 0) {
      const R = Math.max(26 * u, 22 * v.cam.z), cy = v.sy(c.y - HH / 2), cx = v.sx(c.x);
      ctx.strokeStyle = 'rgba(0,0,20,0.35)'; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
      const g = pw < 0.5 ? '#8fe08a' : pw < 0.8 ? '#ffd34a' : '#ff6a4a';
      ctx.strokeStyle = g; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * pw); ctx.stroke();
      if (!st.cpu) {
        const deg = Math.round((elevOf(st.angle) * 180) / Math.PI);
        UI.text(ctx, Math.round(pw * 100) + '%  ' + deg + '°', cx, cy - R - 12 * u, { size: 12 * u, weight: 800, align: 'center' });
      }
    }
  };
  // what the room has to say right now: { text, col, a } or null
  S.netText = function () {
    const m = this.m, L = m.net;
    if (!L) return null;
    let text = null, col = '#ffd0a0', a = 1;
    const N = L.N;
    if (N && N.awayNow) { text = say('Mistet nettet – kobler til igjen … ', 'Lost the network – reconnecting … ') + Math.ceil(N.room.awayLeft()) + ' s'; col = '#ffb0a0'; }
    else if (L.stalled() && !m.b.over) { text = say('Venter på verten', 'Waiting for the host') + '.'.repeat(1 + (Math.floor(G.time * 3) % 3)); col = '#c8d4ff'; }
    else if (L.wantSnap) { text = say('Henter kampen fra verten …', 'Fetching the battle from the host …'); col = '#c8d4ff'; }
    else if (this.netMsg) { const q = this.netMsg; text = q.text; col = q.col; a = G.clamp(Math.min(q.t * 5, (q.d - q.t) * 2.5), 0, 1); }
    return text ? { text, col, a } : null;
  };
  S.drawNet = function (ctx) {
    const q = this.netText(), u = G.u, W = G.W, sf = G.safe;
    if (!q) return;
    const { text, col, a } = q;
    const fs = UI.fitSize(ctx, text, 14 * u, W - 60 * u, 800), tw = UI.measure(ctx, text, fs, 800) + 34 * u, th = 32 * u, y = sf.t + 62 * u;
    ctx.globalAlpha = a;
    UI.panel(ctx, W / 2 - tw / 2, y, tw, th, th / 2, 0.62);
    UI.text(ctx, text, W / 2, y + th / 2 + 1, { size: fs, weight: 800, align: 'center', color: col, shadow: false });
    ctx.globalAlpha = 1;
  };
  S.drawBanners = function (ctx) {
    const m = this.m, u = G.u, W = G.W, H = G.H;
    for (const [bn, y0] of [[m.banner, H * 0.25], [m.banner2, H * 0.36]]) {
      if (!bn) continue;
      const a = Math.min(1, bn.t * 5, (bn.d - bn.t) * 3), s = 1 + 0.15 * Math.max(0, 1 - bn.t * 6);
      const fs = UI.fitSize(ctx, bn.text, 34 * u * s, W - 40 * u, 900);
      UI.text(ctx, bn.text, W / 2, y0, { size: fs, weight: 900, align: 'center', color: bn.col, alpha: a, spacing: 2, sd: 2.5 });
      if (bn.sub) UI.text(ctx, bn.sub, W / 2, y0 + fs * 0.85, { size: UI.fitSize(ctx, bn.sub, 15 * u, W - 40 * u, 800), weight: 800, align: 'center', color: bn.light || '#ffffff', alpha: a });
    }
    // where is the one whose turn it is, when the camera looks elsewhere
    const b = m.b, c = b.cur, v = m.view;
    if (c && !c.dead && (b.phase === 'act') && !v.inView(c.x, c.y - 13, 10)) {
      const col = G.COLORS[b.teams[c.team].color].c;
      const x = G.clamp(v.sx(c.x), 24 * u, W - 24 * u), y = G.clamp(v.sy(c.y - 13), 70 * u, H - 90 * u);
      const a = Math.atan2(v.sy(c.y - 13) - y, v.sx(c.x) - x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(14 * u, 0); ctx.lineTo(-8 * u, -10 * u); ctx.lineTo(-8 * u, 10 * u); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  };
  // the weapon picker
  S.pickerLayout = function () {
    const m = this.m, u = G.u, W = G.W, H = G.H;
    const list = m.arsenal(m.b.team().i);
    const cols = G.portrait ? 3 : 4, rows = Math.ceil(list.length / cols);
    const cell = Math.min(96 * u, (W - 60 * u) / cols, (H - 190 * u) / rows), gap = 8 * u;
    const gw = cols * cell + (cols - 1) * gap, gh = rows * cell + (rows - 1) * gap;
    const pw = gw + 32 * u, ph = gh + 120 * u, px = W / 2 - pw / 2, py = H / 2 - ph / 2;
    this.pickCols = cols;
    return { list, cols, cell, gap, px, py, pw, ph, gx: W / 2 - gw / 2, gy: py + 50 * u };
  };
  S.pickerTap = function (x, y) {
    const L = this.pickerLayout(), m = this.m;
    if (!UI.inRect({ x: L.px, y: L.py, w: L.pw, h: L.ph }, x, y)) { this.picker = false; G.audio.sfx('back'); return; }
    L.list.forEach((w, i) => {
      const cx = L.gx + (i % L.cols) * (L.cell + L.gap), cy = L.gy + Math.floor(i / L.cols) * (L.cell + L.gap);
      if (UI.inRect({ x: cx, y: cy, w: L.cell, h: L.cell }, x, y)) {
        if (m.setWeapon(w.id)) { G.audio.sfx('pick'); this.picker = false; } else G.audio.sfx('back');
      }
    });
  };
  S.drawPicker = function (ctx) {
    const L = this.pickerLayout(), m = this.m, u = G.u, W = G.W, tm = m.b.team();
    UI.dim(ctx, 0.4);
    UI.panel(ctx, L.px, L.py, L.pw, L.ph, 18 * u, 0.85);
    UI.text(ctx, say('HVA VIL DU KASTE?', 'WHAT WILL YOU THROW?'), W / 2, L.py + 26 * u, { size: 17 * u, weight: 900, align: 'center', spacing: 1.5 });
    const cur = m.weapon(), foc = this.pickFocus || cur;
    let tip = null;
    L.list.forEach((w, i) => {
      const x = L.gx + (i % L.cols) * (L.cell + L.gap), y = L.gy + Math.floor(i / L.cols) * (L.cell + L.gap);
      const a = tm.ammo[w.id], has = !!a;
      UI.fillRR(ctx, x, y, L.cell, L.cell, 12 * u, w.id === cur ? 'rgba(255,211,74,0.22)' : 'rgba(255,255,255,0.07)', w.id === foc ? '#ffd34a' : 'rgba(255,255,255,0.18)', w.id === foc ? 2 : 1);
      G.art.weaponIcon(ctx, w.id, x + L.cell / 2, y + L.cell * 0.4, L.cell * 0.48, !has);
      const nm = G.weaponName(w.id);
      UI.text(ctx, nm, x + L.cell / 2, y + L.cell * 0.78, { size: UI.fitSize(ctx, nm, 11 * u, L.cell - 8 * u, 800), weight: 800, align: 'center', color: has ? '#ffffff' : '#7880a8', shadow: false });
      UI.text(ctx, a < 0 ? '∞' : '×' + Math.max(0, a), x + L.cell - 8 * u, y + 12 * u, { size: (a < 0 ? 15 : 11) * u, weight: 900, align: 'right', color: has ? '#ffe39a' : '#7880a8', shadow: false });
      if (w.id === foc) tip = w;
    });
    if (tip) {
      const t = say(tip.tip[0], tip.tip[1]);
      UI.text(ctx, t, W / 2, L.py + L.ph - 34 * u, { size: UI.fitSize(ctx, t, 13 * u, L.pw - 30 * u, 700), weight: 700, align: 'center', color: '#dce6ff' });
    }
  };
  S.drawResult = function (ctx) {
    const m = this.m, b = m.b, u = G.u, W = G.W, H = G.H, r = this.result || {}, sf = G.safe;
    const a = Math.min(1, this.resultT * 2.5);
    ctx.globalAlpha = a; UI.dim(ctx, 0.5); ctx.globalAlpha = 1;
    const w = r.winner;
    let title, col = '#ffffff';
    if (r.practice) { title = w ? say('ALLE BLINKENE ER NEDE!', 'ALL TARGETS DOWN!') : say('ØVINGEN ER OVER', 'PRACTICE OVER'); col = '#ffe39a'; }
    else if (w && r.net && m.mine(w.i)) { title = say('DU VANT!', 'YOU WIN!'); col = G.COLORS[w.color].l; }
    else if (w && r.net && w.ctrl === 'human') { title = w.name + ' ' + say('VANT!', 'WINS!'); col = G.COLORS[w.color].l; }
    else if (w) { title = w.name + ' ' + say('VANT!', 'WIN!'); col = G.COLORS[w.color].l; }
    else if (m.humans && !b.teams.some((t) => t.ctrl === 'human' && b.living(t).length)) { title = say('TAPT!', 'DEFEATED!'); col = '#ffb0a4'; }
    else title = say('UAVGJORT', 'A DRAW');
    const top = sf.t + Math.max(56 * u, H * 0.12);
    UI.text(ctx, title, W / 2, top, { size: UI.fitSize(ctx, title, 36 * u, W - 40 * u, 900), weight: 900, align: 'center', color: col, spacing: 2, alpha: a, sd: 2.5 });
    let y = top + 34 * u;
    if (m.o.mode === 'camp' && G.CAMP) {
      const d = G.CAMP.list[m.o.camp];
      UI.text(ctx, say(d.name[0], d.name[1]), W / 2, y, { size: 14 * u, weight: 800, align: 'center', color: '#c8d4ff', alpha: a });
      y += 34 * u;
      for (let i = 0; i < 3; i++) {
        const on = i < r.stars && this.resultT > 0.5 + i * 0.35;
        if (i < r.stars && !this['st' + i] && this.resultT > 0.5 + i * 0.35) { this['st' + i] = true; G.audio.sfx('star', { i }); }
        UI.icon(ctx, 'star', W / 2 + (i - 1) * 44 * u, y, 17 * u, on ? '#ffd34a' : 'rgba(255,255,255,0.2)');
      }
      y += 28 * u;
      if (r.note) { UI.text(ctx, r.note, W / 2, y, { size: UI.fitSize(ctx, r.note, 13 * u, W - 40 * u, 700), weight: 700, align: 'center', color: '#e8eeff', alpha: a }); y += 26 * u; }
    }
    // the table
    const teams = b.teams.filter((t) => t.ctrl !== 'none');
    const cols = [say('SKADE', 'DAMAGE'), say('UTE', 'KOs'), say('TREFF', 'HITS'), say('LENGSTE', 'LONGEST')];
    const tw = Math.min(W - 24 * u, 560 * u), nameW = tw * 0.34, cw = (tw - nameW) / cols.length, x0 = W / 2 - tw / 2, rh = 30 * u;
    const avail = this.buttons.length ? this.buttons[0].y - 16 * u - y : H - y;
    if (avail > rh * (teams.length + 1)) {
      UI.panel(ctx, x0 - 8 * u, y - 4 * u, tw + 16 * u, rh * (teams.length + 1) + 8 * u, 14 * u, 0.55);
      cols.forEach((s, i) => UI.text(ctx, s, x0 + nameW + cw * (i + 0.5), y + rh / 2, { size: UI.fitSize(ctx, s, 10.5 * u, cw - 4 * u, 800), weight: 800, align: 'center', color: '#a9b8e8', spacing: 1, shadow: false }));
      teams.forEach((t, k) => {
        const yy = y + rh * (k + 1) + rh / 2, tc = G.COLORS[t.color];
        UI.fillRR(ctx, x0 + 4 * u, yy - 6 * u, 12 * u, 12 * u, 6 * u, tc.c, null, 0);
        UI.text(ctx, t.name, x0 + 22 * u, yy, { size: UI.fitSize(ctx, t.name, 13 * u, nameW - 26 * u, 800), weight: 800, color: t === w ? tc.l : '#ffffff', shadow: false });
        const s = t.stats;
        [s.dmg, s.kos, s.hits + '/' + s.throws, s.best ? s.best + ' m' : '–'].forEach((v, i) => UI.text(ctx, String(v), x0 + nameW + cw * (i + 0.5), yy, { size: 14 * u, weight: 800, align: 'center', shadow: false }));
      });
    }
    if (this.resultT > 0.4) this.drawButtons(ctx);
    if (r.net && G.krig && !G.krig.host && this.buttons.length) {
      const t = say('Verten velger neste kamp …', 'The host chooses the next battle …');
      UI.text(ctx, t, W / 2, this.buttons[0].y - 18 * u, { size: UI.fitSize(ctx, t, 13 * u, W - 40 * u, 700), weight: 700, align: 'center', color: '#c8d4ff', alpha: a });
    }
  };
})();
