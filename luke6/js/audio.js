'use strict';
/* AUDIO — WebAudio synthesis, made for headphones. The two rocket engines are separate voices, one in each ear
   (a low roar, a tonal body and a hiss, all following the engine's spool; a sputter when the tank is empty). Wind
   rises with the airspeed; sleigh bells jingle with the motion; the rope creaks under load. The town: a low hum and,
   now and then, a church bell far away. One-shots: ignition, hook, deliveries (a glockenspiel run and a shimmer of
   bells), landings, knocks, the crash, the splash, refuelling, the low-fuel beep, the hidden stars, fanfares.
   Music: "Glade jul" (Franz Gruber, 1818) as a music box with a soft pad, in the menus (quietly during play). */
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
      this.musicBus = c.createGain(); this.musicBus.connect(this.master);
      this.musicDuck = c.createGain(); this.musicDuck.gain.value = 1; this.musicDuck.connect(this.musicBus);
      const len = c.sampleRate * 3, buf = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = b * 0.98 + w * 0.02; d[i] = ch ? w : w * 0.7 + b * 3; } }
      this.noise = buf;
      // a town at night in the snow: a soft, fairly long reverb
      try {
        const rl = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, rl, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < rl; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.2) * (i < c.sampleRate * 0.02 ? 0.1 : 1); }
        this.verb = c.createConvolver(); this.verb.buffer = ir;
        const vg = c.createGain(); vg.gain.value = 0.32; this.verb.connect(vg); vg.connect(this.master);
      } catch (e) { this.verb = null; }
      const loop = (type, f, q, pan, dest) => {
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        const p = this.panner(pan || 0, dest || this.sfxBus);
        src.connect(fl); fl.connect(g); g.connect(p);
        src.start(0, Math.random() * 2);
        return { src, f: fl, g, p };
      };
      // the engines: roar (low noise), body (two detuned saws through a lowpass), hiss
      this.eng = [-0.6, 0.6].map((pan) => {
        const roar = loop('lowpass', 240, 0.9, pan), hiss = loop('bandpass', 2000, 0.9, pan);
        const body = c.createGain(); body.gain.value = 0;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 2;
        const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = o2.type = 'sawtooth'; o1.frequency.value = 52; o2.frequency.value = 53.3;
        o1.connect(lp); o2.connect(lp); lp.connect(body); body.connect(this.panner(pan, this.sfxBus)); o1.start(); o2.start();
        return { roar, hiss, body, lp, o1, o2, on: 0 };
      });
      this.wind = loop('lowpass', 400, 0.7, 0);
      this.whistle = loop('bandpass', 900, 7, 0.2);
      this.hum = loop('lowpass', 110, 0.7, 0);
      this.refuelL = loop('bandpass', 420, 6, 0);
      this.scrapeL = loop('bandpass', 2600, 1.4, 0);
      this.nextJingle = 0; this.nextBell = 8; this.nextCreak = 0; this.lastT = 0; this.mus = null;
      if (document && document.addEventListener) document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); });
      this.applyVolumes();
    },
    panner(v, dest) { let n; try { n = this.ctx.createStereoPanner(); n.pan.value = v; } catch (e) { n = this.ctx.createGain(); } n.connect(dest); return n; },
    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, s = G.settings;
      this.sfxBus.gain.setTargetAtTime((s.sfx / 10) * 1.1, t, 0.05);
      this.musicBus.gain.setTargetAtTime((s.music / 10) * 0.6, t, 0.05);
    },
    set(node, v, k) { node.setTargetAtTime(v, this.ctx.currentTime, k || 0.05); },
    // silence every loop (menus, pause)
    quiet() {
      if (!this.ctx) return;
      for (const e of this.eng) { this.set(e.roar.g.gain, 0); this.set(e.hiss.g.gain, 0); this.set(e.body.gain, 0); }
      for (const n of [this.wind, this.whistle, this.hum, this.refuelL, this.scrapeL]) this.set(n.g.gain, 0, 0.1);
    },
    // per frame. st: { tl, tr (spool 0..1), sputter, v (airspeed), wind, tension, refuel, scrape, alt (0..1 high up), town }
    update(st, dt) {
      if (!this.ok()) return;
      this.musicTick();
      const c = this.ctx, t = c.currentTime;
      [st.tl || 0, st.tr || 0].forEach((s, i) => {
        const e = this.eng[i], sp = st.sputter && s > 0.1 ? (Math.random() < 0.5 ? 0.15 : 1) : 1, k = s * sp;
        this.set(e.roar.g.gain, k * 0.55, 0.03);
        this.set(e.roar.f.frequency, 160 + k * 420, 0.05);
        this.set(e.hiss.g.gain, k * 0.09, 0.03);
        this.set(e.hiss.f.frequency, 1300 + k * 1400, 0.05);
        this.set(e.body.gain, k * 0.07, 0.03);
        this.set(e.lp.frequency, 160 + k * 380, 0.05);
        e.o1.frequency.setTargetAtTime(44 + k * 20, t, 0.08); e.o2.frequency.setTargetAtTime(45.1 + k * 21, t, 0.08);
        // ignition: a soft whump when an engine lights
        if (s > 0.25 && e.on < 0.25) this.whump(i ? 0.6 : -0.6);
        e.on = s;
      });
      const v = st.v || 0, sp = G.clamp(v / 14, 0, 1.3), wd = G.clamp(Math.abs(st.wind || 0) / 4, 0, 1);
      this.set(this.wind.g.gain, 0.04 + sp * sp * 0.22 + wd * 0.1 + (st.alt || 0) * 0.08, 0.2);
      this.set(this.wind.f.frequency, 260 + sp * 900 + wd * 300, 0.2);
      this.set(this.whistle.g.gain, wd * wd * 0.03 + (st.storm || 0) * 0.04, 0.3);
      this.set(this.whistle.f.frequency, 700 + Math.sin(t * 0.7) * 200 + wd * 300, 0.3);
      this.set(this.hum.g.gain, (st.town == null ? 0.12 : st.town * 0.12), 0.5);
      this.set(this.refuelL.g.gain, st.refuel ? 0.12 + Math.random() * 0.05 : 0, 0.05);
      this.set(this.refuelL.f.frequency, 300 + Math.random() * 300, 0.02);
      this.set(this.scrapeL.g.gain, G.clamp(st.scrape || 0, 0, 4) * 0.05, 0.03);
      // sleigh bells with the motion
      this.nextJingle -= dt;
      if (v > 0.8 && this.nextJingle <= 0) { this.jingle(0.03 + sp * 0.05, (Math.random() - 0.5) * 0.5); this.nextJingle = 0.07 + 0.25 / (0.5 + sp * 2) + Math.random() * 0.08; }
      // the rope creaks when it takes the load
      this.nextCreak -= dt;
      const dT = Math.abs((st.tension || 0) - (this.lastT || 0)); this.lastT = st.tension || 0;
      if (st.tension > 0.5 && this.nextCreak <= 0 && Math.random() < dT * 0.6 + 0.01) { this.creak(); this.nextCreak = 0.25 + Math.random() * 0.4; }
      // a church bell far away now and then
      this.nextBell -= dt;
      if (this.nextBell <= 0) { this.churchBell((Math.random() - 0.5) * 1.2, st.bells || 0.5); this.nextBell = 18 + Math.random() * 30; }
    },
    // ---------- building blocks ----------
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
    // a sleigh bell: a small bright inharmonic ring
    jingle(k, pan, t) {
      t = t || this.ctx.currentTime;
      const f = 2300 + Math.random() * 900;
      for (const [m, g] of [[1, 1], [1.52, 0.55], [2.21, 0.35], [2.93, 0.2]]) this.tone('sine', f * m, t, 0.002, k * g, 0.16 + Math.random() * 0.1, pan);
      this.burst(6000, 2, t, 0.001, k * 0.4, 0.04, pan, 'bandpass');
    },
    jangle(n, k) { const t = this.ctx.currentTime; for (let i = 0; i < n; i++) this.jingle(k * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * 1.2, t + Math.random() * 0.35); },
    creak() { const t = this.ctx.currentTime, f = 280 + Math.random() * 260; this.burst(f, 9, t, 0.02, 0.06, 0.12, (Math.random() - 0.5) * 0.4); this.tone('sawtooth', f * 0.5, t, 0.03, 0.008, 0.12, 0, f * 0.45); },
    whump(pan) { const t = this.ctx.currentTime; this.burst(220, 0.8, t, 0.006, 0.22, 0.2, pan, 'lowpass'); this.tone('sine', 70, t, 0.004, 0.18, 0.14, pan, 45); },
    // a big bell (the cathedral): partials of a church bell, a long decay, far away (through the reverb)
    churchBell(pan, k) {
      const t = this.ctx.currentTime, f = 196 * (Math.random() < 0.5 ? 1 : 0.75);
      for (const [m, g, d] of [[0.5, 0.5, 5], [1, 1, 4], [1.2, 0.5, 3], [1.5, 0.35, 2.5], [2, 0.3, 2], [2.5, 0.2, 1.5], [3, 0.12, 1.2]]) this.tone('sine', f * m, t, 0.005, 0.02 * g * k, d, pan, null, this.verb || this.sfxBus);
    },
    glock(f, t, k, pan) { this.tone('sine', f, t, 0.002, 0.16 * k, 0.9, pan); this.tone('sine', f * 4, t, 0.001, 0.03 * k, 0.25, pan); this.tone('triangle', f * 2, t, 0.002, 0.03 * k, 0.4, pan, null, this.verb || this.sfxBus); },
    sfx(name, o) {
      if (!this.ok()) return;
      o = o || {};
      const t = this.ctx.currentTime, pan = o.pan || 0;
      switch (name) {
        case 'select': this.tone('triangle', 880, t, 0.003, 0.1, 0.09); this.tone('triangle', 1320, t + 0.04, 0.003, 0.07, 0.1); break;
        case 'blip': this.tone('triangle', 660, t, 0.003, 0.06, 0.05); break;
        case 'hook': this.tone('sine', 1900, t, 0.001, 0.12, 0.12, pan); this.tone('sine', 2850, t + 0.01, 0.001, 0.07, 0.1, pan); this.burst(900, 1, t, 0.002, 0.15, 0.08, pan, 'lowpass'); this.jangle(3, 0.06); break;
        case 'release': this.tone('sine', 1500, t, 0.001, 0.08, 0.1, pan); break;
        case 'deliver': {
          // a run up the glockenspiel (C major) and a shimmer of bells
          const C5 = 523.25, run = [1, 1.25, 1.5, 2, 2.5, 3];
          run.forEach((m, i) => this.glock(C5 * m, t + i * 0.07, 1, pan));
          this.jangle(8, 0.07);
          if (o.chimney) { this.burst(300, 1, t, 0.01, 0.25, 0.3, pan, 'lowpass'); this.tone('sine', 110, t, 0.005, 0.2, 0.25, pan, 60); }
          break;
        }
        case 'done': { const C5 = 523.25; [[0, 1], [0.12, 1.25], [0.24, 1.5], [0.4, 2]].forEach(([dt, m]) => { this.glock(C5 * m, t + dt, 1.2, 0); this.glock(C5 * m * 0.5, t + dt, 0.6, 0); }); this.jangle(14, 0.08); break; }
        case 'land': { const k = G.clamp(o.k || 0.5, 0.15, 1.5); this.tone('sine', 90, t, 0.004, 0.35 * k, 0.2, pan, 50); this.burst(700, 0.7, t, 0.003, 0.3 * k, 0.25, pan, 'lowpass'); this.burst(350, 6, t + 0.03, 0.01, 0.05 * k, 0.15, pan); this.jangle(2, 0.05 * k); break; }
        case 'pad': this.tone('sine', 1318.5, t, 0.003, 0.12, 0.5); this.tone('sine', 1975.5, t + 0.12, 0.003, 0.12, 0.7); break;
        case 'knock': { const k = G.clamp(o.k || 0.5, 0.1, 1.4); this.tone('sine', 80 + Math.random() * 40, t, 0.003, 0.4 * k, 0.18, pan, 45); this.burst(800, 0.9, t, 0.003, 0.3 * k, 0.2, pan, 'lowpass'); this.jangle(2, 0.05 * k); break; }
        case 'cargo': { const k = G.clamp(o.k || 0.5, 0.1, 1.2); this.burst(500, 1, t, 0.003, 0.25 * k, 0.15, pan, 'lowpass'); this.tone('sine', 150, t, 0.003, 0.15 * k, 0.1, pan, 90); break; }
        case 'crash': {
          this.tone('sine', 55, t, 0.005, 0.7, 1.1, pan, 30);
          this.burst(500, 0.6, t, 0.004, 0.6, 1.3, pan, 'lowpass', this.verb || this.sfxBus);
          this.burst(2500, 0.8, t, 0.004, 0.25, 0.5, pan);
          for (let i = 0; i < 9; i++) { const dt = 0.08 + Math.random() * 0.9; this.tone('sine', 90 + Math.random() * 80, t + dt, 0.003, 0.12, 0.12, pan + (Math.random() - 0.5) * 0.6, 50); }
          this.jangle(16, 0.09);
          break;
        }
        case 'splash': this.burst(900, 0.6, t, 0.01, 0.5, 0.9, pan, 'lowpass'); this.burst(3500, 1, t + 0.05, 0.02, 0.2, 0.8, pan); this.tone('sine', 140, t, 0.01, 0.3, 0.4, pan, 70); break;
        case 'broke': this.burst(3000, 1.5, t, 0.001, 0.35, 0.3, pan); for (let i = 0; i < 6; i++) this.tone('sine', 2500 + Math.random() * 3000, t + Math.random() * 0.15, 0.001, 0.06, 0.2, pan); break;
        case 'lowfuel': this.tone('square', 880, t, 0.002, 0.04, 0.09); this.tone('square', 660, t + 0.13, 0.002, 0.04, 0.12); break;
        case 'empty': this.tone('sawtooth', 220, t, 0.01, 0.08, 0.6, 0, 110); break;
        case 'refuel': this.tone('sine', 660, t, 0.003, 0.07, 0.15); this.tone('sine', 990, t + 0.08, 0.003, 0.07, 0.2); break;
        case 'full': this.tone('sine', 990, t, 0.003, 0.08, 0.25); this.tone('sine', 1320, t + 0.1, 0.003, 0.08, 0.35); break;
        case 'star': { const f = 1046.5; [1, 1.25, 1.5, 2, 2.5, 3, 4].forEach((m, i) => this.tone('sine', f * m, t + i * 0.045, 0.002, 0.08, 0.5, (i - 3) * 0.2, null, this.verb || this.sfxBus)); this.jangle(6, 0.06); break; }
        case 'respawn': this.burst(1500, 0.7, t, 0.25, 0.12, 0.3, 0); this.tone('sine', 330, t, 0.2, 0.06, 0.3, 0, 660); break;
        case 'back': this.tone('sine', 520, t, 0.002, 0.05, 0.12, pan); this.tone('sine', 390, t + 0.07, 0.002, 0.05, 0.14, pan); break;
        case 'boom': { this.tone('sine', 60, t, 0.005, 0.45, 0.9, pan, 32); this.burst(400, 0.6, t, 0.004, 0.35, 1.2, pan, 'lowpass', this.verb || this.sfxBus); for (let i = 0; i < 12; i++) this.burst(3000 + Math.random() * 3000, 2, t + 0.25 + Math.random() * 1.2, 0.001, 0.04, 0.03, pan + (Math.random() - 0.5) * 0.5); break; }
        case 'fanfare': this.fanfare(o.level || 0); break;
        default: break;
      }
    },
    // brass in C (gold = the biggest)
    fanfare(level) {
      const t = this.ctx.currentTime, C = 261.63;
      const seqs = [
        [[0, [1, 1.25, 1.5]], [0.35, [1.125, 1.5, 1.875]]],
        [[0, [1, 1.25, 1.5]], [0.22, [1.125, 1.5, 1.875]], [0.44, [1.333, 1.68, 2]], [0.7, [1, 1.25, 1.5, 2]]],
        [[0, [1, 1.25, 1.5]], [0.18, [1, 1.25, 1.5]], [0.36, [1.333, 1.68, 2]], [0.6, [1.5, 1.875, 2.25]], [0.95, [2, 2.5, 3, 4]]],
      ];
      for (const [dt, notes] of seqs[G.clamp(level, 0, 2)]) for (const n of notes) {
        const f = C * n;
        this.tone('sawtooth', f, t + dt, 0.03, 0.04, 0.5 + (level > 1 ? 0.4 : 0), 0, null, this.verb || this.sfxBus);
        this.tone('triangle', f * 0.5, t + dt, 0.02, 0.05, 0.45, 0);
      }
      this.jangle(10, 0.06);
    },
    // ---------- music: "Glade jul" as a music box ----------
    // melody: [MIDI note, beats]; chords per bar of 3 beats
    SONG: {
      mel: [[67, 1.5], [69, 0.5], [67, 1], [64, 3], [67, 1.5], [69, 0.5], [67, 1], [64, 3], [74, 2], [74, 1], [71, 3], [72, 2], [72, 1], [67, 3],
        [69, 2], [69, 1], [72, 1.5], [71, 0.5], [69, 1], [67, 1.5], [69, 0.5], [67, 1], [64, 3], [69, 2], [69, 1], [72, 1.5], [71, 0.5], [69, 1],
        [67, 1.5], [69, 0.5], [67, 1], [64, 3], [74, 2], [74, 1], [77, 1.5], [74, 0.5], [71, 1], [72, 3], [76, 3], [72, 1.5], [67, 0.5], [64, 1],
        [67, 1.5], [65, 0.5], [62, 1], [60, 6]],
      ch: ['C', 'C', 'C', 'C', 'G', 'G', 'C', 'C', 'F', 'F', 'C', 'C', 'F', 'F', 'C', 'C', 'G', 'G', 'C', 'C', 'C', 'G', 'C', 'C'],
      chords: { C: [48, 55, 60, 64], G: [43, 55, 59, 62, 65], F: [41, 53, 57, 60] },
    },
    music(on, level) {
      this.musicWanted = !!on; this.musicLevel = level == null ? 1 : level;
      if (!this.ctx) return;
      this.set(this.musicDuck.gain, on ? this.musicLevel : 0, 0.6);
      if (on && !this.mus) this.mus = { next: this.ctx.currentTime + 0.4, i: 0, beat: 0, bar: -1 };
    },
    musicTick() {
      const c = this.ctx;
      if (!this.mus) { if (this.musicWanted) this.music(true, this.musicLevel); return; }
      if (!this.musicWanted && this.musicDuck.gain.value < 0.01) { this.mus = null; return; }
      const S = this.SONG, B = 0.56, M = this.mus;
      const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
      while (M.next < c.currentTime + 0.35) {
        const t = M.next;
        if (M.i >= S.mel.length) { M.i = 0; M.beat = 0; M.bar = -1; M.next = t + B * 4; continue; }
        // a new bar: the pad chord and the bass, a little jingle
        const bar = Math.floor(M.beat / 3 + 1e-6);
        if (bar !== M.bar) {
          M.bar = bar;
          const ch = S.chords[S.ch[bar] || 'C'];
          ch.forEach((n, k) => { if (k === 0) this.tone('sine', hz(n), t, 0.04, 0.05, B * 3, 0, null, this.musicDuck); else this.tone('triangle', hz(n), t, 0.35, 0.012, B * 3.2, (k - 2) * 0.3, null, this.musicDuck); });
          this.jingleTo(t, 0.012);
        }
        const [n, d] = S.mel[M.i];
        const f = hz(n + 12);
        // the music box tine: a sine with bell partials, a fast attack and a long ring
        this.tone('sine', f, t, 0.003, 0.085, 1.6, 0.1, null, this.musicDuck);
        this.tone('sine', f * 3.0, t, 0.002, 0.012, 0.5, 0.1, null, this.musicDuck);
        this.tone('sine', f * 5.04, t, 0.001, 0.006, 0.25, 0.1, null, this.musicDuck);
        if (this.verb) this.tone('sine', f, t, 0.003, 0.025, 1.2, -0.2, null, this.verb);
        M.next = t + d * B; M.beat += d; M.i++;
      }
    },
    jingleTo(t, k) { const f = 2600 + Math.random() * 600; for (const [m, g] of [[1, 1], [1.52, 0.5], [2.21, 0.3]]) this.tone('sine', f * m, t, 0.002, k * g, 0.2, (Math.random() - 0.5), null, this.musicDuck); },
  });
})();
