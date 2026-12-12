'use strict';
/* Progress (pure logic, runs in node too): unlocked legs, best times per leg and per trip, totals, the saved
   trip for CONTINUE. Robust against missing or broken saves. */
(function () {
  const G = (window.G = window.G || {});
  const LEGS = () => Object.keys(G.LEGS || {});
  G.Progress = class {
    constructor(store) {
      this.store = store;
      this.d = this.load();
    }
    fresh() { return { v: 1, unlocked: { oslo: true }, best: {}, trips: {}, totals: { km: 0, trips: 0, home: 0, hits: 0 }, howto: false }; }
    load() {
      let d = null;
      try { d = this.store.get('progress', null); } catch (e) { d = null; }
      const f = this.fresh();
      if (!d || typeof d !== 'object' || d.v !== 1) return f;
      const out = f;
      if (d.unlocked && typeof d.unlocked === 'object') for (const k of LEGS()) if (d.unlocked[k]) out.unlocked[k] = true;
      if (d.best && typeof d.best === 'object') for (const k of LEGS()) { const b = d.best[k]; if (b && isFinite(b.t) && b.t > 5 && b.t < 3600) out.best[k] = { t: +b.t, car: String(b.car || 'jerv') }; }
      if (d.trips && typeof d.trips === 'object') for (const r of ['e6', 'rv3']) { const b = d.trips[r]; if (b && isFinite(b.t) && b.t > 30 && b.t < 36000) out.trips[r] = { t: +b.t, car: String(b.car || 'jerv'), clock: isFinite(b.clock) ? +b.clock : 0 }; }
      if (d.totals && typeof d.totals === 'object') for (const k of Object.keys(out.totals)) if (isFinite(d.totals[k]) && d.totals[k] >= 0) out.totals[k] = +d.totals[k];
      out.howto = !!d.howto;
      return out;
    }
    save() { try { this.store.set('progress', this.d); } catch (e) { /* ignore */ } }
    unlock(leg) { if (G.LEGS[leg] && !this.d.unlocked[leg]) { this.d.unlocked[leg] = true; this.save(); return true; } return false; }
    isUnlocked(leg) { return !!this.d.unlocked[leg]; }
    // a finished leg time; returns true for a new best
    legTime(leg, t, car) {
      if (!(t > 5)) return false;
      const b = this.d.best[leg];
      if (!b || t < b.t) { this.d.best[leg] = { t, car }; this.save(); return true; }
      return false;
    }
    tripTime(route, t, car, clock) {
      this.d.totals.home++;
      const b = this.d.trips[route];
      let rec = false;
      if (!b || t < b.t) { this.d.trips[route] = { t, car, clock: clock || 0 }; rec = true; }
      this.save();
      return rec;
    }
    addKm(km) { if (km > 0 && km < 2000) { this.d.totals.km += km; this.save(); } }
    startTrip() { this.d.totals.trips++; this.save(); }
    setHowto() { this.d.howto = true; this.save(); }
  };

  // the saved trip (CONTINUE after a reload): a Drive snapshot plus the radio
  G.loadRun = function (store) {
    let s = null;
    try { s = store.get('run', null); } catch (e) { s = null; }
    if (!s || s.v !== 1 || !Array.isArray(s.legs) || !s.legs.length || !s.legs.every((l) => G.LEGS[l])) return null;
    if (!isFinite(s.z) || s.z < 0 || s.z > 1e6 || !isFinite(s.timeLeft) || !isFinite(s.elapsed)) return null;
    if (s.mode !== 'trip' && s.mode !== 'free') return null;
    return s;
  };
})();
