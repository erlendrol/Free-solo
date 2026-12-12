'use strict';
/* The competition: four competitors (players or CPU rivals), the events in order, start lists and heats,
   results with ranks/medals/points, the medal table, records and saving. Pure logic (runs in node). */
(function () {
  const G = (window.G = window.G || {});
  const PTS = [5, 3, 2, 1];               // placing points (tie-break in the medal table)

  // ---------- competitors ----------
  G.makeCompetitors = function (humans, seed) {
    const r = G.RNG(seed || 1);
    const pool = G.RIVALS.map((x, i) => i);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    let k = 0;
    return [0, 1, 2, 3].map((seat) => {
      const S = G.SEATS[seat];
      if (humans[seat]) return { seat, human: true, name: S.name, short: S.name, town: null, flag: [S.col, '#ffffff'], skill: 0 };
      const R = G.RIVALS[pool[k++]];
      return { seat, human: false, name: R.name, short: R.name, town: R.town, flag: R.flag.slice(), skill: R.skill };
    });
  };

  // compare two values for an event (true = a is better)
  G.better = (ev, a, b) => (G.eventById(ev).high ? a > b : a < b);
  // ranks with ties (equal values share a rank)
  G.rankList = function (ev, list) {
    const E = G.eventById(ev);
    const key = (x) => (x.dnf ? (E.high ? -1e9 : 1e9) : x.value);
    const s = list.slice().sort((a, b) => (E.high ? key(b) - key(a) : key(a) - key(b)) || a.seat - b.seat);
    let rank = 0, prev = null;
    s.forEach((x, i) => {
      const v = Math.round(key(x) * 100);
      if (prev === null || v !== prev) rank = i + 1;
      prev = v;
      x.rank = rank;
      x.medal = !x.dnf && rank <= 3 ? rank : 0;
      x.pts = x.dnf ? 0 : PTS[rank - 1] || 0;
    });
    return s;
  };

  class Champ {
    constructor(cfg) {
      this.v = 1;
      this.mode = cfg.mode === 'single' ? 'single' : 'champ';
      this.level = G.clamp(cfg.level == null ? 1 : cfg.level, 0, 2);
      this.seed = cfg.seed || ((Date.now() % 1e9) >>> 0);
      this.humans = (cfg.humans || [true, false, false, false]).map((v) => !!v);
      if (!this.humans.some((v) => v)) this.humans[0] = true;
      this.events = cfg.events && cfg.events.length ? cfg.events.slice() : G.EVENTS.map((e) => e.id);
      this.comp = cfg.comp || G.makeCompetitors(this.humans, this.seed);
      this.idx = cfg.idx || 0;
      this.results = cfg.results || {};          // eventId -> ranked list
      this.partial = cfg.partial || null;        // the event in progress
      this.over = !!cfg.over;
    }
    static load(o) {
      try {
        if (!o || o.v !== 1 || !Array.isArray(o.comp) || o.comp.length !== 4 || !Array.isArray(o.events)) return null;
        if (!o.events.every((e) => G.eventById(e))) return null;
        const c = new Champ(o);
        if (c.idx < 0 || c.idx > c.events.length) return null;
        return c;
      } catch (e) { return null; }
    }
    toJSON() {
      return { v: 1, mode: this.mode, level: this.level, seed: this.seed, humans: this.humans, events: this.events, comp: this.comp, idx: this.idx, results: this.results, partial: this.partial, over: this.over };
    }
    get event() { return this.events[this.idx] || null; }
    humanSeats() { return this.comp.filter((c) => c.human).map((c) => c.seat); }
    nHumans() { return this.humans.filter((v) => v).length; }
    // ---------- the event in progress ----------
    beginEvent() {
      const ev = this.event;
      if (!this.partial || this.partial.ev !== ev) this.partial = { ev, done: {}, round: 1, jumps: {}, heat: 0, order: this.startOrder(ev, 1) };
      return this.partial;
    }
    startOrder(ev, round) {
      const seats = [0, 1, 2, 3];
      if (ev === 'hopp' && round === 2) {
        // second round: in reverse order of the first-round standings (the leader jumps last)
        const J = this.partial ? this.partial.jumps : {};
        return seats.slice().sort((a, b) => ((J[a] && J[a][0] ? J[a][0].total : 0) - (J[b] && J[b][0] ? J[b][0].total : 0)) || b - a);
      }
      // CPU rivals go first so the players know what to beat; players in seat order
      const cpu = seats.filter((s) => !this.humans[s]), hum = seats.filter((s) => this.humans[s]);
      return cpu.concat(hum);
    }
    // skating heats: two by two; players race each other when they can
    heats() {
      const hum = [0, 1, 2, 3].filter((s) => this.humans[s]), cpu = [0, 1, 2, 3].filter((s) => !this.humans[s]);
      const all = hum.concat(cpu);
      // CPU-only heats first, then the heats with players
      const h = [[all[0], all[1]], [all[2], all[3]]];
      return h.sort((a, b) => (this.humans[a[0]] || this.humans[a[1]] ? 1 : 0) - (this.humans[b[0]] || this.humans[b[1]] ? 1 : 0));
    }
    // a hopp jump: round 1 or 2
    addJump(seat, jump) {
      const P = this.partial;
      (P.jumps[seat] = P.jumps[seat] || [])[P.round - 1] = jump;
    }
    hoppRoundDone() {
      const P = this.partial;
      return [0, 1, 2, 3].every((s) => P.jumps[s] && P.jumps[s][P.round - 1]);
    }
    nextHoppRound() { const P = this.partial; P.round = 2; P.order = this.startOrder('hopp', 2); }
    hoppTotal(seat) { const J = this.partial.jumps[seat] || []; return J.reduce((a, j) => a + (j ? j.total : 0), 0); }
    // a finished competitor in this event: {seat, value, dnf, ...extra}
    addResult(seat, res) { this.partial.done[seat] = Object.assign({ seat }, res); }
    eventComplete() { return this.partial && [0, 1, 2, 3].every((s) => this.partial.done[s]); }
    finishEvent() {
      const ev = this.event, P = this.partial;
      const list = G.rankList(ev, [0, 1, 2, 3].map((s) => P.done[s]));
      this.results[ev] = list;
      this.partial = null;
      this.idx++;
      if (this.idx >= this.events.length) this.over = true;
      return list;
    }
    // ---------- the medal table ----------
    table() {
      const rows = [0, 1, 2, 3].map((seat) => ({ seat, g: 0, s: 0, b: 0, pts: 0 }));
      for (const ev of Object.keys(this.results)) for (const r of this.results[ev]) {
        const row = rows[r.seat];
        if (r.medal === 1) row.g++; else if (r.medal === 2) row.s++; else if (r.medal === 3) row.b++;
        row.pts += r.pts || 0;
      }
      rows.sort((a, b) => b.g - a.g || b.s - a.s || b.b - a.b || b.pts - a.pts || a.seat - b.seat);
      let rank = 0;
      rows.forEach((r, i) => { const p = rows[i - 1]; if (!p || p.g !== r.g || p.s !== r.s || p.b !== r.b || p.pts !== r.pts) rank = i + 1; r.rank = rank; });
      return rows;
    }
  }
  G.Champ = Champ;

  // ---------- records (players only), top 5 per event ----------
  G.Records = class {
    constructor(store) {
      this.store = store;
      const d = store ? store.get('records', null) : null;
      this.d = {};
      for (const E of G.EVENTS) {
        const list = d && Array.isArray(d[E.id]) ? d[E.id].filter((r) => r && isFinite(r.value) && typeof r.name === 'string') : [];
        this.d[E.id] = list.slice(0, 5);
      }
    }
    best(ev) { return this.d[ev][0] || null; }
    // returns the place (1 = new record) or 0
    add(ev, value, name, level, extra) {
      if (!isFinite(value)) return 0;
      const list = this.d[ev];
      const e = Object.assign({ value, name, level, date: new Date().toISOString().slice(0, 10) }, extra || {});
      let i = 0;
      while (i < list.length && !G.better(ev, value, list[i].value)) i++;
      if (i >= 5) return 0;
      list.splice(i, 0, e);
      list.length = Math.min(list.length, 5);
      if (this.store) this.store.set('records', this.d);
      return i + 1;
    }
  };

  // totals across sessions (title screen and records page)
  G.Totals = class {
    constructor(store) {
      this.store = store;
      const d = store ? store.get('totals', null) : null;
      this.d = Object.assign({ champs: 0, wins: 0, events: 0, gold: 0, silver: 0, bronze: 0 }, d && typeof d === 'object' ? d : {});
      for (const k of Object.keys(this.d)) if (!isFinite(this.d[k])) this.d[k] = 0;
    }
    add(k, n) { this.d[k] = (this.d[k] || 0) + (n == null ? 1 : n); if (this.store) this.store.set('totals', this.d); }
  };
})();
