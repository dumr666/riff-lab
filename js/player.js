/* Music player for practicing along: waveform, numbered markers (1-9), A-B loop and
   slow-down / speed-up with pitch preserved (HTMLMediaElement.preservesPitch). */
(function (g) {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const fmt = (t) => {
    if (!isFinite(t)) t = 0;
    return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  };
  const METRO = { on: false, sub: 1, vol: 0.7, countIn: false };
  const TRAINER = { on: false, start: 70, target: 100, step: 5, every: 2 };
  const fresh = (name) => ({ name: name || '', media: '', markers: [], loop: { a: null, b: null, on: false }, rate: 1, vol: 0.8,
    tempo: [], metro: Object.assign({}, METRO), trainer: Object.assign({}, TRAINER) });
  const A = g.Sound;
  const LOOP_LEN = 30;      // pressing A starts a loop of this many seconds (B moves the end)

  const audio = document.querySelector('#plVideo');   // a <video> element plays audio files too
  audio.preload = 'auto';
  let file = null, url = null, peaks = null, d = fresh();
  let host = { changed() {}, analyze() {}, toast() {}, loaded() {} };
  let drag = null;       // {x0, a, b, moved}
  let raf = 0;

  const dur = () => (isFinite(audio.duration) ? audio.duration : 0);
  const loopOk = () => d.loop.a !== null && d.loop.b !== null && d.loop.b > d.loop.a;
  const emit = () => { host.changed(JSON.parse(JSON.stringify(d))); };
  // markers are always numbered in time order: 1 is the earliest, so 2 can never come before 1
  const renumber = () => { d.markers.sort((a, b) => a.t - b.t).forEach((m, i) => { m.n = i + 1; }); };

  function setRate(r) {
    d.rate = Math.max(0.05, Math.min(1.5, Math.round(r * 100) / 100));
    audio.playbackRate = d.rate;
    audio.preservesPitch = true;               // keep the pitch when speed changes
    audio.webkitPreservesPitch = true;
    audio.mozPreservesPitch = true;
  }

  /* ---------- tempo map and metronome ----------
     d.tempo = [{t, bpm, num, den}] sorted by time. A tempo holds from its time until the next one,
     and the first one also reaches back to the start of the track. The clicks are scheduled on the
     Web Audio clock from the media time, so they follow seeking, the loop and the playback speed. */
  const sortTempo = () => d.tempo.sort((a, b) => a.t - b.t);
  const beatLen = (m) => 60 / m.bpm;                    // one beat of the time signature, in media seconds
  function tempoAt(t) {
    let m = d.tempo[0] || null;
    for (const x of d.tempo) { if (x.t <= t + 1e-6) m = x; else break; }
    return m;
  }
  // clicks between two media times; level 0 = beat 1 of a bar, 1 = the other beats, 2 = subdivisions
  function clicksBetween(t0, t1) {
    const out = [], sub = d.metro.sub || 1;
    d.tempo.forEach((m, i) => {
      const end = i + 1 < d.tempo.length ? d.tempo[i + 1].t : Infinity;
      const a = Math.max(t0, i === 0 ? -Infinity : m.t), b = Math.min(t1, end);
      if (a >= b) return;
      const sl = beatLen(m) / sub;
      for (let k = Math.ceil((a - m.t) / sl - 1e-7); ; k++) {
        const t = m.t + k * sl;
        if (t >= b - 1e-7) break;
        if (t < 0) continue;
        const beat = Math.floor(k / sub);
        out.push({ t, level: ((k % sub) + sub) % sub ? 2 : (((beat % m.num) + m.num) % m.num === 0 ? 0 : 1) });
      }
    });
    return out;
  }
  // where the play head is: beat of the bar (0 = beat 1), beats per bar, how far into the beat (0..1)
  function beatAt(t) {
    const m = tempoAt(t);
    if (!m) return null;
    const x = (t - m.t) / beatLen(m), k = Math.floor(x + 1e-7);
    return { beat: ((k % m.num) + m.num) % m.num, num: m.num, frac: x - k, m };
  }

  let mtimer = 0, until = -1, lastNow = 0, pending = [], countPending = [], counting = 0;
  const level = (lv) => d.metro.vol * (lv === 2 ? 0.45 : 1);
  const stopAll = (list) => { const now = A.now(); for (const p of list) if (p.when > now - 0.001) { try { p.o.stop(0); } catch (e) { /* done */ } } };
  function cancelClicks() { stopAll(pending); pending = []; until = -1; }
  function metroTick() {
    if (!d.metro.on || audio.paused || !d.tempo.length) return;
    A.init();
    const now = audio.currentTime, rate = audio.playbackRate || 1;
    if (until < 0 || now < lastNow - 0.05 || now > until + 0.3) until = now;     // started, looped or jumped
    lastNow = now;
    let horizon = now + 0.15 * rate;                                             // 150 ms ahead
    if (loopOk() && d.loop.on && now < d.loop.b) horizon = Math.min(horizon, d.loop.b - 0.05);   // no click right before the jump back
    if (horizon <= until) return;
    const ctxNow = A.now();
    for (const e of clicksBetween(until, horizon)) {
      const when = ctxNow + (e.t - now) / rate;
      if (when < ctxNow - 0.005) continue;
      pending.push({ when, o: A.click(Math.max(when, ctxNow), e.level === 0, level(e.level)) });
    }
    pending = pending.filter((p) => p.when > ctxNow - 0.3);
    until = horizon;
  }
  function metroRun() {
    clearInterval(mtimer); mtimer = 0;
    cancelClicks();
    if (d.metro.on && !audio.paused && file) { metroTick(); mtimer = setInterval(metroTick, 25); }
  }
  function toggleMetro() {
    if (!file) return;
    d.metro.on = !d.metro.on;
    if (d.metro.on) A.init();
    if (d.metro.on && !d.tempo.length) host.toast('Play the track and tap T along on the beat, starting on beat 1');
    metroRun(); emit(); ui();
  }

  // one bar of clicks on the beat grid, then playback starts exactly in time. play() takes a moment to really
  // start, so it is called that much earlier; the delay is measured every time and averaged.
  let playLatency = 0.12;
  function countIn(at, then) {
    const m = tempoAt(at);
    if (!m) { then(); return; }
    A.init();
    const rate = d.rate || 1, blm = beatLen(m), b = beatAt(at);
    let start = at, next;
    if (b.frac < 0.12) { next = at - b.frac * blm; start = Math.max(0, next); }       // just after a beat: start on it
    else if (b.frac > 0.97) { next = at + (1 - b.frac) * blm; start = next; }
    else next = at + (1 - b.frac) * blm;                                             // the first beat that will be heard
    const first = next - m.num * blm, t0 = A.now() + 0.08;
    for (let i = 0; i < m.num; i++) {
      const when = t0 + (i * blm) / rate;
      countPending.push({ when, o: A.click(when, i === 0, Math.max(0.4, d.metro.vol)) });
    }
    const tStart = t0 + (start - first) / rate;                                      // when the music has to be heard
    if (d.metro.on && start === next) {                                              // the metronome's own first click
      const bb = beatAt(next + 1e-4);
      countPending.push({ when: tStart, o: A.click(tStart, bb && bb.beat === 0, level(0)) });
    }
    if (Math.abs(audio.currentTime - start) > 0.002) audio.currentTime = start;
    clearTimeout(counting);
    counting = setTimeout(() => {
      counting = 0; countPending = [];
      const t = performance.now();
      audio.addEventListener('playing', () => {
        const got = (performance.now() - t) / 1000;
        if (got > 0 && got < 0.5) playLatency = playLatency * 0.6 + got * 0.4;
      }, { once: true });
      then();
    }, Math.max(0, (tStart - A.now() - playLatency) * 1000));
    $('#plBeat b').textContent = 'count-in';
  }
  function stopCountIn() {
    if (!counting) return false;
    clearTimeout(counting); counting = 0;
    stopAll(countPending); countPending = [];
    ui();
    return true;
  }

  // speed trainer: the loop gets faster by a step every few rounds, up to the target
  let loops = 0;
  function trainerStart() {
    loops = 0;
    if (d.trainer.on) { setRate(d.trainer.start / 100); host.toast('Speed trainer: ' + d.trainer.start + ' % → ' + d.trainer.target + ' %'); }
  }
  function trainerStep() {
    const tr = d.trainer;
    if (!tr.on) return;
    loops++;
    if (loops % tr.every === 0 && Math.round(d.rate * 100) < tr.target) {
      setRate(Math.min(tr.target, Math.round(d.rate * 100) + tr.step) / 100);
      host.toast('Speed ' + Math.round(d.rate * 100) + ' %');
      emit();
    }
  }
  function loopWrap() {
    trainerStep();
    if (d.metro.countIn && d.tempo.length) {
      audio.pause();
      audio.currentTime = d.loop.a;
      countIn(d.loop.a, () => audio.play());
    } else audio.currentTime = d.loop.a;
    ui();
  }

  // tap tempo: tap T on every beat (the first tap is beat 1); a line fitted through the taps gives tempo and phase
  let taps = [];
  function tap() {
    if (!file) return;
    if (audio.paused) { host.toast('Play the track, then tap T on every beat, starting on beat 1'); return; }
    const pn = performance.now(), rate = audio.playbackRate || 1;
    if (taps.length && pn - taps[taps.length - 1].pn > 2500) taps = [];
    taps.push({ pn, mt: audio.currentTime });
    flash(taps.length === 1);
    if (taps.length < 4) { showBeat(); return; }
    const x0 = taps[0], ys = taps.map((p) => x0.mt + ((p.pn - x0.pn) / 1000) * rate);
    const n = ys.length, mi = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0;
    ys.forEach((y, i) => { sxy += (i - mi) * (y - my); sxx += (i - mi) * (i - mi); });
    const bl = sxy / sxx, t0 = Math.max(0, my - bl * mi);
    if (!(bl > 0.15 && bl < 2.5)) return;                                      // 24 to 400 BPM
    let bpm = 60 / bl;
    bpm = Math.abs(bpm - Math.round(bpm)) < 0.35 ? Math.round(bpm) : Math.round(bpm * 2) / 2;
    let m = taps.mark && d.tempo.includes(taps.mark) ? taps.mark : null;
    if (!m) {
      const prev = tempoAt(t0);
      d.tempo = d.tempo.filter((x) => Math.abs(x.t - t0) > 1.5);              // tapping right at a tempo change replaces it
      m = { t: t0, bpm, num: prev ? prev.num : 4, den: prev ? prev.den : 4 };
      d.tempo.push(m);
      taps.mark = m;
    }
    m.t = t0; m.bpm = bpm;
    sortTempo(); cancelClicks(); emit(); ui();
    if (n === 4) host.toast('♩ ' + bpm + ' BPM from ' + fmt(t0) + '. Keep tapping to refine it.');
  }
  function flash(one) {
    const el = $('#plBeat');
    flash.at = performance.now();
    el.classList.add('on'); el.classList.toggle('one', !!one);
  }
  function showBeat() {
    const el = $('#plBeat');
    if (!el || counting) return;
    const now = performance.now();
    const tapping = taps.length && taps.length < 4 && now - taps[taps.length - 1].pn < 2500;
    const b = d.tempo.length && file ? beatAt(audio.currentTime) : null;
    el.querySelector('b').textContent = tapping ? 'tap ' + taps.length : b ? (b.beat + 1) + ' / ' + b.num : '';
    if (now - (flash.at || 0) < 110) return;                 // a tap is lighting the dot
    const lit = !!b && !!d.metro.on && !audio.paused && b.frac < 0.2;
    el.classList.toggle('on', lit);
    el.classList.toggle('one', lit && b.beat === 0);
  }

  /* ---------- waveform ---------- */
  function draw() {
    const cv = $('#plWave');
    if (!cv || $('#player').hidden) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement);
    const col = (n) => css.getPropertyValue(n).trim();
    c.clearRect(0, 0, w, h);
    const D = dur() || 1, x = (t) => (t / D) * w;
    // loop region (or the one being dragged)
    let la = d.loop.a, lb = d.loop.b, lon = d.loop.on;
    if (drag && drag.moved && !drag.edge) { la = drag.a; lb = drag.b; lon = true; }
    if (la !== null && lb !== null && lb > la) {
      c.fillStyle = lon ? 'rgba(255,157,61,.22)' : 'rgba(139,146,165,.18)';
      c.fillRect(x(la), 0, x(lb) - x(la), h);
    }
    // peaks
    if (peaks) {
      c.fillStyle = col('--blue');
      const n = peaks.length;
      for (let px = 0; px < w; px++) {
        const p = peaks[Math.min(n - 1, Math.floor((px / w) * n))];
        const bh = Math.max(1, p * (h - 8));
        c.fillRect(px, (h - bh) / 2, 1, bh);
      }
    } else {
      c.fillStyle = col('--line');
      c.fillRect(0, h / 2, w, 1);
    }
    // markers
    c.font = '600 11px system-ui, sans-serif';
    for (const m of d.markers) {
      c.fillStyle = col('--green');
      c.fillRect(x(m.t), 0, 1.5, h);
      c.fillText(String(m.n), x(m.t) + 3, 11);
    }
    // tempo changes (violet) and bar lines along the bottom edge
    if (d.tempo.length) {
      const vi = col('--violet');
      c.fillStyle = vi;
      d.tempo.forEach((m, i) => {
        const end = i + 1 < d.tempo.length ? d.tempo[i + 1].t : D, bar = beatLen(m) * m.num;
        if ((bar / D) * w < 6) return;
        let t = i === 0 ? m.t - Math.floor(m.t / bar) * bar : m.t;
        c.globalAlpha = 0.6;
        for (; t < end; t += bar) c.fillRect(x(t), h - 6, 1, 6);
        c.globalAlpha = 1;
      });
      c.strokeStyle = vi; c.setLineDash([3, 3]); c.lineWidth = 1.5;
      for (const m of d.tempo) {
        c.beginPath(); c.moveTo(x(m.t) + 0.5, 0); c.lineTo(x(m.t) + 0.5, h); c.stroke();
        c.fillText('♩' + m.bpm, x(m.t) + 3, h - 8);
      }
      c.setLineDash([]);
    }
    // loop edges
    c.fillStyle = col('--accent');
    if (la !== null) { c.fillRect(x(la), 0, 2, h); c.fillRect(x(la) - 3, 0, 8, 9); c.fillRect(x(la) - 3, h - 9, 8, 9); }
    if (lb !== null) { c.fillRect(x(lb) - 2, 0, 2, h); c.fillRect(x(lb) - 6, 0, 8, 9); c.fillRect(x(lb) - 6, h - 9, 8, 9); }
    // playhead
    c.fillStyle = '#fff';
    c.fillRect(x(audio.currentTime), 0, 1.5, h);
  }

  function computePeaks(f) {
    return f.arrayBuffer().then((ab) => {
      const ac = new (g.AudioContext || g.webkitAudioContext)();
      return ac.decodeAudioData(ab).then((buf) => {
        if (ac.close) ac.close();
        const ch = buf.getChannelData(0), N = 2400, step = Math.max(1, Math.floor(ch.length / N));
        const out = new Float32Array(N);
        let mx = 0;
        for (let i = 0; i < N; i++) {
          let m = 0;
          for (let j = i * step, e = Math.min(ch.length, j + step); j < e; j += 4) { const v = Math.abs(ch[j]); if (v > m) m = v; }
          out[i] = m; if (m > mx) mx = m;
        }
        if (mx > 0) for (let i = 0; i < N; i++) out[i] /= mx;
        return out;
      });
    });
  }

  /* ---------- UI refresh ---------- */
  function ui() {
    $('#plName').textContent = d.name || '';
    $('#plNeed').hidden = !!file || !d.name;
    const hasVideo = !!file && audio.videoWidth > 0;
    $('#videoDock').hidden = !hasVideo;
    $('#dockSplit').hidden = !hasVideo;
    $('#plPlay').textContent = audio.paused ? '▶' : '⏸';
    $('#plTime').textContent = fmt(audio.currentTime) + ' / ' + fmt(dur());
    $('#plRate').value = Math.round(d.rate * 100);
    $('#plRateTxt').textContent = Math.round(d.rate * 100) + '%';
    $('#plVol').value = Math.round(d.vol * 100);
    document.querySelectorAll('#player [data-r]').forEach((b) => b.classList.toggle('on', Math.abs(+b.dataset.r / 100 - d.rate) < 0.001));
    $('#plLoop').classList.toggle('on', d.loop.on && loopOk());
    $('#plLoopTxt').textContent = (d.loop.a !== null ? 'A ' + fmt(d.loop.a) : 'A –') + '  ' + (d.loop.b !== null ? 'B ' + fmt(d.loop.b) : 'B –')
      + (d.trainer.on ? '  · trainer → ' + d.trainer.target + ' %' : '');
    $('#plTempo').innerHTML = d.tempo.map((m, i) =>
      `<button class="mbtn tk" data-menu="#tempoEdit" data-ti="${i}" title="Edit this tempo change (drag it on the waveform to move it)"><b>♩${m.bpm}</b>${m.num}/${m.den} · ${fmt(m.t)}</button>`).join('')
      || '<span class="mut">tap T on the beat</span>';
    $('#plMetro').classList.toggle('on', !!d.metro.on);
    $('#mSub').value = String(d.metro.sub); $('#mVol').value = Math.round(d.metro.vol * 100); $('#mCount').checked = !!d.metro.countIn;
    $('#trOn').checked = !!d.trainer.on; $('#trStart').value = String(d.trainer.start); $('#trTarget').value = String(d.trainer.target);
    $('#trStep').value = String(d.trainer.step); $('#trEvery').value = String(d.trainer.every);
    showBeat();
    $('#plAnalyze').textContent = loopOk() ? 'Analyze A–B' : 'Analyze track';
    $('#plAnalyze').disabled = !file;
    $('#plMarks').innerHTML = d.markers.map((m) =>
      `<span class="mk" data-n="${m.n}" title="Jump to ${fmt(m.t)} (key ${m.n}), Shift+${m.n} moves it here"><b>${m.n}</b> ${fmt(m.t)}<i data-del="${m.n}">✕</i></span>`).join('')
      || '<span class="mut">No markers yet: press M while the music plays.</span>';
    draw();
  }

  function frame() {
    raf = 0;
    if (loopOk() && d.loop.on && !audio.paused) {
      const t = audio.currentTime;
      if (t >= d.loop.b - 0.02 && t < d.loop.b + 1) loopWrap();
    }
    showBeat();
    $('#plTime').textContent = fmt(audio.currentTime) + ' / ' + fmt(dur());
    draw();
    if (!audio.paused) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  /* ---------- actions ---------- */
  const toggle = () => {
    if (!file || stopCountIn()) return;
    if (!audio.paused) { audio.pause(); return; }
    if (d.metro.countIn && d.tempo.length) countIn(audio.currentTime, () => audio.play());
    else audio.play();
  };
  const seek = (t) => { audio.currentTime = Math.max(0, Math.min(dur() || t, t)); ui(); };
  // M adds a marker; Shift+N moves marker N here (or adds one if N does not exist yet). Numbers follow the time order.
  function addMarker(n) {
    if (!file) return;
    const t = audio.currentTime;
    if (d.markers.some((m) => Math.abs(m.t - t) < 0.05)) return;
    let m = n ? d.markers.find((x) => x.n === n) : null;
    if (m) m.t = t;
    else if (d.markers.length >= 9) { host.toast('All 9 markers are used (✕ removes one)'); return; }
    else { m = { n: 0, t }; d.markers.push(m); }
    renumber();
    host.toast('Marker ' + m.n + ' at ' + fmt(t));
    emit(); ui();
  }
  function jump(n) {
    const m = d.markers.find((x) => x.n === n);
    if (!m || !file) return;
    audio.currentTime = m.t;
    audio.play();
    ui();
  }
  // A starts a new loop here, LOOP_LEN seconds long; B then sets the exact end
  function setA() {
    const D = dur(), a = Math.min(audio.currentTime, Math.max(0, D - 1));
    d.loop = { a, b: D ? Math.min(D, a + LOOP_LEN) : a + LOOP_LEN, on: true };
    if (d.trainer.on) trainerStart();
    host.toast('Loop ' + fmt(d.loop.a) + '–' + fmt(d.loop.b) + ' · press B to set the end');
    emit(); ui();
  }
  function setB() {
    const t = audio.currentTime;
    if (d.loop.a === null) d.loop.a = 0;
    if (t <= d.loop.a) { host.toast('B must be after A'); return; }
    d.loop.b = t; d.loop.on = true; emit(); ui();
  }
  function toggleLoop() {
    if (!loopOk()) { host.toast('Press A to start a loop, or drag on the waveform'); return; }
    d.loop.on = !d.loop.on; emit(); ui();
  }
  function clearLoop() { d.loop = { a: null, b: null, on: false }; emit(); ui(); }

  function loadFile(f, opts) {
    if (url) URL.revokeObjectURL(url);
    audio.pause();
    file = f;
    if (d.name !== f.name) { d = fresh(f.name); setRate(1); }
    url = URL.createObjectURL(f);
    audio.src = url;
    setRate(d.rate);
    audio.volume = d.vol;
    peaks = null;
    $('#player').hidden = false;
    if (opts && opts.media) d.media = opts.media;
    ui(); emit();
    if (!(opts && opts.media)) host.loaded(f);
    computePeaks(f).then((p) => { if (file === f) { peaks = p; draw(); } }).catch(() => { /* still playable */ });
  }
  function setMedia(rel) { d.media = rel; emit(); ui(); }
  function close() {
    stopCountIn();
    audio.pause(); audio.removeAttribute('src'); audio.load();
    if (url) URL.revokeObjectURL(url);
    url = null; file = null; peaks = null;
    $('#player').hidden = true;
  }

  /* ---------- keyboard (called by the app when the tab editor is not focused) ---------- */
  // Left/Right: a tap nudges 0.25 s; holding the key keeps scrubbing and gets faster the longer it is held
  let scrub = null, scrubRaf = 0;
  function startScrub(dir) {
    stopScrub();
    audio.currentTime = Math.max(0, Math.min(dur(), audio.currentTime + dir * 0.25));
    scrub = { dir, start: performance.now(), last: performance.now() };
    scrubRaf = requestAnimationFrame(scrubTick);
    ui();
  }
  function scrubTick(now) {
    if (!scrub) return;
    const hold = (now - scrub.start) / 1000;
    if (hold > 0.3) {
      const speed = 2 + Math.min(22, (hold - 0.3) * 6);       // seconds of media per second, 2x up to 24x
      audio.currentTime = Math.max(0, Math.min(dur(), audio.currentTime + scrub.dir * speed * ((now - scrub.last) / 1000)));
      $('#plTime').textContent = fmt(audio.currentTime) + ' / ' + fmt(dur());
      draw();
    }
    scrub.last = now;
    scrubRaf = requestAnimationFrame(scrubTick);
  }
  function stopScrub() {
    if (!scrub) return;
    scrub = null;
    cancelAnimationFrame(scrubRaf);
    ui();
  }
  function handleKeyUp(e) {
    if (scrub && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) stopScrub();
  }

  function handleKey(e) {
    if (!file || e.ctrlKey || e.metaKey || e.altKey) return false;
    const dg = /^Digit([1-9])$/.exec(e.code);
    if (dg) { if (e.shiftKey) addMarker(+dg[1]); else jump(+dg[1]); return true; }
    switch (e.key) {
      case ' ': toggle(); return true;
      case 'm': case 'M': addMarker(); return true;
      case 'a': case 'A': case '[': setA(); return true;
      case 'b': case 'B': case ']': setB(); return true;
      case 'ArrowLeft': if (!e.repeat) startScrub(-1); return true;
      case 'ArrowRight': if (!e.repeat) startScrub(1); return true;
      case 'ArrowUp': setRate(d.rate + 0.05); emit(); ui(); return true;
      case 'ArrowDown': setRate(d.rate - 0.05); emit(); ui(); return true;
      case 'l': case 'L': toggleLoop(); return true;
      case 't': case 'T': if (!e.repeat) tap(); return true;
      case 'c': case 'C': toggleMetro(); return true;
      case ',': seek(audio.currentTime - 5); return true;
      case '.': seek(audio.currentTime + 5); return true;
      case '-': setRate(d.rate - 0.05); emit(); ui(); return true;
      case '=': case '+': setRate(d.rate + 0.05); emit(); ui(); return true;
      default: return false;
    }
  }

  /* ---------- init ---------- */
  function init(h) {
    host = Object.assign(host, h);
    $('#plPlay').onclick = toggle;
    $('#plSetA').onclick = setA;
    $('#plSetB').onclick = setB;
    $('#plLoop').onclick = toggleLoop;
    $('#plClearLoop').onclick = clearLoop;
    $('#plAddMark').onclick = () => addMarker();
    $('#plClose').onclick = close;
    $('#plAnalyze').onclick = () => file && host.analyze(file, loopOk() ? { start: d.loop.a, end: d.loop.b } : null);
    $('#plRate').oninput = (e) => { setRate(e.target.value / 100); emit(); ui(); };
    $('#plVol').oninput = (e) => { d.vol = e.target.value / 100; audio.volume = d.vol; emit(); };
    document.querySelectorAll('#player [data-r]').forEach((b) => { b.onclick = () => { setRate(+b.dataset.r / 100); emit(); ui(); }; });
    $('#plAudioIn').onchange = (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) loadFile(f);
    };
    $('#plMarks').addEventListener('click', (e) => {
      if (e.target.dataset.del) {
        d.markers = d.markers.filter((m) => m.n !== +e.target.dataset.del);
        renumber(); emit(); ui();
      } else {
        const mk = e.target.closest('.mk');
        if (mk) jump(+mk.dataset.n);
      }
    });
    const cv = $('#plWave');
    const tAt = (ev) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * dur(); };
    // what is under the pointer: a loop edge, a marker or nothing (6 px tolerance)
    const hitAt = (ev) => {
      const r = cv.getBoundingClientRect(), px = ev.clientX - r.left, D = dur() || 1;
      const near = (t) => t !== null && Math.abs(px - (t / D) * r.width) <= 6;
      if (near(d.loop.a)) return { kind: 'a' };
      if (near(d.loop.b)) return { kind: 'b' };
      const m = d.markers.find((k) => near(k.t));
      if (m) return { kind: 'm', m };
      const tm = d.tempo.find((k) => near(k.t));
      return tm ? { kind: 'tm', m: tm } : null;
    };
    const setHit = (ev) => {
      const h = hitAt(ev);
      cv.style.cursor = h ? 'ew-resize' : 'crosshair';
      cv.title = h ? (h.kind === 'tm' ? 'Drag to move this tempo change (♩' + h.m.bpm + ')' : h.kind === 'm' ? 'Drag to move marker ' + h.m.n : 'Drag to move the loop ' + (h.kind === 'a' ? 'start' : 'end')) : 'Click = jump, drag = select a loop';
    };
    cv.addEventListener('pointerdown', (ev) => {
      if (!file) return;
      try { cv.setPointerCapture(ev.pointerId); } catch (err) { /* synthetic events */ }
      const h = hitAt(ev);
      drag = h ? { edge: h, moved: false } : { x0: ev.clientX, t0: tAt(ev), a: 0, b: 0, moved: false };
    });
    cv.addEventListener('pointermove', (ev) => {
      if (!drag) { setHit(ev); return; }
      if (drag.edge) {
        const t = tAt(ev), k = drag.edge.kind;
        drag.moved = true;
        if (k === 'a') d.loop.a = Math.min(t, d.loop.b !== null ? d.loop.b - 0.05 : dur());
        else if (k === 'b') d.loop.b = Math.max(t, d.loop.a !== null ? d.loop.a + 0.05 : 0);
        else if (k === 'tm') { drag.edge.m.t = t; sortTempo(); }
        else { drag.edge.m.t = t; renumber(); }
        draw();
        return;
      }
      if (Math.abs(ev.clientX - drag.x0) > 4) drag.moved = true;
      if (drag.moved) { const t = tAt(ev); drag.a = Math.min(drag.t0, t); drag.b = Math.max(drag.t0, t); draw(); }
    });
    cv.addEventListener('pointerup', (ev) => {
      if (!drag) return;
      const dr = drag; drag = null;
      if (dr.edge) { if (dr.moved) { if (dr.edge.kind === 'tm') cancelClicks(); emit(); } }
      else if (dr.moved && dr.b - dr.a > 0.2) { d.loop = { a: dr.a, b: dr.b, on: true }; emit(); }
      else seek(dr.t0);
      ui();
      setHit(ev);
    });
    audio.addEventListener('click', toggle);
    audio.addEventListener('dblclick', () => { if (audio.requestFullscreen) audio.requestFullscreen(); });
    audio.addEventListener('play', () => { ui(); kick(); metroRun(); });
    audio.addEventListener('pause', () => { metroRun(); ui(); });
    audio.addEventListener('seeking', cancelClicks);
    audio.addEventListener('ratechange', cancelClicks);
    bindTempo();
    audio.addEventListener('ended', ui);
    audio.addEventListener('loadedmetadata', ui);
    audio.addEventListener('seeked', () => { $('#plTime').textContent = fmt(audio.currentTime) + ' / ' + fmt(dur()); draw(); });
    window.addEventListener('resize', draw);
    ui();
  }

  function bindTempo() {
    $('#plMetro').onclick = toggleMetro;
    $('#plTap').onclick = tap;
    $('#plAddTempo').onclick = () => {
      if (!file) return;
      const prev = tempoAt(audio.currentTime);
      d.tempo.push({ t: audio.currentTime, bpm: prev ? prev.bpm : 120, num: prev ? prev.num : 4, den: prev ? prev.den : 4 });
      sortTempo(); cancelClicks(); emit(); ui();
      const i = d.tempo.findIndex((m) => Math.abs(m.t - audio.currentTime) < 1e-6);
      const chip = document.querySelector(`#plTempo [data-ti="${i}"]`);
      if (chip) chip.click();
    };
    const sync = () => { cancelClicks(); emit(); ui(); };
    $('#mSub').onchange = (e) => { d.metro.sub = +e.target.value; sync(); };
    $('#mVol').oninput = (e) => { d.metro.vol = e.target.value / 100; emit(); };
    $('#mCount').onchange = (e) => { d.metro.countIn = e.target.checked; emit(); };
    $('#trOn').onchange = (e) => { d.trainer.on = e.target.checked; if (d.trainer.on && !loopOk()) host.toast('Set a loop first (A / B), the trainer speeds it up'); trainerStart(); sync(); };
    for (const id of ['trStart', 'trTarget', 'trStep', 'trEvery']) {
      $('#' + id).onchange = (e) => { d.trainer[{ trStart: 'start', trTarget: 'target', trStep: 'step', trEvery: 'every' }[id]] = +e.target.value; if (id === 'trStart') trainerStart(); sync(); };
    }
    // the tempo editor (opens from a tempo chip)
    let ed = null;
    const fill = () => {
      if (!ed) return;
      $('#teAt').textContent = fmt(ed.t);
      if (document.activeElement !== $('#teBpm')) $('#teBpm').value = ed.bpm;
      $('#teSig').value = ed.num + '/' + ed.den;
    };
    const changed = () => { sortTempo(); cancelClicks(); emit(); ui(); fill(); };
    $('#plTempo').addEventListener('click', (e) => { const b = e.target.closest('[data-ti]'); if (b) { ed = d.tempo[+b.dataset.ti]; fill(); } });
    $('#teBpm').oninput = (e) => { const v = +e.target.value; if (ed && v >= 20 && v <= 320) { ed.bpm = Math.round(v * 2) / 2; changed(); } };
    $('#teSig').onchange = (e) => { if (!ed) return; const [a, b] = e.target.value.split('/').map(Number); ed.num = a; ed.den = b; changed(); };
    $('#teHalf').onclick = () => { if (ed) { ed.bpm = Math.max(20, Math.round(ed.bpm)) / 2; $('#teBpm').value = ed.bpm; changed(); } };
    $('#teDouble').onclick = () => { if (ed) { ed.bpm = Math.min(320, ed.bpm * 2); $('#teBpm').value = ed.bpm; changed(); } };
    $('#teHere').onclick = () => { if (ed && file) { ed.t = audio.currentTime; changed(); } };
    $('#teDel').onclick = () => { if (!ed) return; d.tempo = d.tempo.filter((m) => m !== ed); ed = null; $('#tempoEdit').hidden = true; changed(); };
  }

  // restore markers/loop/speed from a saved project; the audio file itself has to be loaded again
  function setData(x) {
    if (file) close();
    d = Object.assign(fresh(), x || {});
    d.loop = Object.assign({ a: null, b: null, on: false }, d.loop);
    d.markers = (d.markers || []).slice(0, 9);
    renumber();
    d.tempo = (d.tempo || []).filter((m) => m && isFinite(m.t) && m.bpm >= 20 && m.bpm <= 320)
      .map((m) => ({ t: +m.t, bpm: +m.bpm, num: +m.num || 4, den: +m.den || 4 }));
    sortTempo();
    d.metro = Object.assign({}, METRO, d.metro);
    d.trainer = Object.assign({}, TRAINER, d.trainer);
    setRate(d.rate || 1);
    if (d.name) { $('#player').hidden = false; ui(); } else $('#player').hidden = true;
  }

  g.Player = { init, setData, handleKey, active: () => !!file, data: () => d, handleKeyUp, loadFile, setMedia, audio };
})(window);
