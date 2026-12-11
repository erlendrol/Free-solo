'use strict';
/* Audio: WebAudio chip synth + sequencer, stereo-panned pinball sound effects. */
(function () {
  const G = window.G;
  const PANS = [-0.8, -0.45, -0.15, 0.15, 0.45, 0.8];

  const A = (G.audio = {
    ctx: null,
    currentSong: null,
    seq: null,
    songNodes: [],
    last: {},
    SFX_GAIN: 4.4,     // effects sit clearly above the music
    MUSIC_GAIN: 0.6,

    unlock() {
      if (!this.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC({ latencyHint: 'interactive' });
          this._setup();
        } catch (e) { this.ctx = null; return; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      if (this.pendingSong) { const s = this.pendingSong; this.pendingSong = null; this.playSong(s); }
    },

    _setup() {
      const c = this.ctx;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.15;
      comp.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.connect(this.master);
      this.applyVolumes();
      this.pans = PANS.map((v) => {
        let n;
        try { n = c.createStereoPanner(); n.pan.value = v; } catch (e) { n = c.createGain(); }
        n.connect(this.sfxBus);
        return n;
      });
      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.waves = {};
      for (const [name, duty] of [['p12', 0.125], ['p25', 0.25], ['p50', 0.5]]) {
        const N = 40, real = new Float32Array(N), imag = new Float32Array(N);
        for (let n = 1; n < N; n++) real[n] = (2 * Math.sin(n * Math.PI * duty)) / (n * Math.PI);
        this.waves[name] = c.createPeriodicWave(real, imag);
      }
      // tracker-style echo for lead voices, slightly widened
      this.echo = c.createDelay(1); this.echo.delayTime.value = 0.27;
      const fb = c.createGain(); fb.gain.value = 0.3;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
      let ep;
      try { ep = c.createStereoPanner(); ep.pan.value = 0.35; } catch (e) { ep = c.createGain(); }
      const eo = c.createGain(); eo.gain.value = 0.42;
      this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(eo); eo.connect(ep); ep.connect(this.musicBus);
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {});
      });
    },

    vol(lvl) { return Math.pow(G.clamp(lvl, 0, 10) / 10, 1.6); },
    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.sfxBus.gain.setTargetAtTime(this.vol(G.settings.sfx) * this.SFX_GAIN, t, 0.02);
      this.musicBus.gain.setTargetAtTime(this.vol(G.settings.music) * this.MUSIC_GAIN, t, 0.02);
      if (G.settings.music <= 0 && this.seq) { const s = this.currentSong; this.stopSong(); this.currentSong = s; }
      else if (G.settings.music > 0 && !this.seq && this.currentSong && !this.currentSong.once) this.playSong(this.currentSong);
    },
    ok() { return !!(this.ctx && this.ctx.state === 'running' && G.settings.sfx > 0); },
    // stereo bus by table x (0..256)
    pan(x) {
      if (x == null) return this.pans[2 + (Math.random() < 0.5 ? 0 : 1)];
      const i = G.clamp(Math.floor((x / 256) * PANS.length), 0, PANS.length - 1);
      return this.pans[i];
    },
    limit(key, sec) {
      const t = this.ctx.currentTime;
      if (this.last[key] && t - this.last[key] < sec) return false;
      this.last[key] = t;
      return true;
    },

    // ---------- primitives ----------
    _noise(t, dur, type, freq, q, vol, dest, attack) {
      const c = this.ctx, src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + (attack || 0.002));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(dest || this.sfxBus);
      src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
      return { src, f, g };
    },
    _tone(t, type, f0, f1, dur, vol, dest, attack) {
      const c = this.ctx, o = c.createOscillator();
      if (this.waves[type]) o.setPeriodicWave(this.waves[type]); else o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + (attack || 0.003));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
      return o;
    },
    _bell(t, f, dur, vol, dest) {
      this._tone(t, 'sine', f, f, dur, vol, dest);
      this._tone(t, 'sine', f * 2.76, f * 2.76, dur * 0.5, vol * 0.4, dest);
      this._tone(t, 'sine', f * 5.4, f * 5.4, dur * 0.25, vol * 0.2, dest);
    },
    _sleigh(t, n, vol, dest) {
      for (let i = 0; i < n; i++) this._noise(t + i * 0.055 + Math.random() * 0.01, 0.07, 'bandpass', 5200 + Math.random() * 1000, 5, vol * 0.8, dest);
    },

    // ---------- pinball sfx ----------
    sfx(name, x, v) {
      if (!this.ok()) return;
      const t = this.ctx.currentTime, d = this.pan(x);
      switch (name) {
        case 'flip':
          this._noise(t, 0.045, 'lowpass', 2200, 0.8, 0.32, d);
          this._tone(t, 'sine', 120, 45, 0.07, 0.42, d);
          this._tone(t, 'square', 70, 40, 0.03, 0.06, d);
          break;
        case 'flipUp':
          this._noise(t, 0.03, 'bandpass', 900, 1.2, 0.08, d);
          break;
        case 'bumper': {
          const p = 1 + (v || 0) * 0.12;
          this._noise(t, 0.05, 'bandpass', 1400 * p, 1.5, 0.35, d);
          this._tone(t, 'square', 240 * p, 120 * p, 0.07, 0.12, d);
          this._tone(t, 'sine', 160 * p, 60, 0.1, 0.4, d);
          this._tone(t + 0.01, 'p25', 1046 * p, 1046 * p, 0.09, 0.05, d);
          break;
        }
        case 'sling':
          this._noise(t, 0.04, 'highpass', 1500, 0.7, 0.18, d);
          this._tone(t, 'triangle', 360, 140, 0.07, 0.26, d);
          break;
        case 'lane':
          this._tone(t, 'p25', 1318, 1318, 0.05, 0.07, d);
          this._tone(t + 0.05, 'p25', 1760, 1760, 0.08, 0.07, d);
          break;
        case 'laneLit':
          this._tone(t, 'p25', 880, 880, 0.05, 0.05, d);
          break;
        case 'inlane':
          this._tone(t, 'p12', 660, 990, 0.06, 0.05, d);
          break;
        case 'outlane':
          this._tone(t, 'p50', 330, 220, 0.25, 0.08, d);
          break;
        case 'drop':
          this._tone(t, 'sine', 190, 80, 0.09, 0.45, d);
          this._noise(t, 0.06, 'lowpass', 900, 0.7, 0.25, d);
          break;
        case 'standup':
          this._noise(t, 0.025, 'bandpass', 3200, 2, 0.22, d);
          this._tone(t, 'triangle', 700, 500, 0.05, 0.16, d);
          break;
        case 'spin':
          if (!this.limit('spin', 0.025)) return;
          this._tone(t, 'square', 1900, 1700, 0.012, 0.035, d);
          break;
        case 'hit':
          if (!this.limit('hit', 0.04)) return;
          this._noise(t, 0.03, 'bandpass', 1200 + Math.random() * 600, 1.2, Math.min(0.16, (v || 100) / 2500), d);
          break;
        case 'rubber':
          if (!this.limit('rub', 0.05)) return;
          this._tone(t, 'sine', 220, 150, 0.05, Math.min(0.15, (v || 100) / 3000), d);
          break;
        case 'launch':
          this._noise(t, 0.12, 'bandpass', 1500, 1, 0.25, d);
          this._tone(t, 'triangle', 180, 520, 0.12, 0.2, d);
          this._tone(t + 0.02, 'sine', 90, 40, 0.12, 0.35, d);
          break;
        case 'pull':
          if (!this.limit('pull', 0.09)) return;
          this._tone(t, 'triangle', 200 + (v || 0) * 400, 200 + (v || 0) * 400, 0.03, 0.04, d);
          break;
        case 'rampUp': {
          const n = this._noise(t, 0.6, 'bandpass', 600, 3, 0.14, d, 0.05);
          n.f.frequency.exponentialRampToValueAtTime(2400, t + 0.5);
          break;
        }
        case 'jump':
          this._noise(t, 0.5, 'highpass', 3000, 0.5, 0.12, d, 0.05);
          this._tone(t, 'p25', 523, 1046, 0.3, 0.07, d);
          break;
        case 'wire': {
          const n = this._noise(t, 1.1, 'bandpass', 2600, 8, 0.16, d, 0.02);
          const lfo = this.ctx.createOscillator(); lfo.frequency.value = 22;
          const lg = this.ctx.createGain(); lg.gain.value = 600;
          lfo.connect(lg); lg.connect(n.f.frequency); lfo.start(t); lfo.stop(t + 1.2);
          break;
        }
        case 'saucer':
          this._tone(t, 'sine', 90, 40, 0.18, 0.5, d);
          this._noise(t, 0.1, 'lowpass', 500, 0.7, 0.3, d);
          break;
        case 'eject':
          this._noise(t, 0.06, 'lowpass', 1800, 0.7, 0.35, d);
          this._tone(t, 'sine', 140, 60, 0.1, 0.45, d);
          break;
        case 'kickback':
          this._tone(t, 'sine', 110, 40, 0.18, 0.55, d);
          this._noise(t, 0.1, 'lowpass', 1400, 0.7, 0.4, d);
          this._tone(t + 0.05, 'triangle', 300, 900, 0.2, 0.08, d);
          break;
        case 'nudge':
          this._tone(t, 'sine', 70, 35, 0.15, 0.5, d);
          this._noise(t, 0.08, 'lowpass', 400, 0.7, 0.25, d);
          break;
        case 'warn':
          this._tone(t, 'square', 110, 110, 0.3, 0.12, d);
          this._tone(t, 'square', 116, 116, 0.3, 0.1, d);
          break;
        case 'tilt':
          this._tone(t, 'square', 82, 70, 1.2, 0.16, d);
          this._tone(t, 'square', 87, 74, 1.2, 0.12, d);
          break;
        case 'drain': {
          this._tone(t, 'p50', 392, 196, 0.5, 0.08, d, 0.01);
          break;
        }
        case 'bells':
          this._sleigh(t, 8, 0.12, d);
          break;
        case 'present':
          this._bell(t, 1568, 0.6, 0.1, d); this._bell(t + 0.12, 2093, 0.8, 0.09, d); this._sleigh(t, 5, 0.1, d);
          break;
        case 'letter':
          [784, 988, 1175, 1568].forEach((f, i) => this._bell(t + i * 0.06, f, 0.4, 0.06, d));
          break;
        case 'skill':
          [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this._tone(t + i * 0.05, 'p25', f, f, 0.1, 0.08, d));
          break;
        case 'save':
          [784, 1046, 1318].forEach((f, i) => this._tone(t + i * 0.07, 'p25', f, f, 0.12, 0.08, d));
          break;
        case 'tick':
          this._tone(t, 'p25', 1760 + (v || 0) * 40, 1760 + (v || 0) * 40, 0.03, 0.05, d);
          break;
        case 'select':
          this._tone(t, 'p25', 660, 660, 0.05, 0.07, d); this._tone(t + 0.05, 'p25', 990, 990, 0.08, 0.07, d);
          break;
        case 'back':
          this._tone(t, 'p25', 660, 660, 0.05, 0.06, d); this._tone(t + 0.05, 'p25', 440, 440, 0.08, 0.06, d);
          break;
        case 'blip':
          this._tone(t, 'p25', 880, 880, 0.04, 0.06, d);
          break;
        case 'bell': {
          const f = [1318, 1568, 1760][v || 0] || 1318;
          this._bell(t, f, 0.5, 0.07, d);
          break;
        }
        case 'boost': {
          const n = this._noise(t, 0.35, 'bandpass', 900, 2, 0.16, d, 0.02);
          n.f.frequency.exponentialRampToValueAtTime(4200, t + 0.3);
          this._sleigh(t + 0.05, 4, 0.08, d);
          break;
        }
        case 'bridge':
          [659, 880, 1046].forEach((f, i) => this._tone(t + i * 0.07, 'p25', f, f, 0.12, 0.07, d));
          this._noise(t, 0.3, 'lowpass', 700, 0.7, 0.12, d);
          break;
        case 'vuk':
          this._tone(t, 'sine', 70, 140, 0.12, 0.5, d);
          this._noise(t, 0.08, 'lowpass', 1600, 0.7, 0.35, d);
          break;
        case 'lock':
          this._tone(t, 'sine', 80, 40, 0.25, 0.5, d);
          [392, 523, 659, 784].forEach((f, i) => this._bell(t + 0.1 + i * 0.09, f * 2, 0.6, 0.05, d));
          break;
        case 'captive':
          this._tone(t, 'sine', 520, 300, 0.05, 0.12, d);
          this._noise(t, 0.03, 'bandpass', 2500, 2, 0.15, d);
          break;
        case 'snowball':
          this._noise(t, 0.25, 'lowpass', 600, 0.8, 0.3, d, 0.01);
          this._bell(t + 0.05, 2093, 0.35, 0.05, d);
          break;
        case 'toy':
          this._sleigh(t, 5, 0.12, d);
          this._tone(t, 'triangle', 600, 400, 0.06, 0.1, d);
          break;
        case 'tramBell':
          // the tram's ding-ding
          this._bell(t, 1175, 0.35, 0.08, d); this._bell(t + 0.16, 1175, 0.45, 0.08, d);
          break;
        case 'helix': {
          const n = this._noise(t, 0.4, 'bandpass', 1400, 3, 0.07, d, 0.05);
          n.f.frequency.exponentialRampToValueAtTime(700, t + 0.4);
          break;
        }
        case 'reindeer':
          this._tone(t, 'triangle', [523, 659, 784][v || 0] || 523, 0, 0.12, 0.09, d);
          this._noise(t, 0.04, 'bandpass', 2000, 2, 0.16, d);
          this._sleigh(t + 0.02, 3, 0.08, d);
          break;
        case 'sleighBells':
          this._sleigh(t, 12, 0.13, d);
          [1568, 1760, 2093].forEach((f, i) => this._bell(t + 0.06 + i * 0.08, f, 0.4, 0.04, d));
          break;
        case 'combo': {
          const n = Math.min(6, v || 2);
          for (let i = 0; i < n; i++) this._tone(t + i * 0.045, 'p25', 784 * Math.pow(1.122, i), 784 * Math.pow(1.122, i), 0.07, 0.06, d);
          break;
        }
        case 'modeStart':
          [523, 659, 784, 1046].forEach((f, i) => this._tone(t + i * 0.1, 'p50', f, f, 0.14, 0.06, d));
          this._sleigh(t, 10, 0.1, d);
          break;
        case 'mb': {
          for (let i = 0; i < 6; i++) this._tone(t + i * 0.12, 'square', 440 + (i % 2) * 220, 440 + (i % 2) * 220, 0.11, 0.07, this.pans[i % 2 ? 4 : 1]);
          this._sleigh(t, 14, 0.12, d);
          break;
        }
        default: break;
      }
    },

    // ---------- music ----------
    playSong(song) {
      if (this.fadeTimer) { clearTimeout(this.fadeTimer); this.fadeTimer = null; }
      this.currentSong = song;
      if (!this.ctx) { this.pendingSong = song; return; }
      this.stopSong(true);
      if (G.settings.music <= 0) return;
      const st = { song, step: 0, next: this.ctx.currentTime + 0.08 };
      this.seq = st;
      this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicBus.gain.setValueAtTime(this.vol(G.settings.music) * this.MUSIC_GAIN, this.ctx.currentTime);
      this.seqTimer = setInterval(() => this._schedule(), 25);
      this._schedule();
    },
    ensureSong(song) { if (this.currentSong !== song || (!this.seq && !song.once) || this.fadeTimer) this.playSong(song); },
    // play a one-shot jingle, then continue with `then`
    jingle(song, then) {
      this.playSong(song);
      if (then) this.afterJingle = then;
    },
    stopSong(keepCurrent) {
      if (this.seqTimer) clearInterval(this.seqTimer);
      this.seqTimer = null; this.seq = null;
      if (!keepCurrent) { this.currentSong = null; this.afterJingle = null; }
      if (this.ctx) { const t = this.ctx.currentTime; for (const n of this.songNodes) { try { n.stop(t + 0.02); } catch (e) { /* ignore */ } } }
      this.songNodes = [];
    },
    fadeOutSong(sec) {
      sec = sec || 1;
      if (!this.ctx || !this.seq) { this.currentSong = null; return; }
      const fading = this.seq;
      this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, sec / 3);
      if (this.fadeTimer) clearTimeout(this.fadeTimer);
      this.fadeTimer = setTimeout(() => {
        this.fadeTimer = null;
        if (this.seq === fading) this.stopSong();
        if (this.ctx) this.musicBus.gain.setValueAtTime(this.vol(G.settings.music) * this.MUSIC_GAIN, this.ctx.currentTime);
      }, sec * 1000);
    },
    _schedule() {
      const st = this.seq;
      if (!st || !this.ctx) return;
      const c = this.ctx;
      if (c.state !== 'running') { st.next = c.currentTime + 0.1; return; }
      if (st.next < c.currentTime - 0.2) st.next = c.currentTime + 0.05;
      while (st.next < c.currentTime + 0.15) {
        for (const ev of st.song.events[st.step]) {
          if (ev.drum) this._drum(ev.drum, st.next, ev.ch.vol);
          else this._note(ev.ch, ev.f, ev.d * st.song.stepDur, st.next);
        }
        st.next += st.song.stepDur;
        st.step = (st.step + 1) % st.song.length;
        if (st.step === 0 && st.song.once) {
          clearInterval(this.seqTimer); this.seqTimer = null; this.seq = null;
          const then = this.afterJingle; this.afterJingle = null;
          if (then) { setTimeout(() => { if (!this.seq) this.playSong(then); }, Math.max(0, (st.next - c.currentTime) * 1000)); }
          else this.currentSong = null;
          return;
        }
      }
      if (this.songNodes.length > 240) this.songNodes = this.songNodes.slice(-140);
    },
    _note(ch, f, dur, t) {
      const c = this.ctx, o = c.createOscillator();
      if (this.waves[ch.wave]) o.setPeriodicWave(this.waves[ch.wave]); else o.type = ch.wave;
      o.frequency.setValueAtTime(f, t);
      if (ch.vib && dur > 0.25) {
        const l = c.createOscillator(); l.frequency.value = 5.5;
        const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + dur);
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
      }
      const g = c.createGain(), v = ch.vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.004);
      g.gain.setTargetAtTime(v * (ch.sustain == null ? 0.6 : ch.sustain), t + 0.01, ch.decay || 0.12);
      g.gain.setTargetAtTime(0.0001, t + Math.max(0.02, dur - 0.02), 0.012);
      o.connect(g); g.connect(this.musicBus);
      if (ch.echo) g.connect(this.echo);
      o.start(t); o.stop(t + dur + 0.08);
      this.songNodes.push(o);
    },
    _drum(sym, t, vol) {
      const dest = this.musicBus;
      vol = vol == null ? 1 : vol;
      if (sym === 'k') { this._tone(t, 'sine', 150, 42, 0.16, 0.55 * vol, dest); this._noise(t, 0.02, 'lowpass', 3000, 0.5, 0.15 * vol, dest); }
      else if (sym === 's') { this._noise(t, 0.14, 'bandpass', 1900, 0.7, 0.3 * vol, dest); this._tone(t, 'triangle', 200, 140, 0.07, 0.16 * vol, dest); }
      else if (sym === 'h') this._noise(t, 0.035, 'highpass', 7000, 0.7, 0.08 * vol, dest);
      else if (sym === 'o') this._noise(t, 0.2, 'highpass', 7000, 0.7, 0.1 * vol, dest);
      else if (sym === 'b') this._noise(t, 0.06, 'bandpass', 6000, 6, 0.08 * vol, dest);
      else if (sym === 'c') this._noise(t, 0.9, 'highpass', 5000, 0.5, 0.16 * vol, dest, 0.003);
    },
  });
})();
