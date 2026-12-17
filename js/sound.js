/* Sound: Karplus-Strong plucked strings, metronome and optional distortion */
(function (g) {
  'use strict';

  let ctx = null, master, clean, dist;
  let distOn = false;
  const cache = new Map();
  const voices = {};

  function curve(k) {
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      c[i] = Math.tanh(x * k);
    }
    return c;
  }

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(comp);
    comp.connect(ctx.destination);

    clean = ctx.createGain();
    clean.connect(master);

    const pre = ctx.createGain();
    pre.gain.value = 5;
    const shaper = ctx.createWaveShaper();
    shaper.curve = curve(3);
    shaper.oversample = '4x';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    const post = ctx.createGain();
    post.gain.value = 0.35;
    pre.connect(shaper); shaper.connect(lp); lp.connect(post); post.connect(master);
    dist = pre;
    return ctx;
  }

  function pluck(midi) {
    if (cache.has(midi)) return cache.get(midi);
    const sr = ctx.sampleRate;
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const N = Math.max(2, Math.round(sr / f));
    const len = Math.floor(sr * (midi < 40 ? 3 : 2.2));
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const ring = new Float32Array(N);
    let prev = 0;
    for (let i = 0; i < N; i++) {      // smoothed noise
      const r = Math.random() * 2 - 1;
      prev = prev * 0.5 + r * 0.5;
      ring[i] = prev;
    }
    let p = 0, peak = 0;
    for (let i = 0; i < len; i++) {
      const a = ring[p], b = ring[(p + 1) % N];
      d[i] = a;
      ring[p] = (a + b) * 0.5 * 0.9985;
      p = (p + 1) % N;
      if (Math.abs(a) > peak) peak = Math.abs(a);
    }
    const k = peak ? 0.9 / peak : 1;
    for (let i = 0; i < len; i++) d[i] *= k;
    const entry = { buf, rate: f / (sr / N) };   // pitch correction, because N is an integer
    cache.set(midi, entry);
    return entry;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  function play(midi, when, stringIdx, vel) {
    init();
    const t = Math.max(when || 0, ctx.currentTime);
    const v = voices[stringIdx];
    if (v) {
      try {
        v.gain.gain.cancelScheduledValues(t);
        v.gain.gain.setValueAtTime(v.gain.gain.value, t);
        v.gain.gain.linearRampToValueAtTime(0, t + 0.04);
        v.src.stop(t + 0.05);
      } catch (e) { /* already stopped */ }
    }
    const { buf, rate } = pluck(midi);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = 0.55 * (vel || 1);
    src.connect(gain);
    gain.connect(distOn ? dist : clean);
    src.start(t);
    voices[stringIdx] = { src, gain };
  }

  // level 0..1; returns the oscillator so that a click scheduled ahead can be cancelled (seek, pause)
  function click(when, accent, level) {
    init();
    const o = ctx.createOscillator();
    const gn = ctx.createGain();
    const peak = 0.25 * (level === undefined ? 1 : Math.max(0.001, level));
    o.frequency.value = accent ? 1600 : 1100;
    gn.gain.setValueAtTime(0.0001, when);
    gn.gain.exponentialRampToValueAtTime(peak, when + 0.002);
    gn.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    o.connect(gn); gn.connect(master);
    o.start(when); o.stop(when + 0.06);
    return o;
  }

  function silence() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const k in voices) {
      try {
        voices[k].gain.gain.cancelScheduledValues(t);
        voices[k].gain.gain.setValueAtTime(voices[k].gain.gain.value, t);
        voices[k].gain.gain.linearRampToValueAtTime(0, t + 0.05);
        voices[k].src.stop(t + 0.06);
      } catch (e) { /* ignore */ }
      delete voices[k];
    }
  }

  g.Sound = { init, now, play, click, silence, setDist: (b) => { distOn = !!b; } };
})(window);
