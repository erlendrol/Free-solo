'use strict';
/* DMD shows for game events and attract mode. */
(function () {
  const G = window.G;
  const D = G.dmd;
  const W = D.W;
  const blink = (t, hz) => Math.floor(t * (hz || 6)) % 2 === 0;

  function sprite(rows) { return rows.map((r) => r.split('').map((c) => (c === '#' ? 4 : c === '+' ? 3 : c === '-' ? 2 : 0))); }
  function blit(d, spr, x, y) { for (let j = 0; j < spr.length; j++) for (let i = 0; i < spr[j].length; i++) if (spr[j][i]) d.dot(x + i, y + j, spr[j][i]); }

  const SKIER = sprite([
    '..##....',
    '..##....',
    '.####...',
    '#.##.#..',
    '..##..#.',
    '.#..#...',
    '#####+++',
  ]);
  const SLEIGH = sprite([
    '.....#.#..........',
    '.....###.....##...',
    '#...#####..+####..',
    '.####..#...++++##.',
    '..#.#..#..########',
    '...................',
  ]);
  const PRESENT = sprite(['#+#+#', '+++++', '#+#+#', '#+#+#']);
  const TRAM = sprite([
    '.....#......',
    '....#.......',
    '############',
    '#--#--#--#-#',
    '#--#--#--#-#',
    '############',
    '.##......##.',
  ]);
  const STAR = sprite(['..#..', '.###.', '#####', '.###.', '.#.#.']);

  const S = (G.shows = {
    score(d, game) {
      const s = G.fmt(game.score);
      const gl = game.goals();
      if (game.cur) {
        // a mode is running: score smaller, countdown on the right
        d.text(s, 2, 2, 4, 'b');
        const sec = Math.max(0, Math.ceil(game.cur.t));
        d.text(String(sec), W - 2, 1, sec <= 5 && Math.floor(D.t * 4) % 2 ? 2 : 4, 'h', 'r');
        d.text(game.cur.def.name, 2, 11, 3, 's');
        d.text(gl.text, 2, 18, 4, 's');
        return;
      }
      if (d.textW(s, 'h') <= W - 2) d.text(s, W / 2, 1, 4, 'h', 'c');
      else d.text(s, W / 2, 4, 4, 'b', 'c');
      // bottom line: the next goal, alternating with ball / NORDLYS progress / multiplier
      const goal = gl.text;
      if (goal !== S._goal) { S._goal = goal; S._goalT = D.t; }
      const since = D.t - S._goalT;
      if (since < 3.5 || Math.floor(since / 3) % 2 === 0) {
        d.text(goal, W / 2, 18, since < 1.2 && Math.floor(since * 6) % 2 ? 3 : 4, 's', 'c');
      } else {
        d.text(game.over ? 'GAME OVER' : 'BALL ' + game.ball, 1, 18, 3, 's');
        const L = 'NORDLYS';
        for (let i = 0; i < 7; i++) d.text(L[i], 34 + i * 4, 18, game.letters[i] || game.mb === 'wizard' ? 4 : 1, 's');
        d.text(game.multiball ? 'MB' : game.bonusX + 'X', W - 1, 18, 3, 's', 'r');
      }
    },
    letters(n, prio) {
      D.show('letters', 1.6, (d, t) => {
        const L = 'NORDLYS';
        for (let i = 0; i < 7; i++) {
          const lit = i < n - 1 || (i === n - 1 && blink(t, 8));
          d.text(L[i], 6 + i * 12, 2, lit ? 4 : 1, 'b');
        }
        d.text(n >= 7 ? 'NORDLYS IS LIT!' : (7 - n) + ' MORE TO LIGHT', W / 2, 15, 3, 's', 'c');
      }, prio || 2);
    },
    jump(m, record) {
      D.show('jump', 2.4, (d, t) => {
        // hill
        for (let x = 0; x < W; x++) { const y = 23 - Math.max(0, Math.round((x - 20) * 0.12)); if (x > 18) d.dot(x, Math.min(23, 14 + Math.round((x - 18) * 0.11)), 1); void y; }
        const u = Math.min(1, t / 1.2);
        const x = Math.round(-6 + u * 62), y = Math.round(10 - Math.sin(u * Math.PI) * 9 + u * 6);
        blit(d, SKIER, x, y);
        if (t > 1.2) {
          d.text(m.toFixed(1) + ' M', W - 2, 2, blink(t, 5) ? 4 : 3, 'b', 'r');
          d.text(record ? 'HILL RECORD!' : 'SKI JUMP', W - 2, 12, 3, 's', 'r');
        } else d.text('SKI JUMP', W - 2, 2, 3, 's', 'r');
      }, 3);
    },
    sleigh(n, val) {
      D.show('sleigh', 2.0, (d, t) => {
        const x = Math.round(W - t * 80);
        blit(d, SLEIGH, x, 2);
        for (let i = 0; i < 6; i++) d.dot(x + 20 + i * 4, 4 + ((i + Math.floor(t * 10)) % 3), 2);
        d.text('SLEIGH RIDE ' + (n > 1 ? 'X' + n : ''), W / 2, 10, 4, 'b', 'c');
        d.text(G.fmt(val), W / 2, 18, 3, 's', 'c');
      }, 2);
    },
    present(n, val) {
      D.show('present', 2.2, (d, t) => {
        // chimney
        d.rect(10, 14, 12, 10, 2); d.rect(8, 12, 16, 2, 3);
        const y = Math.min(13, Math.round(-4 + t * 30));
        if (t < 0.8) blit(d, PRESENT, 14, y);
        if (t > 0.6) for (let i = 0; i < 5; i++) d.dot(12 + i * 2 + Math.round(Math.sin(t * 9 + i) * 2), 10 - Math.round((t - 0.6) * 12 + i) % 9, 2);
        d.text('PRESENT ' + n, 60, 2, 4, 'b', 'c');
        d.text('DELIVERED!', 60, 10, blink(t, 6) ? 4 : 3, 'b', 'c');
        d.text(G.fmt(val), 60, 18, 3, 's', 'c');
      }, 3);
    },
    // Gråkallbanen: the tram climbs, the stop is announced
    tram(o) {
      D.show('tram', 2.0, (d, t) => {
        for (let x = 0; x < 44; x++) d.dot(x, 22 - Math.round(x * 0.28), 1);
        const u = Math.min(1, t / 1.0), x = Math.round(-10 + u * 30);
        blit(d, TRAM, x, 13 - Math.round((x + 6) * 0.28));
        d.text(o.end ? 'END OF THE LINE' : 'NEXT STOP', 70, 1, 3, 's', 'c');
        d.text(o.stop, 70, 8, blink(t, 5) ? 4 : 3, 'b', 'c');
        d.text(o.boarding ? 'ALL ABOARD!' : G.fmt(o.val), 70, 17, 3, 's', 'c');
      }, 3);
    },
    sleighLit(src) {
      D.show('sleighLit', 2.6, (d, t) => {
        const x = Math.round(W - ((t * 70) % (W + 30)));
        blit(d, SLEIGH, x, 1);
        d.text('SLEIGH IS READY', W / 2, 9, blink(t, 6) ? 4 : 3, 's', 'c');
        d.text(src === 'lian' ? 'LIAN! RIDE THE TRAM' : 'RIDE THE TRAM', W / 2, 17, 3, 's', 'c');
      }, 4);
    },
    delivery(o) {
      D.show('delivery', 2.8, (d, t) => {
        d.rect(8, 14, 12, 10, 2); d.rect(6, 12, 16, 2, 3);
        const y = Math.min(13, Math.round(-6 + t * 26));
        if (t < 1) d.rect(12, y, 4, 4, 4);
        if (t > 0.8) for (let i = 0; i < 6; i++) d.dot(10 + i * 2 + Math.round(Math.sin(t * 9 + i) * 2), 11 - (Math.round((t - 0.8) * 12 + i) % 9), 2);
        d.text("SANTA'S DELIVERY", 58, 1, 3, 's', 'c');
        d.text(G.fmt(o.val), 58, 9, blink(t, 5) ? 4 : 3, 'b', 'c');
        d.text(o.n > 1 ? 'DELIVERY ' + o.n : 'DOWN THE CHIMNEY', 58, 18, 3, 's', 'c');
      }, 5);
    },
    multiball() {
      D.show('mb', 3.4, (d, t) => {
        for (let x = 0; x < W; x++) {
          for (let k = 0; k < 3; k++) {
            const y = Math.round(12 + Math.sin(x * 0.12 + t * (3 + k) + k * 2) * (6 + k * 2));
            d.dot(x, y, 1 + k);
            d.dot(x, y + 1, 1);
          }
        }
        if (t > 0.5) { d.rect(8, 3, W - 16, 18, 0); d.text('MIDNIGHT', W / 2, 4, blink(t, 8) ? 4 : 3, 'b', 'c'); d.text('MULTIBALL', W / 2, 13, 4, 'b', 'c'); }
      }, 5);
    },
    jackpot(value, sup) {
      const word = sup ? 'SUPER JACKPOT' : 'JACKPOT';
      D.show('jackpot', sup ? 3.2 : 2.6, (d, t) => {
        if (t < 0.9) {
          const r = t * 70;
          for (let a = 0; a < 64; a++) { const ang = (a / 64) * Math.PI * 2; d.dot(W / 2 + Math.cos(ang) * r, 12 + Math.sin(ang) * r * 0.4, 2); }
          d.fitText(word, 5, blink(t, 10) ? 4 : 2);
        } else {
          d.text(word, W / 2, 1, 3, 'b', 'c');
          d.fitText(G.fmt(value), 9, blink(t, 5) ? 4 : 3);
        }
      }, 6);
    },
    bridge(n, val) {
      D.show('bridge', 1.8, (d, t) => {
        // the portal and a ball crossing the bridge
        for (let x = 6; x < 40; x++) d.dot(x, 18 - Math.round(Math.sin(((x - 6) / 34) * Math.PI) * 6), 2);
        d.rect(5, 10, 2, 9, 3); d.rect(39, 10, 2, 9, 3); for (let x = 4; x < 43; x++) d.dot(x, 9, 3);
        const u = Math.min(1, t / 1.1), bx = Math.round(6 + u * 34), by = 16 - Math.round(Math.sin(u * Math.PI) * 6);
        d.rect(bx - 1, by - 2, 3, 3, 4);
        d.text('BRIDGE', 69, 2, 4, 'b', 'c');
        d.text(n > 1 ? 'X' + n : 'CROSSED', 69, 11, 3, 's', 'c');
        d.text(G.fmt(val), 69, 18, 3, 's', 'c');
      }, 2);
    },
    lock(n, of) {
      D.show('lock', 2.2, (d, t) => {
        // cathedral front
        d.rect(6, 8, 24, 15, 1); d.rect(6, 4, 5, 19, 2); d.rect(25, 4, 5, 19, 2);
        for (let i = 0; i < 4; i++) { d.dot(8 - i + 1, 4 - i, 3); d.dot(27 + i - 1, 4 - i, 3); }
        d.rect(15, 14, 6, 9, 0);
        for (let i = 0; i < of; i++) d.rect(13 + i * 6, 17, 3, 3, i < n ? (blink(t, 6) ? 4 : 3) : 1);
        d.text(n >= of ? 'MULTIBALL!' : 'BALL ' + n + ' LOCKED', 64, 4, blink(t, 5) ? 4 : 3, 's', 'c');
        d.text(n >= of ? 'MIDNIGHT' : (of - n) + ' MORE', 64, 13, 4, 'b', 'c');
      }, 4);
    },
    modeStart(mode, game) {
      D.show('modeStart', 2.4, (d, t) => {
        const k = Math.min(1, t * 3);
        d.frame(blink(t, 4) ? 3 : 2);
        d.fitText(mode.name, Math.round(-12 + 14 * k), 4);
        const g = game && game.cur;
        const what = mode.id === 'hunt' ? 'FIND ' + (g ? g.goal : 3) + ' PRESENTS' : mode.id === 'ride' ? (g ? g.goal : 4) + ' LOOPS / RAMPS' : mode.id === 'jump' ? (g ? g.goal : 3) + ' SKI JUMPS' : mode.id === 'tram' ? 'RIDE THE TRAM ' + (g ? g.goal : 3) + 'X' : (g ? g.goal : 3) + ' CHIMNEYS';
        if (t > 0.5) d.text(what, W / 2, 17, 3, 's', 'c');
      }, 5);
    },
    modeProgress(o) {
      D.show('modeProg', 1.5, (d, t) => {
        d.text(o.mode.id === 'jump' && o.dist ? o.dist.toFixed(1) + ' M' : o.mode.id === 'ride' && o.chain > 1 ? 'SLEIGH X' + o.chain : o.mode.id === 'hunt' ? 'FOUND ONE!' : o.mode.id === 'tram' ? 'ALL ABOARD!' : 'DELIVERED!', W / 2, 1, blink(t, 7) ? 4 : 3, 'b', 'c');
        d.text(G.fmt(o.val), W / 2, 10, 4, 'b', 'c');
        for (let i = 0; i < o.goal; i++) d.rect(W / 2 - o.goal * 4 + i * 8 + 1, 19, 6, 3, i < o.n ? 4 : 1);
      }, 3);
    },
    modeComplete(o) {
      D.show('modeDone', 3.0, (d, t) => {
        for (let i = 0; i < 5; i++) blit(d, STAR, (i * 23 + Math.floor(t * 30)) % 100 - 4, i % 2 ? 1 : 18);
        d.text(o.mode.name, W / 2, 1, 3, 's', 'c');
        d.fitText(t < 1.3 ? 'COMPLETE!' : G.fmt(o.total), 8, blink(t, 6) ? 4 : 3);
      }, 6);
    },
    wizard() {
      D.show('wizard', 4.2, (d, t) => {
        for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) {
          const y = Math.round(12 + Math.sin(x * 0.1 + t * (2.5 + k) + k * 1.7) * (5 + k * 2.2));
          d.dot(x, y, 1 + (k % 3)); d.dot(x, y + 1, 1);
        }
        if (t > 0.8) { d.rect(10, 3, W - 20, 18, 0); d.text('NORDLYS', W / 2, 4, blink(t, 8) ? 4 : 3, 'b', 'c'); d.text('THE NORTHERN LIGHTS', W / 2, 14, 4, 's', 'c'); }
      }, 7);
    },
    aurora(o) {
      D.show('aurora', 2.2, (d, t) => {
        for (let x = 0; x < W; x++) { const y = Math.round(20 + Math.sin(x * 0.15 + t * 6) * 3); d.dot(x, y, 1); }
        d.text('AURORA JACKPOT', W / 2, 1, 3, 's', 'c');
        d.fitText(G.fmt(o.value), 7, blink(t, 6) ? 4 : 3);
        d.text(o.left ? o.left + ' MORE' : 'ALL LIT!', W / 2, 18, 2, 's', 'c');
      }, 6);
    },
    superAurora(v) {
      D.show('superAurora', 3.6, (d, t) => {
        for (let i = 0; i < 40; i++) d.dot((i * 37 + Math.floor(t * 40)) % W, (i * 11 + Math.floor(t * 23)) % H, blink(t + i, 5) ? 4 : 2);
        d.text('SUPER AURORA', W / 2, 1, 4, 'b', 'c');
        d.fitText(G.fmt(v), 10, 4);
      }, 8);
    },
    bonus(bonus, x, total, tilted) {
      D.show('bonus', 2.7, (d, t) => {
        if (tilted) { d.fitText('TILT', 2, 4); d.text('NO BONUS', W / 2, 17, 3, 's', 'c'); return; }
        const k = Math.min(1, t / 1.1);
        d.text('BONUS', 2, 1, 3, 'b');
        d.text(G.fmt(Math.round(bonus * k)), W - 2, 1, 4, 'b', 'r');
        if (t > 1.2) { d.text('X ' + x, 2, 9, 3, 'b'); }
        if (t > 1.7) { d.text('= ' + G.fmt(total), W - 2, 16, blink(t, 6) ? 4 : 3, 'b', 'r'); }
      }, 4);
    },
    simple(l1, l2, dur, prio) { G.dmd.flash(l1, l2, dur, prio); },
    star(text) {
      D.show(text, 1.6, (d, t) => {
        for (let i = 0; i < 5; i++) blit(d, STAR, (i * 23 + Math.floor(t * 30)) % 100 - 4, i % 2 ? 1 : 18);
        d.fitText(text, 5, blink(t, 7) ? 4 : 3);
      }, 3);
    },

    // ---------- attract ----------
    attractIdle(d, t) {
      const scores = G.scores.list();
      const phase = Math.floor(t / 3.2) % 6;
      const lt = t % 3.2;
      if (phase === 0) {
        for (let x = 0; x < W; x++) { const y = Math.round(18 + Math.sin(x * 0.1 + t * 2) * 4); d.dot(x, y, 1); d.dot(x, y + 1, 2); }
        d.text('NORDLYS', W / 2, 2, 4, 'b', 'c');
        d.text('CHRISTMAS PINBALL', W / 2, 11, 3, 's', 'c');
      } else if (phase === 1) {
        d.text(G.input.touchSeen || G.input.lastDevice === 'touch' ? 'TAP START' : 'PRESS ENTER', W / 2, 5, blink(lt, 2) ? 4 : 2, 'b', 'c');
        d.text('TO PLAY', W / 2, 15, 3, 's', 'c');
      } else if (phase === 2 || phase === 3) {
        const off = (phase - 2) * 3;
        d.text(phase === 2 ? 'HIGH SCORES' : '', W / 2, 0, 2, 's', 'c');
        for (let i = 0; i < 3; i++) {
          const s = scores[off + i];
          if (!s) continue;
          const y = (phase === 2 ? 6 : 1) + i * 6;
          d.text(off + i + 1 + '.' + s.name, 2, y, 3, 's');
          d.text(G.fmt(s.score), W - 2, y, 4, 's', 'r');
        }
      } else if (phase === 4) {
        if (KAL.en) { d.text('MERRY', W / 2, 3, blink(lt, 1.5) ? 4 : 3, 'b', 'c'); d.text('CHRISTMAS', W / 2, 13, blink(lt, 1.5) ? 4 : 3, 'b', 'c'); }
        else d.text('GOD JUL', W / 2, 3, blink(lt, 1.5) ? 4 : 3, 'h', 'c');
      } else {
        const last = G.lastScore;
        if (last) { d.text('LAST GAME', W / 2, 2, 3, 's', 'c'); d.fitText(G.fmt(last), 8, 4); }
        else { d.text('LIGHT THE', W / 2, 3, 3, 'b', 'c'); d.text('NORTHERN LIGHTS', W / 2, 13, 4, 's', 'c'); }
      }
    },
  });

  // ---------- high score table ----------
  // fifth place: the first three letters of the player's name from the calendar (REN, the reindeer, without one)
  const MINE = G.font.fold(KAL.NAME).replace(/[^A-Z0-9ÆØÅ]/g, '').slice(0, 3) || 'REN';
  const DEFAULT = [['JUL', 3000000], ['ELG', 2000000], ['SNØ', 1500000], ['LYS', 1000000], [MINE, 750000]];
  G.scores = {
    list() {
      const l = G.store.get('scores', null);
      if (Array.isArray(l) && l.length) return l;
      return DEFAULT.map(([name, score]) => ({ name, score }));
    },
    rank(score) {
      const l = this.list();
      let i = 0;
      while (i < l.length && l[i].score >= score) i++;
      return i < 5 ? i : -1;
    },
    add(name, score) {
      const l = this.list();
      const i = this.rank(score);
      if (i < 0) return -1;
      l.splice(i, 0, { name, score });
      G.store.set('scores', l.slice(0, 5));
      return i;
    },
    reset() { G.store.set('scores', null); },
  };
})();
