'use strict';
/* SKISKYTING — sound, made for headphones, built on the house AudioContext (G.audio: context, buses, noise, reverb).
   Skiing: glide hiss with the speed, a ski push panned to the pushing side and a pole plant on every stroke (crisper
   for a perfect one), tuck wind, breathing that follows the effort (exhale on the pole push when working hard).
   Crowd: stadium murmur, cheering and cowbells swelling as you pass the fan groups, horns.
   Range: wind, breathing synced to the sway, the heartbeat (subtle, stereo), the rifle crack with the forest echo,
   the bolt, the steel clank of a hit arriving ~0.3 s later (bullet out + sound back over 50 m), a muffled thump in
   the berm for a miss, the neighbours' shots and clanks panned left/right, the crowd's roar and sigh.
   Start beeps, the finish roar. Everything stops cleanly on pause. */
(function () {
  const G = window.G;
  const BI = G.BI;
  const A = (BI.A = {
    on: false, t: 0,
    ctx() { return G.audio && G.audio.ok && G.audio.ok() ? G.audio.ctx : null; },
    ensure() {
      const c = this.ctx();
      if (!c) return false;
      if (this.on) return true;
      const GA = G.audio;
      this.c = c; this.noise = GA.noise;
      this.bus = c.createGain(); this.bus.gain.value = 1; this.bus.connect(GA.sfxBus);
      this.cbus = c.createGain(); this.cbus.gain.value = 1; this.cbus.connect(GA.crowdBus);
      // the forest echo: three filtered delays, spread in stereo
      this.echoIn = c.createGain(); this.echoIn.gain.value = 1;
      for (const [dt, g, pan, f] of [[0.21, 0.32, -0.55, 2600], [0.47, 0.2, 0.6, 1800], [0.93, 0.12, -0.1, 1200], [1.5, 0.06, 0.3, 900]]) {
        const d = c.createDelay(2); d.delayTime.value = dt;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f;
        const gg = c.createGain(); gg.gain.value = g;
        this.echoIn.connect(d); d.connect(lp); lp.connect(gg); gg.connect(this.pan(pan, this.bus));
      }
      if (GA.verb) { const vg = c.createGain(); vg.gain.value = 0.5; this.echoIn.connect(vg); vg.connect(GA.verb); }
      const loop = (type, f, q, pan, dest) => {
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(fl); fl.connect(g); g.connect(this.pan(pan || 0, dest || this.bus));
        src.start(0, Math.random() * 2);
        return { src, f: fl, g };
      };
      this.hiss = loop('bandpass', 3200, 0.7, 0);
      this.hiss2 = loop('highpass', 6000, 0.5, 0);
      this.wind = loop('lowpass', 500, 0.8, 0);
      this.gust = loop('bandpass', 380, 1.5, 0.3);
      this.murL = loop('bandpass', 470, 0.9, -0.75, this.cbus); this.murR = loop('bandpass', 540, 0.9, 0.75, this.cbus);
      this.chL = loop('bandpass', 1250, 0.7, -0.5, this.cbus); this.chR = loop('bandpass', 1450, 0.7, 0.5, this.cbus);
      this.nextBell = 0; this.nextClap = 0; this.nextHorn = 3; this.nextBreath = 0; this.breathSide = 1; this.lastBeat = -1;
      this.on = true;
      return true;
    },
    pan(v, dest) { let n; try { n = this.c.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, v)); } catch (e) { n = this.c.createGain(); } n.connect(dest); return n; },
    set(p, v, k) { p.setTargetAtTime(v, this.c.currentTime, k || 0.06); },
    env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
    tone(type, f, t, a, peak, d, pan, f2, dest) {
      const c = this.c, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      o.connect(g); g.connect(this.pan(pan || 0, dest || this.bus));
      this.env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + 0.05);
    },
    burst(f, q, t, a, peak, d, pan, type, dest, f2) {
      const c = this.c, s = c.createBufferSource(); s.buffer = this.noise;
      const fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
      if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(this.pan(pan || 0, dest || this.bus));
      this.env(g, t, a, peak, d); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05);
      return g;
    },
    // ---------- continuous layers, every frame ----------
    // st: { mode: 'ski'|'range'|'quiet', v, tuck, effort (e x CP), hr, crowd (0..1), cheer (0..1), pan, wind (m/s), hold, slow }
    update(st, dt) {
      if (!this.ensure()) return;
      const c = this.c;
      this.t += dt;
      const ski = st.mode === 'ski', range = st.mode === 'range', quiet = st.mode === 'quiet';
      const v = ski ? st.v || 0 : 0, sp = Math.min(1.5, v / 9);
      this.set(this.hiss.g.gain, ski ? 0.05 + sp * 0.09 : 0, 0.1);
      this.set(this.hiss.f.frequency, 2400 + v * 120, 0.1);
      this.set(this.hiss2.g.gain, ski ? sp * 0.03 : 0, 0.1);
      const tw = ski ? (st.tuck ? 0.6 : 0.25) * sp * sp : 0;
      this.set(this.wind.g.gain, tw * 0.5 + (range ? 0.05 + Math.abs(st.wind || 0) * 0.025 : 0.02), 0.2);
      this.set(this.wind.f.frequency, 300 + sp * 900 + (range ? Math.abs(st.wind || 0) * 60 : 0), 0.2);
      const gust = range || st.mode === 'menu' ? (0.02 + Math.abs(st.wind || 0) * 0.02) * (0.6 + 0.4 * Math.sin(this.t * 0.7) * Math.sin(this.t * 0.23)) : 0;
      this.set(this.gust.g.gain, gust, 0.3);
      // crowd
      const cl = quiet ? 0 : Math.min(1, st.crowd == null ? 0.25 : st.crowd), ch = quiet ? 0 : Math.min(1, st.cheer || 0);
      const br = 0.8 + 0.2 * Math.sin(this.t * 0.7) * Math.sin(this.t * 0.31), pan = st.pan || 0;
      this.set(this.murL.g.gain, cl * 0.2 * br * (1 - pan * 0.5), 0.4); this.set(this.murR.g.gain, cl * 0.2 * (1.8 - br) * (1 + pan * 0.5), 0.4);
      this.set(this.chL.g.gain, ch * 0.28 * (1 - pan * 0.5), 0.15); this.set(this.chR.g.gain, ch * 0.28 * (1 + pan * 0.5), 0.15);
      this.nextClap -= dt; this.nextBell -= dt; this.nextHorn -= dt;
      if (this.nextClap <= 0 && ch > 0.15) { for (let i = 0; i < 5; i++) this.clap(Math.random() * 0.08, ch); this.nextClap = 0.04 + (1 - ch) * 0.12; }
      if (this.nextBell <= 0) { if (cl > 0.12) this.bell((Math.random() - 0.5) * 1.6 + pan * 0.5, 0.03 + ch * 0.12 + cl * 0.04); this.nextBell = 0.1 + Math.random() * (0.9 - Math.min(0.75, ch * 0.6 + cl * 0.3)); }
      if (this.nextHorn <= 0) { if (ch > 0.4) this.horn((Math.random() - 0.5) * 1.4); this.nextHorn = 1.5 + Math.random() * 3; }
      // breathing (skiing: paced by the effort unless it rides on the strokes)
      if (ski || range) {
        const hrn = Math.max(0, Math.min(1.2, ((st.hr || 100) - 60) / 120));
        if (ski && !st.strokeBreath) {
          this.nextBreath -= dt;
          if (this.nextBreath <= 0) { this.breath(0.04 + hrn * 0.07, hrn); this.nextBreath = 60 / (22 + 30 * hrn) * (st.scale ? 1 : 1); }
        }
      }
    },
    // ---------- one-shots ----------
    stroke(q, side, effort, attack) {
      if (!this.ensure()) return;
      const t = this.c.currentTime, k = Math.min(1.3, 0.5 + (effort || 0.8) * 0.45);
      // the ski push: a scrape panned to the pushing side
      this.burst(1700 + Math.random() * 600, 0.9, t, 0.02, 0.1 * k, 0.22, side * 0.55, 'bandpass', null, 900);
      // the pole plant: a click + a crunch in the snow (crisper when perfect)
      this.burst(4200, 2.5, t + 0.01, 0.001, (attack ? 0.07 : 0.04) * (0.6 + q * 0.6), 0.035, -0.35);
      this.burst(4400, 2.5, t + 0.018, 0.001, (attack ? 0.07 : 0.04) * (0.6 + q * 0.6), 0.035, 0.35);
      this.burst(900, 1.2, t + 0.02, 0.004, 0.06 * k, 0.09, 0, 'bandpass');
      if (attack && q > 0.85) this.tone('sine', 2600, t, 0.002, 0.012, 0.05, 0);
    },
    // a breath: inhale (rising) + exhale (falling, louder); k loudness, hrn effort
    breath(k, hrn, exhaleOnly) {
      if (!this.ensure()) return;
      const t = this.c.currentTime;
      if (!exhaleOnly) this.burst(1300 + hrn * 400, 1.4, t, 0.12, k * 0.55, 0.22, 0, 'bandpass', null, 1800);
      this.burst(900 + hrn * 300, 1.1, t + (exhaleOnly ? 0 : 0.3), 0.04, k, 0.32 + (1 - hrn) * 0.2, 0, 'bandpass', null, 600);
    },
    heart(k) {
      if (!this.ensure()) return;
      const t = this.c.currentTime;
      this.tone('sine', 58, t, 0.004, 0.18 * k, 0.09, -0.15, 42);
      this.tone('sine', 50, t + 0.13, 0.004, 0.12 * k, 0.08, 0.15, 38);
    },
    shot(o) {
      if (!this.ensure()) return;
      o = o || {};
      const t = this.c.currentTime + (o.delay || 0), g = o.gain == null ? 1 : o.gain, pan = o.pan || 0;
      // the crack: a sharp broadband snap + a short low thump (the rifle against the shoulder for your own)
      this.burst(3500, 0.5, t, 0.0008, 0.5 * g, 0.05, pan, 'highpass');
      this.burst(1400, 0.7, t, 0.001, 0.32 * g, 0.09, pan, 'bandpass');
      if (o.own) this.tone('sine', 85, t, 0.002, 0.35, 0.12, 0, 45);
      // into the forest echo
      const eg = this.c.createGain(); eg.gain.value = 0.9 * g;
      const s = this.c.createBufferSource(); s.buffer = this.noise;
      const fl = this.c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1600; fl.Q.value = 0.6;
      const env = this.c.createGain(); s.connect(fl); fl.connect(env); env.connect(eg); eg.connect(this.echoIn);
      this.env(env, t, 0.001, 0.5, 0.07); s.start(t, Math.random() * 2); s.stop(t + 0.15);
      if (o.own) { this.bolt(t + 0.28); }
    },
    bolt(t) {
      this.burst(2800, 3, t, 0.001, 0.08, 0.03, 0.2);
      this.burst(2200, 3, t + 0.14, 0.001, 0.09, 0.035, 0.2);
      this.tone('square', 1900, t + 0.145, 0.001, 0.012, 0.03, 0.2);
    },
    // the steel flap falling: inharmonic ring, arrives after the bullet's flight and the sound's way back
    clank(o) {
      if (!this.ensure()) return;
      o = o || {};
      const t = this.c.currentTime + (o.delay == null ? 0.3 : o.delay), g = o.gain == null ? 1 : o.gain, pan = o.pan || 0;
      for (const [f, a, d] of [[1180, 0.12, 0.35], [2650, 0.07, 0.22], [3920, 0.05, 0.16], [5310, 0.03, 0.1]]) this.tone('sine', f * (0.98 + Math.random() * 0.04), t, 0.001, a * g, d, pan);
      this.burst(2500, 1.5, t, 0.0008, 0.12 * g, 0.03, pan);
    },
    thump(o) {
      if (!this.ensure()) return;
      o = o || {};
      const t = this.c.currentTime + (o.delay == null ? 0.3 : o.delay), g = o.gain == null ? 1 : o.gain;
      this.burst(260, 0.8, t, 0.003, 0.14 * g, 0.12, o.pan || 0, 'lowpass');
    },
    cheer(k) { if (!this.ensure()) return; const t = this.c.currentTime; this.burst(1150, 0.7, t + 0.05, 0.18, 0.18 * k, 1.1, -0.4, 'bandpass', this.cbus); this.burst(1350, 0.7, t + 0.08, 0.2, 0.18 * k, 1.2, 0.4, 'bandpass', this.cbus); for (let i = 0; i < 8; i++) this.bell((Math.random() - 0.5) * 1.6, 0.08 * k); },
    sigh(k) { if (!this.ensure()) return; const t = this.c.currentTime; this.burst(520, 1.6, t + 0.05, 0.22, 0.22 * k, 1.3, -0.3, 'bandpass', this.cbus, 330); this.burst(470, 1.6, t + 0.08, 0.22, 0.22 * k, 1.4, 0.3, 'bandpass', this.cbus, 300); },
    roar(k) { if (!this.ensure()) return; const t = this.c.currentTime; for (const p of [-0.6, -0.2, 0.2, 0.6]) this.burst(900 + Math.random() * 700, 0.6, t + Math.random() * 0.1, 0.3, 0.16 * k, 2.6, p, 'bandpass', this.cbus); for (let i = 0; i < 20; i++) this.bell((Math.random() - 0.5) * 1.8, 0.1 * k); this.horn(-0.5); this.horn(0.6); },
    beep(f, long) { if (!this.ensure()) return; const t = this.c.currentTime; this.tone('sine', f || 880, t, 0.004, 0.16, long ? 0.6 : 0.12); },
    chime() { if (!this.ensure()) return; const t = this.c.currentTime; this.tone('triangle', 784, t, 0.01, 0.07, 0.6, 0, null, this.cbus); this.tone('triangle', 659, t + 0.32, 0.01, 0.07, 0.8, 0, null, this.cbus); },
    clap(dl, k) { const t = this.c.currentTime + dl; this.burst(1800 + Math.random() * 1500, 1.2, t, 0.002, 0.045 * k, 0.05, (Math.random() - 0.5) * 1.6, 'bandpass', this.cbus); },
    bell(pan, k) { const t = this.c.currentTime, f = 540 + Math.random() * 280; for (const [m, g] of [[1, 1], [1.48, 0.6], [2.3, 0.3]]) this.tone('square', f * m, t, 0.002, k * g * 0.22, 0.2, pan, null, this.cbus); },
    horn(pan) { const t = this.c.currentTime, f = 220 + Math.random() * 70; this.tone('sawtooth', f, t, 0.08, 0.025, 0.9, pan, f * 0.98, this.cbus); },
    // the elk: a low grunt in the forest
    grunt(pan) { if (!this.ensure()) return; const t = this.c.currentTime; this.tone('sawtooth', 95, t, 0.05, 0.05, 0.5, pan, 70); this.burst(300, 2, t, 0.05, 0.06, 0.4, pan, 'bandpass'); },
    silence() {
      if (!this.on) return;
      for (const n of [this.hiss, this.hiss2, this.wind, this.gust, this.murL, this.murR, this.chL, this.chR]) this.set(n.g.gain, 0, 0.05);
    },
  });
})();
