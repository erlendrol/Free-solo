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
  const STAR = sprite(['..#..', '.###.', '#####', '.###.', '.#.#.']);

  const S = (G.shows = {
    score(d, game) {
      const s = G.fmt(game.score);
      if (d.textW(s, 'h') <= W - 2) d.text(s, W / 2, 1, 4, 'h', 'c');
      else d.text(s, W / 2, 4, 4, 'b', 'c');
      // bottom line: the next goal, alternating with ball / NORDLYS progress / multiplier
      const goal = game.goals().text;
      if (goal !== S._goal) { S._goal = goal; S._goalT = D.t; }
      const since = D.t - S._goalT;
      if (since < 3.5 || Math.floor(since / 3) % 2 === 0) {
        d.text(goal, W / 2, 18, since < 1.2 && Math.floor(since * 6) % 2 ? 3 : 4, 's', 'c');
      } else {
        d.text(game.over ? 'GAME OVER' : 'BALL ' + game.ball, 1, 18, 3, 's');
        const L = 'NORDLYS';
        for (let i = 0; i < 7; i++) d.text(L[i], 34 + i * 4, 18, i < game.letters || game.multiball ? 4 : 2, 's');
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
        d.text(n >= 7 ? 'MULTIBALL IS LIT!' : (7 - n) + ' MORE TO LIGHT', W / 2, 15, 3, 's', 'c');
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
    multiball() {
      D.show('mb', 3.4, (d, t) => {
        for (let x = 0; x < W; x++) {
          for (let k = 0; k < 3; k++) {
            const y = Math.round(12 + Math.sin(x * 0.12 + t * (3 + k) + k * 2) * (6 + k * 2));
            d.dot(x, y, 1 + k);
            d.dot(x, y + 1, 1);
          }
        }
        if (t > 0.5) { d.rect(8, 3, W - 16, 18, 0); d.text('NORDLYS', W / 2, 4, blink(t, 8) ? 4 : 3, 'b', 'c'); d.text('MULTIBALL', W / 2, 13, 4, 'b', 'c'); }
      }, 5);
    },
    jackpot(value) {
      D.show('jackpot', 2.6, (d, t) => {
        if (t < 0.9) {
          const r = t * 70;
          for (let a = 0; a < 64; a++) { const ang = (a / 64) * Math.PI * 2; d.dot(W / 2 + Math.cos(ang) * r, 12 + Math.sin(ang) * r * 0.4, 2); }
          d.fitText('JACKPOT', 5, blink(t, 10) ? 4 : 2);
        } else {
          d.text('JACKPOT', W / 2, 1, 3, 'b', 'c');
          d.fitText(G.fmt(value), 9, blink(t, 5) ? 4 : 3);
        }
      }, 6);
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
        d.text('GOD JUL', W / 2, 3, blink(lt, 1.5) ? 4 : 3, 'h', 'c');
      } else {
        const last = G.lastScore;
        if (last) { d.text('LAST GAME', W / 2, 2, 3, 's', 'c'); d.fitText(G.fmt(last), 8, 4); }
        else { d.text('LIGHT THE', W / 2, 3, 3, 'b', 'c'); d.text('NORTHERN LIGHTS', W / 2, 13, 4, 's', 'c'); }
      }
    },
  });

  // ---------- high score table ----------
  const DEFAULT = [['JUL', 3000000], ['ELG', 2000000], ['SNØ', 1500000], ['LYS', 1000000], ['ERL', 750000]];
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
