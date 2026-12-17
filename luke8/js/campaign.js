'use strict';
/* CAMPAIGN — the eight nights in order: a won night opens the next one. Stars per night (the best on any level,
   and on which level), the long night's record per map, and which creatures and defenders this device has met
   (the first time one shows up, a card tells what it is). Runs in node too. */
(function () {
  const G = (typeof window !== 'undefined' ? window : globalThis).G;
  const store = () => (G.store ? G.store : { get: (k, d) => d, set() {}, del() {} });
  G.CAMP = {
    progress() {
      const p = store().get('camp', null);
      return p && Array.isArray(p.stars) ? Object.assign({ lvl: [], endless: [] }, p) : { stars: [], lvl: [], endless: [] };
    },
    stars(i) { return this.progress().stars[i] || 0; },
    level(i) { const l = this.progress().lvl[i]; return l == null ? -1 : l; },
    total() { return this.progress().stars.reduce((a, b) => a + (b || 0), 0); },
    unlocked(i) { return i === 0 || this.stars(i - 1) > 0 || !!store().get('unlockAll', false); },
    endlessOpen(i) { return this.stars(i) > 0 || !!store().get('unlockAll', false); },
    endlessBest(i) { return this.progress().endless[i] || 0; },
    // a night is over: keep the best; returns { best, first (won for the first time), next }
    finish(i, level, stars) {
      const p = this.progress();
      const first = stars > 0 && !(p.stars[i] > 0);
      if (stars > (p.stars[i] || 0) || (stars > 0 && stars === p.stars[i] && level > (p.lvl[i] == null ? -1 : p.lvl[i]))) { p.stars[i] = stars; p.lvl[i] = level; }
      store().set('camp', p);
      return { best: p.stars[i] || 0, first, next: i + 1 < G.MAPS.length ? i + 1 : null };
    },
    endless(i, waves) {
      const p = this.progress();
      const rec = waves > (p.endless[i] || 0);
      if (rec) { p.endless[i] = waves; store().set('camp', p); }
      return rec;
    },
    seen(k) { return (store().get('seen', []) || []).indexOf(k) >= 0; },
    see(k) { const s = store().get('seen', []) || []; if (s.indexOf(k) < 0) { s.push(k); store().set('seen', s); } },
  };
})();
