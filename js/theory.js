/* Music theory: notes, tunings, scales, chords, analysis */
(function (g) {
  'use strict';

  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const TUN_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
  const pc = (m) => ((m % 12) + 12) % 12;
  const noteName = (m) => NAMES[pc(m)];
  const noteOct = (m) => NAMES[pc(m)] + (Math.floor(m / 12) - 1);

  /* ---------- Tunings (MIDI, from the lowest string up) ---------- */
  const BASE = {
    guitar: {
      6: [40, 45, 50, 55, 59, 64],
      7: [35, 40, 45, 50, 55, 59, 64],
      8: [30, 35, 40, 45, 50, 55, 59, 64],
      9: [25, 30, 35, 40, 45, 50, 55, 59, 64],
    },
    bass: {
      4: [28, 33, 38, 43],
      5: [23, 28, 33, 38, 43],
      6: [23, 28, 33, 38, 43, 48],
    },
  };
  const STRING_OPTIONS = { guitar: [6, 7, 8, 9], bass: [4, 5, 6] };
  const DEFAULT_STRINGS = { guitar: 6, bass: 4 };

  // order: E standard, Drop D, D standard, Drop C, C standard, ...
  const COMBOS = [[0, 0], [0, 1], [-2, 0], [-2, 1], [-4, 0], [-4, 1],
                  [-1, 0], [-1, 1], [-3, 0], [-3, 1], [-5, 0], [-5, 1]];

  function tunings(instr, n) {
    const base = BASE[instr][n];
    const out = [];
    for (const [sh, drop] of COMBOS) {
      const midi = base.map((m) => m + sh);
      if (drop) midi[0] -= 2;
      out.push({
        id: (drop ? 'd' : 's') + -sh,
        name: drop ? 'Drop ' + TUN_NAMES[pc(base[0] + sh - 2)] : TUN_NAMES[pc(base[0] + sh)] + ' standard',
        midi,
      });
    }
    if (instr === 'guitar' && n === 6) {
      out.push({ id: 'dadgad', name: 'DADGAD', midi: [38, 45, 50, 55, 57, 62] });
      out.push({ id: 'openD', name: 'Open D', midi: [38, 45, 50, 54, 57, 62] });
      out.push({ id: 'openG', name: 'Open G', midi: [38, 43, 50, 55, 59, 62] });
    }
    return out;
  }
  function getTuning(instr, n, id) {
    const list = tunings(instr, n);
    return list.find((t) => t.id === id) || list[0];
  }

  /* ---------- Scales ---------- */
  const SCALES = [
    { id: 'minor', name: 'natural minor', iv: [0, 2, 3, 5, 7, 8, 10], def: 1 },
    { id: 'major', name: 'major', iv: [0, 2, 4, 5, 7, 9, 11], def: 1 },
    { id: 'pentMin', name: 'minor pentatonic', iv: [0, 3, 5, 7, 10], def: 1 },
    { id: 'pentMaj', name: 'major pentatonic', iv: [0, 2, 4, 7, 9], def: 1 },
    { id: 'blues', name: 'blues', iv: [0, 3, 5, 6, 7, 10], def: 1 },
    { id: 'dorian', name: 'Dorian', iv: [0, 2, 3, 5, 7, 9, 10], def: 1 },
    { id: 'phrygian', name: 'Phrygian', iv: [0, 1, 3, 5, 7, 8, 10], def: 1 },
    { id: 'mixolydian', name: 'Mixolydian', iv: [0, 2, 4, 5, 7, 9, 10], def: 1 },
    { id: 'harmMinor', name: 'harmonic minor', iv: [0, 2, 3, 5, 7, 8, 11], def: 1 },
    { id: 'lydian', name: 'Lydian', iv: [0, 2, 4, 6, 7, 9, 11] },
    { id: 'locrian', name: 'Locrian', iv: [0, 1, 3, 5, 6, 8, 10] },
    { id: 'melMinor', name: 'melodic minor', iv: [0, 2, 3, 5, 7, 9, 11] },
    { id: 'phrygDom', name: 'Hijaz (Phrygian dominant)', iv: [0, 1, 4, 5, 7, 8, 10], def: 1 },
    { id: 'hungMin', name: 'Hungarian minor', iv: [0, 2, 3, 6, 7, 8, 11] },
    { id: 'lydDom', name: 'Lydian dominant', iv: [0, 2, 4, 6, 7, 9, 10] },
    { id: 'altered', name: 'altered', iv: [0, 1, 3, 4, 6, 8, 10] },
    { id: 'majBlues', name: 'major blues', iv: [0, 2, 3, 4, 7, 9] },
    { id: 'wholeTone', name: 'whole tone', iv: [0, 2, 4, 6, 8, 10] },
    { id: 'dimWH', name: 'diminished (W-H)', iv: [0, 2, 3, 5, 6, 8, 9, 11] },
    // Arabic / Middle Eastern (12-tone approximations, quarter tones are not representable)
    { id: 'hijazKar', name: 'Hijaz Kar (double harmonic)', iv: [0, 1, 4, 5, 7, 8, 11], def: 1 },
    { id: 'nikriz', name: 'Nikriz (Ukrainian Dorian)', iv: [0, 2, 3, 6, 7, 9, 10], def: 1 },
    { id: 'persian', name: 'Persian', iv: [0, 1, 4, 5, 6, 8, 11] },
    { id: 'egyptian', name: 'Egyptian pentatonic', iv: [0, 2, 5, 7, 10] },
    // other exotic scales
    { id: 'neapMin', name: 'Neapolitan minor', iv: [0, 1, 3, 5, 7, 8, 11] },
    { id: 'neapMaj', name: 'Neapolitan major', iv: [0, 1, 3, 5, 7, 9, 11] },
    { id: 'hungMaj', name: 'Hungarian major', iv: [0, 3, 4, 6, 7, 9, 10] },
    { id: 'enigmatic', name: 'Enigmatic', iv: [0, 1, 4, 6, 8, 10, 11] },
    { id: 'prometheus', name: 'Prometheus', iv: [0, 2, 4, 6, 9, 10] },
    { id: 'hirajoshi', name: 'Hirajoshi (Japanese)', iv: [0, 2, 3, 7, 8] },
    { id: 'inSen', name: 'In Sen (Japanese)', iv: [0, 1, 5, 7, 10] },
    { id: 'iwato', name: 'Iwato (Japanese)', iv: [0, 1, 5, 6, 10] },
    { id: 'pelog', name: 'Balinese (Pelog)', iv: [0, 1, 3, 7, 8] },
  ];
  const scaleById = (id) => SCALES.find((s) => s.id === id);
  const scalePcs = (root, sc) => sc.iv.map((i) => pc(root + i));

  /* ---------- Chords ---------- */
  const CHORDS = [
    { id: 'maj', sym: '', name: 'major', iv: [0, 4, 7], def: 1, base: 1 },
    { id: 'min', sym: 'm', name: 'minor', iv: [0, 3, 7], def: 1, base: 1 },
    { id: '5', sym: '5', name: 'power chord', iv: [0, 7], def: 1, base: 1 },
    { id: '7', sym: '7', name: 'dominant 7', iv: [0, 4, 7, 10], def: 1, base: 1 },
    { id: 'm7', sym: 'm7', name: 'minor 7', iv: [0, 3, 7, 10], def: 1, base: 1 },
    { id: 'maj7', sym: 'maj7', name: 'major 7', iv: [0, 4, 7, 11], def: 1 },
    { id: 'sus2', sym: 'sus2', name: 'sus2', iv: [0, 2, 7], def: 1 },
    { id: 'sus4', sym: 'sus4', name: 'sus4', iv: [0, 5, 7], def: 1 },
    { id: 'dim', sym: 'dim', name: 'diminished', iv: [0, 3, 6], def: 1 },
    { id: 'aug', sym: 'aug', name: 'augmented', iv: [0, 4, 8] },
    { id: 'add9', sym: 'add9', name: 'add9', iv: [0, 2, 4, 7] },
    { id: 'madd9', sym: 'm(add9)', name: 'minor add9', iv: [0, 2, 3, 7] },
    { id: '6', sym: '6', name: '6', iv: [0, 4, 7, 9] },
    { id: 'm6', sym: 'm6', name: 'minor 6', iv: [0, 3, 7, 9] },
    { id: '9', sym: '9', name: '9', iv: [0, 2, 4, 7, 10] },
    { id: 'm9', sym: 'm9', name: 'minor 9', iv: [0, 2, 3, 7, 10] },
    { id: 'm7b5', sym: 'm7b5', name: 'half-diminished', iv: [0, 3, 6, 10] },
    { id: 'dim7', sym: 'dim7', name: 'dim7', iv: [0, 3, 6, 9] },
    { id: '7sus4', sym: '7sus4', name: '7sus4', iv: [0, 5, 7, 10] },
  ];
  const chordById = (id) => CHORDS.find((c) => c.id === id);
  const chordName = (root, ch) => NAMES[root] + ch.sym;
  const chordPcs = (root, ch) => ch.iv.map((i) => pc(root + i));

  /* ---------- Note analysis ---------- */
  // notes: [{midi}] in time order
  function analyze(notes) {
    const counts = new Array(12).fill(0);
    let lowest = null;
    for (const n of notes) {
      counts[pc(n.midi)]++;
      if (lowest === null || n.midi < lowest) lowest = n.midi;
    }
    const used = [];
    counts.forEach((c, i) => c && used.push(i));
    return {
      counts,
      total: notes.length,
      used,
      lowest: lowest === null ? null : pc(lowest),
      first: notes.length ? pc(notes[0].midi) : null,
      last: notes.length ? pc(notes[notes.length - 1].midi) : null,
    };
  }

  // opts.root: only scales in this key (all enabled types are listed, even without notes or with poor coverage)
  function rankScales(an, enabled, opts) {
    const res = [];
    const keyed = !!opts && opts.root !== null && opts.root !== undefined;
    if (!an.total && !keyed) return res;
    for (let r = keyed ? opts.root : 0; r < (keyed ? opts.root + 1 : 12); r++) {
      SCALES.forEach((sc, idx) => {
        if (!enabled.includes(sc.id)) return;
        const set = new Set(scalePcs(r, sc));
        let cov = 0;
        const miss = [];
        for (let p = 0; p < 12; p++) {
          if (!an.counts[p]) continue;
          if (set.has(p)) cov += an.counts[p];
          else miss.push(p);
        }
        const frac = an.total ? cov / an.total : 1;
        if (frac < 0.8 && !keyed) return;
        const score = frac * 100 - miss.length * 2
          + (r === an.lowest ? 3 : 0) + (r === an.last ? 2 : 0) + (r === an.first ? 1.5 : 0)
          + (an.counts[r] / an.total) * 6
          + (12 - sc.iv.length) * 0.15 + (SCALES.length - idx) * 0.04;
        res.push({ root: r, scale: sc, frac, miss, score });
      });
    }
    res.sort((a, b) => b.score - a.score);
    return res.slice(0, 40);
  }

  // ctx: {root, scale} or null
  function rankChords(an, ctx, enabled, onlyScale) {
    const res = [];
    const inScale = ctx ? new Set(scalePcs(ctx.root, ctx.scale)) : null;
    const sorted = ctx ? scalePcs(ctx.root, ctx.scale).slice().sort((a, b) => pc(a - ctx.root) - pc(b - ctx.root)) : [];
    if (!inScale && !an.total) return res;
    for (let r = 0; r < 12; r++) {
      for (const ch of CHORDS) {
        if (!enabled.includes(ch.id)) continue;
        const pcs = chordPcs(r, ch);
        if (inScale && onlyScale && !pcs.every((p) => inScale.has(p))) continue;
        const have = pcs.map((p) => an.counts[p] > 0);
        const haveN = have.filter(Boolean).length;
        if (!inScale && haveN < 2) continue;
        if (inScale && !onlyScale && haveN < 2 && !pcs.every((p) => inScale.has(p))) continue;
        const degree = inScale && inScale.has(r) ? sorted.indexOf(r) + 1 : 0;
        const score = (haveN / pcs.length) * 10 + (haveN === pcs.length ? 3 : 0)
          + (an.counts[r] ? 1.5 : 0) + (degree === 1 || degree === 4 || degree === 5 ? 0.5 : 0)
          + (ch.base ? 0.3 : 0);
        res.push({ root: r, chord: ch, pcs, have, degree, score });
      }
    }
    res.sort((a, b) => b.score - a.score);
    return res.slice(0, 60);
  }

  /* ---------- Chord voicing on the fretboard ---------- */
  // returns {frets:[null|number]} (index 0 = lowest string) or null
  function voicing(tun, rootPc, ivs) {
    const pcs = ivs.map((i) => pc(rootPc + i));
    const pset = new Set(pcs);
    const n = tun.length;
    const maxStr = ivs.length <= 2 ? 3 : 6;
    let best = null;
    for (let w = 0; w <= 12; w++) {
      const lo = w, hi = w + (w === 0 ? 4 : 3);
      for (let s0 = 0; s0 < n; s0++) {
        let rf = -1;
        for (let f = lo; f <= hi; f++) if (pc(tun[s0] + f) === rootPc) { rf = f; break; }
        if (rf < 0) continue;
        const frets = new Array(n).fill(null);
        frets[s0] = rf;
        const got = new Set([rootPc]);
        let used = 1;
        for (let s = s0 + 1; s < n && used < maxStr; s++) {
          let pick = null;
          for (let f = lo; f <= hi; f++) {
            const p = pc(tun[s] + f);
            if (!pset.has(p)) continue;
            if (!got.has(p)) { pick = f; break; }
            if (pick === null) pick = f;
          }
          if (pick !== null) { frets[s] = pick; got.add(pc(tun[s] + pick)); used++; }
        }
        if (got.size < pset.size) continue;
        let last = s0;
        frets.forEach((f, i) => { if (f !== null) last = i; });
        let gaps = 0;
        for (let s = s0; s <= last; s++) if (frets[s] === null) gaps++;
        const score = w * 0.6 + gaps * 3 + Math.max(0, 5 - used) * 0.8 + (rf === 0 ? -0.4 : 0);
        if (!best || score < best.score) best = { frets, score };
      }
    }
    return best;
  }

  g.Theory = {
    NAMES, TUN_NAMES, pc, noteName, noteOct,
    STRING_OPTIONS, DEFAULT_STRINGS, tunings, getTuning,
    SCALES, scaleById, scalePcs,
    CHORDS, chordById, chordName, chordPcs,
    analyze, rankScales, rankChords, voicing,
  };
})(window);
