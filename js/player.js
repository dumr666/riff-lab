/* Music player for practicing along: waveform, numbered markers (1-9), A-B loop and
   slow-down / speed-up with pitch preserved (HTMLMediaElement.preservesPitch). */
(function (g) {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const fmt = (t) => {
    if (!isFinite(t)) t = 0;
    return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  };
  const fresh = (name) => ({ name: name || '', media: '', markers: [], loop: { a: null, b: null, on: false }, rate: 1, vol: 0.8 });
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
    $('#plLoopTxt').textContent = (d.loop.a !== null ? 'A ' + fmt(d.loop.a) : 'A –') + '  ' + (d.loop.b !== null ? 'B ' + fmt(d.loop.b) : 'B –');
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
      if (t >= d.loop.b - 0.02 && t < d.loop.b + 1) audio.currentTime = d.loop.a;
    }
    $('#plTime').textContent = fmt(audio.currentTime) + ' / ' + fmt(dur());
    draw();
    if (!audio.paused) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  /* ---------- actions ---------- */
  const toggle = () => { if (!file) return; if (audio.paused) audio.play(); else audio.pause(); };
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
      return m ? { kind: 'm', m } : null;
    };
    const setHit = (ev) => {
      const h = hitAt(ev);
      cv.style.cursor = h ? 'ew-resize' : 'crosshair';
      cv.title = h ? (h.kind === 'm' ? 'Drag to move marker ' + h.m.n : 'Drag to move the loop ' + (h.kind === 'a' ? 'start' : 'end')) : 'Click = jump, drag = select a loop';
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
      if (dr.edge) { if (dr.moved) emit(); }
      else if (dr.moved && dr.b - dr.a > 0.2) { d.loop = { a: dr.a, b: dr.b, on: true }; emit(); }
      else seek(dr.t0);
      ui();
      setHit(ev);
    });
    audio.addEventListener('click', toggle);
    audio.addEventListener('dblclick', () => { if (audio.requestFullscreen) audio.requestFullscreen(); });
    audio.addEventListener('play', () => { ui(); kick(); });
    audio.addEventListener('pause', ui);
    audio.addEventListener('ended', ui);
    audio.addEventListener('loadedmetadata', ui);
    audio.addEventListener('seeked', () => { $('#plTime').textContent = fmt(audio.currentTime) + ' / ' + fmt(dur()); draw(); });
    window.addEventListener('resize', draw);
    ui();
  }

  // restore markers/loop/speed from a saved project; the audio file itself has to be loaded again
  function setData(x) {
    if (file) close();
    d = Object.assign(fresh(), x || {});
    d.loop = Object.assign({ a: null, b: null, on: false }, d.loop);
    d.markers = (d.markers || []).slice(0, 9);
    renumber();
    setRate(d.rate || 1);
    if (d.name) { $('#player').hidden = false; ui(); } else $('#player').hidden = true;
  }

  g.Player = { init, setData, handleKey, active: () => !!file, data: () => d, handleKeyUp, loadFile, setMedia, audio };
})(window);
