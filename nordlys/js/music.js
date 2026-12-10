'use strict';
/* Music data for the chip sequencer. Carols are traditional / public domain
   (Deck the Halls - trad. Welsh; Good King Wenceslas - Piae Cantiones 1582 / Neale 1853).
   The title theme is original. */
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

  // chord: [bass root midi, intervals]
  const CH = {
    C: [36, [0, 4, 7]], Dm: [38, [0, 3, 7]], D: [38, [0, 4, 7]], D7: [38, [0, 4, 7, 10]], Em: [40, [0, 3, 7]], E: [40, [0, 4, 7]],
    E7: [40, [0, 4, 7, 10]], F: [41, [0, 4, 7]], G: [43, [0, 4, 7]], G7: [43, [0, 4, 7, 10]], Am: [45, [0, 3, 7]], A7: [45, [0, 4, 7, 10]],
    Bm: [47, [0, 3, 7]], B7: [47, [0, 4, 7, 10]],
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
        if (n !== 'r' && pos < length) events[pos].push({ ch, f: freq(midiOf(n) + (ch.transpose || 0)), d: Math.max(1, d - (ch.gap || 0)) });
        pos += d;
      }
    }
    return { events, length, stepDur: 60 / def.bpm / 4, name: def.name, once: !!def.once };
  }

  // per-bar chord strings like 'C' or 'F G7' (two halves)
  function split(chords, bs) {
    const out = [];
    for (const c of chords) {
      const parts = c.split(' ');
      const len = bs / parts.length;
      for (const p of parts) out.push([p, len]);
    }
    return out;
  }
  function bassLine(chords, bs, style) {
    const toks = [];
    for (const [c, len] of split(chords, bs)) {
      const r = CH[c][0];
      const root = nameOf(r), fifth = nameOf(r + 7), oct = nameOf(r + 12);
      if (style === 'drive') { for (let i = 0; i < len; i += 2) toks.push(((i / 2) % 2 ? oct : root) + ':2'); }
      else if (style === 'pump') { for (let i = 0; i < len; i += 4) toks.push(((i / 4) % 2 ? fifth : root) + ':3', 'r:1'); }
      else toks.push(root + ':' + (len - 1), 'r:1');
    }
    return toks.join(' ');
  }
  function arpLine(chords, bs, oct, rate) {
    const toks = [];
    rate = rate || 1;
    for (const [c, len] of split(chords, bs)) {
      const [r, iv] = CH[c];
      const notes = [0, 1, 2, 1].map((i) => r + oct + iv[i]);
      if (iv.length > 3) notes[3] = r + oct + iv[3];
      for (let s = 0; s < len; s += rate) toks.push(nameOf(notes[(s / rate) % 4]) + ':' + rate);
    }
    return toks.join(' ');
  }
  function padLine(chords, bs, oct, idx) {
    return split(chords, bs).map(([c, len]) => { const [r, iv] = CH[c]; return nameOf(r + oct + iv[Math.min(idx, iv.length - 1)]) + ':' + len; }).join(' ');
  }
  const rep = (s, n) => Array(n).fill(s).join('');
  // diatonic third below in C major (keeps the harmony in key)
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  function thirdBelow(n) {
    const m = midiOf(n), pc = m % 12;
    let d = SCALE.indexOf(pc), sharp = 0;
    if (d < 0) { d = SCALE.indexOf(pc - 1); sharp = 1; }
    const oct = Math.floor(m / 12);
    let nd = d - 2, no = oct;
    if (nd < 0) { nd += 7; no--; }
    return nameOf(no * 12 + SCALE[nd] + sharp);
  }

  // ---------------- title: "Mørketid" (original, A minor, slow) ----------------
  const titleCh = ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'E', 'Am', 'F', 'C', 'G', 'F', 'Dm', 'E', 'E7'];
  const titleMel = [
    'E5:6 D5:2 C5:4 B4:4', 'A4:8 C5:4 F5:4', 'E5:6 D5:2 C5:4 G4:4', 'D5:12 B4:4',
    'E5:6 D5:2 C5:4 E5:4', 'A5:8 G5:4 F5:4', 'F5:4 E5:4 D5:4 C5:4', 'B4:8 G#4:4 B4:4',
    'C6:6 B5:2 A5:4 E5:4', 'F5:8 A5:4 C6:4', 'G5:6 F5:2 E5:4 C5:4', 'D5:12 G5:4',
    'A5:4 G5:4 F5:4 E5:4', 'D5:4 E5:4 F5:4 A5:4', 'G#5:8 E5:8', 'B5:8 G#5:4 E5:4',
  ];
  const titleDef = {
    name: 'title', bpm: 96, bars: 16,
    channels: [
      { wave: 'p25', vol: 0.085, sustain: 0.55, decay: 0.3, echo: true, vib: true, seq: titleMel.join(' ') },
      { wave: 'triangle', vol: 0.3, sustain: 0.85, decay: 0.4, seq: bassLine(titleCh, 16, 'long') },
      { wave: 'p12', vol: 0.03, sustain: 0.3, decay: 0.06, echo: true, seq: arpLine(titleCh, 16, 24, 1) },
      { wave: 'p50', vol: 0.022, sustain: 0.8, decay: 0.5, seq: padLine(titleCh, 16, 12, 1) },
      { vol: 0.55, drums: rep('k.......s.......k.....k.s.......', 7) + 'k.......s...s.s.k...s...s.sssss.' },
      { vol: 0.5, drums: rep('..h...h...h...h.', 16) },
    ],
  };

  // ---------------- main play: Deck the Halls (C major) ----------------
  const deck = [
    'G5:6 F5:2 E5:4 D5:4', 'C5:4 D5:4 E5:4 C5:4', 'D5:2 E5:2 F5:2 D5:2 E5:6 D5:2', 'C5:4 B4:4 C5:8',
    'G5:6 F5:2 E5:4 D5:4', 'C5:4 D5:4 E5:4 C5:4', 'D5:2 E5:2 F5:2 D5:2 E5:6 D5:2', 'C5:4 B4:4 C5:8',
    'D5:6 E5:2 F5:4 D5:4', 'E5:6 F5:2 G5:4 D5:4', 'E5:2 F#5:2 G5:4 A5:2 B5:2 C6:4', 'B5:4 A5:4 G5:8',
    'G5:6 F5:2 E5:4 D5:4', 'C5:4 D5:4 E5:4 C5:4', 'A5:2 A5:2 A5:2 A5:2 G5:6 F5:2', 'E5:4 D5:4 C5:8',
  ];
  const deckCh = ['C', 'C', 'G7 C', 'G7 C', 'C', 'C', 'G7 C', 'G7 C', 'Dm G', 'C G', 'C D7', 'G G7', 'C', 'C', 'F G7', 'G7 C'];
  // second time round: lead an octave up with a harmony line
  const harmony = deck.map((b) => b.replace(/([A-G]#?)(\d)/g, (m, n, o) => thirdBelow(n + o))).join(' ');
  const deckDrums = rep('k...h.h.s...h.h.k.k.h.h.s...h.hh', 7) + 'k...h.h.s...s.s.k.k.s.s.ssssssss';
  const mainDef = {
    name: 'main', bpm: 138, bars: 32,
    channels: [
      { wave: 'p25', vol: 0.1, sustain: 0.5, decay: 0.14, echo: true, vib: true, seq: deck.join(' ') + ' ' + deck.join(' ') },
      { wave: 'p12', vol: 0.05, sustain: 0.5, decay: 0.12, seq: rep('r:16 ', 16) + harmony },
      { wave: 'triangle', vol: 0.32, sustain: 0.8, decay: 0.15, seq: bassLine(deckCh.concat(deckCh), 16, 'pump') },
      { wave: 'p12', vol: 0.028, sustain: 0.35, decay: 0.05, seq: arpLine(deckCh.concat(deckCh), 16, 24, 1) },
      { vol: 0.75, drums: deckDrums + deckDrums },
      { vol: 0.5, drums: rep('b.......b.......', 16) + rep('b...b...b...b.b.', 16) },
    ],
  };

  // ---------------- multiball: Good King Wenceslas (G major, fast) ----------------
  const gkw = [
    'G4:4 G4:4 G4:4 A4:4', 'G4:4 G4:4 D4:8', 'E4:4 D4:4 E4:4 F#4:4', 'G4:8 G4:8',
    'G4:4 G4:4 G4:4 A4:4', 'G4:4 G4:4 D4:8', 'E4:4 D4:4 E4:4 F#4:4', 'G4:8 G4:8',
    'D5:4 C5:4 B4:4 A4:4', 'B4:4 A4:4 G4:8', 'E4:4 D4:4 E4:4 F#4:4', 'G4:8 G4:8',
    'D4:4 D4:4 E4:4 F#4:4', 'G4:4 G4:4 A4:8', 'D5:4 C5:4 B4:4 A4:4', 'G4:8 C5:8', 'G4:16', 'r:16',
  ];
  const gkwCh = ['G', 'G D', 'C D', 'G', 'G', 'G D', 'C D', 'G', 'G D', 'Em G', 'C D', 'G', 'D', 'G D', 'G D', 'G C', 'G', 'D7'];
  const mbDrums = rep('k.h.s.h.k.k.s.hh', 17) + 'k.s.s.s.ssssssss';
  const multiDef = {
    name: 'multi', bpm: 168, bars: 18,
    channels: [
      { wave: 'p25', vol: 0.105, sustain: 0.55, decay: 0.12, echo: true, transpose: 12, seq: gkw.join(' ') },
      { wave: 'p50', vol: 0.04, sustain: 0.5, decay: 0.1, transpose: 7, seq: gkw.join(' ') },
      { wave: 'triangle', vol: 0.34, sustain: 0.8, decay: 0.1, seq: bassLine(gkwCh, 16, 'drive') },
      { wave: 'p12', vol: 0.032, sustain: 0.35, decay: 0.04, seq: arpLine(gkwCh, 16, 36, 1) },
      { vol: 0.85, drums: mbDrums },
      { vol: 0.55, drums: rep('b.b.b.b.b.b.b.b.', 18) },
    ],
  };

  // ---------------- short jingles ----------------
  const jackpotDef = {
    name: 'jackpot', bpm: 170, bars: 2, once: true,
    channels: [
      { wave: 'p25', vol: 0.13, sustain: 0.7, decay: 0.2, echo: true, seq: 'C5:1 E5:1 G5:1 C6:1 E5:1 G5:1 C6:1 E6:1 G6:8 r:16' },
      { wave: 'p50', vol: 0.06, sustain: 0.7, seq: 'G4:4 C5:4 E5:8 r:16' },
      { wave: 'triangle', vol: 0.32, sustain: 0.8, seq: 'C3:4 G2:4 C3:8 r:16' },
      { vol: 0.9, drums: 'k.k.s.s.ksss....c...............' },
    ],
  };
  const ballDef = {
    name: 'ball', bpm: 150, bars: 1, once: true,
    channels: [
      { wave: 'p25', vol: 0.11, sustain: 0.6, decay: 0.15, echo: true, seq: 'G4:2 C5:2 E5:2 G5:6 r:4' },
      { wave: 'triangle', vol: 0.28, sustain: 0.8, seq: 'C3:2 G3:2 C3:2 C4:6 r:4' },
      { vol: 0.7, drums: 'k...s...k.s.c...' },
    ],
  };
  const drainDef = {
    name: 'drain', bpm: 120, bars: 2, once: true,
    channels: [
      { wave: 'p25', vol: 0.1, sustain: 0.6, decay: 0.2, echo: true, seq: 'E5:3 r:1 C5:3 r:1 A4:3 r:1 E4:4 F4:8 E4:8' },
      { wave: 'triangle', vol: 0.28, sustain: 0.8, seq: 'A2:8 F2:8 E2:16' },
    ],
  };
  const overDef = {
    name: 'over', bpm: 100, bars: 3, once: true,
    channels: [
      { wave: 'p25', vol: 0.1, sustain: 0.6, decay: 0.25, echo: true, vib: true, seq: 'E5:4 D5:4 C5:4 A4:4 B4:4 G#4:4 E4:8 A4:16' },
      { wave: 'p50', vol: 0.035, sustain: 0.7, seq: 'C5:8 A4:8 E4:8 B3:8 C4:16' },
      { wave: 'triangle', vol: 0.3, sustain: 0.85, seq: 'A2:8 F2:8 E2:16 A1:16' },
    ],
  };
  const extraDef = {
    name: 'extra', bpm: 180, bars: 1, once: true,
    channels: [
      { wave: 'p25', vol: 0.12, sustain: 0.6, decay: 0.12, echo: true, seq: 'C6:1 G5:1 E5:1 C5:1 E5:1 G5:1 C6:2 E6:2 G6:6' },
      { vol: 0.8, drums: 'b.b.b.b.c.......' },
    ],
  };
  const hiDef = {
    name: 'hiscore', bpm: 126, bars: 8,
    channels: [
      { wave: 'p25', vol: 0.09, sustain: 0.55, decay: 0.15, echo: true, vib: true, seq: deck.slice(0, 8).join(' ') },
      { wave: 'triangle', vol: 0.3, sustain: 0.8, seq: bassLine(deckCh.slice(0, 8), 16, 'pump') },
      { wave: 'p12', vol: 0.026, sustain: 0.35, decay: 0.05, seq: arpLine(deckCh.slice(0, 8), 16, 24, 2) },
      { vol: 0.5, drums: rep('k...h...s...h...', 8) },
      { vol: 0.45, drums: rep('b.......b.......', 8) },
    ],
  };

  G.music = {
    compile,
    title: compile(titleDef),
    main: compile(mainDef),
    multi: compile(multiDef),
    jackpot: compile(jackpotDef),
    ball: compile(ballDef),
    drain: compile(drainDef),
    over: compile(overDef),
    extra: compile(extraDef),
    hiscore: compile(hiDef),
  };
})();
