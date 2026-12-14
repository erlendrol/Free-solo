'use strict';
/* CURLING AUDIO — on top of the engine's WebAudio graph (G.audio: context, buses, noise, reverb, crowd loops), made
   for headphones:
   - the rumble of granite on pebbled ice: two voices (the two loudest moving stones), each a low resonant noise
     band plus a pebble crackle (noise gated by a fast LFO), pitch and level with speed, panned by position;
   - brushes: one "shh" per stroke, driven by the real rubbing (the finger's reversals) or the CPU's rhythm;
   - the clack of granite on granite (inharmonic partials + a thump, level by impact speed) with a late echo from
     the forest across the lake; stones thudding into the snowbank;
   - the skip's calls, voiced-ish by formant synthesis ("HARD!", "WHOA!", "JA!");
   - a small outdoor crowd (murmur, applause grains, "ooh" on big hits), torches crackling, the wind over the lake;
   - the end-of-end jingles and the lake's singing (dispersive "pew" chirps of ice under tension, deep booms). */
(function () {
  const G = window.G;
  const CA = (G.curlAudio = {
    ok() { return !!(G.audio && G.audio.ok && G.audio.ok()); },
    init() {
      if (this.ready || !this.ok()) return !!this.ready;
      const A = G.audio, c = A.ctx;
      this.c = c;
      this.bus = c.createGain(); this.bus.gain.value = 1; this.bus.connect(A.sfxBus);
      // a long, soft outdoor echo (the forest across the lake answers)
      try {
        this.echo = c.createDelay(1.5); this.echo.delayTime.value = 0.62;
        const fb = c.createGain(); fb.gain.value = 0.22; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
        this.echoIn = c.createGain(); this.echoIn.gain.value = 0.3;
        this.echoIn.connect(this.echo); this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo);
        const out = A.panner(0.25, A.sfxBus); lp.connect(out);
      } catch (e) { this.echoIn = null; }
      const loop = (type, f, q, dest, pan) => {
        const src = c.createBufferSource(); src.buffer = A.noise; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        const p = A.panner(pan || 0, dest || this.bus);
        src.connect(fl); fl.connect(g); g.connect(p);
        src.start(0, Math.random() * 2);
        return { src, f: fl, g, p };
      };
      // two rumble voices: body + crackle
      this.voices = [0, 1].map(() => {
        const body = loop('bandpass', 110, 1.6), low = loop('lowpass', 70, 0.8), crack = loop('bandpass', 1400, 0.9);
        const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 28;
        const lg = c.createGain(); lg.gain.value = 0; lfo.connect(lg); lg.connect(crack.g.gain); lfo.start();
        return { body, low, crack, lfo, lg };
      });
      this.wind = loop('lowpass', 380, 0.6, this.bus, 0);
      this.wind2 = loop('bandpass', 1100, 0.8, this.bus, 0.3);
      this.fire = loop('bandpass', 2400, 0.7, this.bus, -0.4);
      this.nextCrackle = 0; this.nextClap = 0; this.nextBoom = 6;
      this.ready = true;
      return true;
    },
    set(node, v, k) { node.setTargetAtTime(v, this.c.currentTime, k || 0.05); },
    // leaving the event: the loops fade out (the stones' rumble, the wind over the lake, the torches)
    silence() {
      if (!this.ready) return;
      for (const V of this.voices) { for (const n of [V.body, V.low, V.crack]) this.set(n.g.gain, 0, 0.06); this.set(V.lg.gain, 0, 0.06); }
      for (const n of [this.wind, this.wind2, this.fire]) this.set(n.g.gain, 0, 0.1);
    },
    // st: { stones: [{ v, pan, near (0..1) }], crowd 0..1, cheer 0..1, slow (time scale), fire 0..1 (torches near the camera), wind }
    update(dt, st) {
      if (!this.init()) return;
      const A = G.audio, c = this.c, t = c.currentTime;
      const slow = st.slow == null ? 1 : st.slow;
      const list = (st.stones || []).slice().sort((a, b) => b.v * b.near - a.v * a.near);
      this.voices.forEach((V, k) => {
        const s = list[k];
        const v = s ? s.v : 0, near = s ? s.near : 0, pan = s ? s.pan : 0;
        const sp = G.clamp(v / 2.5, 0, 1.6);
        const lvl = Math.pow(sp, 0.7) * near;
        this.set(V.body.g.gain, lvl * 0.55); this.set(V.body.f.frequency, (70 + 90 * sp) * (0.6 + 0.4 * slow));
        this.set(V.low.g.gain, lvl * 0.8); this.set(V.low.f.frequency, 45 + 40 * sp);
        this.set(V.crack.f.frequency, (900 + 900 * sp) * (0.5 + 0.5 * slow));
        this.set(V.lg.gain, lvl * 0.07);
        V.lfo.frequency.setTargetAtTime((14 + 30 * sp) * slow, t, 0.08);
        for (const n of [V.body, V.low, V.crack]) if (n.p.pan) this.set(n.p.pan, G.clamp(pan, -1, 1), 0.08);
      });
      // wind over the lake, torches crackling
      const w = st.wind == null ? 0.5 : st.wind;
      this.set(this.wind.g.gain, 0.05 + 0.04 * w * (0.7 + 0.3 * Math.sin(t * 0.23)), 0.5);
      this.set(this.wind2.g.gain, 0.012 + 0.012 * w * Math.max(0, Math.sin(t * 0.37)), 0.5);
      this.set(this.fire.g.gain, 0.0, 0.3);
      this.nextCrackle -= dt;
      const fire = st.fire || 0;
      if (this.nextCrackle <= 0) { if (fire > 0.05) this.crackle(st.firePan || 0, fire); this.nextCrackle = 0.03 + Math.random() * (0.25 - fire * 0.15); }
      // the crowd (engine loops): murmur, cheering, applause grains; no cowbells at the curling club
      const cl = G.clamp(st.crowd == null ? 0.25 : st.crowd, 0, 1), ch = G.clamp(st.cheer || 0, 0, 1);
      const br = 0.8 + 0.2 * Math.sin(t * 0.6) * Math.sin(t * 0.27);
      this.set(A.crowdL.g.gain, cl * 0.12 * br, 0.4); this.set(A.crowdR.g.gain, cl * 0.12 * (1.8 - br), 0.4);
      this.set(A.cheerL.g.gain, ch * 0.22, 0.15); this.set(A.cheerR.g.gain, ch * 0.22, 0.15);
      this.nextClap -= dt;
      if (this.nextClap <= 0 && ch > 0.12) { for (let i = 0; i < 5; i++) A.clap(Math.random() * 0.08, ch * 0.8); this.nextClap = 0.035 + (1 - ch) * 0.12; }
      // now and then the lake ice settles: a deep, far boom
      this.nextBoom -= dt;
      if (this.nextBoom <= 0) { this.boom(0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 1.6); this.nextBoom = 25 + Math.random() * 40; }
    },
    env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
    tone(type, f, t, a, peak, d, pan, f2, dest) {
      const c = this.c, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      o.connect(g); g.connect(G.audio.panner(pan || 0, dest || this.bus));
      this.env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + 0.05);
      return g;
    },
    burst(f, q, t, a, peak, d, pan, type, dest) {
      const c = this.c, s = c.createBufferSource(); s.buffer = G.audio.noise;
      const fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
      const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(G.audio.panner(pan || 0, dest || this.bus));
      this.env(g, t, a, peak, d); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05);
      return g;
    },
    // ---------- one-shots ----------
    // the clack: granite partials + a thump; k = impact speed (m/s)
    clack(k, pan) {
      if (!this.init()) return;
      const t = this.c.currentTime, a = G.clamp(k / 2.5, 0.05, 1.3);
      for (const [f, g, d] of [[1830, 1, 0.09], [2960, 0.7, 0.07], [4410, 0.45, 0.05], [6200, 0.25, 0.035], [1140, 0.5, 0.12]]) this.tone('sine', f * (0.97 + Math.random() * 0.06), t, 0.0008, 0.32 * a * g, d * (0.8 + a * 0.4), pan);
      this.burst(2500, 0.9, t, 0.0005, 0.25 * a, 0.03, pan);
      this.tone('sine', 120, t, 0.002, 0.45 * a, 0.12, pan, 60);
      if (this.echoIn) { const g = this.tone('sine', 1830, t, 0.0008, 0.12 * a, 0.08, pan, null, this.echoIn); void g; }
    },
    // a stone into the snowbank or the bumper board
    thud(k, pan, board) {
      if (!this.init()) return;
      const t = this.c.currentTime, a = G.clamp(k / 2, 0.1, 1);
      if (board) { this.tone('triangle', 180, t, 0.002, 0.3 * a, 0.18, pan, 90); this.burst(900, 1.2, t, 0.001, 0.2 * a, 0.08, pan); }
      else { this.burst(500, 0.7, t, 0.004, 0.35 * a, 0.35, pan, 'lowpass'); this.burst(2600, 0.8, t + 0.01, 0.01, 0.12 * a, 0.3, pan); }
    },
    // one brush stroke ("shh"); k = 0..1
    brush(k, pan) {
      if (!this.init()) return;
      const t = this.c.currentTime;
      this.burst(3200 + Math.random() * 1400, 1.1, t, 0.01, 0.16 * k, 0.09 + Math.random() * 0.03, pan);
      this.burst(1100, 0.8, t, 0.006, 0.06 * k, 0.07, pan);
    },
    crackle(k, pan) {
      const t = this.c.currentTime;
      this.burst(1800 + Math.random() * 3000, 2.5, t, 0.0005, 0.05 * k * Math.random(), 0.012, pan + (Math.random() - 0.5) * 0.3);
    },
    slide() { if (!this.init()) return; const t = this.c.currentTime; this.burst(700, 0.6, t, 0.05, 0.12, 0.9, 0, 'lowpass'); },
    release() { if (!this.init()) return; const t = this.c.currentTime; this.tone('sine', 90, t, 0.004, 0.18, 0.12, 0, 60); },
    // the skip's call, formant-synthesised: word in 'HARD' | 'WHOA' | 'JA' | 'SVEIP'
    call(word, pan, pitch) {
      if (!this.init()) return;
      const c = this.c, A = G.audio, t0 = c.currentTime + 0.01;
      const p0 = pitch || 175;
      const plan = {
        HARD: { d: 0.42, f: [[0, 760, 1240, 2600], [0.25, 720, 1200, 2500], [0.32, 520, 1350, 1700], [0.42, 450, 1500, 2400]], h: [0, 0.07], stop: 0.38, glide: [1.12, 0.82] },
        WHOA: { d: 0.55, f: [[0, 320, 680, 2300], [0.16, 470, 820, 2450], [0.55, 700, 1120, 2550]], h: [0, 0.03], glide: [1.15, 0.85] },
        JA: { d: 0.36, f: [[0, 300, 2100, 2900], [0.08, 700, 1250, 2600], [0.36, 740, 1200, 2600]], h: null, glide: [1.0, 0.9] },
        SVEIP: { d: 0.5, f: [[0, 300, 1800, 2600], [0.15, 360, 2000, 2700], [0.35, 300, 2200, 2900], [0.5, 300, 2200, 2900]], h: [0, 0.12], glide: [1.05, 0.95] },
      }[word];
      if (!plan) return;
      const out = c.createGain(); out.gain.value = 0;
      const pn = A.panner(pan || 0, this.bus); out.connect(pn);
      if (this.echoIn) out.connect(this.echoIn);
      if (A.verb) { const s = c.createGain(); s.gain.value = 0.25; out.connect(s); s.connect(A.verb); }
      const src = c.createOscillator(); src.type = 'sawtooth';
      src.frequency.setValueAtTime(p0 * plan.glide[0], t0); src.frequency.exponentialRampToValueAtTime(p0 * plan.glide[1], t0 + plan.d);
      // a little breath in the voice
      const nz = c.createBufferSource(); nz.buffer = A.noise; const nzg = c.createGain(); nzg.gain.value = 0.06; nz.connect(nzg);
      const forms = [0, 1, 2].map((k) => {
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = [8, 11, 13][k];
        const g = c.createGain(); g.gain.value = [1, 0.55, 0.25][k];
        src.connect(bp); nzg.connect(bp); bp.connect(g); g.connect(out);
        for (const fr of plan.f) bp.frequency.linearRampToValueAtTime(fr[k + 1], t0 + fr[0]);
        bp.frequency.setValueAtTime(plan.f[0][k + 1], t0);
        return bp;
      });
      void forms;
      const v = 0.9;
      out.gain.setValueAtTime(0.0001, t0); out.gain.linearRampToValueAtTime(v, t0 + 0.03 + (plan.h ? plan.h[1] : 0)); out.gain.setValueAtTime(v, t0 + plan.d * 0.7); out.gain.exponentialRampToValueAtTime(0.0001, t0 + plan.d);
      if (plan.h) this.burst(1600, 0.8, t0, 0.005, 0.25, plan.h[1], pan);
      if (plan.stop) this.burst(2800, 1.2, t0 + plan.stop, 0.002, 0.12, 0.04, pan);
      src.start(t0); src.stop(t0 + plan.d + 0.05); nz.start(t0); nz.stop(t0 + plan.d + 0.05);
    },
    ooh(k) { if (!this.init()) return; const t = this.c.currentTime; this.burst(520, 1.4, t, 0.18, 0.25 * k, 1.2, -0.3, 'bandpass', G.audio.crowdBus); this.burst(610, 1.4, t + 0.04, 0.2, 0.22 * k, 1.3, 0.3, 'bandpass', G.audio.crowdBus); },
    // jingles: 'score', 'steal', 'blank', 'win', 'lose'
    jingle(kind) {
      if (!this.init()) return;
      const t = this.c.currentTime, A = G.audio, D = 293.66;
      const seq = { score: [1, 1.25, 1.5, 2], steal: [1.5, 1.25, 1.5, 2, 2.5], blank: [1.5, 1.335], win: [1, 1.25, 1.5, 2, 1.5, 2, 2.5, 3], lose: [1.5, 1.335, 1.25, 1] }[kind] || [1, 1.5];
      seq.forEach((n, i) => {
        const tt = t + i * (kind === 'win' ? 0.13 : 0.16);
        for (const [m, g] of [[1, 1], [2.01, 0.35], [3.02, 0.15]]) this.tone('sine', D * n * m, tt, 0.004, 0.09 * g, 0.9, (i % 2 ? 0.2 : -0.2), null, A.verb || this.bus);
        this.tone('triangle', D * n, tt, 0.004, 0.05, 0.5, 0);
      });
    },
    // a deep boom of the lake ice settling, far away
    boom(k, pan) {
      if (!this.init()) return;
      const t = this.c.currentTime;
      this.tone('sine', 48 + Math.random() * 10, t, 0.06, 0.25 * k, 2.2, pan, 30);
      this.burst(160, 1, t, 0.04, 0.12 * k, 1.8, pan, 'lowpass', G.audio.verb || this.bus);
    },
    // the lake sings: dispersive chirps (high to low) across the stereo field, repeated by the echo, booms under it
    sing() {
      if (!this.init()) return;
      const c = this.c, t = c.currentTime;
      for (let i = 0; i < 9; i++) {
        const tt = t + 0.1 + i * 0.32 + Math.random() * 0.15, pan = (Math.random() - 0.5) * 1.8;
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        const f0 = 2600 + Math.random() * 2400, f1 = 180 + Math.random() * 140;
        o.frequency.setValueAtTime(f0, tt); o.frequency.exponentialRampToValueAtTime(f1, tt + 0.5 + Math.random() * 0.6);
        o.connect(g); const p = G.audio.panner(pan, this.bus); g.connect(p);
        if (G.audio.verb) { const s = c.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(G.audio.verb); }
        if (this.echoIn) g.connect(this.echoIn);
        this.env(g, tt, 0.004, 0.11, 1.1);
        o.start(tt); o.stop(tt + 1.3);
      }
      this.boom(0.9, -0.4); setTimeout(() => this.boom(0.7, 0.5), 900);
    },
  });
})();
