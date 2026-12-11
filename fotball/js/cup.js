'use strict';
/* Boxing Day Cup: 8-team knockout, worsening snow each round, trophy */
(function () {
  const G = window.G;
  const S = G.scenes;
  const F = () => G.font;
  const I = () => G.input;

  const ROUNDS = ['QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'];
  const ROUND_WEATHER = ['light', 'heavy', 'blizzard'];
  const team = (id) => G.TEAMS.find((t) => t.id === id);

  function poisson(lambda) {
    const L = Math.exp(-lambda);
    let k = 0, p = 1;
    do { k++; p *= Math.random(); } while (p > L);
    return k - 1;
  }

  /** quick result for CPU-only ties */
  function simulateTie(a, b, round) {
    const ra = team(a).rating, rb = team(b).rating;
    const snow = round === 2 ? 0.85 : 1;
    const ga = poisson(Math.max(0.3, (1.25 + (ra - rb) * 0.3) * snow));
    const gb = poisson(Math.max(0.3, (1.25 + (rb - ra) * 0.3) * snow));
    const r = { a, b, ga, gb };
    if (ga === gb) {
      let pa = 0, pb = 0;
      for (let i = 0; i < 5; i++) { if (Math.random() < 0.76) pa++; if (Math.random() < 0.76) pb++; }
      while (pa === pb) { if (Math.random() < 0.76) pa++; if (Math.random() < 0.76) pb++; }
      r.pa = pa; r.pb = pb;
    }
    r.w = ga > gb || (ga === gb && r.pa > r.pb) ? a : b;
    return r;
  }

  G.cup = {
    ROUNDS,
    load() { return G.store.get('cup', null); },
    save(c) { G.store.set('cup', c); },
    clear() { G.store.set('cup', null); },
    create(myId) {
      const others = G.TEAMS.map((t) => t.id).filter((id) => id !== myId);
      for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
      const teams = [myId, ...others.slice(0, 7)];
      // shuffle positions in the draw
      for (let i = teams.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [teams[i], teams[j]] = [teams[j], teams[i]]; }
      const c = { my: myId, teams, round: 0, results: [[], [], []], status: 'playing' };
      this.save(c);
      return c;
    },
    entrants(c, round) {
      if (round === 0) return c.teams;
      return c.results[round - 1].map((r) => r.w);
    },
    /** the tie the human plays this round */
    myTie(c) {
      const e = this.entrants(c, c.round);
      for (let i = 0; i < e.length; i += 2) if (e[i] === c.my || e[i + 1] === c.my) return { a: e[i], b: e[i + 1], idx: i / 2 };
      return null;
    },
    weather(c) { return ROUND_WEATHER[Math.min(c.round, 2)]; },
    /** store the human's match and play out the rest of the round */
    record(c, M) {
      const tie = this.myTie(c);
      // M.teams[0] is always the human side; map back onto the tie order
      const myIsHome = tie.a === c.my;
      const sa = myIsHome ? M.teams[0].score : M.teams[1].score;
      const sb = myIsHome ? M.teams[1].score : M.teams[0].score;
      const r = { a: tie.a, b: tie.b, ga: sa, gb: sb, mine: true };
      const pens = M.pens();
      if (pens && M.so && M.so.done) { r.pa = myIsHome ? pens[0] : pens[1]; r.pb = myIsHome ? pens[1] : pens[0]; }
      const w = M.winner();
      const winnerId = M.teams[w].def.id;
      r.w = winnerId;
      const e = this.entrants(c, c.round);
      const res = [];
      for (let i = 0; i < e.length; i += 2) res.push(i / 2 === tie.idx ? r : simulateTie(e[i], e[i + 1], c.round));
      c.results[c.round] = res;
      if (winnerId !== c.my) {
        c.status = 'out';
        c.outRound = c.round;
        // play out the rest so the bracket has a champion
        for (let rd = c.round + 1; rd < 3; rd++) {
          const en = this.entrants(c, rd), rr = [];
          for (let i = 0; i < en.length; i += 2) rr.push(simulateTie(en[i], en[i + 1], rd));
          c.results[rd] = rr;
        }
      } else if (c.round === 2) {
        c.status = 'won';
        const n = G.store.get('cupsWon', 0) + 1;
        G.store.set('cupsWon', n);
      } else {
        c.round++;
      }
      this.save(c);
      return c;
    },
    champion(c) { return c.results[2] && c.results[2][0] ? c.results[2][0].w : null; },
  };

  // ================= BRACKET SCENE =================
  S.cup = {
    enter() {
      this.t = 0;
      this.c = G.cup.load();
      if (!this.c) { G.setScene('menu'); return; }
      G.audio.ensureSong(G.music.wish);
    },
    update(dt) {
      this.t += dt;
      const c = this.c;
      if (!c) return;
      const m = I().menu;
      const tap = (r) => r && I().taps.some((t) => t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h);
      if (m.back || tap(this.backRect)) { G.audio.back(); G.setScene('menu'); return; }
      if (c.status === 'playing') {
        if (m.ok || tap(this.playRect)) {
          G.audio.select();
          const tie = G.cup.myTie(c);
          const opp = tie.a === c.my ? tie.b : tie.a;
          G.setScene('prematch', { home: team(c.my), away: team(opp), mode: 'cup', round: c.round, weather: G.cup.weather(c) });
        }
        if (tap(this.quitRect)) {
          if (this.quitArm && this.t - this.quitArm < 2.5) { G.audio.back(); G.cup.clear(); G.setScene('menu'); }
          else { this.quitArm = this.t; G.audio.blip(); }
        }
      } else if (m.ok || tap(this.playRect)) {
        G.audio.select();
        G.cup.clear();
        G.setScene('teams', { mode: 'cup' });
      }
    },
    render(c2) {
      const c = this.c;
      if (!c) return;
      const W = G.W, H = G.H, t = this.t;
      G.backdrop(c2, t, { ground: false });
      F().draw(c2, 'BOXING DAY CUP', W / 2, 4, ['#ffffff', '#fff0b0', '#ffd23a', '#ff9a2a', '#ff5a1a', '#d8301a', '#a01a10'], { scale: 2, align: 'center', shadow: '#000' });
      // bracket
      const top = 32, bottom = H - G.safe.b - 30;
      const colW = Math.floor((W - G.safe.l - G.safe.r - 16) / 4);
      const x0 = G.safe.l + 8;
      const slotH = (bottom - top) / 8;
      const drawEntry = (col, row, span, id, score, won, played) => {
        const x = x0 + col * colW;
        const y = Math.round(top + (row + span / 2) * slotH - 5);
        const mine = id === c.my;
        c2.fillStyle = mine ? 'rgba(255,210,58,0.28)' : 'rgba(0,0,0,0.45)';
        c2.fillRect(x, y, colW - 10, 10);
        if (id) {
          const tm = team(id);
          c2.drawImage(G.sprites.shirtIcon(tm.kit), x + 1, y);
          F().draw(c2, tm.id, x + 12, y + 2, played && !won ? '#667' : mine ? '#ffd23a' : '#ffffff');
          if (score != null) F().draw(c2, String(score), x + colW - 13, y + 2, won ? '#40ff70' : '#c8d4ff', { align: 'right' });
        } else {
          F().draw(c2, '...', x + 12, y + 2, '#556');
        }
        return { x, y };
      };
      for (let rd = 0; rd < 3; rd++) {
        const en = G.cup.entrants(c, rd);
        const res = c.results[rd] || [];
        const span = Math.pow(2, rd);
        for (let i = 0; i < 8 / span; i++) {
          const r = res[Math.floor(i / 2)];
          const id = rd === 0 || (c.results[rd - 1] && c.results[rd - 1].length) ? en[i] : null;
          let score = null, won = false;
          if (r) {
            const isA = i % 2 === 0;
            score = isA ? r.ga : r.gb;
            if (r.pa != null) score = `${score}(${isA ? r.pa : r.pb})`;
            won = r.w === id;
          }
          drawEntry(rd, i * span, span, id, score, won, !!r);
        }
        F().draw(c2, ['QF', 'SF', 'FINAL'][rd], x0 + rd * colW + (colW - 10) / 2, top - 10, '#8090c8', { align: 'center' });
      }
      const champ = G.cup.champion(c);
      if (champ) {
        const e = drawEntry(3, 3, 2, champ, null, true, false);
        F().draw(c2, 'WINNERS', e.x + (colW - 10) / 2, e.y - 10, '#ffd23a', { align: 'center' });
      } else {
        F().draw(c2, '?', x0 + 3 * colW + (colW - 10) / 2, top + 4 * slotH - 3, '#556', { align: 'center' });
      }
      // footer
      const fy = H - G.safe.b - 14;
      let msg;
      if (c.status === 'playing') {
        msg = `NEXT: ${ROUNDS[c.round]} - ${G.WEATHER[G.cup.weather(c)].name}`;
        this.playRect = G.uiButton(c2, 'PLAY', W - G.safe.r - 62, fy - 4, 56, true, 16);
        const armed = this.quitArm && this.t - this.quitArm < 2.5;
        this.quitRect = G.uiButton(c2, armed ? 'SURE? TAP' : 'QUIT CUP', W / 2 - 30, fy, 60);
      } else {
        msg = c.status === 'won' ? 'CUP WINNERS!' : `KNOCKED OUT IN THE ${ROUNDS[c.outRound]}`;
        this.playRect = G.uiButton(c2, 'NEW CUP', W - G.safe.r - 62, fy - 4, 56, true, 16);
        this.quitRect = null;
      }
      F().draw(c2, msg, W / 2, fy - 11, c.status === 'out' ? '#ff8a6a' : '#ffd23a', { align: 'center', shadow: '#000' });
      F().draw(c2, '( ) = PENALTIES', W - G.safe.r - 4, 4, '#5a6a98', { align: 'right' });
      this.backRect = G.uiButton(c2, 'MENU', G.safe.l + 6, fy, 40);
    },
  };

  // ================= TROPHY SCENE =================
  S.trophy = {
    enter(p) {
      this.t = 0;
      this.team = team(p.id);
      this.conf = [];
      G.audio.playSong(G.music.fanfare);
      this.musicT = 0;
      this.music2 = false;
      G.vibrate([50, 50, 50, 50, 200]);
    },
    update(dt) {
      this.t += dt;
      if (this.t > 2.6 && !this.music2) { this.music2 = true; G.audio.playSong(G.music.wish); }
      const W = G.W;
      for (let i = 0; i < 3; i++) {
        const k = this.team.kit;
        this.conf.push({ x: Math.random() * W, y: -4, vx: G.rand(-10, 10), vy: G.rand(20, 50), c: G.pick([k.shirt, k.shirt2, '#ffd23a', '#ffffff']), s: Math.random() < 0.3 ? 2 : 1 });
      }
      for (const f of this.conf) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx += Math.sin(this.t * 3 + f.y * 0.1) * 4 * dt; }
      this.conf = this.conf.filter((f) => f.y < G.H + 4);
      if (this.t > 2 && (I().menu.ok || I().taps.length || I().menu.back)) {
        G.audio.select();
        G.setScene('cup');
      }
    },
    render(c) {
      const W = G.W, H = G.H, t = this.t;
      G.backdrop(c, t);
      for (let i = 0; i < 3; i++) G.copperBar(c, H * 0.55 + Math.sin(t * 1.4 + i) * 30 - 6, 12, [45, 0, 210][i], 0.5);
      // trophy (generic silver cup)
      const cx = Math.round(W / 2), base = Math.max(Math.round(H * 0.62), 124);
      const bob = Math.round(Math.sin(t * 2) * 2);
      const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(cx + x, base + y + bob, w, h); };
      const k = this.team.kit;
      px(-14, -4, 28, 8, '#3a2a1a'); px(-12, -6, 24, 2, '#5a4028');
      px(-6, -14, 12, 8, '#c8ccd8'); px(-3, -22, 6, 8, '#e8ecf4');
      px(-16, -50, 32, 28, '#d8dce8'); px(-14, -48, 6, 24, '#ffffff'); px(8, -48, 6, 24, '#a8acb8');
      px(-18, -52, 36, 3, '#f4f6fc');
      px(-24, -48, 6, 3, '#c8ccd8'); px(-24, -48, 3, 14, '#c8ccd8'); px(-24, -36, 8, 3, '#c8ccd8');
      px(18, -48, 6, 3, '#c8ccd8'); px(21, -48, 3, 14, '#c8ccd8'); px(16, -36, 8, 3, '#c8ccd8');
      // ribbons in team colours
      px(-20, -36, 4, 18, k.shirt); px(-16, -34, 3, 14, k.shirt2);
      px(16, -36, 4, 18, k.shirt); px(13, -34, 3, 14, k.shirt2);
      if (Math.floor(t * 3) % 2) { px(-10, -46, 2, 2, '#ffffff'); px(10, -40, 1, 1, '#ffffff'); }
      for (const f of this.conf) { c.fillStyle = f.c; c.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s); }
      F().draw(c, 'CUP WINNERS!', W / 2, 8, ['#ffffff', '#fff0b0', '#ffd23a', '#ff9a2a', '#ff5a1a', '#d8301a', '#a01a10'], {
        scale: 3, align: 'center', shadow: '#14143a', wave: (i) => Math.round(Math.sin(t * 5 + i * 0.7) * 2),
      });
      F().draw(c, this.team.name, W / 2, 36, '#ffffff', { scale: 2, align: 'center', shadow: '#000' });
      F().draw(c, 'BOXING DAY CUP 1991', W / 2, 54, '#c8d4ff', { align: 'center', shadow: '#000' });
      const won = G.store.get('cupsWon', 1);
      F().draw(c, won > 1 ? `CUPS WON: ${won}` : 'YOUR FIRST CUP!', W / 2, H - G.safe.b - 26, '#40ff70', { align: 'center', shadow: '#000' });
      if (t > 2 && Math.floor(t * 2) % 2) F().draw(c, I().touchSeen ? 'TAP TO CONTINUE' : 'PRESS FIRE', W / 2, H - G.safe.b - 14, '#ffd23a', { align: 'center', shadow: '#000' });
    },
  };
})();
