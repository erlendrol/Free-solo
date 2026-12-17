'use strict';
/* AUDIO — WebAudio synthesis, nothing recorded. Snow: soft thumps and crunches (a lowpassed noise burst with a
   short, dull body); the pine cone ticks and bangs; the rocket hisses and whistles; glass tinkles; the avalanche
   rumbles; the fjord splashes. Every side has its own little voice (a sawtooth through two formant filters, pitch
   by side: the trolls low and slow, the gingerbreads squeaky): HEI! when they throw, AU! when hit, HOPP, a long
   NEIII when they go down, and a cheer when they win. The wind blows louder the stronger it is.
   Music: an original tune, «Snøballpolka» (F major, 2/4, 132 bpm): music box and glockenspiel over an oom-pah of
   bass and chords with a brush on the offbeat; quiet during a battle, full in the menus. */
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
      this.musicDuck = c.createGain(); this.musicDuck.gain.value = 0; this.musicDuck.connect(this.musicBus);
      const len = c.sampleRate * 3, buf = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = b * 0.98 + w * 0.02; d[i] = ch ? w : w * 0.7 + b * 3; } }
      this.noise = buf;
      // a snowy night outdoors: a short, soft room
      try {
        const rl = Math.floor(c.sampleRate * 1.6), ir = c.createBuffer(2, rl, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < rl; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.6) * (i < c.sampleRate * 0.015 ? 0.1 : 1); }
        this.verb = c.createConvolver(); this.verb.buffer = ir;
        const vg = c.createGain(); vg.gain.value = 0.3; this.verb.connect(vg); vg.connect(this.master);
      } catch (e) { this.verb = null; }
      const loop = (type, f, q) => {
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(fl); fl.connect(g); g.connect(this.sfxBus);
        src.start(0, Math.random() * 2);
        return { src, f: fl, g };
      };
      this.windL = loop('lowpass', 400, 0.7);
      this.whistle = loop('bandpass', 900, 7);
      this.hiss = loop('bandpass', 3000, 0.8);
      this.rumble = loop('lowpass', 120, 0.8);
      this.mus = null;
      if (document && document.addEventListener) document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); });
      this.applyVolumes();
      if (this.musicWanted) this.music(true, this.musicLevel);
    },
    panner(v, dest) { let n; try { n = this.ctx.createStereoPanner(); n.pan.value = G.clamp(v, -1, 1); } catch (e) { n = this.ctx.createGain(); } n.connect(dest); return n; },
    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, s = G.settings;
      this.sfxBus.gain.setTargetAtTime((s.sfx / 10) * 1.1, t, 0.05);
      this.musicBus.gain.setTargetAtTime((s.music / 10) * 0.6, t, 0.05);
    },
    set(node, v, k) { node.setTargetAtTime(v, this.ctx.currentTime, k || 0.05); },
    quiet() { if (!this.ctx) return; for (const n of [this.windL, this.whistle, this.hiss, this.rumble]) this.set(n.g.gain, 0, 0.1); },
    // per frame. st: { wind (-1..1), storm, hiss (rocket burning 0..1), rumble (avalanche rolling 0..1) }
    update(st, dt) {
      if (!this.ok()) return;
      this.musicTick();
      const t = this.ctx.currentTime, w = Math.abs(st.wind || 0);
      this.set(this.windL.g.gain, 0.03 + w * 0.12 + (st.storm ? 0.06 : 0), 0.4);
      this.set(this.windL.f.frequency, 250 + w * 700 + Math.sin(t * 0.5) * 80, 0.4);
      this.set(this.whistle.g.gain, w * w * 0.025 + (st.storm ? 0.03 : 0), 0.5);
      this.set(this.whistle.f.frequency, 700 + Math.sin(t * 0.6) * 220 + w * 300, 0.4);
      this.set(this.hiss.g.gain, (st.hiss || 0) * 0.16, 0.03);
      this.set(this.hiss.f.frequency, 2200 + (st.hiss || 0) * 1800 + Math.random() * 400, 0.03);
      this.set(this.rumble.g.gain, (st.rumble || 0) * 0.5, 0.08);
    },
    // ---------- building blocks ----------
    env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
    tone(type, f, t, a, peak, d, pan, f2, dest) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      o.connect(g); g.connect(this.panner(pan || 0, dest || this.sfxBus));
      this.env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + 0.05);
    },
    burst(f, q, t, a, peak, d, pan, type, dest, f2) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise;
      const fl = c.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
      if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(this.panner(pan || 0, dest || this.sfxBus));
      this.env(g, t, a, peak, d); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05);
    },
    jingle(k, pan, t) {
      t = t || this.ctx.currentTime;
      const f = 2300 + Math.random() * 900;
      for (const [m, g] of [[1, 1], [1.52, 0.55], [2.21, 0.35], [2.93, 0.2]]) this.tone('sine', f * m, t, 0.002, k * g, 0.16 + Math.random() * 0.1, pan);
    },
    jangle(n, k) { const t = this.ctx.currentTime; for (let i = 0; i < n; i++) this.jingle(k * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * 1.2, t + Math.random() * 0.35); },
    glock(f, t, k, pan) { this.tone('sine', f, t, 0.002, 0.16 * k, 0.9, pan); this.tone('sine', f * 4, t, 0.001, 0.03 * k, 0.25, pan); this.tone('triangle', f * 2, t, 0.002, 0.03 * k, 0.4, pan, null, this.verb || this.sfxBus); },
    crunch(t, k, pan) {
      // snow under a boot or a ball: a few short grains
      for (let i = 0; i < 5; i++) this.burst(1800 + Math.random() * 2500, 3, t + i * 0.012 + Math.random() * 0.01, 0.001, 0.05 * k, 0.03, pan);
    },
    // a little voice: [time, pitch, F1, F2] keyframes over the length; pitch is multiplied by the side's voice
    voice(kind, pitch, pan, k) {
      if (!this.ok()) return;
      const c = this.ctx, t = c.currentTime, p = pitch || 1;
      const V = {
        hey: { d: 0.22, k: [[0, 260, 600, 1900], [0.08, 330, 700, 2000], [0.22, 280, 500, 1800]] },
        ouch: { d: 0.26, k: [[0, 360, 800, 1300], [0.06, 400, 750, 1200], [0.26, 230, 450, 900]] },
        hup: { d: 0.13, k: [[0, 240, 400, 900], [0.13, 320, 500, 1100]] },
        noo: { d: 0.8, k: [[0, 340, 400, 900], [0.3, 320, 380, 850], [0.8, 140, 320, 750]] },
        yay: { d: 0.55, k: [[0, 300, 700, 1200], [0.15, 420, 750, 1700], [0.4, 380, 350, 2200], [0.55, 300, 300, 2300]] },
        hmm: { d: 0.4, k: [[0, 200, 300, 900], [0.2, 215, 300, 900], [0.4, 190, 300, 900]] },
        oh: { d: 0.3, k: [[0, 280, 550, 900], [0.12, 360, 520, 880], [0.3, 300, 450, 820]] },
      }[kind];
      if (!V) return;
      const o = c.createOscillator(); o.type = 'sawtooth';
      const f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 9;
      const g = c.createGain(), g2 = c.createGain(); g2.gain.value = 0.5;
      const out = this.panner(pan || 0, this.sfxBus);
      o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g2); g2.connect(g); g.connect(out);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 7 + Math.random() * 3; vg.gain.value = 6 * p; vib.connect(vg); vg.connect(o.frequency);
      const fm = 1 + (p - 1) * 0.45, rnd = 0.94 + Math.random() * 0.12;
      V.k.forEach(([dt, f0, a, b], i) => {
        const fn = i ? 'linearRampToValueAtTime' : 'setValueAtTime';
        o.frequency[fn](f0 * p * rnd, t + dt); f1.frequency[fn](a * fm, t + dt); f2.frequency[fn](b * fm, t + dt);
      });
      const pk = 0.22 * (k == null ? 1 : k);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + 0.02); g.gain.setValueAtTime(pk, t + V.d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + V.d + 0.05);
      o.start(t); vib.start(t); o.stop(t + V.d + 0.1); vib.stop(t + V.d + 0.1);
    },
    sfx(name, o) {
      if (!this.ok()) return;
      o = o || {};
      const t = this.ctx.currentTime, pan = o.pan || 0, k = o.k == null ? 1 : o.k;
      switch (name) {
        case 'select': this.tone('triangle', 880, t, 0.003, 0.1, 0.09); this.tone('triangle', 1320, t + 0.04, 0.003, 0.07, 0.1); break;
        case 'blip': this.tone('triangle', 660, t, 0.003, 0.06, 0.05); break;
        case 'back': this.tone('sine', 520, t, 0.002, 0.05, 0.12, pan); this.tone('sine', 390, t + 0.07, 0.002, 0.05, 0.14, pan); break;
        case 'pick': this.tone('triangle', 990, t, 0.002, 0.07, 0.06); this.burst(4000, 2, t, 0.001, 0.05, 0.03); break;
        case 'throw': this.burst(700, 1.2, t, 0.02, 0.22 * k, 0.16, pan, 'bandpass', null, 2600); this.burst(300, 0.8, t, 0.005, 0.08 * k, 0.08, pan, 'lowpass'); break;
        case 'splat': {
          // a snowball: a soft, dull thump and a puff
          this.burst(600, 0.7, t, 0.002, 0.42 * k, 0.16, pan, 'lowpass', null, 180);
          this.tone('sine', 140, t, 0.002, 0.2 * k, 0.09, pan, 70);
          this.burst(2600, 0.8, t + 0.01, 0.004, 0.08 * k, 0.18, pan, 'bandpass');
          this.crunch(t + 0.02, k, pan);
          break;
        }
        case 'boom': {
          // the cone and the rocket: a real bang (still snow everywhere)
          this.tone('sine', 70, t, 0.004, 0.55 * k, 0.6, pan, 35);
          this.burst(900, 0.6, t, 0.003, 0.55 * k, 0.5, pan, 'lowpass', this.verb || this.sfxBus, 120);
          this.burst(2400, 0.9, t, 0.002, 0.2 * k, 0.25, pan);
          for (let i = 0; i < 8; i++) this.burst(2500 + Math.random() * 3000, 2, t + 0.15 + Math.random() * 0.6, 0.001, 0.035 * k, 0.03, pan + (Math.random() - 0.5) * 0.5);
          break;
        }
        case 'ice': this.burst(3500, 2, t, 0.001, 0.25 * k, 0.12, pan); this.tone('sine', 2100 + Math.random() * 500, t, 0.001, 0.08 * k, 0.25, pan); this.burst(500, 0.8, t, 0.002, 0.3 * k, 0.15, pan, 'lowpass'); break;
        case 'drill': this.burst(2800 + Math.random() * 1500, 3, t, 0.001, 0.07, 0.05, pan); break;
        case 'glass': {
          this.burst(5000, 1.5, t, 0.001, 0.3 * k, 0.25, pan);
          for (let i = 0; i < 9; i++) this.tone('sine', 2600 + Math.random() * 3800, t + Math.random() * 0.25, 0.001, 0.07 * k, 0.25 + Math.random() * 0.3, pan + (Math.random() - 0.5) * 0.6);
          this.tone('sine', 120, t, 0.004, 0.2 * k, 0.15, pan, 70);
          break;
        }
        case 'bounce': this.tone('sine', 320 + Math.random() * 120, t, 0.001, 0.14 * k, 0.07, pan, 200); this.burst(1500, 2, t, 0.001, 0.06 * k, 0.04, pan); break;
        case 'tick': this.tone('square', 1500, t, 0.001, 0.03, 0.03, pan); break;
        case 'fuse': this.burst(4500, 2, t, 0.01, 0.05, 0.1, pan); break;
        case 'launch': this.burst(1500, 0.8, t, 0.02, 0.3, 0.4, pan, 'bandpass', null, 4000); this.tone('sawtooth', 500, t, 0.01, 0.03, 0.9, pan, 1400); break;
        case 'roll': this.burst(250, 0.8, t, 0.08, 0.25 * k, 0.5, pan, 'lowpass'); break;
        case 'avalanche': {
          this.burst(180, 0.7, t, 0.05, 0.7 * k, 1.6, pan, 'lowpass', this.verb || this.sfxBus, 60);
          this.tone('sine', 50, t, 0.05, 0.4 * k, 1.2, pan, 32);
          this.crunch(t, 1.5, pan); this.crunch(t + 0.15, 1.2, pan); this.crunch(t + 0.3, 1, pan);
          break;
        }
        case 'build': this.burst(400, 0.8, t, 0.01, 0.35, 0.3, pan, 'lowpass'); this.crunch(t, 1.2, pan); this.crunch(t + 0.1, 1, pan); this.tone('sine', 110, t, 0.005, 0.15, 0.15, pan, 80); break;
        case 'splash': {
          const s = o.big ? 1.3 : 0.8;
          this.burst(900, 0.6, t, 0.01, 0.45 * s, 0.8, pan, 'lowpass'); this.burst(3500, 1, t + 0.04, 0.02, 0.18 * s, 0.7, pan);
          this.tone('sine', 160, t, 0.01, 0.22 * s, 0.3, pan, 70);
          for (let i = 0; i < 5; i++) this.tone('sine', 500 + Math.random() * 700, t + 0.1 + Math.random() * 0.4, 0.005, 0.04, 0.08, pan, 1100);
          break;
        }
        case 'thud': this.tone('sine', 90, t, 0.003, 0.3 * k, 0.15, pan, 50); this.burst(500, 0.7, t, 0.002, 0.25 * k, 0.15, pan, 'lowpass'); break;
        case 'step': this.crunch(t, 0.35, pan); break;
        case 'ko': {
          // a slide whistle down and a soft poof of snow
          this.tone('sine', 1400, t, 0.02, 0.07, 0.75, pan, 300);
          this.burst(900, 0.7, t + 0.65, 0.01, 0.3, 0.4, pan, 'lowpass');
          this.jangle(3, 0.04);
          break;
        }
        case 'bury': this.burst(300, 0.7, t, 0.02, 0.4, 0.5, pan, 'lowpass'); this.tone('sine', 300, t + 0.1, 0.01, 0.06, 0.3, pan, 150); break;
        case 'crate': this.burst(1200, 0.7, t, 0.2, 0.08, 0.6, pan, 'bandpass', null, 600); this.jangle(5, 0.05); break;
        case 'pickup': { const C5 = 523.25; [1, 1.25, 1.5, 2].forEach((m, i) => this.glock(C5 * m * (o.heal ? 0.75 : 1), t + i * 0.06, 0.9, pan)); this.jangle(4, 0.05); break; }
        case 'turn': this.glock(784, t, 0.55, 0); this.glock(1175, t + 0.09, 0.45, 0); break;
        case 'myturn': this.glock(659.25, t, 0.8, 0); this.glock(987.8, t + 0.08, 0.7, 0); this.glock(1318.5, t + 0.16, 0.6, 0); break;
        case 'timeout': this.tone('square', 440, t, 0.004, 0.05, 0.12); this.tone('square', 330, t + 0.16, 0.004, 0.05, 0.25); break;
        case 'warn': this.tone('square', 880, t, 0.002, 0.035, 0.05); break;
        case 'storm': this.burst(500, 0.7, t, 0.6, 0.25, 1.8, 0, 'bandpass', null, 1600); this.tone('sine', 800, t, 0.5, 0.03, 1.5, 0, 500); break;
        case 'moon': { const f = 523.25; [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6].forEach((m, i) => this.tone('sine', f * m, t + i * 0.06, 0.002, 0.09, 0.8, (i - 4) * 0.2, null, this.verb || this.sfxBus)); this.jangle(14, 0.07); break; }
        case 'gold': { const f = 1046.5; [1, 1.25, 1.5, 2].forEach((m, i) => this.tone('sine', f * m, t + i * 0.04, 0.002, 0.07, 0.4, 0, null, this.verb || this.sfxBus)); break; }
        case 'win': this.fanfare(2); break;
        case 'star': this.glock(1046.5 * (o.i ? Math.pow(1.25, o.i) : 1), t, 1, 0); this.jangle(4, 0.05); break;
        case 'lose': [392, 370, 349, 330].forEach((f, i) => this.tone('sawtooth', f * 0.5, t + i * 0.32, 0.03, 0.05, i === 3 ? 0.9 : 0.3, 0, i === 3 ? f * 0.45 : null)); break;
        default: break;
      }
    },
    fanfare(level) {
      const t = this.ctx.currentTime, C = 349.23;
      const seq = [[0, [1, 1.25, 1.5]], [0.18, [1, 1.25, 1.5]], [0.36, [1.125, 1.5, 1.875]], [0.6, [1.25, 1.5, 2]], [0.95, [1, 1.25, 1.5, 2]]];
      for (const [dt, notes] of seq.slice(0, level > 1 ? 5 : 3)) for (const n of notes) {
        const f = C * n;
        this.tone('sawtooth', f, t + dt, 0.03, 0.035, 0.5 + (level > 1 ? 0.4 : 0), 0, null, this.verb || this.sfxBus);
        this.tone('triangle', f * 0.5, t + dt, 0.02, 0.05, 0.45, 0);
      }
      this.jangle(10, 0.06);
    },
    // ---------- music: «Snøballpolka» ----------
    // [MIDI note (0 = rest), beats]; one chord per bar of two beats; form A A B A
    SONG: (() => {
      const A = [[72, 0.5], [69, 0.5], [72, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [72, 1], [70, 0.5], [67, 0.5], [70, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [70, 1],
        [69, 0.5], [72, 0.5], [77, 0.5], [81, 0.5], [79, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [77, 1], [0, 1]];
      const B = [[74, 0.5], [74, 0.5], [74, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [72, 1], [70, 0.5], [70, 0.5], [70, 0.5], [74, 0.5], [72, 0.5], [70, 0.5], [69, 1],
        [67, 0.5], [69, 0.5], [70, 0.5], [72, 0.5], [74, 0.5], [76, 0.5], [77, 0.5], [79, 0.5], [81, 0.5], [77, 0.5], [79, 0.5], [76, 0.5], [77, 1], [0, 1]];
      const chA = ['F', 'C', 'C', 'C', 'F', 'C', 'C', 'F'], chB = ['Bb', 'F', 'Gm', 'F', 'C', 'Bb', 'C', 'F'];
      return { mel: [...A, ...A, ...B, ...A], ch: [...chA, ...chA, ...chB, ...chA],
        chords: { F: [41, 57, 60, 65], C: [36, 55, 58, 64], Bb: [34, 58, 62, 65], Gm: [43, 58, 62, 67] } };
    })(),
    music(on, level) {
      this.musicWanted = !!on; this.musicLevel = level == null ? 1 : level;
      if (!this.ctx) return;
      this.set(this.musicDuck.gain, on ? this.musicLevel : 0, 0.6);
      if (on && !this.mus) this.mus = { next: this.ctx.currentTime + 0.3, i: 0, beat: 0, half: -1 };
    },
    musicTick() {
      const c = this.ctx;
      if (!this.mus) { if (this.musicWanted) this.music(true, this.musicLevel); return; }
      if (!this.musicWanted && this.musicDuck.gain.value < 0.01) { this.mus = null; return; }
      const S = this.SONG, B = 60 / 132, M = this.mus, D = this.musicDuck;
      const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
      while (M.next < c.currentTime + 0.3) {
        const t = M.next;
        if (M.i >= S.mel.length) { M.i = 0; M.beat = 0; M.half = -1; M.next = t + B * 2; continue; }
        // the accompaniment, one step per beat: oom (bass) on 1, pah (chord) on 2, a brush on every offbeat
        const beatNo = Math.floor(M.beat + 1e-6);
        if (beatNo !== M.half) {
          for (let b = M.half + 1; b <= beatNo; b++) {
            const tb = t - (M.beat - b) * B, bar = Math.floor(b / 2), ch = S.chords[S.ch[bar] || 'F'];
            if (b % 2 === 0) { this.tone('triangle', hz(ch[0]), tb, 0.005, 0.11, B * 0.8, 0, null, D); this.tone('sine', hz(ch[0]), tb, 0.005, 0.08, B * 0.6, 0, null, D); }
            else for (let q = 1; q < ch.length; q++) this.tone('triangle', hz(ch[q] - 12), tb, 0.004, 0.025, B * 0.35, (q - 2) * 0.35, null, D);
            this.burst(6000, 1.2, tb + B * 0.5, 0.002, 0.018, 0.06, 0.3, 'highpass', D);
            if (b % 8 === 0) this.jingleTo(tb, 0.012);
          }
          M.half = beatNo;
        }
        const [n, d] = S.mel[M.i];
        if (n) {
          const f = hz(n);
          this.tone('sine', f, t, 0.003, 0.08, 0.9, 0.1, null, D);
          this.tone('sine', f * 3.0, t, 0.002, 0.012, 0.35, 0.1, null, D);
          this.tone('triangle', f * 2, t, 0.002, 0.018, 0.25, -0.1, null, D);
          if (this.verb) this.tone('sine', f, t, 0.003, 0.02, 0.7, -0.2, null, this.verb);
        }
        M.next = t + d * B; M.beat += d; M.i++;
      }
    },
    jingleTo(t, k) { const f = 2600 + Math.random() * 600; for (const [m, g] of [[1, 1], [1.52, 0.5], [2.21, 0.3]]) this.tone('sine', f * m, t, 0.002, k * g, 0.2, (Math.random() - 0.5), null, this.musicDuck); },
  });
})();
