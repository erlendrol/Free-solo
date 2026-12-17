'use strict';
/* SCENES — the title (behind the logo a helper nisse keeps watch over one of the nights you have reached), the map of
   the eight nights (stars, how hard, the long night), playing online (make a room or join one with its code, and the
   room itself), help (the rules, the defenders and the creatures you have met) and settings. */
(function () {
  const G = window.G, UI = G.ui, say = G.say, DT = G.DT;

  // ---------- the backdrop: a night the helper plays by itself ----------
  const BACK = (G.BACK = {
    sim: null, world: null, bot: null, t: 0, acc: 0,
    next() {
      let open = 0;
      while (open < G.MAPS.length - 1 && G.CAMP.unlocked(open + 1)) open++;
      const mi = Math.floor(Math.random() * (open + 1));
      this.sim = new G.Sim({ map: G.MAPS[mi].id, level: 0, seed: (Math.random() * 1e9) >>> 0, n: 1 });
      this.bot = new G.Bot(this.sim, 0, 1);
      // the night is already under way when it shows
      for (let i = 0; i < 1500 + Math.random() * 1500; i++) { this.bot.tick(DT); this.sim.step(); this.sim.ev.length = 0; }
      this.world = new G.World(this.sim);
      this.t = 0; this.acc = 0;
      G.fx.reset();
      this.fit();
    },
    fit() {
      if (!this.world) return;
      const w = this.world, M = w.M;
      w.setArea({ x: 0, y: 0, w: G.W, h: G.H });
      w.zoom = G.clamp((Math.max(G.W / M.cols, G.H / M.rows) / w.z0) * 1.04, 1, w.maxZoom());
      w.z = w.z0 * w.zoom;
      w.cx = M.stab.x - (G.portrait ? 0 : 3); w.cy = M.stab.y - 2;
      w.place(); w.settle();
    },
    ensure() { if (!this.sim) this.next(); },
    update(dt) {
      this.ensure();
      const sim = this.sim, F = G.fx;
      this.t += dt;
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= DT) {
        this.acc -= DT;
        this.bot.tick(DT); sim.step();
        for (const e of sim.ev) {
          if (e.e === 'hit') F.snowburst(e.x, e.y, 0.1, 6, 0.8);
          else if (e.e === 'kill') F.puff(e.x, e.y - (e.air ? 0.6 : 0.2), 0, 8, 'rgba(230,236,250,0.85)', 1, 0.1);
          else if (e.e === 'boom') F.sparks(e.x, e.y, 0.3, 20, ['#ff4f6a', '#ffd34a', '#4fd1ff', '#ffffff'], 2.4, 1);
          else if (e.e === 'build' || e.e === 'up') F.puff(e.x, e.y + 0.3, 0, 8, 'rgba(240,246,255,0.9)', 1.2, 0.12);
          else if (e.e === 'stone') F.puff(e.x, e.y - 0.3, 0, 12, 'rgba(150,156,170,0.85)', 1.2, 0.14);
          else if (e.e === 'sunbeam') F.beam(e.x, e.y, G.POWERS.sun.radius);
          else if (e.e === 'ring') F.ring(e.x, e.y + 0.1, e.r, 'rgba(255,226,140,0.85)', 0.6, 0.08);
        }
        sim.ev.length = 0;
        if (sim.s.over) break;
      }
      F.update(dt);
      this.world.update(dt);
      if ((sim.s.over && sim.s.sunrise > 7) || (sim.s.over === 'lose') || this.t > 240) this.next();
      G.audio.update({ fire: 0, wind: 0.35 });
    },
    render(ctx) { this.ensure(); this.world.draw(ctx); this.world.drawSnow(ctx); },
  });
  const vignette = (ctx, a) => {
    const g = ctx.createLinearGradient(0, 0, 0, G.H);
    g.addColorStop(0, `rgba(2,4,16,${0.55 * a})`); g.addColorStop(0.3, 'rgba(2,4,16,0)'); g.addColorStop(0.66, 'rgba(2,4,16,0)'); g.addColorStop(1, `rgba(2,4,16,${0.66 * a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  };
  const backBtn = (scene) => { const u = G.u, s = 44 * u; return { x: G.safe.l + 12 * u, y: G.safe.t + 12 * u, w: s, h: s, icon: 'back', round: true, action: () => scene.onBack(), sfx: 'back' }; };
  const common = {
    update(dt) { BACK.update(dt); if (this.prev) this.prev.world.update(dt); },
    onPointerDown(ptr) { this.menuDown(ptr); G.maybeFullscreen(); },
    onPointerUp(ptr, cancel) { this.menuUp(ptr, cancel); },
    onKey(code, down) { if (down && (code === 'Escape' || code === 'GpB' || code === 'Backspace')) { G.audio.sfx('back'); this.onBack(); return; } this.menuKey(code, down); },
    onResize() { BACK.fit(); this.layout(); },
    backdrop(ctx, dim) { BACK.render(ctx); vignette(ctx, 1); if (dim) UI.dim(ctx, dim); },
  };
  const title = (ctx, s) => UI.text(ctx, s, G.W / 2, G.safe.t + 34 * G.u, { size: UI.fitSize(ctx, s, 24 * G.u, G.W - 140 * G.u, 900), weight: 900, align: 'center', spacing: 3, color: '#e8f2ff' });
  // a little picture of a night (its own map, as dark as it is), drawn in a box
  function preview(mi) {
    const sim = new G.Sim({ map: G.MAPS[mi].id, level: 1, seed: 1, n: 1 });
    const world = new G.World(sim);
    world.fx = false;
    return { mi, sim, world };
  }
  function drawPreview(ctx, pv, r) {
    const w = pv.world;
    if (!w.area || w.area.x !== r.x || w.area.y !== r.y || w.area.w !== r.w || w.area.h !== r.h) w.setArea({ x: r.x, y: r.y, w: r.w, h: r.h });
    ctx.save();
    UI.rr(ctx, r.x, r.y, r.w, r.h, 12 * G.u); ctx.clip();
    ctx.fillStyle = '#060a22'; ctx.fillRect(r.x, r.y, r.w, r.h);
    w.draw(ctx); w.drawSnow(ctx);
    ctx.restore();
    UI.fillRR(ctx, r.x, r.y, r.w, r.h, 12 * G.u, 'rgba(0,0,0,0)', 'rgba(170,200,255,0.45)', 1.5);
  }
  const stars = (ctx, x, y, r, n, gap) => { for (let i = 0; i < 3; i++) { G.starPath(ctx, x + (i - 1) * (gap || r * 2.4), y, r, r * 0.45, 5, -Math.PI / 2); ctx.fillStyle = i < n ? '#ffd34a' : 'rgba(255,255,255,0.18)'; ctx.fill(); } };

  // ---------- title ----------
  G.scenes.title = G.menuScene(Object.assign({}, common, {
    enter() {
      this.t = 0;
      G.audio.music(true, 1);
      if (!BACK.sim) BACK.next(); else BACK.fit();
      this.layout();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, port = G.portrait, sf = G.safe;
      const it = (label, icon, action, primary) => ({ label, icon, action, primary });
      const save = G.store.get('night', null);
      const items = [];
      if (save && save.snap && save.cfg) items.push(it(say('FORTSETT', 'CONTINUE'), 'continue', () => G.setScene('play', { save }), true));
      items.push(it(say('SPILL', 'PLAY'), 'play', () => G.setScene('nights', {}), !items.length));
      items.push(it(say('PÅ NETT', 'ONLINE'), 'net', () => G.setScene('net', {})));
      const small = [
        it(say('HVORDAN', 'HOW TO'), 'help', () => G.setScene('help', {})),
        it(say('INNSTILLINGER', 'SETTINGS'), 'gear', () => G.setScene('settings', {})),
        it(say('KALENDER', 'CALENDAR'), 'cal', () => G.toCalendar()),
      ];
      const gap = 10 * u, put = (q, x, y, w, h, o) => Object.assign(q, { x, y, w, h }, o || {});
      if (port) {
        const w = Math.min(W - sf.l - sf.r - 40 * u, 380 * u), x = W / 2 - w / 2, h1 = 58 * u, h3 = 58 * u;
        let y = H - sf.b - 14 * u - h3 - gap - items.length * (h1 + gap);
        items.forEach((q) => { put(q, x, y, w, h1, { big: true }); y += h1 + gap; });
        const w3 = (w - 2 * gap) / 3;
        small.forEach((q, k) => put(q, x + k * (w3 + gap), y, w3, h3, { stack: true }));
      } else {
        const bh = H < 430 * u ? 46 * u : 52 * u, w = Math.min(230 * u, (W - sf.l - sf.r - 60 * u - 2 * gap) / 3), x0 = W / 2 - (3 * w + 2 * gap) / 2;
        const y0 = H - sf.b - (H < 430 * u ? 10 : 22) * u - 2 * bh - gap;
        const tw = (3 * w + 2 * gap - (items.length - 1) * gap) / items.length;
        items.forEach((q, k) => put(q, x0 + k * (tw + gap), y0, tw, bh));
        small.forEach((q, k) => put(q, x0 + k * (w + gap), y0 + bh + gap, w, bh));
        items.forEach((q) => { q.mates = items; }); small.forEach((q) => { q.mates = small; });
      }
      this.buttons = items.concat(small);
      this.focus = 0;
    },
    update(dt) { this.t += dt; BACK.update(dt); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      this.backdrop(ctx, 0.12);
      const size = Math.min(W / (UI.logoRatio() * 1.2), 96 * u, H * 0.15);
      const ly = G.portrait ? H * 0.17 : Math.max(G.safe.t + size * 0.95, H * 0.19);
      UI.logo(ctx, W / 2, ly, size, this.t);
      const tag = say('VOKT JULEKAKENE TIL SOLA STÅR OPP', 'GUARD THE CHRISTMAS COOKIES TILL THE SUN COMES UP');
      UI.text(ctx, tag, W / 2, ly + size * 0.74, { size: UI.fitSize(ctx, tag, Math.max(11, size * 0.19), W - 30 * u - tag.length * 3, 800), weight: 800, align: 'center', color: '#ffe6b8', spacing: 3 });
      const st = G.CAMP.total();
      if (st > 0) UI.text(ctx, '★ ' + st + ' / ' + G.MAPS.length * 3, W - G.safe.r - 14 * u, G.safe.t + 22 * u, { size: 14 * u, weight: 900, align: 'right', color: '#ffd36a' });
      this.drawButtons(ctx);
    },
    onBack() { G.toCalendar(); },
  }));

  // ---------- the eight nights ----------
  G.scenes.nights = G.menuScene(Object.assign({}, common, {
    enter(p) {
      const P = G.CAMP.progress();
      let last = 0;
      while (last < G.MAPS.length - 1 && G.CAMP.unlocked(last + 1)) last++;
      // the first night not won yet (or the one just played)
      let mi = p && p.mi != null ? +p.mi : -1;
      if (mi < 0) { mi = 0; while (mi < last && P.stars[mi] > 0) mi++; }
      this.level = G.clamp(G.store.get('level', 1) | 0, 0, 2);
      this.pick(mi, true);
    },
    pick(mi, quiet) {
      this.mi = mi;
      if (!this.prev || this.prev.mi !== mi) this.prev = preview(mi);
      if (!quiet) G.audio.sfx('blip');
      const f = this.focus;
      this.layout();
      if (!quiet) this.focus = f;
    },
    play(endless) {
      if (!G.CAMP.unlocked(this.mi)) { G.audio.sfx('no'); return; }
      G.store.set('level', this.level);
      G.store.del('night');
      G.setScene('play', { mi: this.mi, level: this.level, mode: endless ? 'endless' : 'camp' });
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, port = W < H * 1.05;
      const b = [backBtn(this)], n = G.MAPS.length, gap = 8 * u;
      const top = sf.t + 64 * u;
      let grid, pv, info;
      if (port) {
        const w = W - sf.l - sf.r - 24 * u, x = sf.l + 12 * u;
        const gh = Math.min(140 * u, (H - top) * 0.24);
        grid = { x, y: H - sf.b - 12 * u - gh, w, h: gh, cols: 4 };
        const ph = Math.min((w * 15) / 24, (grid.y - top - 190 * u));
        pv = { x, y: top, w: Math.min(w, (ph * 24) / 15), h: ph };
        pv.x = W / 2 - pv.w / 2;
        info = { x, y: pv.y + pv.h + 10 * u, w, h: grid.y - (pv.y + pv.h + 10 * u) - 10 * u };
      } else {
        const lw = Math.min(360 * u, (W - sf.l - sf.r) * 0.38);
        grid = { x: sf.l + 16 * u, y: top, w: lw, h: H - sf.b - 16 * u - top, cols: 2 };
        const rx = grid.x + lw + 16 * u, rw = W - sf.r - 16 * u - rx;
        const ph = Math.min((rw * 15) / 24, (H - sf.b - top) - 170 * u);
        pv = { x: rx + rw / 2 - (ph * 24) / 15 / 2, y: top, w: (ph * 24) / 15, h: ph };
        info = { x: rx, y: pv.y + pv.h + 10 * u, w: rw, h: H - sf.b - 12 * u - (pv.y + pv.h + 10 * u) };
      }
      this.pv = pv; this.info = info;
      const rows = Math.ceil(n / grid.cols), cw = (grid.w - (grid.cols - 1) * gap) / grid.cols, ch = Math.min(84 * u, (grid.h - (rows - 1) * gap) / rows);
      for (let i = 0; i < n; i++) {
        const x = grid.x + (i % grid.cols) * (cw + gap), y = grid.y + Math.floor(i / grid.cols) * (ch + gap);
        b.push({ x, y, w: cw, h: ch, label: ' ', night: i, sfx: null, action: () => this.pick(i), draw: (c, q, pr, fo) => this.drawNight(c, q, pr, fo) });
      }
      // how hard, and play
      const lh = 40 * u, bh = 50 * u;
      const lw3 = Math.min(130 * u, (info.w - 2 * gap) / 3), lx = info.x + info.w / 2 - (3 * lw3 + 2 * gap) / 2;
      const ly = info.y + info.h - bh - gap - lh;
      const lv = G.LEVELS.map((L, k) => ({ x: lx + k * (lw3 + gap), y: ly, w: lw3, h: lh, label: L.name(), fs: 13 * u, level: k, sfx: 'blip', action: () => { this.level = k; G.store.set('level', k); } }));
      lv.forEach((q) => { q.mates = lv; });
      const open = G.CAMP.unlocked(this.mi), long = G.CAMP.endlessOpen(this.mi);
      const pw = long ? Math.min(220 * u, (info.w - gap) / 2) : Math.min(300 * u, info.w);
      const px = info.x + info.w / 2 - (long ? pw + gap / 2 : pw / 2);
      const play = { x: px, y: ly + lh + gap, w: pw, h: bh, primary: open, on: open, icon: open ? 'play' : 'lock', label: say('NATT ', 'NIGHT ') + (this.mi + 1), action: () => this.play(false), sfx: null };
      const pl = [play];
      if (long) pl.push({ x: px + pw + gap, y: play.y, w: pw, h: bh, icon: 'star', label: say('LANGNATT', 'LONG NIGHT'), action: () => this.play(true), sfx: null });
      pl.forEach((q) => { q.mates = pl; });
      this.buttons = b.concat(lv, pl);
      this.focus = this.buttons.indexOf(play);
    },
    drawNight(ctx, q, pr, fo) {
      const u = G.u, i = q.night, open = G.CAMP.unlocked(i), on = i === this.mi, st = G.CAMP.stars(i);
      UI.button(ctx, Object.assign({}, q, { on: open }), pr, fo || on);
      if (on) UI.fillRR(ctx, q.x + 2, q.y + 2, q.w - 4, q.h - 4, 10 * u, 'rgba(255,211,106,0.12)', '#ffd36a', 2);
      const nm = G.MAPS[i].name(), fs = Math.min(13 * u, q.h * 0.2);
      UI.text(ctx, String(i + 1), q.x + 12 * u, q.y + q.h * 0.36, { size: Math.min(26 * u, q.h * 0.4), weight: 900, color: open ? '#ffe39a' : '#7a84a8' });
      UI.text(ctx, open ? nm : '???', q.x + 12 * u, q.y + q.h * 0.74, { size: UI.fitSize(ctx, open ? nm : '???', fs, q.w - 20 * u, 800), weight: 800, color: open ? '#e8eeff' : '#7a84a8' });
      if (!open) UI.icon(ctx, 'lock', q.x + q.w - 20 * u, q.y + q.h * 0.36, 9 * u, '#7a84a8');
      else stars(ctx, q.x + q.w - 30 * u, q.y + q.h * 0.36, Math.min(7 * u, q.h * 0.1), st, Math.min(15 * u, q.h * 0.2));
    },
    render(ctx) {
      const u = G.u, W = G.W, i = this.mi;
      this.backdrop(ctx, 0.55);
      title(ctx, say('NETTENE', 'THE NIGHTS'));
      const open = G.CAMP.unlocked(i), D = G.MAPS[i], pv = this.pv, inf = this.info;
      if (open) drawPreview(ctx, this.prev, pv);
      else { UI.panel(ctx, pv.x, pv.y, pv.w, pv.h, 12 * u, 0.7); UI.icon(ctx, 'lock', pv.x + pv.w / 2, pv.y + pv.h / 2, 30 * u, '#8a94b8'); }
      // what the night is
      const nm = say('NATT ', 'NIGHT ') + (i + 1) + ' · ' + (open ? D.name() : '???');
      let y = inf.y + 14 * u;
      UI.text(ctx, nm, inf.x + inf.w / 2, y, { size: UI.fitSize(ctx, nm, 19 * u, inf.w, 900), weight: 900, align: 'center', color: '#ffe39a', spacing: 1 });
      y += 24 * u;
      const sub = open ? D.sub() : say('Vinn natt ', 'Win night ') + i + say(' først.', ' first.');
      const room = this.buttons.find((q) => q.level === 0).y - y - 6 * u;
      const lines = UI.wrap(ctx, sub, inf.w - 10 * u, 13 * u, 700);
      lines.slice(0, Math.max(1, Math.floor(room / (17 * u)) - 1)).forEach((l) => { UI.text(ctx, l, inf.x + inf.w / 2, y, { size: 13 * u, weight: 700, align: 'center', color: '#dfe6ff' }); y += 17 * u; });
      const best = G.CAMP.endlessBest(i), lv = G.CAMP.level(i);
      const rec = (G.CAMP.stars(i) ? say('Beste: ', 'Best: ') + '★'.repeat(G.CAMP.stars(i)) + (lv >= 0 ? ' (' + G.LEVELS[lv].name() + ')' : '') : '') + (best ? '   ·   ' + say('LANGNATT: ', 'LONG NIGHT: ') + best + say(' bølger', ' waves') : '');
      if (rec && y < this.buttons.find((q) => q.level === 0).y - 8 * u) UI.text(ctx, rec, inf.x + inf.w / 2, y + 2 * u, { size: UI.fitSize(ctx, rec, 12 * u, inf.w, 800), weight: 800, align: 'center', color: '#9fd0ff' });
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      this.buttons.forEach((b, k) => {
        if (b.hidden) return;
        if (b.draw) b.draw(ctx, b, this.pressedBtn === b, kb && k === this.focus);
        else UI.button(ctx, b, this.pressedBtn === b, (kb && k === this.focus) || b.level === this.level);
      });
    },
    onBack() { G.setScene('title', {}); },
  }));

  // ---------- online: make a room or join one ----------
  G.scenes.net = G.menuScene(Object.assign({}, common, {
    enter(p) {
      this.msg = (p && p.msg) || null; this.code = ''; this.prev = null;
      const N = G.nattvakt;
      if (N && (N.host || N.status === 'lobby')) { G.setScene('room', {}); return; }
      this.view = N ? 'connecting' : 'menu';
      if (N) this.code = N.code;
      if (!G.Net.supported()) this.msg = say('Denne nettleseren kan dessverre ikke spille på nett.', 'Sorry, this browser cannot play online.');
      this.layout();
    },
    go(view, msg) { this.view = view; this.msg = msg || null; this.focus = 0; this.layout(); },
    leave() {
      if (G.nattvakt) G.nattvakt.close();
      if (this.view === 'menu') G.setScene('title', {});
      else this.go('menu');
    },
    onBack() { this.leave(); },
    makeRoom() {
      if (!G.Net.supported()) return;
      G.nattvakt = G.VaktSession.host();
      G.setScene('room', {});
    },
    joinRoom() {
      if (this.code.length !== 4 || !G.Net.supported()) return;
      G.nattvakt = G.VaktSession.join(this.code);
      this.go('connecting');
    },
    onNetFail(why) { this.go('code', (G.NET_WHY[why] || G.NET_WHY.noconnect)(this.code)); this.code = ''; },
    onNetLost(why) { this.go('menu', (why === 'bye' ? G.NET_WHY.bye : G.NET_WHY.lost)()); },
    onKey(code, down) {
      if (!down) return;
      if (code === 'Escape' || code === 'GpB' || (code === 'Backspace' && this.view !== 'code')) { G.audio.sfx('back'); this.onBack(); return; }
      if (this.view === 'code') {
        const d = /^(Digit|Numpad)(\d)$/.exec(code);
        if (d) { this.digit(d[2]); return; }
        if (code === 'Backspace') { this.code = this.code.slice(0, -1); this.msg = null; return; }
        if ((code === 'Enter' || code === 'NumpadEnter') && this.code.length === 4) { this.joinRoom(); return; }
      }
      this.menuKey(code, down);
    },
    digit(d) {
      if (this.code.length >= 4) return;
      this.code += d; this.msg = null;
      G.audio.sfx('blip');
      if (this.code.length === 4) this.joinRoom();
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, b = [backBtn(this)];
      if (this.view === 'menu') {
        const bw = Math.min(300 * u, W - 40 * u), bh = 56 * u, x = (W - bw) / 2;
        const y = Math.min(H - sf.b - 2 * bh - 30 * u, Math.max(H * 0.56, sf.t + 200 * u));
        b.push({ x, y, w: bw, h: bh, label: say('LAG ROM', 'MAKE A ROOM'), icon: 'flag', primary: true, big: true, action: () => this.makeRoom() });
        b.push({ x, y: y + bh + 12 * u, w: bw, h: bh, label: say('BLI MED', 'JOIN'), icon: 'net', big: true, action: () => this.go('code') });
      } else if (this.view === 'code') {
        const K = this.keypad();
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].forEach((k, i) => {
          const o = { x: K.x + (i % 3) * (K.k + K.g), y: K.y + Math.floor(i / 3) * (K.k + K.g), w: K.k, h: K.k, label: k, fs: K.k * 0.38, sfx: 'blip' };
          if (k === '⌫') Object.assign(o, { sfx: 'back', action: () => { this.code = this.code.slice(0, -1); this.msg = null; } });
          else if (k === 'OK') Object.assign(o, { primary: true, label: () => (this.code.length === 4 ? 'OK' : '·'), action: () => this.joinRoom() });
          else o.action = () => this.digit(k);
          b.push(o);
        });
      } else {
        const bw = Math.min(260 * u, W - 40 * u);
        b.push({ x: (W - bw) / 2, y: H * 0.62, w: bw, h: 50 * u, label: say('AVBRYT', 'CANCEL'), icon: 'back', sfx: 'back', action: () => this.leave() });
      }
      this.buttons = b;
      const k = b.findIndex((q) => q.primary);
      this.focus = k < 0 ? 0 : k;
    },
    keypad() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe;
      if (G.portrait) {
        const top = H * 0.4, g = 10 * u, k = Math.min(78 * u, (W - sf.l - sf.r - 40 * u - 2 * g) / 3, (H - sf.b - 16 * u - top - 3 * g) / 4);
        return { x: (W - 3 * k - 2 * g) / 2, y: top, k, g, bx: W / 2, by: H * 0.28 };
      }
      const g = 9 * u, k = Math.min(72 * u, (H - sf.t - sf.b - 40 * u - 3 * g) / 4);
      const x = Math.max(W * 0.55, W - sf.r - 40 * u - 3 * k - 2 * g);
      return { x, y: (H - 4 * k - 3 * g) / 2 + 10 * u, k, g, bx: x / 2 + sf.l / 2, by: H * 0.5 };
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, t = G.sceneTime;
      this.backdrop(ctx, 0.6);
      const line = (txt, y, o) => UI.text(ctx, txt, (o && o.x) || W / 2, y, Object.assign({ size: UI.fitSize(ctx, txt, 14 * u, ((o && o.w) || W) - 40 * u, 700), weight: 700, align: 'center', color: '#c8d4ff' }, o || {}));
      if (this.view === 'menu') {
        title(ctx, say('PÅ NETT', 'ONLINE'));
        const y = this.buttons[1].y - 150 * u;
        if (this.msg) line(this.msg, y, { color: '#ffb0a0', weight: 800 });
        else line(say('Vokt stabburet sammen, hver på sin mobil eller sitt nettbrett.', 'Guard the storehouse together, each on your own phone or tablet.'), y);
        line(say('Helst på samme wifi – over internett går det når alle har egen IP-adresse.', 'Ideally on the same wifi – over the internet it works when everyone has their own IP address.'), y + 24 * u);
        line(say('Én lager rom – de andre blir med med koden.', 'One makes a room – the others join with the code.'), y + 48 * u);
        const lc = say('To til fire nisser: hver har sin egen grøt, men kakene og forsvarerne er felles.', 'Two to four nisses: each has their own porridge, but the cookies and the defenders are shared.');
        line(lc, y + 76 * u, { color: '#a8b4e0', size: UI.fitSize(ctx, lc, 12.5 * u, W - 40 * u, 700) });
      } else if (this.view === 'code') {
        const K = this.keypad();
        title(ctx, say('BLI MED', 'JOIN'));
        line(say('Skriv romkoden fra verten', 'Type the room code from the host'), K.by - 64 * u, { x: K.bx, w: G.portrait ? W : K.x * 2 });
        const bw = 54 * u, bh = 66 * u, gap = 12 * u, x0 = K.bx - (4 * bw + 3 * gap) / 2;
        for (let i = 0; i < 4; i++) {
          const x = x0 + i * (bw + gap), on = i === this.code.length;
          UI.fillRR(ctx, x, K.by - bh / 2, bw, bh, 10 * u, 'rgba(8,14,44,0.8)', on && Math.sin(t * 6) > 0 ? '#ffd36a' : 'rgba(170,200,255,0.4)', on ? 2 : 1);
          if (this.code[i]) UI.text(ctx, this.code[i], x + bw / 2, K.by + 2 * u, { size: 38 * u, weight: 900, align: 'center' });
        }
        if (this.msg) line(this.msg, K.by + bh / 2 + 30 * u, { x: K.bx, w: G.portrait ? W : K.x * 2, color: '#ffb0a0', weight: 800 });
      } else {
        UI.text(ctx, say('ROM ', 'ROOM ') + this.code, W / 2, H * 0.36, { size: 28 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
        line(say('Kobler til verten ', 'Connecting to the host ') + '.'.repeat(1 + (Math.floor(t * 3) % 3)), H * 0.36 + 44 * u);
      }
      this.drawButtons(ctx);
    },
  }));

  // ---------- the room: who is in, which night, how hard; the host starts it ----------
  G.scenes.room = G.menuScene(Object.assign({}, common, {
    enter() {
      const N = (this.N = G.nattvakt);
      if (!N) { G.setScene('net', {}); return; }
      this.prev = null;
      this.layout();
    },
    onBack() { if (this.N) this.N.close(); G.setScene('net', {}); },
    onNetLobby() { const f = this.focus; this.layout(); this.focus = Math.min(f, this.buttons.length - 1); },
    onNetLeave() { this.onNetLobby(); },
    onNetAway() { this.onNetLobby(); },
    onNetFail(why) { G.setScene('net', { msg: (G.NET_WHY[why] || G.NET_WHY.noconnect)(this.N ? this.N.code : '') }); },
    onNetLost(why) { G.setScene('net', { msg: (why === 'bye' ? G.NET_WHY.bye : G.NET_WHY.lost)() }); },
    layout() {
      const N = this.N, u = G.u, W = G.W, H = G.H, sf = G.safe, port = W < H * 1.05;
      const b = [backBtn(this)];
      if (!N || !N.setup) { this.buttons = b; return; }
      const st = N.setup, host = N.host, gap = 8 * u;
      if (!this.prev || this.prev.mi !== st.mi) this.prev = preview(st.mi);
      const top = sf.t + 70 * u;
      // the seats, the picture of the night, and the settings below
      let seats, pv, opt;
      if (port) {
        const w = Math.min(W - 24 * u, 520 * u), x = W / 2 - w / 2;
        seats = { x, y: top + 34 * u, w, h: 4 * 30 * u };
        const ph = Math.min((w * 15) / 24, H * 0.22);
        pv = { x: W / 2 - (ph * 24) / 15 / 2, y: seats.y + seats.h + 10 * u, w: (ph * 24) / 15, h: ph };
        opt = { x, y: pv.y + pv.h + 12 * u, w };
      } else {
        const lw = Math.min(330 * u, (W - sf.l - sf.r) * 0.36), x = sf.l + 20 * u;
        seats = { x, y: top + 34 * u, w: lw, h: 4 * 30 * u };
        const rx = x + lw + 20 * u, rw = W - sf.r - 20 * u - rx, ph = Math.min((rw * 15) / 24, H - sf.b - top - 160 * u);
        pv = { x: rx + rw / 2 - (ph * 24) / 15 / 2, y: top, w: (ph * 24) / 15, h: ph };
        opt = { x: rx, y: pv.y + pv.h + 10 * u, w: rw };
      }
      this.seatsR = seats; this.pv = pv;
      const bh = 40 * u, aw = 44 * u, mw = Math.min(opt.w - 2 * aw - 2 * gap, 300 * u), cx = opt.x + opt.w / 2;
      const row = (y, label, prev, next) => {
        const r = [];
        if (host) r.push({ x: cx - mw / 2 - gap - aw, y, w: aw, h: bh, icon: 'left', sfx: 'blip', action: prev });
        r.push({ x: cx - mw / 2, y, w: mw, h: bh, label, fs: 14 * u, sfx: host ? 'blip' : null, action: host ? next : () => {} });
        if (host) r.push({ x: cx + mw / 2 + gap, y, w: aw, h: bh, icon: 'right', sfx: 'blip', action: next });
        return r;
      };
      const nM = G.MAPS.length;
      b.push(...row(opt.y, () => say('NATT ', 'NIGHT ') + (st.mi + 1) + ' · ' + G.MAPS[st.mi].name(), () => N.setOpt('mi', (st.mi + nM - 1) % nM), () => N.setOpt('mi', (st.mi + 1) % nM)));
      b.push(...row(opt.y + bh + gap, () => G.LEVELS[st.level].name(), () => N.setOpt('level', (st.level + 2) % 3), () => N.setOpt('level', (st.level + 1) % 3)));
      b.push(...row(opt.y + 2 * (bh + gap), () => (st.endless ? say('LANGNATT: PÅ', 'LONG NIGHT: ON') : say('LANGNATT: AV', 'LONG NIGHT: OFF')), () => N.setOpt('endless', !st.endless), () => N.setOpt('endless', !st.endless)));
      const sy = opt.y + 3 * (bh + gap) + 6 * u, sw = Math.min(300 * u, opt.w);
      if (host) {
        const can = N.players() >= 2;
        b.push({ x: cx - sw / 2, y: Math.min(sy, H - sf.b - 60 * u), w: sw, h: 52 * u, primary: can, on: can, big: true, icon: 'play', label: say('START NATTA', 'START THE NIGHT'), action: () => { if (!N.start()) G.audio.sfx('no'); } });
      }
      this.startY = sy;
      this.buttons = b;
      const k = b.findIndex((q) => q.primary);
      this.focus = k < 0 ? 0 : k;
    },
    render(ctx) {
      const N = this.N, u = G.u, W = G.W, H = G.H;
      this.backdrop(ctx, 0.6);
      if (!N || !N.setup) { title(ctx, say('ROM', 'ROOM')); this.drawButtons(ctx); return; }
      title(ctx, say('ROM ', 'ROOM ') + N.code);
      const R = this.seatsR;
      const head = N.host ? say('Gi koden ', 'Give the code ') + N.code + say(' til de andre', ' to the others') : say('Verten velger natt og starter', 'The host picks the night and starts');
      UI.text(ctx, head, R.x + R.w / 2, R.y - 18 * u, { size: UI.fitSize(ctx, head, 14 * u, R.w, 800), weight: 800, align: 'center', color: '#ffe6a8' });
      UI.panel(ctx, R.x, R.y - 4 * u, R.w, R.h + 8 * u, 12 * u, 0.6);
      const cols = ['#d1262f', '#2b6fd1', '#2f9a4a', '#c88a12'];
      let k = 0;
      N.seats.forEach((q, i) => {
        const y = R.y + i * 30 * u + 15 * u, on = q.kind !== 'off';
        if (on) G.ICON.head(ctx, R.x + 22 * u, y + 2 * u, 8 * u, cols[k++]);
        const nm = on ? G.netPlayerName(q, i) + (i === N.me ? say(' (DEG)', ' (YOU)') : '') + (q.kind === 'host' ? say(' · VERT', ' · HOST') : '') + (q.away ? say(' · BORTE', ' · AWAY') : '') : say('– ledig –', '– empty –');
        UI.text(ctx, nm, R.x + 42 * u, y, { size: UI.fitSize(ctx, nm, 14 * u, R.w - 50 * u, 800), weight: 800, color: on ? '#ffffff' : '#7a84a8' });
      });
      drawPreview(ctx, this.prev, this.pv);
      this.drawButtons(ctx);
      if (N.host && N.players() < 2) { const t = say('Venter på at noen blir med …', 'Waiting for someone to join …'); UI.text(ctx, t, W / 2, Math.min(this.startY + 72 * u, H - G.safe.b - 12 * u), { size: 13 * u, weight: 700, align: 'center', color: '#c8d4ff' }); }
      if (!N.host) { const t = say('Venter på at verten starter natta', 'Waiting for the host to start the night') + ' ' + '.'.repeat(1 + (Math.floor(G.sceneTime * 3) % 3)); UI.text(ctx, t, W / 2, Math.min(this.startY + 20 * u, H - G.safe.b - 16 * u), { size: 14 * u, weight: 800, align: 'center', color: '#c8d4ff' }); }
    },
  }));

  // ---------- settings ----------
  const QUAL = [['auto', 'AUTO'], ['high', say('HØY', 'HIGH')], ['medium', say('MIDDELS', 'MEDIUM')], ['low', say('LAV', 'LOW')]];
  const ON = say('PÅ', 'ON'), OFF = say('AV', 'OFF');
  const cyc = (list, v) => list[(list.findIndex((q) => q[0] === v) + 1) % list.length][0];
  const nm = (list, v) => (list.find((q) => q[0] === v) || list[0])[1];
  G.scenes.settings = G.menuScene(Object.assign({}, common, {
    enter() { this.taps = 0; this.confirm = 0; this.prev = null; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H, s = G.settings;
      const rows = [
        [() => say('MUSIKK: ', 'MUSIC: ') + s.music, 'music', () => { s.music = (s.music + 2) % 12; if (s.music > 10) s.music = 0; G.audio.applyVolumes(); }],
        [() => say('LYD: ', 'SOUND: ') + s.sfx, 'sound', () => { s.sfx = (s.sfx + 2) % 12; if (s.sfx > 10) s.sfx = 0; G.audio.applyVolumes(); G.audio.sfx('ring', { lv: 1 }); }],
        [() => say('GRAFIKK: ', 'GRAPHICS: ') + nm(QUAL, s.quality), 'gear', () => { s.quality = cyc(QUAL, s.quality); G.applyQuality(true); }],
        [() => say('VIBRASJON: ', 'VIBRATION: ') + (s.haptics ? ON : OFF), 'radio', () => { s.haptics = !s.haptics; G.vibrate(30); }],
        [() => say('FULLSKJERM: ', 'FULL SCREEN: ') + (s.fullscreen ? ON : OFF), 'continue', () => { s.fullscreen = !s.fullscreen; }],
        [() => (this.confirm ? say('TRYKK IGJEN FOR Å SLETTE', 'TAP AGAIN TO ERASE') : say('NULLSTILL NETTENE', 'RESET THE NIGHTS')), 'restart', () => {
          if (!this.confirm) { this.confirm = 1; return; }
          this.confirm = 0; for (const k of ['camp', 'night', 'seen', 'tips', 'level', 'lastPick']) G.store.del(k); G.audio.sfx('back');
        }],
      ];
      const two = !G.portrait && W > 640 * u;
      const n = two ? Math.ceil(rows.length / 2) : rows.length, top = G.safe.t + 72 * u;
      const bw = two ? Math.min(300 * u, (W - 70 * u) / 2) : Math.min(W - 40 * u, 340 * u), bh = Math.min(48 * u, (H - G.safe.t - G.safe.b - 140 * u) / n - 9 * u);
      this.buttons = rows.map((r, i) => {
        const c = two ? Math.floor(i / n) : 0, k = two ? i % n : i;
        return { x: two ? W / 2 - bw - 6 * u + c * (bw + 12 * u) : W / 2 - bw / 2, y: top + k * (bh + 9 * u), w: bw, h: bh, label: r[0], icon: r[1], action: () => { if (r[1] !== 'restart') this.confirm = 0; r[2](); G.saveSettings(); const f = this.focus; this.layout(); this.focus = f; }, fs: 14 * u };
      });
      this.buttons.forEach((b) => { b.mates = this.buttons; });
      this.buttons.push(backBtn(this));
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      this.backdrop(ctx, 0.55);
      title(ctx, say('INNSTILLINGER', 'SETTINGS'));
      this.drawButtons(ctx);
      this.verR = { x: W / 2 - 60 * u, y: H - G.safe.b - 26 * u, w: 120 * u, h: 26 * u };
      UI.text(ctx, say('versjon ', 'version ') + G.VERSION, W / 2, H - G.safe.b - 14 * u, { size: 11 * u, weight: 600, align: 'center', color: '#8a96c0' });
    },
    onPointerDown(ptr) {
      if (this.verR && UI.inRect(this.verR, ptr.x, ptr.y)) { if (++this.taps >= 5) { this.taps = 0; G.settings.fps = !G.settings.fps; G.saveSettings(); } return; }
      this.menuDown(ptr);
    },
    onBack() { G.setScene('title', {}); },
  }));

  // ---------- help ----------
  G.scenes.help = G.menuScene(Object.assign({}, common, {
    // pages 0..nRules-1: the rules (more than one page only on a small screen), then the defenders, then the creatures
    enter() { this.page = 0; this.nRules = 1; this.prev = null; this.layout(); },
    layout() {
      const u = G.u, W = G.W, H = G.H;
      const label = () => { const p = this.page - this.nRules; return p < 0 ? (this.page < this.nRules - 1 ? say('MER  ›', 'MORE  ›') : say('FORSVARERNE  ›', 'DEFENDERS  ›')) : p === 0 ? say('VETTENE  ›', 'CREATURES  ›') : say('REGLENE  ›', 'THE RULES  ›'); };
      const nb = { x: W - G.safe.r - 12 * u - 170 * u, y: G.safe.t + 12 * u, w: 170 * u, h: 44 * u, label, action: () => { this.page = (this.page + 1) % (this.nRules + 2); }, fs: 13 * u };
      this.navLow = W < 900 * u;
      if (this.navLow) { nb.w = Math.min(W - 40 * u, 260 * u); nb.x = W / 2 - nb.w / 2; nb.y = H - G.safe.b - 12 * u - nb.h; }
      this.buttons = [backBtn(this), nb];
      this.focus = 1;
    },
    lines() {
      const touch = G.input.touchSeen;
      return [
        say('Vettene følger veiene inn mot stabburet for å stjele julekakene. Hver vette som kommer fram, tar med seg kaker. Hold ut til sola står opp!', 'The creatures follow the roads to the storehouse to steal the Christmas cookies. Every creature that gets there takes cookies with it. Hold out until the sun comes up!'),
        say('Trykk på en ledig snøflekk for å sette opp en forsvarer. Forsvarerne koster grøt, og du får grøt for hver vette som blir jaget bort.', 'Tap a free patch of snow to put up a defender. Defenders cost porridge, and you get porridge for every creature chased off.'),
        say('Natta er mørk: forsvarerne ser bare vetter som står i lys. Lykter, bål og nissen din lyser opp. Klokketårn og grøtgryter virker i mørket også.', 'The night is dark: defenders only see creatures that stand in light. Lanterns, fires and your nisse light things up. Bell towers and porridge pots work in the dark too.'),
        say('Trykk på en forsvarer for å oppgradere den, selge den eller velge hvem den sikter på. På nivå 3 får hver forsvarer en kraft av sitt eget slag.', 'Tap a defender to upgrade it, sell it or choose who it aims at. At level 3 every defender gets a power of its own.'),
        say('Nissen din går dit du vil: trykk på ham og så på kartet, eller rett på veien. Han kaster snøballer og lyser opp rundt seg. Blir han slått ned, er han tilbake om litt.', 'Your nisse goes where you want: tap him and then the map, or just tap the road. He throws snowballs and lights up around him. If he is knocked down, he is back in a moment.'),
        say('KIMING lamslår alle vettene på bakken en stund. MORGENGRY sender en solstråle der du trykker – den svir mest på troll og drauger. Begge må lades opp igjen etterpå.', 'PEAL stuns every creature on the ground for a while. DAYBREAK sends a sunbeam where you tap – it hurts trolls and draugs the most. Both need time to charge again.'),
        say('START begynner natta. NESTE henter neste bølge med en gang og gir ekstra grøt for tida du sparer. Ved soloppgang blir trolla til stein, og resten flykter.', 'START begins the night. NEXT brings the next wave at once and pays extra porridge for the time you save. At sunrise the trolls turn to stone and the rest run away.'),
        say('Tre stjerner om nesten alle kakene er berget. Når en natt er vunnet, åpner neste natt – og LANGNATT, der bølgene aldri tar slutt.', 'Three stars if nearly all the cookies are saved. When a night is won, the next night opens – and THE LONG NIGHT, where the waves never end.'),
        touch ? say('To fingre zoomer og flytter kartet. Knappen oppe til høyre setter farten: 1×, 2× eller 3×.', 'Two fingers zoom and move the map. The button at the top right sets the speed: 1×, 2× or 3×.')
          : say('Musehjulet zoomer. 1–7 bygger, mellomrom er NESTE, Q er KIMING, W er MORGENGRY, H velger nissen, F setter farten, Esc gir pause. Spillkontroll: A velger, X KIMING, Y MORGENGRY, LB nissen, RB farten.', 'The mouse wheel zooms. 1–7 build, Space is NEXT, Q is PEAL, W is DAYBREAK, H picks the nisse, F sets the speed, Esc pauses. Gamepad: A picks, X PEAL, Y DAYBREAK, LB the nisse, RB the speed.'),
        say('PÅ NETT vokter dere stabburet sammen. Hver har sin egen grøt og sin egen nisse, men kakene og forsvarerne er felles.', 'ONLINE you guard the storehouse together. Each has their own porridge and their own nisse, but the cookies and the defenders are shared.'),
      ];
    },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H;
      this.backdrop(ctx, 0.62);
      const pg = this.page - this.nRules;
      title(ctx, pg < 0 ? say('SLIK SPILLER DU', 'HOW TO PLAY') : pg === 0 ? say('FORSVARERNE', 'THE DEFENDERS') : say('VETTENE', 'THE CREATURES'));
      const pw = Math.min(W - 24 * u, (W > H ? 920 : 680) * u), x0 = W / 2 - pw / 2;
      let y = G.safe.t + 70 * u;
      const room = H - G.safe.b - y - 14 * u - (this.navLow ? 62 * u : 0);
      if (pg < 0) {
        const fs0 = Math.min(15 * u, 14 + (u - 1) * 6), lines = this.lines();
        const height = (wr, f) => wr.reduce((s, w) => s + w.length * f * 1.3 + f * 0.5, 0);
        let f2 = fs0, wr = lines.map((l) => UI.wrap(ctx, l, pw - 46 * u, f2, 700));
        const k = Math.min(1, (room - 26 * u) / height(wr, f2));
        if (k < 1) { f2 = Math.max(Math.min(12, fs0), fs0 * k); wr = lines.map((l) => UI.wrap(ctx, l, pw - 46 * u, f2, 700)); }
        const pack = (lim) => {
          const out = [[]];
          let hh = 0;
          for (const w of wr) {
            const h1 = w.length * f2 * 1.3 + f2 * 0.5;
            if (hh + h1 > lim && out[out.length - 1].length) { out.push([]); hh = 0; }
            out[out.length - 1].push(w); hh += h1;
          }
          return out;
        };
        const most = room - 26 * u;
        let pages = pack(most);
        if (pages.length > 1) {
          const n = pages.length;
          for (let lim = height(wr, f2) / n; lim < most; lim *= 1.04) { const q = pack(lim); if (q.length <= n) { pages = q; break; } }
        }
        if (this.nRules !== pages.length) { this.nRules = pages.length; this.page = Math.min(this.page, this.nRules - 1); }
        const wr2 = pages[Math.min(this.page, pages.length - 1)];
        UI.panel(ctx, x0, y - 8 * u, pw, height(wr2, f2) + 22 * u, 16 * u, 0.6);
        y += 10 * u;
        for (const wl of wr2) {
          ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.arc(x0 + 20 * u, y, 3 * u, 0, Math.PI * 2); ctx.fill();
          for (const l of wl) { UI.text(ctx, l, x0 + 32 * u, y, { size: f2, weight: 700, color: '#eef2ff' }); y += f2 * 1.3; }
          y += f2 * 0.5;
        }
      } else {
        // the defenders, or the creatures met so far (the others stay a secret)
        const list = pg === 0 ? G.TOWER_ORDER.map((t) => ({ t })) : Object.keys(G.FOES).map((k) => ({ k }));
        const two = W > 760 * u && !G.portrait;
        const per = two ? Math.ceil(list.length / 2) : list.length;
        const rh = Math.min(96 * u, room / per), cw = two ? pw / 2 : pw;
        UI.panel(ctx, x0, y - 8 * u, pw, rh * per + 16 * u, 16 * u, 0.6);
        list.forEach((q, i) => {
          const cx = x0 + (two ? Math.floor(i / per) * cw : 0), cy = y + (i % per) * rh, sz = Math.min(56 * u, rh * 0.9);
          let name, l1, l2;
          if (q.t) {
            const d = G.TOWERS[q.t];
            G.towerIcon(ctx, q.t, 2, cx + 34 * u, cy + rh / 2, sz);
            name = d.name() + '  ·  ' + d.lv[0].cost; l1 = d.info(); l2 = say('Nivå 3: ', 'Level 3: ') + d.lv[2].title() + ' – ' + d.lv[2].more();
          } else if (G.CAMP.seen('f:' + q.k) || G.store.get('unlockAll', false)) {
            const d = G.FOES[q.k];
            G.foeIcon(ctx, q.k, cx + 34 * u, cy + rh / 2, sz);
            name = d.name(); l1 = d.info(); l2 = G.foeNotes(q.k);
          } else {
            UI.text(ctx, '?', cx + 34 * u, cy + rh / 2, { size: sz * 0.6, weight: 900, align: 'center', color: '#5a648a' });
            name = '???'; l1 = say('Du har ikke møtt denne ennå.', 'You have not met this one yet.'); l2 = '';
          }
          // the name, what it does (two lines at most) and its power or its weak spots, all in one size per row
          const tw = cw - 80 * u, f1 = Math.min(12 * u, rh * 0.15), lh = f1 * 1.25;
          const w1 = UI.wrap(ctx, l1, tw, f1, 700).slice(0, 2), w2 = l2 ? UI.wrap(ctx, l2, tw, f1, 700).slice(0, 2) : [];
          const hh = Math.min(15 * u, rh * 0.2) * 1.2 + (w1.length + w2.length) * lh;
          let ty = cy + rh / 2 - hh / 2 + Math.min(15 * u, rh * 0.2) * 0.5;
          UI.text(ctx, name, cx + 70 * u, ty, { size: UI.fitSize(ctx, name, Math.min(15 * u, rh * 0.2), tw, 900), weight: 900, color: '#ffe39a' });
          ty += Math.min(15 * u, rh * 0.2) * 0.6 + lh * 0.6;
          for (const l of w1) { UI.text(ctx, l, cx + 70 * u, ty, { size: f1, weight: 700, color: '#eef2ff' }); ty += lh; }
          for (const l of w2) { UI.text(ctx, l, cx + 70 * u, ty, { size: f1, weight: 700, color: '#9fd0ff' }); ty += lh; }
        });
      }
      this.drawButtons(ctx);
    },
    onBack() { G.setScene('title', {}); },
  }));
})();
