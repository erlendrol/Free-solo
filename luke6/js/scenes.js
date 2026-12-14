'use strict';
/* SCENES — the title (the robot pilot flies a level behind the logo while the music box plays), the level select
   (medals, best times, the hidden stars), settings, help. The menus share one backdrop: a Run flown by the bot. */
(function () {
  const G = window.G;
  const UI = G.ui;
  const SHOW = ['midnatt', 'bakklandet', 'stjerna', 'domen', 'solsiden', 'tyholt'];

  // ---------- the backdrop ----------
  const BACK = (G.BACK = {
    run: null, i: 0, t: 0,
    ensure() {
      if (this.run && G.R.W === this.run.W) return;
      this.next();
    },
    next() {
      const id = SHOW[this.i % SHOW.length]; this.i++;
      this.run = new G.Run(id, { bot: true, camShift: 0.12 });
      // start the show a little way into the flight, so the sleigh is already in the air
      for (let k = 0; k < 6 * 30; k++) this.run.update(1 / 30, false, false);
      this.run.fx.clear();
      this.t = 0;
    },
    update(dt) {
      this.ensure();
      this.t += dt;
      this.run.update(dt, false, false);
      if (this.run.M.done || this.t > 95) this.next();
      G.audio.update(Object.assign(this.run.audioState(), { tl: this.run.F.tl * 0.35, tr: this.run.F.tr * 0.35 }), dt);
    },
    render() { this.ensure(); this.run.frame(); },
  });

  const vignette = (ctx, a) => {
    const g = ctx.createLinearGradient(0, 0, 0, G.H);
    g.addColorStop(0, `rgba(2,4,16,${0.55 * a})`); g.addColorStop(0.35, 'rgba(2,4,16,0)'); g.addColorStop(0.7, 'rgba(2,4,16,0)'); g.addColorStop(1, `rgba(2,4,16,${0.6 * a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  };
  const backBtn = (scene) => { const u = G.u, s = 44 * u; return { x: G.safe.l + 12 * u, y: G.safe.t + 12 * u, w: s, h: s, icon: 'back', round: true, action: () => scene.onBack(), sfx: 'blip' }; };
  const common = {
    update(dt) { BACK.update(dt); },
    render3d() { BACK.render(); },
    onPointerDown(ptr) { this.menuDown(ptr); G.maybeFullscreen(); },
    onPointerUp(ptr, cancel) { this.menuUp(ptr, cancel); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'GpB' || code === 'Backspace')) { this.onBack(); return; } this.menuKey(code, down); },
    onResize() { this.layout(); },
  };
  G.menuCommon = common; G.backBtn = backBtn; G.vignette = vignette;

  // ---------- title ----------
  G.scenes.title = G.menuScene(Object.assign({}, common, {
    enter(p) {
      this.ending = !!p.ending; this.t = 0;
      G.audio.music(true, 1);
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, port = G.portrait, sf = G.safe;
      const it = (label, icon, action, primary) => ({ label, icon, action, primary });
      const items = [
        it(KAL.t('SPILL', 'PLAY'), 'play', () => G.setScene('levels', {}), true),
        it(KAL.t('DUELL', 'DUEL'), 'duel', () => G.setScene('duelSetup', {})),
        it(KAL.t('KAPPFLYGING', 'AIR RACE'), 'gate', () => G.setScene('kappNet', {})),
        it(KAL.t('HVORDAN', 'HOW TO'), 'help', () => G.setScene('help', {})),
        it(KAL.t('INNSTILLINGER', 'SETTINGS'), 'gear', () => G.setScene('settings', {})),
        it(KAL.t('KALENDER', 'CALENDAR'), 'cal', () => G.toCalendar()),
      ];
      const gap = 10 * u, put = (q, x, y, w, h, o) => Object.assign(q, { x, y, w, h }, o || {});
      if (port) {
        // SPILL across, the two ways to play together side by side, then three small ones
        const w = Math.min(W - sf.l - sf.r - 40 * u, 360 * u), x = W / 2 - w / 2, h1 = 56 * u, h2 = 50 * u, h3 = 58 * u;
        let y = H - sf.b - 14 * u - h1 - h2 - h3 - 2 * gap;
        put(items[0], x, y, w, h1, { big: true }); y += h1 + gap;
        const w2 = (w - gap) / 2;
        put(items[1], x, y, w2, h2); put(items[2], x + w2 + gap, y, w2, h2); y += h2 + gap;
        const w3 = (w - 2 * gap) / 3;
        for (let k = 0; k < 3; k++) put(items[3 + k], x + k * (w3 + gap), y, w3, h3, { stack: true });
        items[1].mates = items[2].mates = [items[1], items[2]];
      } else {
        // two rows of three
        const bh = H < 430 * u ? 46 * u : 52 * u, w = Math.min(230 * u, (W - sf.l - sf.r - 60 * u - 2 * gap) / 3), x0 = W / 2 - (3 * w + 2 * gap) / 2;
        const y0 = H - sf.b - (H < 430 * u ? 10 : 24) * u - 2 * bh - gap;
        items.forEach((q, k) => put(q, x0 + (k % 3) * (w + gap), y0 + Math.floor(k / 3) * (bh + gap), w, bh));
        items.forEach((q) => { q.mates = items; });
      }
      this.buttons = items;
    },
    update(dt) { this.t += dt; BACK.update(dt); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      vignette(ctx, 1);
      const size = Math.min(W / (UI.logoRatio() * 1.25), 96 * u, H * 0.16);
      const ly = G.portrait ? H * 0.2 : Math.max(G.safe.t + size * 0.95, H * 0.2);
      UI.logo(ctx, W / 2, ly, size, this.t);
      const tag = KAL.t('RAKETTSLEDEN OVER TRONDHEIM', 'THE ROCKET SLEIGH OVER TRONDHEIM'), end = KAL.t('Alt er levert. God jul!', 'Everything is delivered. Merry Christmas!');
      UI.text(ctx, tag, W / 2, ly + size * 0.72, { size: UI.fitSize(ctx, tag, Math.max(11, size * 0.2), W - 30 * u - tag.length * 3, 800), weight: 800, align: 'center', color: '#ffe6a8', spacing: 3 });
      if (this.ending) UI.text(ctx, end, W / 2, ly + size * 1.1, { size: UI.fitSize(ctx, end, Math.max(13, size * 0.24), W - 30 * u, 800), weight: 800, align: 'center', color: '#ffffff' });
      const st = G.REC.starsTotal();
      if (st > 0) UI.text(ctx, '★ ' + st + ' / ' + G.LEVELS.list.length, W - G.safe.r - 14 * u, G.safe.t + 22 * u, { size: 14 * u, weight: 900, align: 'right', color: '#ffd36a' });
      this.drawButtons(ctx);
    },
    onBack() { G.toCalendar(); },
  }));

  // ---------- level select ----------
  G.scenes.levels = G.menuScene(Object.assign({}, common, {
    enter() { G.audio.music(true, 1); this.layout(); this.focus = Math.max(0, this.lastIdx()); },
    lastIdx() { let k = 0; G.LEVELS.list.forEach((d, i) => { if (G.REC.unlocked(i)) k = i; }); return k; },
    layout() {
      const u = G.u, W = G.W, H = G.H, list = G.LEVELS.list, n = list.length;
      const cols = G.portrait ? 2 : W < 700 * u ? 4 : 5, rows = Math.ceil(n / cols);
      const top = G.safe.t + 70 * u, bot = H - G.safe.b - 16 * u, gap = 10 * u;
      const cw = Math.min(190 * u, (W - G.safe.l - G.safe.r - 30 * u - gap * (cols - 1)) / cols), ch = Math.min(130 * u, (bot - top - gap * (rows - 1)) / rows);
      const x0 = W / 2 - (cw * cols + gap * (cols - 1)) / 2;
      this.buttons = list.map((d, i) => {
        const open = G.REC.unlocked(i);
        return { x: x0 + (i % cols) * (cw + gap), y: top + Math.floor(i / cols) * (ch + gap), w: cw, h: ch, label: '', card: d, i, open, on: open,
          action: () => { if (open) G.setScene('play', { level: d.id }); else G.audio.sfx('back'); } };
      });
      this.buttons.push(backBtn(this));
    },
    render(ctx) {
      const u = G.u, W = G.W;
      UI.dim(ctx, 0.45);
      UI.text(ctx, KAL.t('VELG BANE', 'CHOOSE A LEVEL'), W / 2, G.safe.t + 34 * u, { size: 24 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      for (let i = 0; i < this.buttons.length; i++) {
        const b = this.buttons[i];
        if (!b.card) { UI.button(ctx, b, this.pressedBtn === b, kb && i === this.focus); continue; }
        this.card(ctx, b, this.pressedBtn === b, kb && i === this.focus);
      }
    },
    card(ctx, b, pressed, focused) {
      const u = G.u, d = b.card, r = G.REC.get(d.id), y = b.y + (pressed ? 2 : 0);
      UI.button(ctx, Object.assign({}, b, { label: ' ', y: b.y }), pressed, focused);
      const fs = Math.min(15 * u, b.h * 0.14);
      ctx.globalAlpha = b.open ? 1 : 0.45;
      UI.text(ctx, String(b.i + 1), b.x + 10 * u, y + fs * 1.1, { size: fs * 1.5, weight: 900, color: '#ffd36a' });
      UI.text(ctx, d.name, b.x + b.w / 2, y + b.h * 0.42, { size: UI.fitSize(ctx, d.name, fs * 1.2, b.w - 16 * u, 900), weight: 900, align: 'center' });
      UI.text(ctx, d.place, b.x + b.w / 2, y + b.h * 0.42 + fs * 1.25, { size: UI.fitSize(ctx, d.place, fs * 0.85, b.w - 16 * u, 700), weight: 700, align: 'center', color: '#b8c6ff' });
      if (!b.open) UI.icon(ctx, 'lock', b.x + b.w - 16 * u, y + 16 * u, 8 * u, '#ffffff');
      if (r && r.done) {
        const mc = [null, '#d88a4a', '#d8e2ee', '#ffd34a'][r.medal || 0];
        if (mc) { ctx.fillStyle = mc; ctx.beginPath(); ctx.arc(b.x + 18 * u, y + b.h - 17 * u, 8 * u, 0, Math.PI * 2); ctx.fill(); }
        UI.text(ctx, G.fmtT(r.best), b.x + b.w / 2, y + b.h - 17 * u, { size: fs, weight: 800, align: 'center' });
      }
      if (r && r.star) UI.icon(ctx, 'star', b.x + b.w - 16 * u, y + b.h - 17 * u, 8 * u, '#ffd36a');
      ctx.globalAlpha = 1;
    },
    onBack() { G.setScene('title', {}); },
  }));

  // ---------- settings ----------
  const ASSIST = [['strong', KAL.t('STERK', 'STRONG')], ['normal', KAL.t('VANLIG', 'NORMAL')], ['weak', KAL.t('SVAK', 'WEAK')], ['off', KAL.t('AV', 'OFF')]];
  const QUAL = [['auto', 'AUTO'], ['high', KAL.t('HØY', 'HIGH')], ['medium', KAL.t('MIDDELS', 'MEDIUM')], ['low', KAL.t('LAV', 'LOW')]];
  const ON = KAL.t('PÅ', 'ON'), OFF = KAL.t('AV', 'OFF');
  const cyc = (list, v) => list[(list.findIndex((q) => q[0] === v) + 1) % list.length][0];
  const nm = (list, v) => (list.find((q) => q[0] === v) || list[0])[1];
  G.scenes.settings = G.menuScene(Object.assign({}, common, {
    enter() { this.taps = 0; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.settings;
      const rows = [
        [() => KAL.t('STYREHJELP: ', 'GYRO ASSIST: ') + nm(ASSIST, s.assist), 'sled', () => { s.assist = cyc(ASSIST, s.assist); }],
        [() => KAL.t('KONTROLLER: ', 'CONTROLS: ') + (s.mirror ? KAL.t('SPEILVENDT', 'MIRRORED') : KAL.t('VANLIG', 'NORMAL')), 'mirror', () => { s.mirror = !s.mirror; }],
        [() => KAL.t('SPØKELSE: ', 'GHOST: ') + (s.ghost ? ON : OFF), 'ghost', () => { s.ghost = !s.ghost; }],
        [() => KAL.t('MUSIKK: ', 'MUSIC: ') + s.music, 'music', () => { s.music = (s.music + 2) % 12; if (s.music > 10) s.music = 0; G.audio.applyVolumes(); }],
        [() => KAL.t('LYD: ', 'SOUND: ') + s.sfx, 'sound', () => { s.sfx = (s.sfx + 2) % 12; if (s.sfx > 10) s.sfx = 0; G.audio.applyVolumes(); G.audio.sfx('hook'); }],
        [() => KAL.t('GRAFIKK: ', 'GRAPHICS: ') + nm(QUAL, s.quality), 'gear', () => { s.quality = cyc(QUAL, s.quality); G.applyQuality(true); }],
        [() => KAL.t('VIBRASJON: ', 'VIBRATION: ') + (s.haptics ? ON : OFF), 'radio', () => { s.haptics = !s.haptics; G.vibrate(30); }],
        [() => KAL.t('FULLSKJERM: ', 'FULL SCREEN: ') + (s.fullscreen ? ON : OFF), 'continue', () => { s.fullscreen = !s.fullscreen; }],
      ];
      if (G.REC.starsTotal() >= G.LEVELS.list.length) rows.push([() => KAL.t('GULLSLEDEN: ', 'GOLDEN SLEIGH: ') + (s.gold ? ON : OFF), 'star', () => { s.gold = !s.gold; }]);
      const two = !G.portrait && W > 640 * u;
      const bw = two ? Math.min(300 * u, (W - 70 * u) / 2) : Math.min(W - 40 * u, 340 * u), bh = Math.min(48 * u, (H - G.safe.t - G.safe.b - 140 * u) / (two ? Math.ceil(rows.length / 2) : rows.length) - 9 * u);
      const n = two ? Math.ceil(rows.length / 2) : rows.length, top = G.safe.t + 72 * u;
      this.buttons = rows.map((r, i) => {
        const c = two ? Math.floor(i / n) : 0, k = two ? i % n : i;
        return { x: two ? W / 2 - bw - 6 * u + c * (bw + 12 * u) : W / 2 - bw / 2, y: top + k * (bh + 9 * u), w: bw, h: bh, label: r[0](), icon: r[1], action: () => { r[2](); G.saveSettings(); const f = this.focus; this.layout(); this.focus = f; }, fs: 14 * u };
      });
      this.buttons.forEach((b) => { b.mates = this.buttons; });
      this.buttons.push(backBtn(this));
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      UI.dim(ctx, 0.55);
      UI.text(ctx, KAL.t('INNSTILLINGER', 'SETTINGS'), W / 2, G.safe.t + 34 * u, { size: 24 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
      this.drawButtons(ctx);
      const s = G.settings, info = KAL.t({
        strong: 'Sterk: gyroen retter sleden raskt opp når du slipper.', normal: 'Vanlig: gyroen hjelper, men du må styre selv.',
        weak: 'Svak: sleden holder lenge på hellingen – for viderekomne.', off: 'Av: ingen gyro. Lykke til!',
      }, {
        strong: 'Strong: the gyro quickly rights the sleigh when you let go.', normal: 'Normal: the gyro helps, but you steer yourself.',
        weak: 'Weak: the sleigh keeps its tilt for long – for experts.', off: 'Off: no gyro. Good luck!',
      })[s.assist];
      UI.text(ctx, info, W / 2, H - G.safe.b - 40 * u, { size: UI.fitSize(ctx, info, 12.5 * u, W - 24 * u, 700), weight: 700, align: 'center', color: '#c8d4ff' });
      this.verR = { x: W / 2 - 60 * u, y: H - G.safe.b - 24 * u, w: 120 * u, h: 24 * u };
      UI.text(ctx, KAL.t('versjon ', 'version ') + G.VERSION, W / 2, H - G.safe.b - 14 * u, { size: 11 * u, weight: 600, align: 'center', color: '#6f7ca8' });
    },
    onPointerDown(ptr) {
      if (this.verR && UI.inRect(this.verR, ptr.x, ptr.y)) { if (++this.taps >= 5) { this.taps = 0; G.settings.fps = !G.settings.fps; G.saveSettings(); } return; }
      this.menuDown(ptr);
    },
    onBack() { G.setScene('title', {}); },
  }));

  // ---------- help ----------
  G.scenes.help = G.menuScene(Object.assign({}, common, {
    enter() { this.layout(); },
    layout() { this.buttons = [backBtn(this)]; },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      UI.dim(ctx, 0.62);
      UI.text(ctx, KAL.t('SLIK FLYR DU', 'HOW TO FLY'), W / 2, G.safe.t + 34 * u, { size: 24 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
      const touch = G.input.touchSeen, sw = G.settings.mirror;
      const lines = KAL.en ? [
        touch ? (sw ? 'The left half of the screen fires the RIGHT engine, the right half fires the LEFT.' : 'The left half of the screen fires the LEFT engine, the right half fires the RIGHT.')
          : '← / A fires the left engine, → / D the right. ↑, W or space fires both.',
        'Both engines lift the sleigh. One engine alone tips it: the left engine sends you right, the right one left.',
        'The gyro rights the sleigh again when you let go. How strongly is up to you in Settings.',
        'Fly slowly over a load and the hook picks it up. Lower it into the chimney or the area with the same colour as its ribbon.',
        'The load hangs on a rope and swings. Calm moves = a calm load. The star and the pot can\'t take hard knocks.',
        'Land with both runners on a platform. Green lights = refuelling.',
        'Crash or empty tank: back to the last platform, and 5 seconds are added to your time.',
        'Every level has a golden star hidden somewhere. If you find all ten …',
        'DUEL: 2–4 players fly the same level in turns on one device. The fastest time gets the most points, and the leader flies along as a ghost.',
        'AIR RACE: everyone in the air at once, each on their own device (ideally on the same wifi; over the internet when everyone has their own IP address) or against the CPU. Fly between the flag poles in order – the number is on the flags, and the finish has chequered flags.',
        touch ? 'The back button or the pause button at the top right pauses the game.' : 'Esc = pause, R = restart the level. Gamepad: LB/RB or LT/RT.',
      ] : [
        touch ? (sw ? 'Venstre halvdel av skjermen tenner HØYRE motor, høyre halvdel tenner VENSTRE.' : 'Venstre halvdel av skjermen tenner VENSTRE motor, høyre halvdel tenner HØYRE.')
          : '← / A tenner venstre motor, → / D tenner høyre. ↑, W eller mellomrom tenner begge.',
        'Begge motorene løfter sleden. Én motor alene vipper den: venstre motor sender deg mot høyre, høyre mot venstre.',
        'Gyroen retter sleden opp igjen når du slipper. Hvor sterkt, velger du under Innstillinger.',
        'Fly sakte over en last, så hekter kroken den på. Senk den ned i pipa eller feltet med samme farge som båndet.',
        'Lasten henger i et tau og svinger. Rolige bevegelser = rolig last. Stjerna og gryta tåler ikke harde dunk.',
        'Land med begge meiene på en plattform. Grønne lys = påfylling av drivstoff.',
        'Krasj eller tom tank: tilbake til siste plattform, og 5 sekunder legges til tiden.',
        'Hver bane har en gullstjerne gjemt et sted. Finner du alle ti …',
        'DUELL: 2–4 spillere flyr samme bane etter tur på samme enhet. Raskeste tid får flest poeng, og lederen flyr med som spøkelse.',
        'KAPPFLYGING: alle i lufta samtidig, hver på sin enhet (helst samme wifi; over internett når alle har egen IP-adresse) eller mot CPU. Fly mellom flaggstengene i rekkefølge – nummeret står på flaggene, og målet har rutete flagg.',
        touch ? 'Tilbake-knappen eller pauseknappen øverst til høyre gir pause.' : 'Esc = pause, R = start banen på nytt. Spillkontroll: LB/RB eller LT/RT.',
      ];
      const pw = Math.min(W - 30 * u, 640 * u), fs = Math.min(15 * u, 14 + (u - 1) * 6);
      let y = G.safe.t + 70 * u;
      const wrapped = lines.map((l) => UI.wrap(ctx, l, pw - 40 * u, fs, 700));
      const total = wrapped.reduce((s, w) => s + w.length * fs * 1.3 + fs * 0.55, 0);
      const k = Math.min(1, (H - G.safe.b - y - 20 * u) / (total + 30 * u));
      const f2 = fs * k;
      UI.panel(ctx, W / 2 - pw / 2, y - 10 * u, pw, total * k + 30 * u, 16 * u, 0.6);
      y += 10 * u;
      for (const wl of wrapped) {
        ctx.fillStyle = '#ffb040'; ctx.beginPath(); ctx.arc(W / 2 - pw / 2 + 22 * u, y + f2 * 0.05, 3 * u, 0, Math.PI * 2); ctx.fill();
        for (const l of wl) { UI.text(ctx, l, W / 2 - pw / 2 + 34 * u, y, { size: f2, weight: 700, color: '#eef2ff' }); y += f2 * 1.3; }
        y += f2 * 0.55;
      }
      this.drawButtons(ctx);
    },
    onBack() { G.setScene('title', {}); },
  }));
})();
