/* Audio analysis: decode an audio file, build a chromagram (pitch class energy over time),
   then estimate the key, matching scales and a chord timeline. Runs fully in the browser. */
(function (g) {
  'use strict';
  const T = g.Theory, pc = T.pc;
  const SR = 22050, N = 8192, HOP = 4096;          // ~0.37 s window, ~0.19 s hop
  const SEG = 3;                                    // hops per chord segment (~0.56 s)
  const FMIN = 80, FMAX = 1600;
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < h; k++) {
          const a = i + k, b = a + h;
          const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
          const nr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }

  // chroma of one frame: only spectral peaks count, frequency refined by parabolic interpolation
  function frameChroma(x, start, win, re, im, mag, out) {
    for (let i = 0; i < N; i++) { re[i] = x[start + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const kmin = Math.ceil(FMIN * N / SR), kmax = Math.floor(FMAX * N / SR);
    for (let k = kmin - 1; k <= kmax + 1; k++) mag[k] = Math.hypot(re[k], im[k]);
    out.fill(0);
    let maxM = 0;
    for (let k = kmin; k <= kmax; k++) if (mag[k] > maxM) maxM = mag[k];
    if (maxM <= 0) return;
    for (let k = kmin; k <= kmax; k++) {
      const b = mag[k];
      if (b < maxM * 0.05 || b <= mag[k - 1] || b < mag[k + 1]) continue;
      const a = mag[k - 1], c = mag[k + 1], d = a - 2 * b + c;
      const delta = d !== 0 ? 0.5 * (a - c) / d : 0;
      const f = (k + delta) * SR / N;
      const midi = 69 + 12 * Math.log2(f / 440);
      out[pc(Math.round(midi))] += Math.sqrt(b / maxM);
    }
  }

  const norm = (v) => { const s = v.reduce((a, b) => a + b, 0); return s ? v.map((x) => x / s) : v; };
  function corr(a, b) {
    const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length;
    let n = 0, da = 0, db = 0;
    for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
    return da && db ? n / Math.sqrt(da * db) : 0;
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  async function analyze(file, opts, progress) {
    const ab = await file.arrayBuffer();
    const ac = new (g.AudioContext || g.webkitAudioContext)();
    let buf;
    try { buf = await ac.decodeAudioData(ab); } finally { if (ac.close) ac.close(); }
    const dur = Math.min(buf.duration, 600);
    const off = new OfflineAudioContext(1, Math.ceil(dur * SR), SR);
    const src = off.createBufferSource();
    src.buffer = buf; src.connect(off.destination); src.start();
    let x = (await off.startRendering()).getChannelData(0);
    let offset = 0;
    if (opts.range) {                               // analyze only a part, e.g. the loop A-B
      offset = Math.max(0, opts.range.start);
      x = x.subarray(Math.floor(offset * SR), Math.min(x.length, Math.floor(opts.range.end * SR)));
    }

    const frames = Math.floor((x.length - N) / HOP) + 1;
    if (frames < 4) throw new Error('audio is too short');
    const win = new Float64Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
    const re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(N / 2 + 2);
    const chroma = [], rms = new Float32Array(frames), tmp = new Float64Array(12);
    for (let f = 0; f < frames; f++) {
      const st = f * HOP;
      let e = 0;
      for (let i = 0; i < N; i += 4) e += x[st + i] * x[st + i];
      rms[f] = Math.sqrt(e / (N / 4));
      frameChroma(x, st, win, re, im, mag, tmp);
      chroma.push(Array.from(tmp));
      if (f % 30 === 0) { if (progress) progress(f / frames); await tick(); }
    }
    const meanRms = rms.reduce((a, b) => a + b, 0) / frames;
    const live = chroma.map((c, i) => rms[i] > meanRms * 0.15 && c.some((v) => v > 0));
    const nc = chroma.map((c, i) => (live[i] ? norm(c) : null));

    // global chroma
    const gl = new Array(12).fill(0);
    nc.forEach((c) => { if (c) for (let i = 0; i < 12; i++) gl[i] += c[i]; });
    const glN = norm(gl);

    // key (Krumhansl-Schmuckler)
    let key = { root: 0, mode: 'major', r: -2 };
    for (let r = 0; r < 12; r++) {
      const rot = (arr) => arr.map((_, i) => arr[pc(i - r)]);
      const cM = corr(glN, rot(MAJ)), cm = corr(glN, rot(MIN));
      if (cM > key.r) key = { root: r, mode: 'major', r: cM };
      if (cm > key.r) key = { root: r, mode: 'minor', r: cm };
    }

    // scales: energy inside the scale beyond what chance would give, plus a tonic bonus
    const scales = [];
    for (let r = 0; r < 12; r++) {
      for (const sc of T.SCALES) {
        if (!opts.enabledScales.includes(sc.id)) continue;
        const set = T.scalePcs(r, sc);
        const frac = set.reduce((a, p) => a + glN[p], 0);
        const chance = set.length / 12;
        const score = (frac - chance) / (1 - chance) + 0.25 * glN[r] + 0.1 * (glN[pc(r + 7)] || 0);
        scales.push({ root: r, scale: sc, frac, score });
      }
    }
    scales.sort((a, b) => b.score - a.score);
    const topScales = scales.slice(0, 12);
    const bestSet = topScales.length ? new Set(T.scalePcs(topScales[0].root, topScales[0].scale)) : null;

    // chords: cosine similarity of segment chroma with chord templates
    const tpl = [];
    for (let r = 0; r < 12; r++) {
      for (const ch of T.CHORDS) {
        if (!opts.enabledChords.includes(ch.id)) continue;
        const v = new Array(12).fill(0);
        ch.iv.forEach((iv, i) => { v[pc(r + iv)] = i === 0 ? 1.3 : 1; });
        const len = Math.hypot(...v);
        tpl.push({ root: r, ch, v: v.map((q) => q / len), pcs: T.chordPcs(r, ch) });
      }
    }
    const segs = [];
    for (let s = 0; s + SEG <= frames; s += SEG) {
      const acc = new Array(12).fill(0);
      let cnt = 0;
      for (let f = s; f < s + SEG; f++) if (nc[f]) { cnt++; for (let i = 0; i < 12; i++) acc[i] += nc[f][i]; }
      if (cnt < 2) { segs.push(null); continue; }
      const len = Math.hypot(...acc);
      let best = null, bs = 0;
      for (const t of tpl) {
        let d = 0;
        for (let i = 0; i < 12; i++) d += acc[i] * t.v[i];
        d /= len;
        if (bestSet && t.pcs.every((p) => bestSet.has(p))) d += 0.04;
        if (t.ch.id === '5' || t.ch.id.startsWith('sus')) d -= 0.05;
        if (d > bs) { bs = d; best = t; }
      }
      segs.push(bs > 0.55 ? { root: best.root, id: best.ch.id } : null);
    }
    const same = (a, b) => (a === null && b === null) || (a && b && a.root === b.root && a.id === b.id);
    for (let i = 1; i < segs.length - 1; i++) {    // single odd segment between two equal ones
      if (!same(segs[i], segs[i - 1]) && same(segs[i - 1], segs[i + 1])) segs[i] = segs[i - 1];
    }
    const segDur = (HOP * SEG) / SR;
    let runs = [];
    segs.forEach((c, i) => {
      const last = runs[runs.length - 1];
      if (last && same(last.c, c)) last.dur += segDur;
      else runs.push({ c, start: i * segDur, dur: segDur });
    });
    const merged = [];                              // absorb very short runs into the previous one
    for (const r of runs) {
      if (merged.length && r.dur < 0.6) merged[merged.length - 1].dur += r.dur;
      else if (merged.length && same(merged[merged.length - 1].c, r.c)) merged[merged.length - 1].dur += r.dur;
      else merged.push(r);
    }
    const chords = merged.map((r) => ({ root: r.c ? r.c.root : null, id: r.c ? r.c.id : null, start: r.start + offset, dur: r.dur }));

    const hist = new Map();
    let total = 0;
    for (const c of chords) {
      if (c.root === null) continue;
      const k = c.root + ':' + c.id;
      hist.set(k, (hist.get(k) || 0) + c.dur);
      total += c.dur;
    }
    const usage = [...hist.entries()].map(([k, d]) => {
      const [root, id] = k.split(':');
      return { root: +root, id, frac: total ? d / total : 0 };
    }).sort((a, b) => b.frac - a.frac).slice(0, 12);

    return { duration: opts.range ? x.length / SR : dur, key, chroma: glN, scales: topScales, chords, usage, segDur };
  }

  g.AudioAnalysis = { analyze };
})(window);
