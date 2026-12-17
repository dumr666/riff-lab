/* Riff / song generator: text prompt -> tablature for the current instrument and tuning.
   Offline and rule based (seeded PRNG), no AI model or network involved. */
(function (g) {
  'use strict';
  const T = g.Theory, pc = T.pc;
  const SPB = 16, MAXF = 17;

  const STYLES = [
    { id: 'metal', name: 'Metal chug', bpm: 140, dist: true, heavy: true, scales: ['minor', 'phrygian'] },
    { id: 'metalcore', name: 'Metalcore', bpm: 150, dist: true, heavy: true, scales: ['minor', 'phrygian', 'harmMinor'] },
    { id: 'breakdown', name: 'Metalcore breakdown', bpm: 130, dist: true, heavy: true, scales: ['minor', 'phrygian'] },
    { id: 'thrash', name: 'Thrash gallop', bpm: 180, dist: true, heavy: true, scales: ['phrygian', 'harmMinor', 'minor'] },
    { id: 'djent', name: 'Djent groove', bpm: 120, dist: true, heavy: true, scales: ['phrygian', 'minor'] },
    { id: 'doom', name: 'Doom / sludge', bpm: 65, dist: true, heavy: true, scales: ['minor', 'blues', 'phrygian'] },
    { id: 'punk', name: 'Punk power chords', bpm: 170, dist: true, scales: ['major', 'minor', 'mixolydian'] },
    { id: 'rock', name: 'Rock riff', bpm: 120, dist: true, scales: ['pentMin', 'minor', 'mixolydian'] },
    { id: 'blues', name: 'Blues boogie', bpm: 95, dist: false, scales: ['blues', 'pentMin'] },
    { id: 'funk', name: 'Funk groove', bpm: 100, dist: false, scales: ['dorian', 'pentMin'] },
    { id: 'arpeggio', name: 'Clean arpeggio', bpm: 80, dist: false, scales: ['minor', 'major', 'dorian'] },
    { id: 'lead', name: 'Lead melody', bpm: 110, dist: true, scales: ['pentMin', 'minor', 'harmMinor', 'pentMaj'] },
    { id: 'solo', name: 'Guitar solo', bpm: 120, dist: true, scales: ['minor', 'harmMinor', 'pentMin', 'phrygDom'] },
  ];
  const styleById = (id) => STYLES.find((s) => s.id === id);
  // a whole song needs a main riff style: a breakdown or a solo is a part of a song, not its verse
  const SONG_BASE = { breakdown: 'metalcore', solo: 'rock' };

  // chord root offsets (semitones from the key) per bar, by scale family
  const FAMILY = { minor: 'minor', pentMin: 'minor', phrygian: 'phryg', harmMinor: 'harm', major: 'major',
    pentMaj: 'major', mixolydian: 'mixo', dorian: 'dorian', blues: 'blues',
    phrygDom: 'hijaz', hijazKar: 'hijaz', persian: 'hijaz', enigmatic: 'hijaz', neapMin: 'harm',
    nikriz: 'harm', hungMin: 'harm', egyptian: 'minor' };
  const PROGS = {
    minor: [[0, 8, 3, 10], [0, 3, 10, 8], [0, 10, 8, 10], [0, 5, 7, 0], [0, 8, 10, 7]],
    phryg: [[0, 1, 0, 10], [0, 1, 3, 1], [0, 0, 1, 0], [0, 8, 1, 0]],
    harm: [[0, 5, 7, 0], [0, 8, 7, 0], [0, 1, 7, 0]],
    major: [[0, 7, 9, 5], [0, 5, 7, 5], [0, 9, 5, 7], [0, 5, 0, 7]],
    mixo: [[0, 10, 5, 0], [0, 5, 10, 5]],
    dorian: [[0, 5, 0, 10], [0, 0, 5, 5], [0, 10, 5, 0]],
    blues: [[0, 0, 5, 0], [0, 5, 0, 7], [0, 0, 5, 7]],
    hijaz: [[0, 1, 0, 1], [0, 1, 0, 10], [0, 5, 1, 0]],
  };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- prompt parsing ---------- */
  const STYLE_WORDS = [
    ['djent', /djent|polyrhythm|meshuggah/], ['breakdown', /breakdown|deathcore|beatdown/],
    ['metalcore', /metalcore|post.?hardcore|melodic hardcore|\bcore\b/],
    ['thrash', /thrash|gallop|speed metal|slayer|metallica/],
    ['doom', /doom|sludge|stoner/], ['punk', /punk|pop.?punk|skate/],
    ['blues', /blues|boogie|shuffle/], ['funk', /funk|groove|slap/],
    ['arpeggio', /ballad|clean|arpegg|fingerpick|fingerstyle|intro|pretty|gentle|sad song/],
    ['solo', /solo|shred/], ['lead', /lead|melod/], ['rock', /rock|riff/], ['metal', /metal|chug|palm.?mut|brutal|heavy/],
  ];
  function parsePrompt(text) {
    const t = (text || '').toLowerCase();
    const out = { styleId: null, key: null, mode: null, scaleId: null, bpm: null, tempoMod: 1, mood: null };
    out.song = /\b(whole|full|complete|entire)\s+(song|track)\b|\bsong with\b/.test(t);
    out.breakdown = /\b(no|without)\s+(a\s+)?breakdown/.test(t) ? false : (/breakdown/.test(t) ? true : null);
    out.solo = /\b(no|without)\s+(a\s+)?solo/.test(t) ? false : (/solo|shred/.test(t) ? true : null);
    for (const [id, re] of STYLE_WORDS) if (re.test(t)) { out.styleId = id; break; }
    const k = t.match(/\bin\s+([a-g])([#b]?)\s*(minor|major|min|maj|m)?\b/);
    if (k) {
      const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[k[1]];
      out.key = pc(base + (k[2] === '#' ? 1 : k[2] === 'b' ? -1 : 0));
      if (k[3]) out.mode = /^(maj|major)$/.test(k[3]) ? 'major' : 'minor';
    }
    if (/hijaz|arabic|arabian|middle.?eastern|eastern|flamenco|exotic|desert|egypt/.test(t)) out.scaleId = /kar|double/.test(t) ? 'hijazKar' : 'phrygDom';
    else if (/nikriz/.test(t)) out.scaleId = 'nikriz';
    else if (/persian/.test(t)) out.scaleId = 'persian';
    else if (/japan|asian|hirajoshi/.test(t)) out.scaleId = 'hirajoshi';
    else if (/harmonic minor|neoclassical/.test(t)) out.scaleId = 'harmMinor';
    else if (/phrygian|evil/.test(t)) out.scaleId = 'phrygian';
    else if (/dorian|jazzy/.test(t)) out.scaleId = 'dorian';
    else if (/mixolydian/.test(t)) out.scaleId = 'mixolydian';
    if (/happy|bright|upbeat|sunny|cheerful|major|uplifting/.test(t)) out.mood = 'bright';
    else if (/dark|sad|angry|evil|menacing|gloomy|minor|brutal|haunting/.test(t)) out.mood = 'dark';
    const b = t.match(/(\d{2,3})\s*bpm/);
    if (b) out.bpm = Math.max(40, Math.min(260, +b[1]));
    if (/fast|speed|energetic|frantic|aggressive/.test(t)) out.tempoMod = 1.2;
    if (/slow|sludg|chill|relax|calm|lazy/.test(t)) out.tempoMod = 0.8;
    return out;
  }

  /* ---------- generator ---------- */
  function generate(o) {
    const rnd = rng(o.seed);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const tun = o.tun, n = tun.length, bass = o.instrument === 'bass';
    const P = parsePrompt(o.prompt);

    let styleId = o.styleId && o.styleId !== 'auto' ? o.styleId : (P.styleId || 'rock');
    const song = !!(o.song || P.song);
    const parts = Object.assign({ breakdown: true, solo: true }, o.parts || {});
    if (P.breakdown !== null) parts.breakdown = P.breakdown;
    if (P.solo !== null) parts.solo = P.solo;
    if (song && SONG_BASE[styleId]) styleId = SONG_BASE[styleId];
    const style = styleById(styleId);
    const key = o.key !== null && o.key !== undefined && o.key !== 'auto' ? +o.key : (P.key !== null ? P.key : pc(tun[0]));

    let scaleId = o.scaleId && o.scaleId !== 'auto' ? o.scaleId : P.scaleId;
    if (!scaleId) {
      if (P.mood === 'bright') scaleId = style.heavy ? 'mixolydian' : 'major';
      else if (P.mood === 'dark' && style.heavy) scaleId = 'phrygian';
      else scaleId = pick(style.scales);
    }
    if (P.mode === 'minor' && ['major', 'mixolydian', 'pentMaj'].includes(scaleId)) scaleId = 'minor';
    if (P.mode === 'major' && ['minor', 'phrygian', 'pentMin', 'harmMinor'].includes(scaleId)) scaleId = 'major';
    const sc = T.scaleById(scaleId);
    const rel = sc.iv;
    const relSet = new Set(rel);
    // breakdown stab: the dissonant half step up in heavy styles (or when the scale has it), a fourth otherwise
    const stab = style.heavy || relSet.has(1) ? 1 : 5;
    const bpm = P.bpm || Math.round(style.bpm * P.tempoMod);

    /* --- fretboard helpers --- */
    const ensure = (p) => { while (p < tun[0]) p += 12; while (p > tun[n - 1] + MAXF) p -= 12; return p; };
    const lowRoot = (pcv) => tun[0] + pc(pcv - tun[0]);
    const rootOf = (off) => ensure(lowRoot(key + off));
    function posNear(p, hand, bias) {
      for (const q of [p, p - 12, p + 12, p - 24]) {
        let best = null, bc = 1e9;
        for (let s = 0; s < n; s++) {
          const f = q - tun[s];
          if (f < 0 || f > MAXF) continue;
          const c = Math.abs(f - hand) + s * bias;
          if (c < bc) { bc = c; best = { s, f }; }
        }
        if (best) return best;
      }
      return { s: 0, f: 0 };
    }
    function posLow(p) {
      for (let s = 0; s < n; s++) {
        const f = p - tun[s];
        if (f >= 0 && f <= 14) return { s, f };
      }
      return posNear(p, 3, 3);
    }
    function powerChord(rp) {
      const a = posLow(rp), notes = [a];
      if (bass) return notes;
      const f5 = rp + 7 - tun[a.s + 1];
      if (a.s + 1 < n && f5 >= 0 && f5 <= MAXF) notes.push({ s: a.s + 1, f: f5 });
      const f8 = rp + 12 - tun[a.s + 2];
      if (a.s + 2 < n && f8 >= 0 && f8 <= MAXF) notes.push({ s: a.s + 2, f: f8 });
      return notes;
    }
    const put = (cells, step, notes, bars) => {
      if (step >= bars * SPB) return;
      for (const nt of notes) cells[nt.s + ':' + step] = nt.f;
    };
    const clearStep = (cells, step) => { for (let s = 0; s < n; s++) delete cells[s + ':' + step]; };

    /* --- harmony --- */
    function progression(familyScale, bars, heavy) {
      const fam = PROGS[FAMILY[familyScale]] || PROGS.minor;
      let prog = pick(fam).slice();
      if (heavy) prog = prog.map((x, i) => (i > 0 && rnd() < 0.45 ? 0 : x));
      const out = [];
      for (let i = 0; i < Math.max(bars * 2, 4); i++) out.push(prog[i % prog.length]);
      return out;   // two slots per bar (punk uses both, others use slot 2*bar)
    }
    function chordPcs(off) {
      const third = relSet.has(pc(off + 3)) ? 3 : (relSet.has(pc(off + 4)) ? 4 : 3);
      const fifth = relSet.has(pc(off + 7)) ? 7 : (relSet.has(pc(off + 6)) ? 6 : 7);
      return { third, fifth, pcs: [pc(key + off), pc(key + off + third), pc(key + off + fifth)] };
    }
    const scalePool = (lo, hi) => {
      const a = [];
      for (let p = lo; p <= hi; p++) if (relSet.has(pc(p - key))) a.push(p);
      return a;
    };

    /* --- pattern emitters ('R' chug, 'P' power chord, 'M' scale note, '.' rest) --- */
    function emit(cells, base, bars, pat, rootAt) {
      pat = (pat + '.'.repeat(16)).slice(0, 16);
      for (let i = 0; i < 16; i++) {
        const c = pat[i];
        if (c === '.') continue;
        const rp = rootAt(i);
        const step = base + i;
        if (c === 'P') put(cells, step, powerChord(rp), bars);
        else if (c === 'X') put(cells, step, powerChord(rp + stab), bars);
        else if (c === 'R') put(cells, step, [posLow(rp)], bars);
        else if (c === 'M') {
          // a note of the scale (in the key, not built on the chord root) within an octave above the chugged root
          const cand = scalePool(rp + 1, rp + 12);
          const p = cand.length ? pick(cand) : rp + 12;
          put(cells, step, [posNear(p, rp - tun[0], 3)], bars);
        }
      }
    }
    const withAccent = (pat) => 'P' + pat.slice(1);

    const BANK = ['R.RRR.R.R.RRR.R.', 'RRR.RRR.RRR.RRR.', 'R.R.RRR.R.R.RRR.',
      'RR.RR.RRRR.RR.RR', 'R..RR.R.R..RR.R.', 'RRRRR.RRRRRRR.RR'];
    const TAILS = ['RRR.', 'R.RR', 'P..P', 'R...', '.PP.'];
    const GROUPS = [[3, 3, 3, 3, 4], [3, 3, 4, 3, 3], [4, 3, 3, 3, 3], [3, 3, 2, 3, 3, 2], [2, 3, 3, 2, 3, 3]];

    // metalcore: open-string pedal chugs with melody notes on the higher strings
    const CORE = ['RRMRRMRRMRRMRMRM', 'R.RMR.RMRRMRR.MM', 'RMRMRMRMRRRRMRMR', 'RRRMRRRMRRMRMRMM', 'R.R.RMRMR.R.RMMM'];
    // breakdowns: half-time, syncopated chugs with rests; 'X' is a dissonant stab a half step up
    const BREAK = ['P..R..R.P..R..R.', 'P...R.R.P...R.RR', 'P.....P.....P.X.', 'R.R...R.R...X...',
      'P..RR..RP..RR.X.', 'RR..R..RRR..R...', 'P.....R.R.....X.', 'P..R.R..P..R.R..'];
    const BREAK_END = ['P.......X.......', 'P..R..R.X...X...', 'RRRRRRRRX.......', 'P.P.P.P.X...P...'];
    // chorus: big open power chords, two per bar
    const CHORUS = ['P.......P.......', 'P.....P.....P...', 'P...P.P.P...P.P.', 'P.....P.P.....P.', 'P.P.P.P.P.P.P.P.'];

    function melodicRhythm(weights, density) {
      const on = [0];
      for (let i = 1; i < 16; i++) if (rnd() < weights[i] * density) on.push(i);
      while (on.length < 3) { const i = 1 + Math.floor(rnd() * 15); if (!on.includes(i)) on.push(i); }
      return on.sort((a, b) => a - b);
    }
    const W_ROCK = [1, .3, .6, .3, .8, .3, .6, .4, .9, .3, .6, .3, .8, .3, .6, .4];
    const W_FUNK = [1, .5, .7, .6, .4, .7, .5, .8, .8, .5, .7, .6, .4, .7, .5, .8];
    const mutate = (r) => {
      const a = r.filter((x) => x !== 0);
      if (a.length > 2) a.splice(Math.floor(rnd() * a.length), 1);
      const i = 1 + Math.floor(rnd() * 15);
      if (!a.includes(i)) a.push(i);
      return [0].concat(a).sort((x, y) => x - y);
    };

    function melodic(cells, base, bars, bar, off, rhythm, lo, hi, bias, lastBar) {
      const pool = scalePool(lo, hi);
      if (!pool.length) return;
      const cp = chordPcs(off).pcs;
      const rp = ensure(lowRoot(key + off));
      let idx = 0, bd = 1e9;
      pool.forEach((p, i) => { const d = Math.abs(p - Math.max(lo, Math.min(hi, rp + (lo > rp + 6 ? 12 : 0)))); if (d < bd) { bd = d; idx = i; } });
      let hand = Math.max(0, pool[idx] - tun[0]);
      rhythm.forEach((st, k) => {
        if (k > 0) {
          if (st % 8 === 0) {
            let bi = idx, bdist = 99;
            for (let j = Math.max(0, idx - 3); j <= Math.min(pool.length - 1, idx + 3); j++) {
              if (cp.includes(pc(pool[j])) && Math.abs(j - idx) < bdist) { bdist = Math.abs(j - idx); bi = j; }
            }
            idx = bi;
          } else idx += pick([-2, -1, -1, 0, 1, 1, 2, 3, -3]);
        }
        if (lastBar && k === rhythm.length - 1) {
          let bi = idx, bdist = 99;
          pool.forEach((p, j) => { if (pc(p) === pc(key) && Math.abs(j - idx) < bdist) { bdist = Math.abs(j - idx); bi = j; } });
          idx = bi;
        }
        idx = Math.max(0, Math.min(pool.length - 1, idx));
        const pos = posNear(pool[idx], hand, bias);
        hand = pos.f;
        put(cells, base + st, [pos], bars);
      });
    }

    /* --- solo: fast scale runs and held notes high on the neck, landing on chord tones --- */
    function soloSection(cells, bars, prog) {
      const pool = scalePool(tun[Math.max(0, n - 4)] + 3, tun[n - 1] + 15);
      if (!pool.length) return;
      const clampI = (i) => Math.max(0, Math.min(pool.length - 1, i));
      let idx = Math.floor(pool.length * 0.5), hand = Math.max(0, pool[idx] - tun[n - 1]);
      const place = (step, i) => {
        const pos = posNear(pool[i], hand, -0.4);
        hand = pos.f;
        put(cells, step, [pos], bars);
      };
      const nearestTone = (i, pcs) => {
        let best = i, bd = 99;
        for (let j = clampI(i - 3); j <= clampI(i + 3); j++) if (pcs.includes(pc(pool[j])) && Math.abs(j - i) < bd) { bd = Math.abs(j - i); best = j; }
        return best;
      };
      for (let b = 0; b < bars; b++) {
        const base = b * SPB, last = b === bars - 1;
        const cp = chordPcs(prog[(b * 2) % prog.length]).pcs;
        let st = 0;
        while (st < 16) {
          if (last && st >= 8) {                                   // end of the solo: hold the key note
            idx = nearestTone(idx, [pc(key)]);
            place(base + 8, idx);
            break;
          }
          if (st % 4 === 0 && rnd() < 0.6) {                       // a run of four sixteenths
            const dir = idx > pool.length * 0.75 ? -1 : idx < pool.length * 0.25 ? 1 : (rnd() < 0.5 ? -1 : 1);
            const step = rnd() < 0.75 ? 1 : 2;
            for (let k = 0; k < 4; k++) { if (k) idx = clampI(idx + dir * step); place(base + st + k, idx); }
            st += 4;
          } else {
            idx = st % 4 === 0 ? nearestTone(idx, cp) : clampI(idx + pick([-2, -1, 1, 2]));
            place(base + st, idx);
            st += st % 4 === 0 && rnd() < 0.35 ? 4 : 2;
          }
        }
      }
    }

    /* --- one section --- */
    function section(sid, bars, prog) {
      const cells = {};
      if (sid === 'solo') { soloSection(cells, bars, prog); return cells; }
      const breakPat = pick(BREAK);
      const rootAtBar = (b, half) => rootOf(prog[(b * 2 + (half || 0)) % prog.length]);
      let basePat = pick(BANK);
      let rhythm = null;
      for (let b = 0; b < bars; b++) {
        const base = b * SPB, last = b === bars - 1;
        const off = prog[(b * 2) % prog.length];
        const rp = rootAtBar(b);
        const rootAt = () => rp;
        switch (sid) {
          case 'metal': {
            let pat = b % 2 === 0 ? basePat : basePat.slice(0, 12) + pick(TAILS);
            if (last && bars > 1) pat = pat.slice(0, 12) + 'PP..';
            pat = withAccent(pat).split('').map((c, i) => (c === 'R' && i > 0 && rnd() < 0.12 ? 'M' : c)).join('');
            emit(cells, base, bars, pat, rootAt);
            break;
          }
          case 'metalcore': {
            if (b % 2 === 0 || !rhythm) rhythm = pick(CORE);
            let pat = rhythm;
            if (last && bars > 1) pat = pat.slice(0, 12) + pick(['PP..', 'P.P.', 'X...']);
            emit(cells, base, bars, withAccent(pat), rootAt);
            break;
          }
          case 'breakdown': {
            // the same groove on the open low root, again and again, with a heavier ending
            const pat = last ? pick(BREAK_END) : (b === bars - 2 && rnd() < 0.5 ? pick(BREAK) : breakPat);
            emit(cells, base, bars, pat, () => rootOf(0));
            break;
          }
          case 'chorus': {
            if (!rhythm) rhythm = pick(CHORUS);
            const r0 = rootAtBar(b, 0), r1 = rootAtBar(b, 1);
            emit(cells, base, bars, last && bars > 1 ? 'P.......P...P...' : rhythm, (i) => (i < 8 ? r0 : r1));
            break;
          }
          case 'thrash': {
            let pat = '';
            for (let beat = 0; beat < 4; beat++) pat += pick(['R.RR', 'R.RR', 'R.RR', 'RRRR', 'P.R.', 'R.R.', 'P.RR']);
            if (last && bars > 1) pat = pat.slice(0, 12) + 'RRRR';
            emit(cells, base, bars, withAccent(pat), rootAt);
            break;
          }
          case 'djent': {
            const grp = GROUPS[(b % 2 === 0 ? 0 : 1) + (o.seed % 3 === 0 ? 2 : 0)] || GROUPS[0];
            const pat = new Array(16).fill('.');
            let pos = 0;
            grp.forEach((len, gi) => {
              pat[pos] = gi === 0 ? 'P' : (rnd() < 0.2 ? 'P' : 'R');
              if (len >= 3 && rnd() < 0.35) pat[pos + 1] = 'R';
              if (len >= 4 && rnd() < 0.3) pat[pos + 2] = 'R';
              if (gi > 0 && rnd() < 0.15) pat[pos] = 'M';
              pos += len;
            });
            emit(cells, base, bars, pat.join(''), rootAt);
            break;
          }
          case 'doom': {
            const pat = new Array(16).fill('.');
            pat[0] = 'P';
            pat[8] = rnd() < 0.5 ? 'P' : 'R';
            if (rnd() < 0.5) pat[12] = 'M';
            if (rnd() < 0.3) pat[6] = 'R';
            emit(cells, base, bars, pat.join(''), rootAt);
            break;
          }
          case 'punk': {
            const r0 = rootAtBar(b, 0), r1 = rootAtBar(b, 1);
            let pat = 'P.P.P.P.P.P.P.P.';
            if (rnd() < 0.4) pat = 'P.P.PRP.P.P.PRP.';
            emit(cells, base, bars, pat, (i) => (i < 8 ? r0 : r1));
            break;
          }
          case 'blues': {
            const up = [7, 9, 10, 9];
            for (let beat = 0; beat < 4; beat++) {
              put(cells, base + beat * 4, [posLow(rp)], bars);
              put(cells, base + beat * 4 + 2, [posNear(rp + up[beat], rp - tun[0], 3)], bars);
            }
            break;
          }
          case 'arpeggio': {
            const ch = chordPcs(off);
            const r = rp - tun[0] > 7 && rp - 12 >= tun[0] ? rp - 12 : rp;
            const tones = [r, r + ch.fifth, r + 12, r + 12 + ch.third, r + 12 + ch.fifth];
            const pats = [[0, 1, 2, 3, 2, 1, 2, 1], [0, 2, 1, 2, 0, 2, 1, 2], [0, 1, 2, 3, 4, 3, 2, 1], [0, 1, 3, 1, 2, 1, 3, 1]];
            if (b === 0 || !rhythm) rhythm = pick(pats);
            rhythm.forEach((ti, k) => put(cells, base + k * 2, [posNear(tones[ti], r - tun[0] + 2, 1.5)], bars));
            break;
          }
          case 'rock': case 'funk': case 'lead': {
            const weights = sid === 'funk' ? W_FUNK : W_ROCK;
            const dens = sid === 'funk' ? 0.8 : (sid === 'lead' ? 0.6 : 0.55);
            if (!rhythm) rhythm = melodicRhythm(weights, dens);
            else if (b % 2 === 1 || last) rhythm = mutate(rhythm);
            let lo, hi, bias;
            if (sid === 'lead') {
              lo = tun[Math.max(0, n - 3)] + 3; hi = tun[n - 1] + MAXF; bias = -0.5;
            } else { lo = rp; hi = rp + (sid === 'funk' ? 12 : 14); bias = 1; }
            melodic(cells, base, bars, b, off, rhythm, lo, hi, bias, last);
            if (sid === 'rock' && !bass) {
              clearStep(cells, base);
              put(cells, base, powerChord(rp), bars);
            }
            break;
          }
          default: break;
        }
      }
      return cells;
    }

    /* --- assemble --- */
    const out = [];
    const heavy = !!style.heavy;
    const verseProg = progression(scaleId, 4, heavy);
    if (song) {
      // intro, two verses, the chorus three times, an optional breakdown and solo, outro
      const L = [2, 4, 8].includes(+o.bars) ? +o.bars : 4, half = Math.max(2, L / 2);
      const chorusStyle = heavy || styleId === 'rock' ? 'chorus' : (styleId === 'lead' ? 'arpeggio' : styleId);
      const chorusProg = progression(scaleId, 4, false);
      const chorus = { name: 'Chorus', bars: L, cells: section(chorusStyle, L, chorusProg) };
      const copy = (x) => ({ name: x.name, bars: x.bars, cells: Object.assign({}, x.cells) });
      const sec = (name, sid, bars, prog) => ({ name, bars, cells: section(sid, bars, prog) });
      out.push(sec('Intro', heavy || styleId === 'punk' ? (rnd() < 0.5 ? 'arpeggio' : styleId) : 'arpeggio', half, verseProg));
      out.push(sec('Verse 1', styleId, L, verseProg));
      out.push(chorus);
      out.push(sec('Verse 2', styleId, L, verseProg));
      out.push(copy(chorus));
      if (parts.breakdown) {
        const bd = sec('Breakdown', 'breakdown', L, verseProg);
        if (heavy && bpm >= 120) bd.bpm = Math.round(bpm / 2);      // half time: slow and heavy
        out.push(bd);
      }
      if (parts.solo) out.push(sec('Solo', 'solo', L, rnd() < 0.5 ? verseProg : chorusProg));
      out.push(copy(chorus));
      out.push(sec('Outro', styleId, half, verseProg));
      const last = out[out.length - 1], step = (last.bars - 1) * SPB;
      for (let i = step; i < last.bars * SPB; i++) clearStep(last.cells, i);
      put(last.cells, step, powerChord(rootOf(0)), last.bars);
    } else {
      const bars = Math.max(1, Math.min(8, o.bars || 4));
      out.push({ name: style.name, bars, cells: section(styleId, bars, progression(scaleId, bars, heavy)) });
    }
    return { sections: out, bpm, key, scaleId, styleId, styleName: style.name, dist: style.dist, song, parts };
  }

  g.Generator = { STYLES, parsePrompt, generate };
})(window);
