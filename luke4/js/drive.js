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
      this.banner(st.name + (st.freq !== '—' ? ' ' + st.freq : ''), st.id === 'off' ? KAL.t('bare motor', 'engine only') : '♪ ' + st.song, { life: 1.8, y: 0.8, key: 'radio' });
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
      // four buttons and the PAUSE title, centred in the height there is (short Firefox viewports included)
      const u = G.u, bw = Math.min(300 * u, G.W * 0.8), x = G.W / 2 - bw / 2;
      const room = G.H - G.safe.t - G.safe.b;
      const gap = Math.min(12 * u, room * 0.02), bh = Math.max(34, Math.min(50 * u, (room * 0.72 - 3 * gap) / 4));
      const titleH = Math.min(70 * u, room * 0.16);
      const total = titleH + 4 * bh + 3 * gap;
      // centred, but below the time at the top centre of the HUD when there is room for that
      let y = G.safe.t + Math.max(0, (room - total) / 2, Math.min(66 * u, room - total)) + titleH;
      this.pauseTitleY = y - titleH * 0.55;
      this.buttons = [
        { x, y, w: bw, h: bh, label: KAL.t('FORTSETT', 'CONTINUE'), icon: 'play', primary: true, action: () => this.resume() },
        { x, y: (y += bh + gap), w: bw, h: bh, label: () => 'RADIO: ' + G.STATIONS[this.station].name, icon: 'radio', action: () => this.nextStation() },
        { x, y: (y += bh + gap), w: bw, h: bh, label: this.d.mode === 'trip' ? KAL.t('START TUREN PÅ NYTT', 'RESTART THE TRIP') : KAL.t('KJØR ETAPPEN PÅ NYTT', 'RESTART THE LEG'), icon: 'restart', action: () => { G.store.del('run'); G.setScene('drive', Object.assign({}, this.o, { snap: null })); } },
        { x, y: (y += bh + gap), w: bw, h: bh, label: KAL.t('MENY', 'MENU'), icon: 'list', sfx: 'back', action: () => this.toMenu() },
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
      if (T.forkS >= 0 && !d.chosen && d.p.z > T.forkS - 1000 && !this.forkWarn) { this.forkWarn = true; this.banner(KAL.t('VELG VEI', 'PICK A ROAD'), '←  E6 · HAMAR · LILLEHAMMER     RV3 · ELVERUM · TYNSET  →', { life: 5, y: 0.2, color: '#ffcf5a', key: 'fork' }); }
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
        case 'crash': A.sfx('crash'); R.addShake(1); G.vibrate([60, 40, 90]); this.banner(e.why === 'oncoming' ? KAL.t('AU!', 'OUCH!') : KAL.t('KRÆSJ!', 'CRASH!'), null, { life: 1.2, y: 0.3, color: '#ff8a6a', key: 'hit' }); break;
        case 'hit': if (!e.hard) { A.sfx('bump'); R.addShake(0.35); G.vibrate(25); } break;
        case 'rail': A.sfx('rail'); R.addShake(0.3); G.vibrate(20); break;
        case 'bank': A.sfx('bank'); R.addShake(0.4); break;
        case 'offroad': R.addShake(0.15); break;
        case 'slip': this.banner(KAL.t('SLIPSTRØM', 'SLIPSTREAM'), null, { life: 1.2, y: 0.3, color: '#9fe0ff', key: 'slip' }); break;
        case 'place': A.sfx('place'); this.banner(e.name, null, { life: 2.2, y: 0.2, key: 'place' }); break;
        case 'fork': {
          A.sfx('fork');
          this.banners = this.banners.filter((b) => b.key !== 'fork');
          const r = G.ROUTES.find((q) => q.id === (d.mode === 'free' ? (e.side > 0 ? 'rv3' : 'e6') : d.route));
          this.banner(r.name, r.via, { big: true, life: 2.8, y: 0.24, color: '#ffcf5a' });
          break;
        }
        case 'checkpoint': {
          A.sfx('checkpoint');
          this.bonus = e.bonus; this.bonusT = 2.5;
          const next = d.track.legs[e.next];
          G.progress.unlock(next.id);
          G.progress.legTime(d.track.legIds[e.leg], e.time, d.spec.id);
          this.banner(KAL.t('SJEKKPUNKT', 'CHECKPOINT'), KAL.t('EKSTRA TID +', 'EXTRA TIME +') + e.bonus + ' s  ·  ' + next.def.name, { big: true, life: 2.6, y: 0.24, color: '#7dffa8' });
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
          this.banner(d.mode === 'trip' ? KAL.t('HJEMME!', 'HOME!') : KAL.t('MÅL!', 'FINISH!'), null, { big: true, life: 3, y: 0.26, color: '#ffcf5a' });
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
      const u = G.u, gap = 12 * u;
      const bw = Math.min(280 * u, (G.W - 3 * gap) / 2), bh = Math.max(36, Math.min(50 * u, G.H * 0.12));
      const y = G.H - G.safe.b - bh - Math.min(24 * u, G.H * 0.04);
      const r = this.results, d = this.d;
      if (r.kind === 'timeup') {
        this.buttons = [
          { x: G.W / 2 - bw - gap / 2, y, w: bw, h: bh, label: KAL.t('FORTSETT ETAPPEN', 'CONTINUE THE LEG'), icon: 'continue', primary: true, action: () => { G.maybeFullscreen(); this.continueLeg(); } },
          { x: G.W / 2 + gap / 2, y, w: bw, h: bh, label: KAL.t('MENY', 'MENU'), icon: 'list', sfx: 'back', action: () => G.setScene('title') },
        ];
      } else {
        this.buttons = [
          { x: G.W / 2 - bw - gap / 2, y, w: bw, h: bh, label: d.mode === 'trip' ? KAL.t('NY TUR', 'NEW TRIP') : KAL.t('KJØR IGJEN', 'DRIVE AGAIN'), icon: 'restart', primary: true, action: () => { G.maybeFullscreen(); G.setScene('drive', Object.assign({}, this.o, { snap: null })); } },
          { x: G.W / 2 + gap / 2, y, w: bw, h: bh, label: KAL.t('MENY', 'MENU'), icon: 'list', sfx: 'back', action: () => G.setScene('title') },
        ];
      }
      this.focus = 0;
      this.resLayout = null;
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
        UI().text(ctx, 'PAUSE', G.W / 2, this.pauseTitleY || G.H * 0.24, { size: Math.min(40 * G.u, (G.H - G.safe.t - G.safe.b) * 0.08), weight: 900, align: 'center', spacing: 6 });
        this.drawButtons(ctx);
      }
    },
    // The result card: a list of lines measured first, then laid out to fit between the top of the screen and the
    // buttons. Everything scales together (k); with many rows and little height the leg times go in two columns.
    resultItems() {
      const d = this.d, r = this.results, u = G.u, it = [];
      const cap = (t) => t.toLowerCase().replace(/(^|[\s-])(\S)/g, (m, a, c) => a + c.toUpperCase());
      const T = (text, size, o) => it.push(Object.assign({ kind: 'text', text, size: size * u }, o || {}));
      if (r.kind === 'timeup') {
        const L = d.track.legs[Math.min(d.legIdx, d.track.legs.length - 1)].def;
        T(KAL.t('KLOKKA BLE MIDNATT', 'IT STRUCK MIDNIGHT'), 30, { weight: 900, color: '#ffb040', spacing: 2, gap: 8 });
        T(KAL.t('Tiden rant ut mellom ' + cap(L.from) + ' og ' + cap(L.to) + '.', 'Time ran out between ' + cap(L.from) + ' and ' + cap(L.to) + '.'), 16, { weight: 700, color: '#e8eeff' });
        T(KAL.t('Men det er jul: kjør etappen igjen med ny tid.', 'But it\'s Christmas: drive the leg again with fresh time.'), 14, { weight: 600, color: '#c9d6f5', gap: 12 });
        T('TRONDHEIM ' + Math.round(d.kmLeft()) + ' km', 18, { weight: 900, color: '#ffffff' });
      } else if (r.kind === 'home') {
        const clk = d.clock(), left = Math.floor(24 * 60 - clk);
        T(KAL.t('HJEMME TIL JUL!', 'HOME FOR CHRISTMAS!'), 34, { weight: 900, color: '#ffcf5a', spacing: 2, gap: 6 });
        T(KAL.en
          ? (left > 0 ? 'Home at ' + G.fmtClock(clk) + ' — ' + left + (left === 1 ? ' minute' : ' minutes') + ' before midnight' : 'Home at ' + G.fmtClock(clk) + ' — just past midnight, but home')
          : (left > 0 ? 'Framme kl. ' + G.fmtClock(clk) + ' — ' + left + (left === 1 ? ' minutt' : ' minutter') + ' før midnatt' : 'Framme kl. ' + G.fmtClock(clk) + ' — litt over midnatt, men hjemme'), 16, { weight: 700, color: '#e8eeff' });
        const route = G.ROUTES.find((q) => q.id === d.route);
        T(route.name + '  ·  ' + d.spec.name, 13, { weight: 800, color: '#c9d6f5', spacing: 1, gap: 10 });
        it.push({ kind: 'rule', size: 6 * u });
        const rows = [];
        d.legTimes.forEach((t, k) => { if (t != null && d.track.legs[k]) rows.push([d.track.legs[k].def.name, G.fmtTime(t, 1)]); });
        it.push({ kind: 'rows', rows, size: 13 * u });
        it.push({ kind: 'rule', size: 6 * u });
        it.push({ kind: 'row', left: KAL.t('TOTALT', 'TOTAL'), right: G.fmtTime(d.elapsed, 1) + (this.newTrip ? KAL.t('  REKORD!', '  RECORD!') : ''), size: 15 * u, weight: 900, color: '#ffcf5a' });
        if (this.continues) T(this.continues + (this.continues === 1 ? KAL.t(' fortsettelse', ' continue') : KAL.t(' fortsettelser', ' continues')), 11, { weight: 700, color: '#c9d6f5', top: 6 });
      } else {
        const L = d.track.legs[0];
        T(L.def.name, 30, { weight: 900, color: '#ffcf5a', spacing: 2, gap: 6 });
        T(G.fmtTime(d.legTimes[0] || d.elapsed, 2), 40, { weight: 900, color: '#ffffff', gap: 4 });
        const b = G.progress.d.best[L.id];
        T(this.newBest ? KAL.t('NY REKORD!', 'NEW RECORD!') : b ? KAL.t('Rekord: ', 'Record: ') + G.fmtTime(b.t, 2) : ' ', 16, { weight: 800, color: this.newBest ? '#7dffa8' : '#c9d6f5' });
        T(d.spec.name + '  ·  ' + d.hits + KAL.t(' smell', d.hits === 1 ? ' bump' : ' bumps'), 13, { weight: 700, color: '#c9d6f5' });
      }
      return it;
    },
    // height of the items at scale k with c columns for the rows
    measureResults(items, k, cols) {
      let h = 0;
      for (const t of items) {
        if (t.kind === 'text') h += (t.top || 0) * G.u * k + t.size * k * 1.3 + (t.gap || 0) * G.u * k;
        else if (t.kind === 'rule') h += t.size * k * 2;
        else if (t.kind === 'rows') h += Math.ceil(t.rows.length / cols) * t.size * k * 1.75;
        else if (t.kind === 'row') h += t.size * k * 1.6;
      }
      return h;
    },
    layoutResults() {
      const u = G.u, W = G.W, s = G.safe;
      const items = this.resultItems();
      const btnTop = this.buttons.length ? Math.min(...this.buttons.map((b) => b.y)) : G.H - s.b;
      const top = s.t + Math.min(14 * u, G.H * 0.03), bottom = btnTop - Math.min(14 * u, G.H * 0.03);
      const avail = Math.max(60, bottom - top);
      const rowsItem = items.find((t) => t.kind === 'rows');
      const padY = 22 * u;
      const fit = (cols) => { const need = this.measureResults(items, 1, cols) + 2 * padY; return { cols, k: Math.min(1, avail / need) }; };
      let L = fit(1);
      // two columns of leg times when one column would shrink the card a lot or push small print under 9.5 px
      const small = Math.min(...items.filter((t) => t.size && t.kind !== 'rule').map((t) => t.size));
      if (rowsItem && rowsItem.rows.length >= 4 && (L.k < 0.86 || small * L.k < 9.5)) { const L2 = fit(2); if (L2.k > L.k + 0.04) L = L2; }
      L.k = Math.max(0.45, L.k);
      const k = L.k;
      const pw = Math.min((L.cols === 2 ? 640 : 560) * u, W * 0.94);
      const ph = Math.min(avail, this.measureResults(items, k, L.cols) + 2 * padY * k);
      const py = top + Math.max(0, (avail - ph) * 0.4);
      this.resLayout = { items, k, cols: L.cols, pw, ph, px: W / 2 - pw / 2, py, padY: padY * k, key: W + 'x' + G.H + ':' + items.length };
      return this.resLayout;
    },
    drawResults(ctx) {
      const ui = UI(), u = G.u, W = G.W, r = this.results;
      const fade = Math.min(1, (r.t = (r.t || 0) + 1 / 60) * 1.5);
      ui.dim(ctx, 0.45 * fade);
      // re-measure every frame is cheap enough, and the texts can change (record flags)
      const Lr = this.layoutResults();
      const { items, k, cols, pw, ph, px, py } = Lr;
      ui.panel(ctx, px, py, pw, ph, 18 * u * k, 0.78);
      const padX = Math.min(40 * u, pw * 0.07);
      let y = py + Lr.padY;
      for (const t of items) {
        if (t.kind === 'text') {
          y += (t.top || 0) * u * k;
          const sz = t.size * k, lh = sz * 1.3;
          const fs = ui.fitSize(ctx, t.text, sz, pw - 2 * padX, t.weight || 700);
          ui.text(ctx, t.text, W / 2, y + lh / 2, { size: fs, weight: t.weight || 700, align: 'center', spacing: t.spacing, color: t.color });
          y += lh + (t.gap || 0) * u * k;
        } else if (t.kind === 'rule') {
          ctx.fillStyle = 'rgba(170,200,255,0.22)'; ctx.fillRect(px + padX, y + t.size * k - 0.5, pw - 2 * padX, 1);
          y += t.size * k * 2;
        } else if (t.kind === 'rows') {
          const sz = t.size * k, lh = sz * 1.75, per = Math.ceil(t.rows.length / cols);
          const colW = (pw - 2 * padX - (cols - 1) * padX) / cols;
          t.rows.forEach(([name, time], i) => {
            const c = Math.floor(i / per), rr = i % per;
            const x0 = px + padX + c * (colW + padX), yy = y + rr * lh + lh / 2;
            const tw = ui.measure(ctx, time, sz, 800) + 10 * u * k;
            ui.text(ctx, name, x0, yy, { size: ui.fitSize(ctx, name, sz, colW - tw, 700), weight: 700, color: '#e8eeff' });
            ui.text(ctx, time, x0 + colW, yy, { size: sz, weight: 800, align: 'right', color: '#ffffff' });
          });
          y += per * lh;
        } else if (t.kind === 'row') {
          const sz = t.size * k, lh = sz * 1.6;
          ui.text(ctx, t.left, px + padX, y + lh / 2, { size: sz, weight: t.weight, color: t.color });
          ui.text(ctx, t.right, px + pw - padX, y + lh / 2, { size: ui.fitSize(ctx, t.right, sz, pw * 0.6, t.weight), weight: t.weight, align: 'right', color: t.color });
          y += lh;
        }
      }
      ctx.globalAlpha = fade;
      this.drawButtons(ctx);
      ctx.globalAlpha = 1;
    },
  });
})();
