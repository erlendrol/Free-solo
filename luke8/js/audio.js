'use strict';
/* AUDIO — WebAudio synthesis, nothing recorded. The lur (a long wooden horn: a sawtooth through a soft lowpass,
   sliding up into the note) calls every wave; bells are a handful of inharmonic sine partials; snowballs are soft
   lowpassed thumps; horseshoes clang (high, narrow partials); rockets whistle and crackle; the porridge blubs. The
   creatures have small voices (a sawtooth through two formant filters): the tusser giggle, the yule goats bleat,
   the trolls growl, the draugs moan; the hulder hums a few notes and the nix plays a falling fiddle line.
   Music: an original tune, «Nattvaktvalsen» (D minor, 3/4, 96 bpm): a fiddle-like lead over a drone of open
   fifths, a soft bass and a celesta on the second and third beat; quiet during a night, full in the menus. At
   sunrise a short fanfare in D major. */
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
      // a cold, still night: a long soft tail
      try {
        const rl = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, rl, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < rl; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.2) * (i < c.sampleRate * 0.02 ? 0.1 : 1); }
        this.verb = c.createConvolver(); this.verb.buffer = ir;
        const vg = c.createGain(); vg.gain.value = 0.32; this.verb.connect(vg); vg.connect(this.master);
        // the music's own way into the room, so it follows the music's volume
        this.mverb = c.createGain(); this.mverb.gain.value = 0; this.mverb.connect(this.verb);
      } catch (e) { this.verb = null; this.mverb = null; }
      const loop = (type, f, q) => {
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(fl); fl.connect(g); g.connect(this.sfxBus);
        src.start(0, Math.random() * 2);
        return { src, f: fl, g };
      };
      this.wind = loop('lowpass', 380, 0.7);
      this.crackle = loop('bandpass', 2400, 1.2);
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
      if (this.mverb) this.mverb.gain.setTargetAtTime(this.musicWanted ? (this.musicLevel || 0) * (s.music / 10) * 0.6 : 0, t, 0.3);
    },
    set(node, v, k) { node.setTargetAtTime(v, this.ctx.currentTime, k || 0.05); },
    quiet() { if (!this.ctx) return; for (const n of [this.wind, this.crackle]) this.set(n.g.gain, 0, 0.1); },
    // per frame. st: { fire (0..1: how much is burning), wind }
    update(st) {
      if (!this.ok()) return;
      this.musicTick();
      const t = this.ctx.currentTime;
      this.set(this.wind.g.gain, 0.035 + (st.wind || 0) * 0.05, 0.6);
      this.set(this.wind.f.frequency, 300 + Math.sin(t * 0.4) * 90, 0.5);
      this.set(this.crackle.g.gain, Math.min(0.06, (st.fire || 0) * 0.02) * (0.5 + Math.random()), 0.02);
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
    // a bell: inharmonic partials, each fading at its own pace
    bell(f, t, k, pan, len, dest) {
      const P = [[0.5, 0.35, 1.6], [1, 1, 1], [1.183, 0.45, 0.7], [1.506, 0.35, 0.55], [2, 0.5, 0.5], [2.514, 0.25, 0.35], [2.662, 0.18, 0.3], [3.011, 0.15, 0.25]];
      for (const [m, g, d] of P) this.tone('sine', f * m, t, 0.002, 0.11 * k * g, (len || 1.6) * d, pan, null, dest);
      if (this.verb && !dest) this.tone('sine', f, t, 0.004, 0.05 * k, (len || 1.6) * 0.8, pan, null, this.verb);
    },
    // the lur: slides up into the note, swells, and has a breathy edge
    lur(f, t, d, k, pan) {
      const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o2.type = 'triangle';
      o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
      o2.frequency.setValueAtTime(f * 0.94 * 2, t); o2.frequency.exponentialRampToValueAtTime(f * 2, t + 0.12);
      fl.type = 'lowpass'; fl.Q.value = 2.5; fl.frequency.setValueAtTime(f * 1.5, t); fl.frequency.linearRampToValueAtTime(f * 4.5, t + 0.25); fl.frequency.linearRampToValueAtTime(f * 3, t + d);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 4.8; vg.gain.value = f * 0.006; vib.connect(vg); vg.connect(o.frequency);
      o.connect(fl); o2.connect(fl); fl.connect(g);
      const out = this.panner(pan || 0, this.sfxBus); g.connect(out); if (this.verb) g.connect(this.verb);
      const pk = 0.2 * k;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + 0.09); g.gain.linearRampToValueAtTime(pk * 0.8, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.start(t); o2.start(t); vib.start(t); o.stop(t + d + 0.3); o2.stop(t + d + 0.3); vib.stop(t + d + 0.3);
      this.burst(1200, 1.2, t, 0.05, 0.03 * k, d * 0.8, pan, 'bandpass');
    },
    crunch(t, k, pan) { for (let i = 0; i < 4; i++) this.burst(1800 + Math.random() * 2500, 3, t + i * 0.012 + Math.random() * 0.01, 0.001, 0.045 * k, 0.03, pan); },
    // little voices: [time, pitch, F1, F2] keyframes
    voice(kind, pitch, pan, k) {
      if (!this.ok()) return;
      const c = this.ctx, t = c.currentTime, p = pitch || 1;
      const V = {
        hihi: { d: 0.42, trem: 11, k: [[0, 700, 900, 2600], [0.1, 820, 900, 2700], [0.2, 760, 850, 2600], [0.3, 880, 900, 2800], [0.42, 700, 800, 2500]] },
        meh: { d: 0.5, trem: 18, k: [[0, 420, 600, 1700], [0.1, 470, 650, 1800], [0.5, 380, 550, 1600]] },
        grr: { d: 0.7, trem: 26, k: [[0, 75, 300, 700], [0.3, 85, 350, 800], [0.7, 65, 280, 650]] },
        moan: { d: 1.0, trem: 5, k: [[0, 180, 350, 800], [0.4, 220, 380, 850], [1.0, 140, 300, 700]] },
        roar: { d: 1.1, trem: 30, k: [[0, 70, 400, 900], [0.25, 95, 600, 1100], [1.1, 55, 300, 700]] },
        shriek: { d: 0.9, trem: 8, k: [[0, 600, 800, 2400], [0.3, 1100, 1000, 3000], [0.9, 500, 700, 2000]] },
        nam: { d: 0.28, trem: 0, k: [[0, 300, 300, 1000], [0.12, 340, 700, 1200], [0.28, 280, 500, 1000]] },
        hoho: { d: 0.5, trem: 7, k: [[0, 260, 450, 800], [0.12, 220, 450, 800], [0.25, 260, 450, 800], [0.5, 200, 420, 760]] },
        au: { d: 0.3, trem: 0, k: [[0, 360, 800, 1300], [0.08, 400, 750, 1200], [0.3, 240, 450, 900]] },
      }[kind];
      if (!V) return;
      const o = c.createOscillator(); o.type = 'sawtooth';
      const f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 9;
      const g = c.createGain(), g2 = c.createGain(); g2.gain.value = 0.5;
      const out = this.panner(pan || 0, this.sfxBus);
      o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g2); g2.connect(g); g.connect(out);
      let trem = null;
      if (V.trem) { trem = c.createOscillator(); const tg = c.createGain(); trem.frequency.value = V.trem; tg.gain.value = 0.5; trem.connect(tg); tg.connect(g.gain); }
      const rnd = 0.94 + Math.random() * 0.12, fm = 1 + (p - 1) * 0.45;
      V.k.forEach(([dt, f0, a, b], i) => { const fn = i ? 'linearRampToValueAtTime' : 'setValueAtTime'; o.frequency[fn](f0 * p * rnd, t + dt); f1.frequency[fn](a * fm, t + dt); f2.frequency[fn](b * fm, t + dt); });
      const pk = 0.2 * (k == null ? 1 : k);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + 0.02); g.gain.setValueAtTime(pk, t + V.d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + V.d + 0.05);
      o.start(t); o.stop(t + V.d + 0.1);
      if (trem) { trem.start(t); trem.stop(t + V.d + 0.1); }
      if (kind === 'grr' || kind === 'roar') this.burst(220, 0.9, t, 0.05, 0.12 * (k || 1), V.d, pan, 'lowpass');
    },
    // the creatures announce themselves now and then
    creature(k, pan) {
      if (!this.ok()) return;
      switch (k) {
        case 'tusse': this.voice('hihi', 1, pan, 0.5); break;
        case 'bukk': this.voice('meh', 1, pan, 0.6); this.tone('sine', 2200, this.ctx.currentTime, 0.002, 0.04, 0.3, pan); break;
        case 'troll': this.voice('grr', 1, pan, 0.8); break;
        case 'draug': this.voice('moan', 1, pan, 0.6); this.burst(500, 1, this.ctx.currentTime, 0.2, 0.05, 0.8, pan, 'lowpass'); break;
        case 'hulder': { const t = this.ctx.currentTime; [74, 77, 76, 72].forEach((n, i) => this.tone('sine', 440 * Math.pow(2, (n - 69) / 12), t + i * 0.22, 0.05, 0.05, 0.3, pan, null, this.verb || this.sfxBus)); break; }
        case 'nokk': { const t = this.ctx.currentTime; this.tone('sawtooth', 880, t, 0.05, 0.03, 0.9, pan, 440, this.verb || this.sfxBus); this.burst(800, 0.8, t, 0.02, 0.1, 0.4, pan, 'lowpass'); break; }
        case 'rider': this.burst(600, 0.7, this.ctx.currentTime, 0.2, 0.12, 0.8, pan, 'bandpass', null, 1800); break;
        case 'giant': this.voice('roar', 0.8, pan, 1); break;
        case 'lussi': this.voice('shriek', 1, pan, 0.7); this.burst(900, 0.6, this.ctx.currentTime, 0.3, 0.2, 1.4, pan, 'bandpass', null, 2400); break;
        default: break;
      }
    },
    sfx(name, o) {
      if (!this.ok()) return;
      o = o || {};
      const t = this.ctx.currentTime, pan = o.pan || 0, k = o.k == null ? 1 : o.k;
      switch (name) {
        case 'select': this.tone('triangle', 880, t, 0.003, 0.1, 0.09); this.tone('triangle', 1320, t + 0.04, 0.003, 0.07, 0.1); break;
        case 'blip': this.tone('triangle', 660, t, 0.003, 0.06, 0.05); break;
        case 'back': this.tone('sine', 520, t, 0.002, 0.05, 0.12, pan); this.tone('sine', 390, t + 0.07, 0.002, 0.05, 0.14, pan); break;
        case 'no': this.tone('square', 220, t, 0.003, 0.04, 0.12); this.tone('square', 196, t + 0.08, 0.003, 0.04, 0.16); break;
        case 'throw': this.burst(800, 1.2, t, 0.015, 0.1 * k, 0.12, pan, 'bandpass', null, 2600); break;
        case 'splat': this.burst(600, 0.7, t, 0.002, 0.22 * k, 0.12, pan, 'lowpass', null, 180); this.tone('sine', 140, t, 0.002, 0.08 * k, 0.07, pan, 70); this.crunch(t + 0.01, 0.6 * k, pan); break;
        case 'clang': {
          // a horseshoe on a troll: high, narrow partials
          for (const [m, g] of [[1, 1], [2.76, 0.5], [5.4, 0.3], [8.9, 0.15]]) this.tone('sine', 820 * m * (0.97 + Math.random() * 0.06), t, 0.001, 0.07 * g * k, 0.35 / Math.sqrt(m), pan);
          this.burst(3000, 2, t, 0.001, 0.08 * k, 0.05, pan);
          break;
        }
        case 'anvil': for (const [m, g] of [[1, 1], [2.4, 0.4], [3.9, 0.2]]) this.tone('sine', 1250 * m, t, 0.001, 0.05 * g * k, 0.25, pan); break;
        case 'ring': this.bell(o.lv === 2 ? 220 : o.lv === 1 ? 294 : 349, t, 0.8 * k, pan, o.lv === 2 ? 2.4 : 1.6); break;
        case 'peal': {
          // every bell in town at once
          [196, 261.6, 329.6, 392, 523.3].forEach((f, i) => { this.bell(f, t + i * 0.11, 0.9, (i - 2) * 0.35, 2.6); this.bell(f, t + 0.7 + i * 0.13, 0.5, (2 - i) * 0.35, 2.2); });
          break;
        }
        case 'launch': this.burst(1500, 0.8, t, 0.02, 0.12, 0.35, pan, 'bandpass', null, 4500); this.tone('sine', 900, t, 0.01, 0.025, 0.4, pan, 2200); break;
        case 'boom': {
          this.tone('sine', 80, t, 0.004, 0.3 * k, 0.45, pan, 40);
          this.burst(900, 0.6, t, 0.003, 0.32 * k, 0.4, pan, 'lowpass', this.verb || this.sfxBus, 140);
          for (let i = 0; i < 10; i++) this.burst(2500 + Math.random() * 3500, 2, t + 0.12 + Math.random() * 0.6, 0.001, 0.03 * k, 0.025, pan + (Math.random() - 0.5) * 0.6);
          break;
        }
        case 'blub': for (let i = 0; i < 2; i++) this.tone('sine', 300 + Math.random() * 200, t + i * 0.09, 0.005, 0.05 * k, 0.07, pan, 700); break;
        case 'sunbeam': {
          const f = 587.3;
          [1, 1.25, 1.5, 2, 2.5, 3].forEach((m, i) => this.tone('sine', f * m, t + i * 0.05, 0.08, 0.07, 1.3, (i - 2.5) * 0.25, null, this.verb || this.sfxBus));
          this.burst(5000, 0.7, t, 0.3, 0.06, 1.2, pan, 'highpass');
          break;
        }
        case 'build': this.burst(400, 0.8, t, 0.01, 0.3, 0.25, pan, 'lowpass'); this.crunch(t, 1.2, pan); this.tone('sine', 180, t + 0.05, 0.003, 0.12, 0.1, pan, 120); this.tone('square', 900, t + 0.12, 0.001, 0.02, 0.04, pan); break;
        case 'up': { const f = 523.25; [1, 1.25, 1.5, 2].forEach((m, i) => this.tone('sine', f * m * (o.big ? 0.75 : 1), t + i * 0.06, 0.002, 0.08, 0.45, pan, null, this.verb || this.sfxBus)); break; }
        case 'sell': this.coins(t, 5, pan); break;
        case 'coin': this.coins(t, 2, pan, 0.6); break;
        case 'call': this.lur(146.8, t, 0.35, 0.6, 0); this.coins(t + 0.2, 4, 0); break;
        case 'wave': {
          // two calls on the lur; three, lower, for the big ones
          if (o.boss) { this.lur(110, t, 0.9, 1.1, -0.2); this.lur(110, t + 1.05, 0.5, 1, 0.2); this.lur(82.4, t + 1.7, 1.6, 1.2, 0); }
          else { this.lur(146.8, t, 0.55, 0.9, -0.15); this.lur(220, t + 0.7, 1.1, 0.9, 0.15); }
          break;
        }
        case 'steal': {
          // a jar lid, and the thief's chuckle
          this.tone('sine', 1800, t, 0.001, 0.06, 0.2, pan); this.tone('sine', 2650, t + 0.03, 0.001, 0.04, 0.18, pan);
          this.voice('hoho', o.big ? 0.6 : 1.2, pan, 0.5);
          break;
        }
        case 'snuff': this.burst(1800, 0.6, t, 0.01, 0.12, 0.35, pan, 'bandpass', null, 600); break;
        case 'summon': this.burst(500, 0.7, t, 0.3, 0.2, 1.2, pan, 'bandpass', null, 2000); this.voice('shriek', 0.7, pan, 0.4); break;
        case 'stone': this.burst(300, 0.8, t, 0.005, 0.4, 0.5, pan, 'lowpass'); for (let i = 0; i < 6; i++) this.burst(1500 + Math.random() * 2000, 3, t + Math.random() * 0.25, 0.001, 0.08, 0.04, pan); this.tone('sine', 60, t, 0.01, 0.25, 0.6, pan, 40); break;
        case 'flee': this.burst(900, 0.7, t, 0.05, 0.06, 0.4, pan, 'bandpass', null, 2500); break;
        case 'kill': this.burst(1500, 0.8, t, 0.002, 0.05, 0.12, pan, 'bandpass'); this.tone('sine', 700 + Math.random() * 200, t, 0.002, 0.025, 0.08, pan, 1400); break;
        case 'head': this.voice('roar', 1.1, pan, 0.9); this.sfx('stone', { pan }); break;
        case 'down': this.tone('sine', 900, t, 0.02, 0.06, 0.7, pan, 250); this.voice('au', 1.3, pan, 0.5); break;
        case 'heroup': this.tone('triangle', 660, t, 0.003, 0.06, 0.1, pan); this.tone('triangle', 990, t + 0.08, 0.003, 0.06, 0.16, pan); break;
        case 'level': { const f = 659.25; [1, 1.26, 1.5, 2].forEach((m, i) => this.bell(f * m, t + i * 0.08, 0.35, pan, 0.9)); break; }
        case 'bonk': this.tone('sine', 160, t, 0.002, 0.15, 0.1, pan, 90); this.voice('au', 1.35, pan, 0.35); break;
        case 'start': this.lur(146.8, t, 0.4, 0.8, 0); this.lur(196, t + 0.5, 0.4, 0.8, 0); this.lur(220, t + 1.0, 1.0, 0.9, 0); break;
        case 'sunrise': this.fanfare(); break;
        case 'win': this.fanfare(); break;
        case 'star': this.bell(1046.5 * (o.i ? Math.pow(1.25, o.i) : 1), t, 0.5, 0, 1.2); break;
        case 'lose': [293.7, 277.2, 261.6, 220].forEach((f, i) => this.tone('sawtooth', f * 0.5, t + i * 0.34, 0.03, 0.05, i === 3 ? 1.1 : 0.3, 0, i === 3 ? f * 0.45 : null)); this.voice('hoho', 0.7, 0, 0.6); break;
        case 'warn': this.tone('square', 880, t, 0.002, 0.03, 0.05); break;
        case 'nam': this.voice('nam', 1.4, pan, 0.4); break;
        default: break;
      }
    },
    coins(t, n, pan, k) { for (let i = 0; i < n; i++) { const f = 2400 + Math.random() * 1600; this.tone('sine', f, t + i * 0.05, 0.001, 0.05 * (k || 1), 0.12, pan); this.tone('sine', f * 1.5, t + i * 0.05, 0.001, 0.02 * (k || 1), 0.08, pan); } },
    fanfare() {
      // the sun comes up: lur and bells in D major
      if (!this.ok()) return;
      const t = this.ctx.currentTime;
      this.lur(146.8, t, 0.5, 0.9, -0.2); this.lur(220, t + 0.45, 0.5, 0.9, 0.2); this.lur(293.7, t + 0.9, 1.4, 1, 0);
      [587.3, 740, 880, 1174.7].forEach((f, i) => this.bell(f, t + 0.9 + i * 0.12, 0.5, (i - 1.5) * 0.4, 1.8));
    },
    // ---------- music: «Nattvaktvalsen» ----------
    // [MIDI note (0 = rest), beats]; three beats a bar; one chord per bar; form A A B A
    SONG: (() => {
      const A = [[69, 1], [74, 1], [76, 1], [77, 1.5], [76, 0.5], [74, 1], [72, 1], [69, 1], [72, 1], [74, 2.5], [0, 0.5],
        [69, 1], [74, 1], [76, 1], [77, 1], [79, 1], [81, 1], [79, 1], [77, 0.5], [76, 0.5], [72, 1], [74, 3]];
      const B = [[77, 1], [76, 1], [74, 1], [72, 1.5], [74, 0.5], [72, 1], [70, 1], [69, 1], [67, 1], [69, 3],
        [74, 1], [72, 1], [70, 1], [69, 1], [70, 1], [72, 1], [74, 1], [76, 0.5], [77, 0.5], [73, 1], [74, 3]];
      const chA = ['Dm', 'Dm', 'C', 'Dm', 'Dm', 'F', 'C', 'Dm'], chB = ['Bb', 'F', 'Gm', 'A', 'Gm', 'F', 'A', 'Dm'];
      return { mel: [...A, ...A, ...B, ...A], ch: [...chA, ...chA, ...chB, ...chA],
        chords: { Dm: [38, 62, 65, 69], C: [36, 60, 64, 67], F: [41, 60, 65, 69], Bb: [34, 62, 65, 70], Gm: [43, 62, 67, 70], A: [45, 61, 64, 69] } };
    })(),
    music(on, level) {
      this.musicWanted = !!on; this.musicLevel = level == null ? 1 : level;
      if (!this.ctx) return;
      this.set(this.musicDuck.gain, on ? this.musicLevel : 0, 0.8);
      this.applyVolumes();
      if (on && !this.mus) this.mus = { next: this.ctx.currentTime + 0.3, i: 0, beat: 0, half: -1 };
    },
    // the lead: a soft fiddle (sawtooth, bandpassed, with a slow vibrato that comes in after the attack)
    fiddle(f, t, d, k, dest) {
      const c = this.ctx, o = c.createOscillator(), fl = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
      fl.type = 'peaking'; fl.frequency.value = 1400; fl.Q.value = 1.4; fl.gain.value = 8;
      lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.5;
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.4; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.008, t + Math.min(0.4, d * 0.6)); vib.connect(vg); vg.connect(o.frequency);
      o.connect(fl); fl.connect(lp); lp.connect(g); g.connect(dest);
      const pk = 0.045 * k;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + 0.06); g.gain.linearRampToValueAtTime(pk * 0.75, t + d * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.12);
      o.start(t); vib.start(t); o.stop(t + d + 0.15); vib.stop(t + d + 0.15);
    },
    musicTick() {
      const c = this.ctx;
      if (!this.mus) { if (this.musicWanted) this.music(true, this.musicLevel); return; }
      if (!this.musicWanted && this.musicDuck.gain.value < 0.01) { this.mus = null; return; }
      const S = this.SONG, B = 60 / 96, M = this.mus, D = this.musicDuck;
      const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
      while (M.next < c.currentTime + 0.3) {
        const t = M.next;
        if (M.i >= S.mel.length) { M.i = 0; M.beat = 0; M.half = -1; M.next = t + B * 3; continue; }
        const beatNo = Math.floor(M.beat + 1e-6);
        if (beatNo !== M.half) {
          for (let b = M.half + 1; b <= beatNo; b++) {
            const tb = t - (M.beat - b) * B, bar = Math.floor(b / 3), ch = S.chords[S.ch[bar] || 'Dm'];
            if (b % 3 === 0) {
              this.tone('triangle', hz(ch[0]), tb, 0.01, 0.1, B * 1.4, 0, null, D);
              // the drone: open fifths on D, as on a fiddle with sympathetic strings
              this.tone('sine', hz(50), tb, 0.4, 0.035, B * 3, -0.3, null, D); this.tone('sine', hz(57), tb, 0.4, 0.03, B * 3, 0.3, null, D);
            } else for (let q = 1; q < ch.length; q++) { const f = hz(ch[q] + 12); this.tone('sine', f, tb, 0.002, 0.018, B * 0.6, (q - 2) * 0.35, null, D); this.tone('sine', f * 4, tb, 0.001, 0.004, B * 0.2, (q - 2) * 0.35, null, D); }
            if (b % 3 === 0) this.burst(7000, 1, tb, 0.002, 0.01, 0.08, 0.2, 'highpass', D);
          }
          M.half = beatNo;
        }
        const [n, d] = S.mel[M.i];
        if (n) {
          const f = hz(n);
          this.fiddle(f, t, d * B * 0.95, 1, D);
          if (this.mverb) this.fiddle(f, t, d * B * 0.95, 0.35, this.mverb);
        }
        M.next = t + d * B; M.beat += d; M.i++;
      }
    },
  });
})();
