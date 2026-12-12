'use strict';
/* Audio: WebAudio synth. Music sequencer with layers and a brass/strings voice, a living crowd (murmur that
   swells, cheers, applause, cowbells), continuous event sounds (wind in flight, ice hiss, snow hiss) and
   stereo-panned effects (skate scrapes per foot, ski strides, rifle shots with an echo, the clang of a hit
   target, the heartbeat at the range, the starter's pistol, gate poles). Compressor + limiter. */
(function () {
  const G = window.G;
  const PANS = [-0.85, -0.5, -0.18, 0.18, 0.5, 0.85];

  const A = (G.audio = {
    ctx: null, currentSong: null, seq: null, songNodes: [], last: {},
    SFX_GAIN: 1.15, MUSIC_GAIN: 0.5,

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
    // also used by the offline test (OfflineAudioContext)
    _setup() {
      const c = this.ctx;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.003; comp.release.value = 0.2;
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      comp.connect(lim); lim.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(comp);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.connect(this.master);
      this.crowdBus = c.createGain(); this.crowdBus.connect(this.sfxBus);
      this.layers = [0, 1, 2, 3].map((i) => { const g = c.createGain(); g.gain.value = i === 0 ? 1 : 0; g.connect(this.musicBus); return g; });
      this.pans = PANS.map((v) => this._panner(v, this.sfxBus));
      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      // a short stereo room for the rifle and the starter's pistol (decaying noise impulse)
      try {
        const rl = Math.floor(c.sampleRate * 1.6), ir = c.createBuffer(2, rl, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < rl; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.2) * (i < c.sampleRate * 0.01 ? 0.2 : 1); }
        this.room = c.createConvolver(); this.room.buffer = ir;
        const rg = c.createGain(); rg.gain.value = 0.32; this.room.connect(rg); rg.connect(this.sfxBus);
      } catch (e) { this.room = null; }
      this.waves = {};
      for (const [name, duty] of [['p12', 0.125], ['p25', 0.25], ['p50', 0.5]]) {
        const N = 24, real = new Float32Array(N), imag = new Float32Array(N);
        for (let n = 1; n < N; n++) real[n] = ((2 * Math.sin(n * Math.PI * duty)) / (n * Math.PI)) * Math.exp(-n * 0.12);
        this.waves[name] = c.createPeriodicWave(real, imag);
      }
      {
        // a soft "brass" spectrum (odd and even harmonics falling off)
        const N = 20, real = new Float32Array(N), imag = new Float32Array(N);
        for (let n = 1; n < N; n++) imag[n] = Math.pow(n, -1.15) * (n % 2 ? 1 : 0.7);
        this.waves.brass = c.createPeriodicWave(real, imag);
      }
      // echo for the music
      this.echo = c.createDelay(1); this.echo.delayTime.value = 0.36;
      const fb = c.createGain(); fb.gain.value = 0.3;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      const eo = c.createGain(); eo.gain.value = 0.34;
      const ep = this._panner(0.35, this.musicBus), echo2 = c.createDelay(1); echo2.delayTime.value = 0.23;
      const ep2 = this._panner(-0.35, this.musicBus);
      this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(eo); eo.connect(ep);
      this.echo.connect(echo2); echo2.connect(ep2);
      // continuous sounds
      const loop = (type, f, q, dest) => {
        const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(fl); fl.connect(g); g.connect(dest || this.sfxBus);
        src.start(0, Math.random() * 1.5);
        return { src, f: fl, g };
      };
      this.wind = loop('lowpass', 500, 0.8, this.pans[3]);
      this.whistle = loop('bandpass', 1400, 9, this.pans[2]);
      this.hiss = loop('bandpass', 3600, 0.9, this.pans[2]);
      this.snow = loop('bandpass', 1800, 0.7, this.pans[3]);
      // the crowd: two murmur bands (left/right) that breathe, plus a cheer band that swells on events
      this.crowdL = loop('bandpass', 520, 0.9, this._panner(-0.6, this.crowdBus));
      this.crowdR = loop('bandpass', 610, 0.9, this._panner(0.6, this.crowdBus));
      this.cheerL = loop('bandpass', 1300, 0.6, this._panner(-0.45, this.crowdBus));
      this.cheerR = loop('bandpass', 1500, 0.6, this._panner(0.45, this.crowdBus));
      this.crowdLevel = 0; this.cheerLevel = 0;
      if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => {
        if (!this.ctx || !this.ctx.suspend) return;
        if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {});
      });
      this.applyVolumes();
    },
    _panner(v, dest) {
      let n;
      try { n = this.ctx.createStereoPanner(); n.pan.value = v; } catch (e) { n = this.ctx.createGain(); }
      n.connect(dest);
      return n;
    },
    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.sfxBus.gain.setTargetAtTime(G.settings.sfx ? this.SFX_GAIN : 0, t, 0.03);
      this.crowdBus.gain.setTargetAtTime(G.settings.crowd === false ? 0 : 1, t, 0.05);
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

    // ---------- continuous sounds, called every frame by the event scenes ----------
    // o: { wind 0..1, whistle 0..1, ice 0..1, snow 0..1 }
    amb(o) {
      if (!this.ctx || !this.wind) return;
      o = o || {};
      const t = this.ctx.currentTime, on = G.settings.sfx ? 1 : 0;
      const w = o.wind || 0, wh = o.whistle || 0, ice = o.ice || 0, sn = o.snow || 0;
      this.wind.g.gain.setTargetAtTime(on * w * 0.22, t, 0.12);
      this.wind.f.frequency.setTargetAtTime(250 + w * 1100, t, 0.2);
      this.whistle.g.gain.setTargetAtTime(on * wh * 0.05, t, 0.08);
      this.whistle.f.frequency.setTargetAtTime(900 + wh * 900, t, 0.15);
      this.hiss.g.gain.setTargetAtTime(on * ice * 0.05, t, 0.06);
      this.snow.g.gain.setTargetAtTime(on * sn * 0.09, t, 0.06);
      this.snow.f.frequency.setTargetAtTime(1200 + sn * 1500, t, 0.1);
    },
    quiet() { this.amb({}); },
    // the crowd: base murmur level (0..1); cheer() adds swells
    crowd(level) {
      if (!this.ctx || !this.crowdL) return;
      this.crowdLevel = level;
      const t = this.ctx.currentTime;
      const wob = 0.8 + 0.2 * Math.sin(t * 0.7) * Math.sin(t * 0.31);
      this.crowdL.g.gain.setTargetAtTime(level * 0.11 * wob, t, 0.4);
      this.crowdR.g.gain.setTargetAtTime(level * 0.11 * (1.8 - wob), t, 0.4);
    },
    // a swell of cheering (k 0..1); long = a big roar with applause and cowbells
    cheer(k, long) {
      if (!this.ok() || !this.crowdL) return;
      const t = this.ctx.currentTime, dur = long ? 3.2 : 1.6;
      for (const ch of [this.cheerL, this.cheerR]) {
        const g = ch.g.gain;
        g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t);
        g.linearRampToValueAtTime(0.16 * k, t + 0.25);
        g.setTargetAtTime(0.0001, t + dur * 0.5, dur * 0.3);
        ch.f.frequency.setTargetAtTime(1100 + k * 700, t, 0.2);
      }
      if (long || k > 0.6) this.applause(dur * 0.9, k);
      if (k > 0.5) this.cowbells(long ? 14 : 6, k);
    },
    applause(dur, k) {
      if (!this.ok()) return;
      const t = this.ctx.currentTime, n = Math.floor(dur * 55 * (0.5 + k));
      for (let i = 0; i < n; i++) {
        const tt = t + Math.random() * dur, fall = 1 - (tt - t) / dur;
        this._noise(tt, 0.025, 'bandpass', 1800 + Math.random() * 2200, 1.2, 0.05 * k * (0.4 + 0.6 * fall), this.pans[Math.floor(Math.random() * 6)], 0.001);
      }
    },
    cowbells(n, k) {
      if (!this.ok()) return;
      const t = this.ctx.currentTime;
      for (let i = 0; i < n; i++) {
        const tt = t + Math.random() * 1.8, f = 520 + Math.random() * 260, d = this.pans[Math.floor(Math.random() * 6)];
        this._tone(tt, 'square', f, f, 0.12, 0.012 * k, d);
        this._tone(tt, 'triangle', f * 2.4, f * 2.4, 0.18, 0.02 * k, d);
      }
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
      g.gain.linearRampToValueAtTime(vol, t + (attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
      return { o, g };
    },
    _bell(t, f, dur, vol, dest) {
      this._tone(t, 'sine', f, f, dur, vol, dest);
      this._tone(t, 'sine', f * 2.76, f * 2.76, dur * 0.45, vol * 0.35, dest);
      this._tone(t, 'sine', f * 5.4, f * 5.4, dur * 0.2, vol * 0.15, dest);
    },
    _shot(t, d, big) {
      // a sharp crack, a low thump and the room
      const n = this._noise(t, big ? 0.09 : 0.06, 'highpass', 900, 0.7, big ? 0.5 : 0.42, d, 0.002);
      this._tone(t, 'sine', 160, 50, 0.12, 0.38, d, 0.003);
      if (this.room) n.g.connect(this.room);
    },

    sfx(name, u, v) {
      if (!this.ok()) return;
      const t = this.ctx.currentTime, d = this.pan(u);
      switch (name) {
        case 'select': this._tone(t, 'sine', 880, 880, 0.08, 0.08, d); this._tone(t + 0.05, 'sine', 1320, 1320, 0.12, 0.07, d); break;
        case 'back': this._tone(t, 'sine', 880, 880, 0.08, 0.07, d); this._tone(t + 0.05, 'sine', 660, 660, 0.12, 0.06, d); break;
        case 'blip': this._tone(t, 'sine', 1046, 1046, 0.06, 0.06, d); break;
        case 'tick': this._tone(t, 'triangle', 1500, 1500, 0.04, 0.05, d); break;
        case 'beep': this._tone(t, 'sine', v ? 1320 : 880, v ? 1320 : 880, v ? 0.45 : 0.18, 0.12, d); break;
        // ---- skating / skiing ----
        case 'skate': {
          // a carving scrape: noise that sweeps down, louder for a good push
          const k = G.clamp(v == null ? 0.7 : v, 0.2, 1);
          const n = this._noise(t, 0.22, 'bandpass', 5200, 2.2, 0.12 * k, d, 0.01);
          n.f.frequency.exponentialRampToValueAtTime(2400, t + 0.2);
          this._noise(t, 0.05, 'highpass', 6000, 0.7, 0.05 * k, d);
          break;
        }
        case 'slip': this._noise(t, 0.3, 'bandpass', 3000, 3, 0.12, d, 0.01); this._tone(t, 'triangle', 220, 140, 0.2, 0.08, d); break;
        case 'stride': {
          const k = G.clamp(v == null ? 0.7 : v, 0.2, 1);
          const n = this._noise(t, 0.16, 'bandpass', 1500, 1.2, 0.13 * k, d, 0.015);
          n.f.frequency.exponentialRampToValueAtTime(900, t + 0.15);
          this._noise(t + 0.03, 0.05, 'highpass', 4000, 0.8, 0.03 * k, this.pans[3]);   // pole plant
          break;
        }
        case 'gun': this._shot(t, this.pans[1], true); break;
        case 'false': this._shot(t, this.pans[1], true); this._shot(t + 0.25, this.pans[1], true); break;
        case 'rifle': this._shot(t, this.pans[3], false); this._noise(t + 0.18, 0.06, 'bandpass', 2600, 4, 0.06, this.pans[3]); break;
        case 'hit':
          // the plate snaps over: a metallic clink
          this._tone(t + 0.07, 'triangle', 2350, 2300, 0.14, 0.06, this.pans[4]);
          this._tone(t + 0.07, 'sine', 3720, 3700, 0.1, 0.04, this.pans[4]);
          this._noise(t + 0.07, 0.04, 'highpass', 5000, 0.8, 0.05, this.pans[4]);
          break;
        case 'miss': this._noise(t + 0.09, 0.12, 'lowpass', 600, 0.8, 0.1, this.pans[4]); break;
        case 'heart': {
          const k = G.clamp(v == null ? 0.5 : v, 0.1, 1);
          this._tone(t, 'sine', 62, 45, 0.12, 0.35 * k, this.pans[2]);
          this._tone(t + 0.16, 'sine', 55, 42, 0.1, 0.22 * k, this.pans[2]);
          break;
        }
        case 'breath': { const n = this._noise(t, 0.6, 'bandpass', 700, 0.8, 0.05, this.pans[2], 0.2); n.f.frequency.linearRampToValueAtTime(450, t + 0.6); break; }
        case 'reload': this._noise(t, 0.03, 'highpass', 3000, 1, 0.08, this.pans[3]); this._noise(t + 0.09, 0.04, 'bandpass', 2000, 2, 0.07, this.pans[3]); break;
        // ---- ski jump ----
        case 'takeoff': {
          const k = G.clamp(v == null ? 0.6 : v, 0.2, 1);
          const n = this._noise(t, 0.45, 'bandpass', 600, 1, 0.28 * k, d, 0.02); n.f.frequency.exponentialRampToValueAtTime(2200, t + 0.4);
          this._tone(t, 'sine', 120, 60, 0.1, 0.3 * k, d);
          break;
        }
        case 'land': {
          const k = G.clamp(v == null ? 0.6 : v, 0.2, 1);
          this._tone(t, 'sine', 90, 40, 0.2, 0.55 * k, d);
          this._noise(t, 0.35, 'lowpass', 1500, 0.7, 0.45 * k, d);
          this._noise(t + 0.03, 0.5, 'bandpass', 2600, 1, 0.12 * k, d);
          break;
        }
        case 'crash': this._tone(t, 'sine', 110, 35, 0.45, 0.6, d); this._noise(t, 0.8, 'lowpass', 1100, 0.7, 0.5, d); this._noise(t + 0.06, 0.6, 'bandpass', 3000, 1, 0.15, d); break;
        case 'gust': { const n = this._noise(t, 0.9, 'bandpass', 500, 1.5, 0.12 * (v || 0.6), d, 0.25); n.f.frequency.exponentialRampToValueAtTime(1500, t + 0.6); break; }
        // ---- slalom ----
        case 'pole': this._tone(t, 'triangle', 300, 180, 0.12, 0.18, d); this._noise(t, 0.08, 'bandpass', 1500, 2, 0.2, d); break;
        case 'gate': this._tone(t, 'sine', 1568, 1568, 0.12, 0.03, d); break;
        case 'missgate': this._tone(t, 'triangle', 330, 220, 0.3, 0.08, d); this._tone(t + 0.12, 'triangle', 262, 180, 0.35, 0.07, d); break;
        case 'fence': this._noise(t, 0.35, 'lowpass', 900, 0.7, 0.4, d); this._tone(t, 'sine', 100, 50, 0.2, 0.3, d); break;
        case 'carve': { if (!this.limit('carve', 0.2)) return; const n = this._noise(t, 0.3, 'bandpass', 2400, 1.3, 0.1 * (v || 0.5), d, 0.04); n.f.frequency.exponentialRampToValueAtTime(1300, t + 0.28); break; }
        // ---- results ----
        case 'medal': [784, 988, 1175, 1568].forEach((f, i) => this._bell(t + i * 0.09, f, 0.9, 0.06, this.pans[i % 6])); break;
        case 'record': [1046, 1318, 1568, 2093, 1568, 2093].forEach((f, i) => this._bell(t + i * 0.1, f, 0.9, 0.06, this.pans[(i * 2) % 6])); break;
        case 'firework': {
          this._noise(t, 0.5, 'lowpass', 300, 0.8, 0.18, d, 0.005);
          for (let i = 0; i < 10; i++) this._noise(t + 0.15 + Math.random() * 0.5, 0.03, 'highpass', 4000, 0.8, 0.03, d);
          break;
        }
        default: break;
      }
    },

    // ---------- music ----------
    setIntensity(x) {
      if (!this.ctx || !this.layers) return;
      const t = this.ctx.currentTime;
      this.layers[1].gain.setTargetAtTime(G.smooth((x - 0.05) / 0.25), t, 0.6);
      this.layers[2].gain.setTargetAtTime(G.smooth((x - 0.42) / 0.22), t, 0.8);
      this.layers[3].gain.setTargetAtTime(G.smooth((x - 0.75) / 0.2), t, 0.5);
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
    _schedule(until) {
      const st = this.seq;
      if (!st || !this.ctx) return;
      const c = this.ctx;
      if (c.state !== 'running' && until == null) { st.next = c.currentTime + 0.1; return; }
      if (st.next < c.currentTime - 0.2) st.next = c.currentTime + 0.05;
      const end = until == null ? c.currentTime + 0.15 : until;
      while (st.next < end) {
        for (const ev of st.song.events[st.step]) {
          if (ev.drum) this._drum(ev.drum, st.next, ev.ch.vol, ev.ch.layer || 0);
          else this._note(ev.ch, ev.f, ev.d * st.song.stepDur, st.next);
        }
        st.next += st.song.stepDur;
        st.step = (st.step + 1) % st.song.length;
        if (st.step === 0 && st.song.once) { if (this.seqTimer) clearInterval(this.seqTimer); this.seqTimer = null; this.seq = null; this.currentSong = null; return; }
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
        const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.008, t + dur);
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1);
      }
      const g = c.createGain(), v = ch.vol, at = ch.attack || 0.006;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + at);
      g.gain.setTargetAtTime(v * (ch.sustain == null ? 0.6 : ch.sustain), t + at + 0.005, ch.decay || 0.15);
      const rel = ch.release || 0.05;
      g.gain.setTargetAtTime(0.0001, t + Math.max(at + 0.02, dur - 0.02), rel);
      let out = g;
      if (ch.lp) {
        // a filter that opens with the attack (brass / strings)
        const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 0.8;
        fl.frequency.setValueAtTime(ch.lp * 0.35, t); fl.frequency.linearRampToValueAtTime(ch.lp, t + at + 0.04);
        fl.frequency.setTargetAtTime(ch.lp * 0.6, t + at + 0.06, 0.3);
        g.connect(fl); out = fl;
      }
      const dest = ch.pan != null ? (this._chPan || (this._chPan = {}))[ch.pan] || ((this._chPan[ch.pan] = this._panner(ch.pan, this.layers[ch.layer || 0]))) : this.layers[ch.layer || 0];
      o.connect(g); out.connect(dest);
      if (ch.echo) out.connect(this.echo);
      o.start(t); o.stop(t + dur + rel * 5 + 0.05);
      this.songNodes.push(o);
    },
    _drum(sym, t, vol, layer) {
      const dest = this.layers[layer];
      vol = vol == null ? 1 : vol;
      if (sym === 'k') this._tone(t, 'sine', 120, 45, 0.18, 0.5 * vol, dest);
      else if (sym === 's') this._noise(t, 0.16, 'bandpass', 2200, 0.6, 0.16 * vol, dest, 0.01);
      else if (sym === 'h') this._noise(t, 0.05, 'highpass', 7500, 0.7, 0.05 * vol, dest);
      else if (sym === 'b') this._noise(t, 0.07, 'bandpass', 6000, 6, 0.06 * vol, dest);
      else if (sym === 'c') this._noise(t, 1.2, 'highpass', 6000, 0.5, 0.06 * vol, dest, 0.01);
      else if (sym === 't') { this._tone(t, 'sine', 98, 70, 0.4, 0.4 * vol, dest); this._noise(t, 0.2, 'lowpass', 400, 0.7, 0.12 * vol, dest); }   // timpani
      else if (sym === 'r') { for (let i = 0; i < 8; i++) this._tone(t + i * 0.035, 'sine', 98, 80, 0.12, 0.12 * vol * (0.5 + i / 16), dest); }  // timpani roll
      else if (sym === 'g') { this._tone(t, 'triangle', 1318, 1318, 0.6, 0.05 * vol, dest); this._tone(t, 'sine', 2637, 2637, 0.3, 0.03 * vol, dest); }  // glockenspiel
    },
  });
})();
