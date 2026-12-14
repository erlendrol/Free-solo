'use strict';
/* Progress: missions (three at a time per level), ranks, cosmetic unlocks, totals and high scores.
   Pure logic around a small key/value store (G.store in the browser, a plain object in tests). */
(function () {
  const G = (window.G = window.G || {});
  // names shown on screen: English when the calendar says so (js/lang.js); Norwegian without it (node)
  const say = (no, en) => (window.KAL ? window.KAL.t(no, en) : no);

  // ---------- cosmetics ----------
  G.COSMETICS = {
    sled: [
      { id: 'kjelke', name: say('KJELKE', 'SLED'), lvl: 1 },
      { id: 'ratt', name: say('RATTKJELKE', 'WHEEL SLED'), lvl: 4 },
      { id: 'akebrett', name: say('AKEBRETT', 'TOBOGGAN'), lvl: 8 },
      { id: 'pulk', name: 'PULK', lvl: 11 },
      { id: 'slede', name: say('GULLSLEDE', 'GOLDEN SLEIGH'), lvl: 15 },
    ],
    hat: [
      { id: 'lue', name: say('NISSELUE', 'SANTA HAT'), lvl: 1 },
      { id: 'marius', name: say('MARIUSLUE', 'MARIUS BEANIE'), lvl: 2 },
      { id: 'gevir', name: say('REINSDYRGEVIR', 'ANTLERS'), lvl: 6 },
      { id: 'stjerne', name: say('STJERNELUE', 'STAR HAT'), lvl: 10 },
      { id: 'krone', name: say('KRONE', 'CROWN'), lvl: 14 },
    ],
    scarf: [
      { id: 'rod', name: say('RØDT', 'RED'), lvl: 1 },
      { id: 'svarthvit', name: say('SVART-HVITT', 'BLACK & WHITE'), lvl: 3 },
      { id: 'nordlys', name: say('NORDLYS', 'AURORA'), lvl: 7 },
      { id: 'gull', name: say('GULL', 'GOLD'), lvl: 12 },
    ],
    trail: [
      { id: 'none', name: say('INGEN', 'NONE'), lvl: 1 },
      { id: 'gnist', name: say('GNISTER', 'SPARKS'), lvl: 5 },
      { id: 'nordlys', name: say('NORDLYS', 'AURORA'), lvl: 9 },
      { id: 'stjerner', name: say('STJERNER', 'STARS'), lvl: 13 },
      { id: 'regnbue', name: say('REGNBUE', 'RAINBOW'), lvl: 16 },
    ],
  };
  G.CAT_NAMES = { sled: 'SLED', hat: 'HAT', scarf: 'SCARF', trail: 'TRAIL' };

  const RANKS = say(['FJØSNISSE', 'LÅVENISSE', 'KJELKENISSE', 'BAKKENISSE', 'HOPPNISSE', 'PAKKENISSE', 'PIPENISSE', 'STJERNENISSE',
    'SKREDNISSE', 'NORDLYSNISSE', 'BYMARKSNISSE', 'GRÅKALLNISSE', 'DOMNISSE', 'BAKKLANDSNISSE', 'JULENISSE'],
  ['BARN ELF', 'HAYLOFT ELF', 'SLED ELF', 'HILL ELF', 'JUMP ELF', 'PARCEL ELF', 'CHIMNEY ELF', 'STAR ELF',
    'AVALANCHE ELF', 'AURORA ELF', 'BYMARKA ELF', 'GRÅKALLEN ELF', 'CATHEDRAL ELF', 'BAKKLANDET ELF', 'SANTA CLAUS']);
  G.rankName = (lvl) => (lvl <= RANKS.length ? RANKS[lvl - 1] : RANKS[RANKS.length - 1] + ' ★' + (lvl - RANKS.length));

  // ---------- missions ----------
  // stat: key in the run stats; total: counts over many runs (from when the mission appeared)
  const TYPES = {
    dist: { stat: 'dist', text: (n) => `Ride ${n} m in one run` },
    flips: { stat: 'flips', text: (n) => (n === 1 ? 'Do a backflip' : `Do ${n} backflips in one run`) },
    multi: { stat: 'maxFlips', text: (n) => `Do a ${['', 'single', 'double', 'triple', 'quadruple'][n] || n + 'x'} backflip` },
    grind: { stat: 'grind', text: (n) => `Grind ${n} m in one run` },
    grind1: { stat: 'maxGrind', text: (n) => `Grind ${n} m in one go` },
    deliver: { stat: 'delivered', text: (n) => (n === 1 ? 'Drop a present down a chimney' : `Deliver ${n} presents in one run`) },
    stars: { stat: 'stars', text: (n) => `Collect ${n} stars in one run` },
    bounce: { stat: 'bounces', text: (n) => (n === 1 ? 'Bounce on a snow pile' : `Bounce on ${n} snow piles in one run`) },
    combo: { stat: 'maxCombo', text: (n) => `Get a ${n}x combo` },
    score: { stat: 'score', text: (n) => `Score ${G.fmtNum(n)} in one run` },
    perfect: { stat: 'perfects', text: (n) => `Land ${n} perfect landings in one run` },
    air: { stat: 'maxAir', text: (n) => `Stay in the air for ${n} seconds` },
    rocks: { stat: 'rocks', text: (n) => `Jump over ${n} rocks or logs in one run` },
    avalanche: { stat: 'avalanches', text: (n) => (n === 1 ? 'Outrun the snow slide' : `Outrun ${n} snow slides in one run`) },
    flipDeliver: { stat: 'flipDeliver', text: (n) => (n === 1 ? 'Deliver a present mid-backflip' : `Deliver ${n} presents mid-backflip in one run`) },
    zone: { stat: 'zone', text: (n) => `Reach ${G.ZONES ? G.ZONES[Math.min(n, G.ZONES.length - 1)].name.charAt(0) + G.ZONES[Math.min(n, G.ZONES.length - 1)].name.slice(1).toLowerCase() : 'zone ' + n}` },
    tdist: { stat: 'dist', total: true, text: (n) => `Ride ${G.fmtNum(n)} m in total` },
    tstars: { stat: 'stars', total: true, text: (n) => `Collect ${n} stars in total` },
    tdeliver: { stat: 'delivered', total: true, text: (n) => `Deliver ${n} presents in total` },
    tflips: { stat: 'flips', total: true, text: (n) => `Do ${n} backflips in total` },
  };
  G.MISSION_TYPES = TYPES;
  G.fmtNum = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  const LEVELS = [
    [['dist', 250], ['flips', 1], ['stars', 25]],
    [['deliver', 1], ['grind', 8], ['bounce', 1]],
    [['dist', 700], ['perfect', 5], ['rocks', 2]],
    [['multi', 2], ['deliver', 4], ['tstars', 100]],
    [['combo', 4], ['grind', 25], ['zone', 2]],
    [['dist', 1500], ['score', 15000], ['air', 2]],
    [['avalanche', 1], ['flips', 8], ['deliver', 8]],
    [['flipDeliver', 1], ['grind1', 12], ['stars', 120]],
    [['zone', 3], ['combo', 7], ['tdist', 10000]],
    [['multi', 3], ['bounce', 6], ['score', 40000]],
    [['dist', 3000], ['deliver', 15], ['perfect', 40]],
    [['zone', 4], ['flips', 20], ['grind', 80]],
    [['avalanche', 2], ['air', 3], ['combo', 10]],
    [['dist', 4500], ['flipDeliver', 3], ['tdeliver', 150]],
    [['score', 100000], ['combo', 14], ['flips', 40]],
  ];
  // beyond the authored levels: a mix that keeps growing slowly
  function procLevel(lvl) {
    const k = lvl - LEVELS.length;   // 1, 2, 3 ...
    const r = G.RNG(lvl * 7919);
    const pool = [
      ['dist', 4000 + 500 * k], ['score', 100000 + 20000 * k], ['flips', 30 + 5 * k], ['deliver', 15 + 3 * k], ['grind', 80 + 15 * k],
      ['combo', 10 + k], ['perfect', 40 + 5 * k], ['stars', 150 + 20 * k], ['avalanche', 2 + Math.floor(k / 3)], ['flipDeliver', 2 + Math.floor(k / 2)],
      ['tdist', 20000 + 5000 * k], ['bounce', 8 + 2 * k], ['air', 3], ['multi', 3],
    ];
    const out = [];
    while (out.length < 3) { const c = pool[Math.floor(r() * pool.length)]; if (!out.some((o) => o[0] === c[0])) out.push(c); }
    return out;
  }
  G.levelMissions = (lvl) => (lvl <= LEVELS.length ? LEVELS[lvl - 1] : procLevel(lvl)).map(([type, n]) => ({ type, n }));
  G.missionText = (m) => TYPES[m.type].text(m.n);

  const DEF = () => ({
    v: 1, level: 1, done: [false, false, false], base: [0, 0, 0],
    totals: { dist: 0, stars: 0, flips: 0, delivered: 0, runs: 0, grind: 0, score: 0 },
    best: { dist: 0, score: 0 }, scores: [],
    unlocked: { sled: ['kjelke'], hat: ['lue'], scarf: ['rod'], trail: ['none'] },
    equip: { sled: 'kjelke', hat: 'lue', scarf: 'rod', trail: 'none' },
    seen: [], howto: false, fresh: [],
  });

  class Progress {
    constructor(store) {
      this.store = store;
      this.d = DEF();
      const s = store.get('progress', null);
      if (s && s.v === 1) {
        const d = this.d;
        d.level = Math.max(1, Math.min(999, Math.floor(+s.level || 1)));
        for (let i = 0; i < 3; i++) { d.done[i] = !!(s.done && s.done[i]); d.base[i] = +((s.base && s.base[i]) || 0) || 0; }
        for (const k in d.totals) d.totals[k] = Math.max(0, +((s.totals && s.totals[k]) || 0) || 0);
        d.best.dist = Math.max(0, +((s.best && s.best.dist) || 0) || 0); d.best.score = Math.max(0, +((s.best && s.best.score) || 0) || 0);
        if (Array.isArray(s.scores)) d.scores = s.scores.filter((e) => e && isFinite(e.score)).slice(0, 5);
        for (const c in d.unlocked) d.unlocked[c] = this.unlockedFor(c, d.level);
        if (s.equip) for (const c in d.equip) if (s.equip[c] && d.unlocked[c].indexOf(s.equip[c]) >= 0) d.equip[c] = s.equip[c];
        d.howto = !!s.howto;
        d.fresh = Array.isArray(s.fresh) ? s.fresh.filter((x) => typeof x === 'string').slice(0, 20) : [];
      }
      this.run = null;
    }
    save() { this.store.set('progress', this.d); }
    unlockedFor(cat, lvl) { return G.COSMETICS[cat].filter((c) => c.lvl <= lvl).map((c) => c.id); }
    get level() { return this.d.level; }
    rank() { return G.rankName(this.d.level); }
    missions() { return G.levelMissions(this.d.level); }

    value(i, stats) {
      const m = this.missions()[i], T = TYPES[m.type];
      const runV = stats ? +stats[T.stat] || 0 : 0;
      if (T.total) return (this.d.totals[T.stat] || 0) + runV - this.d.base[i];
      return runV;
    }
    // [{text, done, value, n, frac}]
    status(stats) {
      return this.missions().map((m, i) => {
        const v = this.d.done[i] ? m.n : Math.min(m.n, this.value(i, stats));
        return { type: m.type, n: m.n, text: G.missionText(m), done: this.d.done[i], value: v, frac: m.n > 0 ? v / m.n : 1, total: !!TYPES[m.type].total };
      });
    }

    startRun() { this.run = { completed: [] }; }
    // call during a run; returns indexes completed just now
    check(stats) {
      const out = [];
      const ms = this.missions();
      for (let i = 0; i < 3; i++) {
        if (this.d.done[i]) continue;
        if (this.value(i, stats) >= ms[i].n) { this.d.done[i] = true; out.push(i); if (this.run) this.run.completed.push(i); }
      }
      if (out.length) this.save();
      return out;
    }

    finishRun(stats) {
      const d = this.d;
      const newly = this.check(stats);
      const completed = this.run ? this.run.completed.slice() : newly;
      d.totals.dist += Math.floor(stats.dist || 0);
      d.totals.stars += stats.stars || 0;
      d.totals.flips += stats.flips || 0;
      d.totals.delivered += stats.delivered || 0;
      d.totals.grind += Math.floor(stats.grind || 0);
      d.totals.score += stats.score || 0;
      d.totals.runs++;
      const best = { dist: stats.dist > d.best.dist, score: stats.score > d.best.score };
      if (best.dist) d.best.dist = Math.floor(stats.dist);
      if (best.score) d.best.score = stats.score;
      let place = -1;
      if (stats.score > 0) {
        const e = { score: stats.score, dist: Math.floor(stats.dist), lvl: d.level };
        d.scores.push(e);
        d.scores.sort((a, b) => b.score - a.score);
        d.scores = d.scores.slice(0, 5);
        place = d.scores.indexOf(e);
      }
      let levelUp = null;
      if (d.done.every(Boolean)) levelUp = this.levelUp();
      this.run = null;
      this.save();
      return { completed, best, place, levelUp, level: d.level };
    }

    levelUp() {
      const d = this.d;
      const from = d.level;
      d.level++;
      d.done = [false, false, false];
      const ms = this.missions();
      d.base = ms.map((m) => (TYPES[m.type].total ? d.totals[TYPES[m.type].stat] || 0 : 0));
      const unlocks = [];
      for (const c in G.COSMETICS) {
        for (const it of G.COSMETICS[c]) if (it.lvl === d.level) { unlocks.push({ cat: c, id: it.id, name: it.name }); d.fresh.push(c + ':' + it.id); }
        d.unlocked[c] = this.unlockedFor(c, d.level);
      }
      return { from, to: d.level, rank: this.rank(), unlocks };
    }

    equip(cat, id) {
      if (!this.d.unlocked[cat] || this.d.unlocked[cat].indexOf(id) < 0) return false;
      this.d.equip[cat] = id;
      this.d.fresh = this.d.fresh.filter((f) => f !== cat + ':' + id);
      this.save();
      return true;
    }
    nextUnlock() {
      let best = null;
      for (const c in G.COSMETICS) for (const it of G.COSMETICS[c]) if (it.lvl > this.d.level && (!best || it.lvl < best.lvl)) best = Object.assign({ cat: c }, it);
      return best;
    }
  }
  G.Progress = Progress;
})();
