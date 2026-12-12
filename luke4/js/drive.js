'use strict';
/* The drive: input -> simulation -> sound, banners and progress; the countdown, checkpoints, the fork, leg
   changes (the next leg's sky and mountains are painted ahead and faded in), time up, the street at home,
   pause (Android back, hiding the app), CONTINUE after a reload, results. */
(function () {
  const G = window.G;
  const UI = () => G.ui;

  G.scenes.drive = G.menuScene({
    enter(o) {
      this.o = o;
      const S = G.settings;
      this.station = o.station != null ? +o.station : S.station;
      if (o.snap) {
        this.d = G.Drive.fromSnapshot(o.snap);
        this.station = o.snap.station != null ? o.snap.station : this.station;
      } else {
        const carId = o.car || G.CARS[S.car].id;
        const legs = o.mode === 'free' ? [o.leg || 'oslo'] : G.ROUTES[0].legs;
        this.d = new G.Drive({ mode: o.mode || 'trip', legs, car: carId, gearbox: S.gearbox, seed: (Math.random() * 1e9) >>> 0 });
        if (this.d.mode === 'trip') G.progress.startTrip();
      }
      const d = this.d;
      this.carColor = (S.colors[d.spec.id] != null ? d.spec.colors[S.colors[d.spec.id]] : d.spec.colors[0])[1];
      G.render.setCar(d.spec.id, this.carColor);
      G.render.setLeg(this.legId());
      G.render.reset();
      G.audio.setCar(d.spec);
      G.audio.setStation(this.station, true);
      this.paused = false; this.state = 'drive'; this.banners = []; this.buttons = []; this.saveT = 0; this.bonusT = 0; this.goT = 0;
      this.hintA = G.progress.d.howto && !o.hint ? 1.2 : 4; this.lastBeep = -1; this.fadeT = -1; this.nextLeg = null; this.forkWarn = false; this.results = null;
      this.manualTouch = d.gearbox === 'manual' && G.input.touchSeen;
      this.lastCount = 4; this.kmAt = d.kmLeft(); this.continues = o.snap ? (o.snap.continues || 0) : 0;
      G.hud.layout();
      G.wakeLock.acquire();
      G.input.calibrateTilt();
      const L = d.track.legs[d.legIdx];
      this.banner(L.def.name, (L.def.from + ' → ' + L.def.to), { big: true, life: 3.2, y: 0.22 });
    },
    exit() { G.audio.quietCar(); G.wakeLock.release(); },
    legId() { const d = this.d; return d.track.legIds[Math.min(d.legIdx, d.track.legIds.length - 1)]; },
    banner(text, sub, o) { o = o || {}; this.banners = this.banners.filter((b) => (o.big ? !b.big : b.big) || b.key !== o.key); this.banners.push({ text, sub, t: 0, life: o.life || 2.4, big: !!o.big, y: o.y, color: o.color, key: o.key }); },

    // ---------------- input ----------------
    steerInput() {
      const I = G.input, d = this.d;
      let left = false, right = false, touches = 0;
      for (const p of I.pointers.values()) {
        if (p.ui) continue;
        touches++;
        if (p.x < G.W / 2) left = true; else right = true;
      }
      const k = I.keys;
      const kl = k.has('ArrowLeft') || k.has('KeyA'), kr = k.has('ArrowRight') || k.has('KeyD');
      const kb = k.has('Space') || k.has('ArrowDown') || k.has('KeyS');
      let steer = 0, brake = 0;
      if (G.settings.steer === 'tilt' && I.tilt.ok) {
        steer = I.tiltSteer();
        if (touches) brake = 1;
      } else if (left && right) brake = 1;
      else if (left) steer = -1;
      else if (right) steer = 1;
      if (kl || kr) steer = (kr ? 1 : 0) - (kl ? 1 : 0);
      if (kb) brake = 1;
      if (I.pad.active) {
        if (Math.abs(I.pad.x) > 0.12) steer = G.clamp((I.pad.x - Math.sign(I.pad.x) * 0.12) / 0.88, -1, 1);
        if (I.pad.brake > 0.2) brake = Math.max(brake, I.pad.brake);
      }
      d.input.steer = steer; d.input.brake = brake;
    },
    onPointerDown(ptr) {
      if (this.paused || this.results) { this.menuDown(ptr); ptr.ui = true; return; }
      const h = G.hud.hit(ptr.x, ptr.y, this.manualTouch);
      if (h) {
        ptr.ui = true; ptr.hud = h; this.pressed = h;
        if (h === 'up') this.d.input.up = true;
        if (h === 'down') this.d.input.down = true;
      }
    },
    onPointerUp(ptr, cancel) {
      if (this.paused || this.results) { this.menuUp(ptr, cancel); return; }
      if (ptr.hud) {
        this.pressed = null;
        if (cancel) return;
        if (ptr.hud === 'pause' && G.hud.hit(ptr.x, ptr.y) === 'pause') { G.audio.sfx('select'); this.pause(); }
        if (ptr.hud === 'radio' && G.hud.hit(ptr.x, ptr.y) === 'radio') this.nextStation();
      }
    },
    onKey(code, down) {
      if (this.paused || this.results) {
        if (down && (code === 'Escape' || code === 'KeyP' || code === 'GpStart') && this.paused) { this.resume(); return; }
        this.menuKey(code, down);
        return;
      }
      if (!down) return;
      if (code === 'Escape' || code === 'KeyP' || code === 'GpStart') { this.pause(); return; }
      if (code === 'KeyR' || code === 'Tab' || code === 'GpY') { this.nextStation(); return; }
      if (code === 'KeyE' || code === 'KeyX' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'GpRB' || code === 'GpX') this.d.input.up = true;
      if (code === 'KeyQ' || code === 'KeyZ' || code === 'ControlLeft' || code === 'ControlRight' || code === 'GpLB') this.d.input.down = true;
    },
    nextStation() {
      const n = G.STATIONS.length;
      this.station = (this.station + 1) % n;
      G.audio.setStation(this.station);
      G.settings.station = this.station; G.saveSettings();
      const st = G.STATIONS[this.station];
      this.banner(st.name + (st.freq !== '—' ? ' ' + st.freq : ''), st.id === 'off' ? 'bare motor' : '♪ ' + st.song, { life: 1.8, y: 0.8, key: 'radio' });
    },
    onBack() { if (this.results) { this.toMenu(); return; } if (this.paused) this.resume(); else this.pause(); },
    onHide() { if (!this.paused && !this.results) this.pause(); else this.saveRun(); },
    onResize() { G.hud.layout(); if (this.paused) this.pauseButtons(); if (this.results) this.resultButtons(); },

    // ---------------- pause ----------------
    pause() {
      if (this.paused || this.results) return;
      this.paused = true;
      G.input.releaseAll();
      this.saveRun();
      G.audio.quietCar();
      this.pauseButtons();
    },
    pauseButtons() {
      const u = G.u, bw = Math.min(300 * u, G.W * 0.8), bh = 50 * u, x = G.W / 2 - bw / 2;
      let y = G.H * 0.36;
      this.buttons = [
        { x, y, w: bw, h: bh, label: 'FORTSETT', icon: 'play', primary: true, action: () => this.resume() },
        { x, y: (y += bh + 12 * u), w: bw, h: bh, label: () => 'RADIO: ' + G.STATIONS[this.station].name, icon: 'radio', action: () => this.nextStation() },
        { x, y: (y += bh + 12 * u), w: bw, h: bh, label: this.d.mode === 'trip' ? 'START TUREN PÅ NYTT' : 'KJØR ETAPPEN PÅ NYTT', icon: 'restart', action: () => { G.store.del('run'); G.setScene('drive', Object.assign({}, this.o, { snap: null })); } },
        { x, y: (y += bh + 12 * u), w: bw, h: bh, label: 'MENY', icon: 'list', sfx: 'back', action: () => this.toMenu() },
      ];
      this.focus = 0;
    },
    resume() { this.paused = false; this.buttons = []; G.input.releaseAll(); G.audio.unlock(); },
    toMenu() { if (!this.results) this.saveRun(); G.setScene('title'); },
    saveRun() {
      const d = this.d;
      if (!d || this.results || d.state === 'timeup' || d.state === 'finish' || d.state === 'done') return;
      const s = d.snapshot();
      s.station = this.station; s.continues = this.continues;
      G.store.set('run', s);
    },

    // ---------------- update ----------------
    update(dt) {
      const d = this.d;
      for (const b of this.banners) b.t += dt;
      this.banners = this.banners.filter((b) => b.t < b.life);
      if (this.paused) { G.render.update(0, d); return; }
      this.bonusT = Math.max(0, this.bonusT - dt * 0.6);
      this.goT = Math.max(0, this.goT - dt);
      if (d.state === 'run' && d.p.v > 15) this.hintA = Math.max(0, this.hintA - dt);
      this.steerInput();
      const prevState = d.state;
      d.step(dt);
      // countdown beeps
      if (d.state === 'count') { const c = Math.ceil(d.count - 0.2); if (c !== this.lastCount && c >= 1 && c <= 3) { this.lastCount = c; G.audio.sfx('beep'); } }
      for (const e of d.events) this.event(e);
      d.events.length = 0;
      // time warning
      if (d.mode === 'trip' && d.state === 'run' && d.timeLeft < 10) { const s = Math.ceil(d.timeLeft); if (s !== this.lastBeep) { this.lastBeep = s; G.audio.sfx('warn'); } }
      // the next leg's look: painted on approach, faded in at the checkpoint
      const T = d.track;
      if (d.legIdx + 1 < T.legs.length) {
        const cz = T.checkpoints[d.legIdx];
        if (cz - d.p.z < 700 && (T.forkS < 0 || d.chosen || d.legIdx > 0)) { this.nextLeg = T.legIds[d.legIdx + 1]; G.render.prepareNext(this.nextLeg); }
      }
      if (this.fadeT >= 0) {
        this.fadeT += dt / 2.2;
        G.render.fade = Math.min(1, this.fadeT);
        if (this.fadeT >= 1) { this.fadeT = -1; G.render.fade = 0; G.render.setLeg(this.legId()); }
      }
      // the fork ahead
      if (T.forkS >= 0 && !d.chosen && d.p.z > T.forkS - 1000 && !this.forkWarn) { this.forkWarn = true; this.banner('VELG VEI', '←  E6 · HAMAR · LILLEHAMMER     RV3 · ELVERUM · TYNSET  →', { life: 5, y: 0.2, color: '#ffcf5a', key: 'fork' }); }
      // sound
      const tunnel = !!(T.flags[T.seg(d.p.z)] & G.SF.TUNNEL);
      G.audio.drive({ rpm: d.p.rpm, load: d.state === 'count' ? d.p.load : d.p.load, v: d.p.v, surf: T.surf[T.seg(d.p.z)], slide: d.p.slide, spin: d.p.spinT > 0 ? 1 : 0, offroad: d.p.offroad, slip: d.p.slip, tunnel });
      G.render.update(dt, d);
      this.saveT += dt;
      if (this.saveT > 2) { this.saveT = 0; this.saveRun(); }
      if (prevState !== 'done' && d.state === 'done' && !this.results) this.showResults();
    },
    event(e) {
      const d = this.d, A = G.audio, R = G.render;
      switch (e.type) {
        case 'go': A.sfx('beepHi'); this.goT = 1; break;
        case 'shift': A.sfx('shift'); if (!e.up && !d.spec.ev && d.p.rpm > 3500) R.backfire(); break;
        case 'deny': A.sfx('deny'); break;
        case 'crash': A.sfx('crash'); R.addShake(1); G.vibrate([60, 40, 90]); this.banner(e.why === 'oncoming' ? 'AU!' : 'KRÆSJ!', null, { life: 1.2, y: 0.3, color: '#ff8a6a', key: 'hit' }); break;
        case 'hit': if (!e.hard) { A.sfx('bump'); R.addShake(0.35); G.vibrate(25); } break;
        case 'rail': A.sfx('rail'); R.addShake(0.3); G.vibrate(20); break;
        case 'bank': A.sfx('bank'); R.addShake(0.4); break;
        case 'offroad': R.addShake(0.15); break;
        case 'slip': this.banner('SLIPSTRØM', null, { life: 1.2, y: 0.3, color: '#9fe0ff', key: 'slip' }); break;
        case 'place': A.sfx('place'); this.banner(e.name, null, { life: 2.2, y: 0.2, key: 'place' }); break;
        case 'fork': {
          A.sfx('fork');
          this.banners = this.banners.filter((b) => b.key !== 'fork');
          const r = G.ROUTES.find((q) => q.id === d.route);
          this.banner(r.name, r.via, { big: true, life: 2.8, y: 0.24, color: '#ffcf5a' });
          break;
        }
        case 'checkpoint': {
          A.sfx('checkpoint');
          this.bonus = e.bonus; this.bonusT = 2.5;
          const next = d.track.legs[e.next];
          G.progress.unlock(next.id);
          G.progress.legTime(d.track.legIds[e.leg], e.time, d.spec.id);
          this.banner('SJEKKPUNKT', 'EKSTRA TID +' + e.bonus + ' s  ·  ' + next.def.name, { big: true, life: 2.6, y: 0.24, color: '#7dffa8' });
          this.fadeT = 0;
          this.addKm();
          break;
        }
        case 'timeup': A.sfx('timeup'); G.store.del('run'); this.showTimeUp(); break;
        case 'finish': {
          this.addKm();
          if (d.mode === 'free') {
            const legId = d.track.legIds[0];
            this.newBest = G.progress.legTime(legId, e.time, d.spec.id);
            G.store.del('run');
          } else {
            this.newBest = G.progress.legTime(d.track.legIds[e.leg], e.time, d.spec.id);
            this.newTrip = G.progress.tripTime(d.route, d.elapsed, d.spec.id, d.clock());
            G.store.del('run');
          }
          this.banner(d.mode === 'trip' ? 'HJEMME!' : 'MÅL!', null, { big: true, life: 3, y: 0.26, color: '#ffcf5a' });
          break;
        }
        case 'home': A.sfx('home'); if (this.newBest || this.newTrip) setTimeout(() => A.sfx('record'), 1600); break;
        default: break;
      }
    },
    addKm() { const k = this.d.kmLeft(); G.progress.addKm(Math.max(0, this.kmAt - k)); this.kmAt = k; },

    // ---------------- results / time up ----------------
    showTimeUp() {
      this.results = { kind: 'timeup' };
      this.resultButtons();
    },
    showResults() {
      const d = this.d;
      this.results = { kind: d.mode === 'trip' ? 'home' : 'leg' };
      this.resultButtons();
    },
    resultButtons() {
      const u = G.u, bw = Math.min(280 * u, G.W * 0.42), bh = 50 * u, gap = 12 * u;
      const y = G.H - G.safe.b - bh - 24 * u;
      const r = this.results, d = this.d;
      if (r.kind === 'timeup') {
        this.buttons = [
          { x: G.W / 2 - bw - gap / 2, y, w: bw, h: bh, label: 'FORTSETT ETAPPEN', icon: 'continue', primary: true, action: () => this.continueLeg() },
          { x: G.W / 2 + gap / 2, y, w: bw, h: bh, label: 'MENY', icon: 'list', sfx: 'back', action: () => G.setScene('title') },
        ];
      } else {
        this.buttons = [
          { x: G.W / 2 - bw - gap / 2, y, w: bw, h: bh, label: d.mode === 'trip' ? 'NY TUR' : 'KJØR IGJEN', icon: 'restart', primary: true, action: () => G.setScene('drive', Object.assign({}, this.o, { snap: null })) },
          { x: G.W / 2 + gap / 2, y, w: bw, h: bh, label: 'MENY', icon: 'list', sfx: 'back', action: () => G.setScene('title') },
        ];
      }
      this.focus = 0;
    },
    // after running out of time: carry on from the start of this leg with that leg's time (counted)
    continueLeg() {
      const d = this.d, T = d.track, k = d.legIdx;
      const snap = d.snapshot();
      snap.z = T.legStart[k] * G.SEG + 12;
      snap.timeLeft = T.legs[k].def.time;
      snap.legT = 0;
      snap.x = 0;
      snap.station = this.station;
      snap.continues = this.continues + 1;
      if (k === 0) { snap.side = -1; snap.chosen = false; }
      G.setScene('drive', Object.assign({}, this.o, { snap }));
    },

    // ---------------- render ----------------
    render(ctx) {
      const d = this.d;
      const flash = this.bonusT > 2.2 ? [0.6, 1, 0.7, (this.bonusT - 2.2) * 0.6] : null;
      G.render.frame(d, { dt: 1 / 60, flash });
      if (this.results) { this.drawResults(ctx); return; }
      G.hud.draw(ctx, this);
      if (this.paused) {
        UI().dim(ctx, 0.55);
        UI().text(ctx, 'PAUSE', G.W / 2, G.H * 0.24, { size: 40 * G.u, weight: 900, align: 'center', spacing: 6 });
        this.drawButtons(ctx);
      }
    },
    drawResults(ctx) {
      const ui = UI(), u = G.u, d = this.d, W = G.W, Hh = G.H, r = this.results;
      const fade = Math.min(1, (r.t = (r.t || 0) + 1 / 60) * 1.5);
      ui.dim(ctx, 0.45 * fade);
      const pw = Math.min(560 * u, W * 0.92), ph = Math.min(Hh * 0.62, 420 * u), px = W / 2 - pw / 2, py = Math.max(G.safe.t + 10 * u, Hh * 0.08);
      ui.panel(ctx, px, py, pw, ph, 18 * u, 0.78);
      let y = py + 40 * u;
      if (r.kind === 'timeup') {
        ui.text(ctx, 'KLOKKA BLE MIDNATT', W / 2, y, { size: ui.fitSize(ctx, 'KLOKKA BLE MIDNATT', 30 * u, pw - 30 * u, 900), weight: 900, align: 'center', spacing: 2, color: '#ffb040' });
        y += 40 * u;
        const L = d.track.legs[d.legIdx].def, cap = (t) => t.toLowerCase().replace(/(^|[\s-])(\S)/g, (m, a, c) => a + c.toUpperCase());
        ui.text(ctx, 'Tiden rant ut mellom ' + cap(L.from) + ' og ' + cap(L.to) + '.', W / 2, y, { size: 16 * u, weight: 700, align: 'center', color: '#e8eeff' });
        y += 26 * u;
        ui.text(ctx, 'Men det er jul: kjør etappen igjen med ny tid.', W / 2, y, { size: 14 * u, weight: 600, align: 'center', color: '#c9d6f5' });
        y += 36 * u;
        ui.text(ctx, 'TRONDHEIM ' + Math.round(d.kmLeft()) + ' km', W / 2, y, { size: 18 * u, weight: 900, align: 'center', color: '#ffffff' });
      } else if (r.kind === 'home') {
        const clk = d.clock(), left = Math.floor(24 * 60 - clk);
        ui.text(ctx, 'HJEMME TIL JUL!', W / 2, y, { size: ui.fitSize(ctx, 'HJEMME TIL JUL!', 34 * u, pw - 30 * u, 900), weight: 900, align: 'center', spacing: 2, color: '#ffcf5a' });
        y += 38 * u;
        const line = left > 0 ? 'Framme kl. ' + G.fmtClock(clk) + ' — ' + left + (left === 1 ? ' minutt' : ' minutter') + ' før midnatt' : 'Framme kl. ' + G.fmtClock(clk) + ' — litt over midnatt, men hjemme';
        ui.text(ctx, line, W / 2, y, { size: ui.fitSize(ctx, line, 16 * u, pw - 30 * u, 700), weight: 700, align: 'center', color: '#e8eeff' });
        y += 32 * u;
        const route = G.ROUTES.find((q) => q.id === d.route);
        ui.text(ctx, route.name + '  ·  ' + d.spec.name, W / 2, y, { size: 13 * u, weight: 800, align: 'center', spacing: 1, color: '#c9d6f5' });
        y += 30 * u;
        const lh = Math.min(22 * u, (ph - (y - py) - 70 * u) / (d.legTimes.length + 1));
        d.legTimes.forEach((t, k) => {
          ui.text(ctx, d.track.legs[k].def.name, px + 40 * u, y, { size: 13 * u, weight: 700, color: '#e8eeff' });
          ui.text(ctx, G.fmtTime(t, 1), px + pw - 40 * u, y, { size: 13 * u, weight: 800, align: 'right', color: '#ffffff' });
          y += lh;
        });
        y += 6 * u;
        ui.text(ctx, 'TOTALT', px + 40 * u, y, { size: 15 * u, weight: 900, color: '#ffcf5a' });
        ui.text(ctx, G.fmtTime(d.elapsed, 1) + (this.newTrip ? '  REKORD!' : ''), px + pw - 40 * u, y, { size: 15 * u, weight: 900, align: 'right', color: '#ffcf5a' });
        if (this.continues) ui.text(ctx, this.continues + (this.continues === 1 ? ' fortsettelse' : ' fortsettelser'), W / 2, py + ph - 18 * u, { size: 11 * u, weight: 700, align: 'center', color: '#c9d6f5' });
      } else {
        const L = d.track.legs[0];
        ui.text(ctx, L.def.name, W / 2, y, { size: 30 * u, weight: 900, align: 'center', spacing: 2, color: '#ffcf5a' });
        y += 44 * u;
        ui.text(ctx, G.fmtTime(d.legTimes[0] || d.elapsed, 2), W / 2, y, { size: 40 * u, weight: 900, align: 'center', color: '#ffffff' });
        y += 36 * u;
        const b = G.progress.d.best[L.id];
        ui.text(ctx, this.newBest ? 'NY REKORD!' : b ? 'Rekord: ' + G.fmtTime(b.t, 2) : '', W / 2, y, { size: 16 * u, weight: 800, align: 'center', color: this.newBest ? '#7dffa8' : '#c9d6f5' });
        y += 26 * u;
        ui.text(ctx, d.spec.name + '  ·  ' + d.hits + ' smell', W / 2, y, { size: 13 * u, weight: 700, align: 'center', color: '#c9d6f5' });
      }
      ctx.globalAlpha = fade;
      this.drawButtons(ctx);
      ctx.globalAlpha = 1;
    },
  });
})();
