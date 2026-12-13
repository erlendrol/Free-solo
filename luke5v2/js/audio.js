'use strict';
/* AUDIO — WebAudio synthesis, made for headphones. Continuous layers driven every frame by the jump:
   wind (filtered noise rising with speed, panned with the camera), the "song" of the air (a resonant whistle that is
   pure in the attack-angle sweet spot and goes rough outside it), ski chatter on the ice tracks, ski flutter near the
   dive, and a stereo crowd (murmur that breathes, cheering that swells as you pass, applause grains, cowbells, horns).
   One-shots: start beep, push-off, take-off whoosh, landing thump, telemark slap, crash knocks, groan, fanfares,
   fireworks. A generated stadium reverb. Compressor + limiter. */
(function () {
  const G = window.G;
  const A = (G.audio = {
    ctx: null, ok() { return !!(this.ctx && this.ctx.state === 'running'); },
    unlock() {
      if (!this.ctx) {
        try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.ctx = new AC({ latencyHint: 'interactive' }); this.setup(); } catch (e) { this.ctx = null; return; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    setup() {
      const c = this.ctx;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.25;
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      comp.connect(lim); lim.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.85; this.master.connect(comp);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      this.crowdBus = c.createGain(); this.crowdBus.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.connect(this.master);
      // noise
      const len = c.sampleRate * 3, buf = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = b * 0.98 + w * 0.02; d[i] = ch ? w : w * 0.7 + b * 3; } }
      this.noise = buf;
      // reverb: a decaying stereo noise impulse (an open stadium in snow: short and soft)
      try {
        const rl = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, rl, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < rl; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.5) * (i < c.sampleRate * 0.015 ? 0.15 : 1); }
        this.verb = c.createConvolver(); this.verb.buffer = ir;
        const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg); vg.connect(this.master);
      } catch (e) { this.verb = null; }
      this.crowdBus.connect(this.verb || this.master);
      const loop = (type, f, q, pan, dest) => {
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        const p = this.panner(pan || 0, dest || this.sfxBus);
        src.connect(fl); fl.connect(g); g.connect(p);
        src.start(0, Math.random() * 2);
        return { src, f: fl, g, p };
      };
      this.wind = loop('lowpass', 400, 0.7, 0);
      this.wind2 = loop('bandpass', 900, 1.2, 0);
      this.whistle = loop('bandpass', 1200, 14, 0);
      this.rough = loop('bandpass', 700, 3, 0);
      this.ski = loop('bandpass', 2600, 1.1, 0);
      this.rumble = loop('lowpass', 130, 1, 0);
      this.flutter = loop('bandpass', 420, 2, 0);
      // flutter: amplitude-modulated by a fast LFO
      const lfo = c.createOscillator(); lfo.frequency.value = 17; const lg = c.createGain(); lg.gain.value = 0;
      lfo.connect(lg); lg.connect(this.flutter.g.gain); lfo.start(); this.flutterLfo = lg;
      // ski chatter on the track joints: an LFO on the ski hiss
      const clfo = c.createOscillator(); clfo.type = 'square'; clfo.frequency.value = 10; const cg = c.createGain(); cg.gain.value = 0;
      clfo.connect(cg); cg.connect(this.ski.g.gain); clfo.start(); this.chatLfo = clfo; this.chatG = cg;
      // the crowd: two murmur bands and two cheer bands (left/right), plus grains and bells scheduled in update()
      this.crowdL = loop('bandpass', 480, 0.9, -0.7, this.crowdBus); this.crowdR = loop('bandpass', 560, 0.9, 0.7, this.crowdBus);
      this.cheerL = loop('bandpass', 1250, 0.7, -0.45, this.crowdBus); this.cheerR = loop('bandpass', 1450, 0.7, 0.45, this.crowdBus);
      this.crowdLevel = 0.25; this.cheer = 0; this.nextBell = 0; this.nextClap = 0; this.nextHorn = 2;
      if (document && document.addEventListener) document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); });
      this.applyVolumes();
    },
    panner(v, dest) { let n; try { n = this.ctx.createStereoPanner(); n.pan.value = v; } catch (e) { n = this.ctx.createGain(); } n.connect(dest); return n; },
    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, s = G.settings;
      this.sfxBus.gain.setTargetAtTime((s.sfx / 10) * 1.1, t, 0.05);
      this.crowdBus.gain.setTargetAtTime((s.sfx / 10) * 0.9, t, 0.05);
      this.musicBus.gain.setTargetAtTime((s.music / 10) * 0.55, t, 0.05);
    },
    set(node, v, k) { node.setTargetAtTime(v, this.ctx.currentTime, k || 0.06); },
    // another event takes the stage and brings its own soundscape: every loop of the ski-jump one fades out
    // (update() brings them back when a ski-jump scene runs again)
    quiet() {
      if (!this.ctx) return;
      for (const n of [this.wind, this.wind2, this.whistle, this.rough, this.ski, this.rumble, this.flutter, this.crowdL, this.crowdR, this.cheerL, this.cheerR]) this.set(n.g.gain, 0, 0.1);
      this.set(this.flutterLfo.gain, 0); this.set(this.chatG.gain, 0);
    },
    // per frame: st = { phase, v (m/s), alpha, airT, slow (time scale), pan (-1..1 camera side), crowd (0..1), cheer (0..1), dive (0..1) }
    update(st, dt) {
      if (!this.ok()) return;
      const v = st.v || 0, sp = G.clamp(v / 30, 0, 1.4), slow = st.slow == null ? 1 : st.slow;
      const inAir = st.phase === 'air', inrun = st.phase === 'inrun', onSnow = st.phase === 'landed' || st.phase === 'fall';
      // wind: louder and brighter with speed; muffled in slow motion
      // high above the snow the roar thins out and the air's song takes over (the floating feeling)
      const high = inAir ? G.clamp((st.h || 0) / 7, 0, 1) : 0;
      const wg = (inrun || inAir || onSnow ? sp * sp : 0) * (inAir ? 0.55 * (1 - 0.55 * high) : 0.35);
      this.set(this.wind.g.gain, wg * (0.6 + 0.4 * slow));
      this.set(this.wind.f.frequency, 250 + sp * 1700 * slow);
      this.set(this.wind2.g.gain, wg * 0.35);
      this.set(this.wind2.f.frequency, 500 + sp * 900 * slow);
      // the air's song in flight: pure in the sweet spot, rough when you sit back or dive
      const a = st.alpha || 30;
      const sweet = inAir && st.airT > 0.3 ? Math.exp(-Math.pow((a - 29) / 7, 2)) : 0;
      this.set(this.whistle.g.gain, sweet * sp * (0.16 + 0.2 * high) * slow);
      this.set(this.whistle.f.frequency, (900 + v * 18 + (a - 29) * 14) * (0.7 + 0.3 * slow));
      this.set(this.rough.g.gain, inAir && st.airT > 0.3 ? (1 - sweet) * sp * 0.25 : 0);
      this.set(this.rough.f.frequency, 400 + Math.max(0, a - 29) * 25);
      // ski chatter on the inrun tracks (rate with speed), hiss in the outrun
      this.set(this.ski.g.gain, inrun ? 0.1 + sp * 0.12 : onSnow ? sp * 0.18 : 0);
      this.set(this.chatG.gain, inrun ? 0.08 + sp * 0.06 : 0);
      this.chatLfo.frequency.setTargetAtTime(4 + v * 0.9, this.ctx.currentTime, 0.1);
      this.set(this.ski.f.frequency, inrun ? 2400 + v * 30 : 1800);
      this.set(this.rumble.g.gain, inrun ? sp * 0.45 : onSnow ? sp * 0.3 : 0);
      // flutter near the dive
      const dv = st.dive || 0;
      this.set(this.flutter.g.gain, dv * 0.1); this.set(this.flutterLfo.gain, dv * 0.1);
      // the crowd
      const cl = G.clamp(st.crowd == null ? 0.3 : st.crowd, 0, 1), ch = G.clamp(st.cheer || 0, 0, 1);
      const t = this.ctx.currentTime, br = 0.8 + 0.2 * Math.sin(t * 0.7) * Math.sin(t * 0.31);
      this.set(this.crowdL.g.gain, cl * 0.22 * br, 0.3); this.set(this.crowdR.g.gain, cl * 0.22 * (1.8 - br), 0.3);
      this.set(this.cheerL.g.gain, ch * 0.3, 0.15); this.set(this.cheerR.g.gain, ch * 0.3, 0.15);
      // grains: applause, cowbells, horns (more when cheering)
      this.nextClap -= dt; this.nextBell -= dt; this.nextHorn -= dt;
      if (this.nextClap <= 0 && ch > 0.15) { for (let i = 0; i < 6; i++) this.clap(Math.random() * 0.08, ch); this.nextClap = 0.03 + (1 - ch) * 0.1; }
      if (this.nextBell <= 0) { if (cl > 0.1) this.bell((Math.random() - 0.5) * 1.6, 0.04 + ch * 0.12); this.nextBell = 0.12 + Math.random() * (0.9 - ch * 0.7); }
      if (this.nextHorn <= 0) { if (ch > 0.5) this.horn((Math.random() - 0.5) * 1.4); this.nextHorn = 1.5 + Math.random() * 3; }
    },
    // ---------- one-shots ----------
    env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
    tone(type, f, t, a, peak, d, pan, f2, dest) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      o.connect(g); g.connect(this.panner(pan || 0, dest || this.sfxBus));
      this.env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + 0.05);
    },
    burst(f, q, t, a, peak, d, pan, type, dest) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise;
      const fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
      const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(this.panner(pan || 0, dest || this.sfxBus));
      this.env(g, t, a, peak, d); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05);
    },
    clap(dl, k) { const t = this.ctx.currentTime + dl; this.burst(1800 + Math.random() * 1500, 1.2, t, 0.002, 0.05 * k, 0.05, (Math.random() - 0.5) * 1.6, 'bandpass', this.crowdBus); },
    bell(pan, k) {
      const t = this.ctx.currentTime, f = 560 + Math.random() * 260;
      // a cowbell: two inharmonic partials, clonk
      for (const [m, g] of [[1, 1], [1.48, 0.6], [2.3, 0.3]]) this.tone('square', f * m, t, 0.002, k * g * 0.25, 0.22, pan, null, this.crowdBus);
    },
    horn(pan) { const t = this.ctx.currentTime, f = 230 + Math.random() * 60; this.tone('sawtooth', f, t, 0.08, 0.03, 0.9, pan, f * 0.98, this.crowdBus); },
    sfx(name, o) {
      if (!this.ok()) return;
      o = o || {};
      const t = this.ctx.currentTime;
      switch (name) {
        case 'select': this.tone('triangle', 880, t, 0.003, 0.1, 0.09); this.tone('triangle', 1320, t + 0.04, 0.003, 0.07, 0.1); break;
        case 'blip': this.tone('triangle', 660, t, 0.003, 0.06, 0.05); break;
        case 'beep': this.tone('sine', o.f || 880, t, 0.005, 0.18, 0.25); break;
        case 'green': this.tone('sine', 1320, t, 0.005, 0.2, 0.5); this.tone('sine', 1980, t, 0.005, 0.08, 0.4); break;
        case 'push': this.burst(500, 1, t, 0.005, 0.25, 0.15, 0, 'lowpass'); this.tone('sine', 140, t, 0.004, 0.25, 0.12); break;
        case 'takeoff': {
          const k = o.q == null ? 1 : o.q;
          this.burst(300, 0.8, t, 0.01, 0.35 * (0.5 + k), 0.35, 0, 'lowpass');
          this.burst(2400, 0.8, t, 0.02, 0.2 * k, 0.5, 0);
          this.tone('sine', 90, t, 0.005, 0.4 * k, 0.18, 0, 55);
          break;
        }
        case 'land': {
          const k = G.clamp(o.k || 0.5, 0.2, 1.4);
          this.tone('sine', 85, t, 0.004, 0.55 * k, 0.28, 0, 45);
          this.burst(900, 0.7, t, 0.003, 0.45 * k, 0.45, 0, 'lowpass');
          this.burst(3200, 1, t + 0.02, 0.01, 0.15 * k, 0.6, 0);
          if (o.tele) this.burst(1500, 2, t + 0.09, 0.002, 0.18, 0.12, 0.2);
          break;
        }
        case 'knock': { const k = G.clamp(o.k || 0.5, 0.1, 1.2); this.tone('sine', 70 + Math.random() * 40, t, 0.003, 0.4 * k, 0.2, (Math.random() - 0.5) * 0.6, 40); this.burst(700, 0.8, t, 0.003, 0.3 * k, 0.3, 0, 'lowpass'); break; }
        case 'groan': this.burst(420, 1.5, t, 0.25, 0.35, 1.6, -0.3, 'bandpass', this.crowdBus); this.burst(380, 1.5, t + 0.05, 0.25, 0.35, 1.7, 0.3, 'bandpass', this.crowdBus); break;
        case 'gasp': this.burst(1100, 1, t, 0.15, 0.25, 0.9, 0, 'bandpass', this.crowdBus); break;
        case 'boom': {
          const pan = o.pan || 0;
          this.tone('sine', 60, t, 0.005, 0.6, 0.9, pan, 32);
          this.burst(400, 0.6, t, 0.004, 0.5, 1.2, pan, 'lowpass', this.verb || this.sfxBus);
          for (let i = 0; i < 14; i++) this.burst(3000 + Math.random() * 3000, 2, t + 0.25 + Math.random() * 1.2, 0.001, 0.05, 0.03, pan + (Math.random() - 0.5) * 0.5);
          break;
        }
        case 'shutter': this.burst(5000, 3, t, 0.001, 0.03, 0.02, (Math.random() - 0.5) * 1.4); break;
        case 'fanfare': this.fanfare(o.big ? 2 : o.good ? 1 : 0); break;
        case 'record': this.fanfare(3); break;
        default: break;
      }
    },
    // brass chords in D (bigger results, bigger fanfare)
    fanfare(level) {
      const t = this.ctx.currentTime, D = 293.66;
      const seqs = [
        [[0, [1, 1.25, 1.5]], [0.35, [1.125, 1.5, 1.875]]],
        [[0, [1, 1.25, 1.5]], [0.22, [1.125, 1.5, 1.875]], [0.44, [1.333, 1.68, 2]], [0.7, [1, 1.25, 1.5, 2]]],
        [[0, [1, 1.25, 1.5]], [0.18, [1, 1.25, 1.5]], [0.36, [1.333, 1.68, 2]], [0.6, [1.5, 1.875, 2.25]], [0.95, [2, 2.5, 3, 4]]],
        [[0, [1, 1.5]], [0.16, [1.25, 1.875]], [0.32, [1.5, 2.25]], [0.48, [2, 3]], [0.8, [1.5, 2.25, 3]], [1.1, [2, 2.5, 3, 4]], [1.6, [2, 2.5, 3, 4]]],
      ];
      for (const [dt, notes] of seqs[level]) for (const n of notes) {
        const f = D * n;
        this.tone('sawtooth', f, t + dt, 0.03, 0.045, 0.5 + (level > 1 ? 0.4 : 0), 0, null, this.verb || this.sfxBus);
        this.tone('triangle', f * 0.5, t + dt, 0.02, 0.05, 0.45, 0);
      }
    },
  });
})();
