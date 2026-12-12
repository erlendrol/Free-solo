'use strict';
/* The radio's three tunes (all original): FJELLOVERGANG (a sunny driving tune), SNØ PÅ PANSERET (a cosy
   Christmas swing) and NATTMIL (synthwave for the long night). Written as note strings + chord charts,
   compiled to 16th-note step events for the sequencer in audio.js. */
(function () {
  const G = window.G;
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midiOf = (n) => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); if (!m) throw new Error('bad note ' + n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
  const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const nameOf = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  // chords: root midi (bass octave) + intervals
  const CH = {
    D: [38, [0, 4, 7]], Bm: [35, [0, 3, 7]], G: [43, [0, 4, 7]], A: [45, [0, 4, 7]], 'F#m': [42, [0, 3, 7]], Em: [40, [0, 3, 7]], A7: [45, [0, 4, 7, 10]],
    Am: [45, [0, 3, 7]], D7: [38, [0, 4, 7, 10]], E7: [40, [0, 4, 7, 10]], C: [36, [0, 4, 7]], Cm: [36, [0, 3, 7]], F: [41, [0, 4, 7]], E: [40, [0, 4, 7]], Gmaj7: [43, [0, 4, 7, 11]], Fmaj7: [41, [0, 4, 7, 11]],
  };
  function compile(def) {
    const bs = 16, length = def.bars * bs;
    const events = Array.from({ length }, () => []);
    for (const ch of def.channels) {
      if (ch.drums) {
        const pat = ch.drums.replace(/\s+/g, '');
        for (let i = 0; i < length; i++) { const s = pat[i % pat.length]; if (s !== '.') events[i].push({ ch, drum: s }); }
        continue;
      }
      let pos = 0;
      for (const tok of ch.seq.trim().split(/\s+/)) {
        const [n, ds] = tok.split(':');
        const d = parseInt(ds || '1', 10);
        if (n !== 'r' && pos < length) for (const nn of n.split('+')) events[pos].push({ ch, f: freq(midiOf(nn) + (ch.tr || 0)), d: Math.max(1, d - (ch.gap || 0)) });
        pos += d;
      }
    }
    return { events, length, stepDur: 60 / def.bpm / 4, name: def.name };
  }
  // generated parts from a chord chart (one chord per bar, or "X Y" for two per bar)
  const split = (chart) => { const out = []; for (const c of chart) { const ps = c.split(' '); for (const p of ps) out.push([p, 16 / ps.length]); } return out; };
  function bass(chart, style, oct) {
    const t = [];
    for (const [c, len] of split(chart)) {
      const r = CH[c][0] + (oct || 0), R = nameOf(r), O = nameOf(r + 12), V = nameOf(r + 7);
      if (style === 'funk') {          // syncopated octaves
        if (len === 16) t.push(R + ':3', O + ':3', R + ':2', O + ':2', R + ':1', O + ':2', V + ':3');
        else t.push(R + ':3', O + ':3', R + ':2');
      } else if (style === 'walk') {  // walking quarters
        const third = nameOf(r + CH[c][1][1]);
        if (len === 16) t.push(R + ':4', third + ':4', V + ':4', nameOf(r + (CH[c][1][3] || 12) - (CH[c][1][3] ? 0 : 1)) + ':4');
        else t.push(R + ':4', V + ':4');
      } else if (style === 'pulse') {   // driving 8ths with an octave pop
        for (let s = 0; s < len; s += 2) t.push((s % 8 === 6 ? O : R) + ':2');
      } else t.push(R + ':' + (len - 2), V + ':2');
    }
    return t.join(' ');
  }
  function pad(chart, oct) {
    return split(chart).map(([c, len]) => { const [r, iv] = CH[c]; return iv.slice(0, 4).map((i) => nameOf(r + oct + i)).join('+') + ':' + len; }).join(' ');
  }
  function arp(chart, oct, rate, pattern) {
    const t = [];
    pattern = pattern || [0, 1, 2, 3, 2, 1];
    for (const [c, len] of split(chart)) {
      const [r, iv] = CH[c];
      const ns = [r + oct + iv[0], r + oct + iv[1], r + oct + iv[2], r + oct + 12 + iv[0], r + oct + 12 + iv[1]];
      for (let s = 0, k = 0; s < len; s += rate, k++) t.push(nameOf(ns[pattern[k % pattern.length]]) + ':' + rate);
    }
    return t.join(' ');
  }
  const rep = (s, n) => Array(n).fill(s).join(' ');

  // ---------------- FJELLOVERGANG (D major, 128 bpm) ----------------
  const chF = ['D', 'Bm', 'G', 'A', 'D', 'F#m', 'G', 'A', 'G', 'A', 'F#m', 'Bm', 'Em', 'A', 'D', 'A7'];
  const melF = [
    'A4:2 D5:2 F#5:4 E5:2 D5:2 E5:4', 'F#5:6 E5:2 D5:4 B4:4', 'G4:2 B4:2 D5:4 E5:2 F#5:2 G5:4', 'A5:8 F#5:4 E5:4',
    'A4:2 D5:2 F#5:4 E5:2 D5:2 A5:4', 'C#6:6 B5:2 A5:4 F#5:4', 'G5:3 F#5:3 E5:2 D5:4 B4:4', 'C#5:4 D5:2 E5:10',
    'B5:4 A5:2 G5:2 D5:8', 'C#6:4 B5:2 A5:2 E5:8', 'A5:4 F#5:2 A5:2 C#6:4 B5:4', 'B5:6 A5:2 F#5:4 D5:4',
    'G5:4 F#5:2 E5:2 B4:4 E5:4', 'A5:4 G5:2 F#5:2 E5:4 C#5:4', 'D5:4 F#5:4 A5:4 D6:4', 'C#6:4 B5:2 A5:2 G5:4 E5:4',
  ].join(' ');
  const fjell = compile({
    name: 'FJELLOVERGANG', bpm: 128, bars: 16,
    channels: [
      { wave: 'sawtooth', vol: 0.2, cut: 820, res: 4, env: 0.07, attack: 0.004, decay: 0.12, sustain: 0.5, release: 0.05, seq: bass(chF, 'funk', -12) },
      { wave: 'sawtooth', vol: 0.055, cut: 1500, unison: 3, detune: 12, attack: 0.08, decay: 0.6, sustain: 0.75, release: 0.3, pan: -0.2, seq: pad(chF, 12) },
      { wave: 'square', vol: 0.075, cut: 2600, attack: 0.008, decay: 0.2, sustain: 0.7, release: 0.12, echo: true, vib: true, pan: 0.1, seq: melF },
      { wave: 'triangle', vol: 0.05, attack: 0.003, decay: 0.08, sustain: 0.3, release: 0.05, pan: 0.35, echo: true, seq: arp(chF, 24, 2, [0, 2, 1, 3, 2, 4, 3, 1]) },
      { drums: 'k...k.....k.k...', vol: 0.95 },
      { drums: '....s.......s..s', vol: 0.8 },
      { drums: 'h.hhh.hoh.hhh.ho', vol: 0.8 },
      { drums: '..c.......c.....' + '..c.......c...c.', vol: 0.5 },
    ],
  });

  // ---------------- SNØ PÅ PANSERET (G major, 104 bpm, swung) ----------------
  const chS = ['G', 'Em', 'Am', 'D7', 'G', 'E7', 'Am', 'D7', 'C', 'Cm', 'G', 'E7', 'Am', 'D7', 'G', 'D7'];
  const melS = [
    'D5:3 G5:1 G5:4 B5:6 A5:2', 'G5:3 E5:1 E5:4 B4:8', 'C5:3 E5:1 E5:4 A5:6 G5:2', 'F#5:8 A5:4 r:4',
    'D5:3 G5:1 G5:4 B5:6 D6:2', 'C6:3 B5:1 B5:4 G#5:8', 'A5:3 C6:1 C6:4 E5:6 F#5:2', 'G5:8 F#5:4 r:4',
    'E5:3 G5:1 G5:4 C6:6 B5:2', 'A5:3 Eb5:1 Eb5:4 G5:8', 'G5:3 B5:1 B5:4 D6:6 B5:2', 'A5:3 G#5:1 G#5:4 E5:8',
    'C5:3 E5:1 E5:4 A5:4 G5:4', 'F#5:3 A5:1 A5:4 D6:4 C6:4', 'B5:8 G5:8', 'A5:3 F#5:1 F#5:4 D5:8',
  ].join(' ');
  // offbeat comping chords (the swing "chank" on 2 and 4)
  const comp = (chart) => split(chart).map(([c]) => { const [r, iv] = CH[c]; const ch = iv.slice(0, 4).map((i) => nameOf(r + 12 + i)).join('+'); return 'r:4 ' + ch + ':3 r:5 ' + ch + ':3 r:1'; }).join(' ');
  const stjerne = compile({
    name: 'SNØ PÅ PANSERET', bpm: 104, bars: 16,
    channels: [
      { wave: 'triangle', vol: 0.24, attack: 0.006, decay: 0.25, sustain: 0.45, release: 0.08, seq: bass(chS, 'walk', -12) },
      { wave: 'sine', vol: 0.07, attack: 0.004, decay: 0.3, sustain: 0.3, release: 0.25, pan: -0.25, seq: comp(chS) },
      { wave: 'triangle', vol: 0.05, attack: 0.004, decay: 0.3, sustain: 0.3, release: 0.25, pan: -0.25, oct: 2, seq: comp(chS) },
      { wave: 'sine', vol: 0.12, attack: 0.002, decay: 0.5, sustain: 0.15, release: 0.6, echo: true, pan: 0.15, seq: melS },
      { wave: 'triangle', vol: 0.03, attack: 0.002, decay: 0.25, sustain: 0.05, release: 0.4, echo: true, pan: 0.2, oct: 2, seq: melS },
      { wave: 'sine', vol: 0.03, attack: 0.002, decay: 0.2, sustain: 0.1, release: 0.3, pan: 0.45, seq: arp(chS, 36, 4, [0, 2, 1, 3]) },
      { drums: 'k.......k..k....', vol: 0.55 },
      { drums: 'b..b.b..b..b.b..', vol: 0.9 },
      { drums: '....h..h....h..h', vol: 0.6 },
    ],
  });

  // ---------------- NATTMIL (A minor, 100 bpm) ----------------
  const chN = ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'E', 'F', 'G', 'Am', 'Am', 'F', 'G', 'E', 'E'];
  const melN = [
    'E5:8 C5:4 D5:4', 'E5:6 F5:2 A5:8', 'G5:8 E5:4 C5:4', 'D5:12 r:4',
    'E5:8 C5:4 D5:4', 'E5:6 F5:2 A5:6 C6:2', 'B5:8 G5:4 E5:4', 'G#5:12 r:4',
    'A5:8 C6:4 A5:4', 'B5:8 D6:4 B5:4', 'C6:6 B5:2 A5:4 E5:4', 'A5:12 r:4',
    'F5:4 A5:4 C6:4 F6:4', 'G5:4 B5:4 D6:4 G6:4', 'E6:8 D6:4 B5:4', 'G#5:8 B5:4 E6:4',
  ].join(' ');
  const natt = compile({
    name: 'NATTMIL', bpm: 100, bars: 16,
    channels: [
      { wave: 'sawtooth', vol: 0.17, cut: 640, res: 6, env: 0.05, attack: 0.003, decay: 0.1, sustain: 0.4, release: 0.04, seq: bass(chN, 'pulse', -12) },
      { wave: 'sawtooth', vol: 0.06, cut: 1300, unison: 3, detune: 16, attack: 0.35, decay: 1.2, sustain: 0.85, release: 0.6, pan: -0.15, seq: pad(chN, 12) },
      { wave: 'sawtooth', vol: 0.06, cut: 2400, unison: 2, detune: 9, attack: 0.03, decay: 0.4, sustain: 0.8, release: 0.3, echo: true, vib: true, pan: 0.12, seq: melN },
      { wave: 'square', vol: 0.03, cut: 3000, attack: 0.002, decay: 0.08, sustain: 0.2, release: 0.05, echo: true, pan: 0.4, seq: arp(chN, 24, 1, [0, 1, 2, 3]) },
      { drums: 'k......k..k.....', vol: 0.9 },
      { drums: '....S.......S...', vol: 0.75 },
      { drums: '..h...h...h...h.', vol: 0.7 },
    ],
  });

  G.music = { fjell, stjerne, natt, byStation: { fjell, stjerne, morketid: natt } };
})();
