'use strict';
/* GAME — one night on the screen. The night itself is sim.js; this is everything around it: the bar at the top
   (cookies, porridge, the night going from moon to sun, pause and speed), the nisse and his two powers, START/NESTE,
   the menu that builds a defender on a free spot or upgrades, aims and sells one, cards that introduce every new
   creature and defender, a few tips on the first nights, the sounds and sights of what happens, and the end.
   Touch: tap a free spot to build, a defender to change it, the nisse and then the map to move him (or just tap a
   road); two fingers or the wheel zoom. Keys: 1-7 build, Space NESTE, Q KIMING, W MORGENGRY, H the nisse, F speed,
   arrows + Enter, Esc. Gamepad: d-pad + A, B back, X KIMING, Y MORGENGRY, LB the nisse, RB speed, Start pause. */
(function () {
  const G = window.G, UI = G.ui, A = G.art, P = A.P, say = G.say, DT = G.DT, TAU = Math.PI * 2;

  // ---------- pictures for the bar and the buttons ----------
  const ICON = {
    cookie(c, x, y, r) {
      A.P.circ(c, x, y, r, '#c98a42'); A.P.circ(c, x - r * 0.15, y - r * 0.15, r * 0.8, '#d99a52');
      for (const [a, b] of [[-0.35, -0.2], [0.3, -0.35], [0.1, 0.3], [-0.3, 0.35], [0.45, 0.15]]) A.P.circ(c, x + a * r, y + b * r, r * 0.13, '#5a3418');
    },
    bowl(c, x, y, r) {
      c.beginPath(); c.ellipse(x, y - r * 0.1, r, r * 0.8, 0, 0, Math.PI); c.closePath(); c.fillStyle = '#e9e2d4'; c.fill();
      A.P.ell(c, x, y - r * 0.1, r, r * 0.3, '#f6edc8'); A.P.circ(c, x + r * 0.15, y - r * 0.15, r * 0.18, '#f2c14a');
      c.strokeStyle = '#3a6ab0'; c.lineWidth = Math.max(1, r * 0.12); c.beginPath(); c.ellipse(x, y + r * 0.25, r * 0.8, r * 0.25, 0, 0.2, Math.PI - 0.2); c.stroke();
    },
    moon(c, x, y, r) { A.P.circ(c, x, y, r, '#f2f0dc'); A.P.circ(c, x + r * 0.45, y - r * 0.2, r * 0.85, '#141c44'); },
    sun(c, x, y, r) { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; A.P.line(c, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15, '#ffd34a', Math.max(1.5, r * 0.16)); } A.P.circ(c, x, y, r * 0.6, '#ffe27a'); },
    bell(c, x, y, r, col) {
      c.beginPath(); c.moveTo(x - r * 0.3, y - r * 0.75); c.quadraticCurveTo(x - r * 0.4, y + r * 0.1, x - r * 0.85, y + r * 0.55); c.lineTo(x + r * 0.85, y + r * 0.55); c.quadraticCurveTo(x + r * 0.4, y + r * 0.1, x + r * 0.3, y - r * 0.75); c.closePath();
      c.fillStyle = col || '#f2c14a'; c.fill(); A.P.circ(c, x, y + r * 0.72, r * 0.18, col || '#f2c14a'); A.P.circ(c, x, y - r * 0.82, r * 0.14, col || '#f2c14a');
    },
    head(c, x, y, r, col) {
      A.P.circ(c, x, y + r * 0.15, r * 0.55, '#f1c7a5');
      c.beginPath(); c.moveTo(x - r * 0.55, y + r * 0.15); c.quadraticCurveTo(x, y + r * 1.05, x + r * 0.55, y + r * 0.15); c.closePath(); c.fillStyle = '#f2f2f2'; c.fill();
      A.P.circ(c, x + r * 0.12, y + r * 0.12, r * 0.13, '#e89a86');
      A.P.circ(c, x - r * 0.18, y - r * 0.02, r * 0.06, '#222'); A.P.circ(c, x + r * 0.3, y - r * 0.02, r * 0.06, '#222');
      c.beginPath(); c.moveTo(x - r * 0.62, y - r * 0.12); c.quadraticCurveTo(x - r * 0.4, y - r * 1.2, x - r * 1.05, y - r * 1.15); c.quadraticCurveTo(x + r * 0.1, y - r * 0.9, x + r * 0.62, y - r * 0.12); c.closePath(); c.fillStyle = col || '#d1262f'; c.fill();
      A.P.ell(c, x, y - r * 0.12, r * 0.66, r * 0.17, '#f4f4f4'); A.P.circ(c, x - r * 1.05, y - r * 1.15, r * 0.18, '#f4f4f4');
    },
  };
  G.ICON = ICON;
  // a defender or a creature as a little picture: painted once at a size that suits, then the part that is not empty
  // is fitted into a size x size box round (cx, cy)
  function bbox(e) {
    if (e.bb) return e.bb;
    const c = e.c, w = c.width, h = c.height;
    let d = null;
    try { d = c.getContext('2d').getImageData(0, 0, w, h).data; } catch (er) { /* tainted or lost: the whole picture */ }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    if (d) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 30) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    e.bb = x1 < 0 ? [0, 0, w, h] : [x0, y0, x1 + 1 - x0, y1 + 1 - y0];
    return e.bb;
  }
  function fitPic(ctx, e, cx, cy, size, alpha) {
    const [bx, by, bw, bh] = bbox(e), k = size / Math.max(bw, bh);
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.drawImage(e.c, bx, by, bw, bh, cx - (bw * k) / 2, cy - (bh * k) / 2, bw * k, bh * k);
    ctx.globalAlpha = 1;
  }
  const iconS = (size, f) => G.clamp(Math.round(size / f / 8) * 8, 16, 128);
  function towerIcon(ctx, type, lv, cx, cy, size, alpha) {
    const s = iconS(size, 1.3);
    const e = A.sprite('ico|' + type + '|' + lv, s, 1.9, 3, 0.95, 2.6, (c, ss) => A.tower(c, ss, type, lv, 0, {}));
    fitPic(ctx, e, cx, cy, size, alpha);
  }
  function foeIcon(ctx, k, cx, cy, size) {
    const big = k === 'giant' || k === 'lussi', s = iconS(size, big ? 2.6 : 1);
    const box = big ? [3.4, 3.6, 1.7, 3.1] : [1.9, 2, 0.95, 1.55];
    const e = A.sprite('fico|' + k, s, box[0], box[1], box[2], box[3], (c, ss) => A.foe(c, ss, k, 0, 0, { heads: 3 }));
    fitPic(ctx, e, cx, cy, size);
  }
  G.towerIcon = towerIcon; G.foeIcon = foeIcon;
  const fmtT = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const AIM = () => [say('FØRST', 'FIRST'), say('STERKEST', 'STRONGEST'), say('NÆRMEST', 'NEAREST')];
  // what a defender does, in one line
  function statLine(type, lv) {
    const d = G.TOWERS[type].lv[lv], r1 = (v) => (Math.round(v * 10) / 10).toString();
    switch (type) {
      case 'lantern': return say('Lys ', 'Light ') + r1(d.light) + (d.sun ? say(' · brenner troll og drauger', ' · burns trolls and draugs') : '');
      case 'snow': return say('Skade ', 'Damage ') + d.dmg + ' · ' + r1(d.rate) + say(' kast/s · rekkevidde ', ' throws/s · range ') + r1(d.range) + (d.twin ? ' · ×2' : '');
      case 'pot': return say('Bremser ', 'Slows ') + Math.round(d.slow * 100) + say(' % · rekkevidde ', ' % · range ') + r1(d.range);
      case 'smithy': return say('Skade ', 'Damage ') + d.dmg + ' · ' + r1(d.rate) + say(' kast/s · rekkevidde ', ' throws/s · range ') + r1(d.range);
      case 'bell': return say('Lamslår ', 'Stuns ') + r1(d.stun) + say(' s hvert ', ' s every ') + r1(d.every) + say(' s · skade ', ' s · damage ') + d.dmg;
      case 'fire': return say('Brenner ', 'Burns ') + d.dps + say('/s · rekkevidde ', '/s · range ') + r1(d.range) + say(' · lys ', ' · light ') + r1(d.light);
      case 'rocket': return say('Skade ', 'Damage ') + d.dmg + say(' i et område · rekkevidde ', ' over an area · range ') + r1(d.range) + (d.volley ? ' · ×3' : '');
      default: return '';
    }
  }
  function towerTitle(type, lv) { const d = G.TOWERS[type].lv[lv]; return d.title ? d.title() : G.TOWERS[type].name(); }
  // strong and weak, from the numbers
  function foeNotes(k) {
    const d = G.FOES[k], res = d.res || {}, nm = { snow: say('snø', 'snow'), steel: say('stål', 'steel'), fire: say('ild', 'fire'), sound: say('klokker', 'bells'), boom: say('raketter', 'rockets'), sun: say('sollys', 'sunlight') };
    const weak = [], strong = [];
    for (const kk in res) { if (res[kk] > 1) weak.push(nm[kk]); else if (res[kk] < 1) strong.push(nm[kk]); }
    if (d.stun > 1) weak.push(nm.sound);
    if (d.noslow) strong.push(say('grøt', 'porridge'));
    const out = [];
    if (weak.length) out.push(say('Svak mot: ', 'Weak against: ') + weak.join(', '));
    if (strong.length) out.push(say('Tåler: ', 'Shrugs off: ') + strong.join(', '));
    return out.join('   ');
  }

  // ---------- the scene ----------
  const S = (G.scenes.play = G.menuScene({}));
  Object.assign(S, {
    enter(p) {
      p = p || {};
      this.mode = p.mode || 'camp';
      this.mi = p.mi != null ? +p.mi : 0;
      this.level = p.level != null ? +p.level : 1;
      let cfg;
      if (p.save) { cfg = p.save.cfg; this.mode = p.save.mode; this.mi = p.save.mi; this.level = cfg.level; }
      else if (p.net) { cfg = JSON.parse(JSON.stringify(p.net.cfg)); this.mode = 'net'; this.mi = G.MAPS.findIndex((m) => m.id === cfg.map); this.level = cfg.level; }
      else cfg = { map: G.MAPS[this.mi].id, level: this.level, seed: (Math.random() * 1e9) >>> 0, n: 1, endless: this.mode === 'endless' };
      this.cfg = cfg;
      this.sim = new G.Sim(cfg);
      if (p.save) { this.sim.load(p.save.snap); }
      this.me = p.net ? Math.max(0, p.net.me) : 0;
      this.net = p.net && G.Coop ? new G.Coop(this, p.net) : null;
      this.world = new G.World(this.sim);
      this.world.myHero = this.me;
      G.fx.reset();
      this.speed = 1; this.paused = false; this.acc = 0;
      this.sel = null; this.cursor = null; this.hover = null; this.hoverPt = null;
      this.banner = null; this.cards = []; this.tipQ = []; this.hudWords = [];
      this.over = null; this.overT = 0; this.result = null;
      this.zoomed = false; this.sndT = {}; this.pinch = null; this.confirmSell = 0; this.heroMoved = false; this.goldFlash = 0; this.settleT = 0;
      this.layout();
      const D = this.sim.M.def;
      this.showBanner(say('NATT ', 'NIGHT ') + D.n + ' · ' + D.name(), this.mode === 'endless' ? say('LANGNATT: bølgene tar aldri slutt. Hvor lenge holder du ut?', 'THE LONG NIGHT: the waves never end. How long can you hold out?') : D.sub(), 6);
      G.audio.music(true, 0.38);
      if (this.mode === 'camp') this.towerCards();
      this.startTips();
      G.wakeLock.acquire();
      this.layout();
    },
    exit() { G.wakeLock.release(); G.audio.quiet(); if (this.net) this.net.detach(); },
    onHide() { if (!this.net && !this.result) this.setPause(true); },
    onResize() { this.layout(); },
    onBack() { if (this.result) { this.toMap(); return; } if (this.cards.length) { this.closeCard(); return; } if (this.sel) { this.closeSel(); return; } this.setPause(!this.paused); },

    // ---------- layout ----------
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe;
      const port = (this.port = W < H * 1.15);
      const L = (this.L = {});
      L.tb = { x: sf.l, y: sf.t, w: W - sf.l - sf.r, h: (port ? 48 : 40) * u };
      if (port) {
        const top = L.tb.y + L.tb.h + 4 * u;
        // a narrow phone: the map gets more of the height, and starts zoomed in on the storehouse (pinch out to see all)
        const fitH = ((W - sf.l - sf.r) / 24) * 15, small = (W - sf.l - sf.r) / 24 < 26;
        const mh = small ? (H - sf.b - top) * 0.56 : Math.min(fitH, (H - sf.b - top) * 0.6);
        L.map = { x: sf.l, y: top, w: W - sf.l - sf.r, h: mh };
        const ah = Math.min(78 * u, Math.max(52 * u, (H - sf.b - top - mh) * 0.22));
        L.act = { x: sf.l + 8 * u, y: H - sf.b - 8 * u - ah, w: W - sf.l - sf.r - 16 * u, h: ah };
        L.panel = { x: sf.l + 8 * u, y: top + mh + 8 * u, w: W - sf.l - sf.r - 16 * u, h: Math.max(60 * u, L.act.y - 8 * u - (top + mh + 8 * u)) };
      } else {
        const cw = Math.min(78 * u, W * 0.11), top = L.tb.y + L.tb.h + 2 * u;
        L.map = { x: sf.l + cw, y: top, w: W - sf.l - sf.r - 2 * cw, h: H - sf.b - top - 2 * u };
        L.left = { x: sf.l + 6 * u, y: top + 6 * u, w: cw - 10 * u, h: L.map.h - 12 * u };
        L.right = { x: W - sf.r - cw + 4 * u, y: top + 6 * u, w: cw - 10 * u, h: L.map.h - 12 * u };
      }
      this.world.setArea(L.map);
      const w = this.world, M = this.sim.M;
      const zk = G.portrait ? 'p' : 'l';
      if (this.zoomed !== zk && w.z0 < 26) {
        this.zoomed = zk;
        w.zoom = G.clamp(L.map.h / M.rows / w.z0, 1, w.maxZoom());
        w.z = w.z0 * w.zoom; w.lookAt(M.stab.x - 2, M.stab.y - 2); w.settle();
      }
      this.buildButtons();
    },
    // where the menu goes: under the map when the screen stands up, over the map (away from the spot) when it lies down
    panelRect(rows) {
      const L = this.L, u = G.u, w = this.world;
      if (this.port) return L.panel;
      const mw = Math.min(L.map.w, w.M.cols * w.z), ph = rows * u, pw = Math.min(mw - 12 * u, 760 * u);
      const x = L.map.x + L.map.w / 2 - pw / 2;
      let low = true;
      const s = this.sel;
      if (s) {
        let ty = 0;
        if (s.kind === 'tile') ty = s.j + 0.5; else if (s.kind === 'tower') { const t = this.sim.tower(s.id); ty = t ? t.y : 0; } else if (s.kind === 'hero') { const h = this.sim.s.heroes[this.me]; ty = h ? h.y : 0; }
        const [, py] = w.P(0, ty);
        low = py < L.map.y + L.map.h - ph - 40 * u;
      }
      return { x, y: low ? L.map.y + L.map.h - ph - 6 * u : L.map.y + 6 * u, w: pw, h: ph };
    },
    buildButtons() {
      const u = G.u, L = this.L;
      if (this.result) { this.buttons = this.resultButtons(); this.focus = 0; return; }
      if (this.paused) { this.buttons = this.pauseButtons(); return; }
      if (this.cards.length) {
        const r = this.cardRect();
        this.buttons = [{ x: r.x + r.w / 2 - 80 * u, y: r.y + r.h - 58 * u, w: 160 * u, h: 46 * u, label: 'OK', primary: true, action: () => this.closeCard() }];
        this.focus = 0;
        return;
      }
      const B = [];
      const tb = L.tb, bh = tb.h - 8 * u;
      B.push({ id: 'pause', x: tb.x + 6 * u, y: tb.y + 4 * u, w: bh, h: bh, icon: 'pause', round: true, action: () => this.setPause(true), sfx: 'blip' });
      B.push({ id: 'speed', x: tb.x + tb.w - 6 * u - bh * 1.5, y: tb.y + 4 * u, w: bh * 1.5, h: bh, label: () => (this.net ? this.net.speed : this.speed) + '×', action: () => this.cycleSpeed(), sfx: 'blip' });
      const hero = { id: 'hero', action: () => this.selectHero(), sfx: 'blip', draw: (c, b, pr) => this.drawHeroBtn(c, b, pr) };
      const bell = { id: 'bell', action: () => this.bell(), sfx: null, draw: (c, b, pr) => this.drawPowerBtn(c, b, pr, 'bell') };
      const sun = { id: 'sun', action: () => this.sunAim(), sfx: 'blip', draw: (c, b, pr) => this.drawPowerBtn(c, b, pr, 'sun') };
      const next = { id: 'next', action: () => this.next(), sfx: null, draw: (c, b, pr) => this.drawNextBtn(c, b, pr) };
      if (this.port) {
        const r = L.act, g = 8 * u, a = Math.min(r.h, (r.w - 3 * g) / 5.2);
        Object.assign(hero, { x: r.x, y: r.y, w: a, h: r.h });
        Object.assign(bell, { x: r.x + a + g, y: r.y, w: a, h: r.h });
        Object.assign(sun, { x: r.x + 2 * (a + g), y: r.y, w: a, h: r.h });
        Object.assign(next, { x: r.x + 3 * (a + g), y: r.y, w: r.w - 3 * (a + g), h: r.h });
      } else {
        const l = L.left, g = 8 * u, a = Math.min(l.w * 1.15, (l.h - 2 * g) / 3);
        Object.assign(hero, { x: l.x, y: l.y, w: l.w, h: a });
        Object.assign(bell, { x: l.x, y: l.y + a + g, w: l.w, h: a });
        Object.assign(sun, { x: l.x, y: l.y + 2 * (a + g), w: l.w, h: a });
        const rr = L.right;
        Object.assign(next, { x: rr.x, y: rr.y, w: rr.w, h: Math.min(rr.w * 1.5, rr.h * 0.4) });
      }
      B.push(hero, bell, sun, next);
      this.panelButtons(B);
      this.buttons = B;
    },
    panelButtons(B) {
      const u = G.u, sel = this.sel, sim = this.sim, s = sim.s;
      this.panelR = null;
      if (!sel) return;
      if (sel.kind === 'tile') {
        const types = sim.allowed, n = types.length;
        const R = (this.panelR = this.panelRect(76));
        const g = 6 * u;
        if (this.port) {
          const cols = n > 4 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / cols);
          const bw = Math.min(110 * u, (R.w - 20 * u - (cols - 1) * g) / cols), bh = Math.min(bw * 1.05, (R.h - 120 * u - (rows - 1) * g) / rows);
          const x0 = R.x + R.w / 2 - (cols * bw + (cols - 1) * g) / 2, y0 = R.y + 34 * u;
          types.forEach((ty, k) => B.push(this.palBtn(ty, k, x0 + (k % cols) * (bw + g), y0 + Math.floor(k / cols) * (bh + g), bw, bh)));
          const by = y0 + rows * (bh + g) + 44 * u;
          B.push({ id: 'build', x: R.x + R.w / 2 - 120 * u, y: Math.min(by, R.y + R.h - 50 * u), w: 240 * u, h: 46 * u, primary: true, label: () => this.buildLabel(), hidden: !sel.pick, action: () => this.build(), sfx: null });
        } else {
          const bwB = 118 * u, bh = R.h - 12 * u, bw = Math.min(bh * 0.95, (R.w - bwB - 230 * u - n * g) / n);
          types.forEach((ty, k) => B.push(this.palBtn(ty, k, R.x + 6 * u + k * (bw + g), R.y + 6 * u, bw, bh)));
          B.push({ id: 'build', x: R.x + R.w - bwB - 6 * u, y: R.y + R.h / 2 - 22 * u, w: bwB, h: 44 * u, primary: true, label: () => this.buildLabel(), hidden: !sel.pick, action: () => this.build(), sfx: null });
          this.infoX = R.x + 6 * u + n * (bw + g) + 4 * u; this.infoW = R.x + R.w - bwB - 12 * u - this.infoX;
        }
        B.push(this.closeBtn(R));
      } else if (sel.kind === 'tower') {
        const t = sim.tower(sel.id);
        if (!t) { this.sel = null; return; }
        const R = (this.panelR = this.panelRect(76));
        const shoot = ['snow', 'smithy', 'rocket'].indexOf(t.type) >= 0;
        const mine = t.owner === this.me || sim.n === 1;
        const up = { id: 'up', label: () => this.upLabel(t), on: t.lv < 2, action: () => this.upgrade(t), sfx: null };
        const aim = { id: 'aim', label: () => say('SIKTER: ', 'AIM: ') + AIM()[t.mode], hidden: !shoot, action: () => this.send({ k: 'aim', id: t.id, mode: (t.mode + 1) % 3 }), sfx: 'blip' };
        const sell = { id: 'sell', label: () => (this.confirmSell === t.id ? say('SELGE? +', 'SELL? +') : say('SELG +', 'SELL +')) + this.refund(t), hidden: !mine, action: () => this.sell(t), sfx: null };
        const list = [up, aim, sell].filter((b) => !b.hidden);
        if (this.port) {
          const bw = (R.w - 20 * u - (list.length - 1) * 8 * u) / list.length;
          list.forEach((b, k) => Object.assign(b, { x: R.x + 10 * u + k * (bw + 8 * u), y: R.y + R.h - 58 * u, w: bw, h: 48 * u }));
        } else {
          const bw = Math.min(150 * u, (R.w * 0.55 - 8 * u * list.length) / list.length), x1 = R.x + R.w - list.length * (bw + 8 * u) - 30 * u;
          list.forEach((b, k) => Object.assign(b, { x: x1 + k * (bw + 8 * u), y: R.y + R.h / 2 - 22 * u, w: bw, h: 44 * u }));
          this.infoX = R.x + 70 * u; this.infoW = x1 - this.infoX - 8 * u;
        }
        list.forEach((b) => { b.mates = list; b.fs = 13 * u; });
        B.push(...list, this.closeBtn(R));
      } else if (sel.kind === 'hero' || sel.kind === 'sun') {
        const R = (this.panelR = this.panelRect(52));
        if (this.port) R.h = Math.min(R.h, 110 * u);
        if (sel.kind === 'sun') B.push({ id: 'cancel', x: R.x + R.w - 150 * u, y: R.y + R.h / 2 - 20 * u, w: 120 * u, h: 40 * u, label: say('AVBRYT', 'CANCEL'), action: () => this.closeSel(), sfx: 'back' });
        else B.push(this.closeBtn(R));
      }
    },
    closeBtn(R) { const u = G.u, d = 30 * u; return { id: 'close', x: R.x + R.w - d - 4 * u, y: R.y + 4 * u, w: d, h: d, icon: 'back', round: true, action: () => this.closeSel(), sfx: 'back' }; },
    palBtn(ty, k, x, y, w, h) {
      return { id: 'pal', type: ty, x, y, w, h, action: () => this.pickTower(ty), sfx: null, draw: (c, b, pr, fo) => {
        const d = G.TOWERS[ty], cost = d.lv[0].cost, can = this.sim.s.gold[this.me] >= cost, on = this.sel && this.sel.pick === ty;
        UI.button(c, Object.assign({}, b, { label: ' ', primary: false, on: can }), pr, on || fo);
        if (on) UI.fillRR(c, b.x + 2, b.y + 2, b.w - 4, b.h - 4, 10 * G.u, 'rgba(255,211,106,0.14)', '#ffd36a', 2);
        const isz = Math.min(b.w * 0.8, b.h * 0.62);
        towerIcon(c, ty, 0, b.x + b.w / 2, b.y + b.h * 0.42, isz, can ? 1 : 0.45);
        UI.text(c, cost + '', b.x + b.w / 2, b.y + b.h - Math.min(12 * G.u, b.h * 0.13), { size: Math.min(14 * G.u, b.h * 0.18), weight: 900, align: 'center', color: can ? '#ffe39a' : '#ff8a7a' });
        if (G.input.lastDevice === 'keyboard') UI.text(c, String(k + 1), b.x + 8 * G.u, b.y + 10 * G.u, { size: 10 * G.u, weight: 800, color: '#9fb0e8' });
      } };
    },
    buildLabel() { const s = this.sel; if (!s || !s.pick) return ''; return say('BYGG ', 'BUILD ') + G.TOWERS[s.pick].lv[0].cost; },
    upLabel(t) { if (t.lv >= 2) return say('MAKS', 'MAX'); return say('OPPGRADER ', 'UPGRADE ') + G.TOWERS[t.type].lv[t.lv + 1].cost; },
    refund(t) { return Math.floor(t.spent * (this.sim.s.started ? G.SELL : 1)); },

    // ---------- what the player does ----------
    send(c) {
      if (this.net) return this.net.cmd(c);
      return this.sim.cmd(c, this.me);
    },
    myGold() { return this.sim.s.gold[this.me] | 0; },
    noMoney() { G.audio.sfx('no'); this.goldFlash = 1; G.vibrate(20); },
    setSel(sel) { this.sel = sel; this.confirmSell = 0; this.buildButtons(); },
    closeSel() { if (this.sel) { this.sel = null; this.buildButtons(); } },
    pickTower(ty) {
      const s = this.sel;
      if (!s || s.kind !== 'tile') return;
      if (s.pick === ty) { this.build(); return; }
      s.pick = ty; G.audio.sfx('blip');
      this.buildButtons();
    },
    build() {
      const s = this.sel;
      if (!s || s.kind !== 'tile' || !s.pick) return;
      const cost = G.TOWERS[s.pick].lv[0].cost;
      if (this.myGold() < cost) { this.noMoney(); return; }
      this.send({ k: 'build', type: s.pick, i: s.i, j: s.j });
      G.store.set('lastPick', s.pick);
      this.closeSel();
    },
    upgrade(t) {
      if (t.lv >= 2) { G.audio.sfx('no'); return; }
      if (this.myGold() < G.TOWERS[t.type].lv[t.lv + 1].cost) { this.noMoney(); return; }
      this.send({ k: 'up', id: t.id });
    },
    sell(t) {
      if (this.confirmSell !== t.id) { this.confirmSell = t.id; G.audio.sfx('blip'); return; }
      this.send({ k: 'sell', id: t.id });
      this.closeSel();
    },
    next() {
      const s = this.sim.s;
      if (s.over) return;
      if (!s.started) { this.send({ k: 'call' }); return; }
      if (s.dawn >= 0 || s.wi >= this.sim.waveCount()) { G.audio.sfx('no'); return; }
      this.send({ k: 'call' });
    },
    bell() {
      const w = this.sim.s.pw[this.me];
      if (!w || w.bell > 0) { G.audio.sfx('no'); return; }
      this.send({ k: 'bell' });
    },
    sunAim() {
      const w = this.sim.s.pw[this.me];
      if (!w || w.sun > 0) { G.audio.sfx('no'); return; }
      if (this.sel && this.sel.kind === 'sun') { this.closeSel(); return; }
      this.setSel({ kind: 'sun' });
    },
    selectHero() {
      const h = this.sim.s.heroes[this.me];
      if (!h || h.dead > 0) { G.audio.sfx('no'); return; }
      if (this.sel && this.sel.kind === 'hero') { this.closeSel(); return; }
      this.setSel({ kind: 'hero' });
      if (this.world.zoom > 1.05) this.world.lookAt(h.x, h.y);
    },
    goHero(x, y) { this.send({ k: 'go', x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }); this.heroMoved = true; },
    cycleSpeed() { if (this.net && !this.net.host) { G.audio.sfx('no'); return; } this.speed = this.speed >= 3 ? 1 : this.speed + 1; if (this.net) this.net.setSpeed(this.speed); },
    setPause(on) {
      if (this.result) return;
      if (on && this.net && !this.net.host) { this.paused = true; this.buildButtons(); return; }
      this.paused = on;
      if (this.net && this.net.host) this.net.setPause(on);
      this.buildButtons();
    },
    // a tap on the map
    tap(x, y) {
      const w = this.world, sim = this.sim, s = sim.s;
      const [tx, ty] = w.toTile(x, y);
      const M = sim.M, i = Math.floor(tx), j = Math.floor(ty);
      const inside = tx >= 0 && ty >= 0 && tx < M.cols && ty < M.rows;
      const sel = this.sel;
      if (sel && sel.kind === 'sun') {
        if (!inside) { this.closeSel(); return; }
        if (this.send({ k: 'sun', x: Math.round(tx * 100) / 100, y: Math.round(ty * 100) / 100 }) === false && !this.net) G.audio.sfx('no');
        this.closeSel();
        return;
      }
      if (!inside) { this.closeSel(); return; }
      const h = s.heroes[this.me];
      const onHero = h && h.dead <= 0 && Math.abs(tx - h.x) < 0.45 && ty > h.y - 1.0 && ty < h.y + 0.35;
      if (sel && sel.kind === 'hero' && !onHero) { this.goHero(tx, ty); this.closeSel(); return; }
      if (onHero) { this.selectHero(); return; }
      const t = sim.towerAt(i, j);
      if (t) { if (sel && sel.kind === 'tower' && sel.id === t.id) this.closeSel(); else { this.setSel({ kind: 'tower', id: t.id }); G.audio.sfx('blip'); } return; }
      if (M.canBuild(i, j)) {
        if (sel && sel.kind === 'tile' && sel.i === i && sel.j === j) { this.closeSel(); return; }
        const last = G.store.get('lastPick', null);
        this.setSel({ kind: 'tile', i, j, pick: null, hint: sim.allowed.indexOf(last) >= 0 ? last : null });
        G.audio.sfx('blip');
        return;
      }
      if (sel) { this.closeSel(); return; }
      // a road or the snow by a house: the nisse goes there
      if (h && h.dead <= 0) { this.goHero(tx, ty); G.audio.sfx('blip'); }
    },

    // ---------- cards, banners, tips ----------
    showBanner(title, sub, life) { this.banner = { title, sub: sub || '', t: 0, life: life || 3 }; },
    cardRect() { const u = G.u, w = Math.min(G.W - 40 * u, 560 * u), h = Math.min(G.H - 40 * u, 280 * u); return { x: G.W / 2 - w / 2, y: G.H / 2 - h / 2, w, h }; },
    towerCards() {
      for (const ty of this.sim.allowed) if (!G.CAMP.seen('t:' + ty)) { this.cards.push({ tower: ty }); G.CAMP.see('t:' + ty); }
      if (this.cards.length) this.buildButtons();
    },
    foeCards(i) {
      const w = this.sim.wave(i);
      if (!w) return;
      for (const g of w.g) {
        const k = g.kind;
        if (G.CAMP.seen('f:' + k)) continue;
        G.CAMP.see('f:' + k);
        if (k === 'rider' && w.g.some((q) => q.kind === 'lussi') && !G.CAMP.seen('f:lussi')) continue;
        if (this.net) this.showBanner(G.FOES[k].name(), G.FOES[k].info(), 5);
        else this.cards.push({ foe: k });
      }
      if (this.cards.length) { this.buildButtons(); G.audio.sfx('select'); }
    },
    closeCard() { this.cards.shift(); this.buildButtons(); },
    startTips() {
      this.tipQ = [];
      if (this.mode !== 'camp') return;
      const st = G.store.get('tips', {}) || {}, s = () => this.sim.s;
      const touch = G.input.touchSeen;
      const add = (id, text, done) => { if (!st[id]) this.tipQ.push({ id, text, done }); };
      if (this.mi === 0) {
        add('build', touch ? say('Trykk på en ledig snøflekk ved veien for å sette opp en forsvarer.', 'Tap a free patch of snow by the road to put up a defender.') : say('Klikk på en ledig snøflekk ved veien for å sette opp en forsvarer (eller tast 1–7).', 'Click a free patch of snow by the road to put up a defender (or press 1–7).'), () => s().towers.length > 0);
        add('start', say('Trykk START når du er klar. Vettene følger veien til stabburet og stjeler julekakene der.', 'Press START when you are ready. The creatures follow the road to the storehouse and steal the Christmas cookies there.'), () => s().started);
        add('hero', say('Trykk på nissen din, og så et sted på kartet, for å flytte ham. Han kaster snøballer selv også.', 'Tap your nisse and then a spot on the map to move him. He throws snowballs too.'), () => this.heroMoved);
        add('next', say('NESTE henter neste bølge med en gang – og gir ekstra grøt for tiden du sparer.', 'NEXT brings the next wave at once – and pays extra porridge for the time you save.'), () => s().wi >= 3);
        add('up', say('Trykk på en forsvarer for å oppgradere eller selge den. Nivå 3 gir den en egen kraft.', 'Tap a defender to upgrade or sell it. Level 3 gives it a power of its own.'), () => s().towers.some((t) => t.lv > 0));
      }
      if (this.mi === 1) add('dark', say('Natta er mørk: forsvarerne ser bare vetter som står i lys. Sett opp lykter langs veien!', 'The night is dark: defenders only see creatures that stand in light. Put up lanterns along the road!'), () => s().towers.some((t) => t.type === 'lantern'));
      if (this.mi === 2) add('troll', say('Trolla tåler snø, men ikke stål og kirkeklokker. Ved soloppgang blir de til stein!', 'Trolls shrug off snow, but not steel or church bells. At sunrise they turn to stone!'), () => s().wi >= 4);
      if (this.mi === 1) add('powers', say('KIMING lamslår alle vettene på bakken. MORGENGRY sender en solstråle der du trykker.', 'PEAL stuns every creature on the ground. DAYBREAK sends a sunbeam where you tap.'), () => s().pw[0].bell > 0 || s().pw[0].sun > 0 || s().wi >= 5);
    },
    tipDone(id) { const st = G.store.get('tips', {}) || {}; st[id] = 1; G.store.set('tips', st); },

    // ---------- the loop ----------
    update(dt) {
      const sim = this.sim, s = sim.s;
      const blocked = this.paused || this.result || (this.cards.length && !this.net) || (this.banner && this.banner.t < 0.6 && !s.started && false);
      if (this.net) this.net.update(dt);
      else if (!blocked) {
        this.acc += Math.min(dt, 0.1) * this.speed;
        let k = 0;
        while (this.acc >= DT && k < 8 * this.speed) { sim.step(); this.acc -= DT; k++; this.drain(); if (s.over) { this.acc = 0; break; } }
        if (k >= 8 * this.speed) this.acc = 0;
      }
      const live = !this.paused || this.net;
      if (live) { G.fx.update(dt); this.world.update(dt); }
      if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.life) this.banner = null; }
      for (let i = this.hudWords.length - 1; i >= 0; i--) { const w = this.hudWords[i]; w.t += dt; if (w.t > 1.4) this.hudWords.splice(i, 1); }
      this.goldFlash = Math.max(0, this.goldFlash - dt * 2);
      if (this.settleT > 0) { this.settleT -= dt; if (this.settleT <= 0) this.world.settle(); }
      // tips
      const tip = this.tipQ[0];
      if (tip && tip.done()) { this.tipDone(tip.id); this.tipQ.shift(); }
      // a defender that is gone (sold by a friend) closes its menu
      if (this.sel && this.sel.kind === 'tower' && !sim.tower(this.sel.id)) this.closeSel();
      if (this.sel && this.sel.kind === 'tile' && sim.towerAt(this.sel.i, this.sel.j)) this.closeSel();
      if (this.sel && this.sel.kind === 'hero' && s.heroes[this.me].dead > 0) this.closeSel();
      // the end
      if (s.over && !this.over) { this.over = s.over; this.overT = 0; this.closeSel(); G.store.del('night'); }
      if (this.over && !this.result) { this.overT += dt; if (this.overT > (this.over === 'win' ? 2.6 : 2.2)) this.finish(); }
      if (this.result) this.result.t += dt;
      let fire = 0;
      for (const t of s.towers) if (t.type === 'fire' && t.act) fire++;
      G.audio.update({ fire, wind: this.sim.M.def.moon < 0.2 ? 0.6 : 0.3 });
    },
    drain() { const ev = this.sim.ev; for (let i = 0; i < ev.length; i++) this.handle(ev[i]); ev.length = 0; },
    snd(name, o, gap) { const t = G.time; if (t - (this.sndT[name] || -9) < (gap || 0.06)) return; this.sndT[name] = t; G.audio.sfx(name, o); },
    pan(x) { return G.clamp((x / this.sim.M.cols - 0.5) * 1.3, -1, 1); },
    save() {
      if (this.net || this.mode === 'demo') return;
      try { G.store.set('night', { v: 1, cfg: this.cfg, mode: this.mode, mi: this.mi, snap: this.sim.snap() }); } catch (e) { G.log('save ' + e.message); }
    },
    // what happened in the night: sounds and sights
    handle(e) {
      const F = G.fx, sim = this.sim, pan = e.x != null ? this.pan(e.x) : 0;
      switch (e.e) {
        case 'start': G.audio.sfx('start'); this.showBanner(say('NATTA BEGYNNER', 'THE NIGHT BEGINS'), say('Hold vettene unna til sola står opp.', 'Keep the creatures away until the sun comes up.'), 3); break;
        case 'wave': {
          const n = sim.waveCount(), w = sim.wave(e.i);
          const boss = w.g.find((g) => G.FOES[g.kind].boss);
          this.showBanner(say('BØLGE ', 'WAVE ') + (e.i + 1) + (n < 1e9 ? ' / ' + n : ''), boss ? G.FOES[boss.kind].name() + '!' : '', 2.6);
          G.audio.sfx('wave', { boss: !!boss });
          if (this.mode !== 'demo') this.foeCards(e.i);
          this.save();
          break;
        }
        case 'spawn': {
          const t = G.time, k = e.k;
          this.voiceT = this.voiceT || {};
          if (t - (this.voiceT[k] || -9) > (G.FOES[k].boss ? 0 : 6) && Math.random() < 0.7) { this.voiceT[k] = t; const f = sim.foe(e.id); G.audio.creature(k, f ? this.pan(f.x) : 0); }
          break;
        }
        case 'call': G.audio.sfx('call'); if (e.bonus > 0) this.hudWord('+' + e.bonus, 'next', '#ffe39a'); break;
        case 'build': G.audio.sfx('build', { pan }); F.puff(e.x, e.y + 0.3, 0, 10, 'rgba(240,246,255,0.9)', 1.2, 0.12); break;
        case 'up': G.audio.sfx('up', { pan, big: e.lv === 2 }); F.sparks(e.x, e.y, 0.6, 16, ['#ffe39a', '#ffffff', '#ffd34a'], 1.6, 0.9); if (e.lv === 2) F.ring(e.x, e.y + 0.3, 1.2, 'rgba(255,220,120,0.9)', 0.7); break;
        case 'sell': G.audio.sfx('sell', { pan }); F.puff(e.x, e.y + 0.3, 0, 12, 'rgba(240,246,255,0.9)', 1.4, 0.14); if (e.p === this.me) F.word(e.x, e.y, '+' + e.back, '#ffe39a', 0.9); break;
        case 'ring': this.snd('ring', { pan, lv: e.lv }, 0.15); F.ring(e.x, e.y + 0.1, e.r, 'rgba(255,226,140,0.85)', 0.6, 0.08); break;
        case 'peal': {
          G.audio.sfx('peal'); F.blink(0.35, '255,236,170'); F.kick(0.08);
          for (const t of sim.s.towers) if (t.type === 'bell') F.ring(t.x, t.y, 3, 'rgba(255,226,140,0.9)', 0.9);
          const h = sim.s.heroes[e.p]; if (h) F.ring(h.x, h.y, 6, 'rgba(255,240,190,0.9)', 1.1, 0.12);
          break;
        }
        case 'sunbeam': G.audio.sfx('sunbeam', { pan }); F.beam(e.x, e.y, G.POWERS.sun.radius); F.kick(0.06); F.sparks(e.x, e.y, 0.3, 24, ['#fff4c0', '#ffd34a', '#ffffff'], 2.6, 1.1); break;
        case 'snuff': G.audio.sfx('snuff', { pan }); F.puff(e.x, e.y - 0.9, 0, 8, 'rgba(120,130,150,0.7)', 0.6, 0.1); F.word(e.x, e.y - 0.4, say('PFF!', 'PUFF!'), '#c8d4ff', 0.8); break;
        case 'summon': G.audio.sfx('summon', { pan }); F.ring(e.x, e.y, 1.6, 'rgba(200,230,255,0.9)', 0.8); break;
        case 'bonk': this.snd('bonk', { pan }, 0.3); F.snowburst(e.x, e.y, 0.5, 10, 1); break;
        case 'steal': {
          this.snd('steal', { pan, big: e.k === 'troll' || G.FOES[e.k].boss }, 0.25);
          const M = sim.M; F.word(M.stab.x, M.stab.y - 0.6, '−' + e.n, '#ff8a7a', 1.1, 1.4);
          F.kick(0.05); G.vibrate(30);
          this.hudWord('−' + e.n, 'cookies', '#ff8a7a');
          break;
        }
        case 'lose': G.audio.sfx('lose'); G.audio.music(false); break;
        case 'shoot':
          if (e.k === 'rocket') this.snd('launch', { pan }, 0.08);
          else if (e.k === 'shoe') this.snd('anvil', { pan, k: 0.6 }, 0.12);
          else this.snd('throw', { pan, k: 0.6 }, 0.07);
          break;
        case 'boom': this.snd('boom', { pan, k: 0.8 }, 0.08); F.sparks(e.x, e.y, 0.3, 26, ['#ff4f6a', '#ffd34a', '#4fd1ff', '#9b7bff', '#5aff9a', '#ffffff'], 2.8, 1.1); F.kick(0.03); break;
        case 'miss': if (e.k !== 'shoe') F.snowburst(e.x, e.y, 0.1, 4, 0.6); break;
        case 'hit':
          if (e.k === 'shoe') { this.snd('clang', { pan, k: 0.8 }, 0.06); F.sparks(e.x, e.y, 0.1, 8, ['#ffe39a', '#ffffff'], 2, 0.4); }
          else { this.snd('splat', { pan, k: 0.7 }, 0.05); F.snowburst(e.x, e.y, 0.1, 8, 0.9); }
          break;
        case 'head': G.audio.sfx('head', { pan }); F.kick(0.15); F.puff(e.x, e.y - 1.4, 0, 20, 'rgba(160,170,150,0.8)', 1.6, 0.16); F.word(e.x, e.y - 1.2, say('ET HODE MINDRE!', 'ONE HEAD LESS!'), '#ffd34a', 1.1, 1.8); break;
        case 'kill': {
          this.snd('kill', { pan }, 0.05);
          F.puff(e.x, e.y - (e.air ? 0.6 : 0.2), 0, e.big ? 30 : 8, e.air ? 'rgba(170,200,255,0.7)' : 'rgba(230,236,250,0.85)', e.big ? 2 : 1, e.big ? 0.2 : 0.1);
          F.word(e.x, e.y - (e.air ? 0.5 : 0), '+' + e.gold, '#ffe39a', e.big ? 1.3 : 0.75, 1);
          if (e.big) { F.kick(0.2); F.blink(0.3, '255,240,200'); }
          break;
        }
        case 'down': G.audio.sfx('down', { pan }); F.snowburst(e.x, e.y, 0.3, 16, 1.2); if (e.p === this.me) { this.closeSel(); this.showBanner(say('NISSEN BLE SLÅTT NED', 'YOUR NISSE WAS KNOCKED DOWN'), say('Han er tilbake om litt.', 'He will be back in a moment.'), 2); } break;
        case 'up_hero': if (e.p === this.me) G.audio.sfx('heroup'); break;
        case 'level': { G.audio.sfx('level'); const h = sim.s.heroes[e.p]; if (h) { F.word(h.x, h.y - 0.6, say('NIVÅ ', 'LEVEL ') + (e.lv + 1), '#ffd34a', 1.1, 1.6); F.sparks(h.x, h.y, 0.6, 18, ['#ffe39a', '#ffffff'], 1.6, 1); } break; }
        case 'stone': this.snd('stone', { pan }, 0.12); F.puff(e.x, e.y - 0.3, 0, 14, 'rgba(150,156,170,0.85)', 1.2, 0.14); break;
        case 'flee': this.snd('flee', { pan }, 0.1); F.puff(e.x, e.y - (e.air ? 0.6 : 0.2), 0, 6, 'rgba(200,210,240,0.7)', 1.2, 0.1); break;
        case 'sunrise': G.audio.sfx('sunrise'); this.showBanner(say('SOLA STÅR OPP!', 'THE SUN IS RISING!'), say('Trolla blir til stein, og resten flykter.', 'The trolls turn to stone, and the rest run away.'), 4); break;
        default: break;
      }
    },
    hudWord(text, at, col) { this.hudWords.push({ text, at, col, t: 0 }); },
    finish() {
      const sim = this.sim, s = sim.s, won = s.over === 'win';
      const r = { won, t: 0, stars: sim.stars(), cookies: s.cookies, max: s.cookiesMax, kills: s.kills, statues: s.statues.length };
      if (this.mode === 'camp') Object.assign(r, G.CAMP.finish(this.mi, this.level, r.stars));
      if (this.mode === 'endless') { r.waves = Math.max(0, s.waveSpawned - 1); r.record = G.CAMP.endless(this.mi, r.waves); r.best = G.CAMP.endlessBest(this.mi); }
      this.result = r;
      G.audio.music(true, 0.8);
      if (won) for (let i = 0; i < r.stars; i++) setTimeout(() => G.audio.sfx('star', { i }), 500 + i * 350);
      this.buildButtons();
    },
    resultButtons() {
      const u = G.u, r = this.result, W = G.W, H = G.H, B = [];
      const bw = Math.min(220 * u, (W - 60 * u) / 3), bh = 50 * u, y = Math.min(H - G.safe.b - bh - 20 * u, H / 2 + 120 * u);
      const items = [];
      if (this.net) {
        if (this.net.host) items.push({ label: say('TIL ROMMET', 'TO THE ROOM'), icon: 'list', primary: true, action: () => { if (G.nattvakt) G.nattvakt.toLobby(); } });
        items.push({ label: say('FORLAT', 'LEAVE'), icon: 'back', action: () => { if (G.nattvakt) G.nattvakt.close(); G.setScene('title', {}); } });
      } else {
        if (r.won && r.next != null && this.mode === 'camp') items.push({ label: say('NESTE NATT', 'NEXT NIGHT'), icon: 'play', primary: true, action: () => G.setScene('play', { mi: r.next, level: this.level, mode: 'camp' }) });
        items.push({ label: say('PRØV IGJEN', 'TRY AGAIN'), icon: 'restart', primary: !r.won, action: () => G.setScene('play', { mi: this.mi, level: this.level, mode: this.mode }) });
        items.push({ label: say('NATTKARTET', 'THE MAP'), icon: 'list', action: () => this.toMap() });
      }
      const x0 = W / 2 - (items.length * bw + (items.length - 1) * 10 * u) / 2;
      items.forEach((b, k) => B.push(Object.assign(b, { x: x0 + k * (bw + 10 * u), y, w: bw, h: bh })));
      B.forEach((b) => { b.mates = B; });
      return B;
    },
    pauseButtons() {
      const u = G.u, W = G.W, H = G.H, bw = Math.min(300 * u, W - 40 * u), bh = 52 * u, x = W / 2 - bw / 2;
      const host = !this.net || this.net.host;
      const items = [{ label: say('FORTSETT', 'CONTINUE'), icon: 'play', primary: true, action: () => this.setPause(false) }];
      if (!this.net) items.push({ label: say('START NATTA PÅ NYTT', 'RESTART THE NIGHT'), icon: 'restart', action: () => { G.store.del('night'); G.setScene('play', { mi: this.mi, level: this.level, mode: this.mode }); } });
      items.push({ label: () => say('MUSIKK: ', 'MUSIC: ') + G.settings.music, icon: 'music', action: () => { const s = G.settings; s.music = (s.music + 2) % 12; if (s.music > 10) s.music = 0; G.audio.applyVolumes(); G.saveSettings(); } });
      items.push({ label: () => say('LYD: ', 'SOUND: ') + G.settings.sfx, icon: 'sound', action: () => { const s = G.settings; s.sfx = (s.sfx + 2) % 12; if (s.sfx > 10) s.sfx = 0; G.audio.applyVolumes(); G.saveSettings(); G.audio.sfx('ring', { lv: 0 }); } });
      items.push({ label: this.net ? say('FORLAT NATTA', 'LEAVE THE NIGHT') : say('TIL NATTKARTET', 'TO THE MAP'), icon: 'list', action: () => { if (this.net) { if (G.nattvakt) G.nattvakt.close(); G.setScene('title', {}); } else this.toMap(); } });
      const y0 = H / 2 - (items.length * (bh + 10 * u)) / 2 + 20 * u;
      items.forEach((b, k) => Object.assign(b, { x, y: y0 + k * (bh + 10 * u), w: bw, h: bh }));
      if (!host) items[0].label = say('TILBAKE', 'BACK');
      return items;
    },
    toMap() { this.save(); if (this.over) G.store.del('night'); G.setScene('nights', { mi: this.mi }); },

    // ---------- input ----------
    onPointerDown(ptr) {
      G.maybeFullscreen();
      ptr.lx = ptr.x; ptr.ly = ptr.y;
      if (this.menuDown(ptr)) return;
      if (this.result || this.paused) return;
      if (this.cards.length) { return; }
      const ps = [...G.input.pointers.values()].filter((q) => q.map || q === ptr);
      if (ps.length >= 2 && UI.inRect(this.L.map, ptr.x, ptr.y)) {
        const [a, b] = ps;
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
        for (const q of ps) { q.map = true; q.drag = true; }
        return;
      }
      if (UI.inRect(this.L.map, ptr.x, ptr.y)) ptr.map = true;
    },
    onPointerMove(ptr) {
      if (this.pinch) {
        const ps = [...G.input.pointers.values()].filter((q) => q.map);
        if (ps.length >= 2) {
          const [a, b] = ps, d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
          this.world.zoomAt(cx, cy, d / this.pinch.d);
          this.world.pan(cx - this.pinch.cx, cy - this.pinch.cy);
          this.pinch.d = d; this.pinch.cx = cx; this.pinch.cy = cy;
        }
        return;
      }
      if (ptr.map) {
        if (!ptr.drag && Math.hypot(ptr.x - ptr.x0, ptr.y - ptr.y0) > 12 * G.u) ptr.drag = true;
        if (ptr.drag && this.world.zoom > 1.01) this.world.pan(ptr.x - ptr.lx, ptr.y - ptr.ly);
      }
      ptr.lx = ptr.x; ptr.ly = ptr.y;
      if (ptr.type === 'mouse') this.onHover(ptr);
    },
    onPointerUp(ptr, cancel) {
      if (ptr.btn) { this.menuUp(ptr, cancel); return; }
      if (this.pinch) { if ([...G.input.pointers.values()].filter((q) => q.map).length < 2) { this.pinch = null; this.world.settle(); } return; }
      if (this.cards.length && !cancel) { return; }
      if (cancel || !ptr.map) return;
      if (ptr.drag) { this.world.settle(); return; }
      this.tap(ptr.x, ptr.y);
    },
    onHover(p) { this.hoverPt = p; this.cursor = null; },
    onWheel(dy) {
      const p = this.hoverPt || { x: this.L.map.x + this.L.map.w / 2, y: this.L.map.y + this.L.map.h / 2 };
      this.world.zoomAt(p.x, p.y, Math.exp(-dy * 0.0015));
      this.settleT = 0.35;
    },
    onKey(code, down) {
      if (!down) return;
      if (this.result || this.paused || this.cards.length) {
        if ((code === 'Escape' || code === 'GpB' || code === 'GpStart' || code === 'KeyP') && this.paused) { this.setPause(false); return; }
        if ((code === 'Escape' || code === 'GpB') && this.cards.length) { this.closeCard(); return; }
        this.menuKey(code, down);
        return;
      }
      const sel = this.sel;
      const dig = /^(Digit|Numpad)([1-7])$/.exec(code);
      if (dig) {
        const ty = this.sim.allowed[+dig[2] - 1];
        if (!ty) return;
        if (!sel || sel.kind !== 'tile') { const c = this.cursorTile(); if (!c || !this.sim.M.canBuild(c[0], c[1]) || this.sim.towerAt(c[0], c[1])) { G.audio.sfx('no'); return; } this.setSel({ kind: 'tile', i: c[0], j: c[1], pick: null }); }
        this.pickTower(ty);
        return;
      }
      switch (code) {
        case 'Escape': case 'GpB': case 'Backspace': if (sel) { G.audio.sfx('back'); this.closeSel(); } else this.setPause(true); return;
        case 'KeyP': case 'GpStart': this.setPause(true); return;
        case 'Space': case 'KeyN': this.next(); return;
        case 'KeyF': case 'GpRB': this.cycleSpeed(); return;
        case 'KeyQ': case 'GpX': this.bell(); return;
        case 'KeyW': case 'GpY': this.sunAim(); return;
        case 'KeyH': case 'GpLB': this.selectHero(); return;
        case 'KeyU': if (sel && sel.kind === 'tower') { const t = this.sim.tower(sel.id); if (t) this.upgrade(t); } return;
        case 'KeyS': case 'Delete': if (sel && sel.kind === 'tower') { const t = this.sim.tower(sel.id); if (t) this.sell(t); } return;
        case 'KeyT': if (sel && sel.kind === 'tower') { const t = this.sim.tower(sel.id); if (t) this.send({ k: 'aim', id: t.id, mode: (t.mode + 1) % 3 }); } return;
        case 'Enter': case 'NumpadEnter': case 'GpA': {
          if (sel && sel.kind === 'tile' && sel.pick) { this.build(); return; }
          if (sel && sel.kind === 'tower' && this.cursor == null) { const t = this.sim.tower(sel.id); if (t) this.upgrade(t); return; }
          const c = this.cursorPoint();
          if (c) { const [sx, sy] = this.world.P(c[0], c[1]); this.tap(sx, sy); }
          return;
        }
        case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
          const dx = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0, dy = code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0;
          if (sel && sel.kind === 'tile' && dx && !dy) {
            const L = this.sim.allowed, k = sel.pick ? L.indexOf(sel.pick) : dx > 0 ? -1 : 0;
            sel.pick = L[(k + dx + L.length) % L.length]; G.audio.sfx('blip'); this.buildButtons(); return;
          }
          if (!this.cursor) { const h = this.sim.s.heroes[this.me], c = this.hoverTile(); this.cursor = c ? [c[0] + 0.5, c[1] + 0.5] : h ? [Math.floor(h.x) + 0.5, Math.floor(h.y) + 0.5] : [12.5, 7.5]; }
          else { this.cursor[0] = G.clamp(this.cursor[0] + dx, 0.5, this.sim.M.cols - 0.5); this.cursor[1] = G.clamp(this.cursor[1] + dy, 0.5, this.sim.M.rows - 0.5); }
          if (sel && sel.kind !== 'sun' && sel.kind !== 'hero') this.closeSel();
          if (this.world.zoom > 1.05) this.world.lookAt(this.cursor[0], this.cursor[1]);
          G.audio.sfx('blip');
          return;
        }
        default: break;
      }
    },
    hoverTile() { if (!this.hoverPt || !this.world.inMap(this.hoverPt.x, this.hoverPt.y)) return null; const [x, y] = this.world.toTile(this.hoverPt.x, this.hoverPt.y); return [Math.floor(x), Math.floor(y)]; },
    cursorTile() { if (this.cursor) return [Math.floor(this.cursor[0]), Math.floor(this.cursor[1])]; return this.hoverTile(); },
    cursorPoint() { if (this.cursor) return this.cursor; if (this.hoverPt && this.world.inMap(this.hoverPt.x, this.hoverPt.y)) return this.world.toTile(this.hoverPt.x, this.hoverPt.y); return null; },

    // ---------- drawing ----------
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, L = this.L, sim = this.sim, s = sim.s;
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1236'); bg.addColorStop(1, '#050920');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // what the world should mark
      const sel = this.sel, wsel = {};
      const ct = this.cursorTile();
      if (sel && sel.kind === 'tile') {
        wsel.tile = [sel.i, sel.j]; wsel.grid = true;
        const ty = sel.pick || sel.hint;
        if (ty) { const d = G.TOWERS[ty].lv[0]; wsel.range = { x: sel.i + 0.5, y: sel.j + 0.5, r: d.range || 0, light: d.light || 0 }; }
      } else if (sel && sel.kind === 'tower') {
        const t = sim.tower(sel.id);
        if (t) { const d = G.TOWERS[t.type].lv[t.lv]; wsel.tile = [t.i, t.j]; wsel.range = { x: t.x, y: t.y, r: d.range || 0, light: d.light || 0 }; }
      } else if (sel && sel.kind === 'sun') {
        const p = this.cursorPoint();
        if (p) wsel.aim = { x: p[0], y: p[1] };
      } else if (ct) { wsel.tile = ct; wsel.ok = sim.M.canBuild(ct[0], ct[1]) && !sim.towerAt(ct[0], ct[1]); if (!wsel.ok && !sim.towerAt(ct[0], ct[1])) wsel.tile = null; }
      if (sel && sel.kind === 'hero') wsel.hero = true;
      this.world.sel = wsel;
      ctx.save();
      ctx.beginPath(); ctx.rect(L.map.x, L.map.y, L.map.w, L.map.h); ctx.clip();
      this.world.draw(ctx);
      if (this.cursor) { const [px, py] = this.world.P(Math.floor(this.cursor[0]), Math.floor(this.cursor[1])), z = this.world.z; ctx.strokeStyle = '#ffd36a'; ctx.lineWidth = 3; ctx.strokeRect(px + 2, py + 2, z - 4, z - 4); }
      if (G.fx.flash > 0) { ctx.fillStyle = `rgba(${G.fx.flashCol},${G.fx.flash * 0.35})`; ctx.fillRect(L.map.x, L.map.y, L.map.w, L.map.h); }
      this.world.drawSnow(ctx);
      ctx.restore();
      this.drawBoss(ctx);
      this.drawTopBar(ctx);
      if (!this.port) { this.drawSideCols(ctx); }
      this.drawPanel(ctx);
      const kb = G.input.lastDevice === 'keyboard' || G.input.lastDevice === 'gamepad';
      const over = this.result || this.paused || this.cards.length;
      if (!over) for (const b of this.buttons) { if (b.hidden) continue; if (b.draw) b.draw(ctx, b, this.pressedBtn === b, false); else UI.button(ctx, b, this.pressedBtn === b, false); }
      this.drawBanner(ctx);
      this.drawTip(ctx);
      this.drawHudWords(ctx);
      if (this.net) this.net.draw(ctx);
      if (this.cards.length) this.drawCard(ctx, kb);
      if (this.paused) this.drawPause(ctx, kb);
      if (this.result) this.drawResult(ctx, kb);
    },
    drawTopBar(ctx) {
      const u = G.u, L = this.L, tb = L.tb, s = this.sim.s, sim = this.sim;
      UI.panel(ctx, tb.x + 2 * u, tb.y + 2 * u, tb.w - 4 * u, tb.h - 4 * u, 12 * u, 0.7);
      const fs = Math.min(18 * u, tb.h * 0.42), cy = tb.y + tb.h / 2;
      let x = tb.x + tb.h + 14 * u;
      const r = fs * 0.62;
      ICON.cookie(ctx, x + r, cy, r);
      const ck = s.cookies + '/' + s.cookiesMax;
      const low = s.cookies <= s.cookiesMax * 0.3;
      UI.text(ctx, ck, x + r * 2 + 6 * u, cy + 1, { size: fs, weight: 900, color: low ? '#ff9a8a' : '#ffffff' });
      this.cookieAt = [x + r, cy];
      x += r * 2 + 12 * u + UI.measure(ctx, ck, fs, 900) + 14 * u;
      ICON.bowl(ctx, x + r, cy + r * 0.1, r * 1.05);
      const gd = this.myGold() + '';
      UI.text(ctx, gd, x + r * 2 + 8 * u, cy + 1, { size: fs, weight: 900, color: this.goldFlash > 0 && Math.sin(this.goldFlash * 20) > 0 ? '#ff6a5a' : '#ffe39a' });
      this.goldAt = [x + r, cy];
      x += r * 2 + 14 * u + UI.measure(ctx, '0000', fs, 900) + 10 * u;
      // the night: from the moon to the sun
      const x1 = tb.x + tb.w - tb.h * 1.5 - 22 * u, w = x1 - x;
      const D = sim.M.def;
      if (w > 120 * u) {
        const nm = say('NATT ', 'NIGHT ') + D.n + ' · ' + D.name();
        if (this.mode === 'endless') {
          const t = nm + '  ·  ' + say('BØLGE ', 'WAVE ') + Math.max(1, s.waveSpawned) + '  ·  ' + say('REKORD ', 'BEST ') + G.CAMP.endlessBest(this.mi);
          UI.text(ctx, t, x + w / 2, cy, { size: UI.fitSize(ctx, t, fs * 0.8, w, 900), weight: 900, align: 'center', color: '#dfe8ff' });
        } else {
          const showName = w > 330 * u;
          const bx = showName ? x + Math.min(w * 0.38, 230 * u) : x + 22 * u, bw = x + w - bx - 22 * u, by = cy;
          if (showName) UI.text(ctx, nm, x, cy, { size: UI.fitSize(ctx, nm, fs * 0.78, bx - x - 30 * u, 900), weight: 900, color: '#dfe8ff' });
          ICON.moon(ctx, bx - 12 * u, by, 8 * u);
          ICON.sun(ctx, bx + bw + 14 * u, by, 8 * u);
          UI.fillRR(ctx, bx, by - 4 * u, bw, 8 * u, 4 * u, 'rgba(20,30,80,0.9)', 'rgba(170,200,255,0.35)', 1);
          const p = sim.progress();
          const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#3a4a9a'); g.addColorStop(0.75, '#9a6ab0'); g.addColorStop(1, '#ffb070');
          ctx.fillStyle = g; ctx.fillRect(bx + 1, by - 3 * u, (bw - 2) * p, 6 * u);
          const n = sim.waveCount();
          for (let i = 1; i < n; i++) { const tx = bx + (bw * i) / n; ctx.fillStyle = i < s.wi ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.7)'; ctx.fillRect(tx - 1, by - 5 * u, 2, 10 * u); }
          // the boss waves
          for (let i = 0; i < n; i++) if (sim.wave(i).g.some((q) => G.FOES[q.kind].boss)) { const tx = bx + (bw * (i + 0.5)) / n; G.starPath(ctx, tx, by - 9 * u, 5 * u, 2.2 * u, 5, -Math.PI / 2); ctx.fillStyle = '#ff6a5a'; ctx.fill(); }
          P.circ(ctx, bx + bw * p, by, 5 * u, '#ffffff');
        }
      }
    },
    drawSideCols(ctx) {
      const u = G.u, L = this.L, s = this.sim.s, sim = this.sim;
      // the next wave, under NESTE
      const b = this.buttons.find((q) => q.id === 'next');
      if (!b) return;
      const r = L.right, y0 = b.y + b.h + 14 * u;
      this.drawPreview(ctx, r.x, y0, r.w, r.y + r.h - y0, true);
    },
    // what the next wave brings
    drawPreview(ctx, x, y, w, h, column) {
      const u = G.u, sim = this.sim, s = sim.s;
      if (s.wi >= sim.waveCount() || s.dawn >= 0) return;
      const wv = sim.wave(s.wi), counts = {};
      for (const g of wv.g) counts[g.kind] = (counts[g.kind] || 0) + g.n;
      const ks = Object.keys(counts);
      const ttl = say('NESTE BØLGE', 'NEXT WAVE');
      UI.text(ctx, ttl, x + (column ? w / 2 : 0), y + 8 * u, { size: Math.min(11 * u, w * 0.15), weight: 900, align: column ? 'center' : 'left', color: '#9fb0e8', spacing: 1 });
      const sz = column ? Math.min(w * 0.6, (h - 24 * u) / Math.max(1, ks.length) - 6 * u, 56 * u) : Math.min(46 * u, h - 30 * u);
      ks.forEach((k, i) => {
        const cx = column ? x + w * 0.38 : x + 20 * u + i * (sz + 46 * u), cy = column ? y + 24 * u + i * (sz + 6 * u) + sz / 2 : y + 24 * u + sz / 2;
        foeIcon(ctx, k, cx, cy, sz);
        UI.text(ctx, '×' + counts[k], cx + sz * 0.45, cy + sz * 0.25, { size: Math.min(14 * u, sz * 0.32), weight: 900, color: '#ffffff' });
      });
    },
    drawHeroBtn(ctx, b, pr) {
      const u = G.u, h = this.sim.s.heroes[this.me], on = this.sel && this.sel.kind === 'hero';
      UI.button(ctx, Object.assign({}, b, { label: ' ' }), pr, on);
      if (!h) return;
      const cx = b.x + b.w / 2, cy = b.y + b.h * 0.45, r = Math.min(b.w, b.h) * 0.24;
      ctx.globalAlpha = h.dead > 0 ? 0.35 : 1;
      ICON.head(ctx, cx, cy + r * 0.3, r, this.world.colors[this.me]);
      ctx.globalAlpha = 1;
      // health round the head
      if (h.dead <= 0) { ctx.strokeStyle = '#6ad0ff'; ctx.lineWidth = Math.max(2, 3 * u); ctx.beginPath(); ctx.arc(cx, cy + r * 0.2, r * 1.45, -Math.PI / 2, -Math.PI / 2 + TAU * (h.hp / h.hpMax)); ctx.stroke(); }
      else UI.text(ctx, Math.ceil(h.dead) + '', cx, cy, { size: r * 1.2, weight: 900, align: 'center', color: '#ffe6a8' });
      for (let i = 0; i < 5; i++) { G.starPath(ctx, cx + (i - 2) * r * 0.42, b.y + b.h - Math.min(12 * u, b.h * 0.13), r * 0.17, r * 0.07, 5, -Math.PI / 2); ctx.fillStyle = i <= h.lv ? '#ffd34a' : 'rgba(255,255,255,0.18)'; ctx.fill(); }
    },
    drawPowerBtn(ctx, b, pr, k) {
      const u = G.u, w = this.sim.s.pw[this.me], P = G.POWERS[k], cd = w ? w[k] : 0;
      const on = k === 'sun' && this.sel && this.sel.kind === 'sun';
      UI.button(ctx, Object.assign({}, b, { label: ' ', on: cd <= 0 }), pr, on);
      const cx = b.x + b.w / 2, cy = b.y + b.h * 0.42, r = Math.min(b.w, b.h) * 0.22;
      if (k === 'bell') ICON.bell(ctx, cx, cy, r * 1.1, cd > 0 ? '#8a7a50' : '#f2c14a'); else { ctx.globalAlpha = cd > 0 ? 0.45 : 1; ICON.sun(ctx, cx, cy, r); ctx.globalAlpha = 1; }
      if (cd > 0) {
        ctx.fillStyle = 'rgba(5,10,30,0.55)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r * 1.6, -Math.PI / 2, -Math.PI / 2 + TAU * (cd / P.cd)); ctx.closePath(); ctx.fill();
        UI.text(ctx, Math.ceil(cd) + '', cx, cy, { size: r * 1.05, weight: 900, align: 'center', color: '#ffffff' });
      } else if (Math.sin(G.time * 3) > 0.6) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4; ctx.drawImage(A.glow('rgba(255,220,120,0.8)'), cx - r * 2, cy - r * 2, r * 4, r * 4); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      const nm = P.name();
      UI.text(ctx, nm, cx, b.y + b.h - Math.min(12 * u, b.h * 0.14), { size: UI.fitSize(ctx, nm, Math.min(11 * u, b.h * 0.14), b.w - 8 * u, 900), weight: 900, align: 'center', color: '#e8eeff' });
    },
    drawNextBtn(ctx, b, pr) {
      const u = G.u, sim = this.sim, s = sim.s;
      const ready = !s.started || (s.dawn < 0 && s.wi < sim.waveCount());
      const pulse = !s.started && Math.sin(G.time * 4) > 0;
      UI.button(ctx, Object.assign({}, b, { label: ' ', primary: ready, on: ready }), pr, pulse);
      const cx = b.x + b.w / 2, tall = b.h > b.w;
      let t1, t2 = '';
      if (!s.started) t1 = 'START';
      else if (s.dawn >= 0 || s.wi >= sim.waveCount()) { t1 = s.sunrise >= 0 ? '☀' : fmtT(s.dawn); t2 = say('TIL SOLA', 'TO SUNRISE'); }
      else { t1 = say('NESTE', 'NEXT'); const bonus = Math.floor(s.next * 0.6 * sim.share); t2 = (bonus > 0 ? '+' + bonus + '  ·  ' : '') + Math.ceil(s.next) + ' s'; }
      if (s.dawn >= 0 && s.sunrise < 0) ICON.sun(ctx, cx, b.y + b.h * (tall ? 0.3 : 0.32), Math.min(b.w, b.h) * 0.12);
      const f1 = UI.fitSize(ctx, t1, Math.min(22 * u, b.h * 0.3), b.w - 12 * u, 900);
      UI.text(ctx, t1, cx, b.y + b.h * (t2 ? (s.dawn >= 0 ? 0.58 : 0.42) : 0.5), { size: f1, weight: 900, align: 'center', spacing: 1 });
      if (t2) UI.text(ctx, t2, cx, b.y + b.h * (s.dawn >= 0 ? 0.8 : 0.72), { size: UI.fitSize(ctx, t2, Math.min(12 * u, b.h * 0.16), b.w - 10 * u, 800), weight: 800, align: 'center', color: '#ffe6c0' });
      // the time left till the next wave, as a thin bar
      if (s.started && s.dawn < 0 && s.wi < sim.waveCount()) { const k = G.clamp(s.next / Math.max(1, s.gap), 0, 1); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(b.x + 10 * u, b.y + b.h - 7 * u, (b.w - 20 * u) * k, 3 * u); }
    },
    drawPanel(ctx) {
      const u = G.u, sel = this.sel, R = this.panelR, sim = this.sim;
      if (this.port && (!sel || !R)) {
        // nothing chosen: what is coming, under the map
        const P0 = this.L.panel;
        UI.panel(ctx, P0.x, P0.y, P0.w, P0.h, 14 * u, 0.45);
        this.drawPreview(ctx, P0.x + 12 * u, P0.y + 8 * u, P0.w - 24 * u, Math.min(P0.h - 16 * u, 100 * u), false);
        const hint = !sim.s.started ? say('Bygg forsvarere ved veien, og trykk START når du er klar.', 'Build defenders by the road, and press START when you are ready.') : say('Trykk på en ledig plass for å bygge, eller på en forsvarer for å endre den.', 'Tap a free spot to build, or a defender to change it.');
        const lines = UI.wrap(ctx, hint, P0.w - 40 * u, 13 * u, 700);
        lines.forEach((l, i) => UI.text(ctx, l, P0.x + P0.w / 2, P0.y + Math.min(P0.h - 30 * u, 130 * u) + i * 18 * u, { size: 13 * u, weight: 700, align: 'center', color: '#a8b8e8' }));
        return;
      }
      if (!sel || !R) return;
      UI.panel(ctx, R.x, R.y, R.w, R.h, 14 * u, 0.88);
      if (sel.kind === 'tile') {
        const ty = sel.pick || null;
        if (this.port) {
          const t = ty ? G.TOWERS[ty].name() : say('BYGG EN FORSVARER', 'BUILD A DEFENDER');
          UI.text(ctx, t, R.x + 14 * u, R.y + 18 * u, { size: 15 * u, weight: 900, color: '#ffe39a', spacing: 1 });
          const bb = this.buttons.find((q) => q.id === 'pal' && q.type === sim.allowed[sim.allowed.length - 1]);
          const iy = bb ? bb.y + bb.h + 10 * u : R.y + R.h - 90 * u;
          const info = ty ? G.TOWERS[ty].info() + '  ' + statLine(ty, 0) : say('Trykk på en forsvarer for å se hva den gjør. Trykk en gang til (eller BYGG) for å sette den opp.', 'Tap a defender to see what it does. Tap it again (or BUILD) to put it up.');
          UI.wrap(ctx, info, R.w - 28 * u, 12.5 * u, 700).slice(0, 3).forEach((l, i) => UI.text(ctx, l, R.x + 14 * u, iy + i * 17 * u, { size: 12.5 * u, weight: 700, color: '#dfe6ff' }));
        } else {
          const x = this.infoX, w = this.infoW;
          if (ty) {
            UI.text(ctx, G.TOWERS[ty].name(), x, R.y + 16 * u, { size: UI.fitSize(ctx, G.TOWERS[ty].name(), 14 * u, w, 900), weight: 900, color: '#ffe39a' });
            UI.wrap(ctx, G.TOWERS[ty].info(), w, 11 * u, 700).slice(0, 2).forEach((l, i) => UI.text(ctx, l, x, R.y + 34 * u + i * 14 * u, { size: 11 * u, weight: 700, color: '#dfe6ff' }));
            UI.text(ctx, statLine(ty, 0), x, R.y + R.h - 12 * u, { size: UI.fitSize(ctx, statLine(ty, 0), 10.5 * u, w, 800), weight: 800, color: '#9fd0ff' });
          } else UI.wrap(ctx, say('Velg en forsvarer. Trykk en gang til for å bygge.', 'Pick a defender. Tap it again to build.'), w, 12 * u, 700).slice(0, 3).forEach((l, i) => UI.text(ctx, l, x, R.y + 22 * u + i * 16 * u, { size: 12 * u, weight: 700, color: '#dfe6ff' }));
        }
      } else if (sel.kind === 'tower') {
        const t = sim.tower(sel.id);
        if (!t) return;
        const D = G.TOWERS[t.type], nm = towerTitle(t.type, t.lv);
        if (this.port) {
          towerIcon(ctx, t.type, t.lv, R.x + 44 * u, R.y + 50 * u, 70 * u);
          UI.text(ctx, nm, R.x + 92 * u, R.y + 24 * u, { size: 16 * u, weight: 900, color: '#ffe39a' });
          for (let i = 0; i < 3; i++) { G.starPath(ctx, R.x + 98 * u + i * 18 * u, R.y + 46 * u, 7 * u, 3 * u, 5, -Math.PI / 2); ctx.fillStyle = i <= t.lv ? '#ffd34a' : 'rgba(255,255,255,0.2)'; ctx.fill(); }
          UI.text(ctx, statLine(t.type, t.lv), R.x + 92 * u, R.y + 68 * u, { size: UI.fitSize(ctx, statLine(t.type, t.lv), 12.5 * u, R.w - 110 * u, 800), weight: 800, color: '#9fd0ff' });
          let more = '';
          if (t.lv < 2) { const nx = D.lv[t.lv + 1]; more = say('Neste nivå: ', 'Next level: ') + (nx.title ? nx.title() + ' – ' + nx.more() : statLine(t.type, t.lv + 1)); } else if (D.lv[2].more) more = D.lv[2].more();
          UI.wrap(ctx, more, R.w - 28 * u, 12 * u, 700).slice(0, 3).forEach((l, i) => UI.text(ctx, l, R.x + 14 * u, R.y + 100 * u + i * 16 * u, { size: 12 * u, weight: 700, color: '#dfe6ff' }));
          if (sim.n > 1) UI.text(ctx, say('Bygd av ', 'Built by ') + (this.net ? this.net.name(t.owner) : ''), R.x + 14 * u, R.y + R.h - 72 * u, { size: 11 * u, weight: 700, color: '#8a9ad0' });
        } else {
          towerIcon(ctx, t.type, t.lv, R.x + 36 * u, R.y + R.h / 2, Math.min(60 * u, R.h - 10 * u));
          const x = this.infoX, w = this.infoW;
          UI.text(ctx, nm, x, R.y + 16 * u, { size: UI.fitSize(ctx, nm, 14 * u, w - 60 * u, 900), weight: 900, color: '#ffe39a' });
          for (let i = 0; i < 3; i++) { G.starPath(ctx, x + w - 46 * u + i * 15 * u, R.y + 16 * u, 6 * u, 2.6 * u, 5, -Math.PI / 2); ctx.fillStyle = i <= t.lv ? '#ffd34a' : 'rgba(255,255,255,0.2)'; ctx.fill(); }
          UI.text(ctx, statLine(t.type, t.lv), x, R.y + 36 * u, { size: UI.fitSize(ctx, statLine(t.type, t.lv), 11 * u, w, 800), weight: 800, color: '#9fd0ff' });
          let more = '';
          if (t.lv < 2) { const nx = D.lv[t.lv + 1]; more = nx.title ? nx.title() + ': ' + nx.more() : say('Neste nivå: ', 'Next level: ') + statLine(t.type, t.lv + 1); } else if (D.lv[2].more) more = D.lv[2].more();
          UI.text(ctx, more, x, R.y + R.h - 14 * u, { size: UI.fitSize(ctx, more, 10.5 * u, w, 700), weight: 700, color: '#dfe6ff' });
        }
      } else if (sel.kind === 'hero' || sel.kind === 'sun') {
        const t1 = sel.kind === 'hero' ? say('NISSEN', 'THE NISSE') : G.POWERS.sun.name();
        const t2 = sel.kind === 'hero' ? say('Trykk et sted på kartet, så går han dit.', 'Tap a spot on the map and he walks there.') : say('Trykk der sola skal skinne. Den brenner det som står der, mest troll og drauger.', 'Tap where the sun should shine. It burns what stands there, trolls and draugs the most.');
        UI.text(ctx, t1, R.x + 16 * u, R.y + 18 * u, { size: 14 * u, weight: 900, color: '#ffe39a' });
        UI.wrap(ctx, t2, R.w - 190 * u, 12 * u, 700).slice(0, 2).forEach((l, i) => UI.text(ctx, l, R.x + 16 * u, R.y + 38 * u + i * 15 * u, { size: 12 * u, weight: 700, color: '#dfe6ff' }));
      }
    },
    drawBoss(ctx) {
      const u = G.u, s = this.sim.s, L = this.L;
      const f = s.foes.find((q) => G.FOES[q.k].boss);
      if (!f) return;
      const w = Math.min(L.map.w * 0.6, 420 * u), x = L.map.x + L.map.w / 2 - w / 2, y = L.map.y + 8 * u, h = 10 * u;
      const nm = G.FOES[f.k].name();
      UI.text(ctx, nm, x + w / 2, y + 2 * u, { size: 12 * u, weight: 900, align: 'center', color: '#ffb0a0', spacing: 2 });
      UI.fillRR(ctx, x, y + 10 * u, w, h, h / 2, 'rgba(10,14,40,0.85)', 'rgba(255,180,160,0.6)', 1);
      ctx.fillStyle = '#ff5a4a'; ctx.fillRect(x + 2, y + 12 * u, (w - 4) * Math.max(0, f.hp / f.hpMax), h - 4 * u);
    },
    drawBanner(ctx) {
      const b = this.banner;
      if (!b) return;
      const u = G.u, L = this.L, a = Math.min(1, b.t / 0.3, (b.life - b.t) / 0.5);
      if (a <= 0) return;
      const cx = L.map.x + L.map.w / 2, cy = L.map.y + L.map.h * 0.3;
      const fs = Math.min(30 * u, L.map.w * 0.06), w = Math.min(L.map.w - 30 * u, Math.max(UI.measure(ctx, b.title, fs, 900) + 60 * u, 300 * u));
      const subL = b.sub ? UI.wrap(ctx, b.sub, w - 40 * u, 13 * u, 700) : [];
      const h = fs * 1.6 + subL.length * 18 * u + 14 * u;
      ctx.globalAlpha = a;
      UI.panel(ctx, cx - w / 2, cy - h / 2, w, h, 16 * u, 0.62);
      UI.text(ctx, b.title, cx, cy - h / 2 + fs * 0.95, { size: UI.fitSize(ctx, b.title, fs, w - 30 * u, 900), weight: 900, align: 'center', spacing: 2, color: '#fff3d0' });
      subL.forEach((l, i) => UI.text(ctx, l, cx, cy - h / 2 + fs * 1.75 + i * 18 * u, { size: 13 * u, weight: 700, align: 'center', color: '#dfe6ff' }));
      ctx.globalAlpha = 1;
    },
    drawTip(ctx) {
      const tip = this.tipQ[0];
      if (!tip || this.banner || this.sel) return;
      const u = G.u, L = this.L, w = Math.min(L.map.w - 24 * u, 520 * u);
      const lines = UI.wrap(ctx, tip.text, w - 60 * u, 13 * u, 700);
      const h = lines.length * 18 * u + 18 * u, x = L.map.x + L.map.w / 2 - w / 2, y = L.map.y + L.map.h - h - 10 * u;
      UI.panel(ctx, x, y, w, h, 12 * u, 0.82);
      ICON.head(ctx, x + 24 * u, y + h / 2 + 3 * u, 10 * u, '#d1262f');
      lines.forEach((l, i) => UI.text(ctx, l, x + 46 * u, y + 18 * u + i * 18 * u, { size: 13 * u, weight: 700, color: '#ffffff' }));
    },
    drawHudWords(ctx) {
      for (const w of this.hudWords) {
        let p = null;
        if (w.at === 'cookies') p = this.cookieAt; else if (w.at === 'next') { const b = this.buttons.find((q) => q.id === 'next'); if (b) p = [b.x + b.w / 2, b.y]; }
        if (!p) continue;
        const a = Math.min(1, (1.4 - w.t) / 0.4);
        UI.text(ctx, w.text, p[0], p[1] + 26 * G.u + w.t * 22 * G.u, { size: 16 * G.u, weight: 900, align: 'center', color: w.col, alpha: Math.max(0, a) });
      }
    },
    drawCard(ctx, kb) {
      const u = G.u, c = this.cards[0], r = this.cardRect();
      UI.dim(ctx, 0.55);
      UI.panel(ctx, r.x, r.y, r.w, r.h, 18 * u, 0.94);
      const pic = Math.min(130 * u, r.h * 0.5, r.w * 0.26), px = r.x + 24 * u + pic / 2, py = r.y + (r.h - 70 * u) / 2 + 8 * u;
      let title, info, notes = '', tag;
      if (c.foe) {
        const d = G.FOES[c.foe];
        foeIcon(ctx, c.foe, px, py, pic);
        tag = d.boss ? say('NATTAS STORE VETTE', 'THE BIG ONE OF THE NIGHT') : say('NY VETTE', 'A NEW CREATURE');
        title = d.name(); info = d.info(); notes = foeNotes(c.foe);
      } else {
        towerIcon(ctx, c.tower, 0, px, py, pic);
        tag = say('NY FORSVARER', 'A NEW DEFENDER');
        title = G.TOWERS[c.tower].name(); info = G.TOWERS[c.tower].info(); notes = statLine(c.tower, 0);
      }
      const tx = r.x + pic + 44 * u, tw = r.x + r.w - 20 * u - tx;
      UI.text(ctx, tag, tx, r.y + 34 * u, { size: 11 * u, weight: 900, color: '#9fb0e8', spacing: 2 });
      UI.text(ctx, title, tx, r.y + 62 * u, { size: UI.fitSize(ctx, title, 26 * u, tw, 900), weight: 900, color: '#ffe39a', spacing: 1 });
      let y = r.y + 94 * u;
      for (const l of UI.wrap(ctx, info, tw, 14 * u, 700)) { UI.text(ctx, l, tx, y, { size: 14 * u, weight: 700, color: '#eef2ff' }); y += 19 * u; }
      y += 6 * u;
      for (const l of UI.wrap(ctx, notes, tw, 12.5 * u, 800)) { UI.text(ctx, l, tx, y, { size: 12.5 * u, weight: 800, color: '#9fd0ff' }); y += 17 * u; }
      this.drawButtons(ctx);
    },
    drawPause(ctx) {
      const u = G.u;
      UI.dim(ctx, 0.6);
      const t = this.net && !this.net.host ? say('MENY', 'MENU') : say('PAUSE', 'PAUSED');
      UI.text(ctx, t, G.W / 2, this.buttons[0].y - 44 * u, { size: 30 * u, weight: 900, align: 'center', spacing: 4, color: '#fff3d0' });
      this.drawButtons(ctx);
    },
    drawResult(ctx) {
      const u = G.u, r = this.result, W = G.W, H = G.H;
      UI.dim(ctx, Math.min(0.7, r.t * 1.2));
      const a = Math.min(1, r.t * 2);
      ctx.globalAlpha = a;
      const cy = H / 2 - 60 * u;
      const t1 = r.won ? say('SOLA STÅR OPP!', 'THE SUN IS UP!') : this.mode === 'endless' ? say('NATTA TOK SLUTT', 'THE NIGHT IS OVER') : say('KAKENE ER BORTE', 'THE COOKIES ARE GONE');
      UI.text(ctx, t1, W / 2, cy - 50 * u, { size: UI.fitSize(ctx, t1, 36 * u, W - 40 * u, 900), weight: 900, align: 'center', spacing: 3, color: r.won ? '#ffe39a' : '#ffb0a0' });
      if (r.won) for (let i = 0; i < 3; i++) {
        const show = r.t > 0.5 + i * 0.35, k = show ? Math.min(1, (r.t - 0.5 - i * 0.35) * 5) : 0, sz = 26 * u * (i < r.stars ? 1 + (1 - k) * 0.6 : 1);
        G.starPath(ctx, W / 2 + (i - 1) * 64 * u, cy + 6 * u, sz, sz * 0.45, 5, -Math.PI / 2);
        ctx.fillStyle = i < r.stars && show ? '#ffd34a' : 'rgba(255,255,255,0.15)'; ctx.fill();
      }
      let line;
      if (this.mode === 'endless') line = say('Du holdt ut i ', 'You held out for ') + r.waves + say(' bølger.', ' waves.') + (r.record ? say(' Ny rekord!', ' A new record!') : say(' Rekord: ', ' Best: ') + r.best);
      else if (r.won) line = say('Kaker berget: ', 'Cookies saved: ') + r.cookies + ' / ' + r.max + '   ·   ' + say('Vetter jaget: ', 'Creatures chased off: ') + r.kills + (r.statues ? '   ·   ' + say('Troll til stein: ', 'Trolls turned to stone: ') + r.statues : '');
      else line = say('Vettene tok med seg alle julekakene. Prøv en annen plan!', 'The creatures took every Christmas cookie. Try another plan!');
      UI.text(ctx, line, W / 2, cy + 56 * u, { size: UI.fitSize(ctx, line, 15 * u, W - 40 * u, 800), weight: 800, align: 'center', color: '#e8eeff' });
      if (r.won && r.first && r.next != null) { const t = say('Natt ', 'Night ') + (r.next + 1) + say(' er åpen: ', ' is open: ') + G.MAPS[r.next].name(); UI.text(ctx, t, W / 2, cy + 84 * u, { size: 13 * u, weight: 800, align: 'center', color: '#9fd0ff' }); }
      if (r.won && r.first && r.next == null && this.mode === 'camp') { const t = say('Alle nettene er vunnet! LANGNATT er åpen på alle kartene.', 'Every night is won! THE LONG NIGHT is open on every map.'); UI.text(ctx, t, W / 2, cy + 84 * u, { size: UI.fitSize(ctx, t, 13 * u, W - 40 * u, 800), weight: 800, align: 'center', color: '#9fd0ff' }); }
      if (this.net && !this.net.host) UI.text(ctx, say('Verten velger hva som skjer nå', 'The host decides what happens next'), W / 2, cy + 110 * u, { size: 13 * u, weight: 700, align: 'center', color: '#a8b8e8' });
      ctx.globalAlpha = 1;
      if (r.t > 0.8) this.drawButtons(ctx);
    },
  });
  G.towerTitle = towerTitle; G.foeNotes = foeNotes; G.statLineOf = statLine;
})();
