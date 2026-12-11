'use strict';
/* Audio: WebAudio synth. A sequencer whose channels sit on four layers that fade in with speed (the music
   builds as you ride faster), continuous ride sounds (snow hiss, wind in the air, rail scrape, the rumble of
   the snow slide) and stereo-panned effects. */
(function () {
  const G = window.G;
  const PANS = [-0.8, -0.45, -0.15, 0.15, 0.45, 0.8];
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

  const A = (G.audio = {
    ctx: null,
    currentSong: null,
    seq: null,
    songNodes: [],
    last: {},
    SFX_GAIN: 1.2,
    MUSIC_GAIN: 0.55,
    intensity: 0.3,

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
      comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.003; comp.release.value = 0.2;
      // a brick-wall-ish limiter after the glue compressor keeps big moments from clipping
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      comp.connect(lim); lim.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.connect(this.master);
      this.layers = [0, 1, 2, 3].map((i) => { const g = c.createGain(); g.gain.value = i === 0 ? 1 : 0; g.connect(this.musicBus); return g; });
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
        const N = 24, real = new Float32Array(N), imag = new Float32Array(N);
        for (let n = 1; n < N; n++) real[n] = ((2 * Math.sin(n * Math.PI * duty)) / (n * Math.PI)) * Math.exp(-n * 0.12);
        this.waves[name] = c.createPeriodicWave(real, imag);
      }
      // warm echo, panned slightly right; a second tap slightly left for width
      this.echo = c.createDelay(1); this.echo.delayTime.value = 0.33;
      const fb = c.createGain(); fb.gain.value = 0.32;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      let ep, ep2;
      try { ep = c.createStereoPanner(); ep.pan.value = 0.4; ep2 = c.createStereoPanner(); ep2.pan.value = -0.4; } catch (e) { ep = c.createGain(); ep2 = c.createGain(); }
      const eo = c.createGain(); eo.gain.value = 0.38;
      const echo2 = c.createDelay(1); echo2.delayTime.value = 0.21;
      this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(eo); eo.connect(ep); ep.connect(this.musicBus);
      this.echo.connect(echo2); echo2.connect(ep2); ep2.connect(this.musicBus);
      // continuous sounds
      const loop = (type, f, q, dest) => {
        const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(fl); fl.connect(g); g.connect(dest || this.sfxBus);
        src.start();
        return { src, f: fl, g };
      };
      this.hiss = loop('bandpass', 2200, 0.7, this.pans[2]);
      this.wind = loop('lowpass', 500, 0.8, this.pans[3]);
      this.scrape = loop('bandpass', 3200, 6, this.pans[2]);
      this.rumble = loop('lowpass', 110, 1.2, this.pans[0]);
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {});
      });
      this.applyVolumes();
    },

    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.sfxBus.gain.setTargetAtTime(G.settings.sfx ? this.SFX_GAIN : 0, t, 0.03);
      this.musicBus.gain.setTargetAtTime(G.settings.music ? this.MUSIC_GAIN : 0, t, 0.05);
      if (!G.settings.music && this.seq) { const s = this.currentSong; this.stopSong(); this.currentSong = s; }
      else if (G.settings.music && !this.seq && this.currentSong && !this.currentSong.once) this.playSong(this.currentSong);
    },
    ok() { return !!(this.ctx && this.ctx.state === 'running' && G.settings.sfx); },
    pan(u) {
      if (u == null) return this.pans[2 + (Math.random() < 0.5 ? 0 : 1)];
      return this.pans[G.clamp(Math.floor(u * PANS.length), 0, PANS.length - 1)];
    },
    limit(key, sec) {
      const t = this.ctx.currentTime;
      if (this.last[key] && t - this.last[key] < sec) return false;
      this.last[key] = t;
      return true;
    },

    // ride ambience, called every frame by the game: ground (0..1 speed), air (0..1), grind on/off, rumble 0..1
    ride(ground, air, grind, rumble, ice) {
      if (!this.ctx || !this.hiss) return;
      const t = this.ctx.currentTime, on = G.settings.sfx ? 1 : 0;
      this.hiss.g.gain.setTargetAtTime(on * ground * (ice ? 0.05 : 0.11), t, 0.05);
      this.hiss.f.frequency.setTargetAtTime(ice ? 4500 : 1500 + ground * 1600, t, 0.1);
      this.wind.g.gain.setTargetAtTime(on * air * 0.16, t, 0.12);
      this.wind.f.frequency.setTargetAtTime(300 + air * 900, t, 0.2);
      this.scrape.g.gain.setTargetAtTime(on * (grind ? 0.07 : 0), t, 0.03);
      this.rumble.g.gain.setTargetAtTime(on * rumble * 0.5, t, 0.3);
    },
    quiet() { this.ride(0, 0, false, 0, false); },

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
      g.gain.linearRampToValueAtTime(vol, t + (attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
      return o;
    },
    _bell(t, f, dur, vol, dest) {
      this._tone(t, 'sine', f, f, dur, vol, dest);
      this._tone(t, 'sine', f * 2.76, f * 2.76, dur * 0.45, vol * 0.35, dest);
      this._tone(t, 'sine', f * 5.4, f * 5.4, dur * 0.2, vol * 0.15, dest);
    },
    _sleigh(t, n, vol, dest) {
      for (let i = 0; i < n; i++) this._noise(t + i * 0.05 + Math.random() * 0.012, 0.07, 'bandpass', 5000 + Math.random() * 1500, 5, vol, dest);
    },

    sfx(name, u, v) {
      if (!this.ok()) return;
      const t = this.ctx.currentTime, d = this.pan(u);
      switch (name) {
        case 'jump': {
          const n = this._noise(t, 0.28, 'bandpass', 500, 1.2, 0.22, d, 0.02);
          n.f.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
          this._tone(t, 'sine', 140, 70, 0.08, 0.25, d);
          break;
        }
        case 'land': {
          const k = G.clamp(v == null ? 0.5 : v, 0.15, 1);
          this._tone(t, 'sine', 95, 45, 0.16, 0.5 * k, d);
          this._noise(t, 0.18, 'lowpass', 1400, 0.7, 0.4 * k, d);
          this._noise(t + 0.02, 0.22, 'bandpass', 2600, 1, 0.12 * k, d);
          break;
        }
        case 'touch':
          if (!this.limit('touch', 0.12)) return;
          this._noise(t, 0.08, 'lowpass', 1200, 0.7, 0.12 * G.clamp(v || 0.3, 0.1, 1), d);
          break;
        case 'perfect':
          this._bell(t, 1568, 0.5, 0.06, d); this._bell(t + 0.06, 2093, 0.6, 0.05, d);
          break;
        case 'spin':
          { const n = this._noise(t, 0.22, 'bandpass', 900, 2, 0.12, d, 0.03); n.f.frequency.exponentialRampToValueAtTime(300, t + 0.2); }
          break;
        case 'trick': {
          const n = Math.min(6, (v || 1) + 2);
          for (let i = 0; i < n; i++) this._bell(t + i * 0.055, 784 * Math.pow(2, PENTA[i] / 12), 0.35, 0.05, d);
          break;
        }
        case 'star': {
          if (!this.limit('star', 0.03)) return;
          const step = PENTA[Math.min(PENTA.length - 1, v || 0)];
          this._bell(t, 1318 * Math.pow(2, step / 12), 0.35, 0.045, d);
          break;
        }
        case 'present':
          this._sleigh(t, 6, 0.06, d); this._bell(t, 1175, 0.5, 0.06, d); this._bell(t + 0.08, 1568, 0.6, 0.05, d);
          break;
        case 'deliver':
          this._tone(t, 'sine', 120, 60, 0.18, 0.4, d);
          [784, 988, 1175, 1568].forEach((f, i) => this._bell(t + 0.08 + i * 0.07, f, 0.7, 0.05, d));
          this._sleigh(t + 0.05, 10, 0.06, d);
          break;
        case 'empty':
          this._tone(t, 'triangle', 330, 260, 0.18, 0.05, d);
          break;
        case 'grind':
          this._noise(t, 0.12, 'bandpass', 3800, 4, 0.12, d);
          this._tone(t, 'triangle', 1400, 1200, 0.08, 0.04, d);
          break;
        case 'bounce': {
          const o = this._tone(t, 'sine', 180, 520, 0.28, 0.3, d);
          const l = this.ctx.createOscillator(); l.frequency.value = 18;
          const lg = this.ctx.createGain(); lg.gain.value = 40;
          l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.3);
          this._noise(t, 0.12, 'lowpass', 1000, 0.7, 0.25, d);
          break;
        }
        case 'hop':
          this._tone(t, 'triangle', 880, 1320, 0.08, 0.05, d);
          break;
        case 'crash':
          this._tone(t, 'sine', 110, 35, 0.4, 0.6, d);
          this._noise(t, 0.6, 'lowpass', 1200, 0.7, 0.55, d);
          this._noise(t + 0.05, 0.5, 'bandpass', 3000, 1, 0.15, d);
          [523, 440, 349, 294].forEach((f, i) => this._tone(t + 0.25 + i * 0.12, 'triangle', f, f * 0.98, 0.25, 0.05, d));
          break;
        case 'avalanche':
          this._noise(t, 1.6, 'lowpass', 160, 1, 0.5, this.pans[0], 0.4);
          break;
        case 'outrun':
          [523, 659, 784, 1046].forEach((f, i) => this._bell(t + i * 0.09, f, 0.5, 0.05, d));
          break;
        case 'mission':
          [659, 784, 988, 1318, 1568].forEach((f, i) => this._bell(t + i * 0.08, f, 0.8, 0.06, this.pans[i % 2 ? 4 : 1]));
          this._sleigh(t, 12, 0.05, d);
          break;
        case 'levelup':
          [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => this._bell(t + i * 0.1, f, 0.9, 0.06, this.pans[i % 6]));
          this._sleigh(t, 18, 0.06, d);
          break;
        case 'record':
          [784, 988, 1175, 1568].forEach((f, i) => this._bell(t + i * 0.12, f, 1.0, 0.06, d));
          break;
        case 'tram':
          this._bell(t, 1245, 0.6, 0.025, this.pans[4]); this._bell(t + 0.28, 1245, 0.6, 0.025, this.pans[4]);
          break;
        case 'select':
          this._tone(t, 'sine', 880, 880, 0.08, 0.08, d); this._tone(t + 0.05, 'sine', 1320, 1320, 0.12, 0.07, d);
          break;
        case 'back':
          this._tone(t, 'sine', 880, 880, 0.08, 0.07, d); this._tone(t + 0.05, 'sine', 660, 660, 0.12, 0.06, d);
          break;
        case 'blip':
          this._tone(t, 'sine', 1046, 1046, 0.06, 0.06, d);
          break;
        case 'equip':
          this._bell(t, 1318, 0.4, 0.06, d); this._sleigh(t, 4, 0.05, d);
          break;
        default: break;
      }
    },

    // ---------- music ----------
    setIntensity(x) {
      this.intensity = x;
      if (!this.ctx || !this.layers) return;
      const t = this.ctx.currentTime;
      const l1 = G.smooth((x - 0.05) / 0.25), l2 = G.smooth((x - 0.42) / 0.22), l3 = G.smooth((x - 0.75) / 0.2);
      this.layers[1].gain.setTargetAtTime(l1, t, 0.6);
      this.layers[2].gain.setTargetAtTime(l2, t, 0.8);
      this.layers[3].gain.setTargetAtTime(l3, t, 0.5);
    },
    playSong(song) {
      if (this.fadeTimer) { clearTimeout(this.fadeTimer); this.fadeTimer = null; }
      this.currentSong = song;
      if (!this.ctx) { this.pendingSong = song; return; }
      this.stopSong(true);
      if (!G.settings.music) return;
      const st = { song, step: 0, next: this.ctx.currentTime + 0.08 };
      this.seq = st;
      this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicBus.gain.setValueAtTime(this.MUSIC_GAIN, this.ctx.currentTime);
      this.seqTimer = setInterval(() => this._schedule(), 25);
      this._schedule();
    },
    ensureSong(song) { if (this.currentSong !== song || (!this.seq && !song.once) || this.fadeTimer) this.playSong(song); },
    stopSong(keepCurrent) {
      if (this.seqTimer) clearInterval(this.seqTimer);
      this.seqTimer = null; this.seq = null;
      if (!keepCurrent) this.currentSong = null;
      if (this.ctx) { const t = this.ctx.currentTime; for (const n of this.songNodes) { try { n.stop(t + 0.05); } catch (e) { /* ignore */ } } }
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
        if (this.ctx) this.musicBus.gain.setValueAtTime(G.settings.music ? this.MUSIC_GAIN : 0, this.ctx.currentTime);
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
          if (ev.drum) this._drum(ev.drum, st.next, ev.ch.vol, ev.ch.layer || 0);
          else this._note(ev.ch, ev.f, ev.d * st.song.stepDur, st.next);
        }
        st.next += st.song.stepDur;
        st.step = (st.step + 1) % st.song.length;
        if (st.step === 0 && st.song.once) { clearInterval(this.seqTimer); this.seqTimer = null; this.seq = null; this.currentSong = null; return; }
      }
      if (this.songNodes.length > 300) this.songNodes = this.songNodes.slice(-160);
    },
    _note(ch, f, dur, t) {
      const c = this.ctx, o = c.createOscillator();
      if (this.waves[ch.wave]) o.setPeriodicWave(this.waves[ch.wave]); else o.type = ch.wave;
      o.frequency.setValueAtTime(f, t);
      if (ch.detune) o.detune.setValueAtTime(ch.detune, t);
      if (ch.vib && dur > 0.3) {
        const l = c.createOscillator(); l.frequency.value = 5;
        const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.01, t + dur);
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1);
      }
      const g = c.createGain(), v = ch.vol, at = ch.attack || 0.006;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + at);
      g.gain.setTargetAtTime(v * (ch.sustain == null ? 0.6 : ch.sustain), t + at + 0.005, ch.decay || 0.15);
      const rel = ch.release || 0.05;
      g.gain.setTargetAtTime(0.0001, t + Math.max(at + 0.02, dur - 0.02), rel);
      const dest = this.layers[ch.layer || 0];
      o.connect(g); g.connect(dest);
      if (ch.echo) g.connect(this.echo);
      o.start(t); o.stop(t + dur + rel * 5 + 0.05);
      this.songNodes.push(o);
    },
    _drum(sym, t, vol, layer) {
      const dest = this.layers[layer];
      vol = vol == null ? 1 : vol;
      if (sym === 'k') { this._tone(t, 'sine', 120, 45, 0.18, 0.5 * vol, dest); }
      else if (sym === 's') { this._noise(t, 0.16, 'bandpass', 2200, 0.6, 0.16 * vol, dest, 0.01); }
      else if (sym === 'h') this._noise(t, 0.05, 'highpass', 7500, 0.7, 0.05 * vol, dest);
      else if (sym === 'b') this._noise(t, 0.07, 'bandpass', 6000, 6, 0.06 * vol, dest);
      else if (sym === 'c') this._noise(t, 1.2, 'highpass', 6000, 0.5, 0.06 * vol, dest, 0.01);
    },
  });
})();
