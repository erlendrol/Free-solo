'use strict';
/* DUEL — 2-4 players on one device, taking turns on the same level (like golf). Each flies the level once; the
   fastest total (time + penalty seconds) wins it. Points per level: players - place (ties share the place; giving up
   gives none). The start order turns round from level to level. Each player has a colour (the sleigh is painted in
   it), and the leader's run of this level flies along as a ghost in the leader's colour.
   Scenes: duelSetup (how many, which level), duelTurn (whose turn, the time to beat), the flying itself is the 'play'
   scene with p.duel, duelResults (the level and the running total). */
(function () {
  const G = window.G;

  // ---------- the rules (no screen: node tests them) ----------
  class Duel {
    constructor(n, level) { this.n = n; this.round = 0; this.pts = new Array(n).fill(0); this.history = []; this.newLevel(level); }
    newLevel(level) {
      this.level = level; this.turn = 0; this.res = new Array(this.n).fill(null); this.last = null;
      this.order = []; for (let i = 0; i < this.n; i++) this.order.push((i + this.round) % this.n);
    }
    current() { return this.order[this.turn]; }
    allDone() { return this.turn >= this.n; }
    // the best run of this level so far: { p, total, rec }
    leader() { let b = null; this.res.forEach((r, p) => { if (r && !r.dnf && (!b || r.total < b.total)) b = Object.assign({ p }, r); }); return b; }
    // the place a total would have now (1 = best)
    placeOf(total) { let k = 1; for (const r of this.res) if (r && !r.dnf && r.total < total) k++; return k; }
    record(r) {
      if (this.allDone()) return;
      this.res[this.current()] = r && !r.dnf ? r : { dnf: true };
      this.turn++;
      if (this.allDone()) this.score();
    }
    score() {
      const out = this.res.map((r, p) => ({ p, r, place: 0, pts: 0 }));
      for (const o of out) {
        if (o.r.dnf) { o.place = 0; continue; }
        o.place = 1 + out.filter((q) => !q.r.dnf && q.r.total < o.r.total).length;
        o.pts = this.n - o.place;
        this.pts[o.p] += o.pts;
      }
      out.sort((a, b) => (a.place || 99) - (b.place || 99) || a.p - b.p);
      this.last = out;
      this.history.push({ level: this.level, list: out });
      this.round++;
    }
    // the players by points (and place in the total: ties share it)
    standings() {
      const l = this.pts.map((pts, p) => ({ p, pts }));
      l.sort((a, b) => b.pts - a.pts || a.p - b.p);
      for (const o of l) o.place = 1 + l.filter((q) => q.pts > o.pts).length;
      return l;
    }
  }
  G.Duel = Duel;
  // times to the hundredth (two runs a tenth apart are often closer than that)
  G.fmt2 = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2).replace('.', KAL.t(',', '.')); };
  G.DUEL = null;
  if (!G.menuScene) return;

  const UI = G.ui, C = G.menuCommon;
  const pl = (p) => G.PLAYERS[p];
  const name = (p) => KAL.t('SPILLER ', 'PLAYER ') + (p + 1);
  const dot = (ctx, x, y, r, p) => { ctx.fillStyle = pl(p).css; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const fmt2 = G.fmt2;
  const levelName = (id) => { const i = G.LEVELS.index(id); return (i + 1) + '. ' + G.LEVELS.list[i].name; };

  // ---------- setup: how many players, which level ----------
  G.scenes.duelSetup = G.menuScene(Object.assign({}, C, {
    enter(p) {
      p = p || {};
      this.cont = !!(p.cont && G.DUEL);
      const st = G.store.get('duel', {}), list = G.LEVELS.list;
      this.n = this.cont ? G.DUEL.n : G.clamp(st.n | 0 || 2, 2, 4);
      this.li = Math.max(0, G.LEVELS.index(this.cont ? G.DUEL.level : st.level || list[0].id));
      G.audio.music(true, 1);
      this.layout();
      this.focus = this.buttons.findIndex((b) => b.primary);
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, short = H < 560 * u;
      const cw = Math.min(W - sf.l - sf.r - 30 * u, 440 * u), x = W / 2 - cw / 2, a = 46 * u;
      const b = [G.backBtn(this)];
      let y = short ? sf.t + 70 * u : Math.max(sf.t + 110 * u, H * 0.26);
      this.L = { x, cw, a, pY: y };
      if (!this.cont) {
        b.push({ x, y, w: a, h: a, label: '‹', fs: a * 0.6, round: true, sfx: 'blip', action: () => this.setN(-1) });
        b.push({ x: x + cw - a, y, w: a, h: a, label: '›', fs: a * 0.6, round: true, sfx: 'blip', action: () => this.setN(1) });
      }
      y += a + (short ? 40 : 60) * u;
      const ch = (short ? 64 : 84) * u;
      this.L.lY = y; this.L.ch = ch;
      b.push({ x, y: y + ch / 2 - a / 2, w: a, h: a, label: '‹', fs: a * 0.6, round: true, sfx: 'blip', action: () => this.setL(-1) });
      b.push({ x: x + cw - a, y: y + ch / 2 - a / 2, w: a, h: a, label: '›', fs: a * 0.6, round: true, sfx: 'blip', action: () => this.setL(1) });
      y += ch + (short ? 18 : 34) * u;
      const bw = Math.min(cw, 300 * u), bh = 56 * u;
      b.push({ x: W / 2 - bw / 2, y: Math.min(y, H - sf.b - bh - 12 * u), w: bw, h: bh, big: true, primary: true, icon: 'play', label: this.cont ? KAL.t('FORTSETT', 'CONTINUE') : 'START', action: () => this.go() });
      this.buttons = b;
    },
    setN(d) { this.n = G.clamp(this.n + d, 2, 4); },
    setL(d) { const n = G.LEVELS.list.length; this.li = (this.li + d + n) % n; },
    go() {
      const id = G.LEVELS.list[this.li].id;
      G.store.set('duel', { n: this.n, level: id });
      if (this.cont) G.DUEL.newLevel(id); else G.DUEL = new Duel(this.n, id);
      G.setScene('duelTurn', {});
    },
    render(ctx) {
      const u = G.u, W = G.W, sf = G.safe, L = this.L, d = G.LEVELS.list[this.li];
      UI.dim(ctx, 0.55);
      UI.text(ctx, KAL.t('DUELL', 'DUEL'), W / 2, sf.t + 34 * u, { size: 26 * u, weight: 900, align: 'center', spacing: 3, color: '#ffe6a8' });
      const intro = KAL.t('Etter tur på samme enhet – raskeste tid vinner banen', 'Take turns on one device – the fastest time wins the level');
      UI.text(ctx, this.cont ? KAL.t('Velg neste bane', 'Choose the next level') : intro, W / 2, L.pY - 16 * u, { size: UI.fitSize(ctx, intro, 13 * u, W - 40 * u, 700), weight: 700, align: 'center', color: '#c8d4ff' });
      // players
      UI.text(ctx, this.n + KAL.t(' SPILLERE', ' PLAYERS'), W / 2, L.pY + L.a / 2, { size: 22 * u, weight: 900, align: 'center', spacing: 1.5 });
      const cy = L.pY + L.a + 20 * u, step = Math.min(L.cw / this.n, 120 * u);
      for (let p = 0; p < this.n; p++) {
        const cx = W / 2 + (p - (this.n - 1) / 2) * step;
        dot(ctx, cx - 26 * u, cy, 7 * u, p);
        UI.text(ctx, pl(p).name, cx - 14 * u, cy + 1, { size: 12 * u, weight: 900, color: pl(p).css });
      }
      // the level
      UI.panel(ctx, L.x + L.a + 8 * u, L.lY, L.cw - 2 * L.a - 16 * u, L.ch, 14 * u, 0.55);
      const r = G.REC.get(d.id), mid = W / 2, fs = Math.min(20 * u, L.ch * 0.3);
      UI.text(ctx, (this.li + 1) + '. ' + d.name, mid, L.lY + L.ch * 0.38, { size: UI.fitSize(ctx, (this.li + 1) + '. ' + d.name, fs, L.cw - 2 * L.a - 30 * u, 900), weight: 900, align: 'center' });
      UI.text(ctx, d.place + (r && r.best != null ? KAL.t('  ·  din rekord ', '  ·  your record ') + G.fmtT(r.best) : ''), mid, L.lY + L.ch * 0.72, { size: 12 * u, weight: 700, align: 'center', color: '#b8c6ff' });
      if (this.cont) { const s = G.DUEL.standings().map((o) => pl(o.p).name + ' ' + o.pts).join('   '); const ps = KAL.t('Poeng så langt:  ', 'Points so far:  ') + s; UI.text(ctx, ps, W / 2, L.lY - 16 * u, { size: UI.fitSize(ctx, ps, 12.5 * u, W - 30 * u, 800), weight: 800, align: 'center', color: '#ffe6a8' }); }
      this.drawButtons(ctx);
    },
    onBack() { G.setScene(this.cont ? 'duelResults' : 'title', {}); },
  }));

  // ---------- whose turn ----------
  G.scenes.duelTurn = G.menuScene(Object.assign({}, C, {
    enter() {
      if (!G.DUEL) { G.setScene('duelSetup', {}); return; }
      this.quitT = 0;
      G.audio.music(true, 1);
      this.layout();
      this.focus = this.buttons.findIndex((b) => b.primary);
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe;
      const bw = Math.min(W - 40 * u, 300 * u), bh = 58 * u;
      this.buttons = [
        G.backBtn(this),
        { x: W / 2 - bw / 2, y: H - sf.b - bh - 20 * u, w: bw, h: bh, big: true, primary: true, icon: 'play', label: KAL.t('KLAR!', 'READY!'), action: () => G.setScene('play', { level: G.DUEL.level, duel: true }) },
      ];
    },
    update(dt) { C.update.call(this, dt); this.quitT = Math.max(0, this.quitT - dt); },
    render(ctx) {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, D = G.DUEL, p = D.current(), t = G.sceneTime;
      UI.dim(ctx, 0.5);
      const top = this.buttons[1].y, short = H < 560 * u;
      const hd = KAL.t('DUELL  ·  ', 'DUEL  ·  ') + levelName(D.level);
      UI.text(ctx, hd, W / 2, sf.t + 34 * u, { size: UI.fitSize(ctx, hd, 15 * u, W - 140 * u, 900), weight: 900, align: 'center', spacing: 1.5, color: '#ffe6a8' });
      // the player, big, in the colour
      let y = sf.t + (short ? 76 : 120) * u;
      const big = Math.min(54 * u, W / 7);
      const k = 1 + 0.03 * Math.sin(t * 4);
      UI.text(ctx, name(p), W / 2, y, { size: big * k, weight: 900, align: 'center', spacing: 3, color: pl(p).css });
      y += big * 0.75;
      UI.text(ctx, D.turn === 0 && D.round === 0 ? KAL.t('Du begynner!', 'You start!') : KAL.t('Din tur!', 'Your turn!'), W / 2, y, { size: 17 * u, weight: 800, align: 'center' });
      y += 34 * u;
      const lead = D.leader();
      if (lead) {
        UI.text(ctx, KAL.t('Å SLÅ  ', 'TO BEAT  ') + fmt2(lead.total), W / 2, y, { size: 26 * u, weight: 900, align: 'center', color: '#ffffff' });
        y += 22 * u;
        const by = KAL.t('satt av ', 'set by ') + name(lead.p) + (G.settings.ghost ? KAL.t(' – flyr med som spøkelse', ' – flies along as a ghost') : '');
        UI.text(ctx, by, W / 2, y, { size: UI.fitSize(ctx, by, 13 * u, W - 30 * u, 700), weight: 700, align: 'center', color: pl(lead.p).css });
        y += 28 * u;
      } else {
        UI.text(ctx, D.turn === 0 ? KAL.t('Sett tiden de andre må slå', 'Set the time the others must beat') : KAL.t('Ingen har kommet i mål ennå', 'Nobody has finished yet'), W / 2, y, { size: 15 * u, weight: 700, align: 'center', color: '#c8d4ff' });
        y += 30 * u;
      }
      // who has flown this level, and the points so far
      const done = D.order.slice(0, D.turn);
      for (const q of done) {
        if (y > top - 40 * u) break;
        const r = D.res[q];
        dot(ctx, W / 2 - 90 * u, y, 6 * u, q);
        UI.text(ctx, name(q), W / 2 - 78 * u, y + 1, { size: 13 * u, weight: 800, color: pl(q).css });
        UI.text(ctx, r.dnf ? KAL.t('GA OPP', 'GAVE UP') : fmt2(r.total), W / 2 + 90 * u, y + 1, { size: 13 * u, weight: 800, align: 'right', color: r.dnf ? '#8f9cc8' : '#ffffff' });
        y += 22 * u;
      }
      if (D.round > 0 && y < top - 30 * u) { const ps = KAL.t('Poeng:  ', 'Points:  ') + D.standings().map((o) => pl(o.p).name + ' ' + o.pts).join('   '); UI.text(ctx, ps, W / 2, top - 22 * u, { size: UI.fitSize(ctx, ps, 12.5 * u, W - 30 * u, 800), weight: 800, align: 'center', color: '#ffe6a8' }); }
      if (this.quitT > 0) UI.text(ctx, KAL.t('Trykk tilbake én gang til for å avslutte duellen', 'Press back once more to end the duel'), W / 2, top - (D.round > 0 ? 44 : 22) * u, { size: 13 * u, weight: 800, align: 'center', color: '#ffb0a0' });
      this.drawButtons(ctx);
    },
    onBack() {
      if (this.quitT > 0) { G.DUEL = null; G.setScene('title', {}); return; }
      this.quitT = 2.5; G.audio.sfx('back');
    },
  }));

  // ---------- the level's result and the running total ----------
  G.scenes.duelResults = G.menuScene(Object.assign({}, C, {
    enter() {
      if (!G.DUEL || !G.DUEL.last) { G.setScene('duelSetup', {}); return; }
      G.audio.music(true, 1);
      setTimeout(() => { if (G.sceneName === 'duelResults') G.audio.sfx('fanfare', { level: 2 }); }, 300);
      this.layout();
      this.focus = this.buttons.findIndex((b) => b.primary);
    },
    layout() {
      const u = G.u, W = G.W, H = G.H, sf = G.safe, D = G.DUEL;
      const list = G.LEVELS.list, i = G.LEVELS.index(D.level), next = list[(i + 1) % list.length].id;
      const items = [
        [KAL.t('NESTE BANE', 'NEXT LEVEL'), 'continue', () => { D.newLevel(next); G.setScene('duelTurn', {}); }, true],
        [KAL.t('SAMME BANE', 'SAME LEVEL'), 'restart', () => { D.newLevel(D.level); G.setScene('duelTurn', {}); }],
        [KAL.t('VELG BANE', 'CHOOSE LEVEL'), 'list', () => G.setScene('duelSetup', { cont: true })],
        [KAL.t('AVSLUTT', 'QUIT'), 'back', () => { G.DUEL = null; G.setScene('title', {}); }],
      ];
      const one = !G.portrait && W > 640 * u, gap = 10 * u, bh = 48 * u;
      const cols = one ? 4 : 2, bw = Math.min(200 * u, (W - sf.l - sf.r - 30 * u - gap * (cols - 1)) / cols);
      const rows = one ? 1 : 2, y0 = H - sf.b - 14 * u - rows * bh - (rows - 1) * gap, x0 = W / 2 - (cols * bw + (cols - 1) * gap) / 2;
      this.buttons = items.map((it, k) => ({ x: x0 + (k % cols) * (bw + gap), y: y0 + Math.floor(k / cols) * (bh + gap), w: bw, h: bh, label: it[0], icon: it[1], action: it[2], primary: it[3] }));
      this.buttons.forEach((b) => { b.mates = this.buttons; });
    },
    render(ctx) {
      const u = G.u, W = G.W, sf = G.safe, D = G.DUEL;
      UI.dim(ctx, 0.55);
      const top = this.buttons[0].y;
      const hd = KAL.t('RESULTAT  ·  ', 'RESULT  ·  ') + levelName(D.level);
      UI.text(ctx, hd, W / 2, sf.t + 30 * u, { size: UI.fitSize(ctx, hd, 20 * u, W - 40 * u, 900), weight: 900, align: 'center', spacing: 1.5, color: '#ffe6a8' });
      const pw = Math.min(W - 30 * u, 440 * u), px = W / 2 - pw / 2;
      const rows = D.last.length, lh = Math.min(30 * u, (top - sf.t - 130 * u) / (rows + D.n + 1.5));
      let y = sf.t + 60 * u;
      UI.panel(ctx, px, y - lh * 0.7, pw, lh * (rows + 0.4), 12 * u, 0.5);
      const fs = Math.min(16 * u, lh * 0.6);
      for (const o of D.last) {
        UI.text(ctx, o.place ? o.place + '.' : '–', px + 16 * u, y, { size: fs, weight: 900, color: o.place === 1 ? '#ffd36a' : '#ffffff' });
        dot(ctx, px + 50 * u, y - 1, 6 * u, o.p);
        UI.text(ctx, name(o.p), px + 62 * u, y, { size: fs, weight: 800, color: pl(o.p).css });
        UI.text(ctx, o.r.dnf ? KAL.t('GA OPP', 'GAVE UP') : fmt2(o.r.total), px + pw - 74 * u, y, { size: fs, weight: 800, align: 'right', color: o.r.dnf ? '#8f9cc8' : '#ffffff' });
        UI.text(ctx, '+' + o.pts, px + pw - 16 * u, y, { size: fs, weight: 900, align: 'right', color: o.pts ? '#7ef0a0' : '#8f9cc8' });
        y += lh;
      }
      y += lh * 0.6;
      UI.text(ctx, KAL.t('SAMMENLAGT  ·  ', 'OVERALL  ·  ') + D.history.length + (D.history.length === 1 ? KAL.t(' bane', ' level') : KAL.t(' baner', ' levels')), W / 2, y, { size: Math.min(13 * u, fs), weight: 900, align: 'center', spacing: 2, color: '#c8d4ff' });
      y += lh * 0.95;
      for (const o of D.standings()) {
        const lead = o.place === 1 && o.pts > 0;
        if (lead) UI.icon(ctx, 'trophy', px + 22 * u, y, 8 * u, '#ffd36a');
        dot(ctx, px + 50 * u, y - 1, 6 * u, o.p);
        UI.text(ctx, name(o.p), px + 62 * u, y, { size: fs, weight: 800, color: pl(o.p).css });
        UI.text(ctx, o.pts + (o.pts === 1 ? KAL.t(' poeng', ' point') : KAL.t(' poeng', ' points')), px + pw - 16 * u, y, { size: fs, weight: 900, align: 'right', color: lead ? '#ffd36a' : '#ffffff' });
        y += lh * 0.9;
      }
      this.renderQuit(ctx);
      this.drawButtons(ctx);
    },
    update(dt) { C.update.call(this, dt); this.quitT = Math.max(0, (this.quitT || 0) - dt); },
    onBack() {
      if (this.quitT > 0) { G.DUEL = null; G.setScene('title', {}); return; }
      this.quitT = 2.5; G.audio.sfx('back');
    },
    renderQuit(ctx) { if (this.quitT > 0) UI.text(ctx, KAL.t('Trykk tilbake én gang til for å avslutte duellen', 'Press back once more to end the duel'), G.W / 2, this.buttons[0].y - 16 * G.u, { size: 13 * G.u, weight: 800, align: 'center', color: '#ffb0a0' }); },
  }));
})();
