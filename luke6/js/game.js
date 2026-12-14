'use strict';
/* GAME — a Run is one level being flown (by you or by the robot pilot): the mission at a fixed 240 Hz, the events
   turned into sound, particles, shakes and messages, the camera, the sleigh's look (it turns to face where it flies,
   a wreck tumbles after a crash), the ghost of your best run, and the frame handed to the renderer.
   The 'play' scene wraps a Run with the controls (left/right half of the screen = left/right engine), pause, the
   teaching prompts, records and medals, the results. */
(function () {
  const G = window.G;
  const S = G.SIM, UI = G.ui;

  // ---------- records ----------
  const REC = (G.REC = {
    all() { return G.store.get('rec', {}); },
    get(id) { return REC.all()[id] || null; },
    save(id, r) { const a = REC.all(); a[id] = r; G.store.set('rec', a); },
    unlocked(i) { if (i === 0 || G.store.get('unlockAll', false)) return true; const prev = G.LEVELS.list[i - 1]; const r = REC.get(prev.id); return !!(r && r.done); },
    starsTotal() { const a = REC.all(); let n = 0; for (const k in a) if (a[k].star) n++; return n; },
    ghost(id) { return G.store.get('ghost_' + id, null); },
    saveGhost(id, g) { G.store.set('ghost_' + id, g); },
  });

  const cap = (C) => { const n = (C && G.DEFN[C.kind]) || G.LOADN; return n[0].toUpperCase() + n.slice(1); };
  // "tid 1:02,3  ·  2 krasj +10 s" under a result
  G.runDetail = (R) => KAL.t('tid ', 'time ') + G.fmtT(R.time) + (R.pen ? '  ·  ' + R.crashes + KAL.t(' krasj +', R.crashes === 1 ? ' crash +' : ' crashes +') + R.pen + ' s' : KAL.t('  ·  ingen krasj', '  ·  no crashes'));
  // o: { bot, camShift, col (a player's colour: duel and race), ghost (a ghost to fly against instead of the record),
  //      ghostCol, W + M (a world and a mission-like object made elsewhere: the race) }
  class Run {
    constructor(id, o) {
      o = o || {};
      this.o = o;
      this.W = o.W || G.LEVELS.build(id);
      G.R.setLevel(this.W);
      this.M = o.M || new S.Mission(this.W, { assist: o.bot ? 'normal' : G.settings.assist });
      this.F = this.M.F;
      this.fx = new G.FX();
      this.bot = o.bot ? new S.Bot(this.M) : null;
      this.acc = 0; this.t = 0;
      this.yaw = 0; this.face = 1; this.lean = 0;
      this.wreck = null; this.flash = 0; this.shake = 0;
      this.msgs = []; this.ev = [];
      this.smokeT = 0; this.lowT = 0;
      this.doneVis = {};
      // camera
      const F = this.F;
      this.cam = { x: F.x, y: F.y + 3, H: 30, ly: 0, lx: 0 };
      this.camO = { eye: [0, 0, 0], at: [0, 0, 0], fov: 42, near: 0.5, far: 4000 };
      // the ghost of the best run (sampled every 0.1 s)
      this.ghost = o.ghost !== undefined ? (G.settings.ghost ? o.ghost : null) : !o.bot && G.settings.ghost ? REC.ghost(this.W.id) : null;
      this.crashSub = KAL.t('Tilbake til siste plattform  ·  +5 s', 'Back to the last platform  ·  +5 s');
      this.rec = []; this.recT = 0;
      this.beaconK = {};
      this.camShift = o.camShift || 0;
    }
    get started() { return this.M.started; }
    msg(text, o) { o = o || {}; this.msgs = this.msgs.filter((m) => m.key == null || m.key !== o.key); this.msgs.push({ text, t: 0, life: o.life || 2, big: !!o.big, col: o.col, sub: o.sub, key: o.key }); if (this.msgs.length > 3) this.msgs.shift(); }
    // ---------- simulation ----------
    update(dt, L, R) {
      const M = this.M, F = this.F;
      this.t += dt;
      this.acc += dt;
      let n = 0;
      while (this.acc >= S.DT && n < 40) {
        let l = L, r = R;
        if (this.bot) { const a = this.bot.act(); l = a[0]; r = a[1]; }
        M.step(l, r);
        for (const e of M.events) this.onEvent(e);
        if (this.onStep) this.onStep();
        this.acc -= S.DT; n++;
      }
      if (n >= 40) this.acc = 0;
      // the ghost recording
      if (M.started && !M.done && !this.bot) { this.recT += dt; while (this.recT >= 0.1) { this.recT -= 0.1; this.rec.push(Math.round(F.x * 10), Math.round(F.y * 10), Math.round(S.wrap(F.a) * 100)); } }
      this.visuals(dt);
      this.camera(dt);
      for (const m of this.msgs) m.t += dt;
      this.msgs = this.msgs.filter((m) => m.t < m.life);
    }
    onEvent(e) {
      const F = this.F, A = G.audio, me = !this.bot, pan = G.clamp((F.x - this.cam.x) / 20, -1, 1);
      switch (e.type) {
        case 'thud': if (e.v > 1.2) { A.sfx(e.v > 3 ? 'land' : 'knock', { k: e.v / 5, pan }); if (e.v > 4) { this.shake = Math.max(this.shake, e.v * 0.05); if (me) G.vibrate(25); } } break;
        case 'bump': A.sfx('knock', { k: e.v / 4, pan }); this.fx.sparks(F.x, F.y - 0.5, Math.round(e.v * 4), F.vx * 0.3, 1); this.shake = Math.max(this.shake, e.v * 0.08); if (me && e.v > 2) G.vibrate(40); break;
        case 'land': {
          const W = this.W, T = this.M.task();
          const goal = (T.kind === 'visit' || T.kind === 'finish') && T.pad && T.pad.id === e.pad;
          if (goal || W.pads[e.pad].fuel) A.sfx('pad');
          break;
        }
        case 'hook': {
          A.sfx('hook', { pan }); if (me) G.vibrate(20);
          const C = F.cargo.find((c) => c.id === e.id);
          if (me && C) this.msg(cap(C) + KAL.t(' er hektet på', ' is hooked on'), { life: 1.6, key: 'hook', col: G.css(G.TAG[C.tag] || [1, 1, 1]) });
          break;
        }
        case 'cargoHit': A.sfx('cargo', { k: e.v / 4, pan }); break;
        case 'lost': {
          const C = F.cargo.find((c) => c.id === e.id);
          if (e.why === 'broke') { A.sfx('broke', { pan }); this.fx.sparks(e.x, e.y, 30, 0, 2); if (me) this.msg(cap(C) + KAL.t(' knuste!', ' broke!'), { col: '#ff9a7a', sub: KAL.t('Du får en ny der den lå', 'You get a new one where it was'), life: 2.2 }); }
          else if (e.why === 'water') { A.sfx('splash', { pan }); this.fx.splash(e.x, this.W.waterY(e.x) || e.y); if (me) this.msg(KAL.t('Plask! ' + ((C && G.DEFN[C.kind]) || 'lasten') + ' havnet i elva', 'Splash! ' + cap(C) + ' fell in the river'), { col: '#9ec8ff', life: 2 }); }
          break;
        }
        case 'back': { const C = F.cargo.find((c) => c.id === e.id); if (C) this.fx.deliver(C.x, C.y, [1, 1, 1]); A.sfx('back'); break; }
        case 'deliver': {
          const col = G.TAG[e.tag] || [1, 1, 1];
          this.fx.deliver(e.x, e.y + (e.kind === 'chimney' ? 0.3 : 0.6), col);
          A.sfx('deliver', { chimney: e.kind === 'chimney', pan });
          this.flash = 1; this.flashP = [e.x, e.y + 1, 1.5]; this.flashC = col;
          if (me) { G.vibrate([20, 40, 30]); this.msg(e.kind === 'chimney' ? KAL.t('RETT I PIPA!', 'DOWN THE CHIMNEY!') : e.kind === 'top' ? KAL.t('STJERNA PÅ PLASS!', 'STAR IN PLACE!') : KAL.t('LEVERT!', 'DELIVERED!'), { big: true, col: G.css(col), sub: e.left > 0 ? e.left + KAL.t(' igjen', ' to go') : KAL.t('Alt er levert – ' + (this.W.visit.length ? 'videre!' : 'fly hjem!'), 'All delivered – ' + (this.W.visit.length ? 'onwards!' : 'fly home!')), life: 2.2 }); }
          this.doneVis[e.id] = 0;
          break;
        }
        case 'refuel': A.sfx('refuel'); break;
        case 'star': this.fx.star(e.x, e.y); A.sfx('star'); if (me) { G.vibrate([15, 30, 15, 30, 15]); this.msg(KAL.t('★ GULLSTJERNE ★', '★ GOLDEN STAR ★'), { big: true, col: '#ffd36a', sub: KAL.t('Du fant den gjemte stjerna!', 'You found the hidden star!'), life: 2.6 }); } break;
        case 'visit': if (me) this.msg(e.left > 0 ? KAL.t('Plattform ' + e.pad + ' – bra!', 'Platform ' + e.pad + ' – nice!') : KAL.t('Fint! Fly hjem igjen', 'Nice! Now fly home'), { col: '#ffe6a8', life: 1.8 }); break;
        case 'crash': {
          const water = e.cause === 'water', fuel = e.cause === 'fuel';
          if (water) { this.fx.splash(e.x, this.W.waterY(e.x) || e.y); A.sfx('splash'); }
          else if (!fuel) { this.fx.crash(e.x, e.y, e.vx, e.vy); A.sfx('crash', { pan }); this.flash = 1.4; this.flashP = [e.x, e.y, 2]; this.flashC = [1, 0.6, 0.3]; }
          else A.sfx('empty');
          this.shake = fuel ? 0 : 1;
          this.wreck = fuel || water ? null : { x: F.x, y: F.y, vx: e.vx * 0.5, vy: Math.abs(e.vy) * 0.3 + 3, a: F.a, w: (Math.random() - 0.5) * 8 };
          if (me) { G.vibrate(fuel ? 60 : [80, 40, 120]); this.msg(fuel ? KAL.t('TOMT FOR DRIVSTOFF', 'OUT OF FUEL') : water ? KAL.t('PLASK!', 'SPLASH!') : KAL.t('KRASJ!', 'CRASH!'), { big: true, col: '#ff8a6a', sub: fuel ? KAL.t('Sleden blir slept til nærmeste påfylling  ·  +5 s', 'The sleigh is towed to the nearest fuel pad  ·  +5 s') : this.crashSub, life: 2.2 }); }
          break;
        }
        case 'respawn': A.sfx('respawn'); this.wreck = null; this.fx.deliver(F.x, F.y, [0.7, 0.85, 1]); this.yaw = 0; this.face = 1; break;
        case 'done': A.sfx('done'); this.fx.deliver(F.x, F.y + 1, [1, 0.85, 0.4]); if (this.onDone) this.onDone(); break;
        default: break;
      }
    }
    visuals(dt) {
      const F = this.F, W = this.W, fx = this.fx, Q = G.q();
      // face the way you fly (with some patience), lean into accelerations
      if (F.vx > 1.4) this.face = 1; else if (F.vx < -1.4) this.face = -1;
      const yawT = this.face > 0 ? 0 : Math.PI;
      this.yaw += (yawT - this.yaw) * Math.min(1, dt * 5);
      this.lean = G.damp(this.lean, G.clamp(-F.vx * 0.02, -0.15, 0.15), 3, dt);
      // flames and the snow they blow up
      if (!F.dead) {
        const s = Math.sin(F.a), c = Math.cos(F.a), dx = s, dy = -c, sv = [F.vx, F.vy];
        const pk = Q.parts;
        for (const [px, k] of [[-1.05, F.tl], [1.05, F.tr]]) {
          if (k < 0.05) continue;
          const nx = F.x + px * c - (-0.86) * s, ny = F.y + px * s + (-0.86) * c;
          if (Math.random() < pk) fx.flame(nx, ny, dx, dy, k, sv);
          // downwash: the flame reaches the surface below
          const below = S.surfaceBelow(W, nx, ny, 9);
          if (below && Math.random() < k * 0.8 * pk) {
            const h = ny - below.y, kk = k * (1 - h / 9);
            if (below.tag === 'water') { if (Math.random() < kk) fx.add(nx, below.y, 0, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, 0, { kind: 0, size: 0.4, life: 0.6, a: 0.12, c: [0.7, 0.8, 1], grav: 4, grow: 1 }); }
            else if (kk > 0.05) fx.downwash(nx + dx * h * 0.3, below.y, kk, F.vx * 0.3);
          }
        }
        // sparks when the runners scrape
        if (F.scrape > 2.5 && Math.random() < 0.5) fx.sparks(F.x + (Math.random() - 0.5) * 2, F.y - 0.85, 2, F.vx * 0.5, 1);
        // the golden sleigh leaves a trail of glitter
        if (G.settings.gold && Math.hypot(F.vx, F.vy) > 1.5 && Math.random() < 0.5) fx.trail(F.x - Math.cos(F.a) * this.face * 1.4, F.y - 0.2);
      }
      // the hidden golden stars twinkle (sparkles drift off them)
      this.W.stars.forEach((st, i) => {
        if (this.M.starGot[i] || Math.abs(st.x - this.cam.x) > this.cam.H * 1.5 || Math.random() > dt * 9) return;
        const a = Math.random() * Math.PI * 2, d = 0.4 + Math.random() * 0.7;
        fx.add(st.x + Math.cos(a) * d, st.y + Math.sin(a) * d, 0.4, Math.cos(a) * 0.4, Math.sin(a) * 0.4 + 0.2, 0, { kind: 1, size: 0.3 + Math.random() * 0.25, bright: 2.2, life: 0.7 + Math.random() * 0.5, c: [1, 0.82, 0.35], drag: 1.5 });
      });
      // the porridge pot steams
      for (const C of F.cargo) if (C.kind === 'pot' && C.state !== 'lost' && Math.random() < dt * 6) fx.steam(C.x, C.y + 0.5);
      // chimney smoke near the camera
      this.smokeT += dt;
      if (this.smokeT > 0.12) {
        this.smokeT = 0;
        const L = G.R.L;
        for (const p of L.smoke) if (Math.abs(p[0] - this.cam.x) < this.cam.H * 1.2 && Math.random() < 0.5 * Q.parts) fx.smoke(p[0], p[1]);
      }
      // the wreck tumbles down
      const Wk = this.wreck;
      if (Wk) {
        Wk.vy -= S.P.g * 1.5 * dt; Wk.x += Wk.vx * dt; Wk.y += Wk.vy * dt; Wk.a += Wk.w * dt;
        const b = S.surfaceBelow(W, Wk.x, Wk.y + 0.5, 40);
        if (b && Wk.y - 0.7 < b.y) { Wk.y = b.y + 0.7; Wk.vy = Math.abs(Wk.vy) * 0.2; Wk.vx *= 0.6; Wk.w *= 0.5; if (Math.random() < 0.3) fx.sparks(Wk.x, Wk.y - 0.5, 3, Wk.vx, 1); }
        if (Math.random() < 0.6) fx.add(Wk.x, Wk.y, 0, (Math.random() - 0.5), 1 + Math.random(), 0, { kind: 0, size: 0.6, life: 1.6, a: 0.12, c: [0.5, 0.45, 0.4], drag: 1, grow: 2.5 });
      }
      for (const k in this.doneVis) this.doneVis[k] += dt;
      this.flash = Math.max(0, this.flash - dt * 2.5);
      this.shake = Math.max(0, this.shake - dt * 2.2);
      fx.update(dt, F.wind * 0.6);
      // stars of the level spin
    }
    camera(dt) {
      const F = this.F, cam = this.cam, W = this.W;
      const tx0 = this.wreck ? this.wreck.x : F.x, ty0 = this.wreck ? this.wreck.y : F.y;
      cam.lx = G.damp(cam.lx, G.clamp(F.vx * 0.9, -9, 9), 1.5, dt);
      cam.ly = G.damp(cam.ly, G.clamp(F.vy * 0.45, -5, 5), 1.5, dt);
      let tx = tx0 + cam.lx, ty = ty0 + cam.ly;
      const C = F.hook;
      let H = 21 + Math.min(13, Math.hypot(F.vx, F.vy) * 0.85);
      if (C) { ty -= (F.y - C.y) * 0.4; H = Math.max(H, (F.y - C.y) * 1.8 + 14); }
      // in portrait, keep a sensible width in view
      const asp = G.W / G.H;
      const needW = 27;
      H = Math.max(H, needW / asp);
      if (asp < 1) H = Math.min(H, 70);
      cam.H = G.damp(cam.H, H, 1.2, dt);
      // keep the ground in the lower part of the picture
      const gnd = W.groundAt ? W.groundAt(tx) : 0;
      ty = Math.max(ty, gnd - 3 + cam.H * 0.32);
      tx = G.clamp(tx, W.x0 - 20, W.x1 + 20);
      cam.x = G.damp(cam.x, tx, 3.2, dt); cam.y = G.damp(cam.y, ty, 3, dt);
      if (!this.camInit) { cam.x = tx; cam.y = ty; cam.H = H; this.camInit = true; }
      const fov = this.camO.fov, D = cam.H / 2 / Math.tan(fov * Math.PI / 360);
      const sh = this.shake * this.shake, j = (k) => (Math.random() - 0.5) * sh * k;
      const o = this.camO;
      const up = cam.H * this.camShift;
      // the eye sits a little above the point it looks at (so roofs show), through a shifted lens
      o.eye[0] = cam.x + j(0.6); o.eye[1] = cam.y + up + D * 0.17 + j(0.6); o.eye[2] = D;
      o.at[0] = o.eye[0]; o.at[1] = o.eye[1]; o.at[2] = 0;
      o.shift = 0.17;
    }
    // ---------- the picture ----------
    frame() {
      const F = this.F, W = this.W, M = this.M, R = G.R;
      R.t = this.t;
      const o = { lights: [], cargo: [], shades: [], beacons: [], parts: this.fx, wind: F.wind, snow: 1 };
      // lights: the two flames, the lantern, the flash
      const s = Math.sin(F.a), c = Math.cos(F.a);
      const fl = (px, k) => { const nx = F.x + px * c + 1.1 * s, ny = F.y + px * s - 1.1 * c, f = 0.85 + 0.15 * Math.sin(this.t * 37 + px * 9); return [nx, ny, 0.3, 3 + 8 * k, 3.4 * k * f, 1.7 * k * f, 0.55 * k * f]; };
      if (!F.dead) {
        o.lights.push(fl(-1.05, F.tl), fl(1.05, F.tr));
        // the lantern (at x 1.6 in the sleigh's own frame, which turns with the yaw)
        const lx = Math.cos(this.yaw) * 1.6;
        o.lights.push([F.x + lx * c - 0.84 * s, F.y + lx * s + 0.84 * c, 0.8, 7, 0.9, 0.62, 0.3]);
      } else o.lights.push([0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]);
      if (this.flash > 0 && this.flashP) { const k = this.flash; o.lights.push([this.flashP[0], this.flashP[1], this.flashP[2], 14, this.flashC[0] * 4 * k, this.flashC[1] * 4 * k, this.flashC[2] * 4 * k]); }
      // the sleigh (or its wreck)
      const Wk = this.wreck;
      const col = this.o.col == null ? null : this.o.col;
      if (Wk) o.sled = { x: Wk.x, y: Wk.y, a: Wk.a, yaw: this.yaw, tl: 0, tr: 0, gold: G.settings.gold, col, show: true };
      else o.sled = { x: F.x, y: F.y, a: F.a, yaw: this.yaw, tl: F.tl, tr: F.tr, gold: G.settings.gold, col, show: !F.dead, lean: this.lean };
      if (o.sled.show) {
        const b = S.surfaceBelow(W, o.sled.x, o.sled.y - 0.85, 40);
        if (b && b.tag !== 'water') { const h = o.sled.y - 0.85 - b.y; o.shades.push([o.sled.x, b.y, 1.7 + h * 0.06, G.clamp(0.7 * (1 - h / 28), 0, 0.7)]); }
      }
      // the loads
      const hp = F.hookPos([0, 0]);
      for (const C of F.cargo) {
        if (C.state === 'lost') continue;
        const q = { C, x: C.x, y: C.y, a: C.state === 'hooked' ? C.a : C.a, show: true, hooked: C.state === 'hooked' };
        if (C.state === 'done') {
          const Z = W.zones[C.zone], t = this.doneVis[C.id] || 9;
          if (Z.kind === 'chimney') { if (t > 0.6) continue; q.x = G.lerp(C.x, Z.x, Math.min(1, t * 4)); q.y = C.y - t * t * 6; q.s = 1 - t * 0.5; }
          else if (Z.kind === 'top') { q.x = Z.x; q.y = Z.y + C.sp.r * 0.6; q.a = 0; q.glow = 1 + 0.5 * Math.sin(this.t * 3); }
        }
        o.cargo.push(q);
        if (C.state !== 'done') {
          const b = S.surfaceBelow(W, C.x, C.y - C.sp.r, 30);
          if (b && b.tag !== 'water') { const h = C.y - C.sp.r - b.y; if (h > 0.05 || C.state !== 'rest') o.shades.push([C.x, b.y, C.sp.r * 1.3 + h * 0.05, G.clamp(0.55 * (1 - h / 20), 0, 0.55)]); else o.shades.push([C.x, b.y, C.sp.r * 1.2, 0.5]); }
        }
      }
      // the hidden stars that are still there
      W.stars.forEach((st, i) => { if (!M.starGot[i]) o.cargo.push({ C: { kind: 'star' }, x: st.x, y: st.y + Math.sin(this.t * 2 + i) * 0.15, a: 0, yaw: this.t * 1.5, show: true, glow: 0.15, s: 0.95 }); });
      // the rope (a sagging line when slack)
      if (F.hook && !F.dead) {
        // the rope meets the load at its top, along the rope's direction
        const C = F.hook;
        const ux = hp[0] - C.x, uy = hp[1] - C.y, ul = Math.hypot(ux, uy) || 1;
        const ax = C.x + ux / ul * C.sp.r, ay = C.y + uy / ul * C.sp.r;
        const d = Math.hypot(hp[0] - ax, hp[1] - ay), sag = Math.sqrt(Math.max(0, C.sp.L * C.sp.L - d * d)) * 0.45;
        const pts = [];
        for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([G.lerp(hp[0], ax, t), G.lerp(hp[1], ay, t) - Math.sin(t * Math.PI) * sag]); }
        o.rope = pts;
      }
      // beacons over the targets
      o.beacons = this.beacons();
      // the ghost
      if (this.ghost && !this.bot) {
        const g = this.ghost.p, i = M.time / 0.1, k = Math.floor(i), f = i - k;
        if (k * 3 + 5 < g.length) {
          const gx = G.lerp(g[k * 3], g[k * 3 + 3], f) / 10, gy = G.lerp(g[k * 3 + 1], g[k * 3 + 4], f) / 10, ga = G.lerp(g[k * 3 + 2], g[k * 3 + 5], f) / 100;
          const vx = (g[k * 3 + 3] - g[k * 3]) / 10 / 0.1;
          if (vx > 1.4) this.gFace = 0; else if (vx < -1.4) this.gFace = Math.PI;
          this.gYaw = G.damp(this.gYaw || 0, this.gFace || 0, 5, 1 / 60);
          const dd = Math.hypot(gx - F.x, gy - F.y);
          o.ghost = { x: gx, y: gy, a: ga, yaw: this.gYaw, k: M.started ? 0.35 * G.clamp((dd - 1.5) / 3, 0, 1) : 0, col: this.o.ghostCol };
        }
      }
      o.mirror = true;
      if (this.decorate) this.decorate(o);
      R.frame(this.camO, o);
      // screen positions for the HUD
      this.sp = R.toScreen([F.x, F.y - 1, 0]);
      this.nearP = F.near ? R.toScreen([F.near.C.x, F.near.C.y, 0]) : null;
      const b = S.surfaceBelow(W, F.x, F.y - 0.88, 30);
      this.gap = b ? F.y - 0.88 - b.y : 99;
    }
    beacons() {
      const F = this.F, M = this.M, W = this.W, T = M.task(), out = [];
      const pulse = 0.75 + 0.25 * Math.sin(this.t * 3);
      if (T.kind === 'deliver') out.push({ x: T.Z.x, y: T.Z.y, h: 22, col: G.TAG[T.C.tag] || [1, 1, 1], a: pulse });
      else if (T.kind === 'pickup') for (const C of T.list) out.push({ x: C.x, y: C.y + C.sp.r, h: 9, col: G.TAG[C.tag] || [1, 1, 1], a: 0.6 * pulse });
      else if (T.kind === 'visit' || T.kind === 'finish') out.push({ x: T.pad.x, y: T.pad.y, h: 18, col: [1, 0.85, 0.45], a: pulse });
      // fuel pads when the tank is low
      if (F.fuel < F.fuelMax * 0.3) for (const id in W.pads) { const p = W.pads[id]; if (p.fuel) out.push({ x: p.x, y: p.y, h: 12, col: [0.35, 1, 0.5], a: 0.5 * pulse }); }
      return out;
    }
    // what the audio needs
    audioState() {
      const F = this.F;
      return { tl: F.tl, tr: F.tr, sputter: F.fuel <= 0, v: Math.hypot(F.vx - F.wind * 0.5, F.vy), wind: F.wind, tension: F.tension, refuel: this.M.refuelling && F.fuel < F.fuelMax - 0.5, scrape: F.scrape, alt: G.clamp((F.y - 30) / 60, 0, 1), storm: G.R.storm, town: 1 - G.R.storm * 0.7, bells: this.W.id === 'domen' ? 1.5 : 0.5 };
    }
    // the ghost data of this run (saved when it is a record)
    ghostData() { return { p: this.rec.slice(), v: 1 }; }
  }
  G.Run = Run;

  // ---------- the play scene ----------
  const HINTS = {
    provetur: [
      { when: (g) => !g.run.started, text: () => G.input.touchSeen ? KAL.t('Hold en finger på HVER side av skjermen: begge motorene løfter sleden', 'Hold a finger on EACH side of the screen: both engines lift the sleigh') : KAL.t('Hold ← og → (eller ↑) for å tenne begge motorene og løfte', 'Hold ← and → (or ↑) to fire both engines and lift off') },
      { when: (g) => g.run.started && g.run.t - g.startT < 7 && g.run.F.y > g.run.W.start.y + 2, text: () => G.settings.mirror ? KAL.t('Slipp én side for å svinge: sleden heller mot den siden du holder', 'Let go of one side to turn: the sleigh tilts towards the side you hold') : KAL.t('Bare venstre motor: sleden heller og glir mot HØYRE. Bare høyre: mot venstre', 'Left engine only: the sleigh tilts and slides to the RIGHT. Right only: to the left') },
      { when: (g) => g.run.M.task().kind === 'visit' && g.run.M.visitI === 0 && g.run.t - g.startT >= 7, text: () => KAL.t('Land rolig på plattform A med begge meiene – gi korte støt for å bremse fallet', 'Land gently on platform A with both runners – give short bursts to slow the fall') },
      { when: (g) => g.run.M.task().kind === 'finish', text: () => KAL.t('Fly hjem og land på verkstedtaket der du startet', 'Fly home and land on the workshop roof where you started') },
    ],
    pipa: [
      { when: (g) => g.run.M.task().kind === 'pickup', text: () => KAL.t('Fly sakte over pakken – kroken under sleden tar den av seg selv', 'Fly slowly over the parcel – the hook under the sleigh picks it up by itself') },
      { when: (g) => g.run.M.task().kind === 'deliver', text: () => KAL.t('Pakken henger i et tau og svinger: fly rolig, og senk den ned i pipa med rødt bånd', 'The parcel hangs on a rope and swings: fly calmly, and lower it into the chimney with the red ribbon') },
    ],
  };
  G.scenes.play = G.menuScene({
    enter(p) {
      const id = p.level || G.LEVELS.list[0].id;
      this.id = id; this.idx = G.LEVELS.index(id);
      // a duel: the player's colour, the leader of this level as a ghost in the leader's colour
      const D = (this.duel = p.duel && G.DUEL ? G.DUEL : null);
      const opt = {};
      this.tag = null;
      if (D) {
        const pl = D.current(), lead = D.leader();
        opt.col = pl; opt.ghost = lead ? lead.rec : null; opt.ghostCol = lead ? G.PLAYERS[lead.p].col : null;
        this.tag = { text: KAL.t('SPILLER ', 'PLAYER ') + (pl + 1), col: G.PLAYERS[pl].css, sub: lead ? KAL.t('Å slå ', 'To beat ') + G.fmt2(lead.total) : null };
      }
      this.fireworks = 0;
      this.run = new Run(id, opt);
      this.run.onDone = () => this.finish();
      this.phase = 'play'; this.pauseT = 0; this.doneT = 0; this.startT = 0;
      this.inL = false; this.inR = false; this.keysL = false; this.keysR = false; this.ptrSide = new Map();
      this.showHalves = 4; this.hint = null; this.hintA = 0; this.hintT = {};
      this.buttons = [];
      G.audio.music(false);
      G.wakeLock.acquire();
      this.msgIntro();
    },
    exit() { G.audio.quiet(); G.wakeLock.release(); },
    msgIntro() {
      const r = this.run;
      if (this.duel) { const p = this.duel.current(); r.msg(KAL.t('SPILLER ', 'PLAYER ') + (p + 1), { big: true, col: G.PLAYERS[p].css, sub: r.W.name + '  ·  ' + r.W.def.place, life: 2.6 }); return; }
      r.msg(r.W.name, { big: true, sub: r.W.def.place + (r.W.def.wind && Math.abs(r.W.def.wind.base) + r.W.def.wind.gust > 2 ? KAL.t('  ·  sterk vind', '  ·  strong wind') : ''), life: 2.6, col: '#ffe6a8' });
    },
    engines() {
      let L = this.keysL, R = this.keysR;
      for (const s of this.ptrSide.values()) { if (s === 'L') L = true; if (s === 'R') R = true; }
      const pad = G.input.pad;
      if (pad.active) { if (pad.brake > 0.3) L = true; if (pad.gas > 0.3) R = true; }
      if (G.settings.mirror) { const t = L; L = R; R = t; }
      return [L, R];
    },
    update(dt) {
      if (this.phase === 'pause') { this.pauseT += dt; return; }
      const [L, R] = this.phase === 'play' ? this.engines() : [false, false];
      this.inL = G.settings.mirror ? R : L; this.inR = G.settings.mirror ? L : R;
      this.run.update(dt, L, R);
      const run = this.run;
      if (run.started && this.startT === 0) this.startT = run.t;
      if (run.started) this.showHalves = Math.max(0, this.showHalves - dt);
      G.audio.update(run.audioState(), dt);
      // low fuel beeps
      const F = run.F;
      if (F.fuel < F.fuelMax * 0.2 && F.fuel > 0 && !F.dead && !F.landed) { run.lowT -= dt; if (run.lowT <= 0) { G.audio.sfx('lowfuel'); run.lowT = 1.4; } } else run.lowT = 0;
      // teaching prompts
      const hs = HINTS[this.id];
      let h = null;
      if (hs && this.phase === 'play') for (const q of hs) if (q.when(this)) { h = q.text(); break; }
      // each prompt shows for a while, then gets out of the way
      if (h) { this.hintT[h] = (this.hintT[h] || 0) + dt; if (this.hintT[h] > 10) h = null; }
      if (h) { this.hint = h; this.hintA = Math.min(1, this.hintA + dt * 3); } else this.hintA = Math.max(0, this.hintA - dt * 3);
      if (this.phase === 'done') this.doneT += dt;
    },
    render3d() { this.run.frame(); },
    render(ctx) {
      const g = { inL: this.inL, inR: this.inR, showHalves: this.showHalves, msgs: this.run.msgs, hint: this.hintA > 0 ? this.hint : null, hintA: this.hintA, sp: this.run.sp, nearP: this.run.nearP, gap: this.run.gap, tag: this.tag };
      if (this.phase !== 'done') G.HUD.draw(ctx, this.run, g);
      this.pauseBtn = g.pauseBtn;
      if (this.phase === 'pause') this.drawPause(ctx);
      const wait = this.fireworks ? 5 : this.result && this.result.dnf ? 0 : 1.2;
      if (this.phase === 'done' && this.fireworks && this.doneT < wait + 0.5) {
        // the last delivery of the night: fireworks over the whole town before the numbers
        const u = G.u, a = G.clamp(Math.min((this.doneT - 0.6) * 2, (wait + 0.5 - this.doneT) * 2), 0, 1);
        const gj = KAL.t('GOD JUL!', 'MERRY CHRISTMAS!'), gs = KAL.t('Alle pakkene er levert i hele byen', 'Every parcel in town has been delivered');
        UI.text(ctx, gj, G.W / 2, G.H * 0.36, { size: UI.fitSize(ctx, gj, Math.min(64 * u, G.W / 7), G.W - 40 * u - gj.length * 4, 900), weight: 900, align: 'center', spacing: 4, color: '#ffe6a8', alpha: a });
        UI.text(ctx, gs, G.W / 2, G.H * 0.36 + Math.min(50 * u, G.W / 9), { size: UI.fitSize(ctx, gs, 17 * u, G.W - 30 * u, 800), weight: 800, align: 'center', color: '#ffffff', alpha: a });
      }
      if (this.phase === 'done' && this.doneT > wait) { if (this.duel) this.drawDuelResult(ctx, wait); else this.drawResults(ctx, wait); }
    },
    // ---------- pause ----------
    pause() {
      if (this.phase !== 'play') return;
      this.phase = 'pause'; this.pauseT = 0; G.audio.quiet(); G.input.releaseAll(); this.ptrSide.clear(); this.keysL = this.keysR = false;
      const u = G.u, bw = Math.min(300 * u, G.W - 40 * u), bh = 50 * u, x = G.W / 2 - bw / 2;
      let y = G.H / 2 - 95 * u;
      const mk = (label, icon, action, primary) => { const b = { x, y, w: bw, h: bh, label, icon, action, primary }; y += bh + 12 * u; return b; };
      this.buttons = this.duel ? [
        mk(KAL.t('FORTSETT', 'CONTINUE'), 'play', () => this.resume(), true),
        mk(KAL.t('GI OPP BANEN', 'GIVE UP THE LEVEL'), 'flag', () => this.finishDuel(true)),
        mk(KAL.t('AVSLUTT DUELLEN', 'END THE DUEL'), 'back', () => { G.DUEL = null; G.setScene('title', {}); }),
      ] : [
        mk(KAL.t('FORTSETT', 'CONTINUE'), 'play', () => this.resume(), true),
        mk(KAL.t('START PÅ NYTT', 'RESTART'), 'restart', () => G.setScene('play', { level: this.id })),
        mk(KAL.t('VELG BANE', 'CHOOSE LEVEL'), 'list', () => G.setScene('levels', {})),
        mk(KAL.t('HOVEDMENY', 'MAIN MENU'), 'back', () => G.setScene('title', {})),
      ];
      this.buttons.forEach((b) => { b.mates = this.buttons; });
      this.focus = 0;
    },
    resume() { this.phase = 'play'; this.buttons = []; },
    drawPause(ctx) {
      UI.dim(ctx, 0.55);
      const u = G.u;
      UI.text(ctx, KAL.t('PAUSE', 'PAUSED'), G.W / 2, this.buttons[0].y - 40 * u, { size: 30 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
      this.drawButtons(ctx);
    },
    // ---------- the end ----------
    // a duel: the time goes on the board (nothing is saved as a record), then the next player
    finishDuel(dnf) {
      const D = this.duel, run = this.run, M = run.M, p = D.current();
      if (this.phase === 'done') return;
      this.phase = 'done'; this.doneT = 0;
      const r = dnf ? { dnf: true } : { total: M.total, time: M.time, pen: M.penalty, crashes: M.crashes, rec: run.ghostData() };
      const place = dnf ? 0 : D.placeOf(r.total), lead = D.leader();
      D.record(r);
      this.result = { dnf, p, place, total: M.total, time: M.time, pen: M.penalty, crashes: M.crashes, beat: lead && !dnf && r.total < lead.total ? lead : null, first: !lead };
      if (!dnf) setTimeout(() => { if (G.scene === this && this.phase === 'done') G.audio.sfx('fanfare', { level: place === 1 ? 2 : 0 }); }, 900);
      const u = G.u, bw = Math.min(320 * u, G.W - 40 * u), bh = 56 * u;
      const nx = D.allDone() ? null : D.current();
      this.buttons = [{ x: G.W / 2 - bw / 2, y: G.H - G.safe.b - bh - 18 * u, w: bw, h: bh, big: true, primary: true, icon: 'continue',
        label: nx == null ? KAL.t('RESULTATER', 'RESULTS') : KAL.t('NESTE: SPILLER ', 'NEXT: PLAYER ') + (nx + 1), action: () => G.setScene(nx == null ? 'duelResults' : 'duelTurn', {}) }];
      this.focus = 0;
    },
    drawDuelResult(ctx, wait) {
      const u = G.u, R = this.result, W = G.W, H = G.H, a = G.clamp((this.doneT - wait) * 3, 0, 1), P = G.PLAYERS[R.p];
      ctx.globalAlpha = a;
      UI.dim(ctx, 0.5);
      const avail = this.buttons[0].y - G.safe.t - 30 * u, ph = Math.min(avail, 230 * u), pw = Math.min(W - 30 * u, 420 * u), px = W / 2 - pw / 2;
      const top = G.safe.t + 16 * u + (avail - ph) * 0.45;
      UI.panel(ctx, px, top, pw, ph, 18 * u, 0.78);
      let y = top + 32 * u;
      UI.text(ctx, KAL.t('SPILLER ', 'PLAYER ') + (R.p + 1), W / 2, y, { size: 22 * u, weight: 900, align: 'center', spacing: 2, color: P.css });
      y += 46 * u;
      if (R.dnf) {
        UI.text(ctx, KAL.t('GA OPP', 'GAVE UP'), W / 2, y, { size: 32 * u, weight: 900, align: 'center', color: '#c8d4ff' });
        y += 34 * u;
        UI.text(ctx, KAL.t('Ingen poeng på denne banen', 'No points on this level'), W / 2, y, { size: 14 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      } else {
        UI.text(ctx, G.fmt2(R.total), W / 2, y, { size: 38 * u, weight: 900, align: 'center' });
        y += 28 * u;
        UI.text(ctx, G.runDetail(R), W / 2, y, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff' });
        y += 36 * u;
        const txt = R.first ? KAL.t('Første tid på tavla!', 'First time on the board!') : R.place === 1 ? KAL.t('NY LEDER!', 'NEW LEADER!') : KAL.t(R.place + '. plass så langt', G.ord(R.place) + ' place so far');
        UI.text(ctx, txt, W / 2, y, { size: 20 * u, weight: 900, align: 'center', color: R.place === 1 ? '#ffd36a' : '#ffffff' });
        if (R.beat) { y += 24 * u; UI.text(ctx, KAL.t('Slo SPILLER ' + (R.beat.p + 1) + ' med ', 'Beat PLAYER ' + (R.beat.p + 1) + ' by ') + G.dec((R.beat.total - R.total).toFixed(2)) + ' s', W / 2, y, { size: 13 * u, weight: 800, align: 'center', color: G.PLAYERS[R.beat.p].css }); }
      }
      ctx.globalAlpha = 1;
      this.drawButtons(ctx);
    },
    finish() {
      if (this.duel) { this.finishDuel(false); return; }
      const run = this.run, M = run.M, id = this.id;
      this.phase = 'done'; this.doneT = 0;
      const old = REC.get(id) || {};
      const total = M.total, medal = M.medal();
      const best = old.best == null || total < old.best;
      const r = { done: true, best: best ? total : old.best, medal: Math.max(old.medal || 0, medal), star: !!(old.star || M.stars > 0), crashes: best ? M.crashes : old.crashes };
      REC.save(id, r);
      if (best && run.rec.length > 6) REC.saveGhost(id, run.ghostData());
      const starsBefore = Object.values(REC.all()).filter((q) => q.star).length - (M.stars > 0 && !old.star ? 1 : 0);
      this.result = { total, time: M.time, pen: M.penalty, crashes: M.crashes, medal, best, oldBest: old.best, stars: M.stars, allStars: REC.starsTotal() >= G.LEVELS.list.length && starsBefore < G.LEVELS.list.length };
      if (this.result.allStars) { G.settings.gold = true; G.saveSettings(); }
      setTimeout(() => { if (G.scene === this && this.phase === 'done') G.audio.sfx('fanfare', { level: Math.max(0, medal - 1) }); }, 900);
      if (run.W.def.final) this.fireworks = 1;
      const u = G.u, next = G.LEVELS.list[this.idx + 1];
      const bw = Math.min(200 * u, (G.W - 60 * u) / 3), bh = 50 * u, y = G.H - G.safe.b - bh - 18 * u;
      const xs = G.W / 2 - (bw * 3 + 24 * u) / 2;
      this.buttons = [
        { x: xs, y, w: bw, h: bh, label: KAL.t('BANER', 'LEVELS'), icon: 'list', action: () => G.setScene('levels', {}) },
        { x: xs + bw + 12 * u, y, w: bw, h: bh, label: KAL.t('IGJEN', 'AGAIN'), icon: 'restart', action: () => G.setScene('play', { level: id }) },
        { x: xs + 2 * (bw + 12 * u), y, w: bw, h: bh, label: next ? KAL.t('NESTE', 'NEXT') : KAL.t('FERDIG', 'DONE'), icon: 'continue', primary: true, action: () => next ? G.setScene('play', { level: next.id }) : G.setScene('title', { ending: true }) },
      ];
      this.buttons.forEach((b) => { b.mates = this.buttons; });
      this.focus = 2;
    },
    drawResults(ctx, wait) {
      const u = G.u, R = this.result, W = G.W, H = G.H, a = G.clamp((this.doneT - wait) * 3, 0, 1);
      ctx.globalAlpha = a;
      UI.dim(ctx, 0.5);
      const avail = this.buttons[0].y - G.safe.t - 30 * u, ph = Math.min(avail, (R.allStars ? 330 : R.stars ? 312 : 292) * u), pw = Math.min(W - 30 * u, 460 * u), px = W / 2 - pw / 2;
      const top = G.safe.t + 16 * u + (avail - ph) * 0.45;
      UI.panel(ctx, px, top, pw, ph, 18 * u, 0.78);
      let y = top + 30 * u;
      UI.text(ctx, this.run.W.name, W / 2, y, { size: 13 * u, weight: 800, align: 'center', color: '#ffd36a', spacing: 2 });
      y += 30 * u;
      const word = Object.keys(this.run.W.cargo).length ? KAL.t('LEVERT!', 'DELIVERED!') : KAL.t('GOD TUR!', 'NICE FLIGHT!');
      UI.text(ctx, R.best && R.oldBest != null ? KAL.t('NY REKORD!', 'NEW RECORD!') : word, W / 2, y, { size: 30 * u, weight: 900, align: 'center', spacing: 2 });
      y += 42 * u;
      // the medal
      const mc = [null, '#d88a4a', '#d8e2ee', '#ffd34a'][R.medal], mn = KAL.t(['INGEN MEDALJE', 'BRONSE', 'SØLV', 'GULL'], ['NO MEDAL', 'BRONZE', 'SILVER', 'GOLD'])[R.medal];
      const ms = Math.min(34 * u, ph * 0.09);
      if (mc) { ctx.fillStyle = mc; ctx.beginPath(); ctx.arc(W / 2, y + ms * 0.2, ms, 0, Math.PI * 2); ctx.fill(); UI.icon(ctx, 'star', W / 2, y + ms * 0.2, ms * 0.55, 'rgba(255,255,255,0.85)'); }
      y += ms + 22 * u;
      UI.text(ctx, mn, W / 2, y, { size: 15 * u, weight: 900, align: 'center', color: mc || '#aab4d8', spacing: 2 });
      y += 34 * u;
      UI.text(ctx, G.fmtT(R.total), W / 2, y, { size: 34 * u, weight: 900, align: 'center' });
      y += 26 * u;
      const det = G.runDetail(R);
      UI.text(ctx, det, W / 2, y, { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff' });
      y += 22 * u;
      const par = this.run.W.par;
      UI.text(ctx, KAL.t('gull ', 'gold ') + G.fmtT(par[0]) + KAL.t('   sølv ', '   silver ') + G.fmtT(par[1]) + KAL.t('   bronse ', '   bronze ') + G.fmtT(par[2]), W / 2, y, { size: 12 * u, weight: 700, align: 'center', color: '#8f9cc8' });
      y += 26 * u;
      const st1 = KAL.t('★ Du fant gullstjerna på denne banen', '★ You found the golden star on this level'), st2 = KAL.t('Alle gullstjernene! GULLSLEDEN er din (se innstillinger)', 'All the golden stars! The GOLDEN SLEIGH is yours (see settings)');
      if (R.stars) UI.text(ctx, st1, W / 2, y, { size: UI.fitSize(ctx, st1, 13 * u, pw - 20 * u, 800), weight: 800, align: 'center', color: '#ffd36a' });
      if (R.allStars) { y += 22 * u; UI.text(ctx, st2, W / 2, y, { size: UI.fitSize(ctx, st2, 13 * u, pw - 20 * u, 900), weight: 900, align: 'center', color: '#fff2b0' }); }
      ctx.globalAlpha = 1;
      this.drawButtons(ctx);
    },
    // ---------- input ----------
    side(ptr) { return ptr.x < G.W / 2 ? 'L' : 'R'; },
    onPointerDown(ptr) {
      if (this.phase !== 'play') { this.menuDown(ptr); return; }
      const b = this.pauseBtn;
      if (b && UI.inRect({ x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16 }, ptr.x, ptr.y)) { ptr.pause = true; return; }
      this.ptrSide.set(ptr.id, this.side(ptr));
      G.maybeFullscreen();
    },
    onPointerMove(ptr) { if (this.phase === 'play' && this.ptrSide.has(ptr.id)) this.ptrSide.set(ptr.id, this.side(ptr)); },
    onPointerUp(ptr, cancel) {
      if (ptr.pause && !cancel) { G.audio.sfx('select'); this.pause(); return; }
      this.ptrSide.delete(ptr.id);
      if (this.phase !== 'play') this.menuUp(ptr, cancel);
    },
    onKey(code, down) {
      if (this.phase !== 'play') {
        if (down && (code === 'Escape' || code === 'GpStart' || code === 'GpB') && this.phase === 'pause') { this.resume(); return; }
        this.menuKey(code, down); return;
      }
      if (code === 'Escape' || code === 'GpStart' || code === 'KeyP') { if (down) this.pause(); return; }
      const k = G.input.keys;
      this.keysL = k.has('ArrowLeft') || k.has('KeyA') || k.has('ArrowUp') || k.has('KeyW') || k.has('Space') || k.has('GpLB') || k.has('GpA');
      this.keysR = k.has('ArrowRight') || k.has('KeyD') || k.has('ArrowUp') || k.has('KeyW') || k.has('Space') || k.has('GpRB') || k.has('GpA');
      if (down && code === 'KeyR' && !this.duel) G.setScene('play', { level: this.id });
    },
    onBack() { if (this.phase === 'play') this.pause(); else if (this.phase === 'pause') this.resume(); else if (this.duel) this.buttons[0].action(); else G.setScene('levels', {}); },
    onHide() { if (this.phase === 'play') this.pause(); },
    simOnly(dt) { void dt; },
  });
  // fireworks over the town after the last level
  const baseUpdate = G.scenes.play.update;
  G.scenes.play.update = function (dt) {
    baseUpdate.call(this, dt);
    if (this.fireworks && this.phase === 'done') {
      this.fwT = (this.fwT || 0) - dt;
      if (this.fwT <= 0) {
        const r = this.run, cols = [[1, 0.3, 0.25], [1, 0.85, 0.3], [0.4, 0.7, 1], [0.4, 1, 0.5], [1, 0.5, 0.9], [1, 1, 1]];
        r.fx.firework(r.cam.x + (Math.random() - 0.5) * r.cam.H * 1.6, r.cam.y + r.cam.H * (0.22 + Math.random() * 0.3), cols[Math.floor(Math.random() * cols.length)]);
        G.audio.sfx('boom', { pan: (Math.random() - 0.5) * 1.4 });
        this.fwT = 0.35 + Math.random() * 0.7;
      }
    }
  };
})();
