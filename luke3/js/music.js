'use strict';
/* Music data (all original). One song in two parts, arranged in layers: pad and bass always; the melody
   fades in when you get going; bells, a soft beat and the second voice when you ride fast; sleigh bells on
   top for the fastest flow. Plus short jingles. */
(function () {
  const G = window.G;
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midiOf(n) {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
    if (!m) throw new Error('bad note ' + n);
    return 12 * (parseInt(m[3], 10) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const nameOf = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
  const CH = {
    D: [38, [0, 4, 7]], Bm: [35, [0, 3, 7]], G: [43, [0, 4, 7]], A: [33, [0, 4, 7]], A7: [33, [0, 4, 7, 10]], 'F#m': [42, [0, 3, 7]],
    Em: [40, [0, 3, 7]], Gmaj7: [43, [0, 4, 7, 11]], Dsus: [38, [0, 5, 7]], E7: [40, [0, 4, 7, 10]],
  };

  function compile(def) {
    const bs = def.barSteps || 16;
    const length = def.bars * bs;
    const events = Array.from({ length }, () => []);
    for (const ch of def.channels) {
      if (ch.drums) {
        for (let i = 0; i < length && i < ch.drums.length; i++) { const s = ch.drums[i]; if (s !== '.') events[i].push({ ch, drum: s }); }
        continue;
      }
      let pos = 0;
      for (const tok of ch.seq.trim().split(/\s+/)) {
        const [n, ds] = tok.split(':');
        const d = parseInt(ds || '1', 10);
        if (n !== 'r' && pos < length) {
          for (const nn of n.split('+')) events[pos].push({ ch, f: freq(midiOf(nn) + (ch.transpose || 0)), d: Math.max(1, d - (ch.gap || 0)) });
        }
        pos += d;
      }
    }
    return { events, length, stepDur: 60 / def.bpm / 4, name: def.name, once: !!def.once };
  }
  function split(chords, bs) {
    const out = [];
    for (const c of chords) { const parts = c.split(' '); for (const p of parts) out.push([p, bs / parts.length]); }
    return out;
  }
  function bassLine(chords, bs, style) {
    const toks = [];
    for (const [c, len] of split(chords, bs)) {
      const r = CH[c][0], root = nameOf(r), fifth = nameOf(r + 7), oct = nameOf(r + 12);
      if (style === 'walk') { toks.push(root + ':6', fifth + ':2', oct + ':4', fifth + ':4'); }
      else toks.push(root + ':' + (len - 2), fifth + ':2');
    }
    return toks.join(' ');
  }
  function padLine(chords, bs, oct) {
    return split(chords, bs).map(([c, len]) => { const [r, iv] = CH[c]; return iv.slice(0, 3).map((i) => nameOf(r + oct + i)).join('+') + ':' + len; }).join(' ');
  }
  function arpLine(chords, bs, oct, rate, pattern) {
    const toks = [];
    pattern = pattern || [0, 1, 2, 3, 2, 1];
    for (const [c, len] of split(chords, bs)) {
      const [r, iv] = CH[c];
      const notes = [r + oct + iv[0], r + oct + iv[1], r + oct + iv[2], r + oct + 12 + iv[0]];
      for (let s = 0, k = 0; s < len; s += rate, k++) toks.push(nameOf(notes[pattern[k % pattern.length]]) + ':' + rate);
    }
    return toks.join(' ');
  }
  const rep = (s, n) => Array(n).fill(s).join('');

  // ---------------- the main song (D major, 92 bpm) ----------------
  const chA = ['D', 'Bm', 'G', 'A', 'D', 'F#m', 'G', 'A', 'Bm', 'G', 'D', 'A', 'G', 'A', 'D', 'D'];
  const melA = [
    'F#5:6 E5:2 D5:4 A4:4', 'B4:6 C#5:2 D5:4 F#5:4', 'G5:6 F#5:2 E5:4 D5:4', 'E5:12 r:4',
    'F#5:6 G5:2 A5:4 F#5:4', 'C#5:6 D5:2 E5:4 F#5:4', 'B5:4 A5:4 G5:4 E5:4', 'A5:12 r:4',
    'D6:6 C#6:2 B5:4 F#5:4', 'G5:6 A5:2 B5:4 D5:4', 'A5:6 G5:2 F#5:4 D5:4', 'E5:8 C#5:4 A4:4',
    'B4:4 D5:4 G5:4 F#5:4', 'E5:4 F#5:4 G5:4 C#5:4', 'D5:12 A4:4', 'D5:12 r:4',
  ];
  const chB = ['G', 'D', 'Em', 'A', 'G', 'D', 'Bm', 'A', 'G', 'A', 'F#m', 'Bm', 'Em', 'A', 'D', 'A7'];
  const melB = [
    'D5:4 G5:4 B5:6 A5:2', 'A5:8 F#5:8', 'G5:4 F#5:4 E5:4 B4:4', 'C#5:8 E5:8',
    'D5:4 G5:4 B5:6 D6:2', 'C#6:4 A5:4 F#5:8', 'B5:6 A5:2 F#5:4 D5:4', 'E5:16',
    'B5:6 A5:2 G5:4 B5:4', 'A5:6 G5:2 E5:4 C#5:4', 'F#5:6 E5:2 C#5:4 A4:4', 'D5:8 F#5:8',
    'G5:6 F#5:2 E5:4 G5:4', 'F#5:4 E5:4 C#5:4 E5:4', 'D5:12 F#5:4', 'E5:8 C#5:4 A4:4',
  ];
  const chords = chA.concat(chB);
  const mel = melA.concat(melB).join(' ');
  // a counter-melody: long notes a sixth below, for the fast layer
  const counter = chords.map((c) => { const [r, iv] = CH[c]; return nameOf(r + 24 + iv[1]) + ':8 ' + nameOf(r + 24 + iv[2]) + ':8'; }).join(' ');
  const beat = rep('k.......s.....k.k.......s.......', 15) + 'k.......s.......k.......s.s.s.s.';
  const hats = rep('..h...h...h...hh', 32);
  const bells = rep('b...b...b...b.b.', 32);
  const mainDef = {
    name: 'main', bpm: 92, bars: 32,
    channels: [
      { layer: 0, wave: 'sine', vol: 0.05, attack: 0.35, sustain: 0.9, decay: 0.8, release: 0.4, seq: padLine(chords, 16, 24) },
      { layer: 0, wave: 'triangle', vol: 0.2, attack: 0.02, sustain: 0.75, decay: 0.4, release: 0.15, seq: bassLine(chords, 16, 'long') },
      { layer: 1, wave: 'triangle', vol: 0.12, attack: 0.012, sustain: 0.55, decay: 0.3, release: 0.12, echo: true, vib: true, seq: mel },
      { layer: 1, wave: 'sine', vol: 0.035, attack: 0.01, sustain: 0.3, decay: 0.2, release: 0.2, transpose: 12, echo: true, seq: mel },
      { layer: 2, wave: 'sine', vol: 0.045, attack: 0.003, sustain: 0.05, decay: 0.12, release: 0.3, echo: true, seq: arpLine(chords, 16, 36, 2) },
      { layer: 2, wave: 'p25', vol: 0.03, attack: 0.04, sustain: 0.7, decay: 0.5, release: 0.2, seq: counter },
      { layer: 2, wave: 'triangle', vol: 0.08, attack: 0.01, sustain: 0.6, decay: 0.2, seq: bassLine(chords, 16, 'walk'), transpose: 12 },
      { layer: 2, vol: 0.8, drums: beat },
      { layer: 2, vol: 0.8, drums: hats },
      { layer: 3, vol: 1, drums: bells },
    ],
  };

  // title: calm arrangement of part A (pad, bass, melody, a few bells)
  const titleDef = {
    name: 'title', bpm: 84, bars: 16,
    channels: [
      { layer: 0, wave: 'sine', vol: 0.055, attack: 0.5, sustain: 0.9, decay: 1, release: 0.5, seq: padLine(chA, 16, 24) },
      { layer: 0, wave: 'triangle', vol: 0.18, attack: 0.02, sustain: 0.75, decay: 0.4, release: 0.2, seq: bassLine(chA, 16, 'long') },
      { layer: 0, wave: 'triangle', vol: 0.1, attack: 0.015, sustain: 0.55, decay: 0.35, release: 0.15, echo: true, vib: true, seq: melA.join(' ') },
      { layer: 0, wave: 'sine', vol: 0.03, attack: 0.003, sustain: 0.05, decay: 0.15, release: 0.4, echo: true, seq: arpLine(chA, 16, 36, 4, [0, 1, 2, 3]) },
    ],
  };

  const jingle = (name, bpm, lead, bass) => compile({
    name, bpm, bars: 2, once: true,
    channels: [
      { layer: 0, wave: 'triangle', vol: 0.12, attack: 0.01, sustain: 0.6, decay: 0.3, release: 0.2, echo: true, seq: lead },
      { layer: 0, wave: 'sine', vol: 0.15, attack: 0.02, sustain: 0.8, decay: 0.5, release: 0.3, seq: bass },
    ],
  });

  G.music = {
    compile,
    main: compile(mainDef),
    title: compile(titleDef),
    over: jingle('over', 96, 'A5:4 F#5:4 D5:4 E5:4 C#5:6 A4:2 D5:8', 'D3+A3:8 G2+D3:8 A2+E3:8 D3+A3:8'),
    level: jingle('level', 120, 'D5:2 F#5:2 A5:2 D6:6 C#6:2 B5:2 A5:2 B5:2 D6:12', 'D3+A3:8 G3+D4:8 A3+E4:8 D3+A3:8'),
  };
})();
