/* Riff Lab: tab editor, fretboard, scale and chord suggestions, projects, keyboard */
(function () {
  'use strict';
  const T = window.Theory, A = window.Sound;
  const $ = (s, el) => (el || document).querySelector(s);
  const SPB = 16;          // steps (16th notes) per bar
  const MAX_FRET = 24, MAX_BARS = 32;
  const KEY = 'rifflab.v1';
  const PJ = window.riffLab && window.riffLab.project;   // desktop app only: every project is a folder with its media
  let projectDir = null;
  let projTimer = null;
  const LEGACY_SCALES = ['minor', 'major', 'pentMin', 'pentMaj', 'blues', 'dorian', 'phrygian', 'mixolydian', 'harmMinor',
    'lydian', 'locrian', 'melMinor', 'phrygDom', 'hungMin', 'lydDom', 'altered', 'majBlues', 'wholeTone', 'dimWH'];

  /* ================= state ================= */
  let S;
  let ana = T.analyze([]);
  let tabCells = [];
  let history = { undo: [], redo: [] };
  let lastTyped = { key: '', time: 0 };
  let playNotes = [];
  let saveTimer = null, anaTimer = null;

  const uid = () => Math.random().toString(36).slice(2, 9);
  const newSection = (name, bars) => ({ id: uid(), name, bars: bars || 2, cells: {} });

  function defaults() {
    return {
      title: 'Untitled', audio: null, keyFilter: null, folded: {}, layout: { dockW: null, sideW: 250, r2: 0.5 }, focusPrev: null,
      instrument: 'guitar', strings: 6, tuningId: 's0', bpm: 110, advance: 2,
      sections: [newSection('Riff 1')], current: 0,
      cursor: { string: 0, step: 0 },
      scope: 'part', showPart: true, autoAdv: true, onlyScale: true,
      selScale: null, selChord: null,
      enabledScales: T.SCALES.filter((s) => s.def).map((s) => s.id),
      enabledChords: T.CHORDS.filter((c) => c.def).map((c) => c.id),
    };
  }
  let firstVisit = false;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) firstVisit = true;
      if (raw) {
        const st = Object.assign(defaults(), JSON.parse(raw));
        // enable scales added in later versions by default, once
        const seen = st.seenScales || LEGACY_SCALES;
        for (const sc of T.SCALES) {
          if (sc.def && !seen.includes(sc.id) && !st.enabledScales.includes(sc.id)) st.enabledScales.push(sc.id);
        }
        st.seenScales = T.SCALES.map((sc) => sc.id);
        return st;
      }
    } catch (e) { /* ignore */ }
    return defaults();
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
    }, 250);
    if (PJ && projectDir) {                       // autosave into the project folder
      clearTimeout(projTimer);
      projTimer = setTimeout(() => PJ.write(projectDir, JSON.stringify(S, null, 1)).catch(() => {}), 1500);
    }
  }

  const tun = () => T.getTuning(S.instrument, S.strings, S.tuningId).midi;
  const secBpm = (sec) => (sec && sec.bpm) || S.bpm;      // a section can have its own tempo
  const cur = () => S.sections[S.current];
  const keyOf = (s, t) => s + ':' + t;

  /* ================= undo ================= */
  function snapshot() {
    history.undo.push(JSON.stringify({ sections: S.sections, current: S.current }));
    if (history.undo.length > 100) history.undo.shift();
    history.redo = [];
  }
  function restore(json) {
    const d = JSON.parse(json);
    S.sections = d.sections;
    S.current = Math.min(d.current, d.sections.length - 1);
    clampCursor();
    renderAll();
  }
  function undo() {
    if (!history.undo.length) return;
    history.redo.push(JSON.stringify({ sections: S.sections, current: S.current }));
    restore(history.undo.pop());
  }
  function redo() {
    if (!history.redo.length) return;
    history.undo.push(JSON.stringify({ sections: S.sections, current: S.current }));
    restore(history.redo.pop());
  }

  /* ================= editing notes ================= */
  function setFret(s, t, f) {
    const sec = cur(), k = keyOf(s, t);
    if (f === null || f === undefined) delete sec.cells[k]; else sec.cells[k] = f;
    const el = tabCells[s] && tabCells[s][t];
    if (el) el.innerHTML = f === null || f === undefined ? '' : '<i>' + f + '</i>';
    scheduleAnalysis();
    save();
  }
  function clampCursor() {
    const steps = cur().bars * SPB;
    S.cursor.string = Math.max(0, Math.min(S.strings - 1, S.cursor.string));
    S.cursor.step = Math.max(0, Math.min(steps - 1, S.cursor.step));
  }
  function setCursor(s, t, noScroll) {
    const old = tabCells[S.cursor.string] && tabCells[S.cursor.string][S.cursor.step];
    if (old) old.classList.remove('cur');
    S.cursor.string = s; S.cursor.step = t;
    clampCursor();
    const el = tabCells[S.cursor.string][S.cursor.step];
    el.classList.add('cur');
    if (!noScroll) {
      const box = $('#tab');
      const l = el.offsetLeft, r = l + el.offsetWidth;
      if (l - 50 < box.scrollLeft) box.scrollLeft = Math.max(0, l - 60);
      else if (r > box.scrollLeft + box.clientWidth) box.scrollLeft = r - box.clientWidth + 20;
    }
    lastTyped = { key: '', time: 0 };
    renderLive();
    save();
  }
  function advanceCursor(n, str) {
    const sec = cur();
    const t = S.cursor.step + n;
    if (t >= sec.bars * SPB && sec.bars < MAX_BARS) {
      sec.bars++;
      renderTab();
      $('#barCount').textContent = sec.bars;
    }
    setCursor(str === undefined ? S.cursor.string : str, t);
  }
  function typeDigit(d) {
    const { string: s, step: t } = S.cursor;
    const sec = cur(), key = keyOf(s, t), now = performance.now();
    const continuing = lastTyped.key === key && now - lastTyped.time < 900 && sec.cells[key] != null;
    let f = d;
    if (continuing) {
      const c = sec.cells[key] * 10 + d;
      if (c <= MAX_FRET) f = c;
    } else snapshot();
    setFret(s, t, f);
    lastTyped = { key, time: now };
    A.play(tun()[s] + f, A.now(), s);
    renderLive();
  }
  function fbClick(s, f, shift) {
    snapshot();
    setFret(s, S.cursor.step, f);
    A.play(tun()[s] + f, A.now(), s);
    const stay = shift ? S.autoAdv : !S.autoAdv;
    if (stay) setCursor(s, S.cursor.step, true); else advanceCursor(S.advance, s);
  }

  /* ================= analysis ================= */
  function sectionNotes(sec) {
    const t = tun(), out = [];
    for (const k in sec.cells) {
      const [s, st] = k.split(':').map(Number);
      if (s >= S.strings) continue;
      out.push({ s, t: st, f: sec.cells[k], midi: t[s] + sec.cells[k] });
    }
    out.sort((a, b) => a.t - b.t || a.s - b.s);
    return out;
  }
  function scopeNotes() {
    if (S.scope === 'all') return [].concat(...S.sections.map(sectionNotes));
    return sectionNotes(cur());
  }
  function scheduleAnalysis() {
    clearTimeout(anaTimer);
    anaTimer = setTimeout(refreshAnalysis, 60);
  }
  function contextScale(ranked) {
    if (S.selScale) return { root: S.selScale.root, scale: T.scaleById(S.selScale.id), auto: false };
    if (ranked.length) return { root: ranked[0].root, scale: ranked[0].scale, auto: true };
    return null;
  }
  function refreshAnalysis() {
    ana = T.analyze(scopeNotes());
    const ranked = T.rankScales(ana, S.enabledScales, { root: S.keyFilter });
    renderScales(ranked);
    const ctx = contextScale(ranked);
    renderChords(ctx);
    renderFretboard();
  }

  /* ================= render: header ================= */
  function renderHeader() {
    $('#selInstr').value = S.instrument;
    const so = $('#selStrings');
    so.innerHTML = T.STRING_OPTIONS[S.instrument].map((n) => `<option value="${n}">${n}</option>`).join('');
    so.value = S.strings;
    const to = $('#selTuning');
    const list = T.tunings(S.instrument, S.strings);
    to.innerHTML = list.map((t) => `<option value="${t.id}">${t.name} (${t.midi.map(T.noteName).join(' ')})</option>`).join('');
    to.value = T.getTuning(S.instrument, S.strings, S.tuningId).id;
    $('#bpm').value = S.bpm;
    $('#projName').value = S.title === 'Untitled' ? '' : S.title;
    $('#keySel').innerHTML = '<option value="">Any key</option>' + T.NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
    $('#keySel').value = S.keyFilter === null || S.keyFilter === undefined ? '' : String(S.keyFilter);
    applyFolds();
    $('#selAdvance').value = S.advance;
    $('#chkPart').checked = S.showPart;
    $('#chkAdv').checked = S.autoAdv;
    $('#chkOnlyScale').checked = S.onlyScale;
    document.querySelectorAll('#scopeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.scope === S.scope));
  }

  function changeLayout(instr, n, tuningId) {
    snapshot();
    const shift = n - S.strings;          // aligned to the highest string
    if (shift !== 0) {
      for (const sec of S.sections) {
        const cells = {};
        for (const k in sec.cells) {
          const [s, t] = k.split(':').map(Number);
          const ns = s + shift;
          if (ns >= 0 && ns < n) cells[keyOf(ns, t)] = sec.cells[k];
        }
        sec.cells = cells;
      }
      S.cursor.string = Math.max(0, S.cursor.string + shift);
    }
    S.instrument = instr; S.strings = n;
    S.tuningId = T.getTuning(instr, n, tuningId).id;
    S.selChord = null;
    clampCursor();
    renderAll();
  }

  /* ================= render: sections ================= */
  function renderSections() {
    const box = $('#secList');
    box.innerHTML = S.sections.map((s, i) =>
      `<div class="sec${i === S.current ? ' on' : ''}" data-i="${i}"><span class="nm">${esc(s.name)}</span><span class="mut">${s.bars} bar${s.bars === 1 ? '' : 's'}${s.bpm ? ' · ' + s.bpm + ' BPM' : ''}</span></div>`).join('');
    $('#secTitle').textContent = cur().name;
    $('#barCount').textContent = cur().bars;
    if (document.activeElement !== $('#secBpm')) $('#secBpm').value = cur().bpm || '';
    $('#secBpm').placeholder = S.bpm;
  }
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function selectSection(i) {
    if (i === S.current) return;
    S.current = i;
    clampCursor();
    renderSections(); renderTab(); refreshAnalysis(); save();
  }
  function addSection(dup) {
    snapshot();
    const names = ['Intro', 'Verse', 'Chorus', 'Bridge', 'Solo', 'Outro'];
    const used = S.sections.map((s) => s.name);
    let sec;
    if (dup) {
      sec = JSON.parse(JSON.stringify(cur()));
      sec.id = uid(); sec.name = cur().name + ' (copy)';
    } else {
      sec = newSection(names.find((n) => !used.includes(n)) || 'Section ' + (S.sections.length + 1), 2);
    }
    S.sections.splice(S.current + 1, 0, sec);
    S.current++;
    S.cursor.step = 0;
    renderAll();
  }
  function delSection() {
    if (S.sections.length < 2) return;
    if (Object.keys(cur().cells).length && !confirm('Delete section "' + cur().name + '"?')) return;
    snapshot();
    S.sections.splice(S.current, 1);
    S.current = Math.max(0, S.current - 1);
    clampCursor();
    renderAll();
  }
  function moveSection(d) {
    const j = S.current + d;
    if (j < 0 || j >= S.sections.length) return;
    snapshot();
    [S.sections[S.current], S.sections[j]] = [S.sections[j], S.sections[S.current]];
    S.current = j;
    renderSections(); save();
  }
  function renameSection(i, el) {
    const inp = document.createElement('input');
    inp.value = S.sections[i].name;
    el.replaceWith(inp);
    inp.focus(); inp.select();
    const done = (ok) => {
      if (ok && inp.value.trim()) S.sections[i].name = inp.value.trim();
      renderSections(); save();
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true));
    inp.addEventListener('click', (e) => e.stopPropagation());
  }
  function setBars(n) {
    const sec = cur();
    n = Math.max(1, Math.min(MAX_BARS, n));
    if (n === sec.bars) return;
    snapshot();
    sec.bars = n;
    for (const k in sec.cells) if (Number(k.split(':')[1]) >= n * SPB) delete sec.cells[k];
    clampCursor();
    renderSections(); renderTab(); scheduleAnalysis(); save();
  }

  /* ================= render: tab ================= */
  function renderTab() {
    const sec = cur(), n = S.strings, t = tun(), steps = sec.bars * SPB;
    const cw = Math.max(24, Math.min(46, Math.floor((($('#tab').clientWidth || 900) - 48) / steps)));
    let h = `<div class="tabgrid" style="grid-template-columns:40px repeat(${steps},${cw}px)">`;
    h += '<div class="corner"></div>';
    for (let i = 0; i < steps; i++) {
      const bar = i % SPB === 0;
      const lbl = bar ? i / SPB + 1 : (i % 4 === 0 ? (i % SPB) / 4 + 1 : '');
      h += `<div class="th${bar ? ' bar' : ''}">${lbl}</div>`;
    }
    for (let s = n - 1; s >= 0; s--) {
      h += `<div class="slabel">${T.noteName(t[s])}</div>`;
      for (let i = 0; i < steps; i++) {
        const f = sec.cells[keyOf(s, i)];
        h += `<div class="c${i % SPB === 0 ? ' bar' : ''}${i % 4 === 0 ? ' beat' : ''}" data-s="${s}" data-t="${i}">${f == null ? '' : '<i>' + f + '</i>'}</div>`;
      }
    }
    h += '</div>';
    const box = $('#tab');
    const keep = box.scrollLeft;
    box.innerHTML = h;
    box.scrollLeft = keep;
    tabCells = [];
    for (let s = 0; s < n; s++) tabCells[s] = [];
    box.querySelectorAll('.c').forEach((el) => { tabCells[+el.dataset.s][+el.dataset.t] = el; });
    clampCursor();
    tabCells[S.cursor.string][S.cursor.step].classList.add('cur');
  }

  /* ================= render: fretboard ================= */
  function activeChord() {
    if (!S.selChord) return null;
    const ch = T.chordById(S.selChord.id);
    return ch ? { root: S.selChord.root, ch, pcs: T.chordPcs(S.selChord.root, ch) } : null;
  }
  function activeScale() {
    if (!S.selScale) return null;
    const sc = T.scaleById(S.selScale.id);
    return sc ? { root: S.selScale.root, sc, pcs: T.scalePcs(S.selScale.root, sc) } : null;
  }

  // fretboard geometry follows the window: width from its container, string spacing from the height left over by the player
  function fbGeom() {
    const n = S.strings;
    const W = Math.max(480, $("#fb").clientWidth || 1200);
    const avail = window.innerHeight - ($('#player').hidden ? 0 : $('#player').offsetHeight);
    const SP = Math.max(18, Math.min(38, Math.round(avail * (n >= 8 ? 0.028 : 0.034))));
    const X0 = 56, XE = W - 14, TOP = 26, k = SP / 28;
    const fx = (f) => X0 + ((1 - Math.pow(2, -f / 12)) / 0.75) * (XE - X0);
    const cx = (f) => (f === 0 ? X0 - 24 : (fx(f - 1) + fx(f)) / 2);
    const sy = (s) => TOP + (n - 1 - s) * SP + SP / 2;
    return { n, SP, k, W, X0, XE, TOP, fx, cx, sy, H: TOP + n * SP + 8 };
  }

  function renderFretboard() {
    const g = fbGeom(), t = tun();
    const scale = activeScale(), chord = activeChord();
    const partSet = S.showPart ? new Set(ana.used) : new Set();
    const scaleSet = scale ? new Set(scale.pcs) : null;
    const chordSet = chord ? new Set(chord.pcs) : null;
    const voice = chord ? T.voicing(t, chord.root, chord.ch.iv) : null;

    let h = `<svg viewBox="0 0 ${g.W} ${g.H}" xmlns="http://www.w3.org/2000/svg">`;
    h += `<rect class="fb-board" x="${g.X0}" y="${g.TOP}" width="${g.XE - g.X0}" height="${g.n * g.SP}"/>`;
    for (let f = 1; f <= MAX_FRET; f++) {
      const x = g.fx(f);
      h += `<line class="fb-fret" x1="${x}" x2="${x}" y1="${g.TOP}" y2="${g.TOP + g.n * g.SP}"/>`;
    }
    h += `<line class="fb-nut" x1="${g.X0}" x2="${g.X0}" y1="${g.TOP}" y2="${g.TOP + g.n * g.SP}"/>`;
    const mid = g.TOP + (g.n * g.SP) / 2;
    for (const f of [3, 5, 7, 9, 12, 15, 17, 19, 21, 24]) {
      if (f === 12 || f === 24) {
        h += `<circle class="fb-inlay" cx="${g.cx(f)}" cy="${mid - g.SP}" r="${5 * g.k}"/><circle class="fb-inlay" cx="${g.cx(f)}" cy="${mid + g.SP}" r="${5 * g.k}"/>`;
      } else h += `<circle class="fb-inlay" cx="${g.cx(f)}" cy="${mid}" r="${5 * g.k}"/>`;
    }
    for (let f = 0; f <= MAX_FRET; f++) {
      if (f === 0 || [3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f)) h += `<text class="fb-num" x="${g.cx(f)}" y="14">${f}</text>`;
    }
    for (let s = 0; s < g.n; s++) {
      const th = 0.8 + (1 - s / Math.max(1, g.n - 1)) * 2.2;
      h += `<line class="fb-str" stroke-width="${th.toFixed(2)}" x1="${g.X0 - 40}" x2="${g.XE}" y1="${g.sy(s)}" y2="${g.sy(s)}"/>`;
      h += `<text class="fb-num" x="12" y="${g.sy(s) + 3}">${T.noteName(t[s])}</text>`;
    }
    // dots
    for (let s = 0; s < g.n; s++) {
      for (let f = 0; f <= MAX_FRET; f++) {
        const p = T.pc(t[s] + f), x = g.cx(f), y = g.sy(s);
        const inS = scaleSet && scaleSet.has(p), inP = partSet.has(p), inC = chordSet && chordSet.has(p);
        if (!inS && !inP && !inC) continue;
        if (inS) h += `<circle class="d-scale${scale.root === p ? ' root' : ''}" cx="${x}" cy="${y}" r="${(10.5 * g.k).toFixed(1)}"/>`;
        if (inC) h += `<circle class="${ana.counts[p] ? 'd-have' : 'd-miss'}" cx="${x}" cy="${y}" r="${(8.5 * g.k).toFixed(1)}"/>`;
        else if (inP) h += `<circle class="d-part" cx="${x}" cy="${y}" r="${(7.5 * g.k).toFixed(1)}"/>`;
        h += `<text class="fb-lbl" style="font-size:${(9.5 * g.k).toFixed(1)}px" x="${x}" y="${y}">${T.NAMES[p]}</text>`;
      }
    }
    if (voice) {
      voice.frets.forEach((f, s) => {
        if (f !== null) h += `<circle class="d-voice" cx="${g.cx(f)}" cy="${g.sy(s)}" r="${(13 * g.k).toFixed(1)}"/>`;
      });
    }
    h += '<g id="fbLive"></g>';
    for (let s = 0; s < g.n; s++) {
      for (let f = 0; f <= MAX_FRET; f++) {
        const x0 = f === 0 ? 0 : g.fx(f - 1), x1 = f === 0 ? g.X0 : g.fx(f);
        h += `<rect class="fb-hit" data-s="${s}" data-f="${f}" x="${x0}" y="${g.sy(s) - g.SP / 2}" width="${x1 - x0}" height="${g.SP}"><title>${T.noteOct(t[s] + f)} (string ${s + 1}, fret ${f})</title></rect>`;
      }
    }
    h += '</svg>';
    $('#fb').innerHTML = h;
    renderLive();
  }

  function renderLive() {
    const live = $('#fbLive');
    if (!live) return;
    const g = fbGeom(), sec = cur();
    let h = `<rect class="d-row" x="${g.X0 - 40}" y="${g.sy(S.cursor.string) - g.SP / 2}" width="${g.XE - g.X0 + 40}" height="${g.SP}"/>`;
    for (let s = 0; s < S.strings; s++) {
      const f = sec.cells[keyOf(s, S.cursor.step)];
      if (f != null) h += `<circle class="d-cur" cx="${g.cx(f)}" cy="${g.sy(s)}" r="${(12 * g.k).toFixed(1)}"/>`;
    }
    for (const n of playNotes) h += `<circle class="d-playing" cx="${g.cx(n.f)}" cy="${g.sy(n.s)}" r="${(13 * g.k).toFixed(1)}"/>`;
    live.innerHTML = h;
  }

  /* ================= render: scales ================= */
  function renderScales(ranked) {
    const info = $('#scaleInfo'), list = $('#scaleList');
    const keyed = S.keyFilter !== null && S.keyFilter !== undefined;
    if (!ana.total && !keyed) {
      info.textContent = 'Click some notes into the tab or onto the fretboard and matching scales will show up here, or pick a key above.';
      list.innerHTML = '';
      return;
    }
    let msg = ana.total ? 'Notes used: <b>' + ana.used.map((p) => T.NAMES[p]).join(' ') + '</b>'
      : `Key <b>${T.NAMES[S.keyFilter]}</b>: pick a scale to see it on the fretboard`;
    if (S.selScale) {
      const sc = T.scaleById(S.selScale.id);
      msg += ` · selected: <b>${T.NAMES[S.selScale.root]} ${sc.name}</b><span class="x" data-clr="scale">✕</span>`;
    }
    info.innerHTML = msg;
    list.innerHTML = ranked.map((r) => {
      const pcs = T.scalePcs(r.root, r.scale);
      const on = S.selScale && S.selScale.root === r.root && S.selScale.id === r.scale.id;
      const chips = pcs.map((p) => `<span class="chip${ana.counts[p] ? ' u' : ''}${p === r.root ? ' r' : ''}">${T.NAMES[p]}</span>`).join('');
      let cov = '';
      if (ana.total) {
        cov = r.miss.length
          ? `<div class="cov warn">${Math.round(r.frac * 100)}% fit · misses ${r.miss.map((p) => T.NAMES[p]).join(', ')}</div>`
          : '<div class="cov ok">fits all your notes</div>';
      }
      return `<div class="card${on ? ' on' : ''}" data-root="${r.root}" data-id="${r.scale.id}">
        <div class="nm">${T.NAMES[r.root]} ${r.scale.name}</div>${cov}<div class="chips">${chips}</div></div>`;
    }).join('') || '<div class="mut">No enabled scale type covers your notes. Enable more under Types.</div>';
  }

  /* ================= render: chords ================= */
  function renderChords(ctx) {
    const info = $('#chordInfo'), list = $('#chordList');
    if (!ctx && !ana.total) {
      info.textContent = 'Add some notes or pick a scale and chords will show up here.';
      list.innerHTML = '';
      return;
    }
    const ranked = T.rankChords(ana, ctx, S.enabledChords, S.onlyScale);
    let msg = ctx ? `In <b>${T.NAMES[ctx.root]} ${ctx.scale.name}</b>${ctx.auto ? ' (best fit, click a scale to change)' : ''}` : 'No scale';
    if (S.selChord) {
      const ch = T.chordById(S.selChord.id);
      msg += ` · selected: <b>${T.chordName(S.selChord.root, ch)}</b><span class="x" data-clr="chord">✕</span>`;
    }
    info.innerHTML = msg;
    list.innerHTML = ranked.map((r) => {
      const on = S.selChord && S.selChord.root === r.root && S.selChord.id === r.chord.id;
      const chips = r.pcs.map((p, i) => `<span class="chip ${r.have[i] ? 'have' : 'miss'}">${r.have[i] ? '' : '+'}${T.NAMES[p]}</span>`).join('');
      const deg = r.degree ? `<small>degree ${r.degree}</small>` : '<small>outside scale</small>';
      return `<div class="card${on ? ' on' : ''}" data-root="${r.root}" data-id="${r.chord.id}">
        <div class="t"><span>${T.chordName(r.root, r.chord)}</span>${deg}</div>
        <div class="chips">${chips}</div>
        <div class="btns"><button data-act="play">▶</button><button data-act="ins">Insert into tab</button></div></div>`;
    }).join('') || '<div class="mut">No matching chords. Enable more under Types or untick "In scale".</div>';
  }

  function renderPills() {
    $('#scalePills').innerHTML = T.SCALES.map((s) =>
      `<label class="pill"><input type="checkbox" data-sid="${s.id}" ${S.enabledScales.includes(s.id) ? 'checked' : ''}>${s.name}</label>`).join('');
    $('#chordPills').innerHTML = T.CHORDS.map((c) =>
      `<label class="pill" title="${c.name}"><input type="checkbox" data-cid="${c.id}" ${S.enabledChords.includes(c.id) ? 'checked' : ''}>${c.sym || 'maj'}</label>`).join('');
    renderTypeCounts();
  }
  function renderTypeCounts() {
    $('#scaleCount').textContent = S.enabledScales.length + '/' + T.SCALES.length;
    $('#chordCount').textContent = S.enabledChords.length + '/' + T.CHORDS.length;
  }

  function applyFolds() {
    const f = S.folded || {};
    document.querySelectorAll('.fold').forEach((b) => {
      const el = $(b.dataset.fold);
      const on = !!f[b.dataset.fold];
      el.classList.toggle('folded', on);
      b.textContent = on ? '▸' : '▾';
    });
    // with scales and chords both folded, the editor gets the room
    const lay = Object.assign({ dockW: null, sideW: 220, r2: 0.5 }, S.layout);
    $('.grid').style.gridTemplateRows = window.matchMedia('(min-width: 981px)').matches && f['#pScales'] && f['#pChords']
      ? 'minmax(0, 1fr) auto' : '';
    document.documentElement.style.setProperty('--side-w', lay.sideW + 'px');
    document.documentElement.style.setProperty('--r2', (lay.r2 * 2).toFixed(3));
    if (lay.dockW) document.documentElement.style.setProperty('--dock-w', lay.dockW + 'px');
    else document.documentElement.style.removeProperty('--dock-w');
    $('#dockFocus').textContent = S.focusPrev ? 'Unfocus' : 'Focus';
  }

  /* ================= resizable layout ================= */
  function dragSplit(el, onMove) {
    el.addEventListener('pointerdown', (e) => {
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      el.classList.add('drag');
      document.body.classList.add('resizing');
      const move = (ev) => onMove(ev);
      const up = () => {
        el.classList.remove('drag');
        document.body.classList.remove('resizing');
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        save();
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      e.preventDefault();
    });
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function bindLayout() {
    S.layout = Object.assign({ dockW: null, sideW: 220, r2: 0.5 }, S.layout);
    dragSplit($('#dockSplit'), (ev) => {
      const r = $('#work').getBoundingClientRect();
      S.layout.dockW = Math.round(clamp(r.right - ev.clientX - 12, 260, r.width * 0.85));
      applyFolds();
    });
    dragSplit($('#sideSplit'), (ev) => {
      const r = $('.grid').getBoundingClientRect();
      S.layout.sideW = Math.round(clamp(r.right - 8 - ev.clientX - 4, 160, 640));
      applyFolds();
    });
    dragSplit($('#rowSplit'), (ev) => {
      const r = $('#lower').getBoundingClientRect();
      S.layout.r2 = clamp((ev.clientX - r.left) / r.width, 0.15, 0.85);
      applyFolds();
    });
    $('#dockFull').onclick = () => { const v = $('#plVideo'); if (v.requestFullscreen) v.requestFullscreen(); };
    $('#dockFocus').onclick = () => {
      const panels = ['#pScales', '#pChords', '#pSections'];
      if (S.focusPrev) {
        S.folded = S.focusPrev.folded; S.layout.dockW = S.focusPrev.dockW; S.focusPrev = null;
      } else {
        S.focusPrev = { folded: Object.assign({}, S.folded), dockW: S.layout.dockW };
        panels.forEach((id) => { S.folded[id] = true; });
        S.layout.dockW = Math.round(Math.max(S.layout.dockW || 0, $('#work').getBoundingClientRect().width * 0.55));
      }
      applyFolds(); save();
    };
    // the tab and fretboard follow the size of their panel (window, splitters, dock, folded panels)
    let last = '', t = null;
    const ro = new ResizeObserver(() => {
      const w = $('#fb').clientWidth + ':' + $('#tab').clientWidth + ':' + $('#player').offsetHeight;
      if (w === last) return;
      last = w;
      clearTimeout(t);
      t = setTimeout(() => { renderTab(); renderFretboard(); }, 60);
    });
    ro.observe($('#pEditor'));
    ro.observe($('#player'));
    applyFolds();
  }

  function renderAll() {
    renderHeader(); renderSections(); renderTab(); renderPills();
    refreshAnalysis(); save();
  }

  /* ================= chords: play and insert ================= */
  function chordVoicing(root, ch) { return T.voicing(tun(), root, ch.iv); }
  function playChord(root, ch) {
    const v = chordVoicing(root, ch), t = tun();
    A.init();
    const t0 = A.now() + 0.02;
    if (v) {
      let i = 0;
      v.frets.forEach((f, s) => { if (f !== null) A.play(t[s] + f, t0 + 0.03 * i++, s); });
    }
  }
  function insertChord(root, ch) {
    const v = chordVoicing(root, ch);
    if (!v) return;
    snapshot();
    const step = S.cursor.step;
    v.frets.forEach((f, s) => { if (f !== null) setFret(s, step, f); });
    playChord(root, ch);
    advanceCursor(Math.max(S.advance, 4));
  }

  /* ================= playback ================= */
  const P = { on: false, timer: null, seq: [], idx: 0, next: 0, queue: [], raf: 0 };
  function buildSeq(all) {
    const ids = all ? S.sections.map((_, i) => i) : [S.current];
    const seq = [];
    for (const si of ids) for (let t = 0; t < S.sections[si].bars * SPB; t++) seq.push({ si, t });
    return seq;
  }
  function startPlay(all) {
    stopPlay();
    A.init();
    P.on = true;
    P.seq = buildSeq(all);
    P.idx = 0;
    P.next = A.now() + 0.08;
    P.timer = setInterval(pump, 25);
    pump();
    P.raf = requestAnimationFrame(uiLoop);
  }
  function pump() {
    const t = tun();
    while (P.next < A.now() + 0.15) {
      const { si, t: st } = P.seq[P.idx];
      const sec = S.sections[si];
      if (!sec) { stopPlay(); return; }
      const notes = [];
      for (let s = 0; s < S.strings; s++) {
        const f = sec.cells[keyOf(s, st)];
        if (f != null) { A.play(t[s] + f, P.next, s); notes.push({ s, f }); }
      }
      if ($('#chkMetro').checked && st % 4 === 0) A.click(P.next, st % SPB === 0);
      P.queue.push({ time: P.next, si, t: st, notes });
      P.next += 60 / secBpm(sec) / 4;
      P.idx = (P.idx + 1) % P.seq.length;
    }
  }
  let lastPlayCell = null;
  function uiLoop() {
    if (!P.on) return;
    const now = A.now();
    let ev = null;
    while (P.queue.length && P.queue[0].time <= now) ev = P.queue.shift();
    if (ev) {
      if (ev.si !== S.current) { S.current = ev.si; clampCursor(); renderSections(); renderTab(); refreshAnalysis(); lastPlayCell = null; }
      if (lastPlayCell !== null) setPlayCol(lastPlayCell, false);
      setPlayCol(ev.t, true);
      lastPlayCell = ev.t;
      playNotes = ev.notes;
      renderLive();
    }
    P.raf = requestAnimationFrame(uiLoop);
  }
  function setPlayCol(step, on) {
    for (let s = 0; s < S.strings; s++) {
      const el = tabCells[s] && tabCells[s][step];
      if (el) el.classList.toggle('play', on);
    }
  }
  function stopPlay() {
    if (!P.on && !P.timer) return;
    P.on = false;
    clearInterval(P.timer); P.timer = null;
    cancelAnimationFrame(P.raf);
    P.queue = [];
    A.silence();
    document.querySelectorAll('.c.play').forEach((e) => e.classList.remove('play'));
    lastPlayCell = null;
    playNotes = [];
    renderLive();
  }

  /* ================= export / import ================= */
  function asciiTab() {
    const t = tun();
    let out = `${S.title}\n${S.instrument === 'bass' ? 'Bass' : 'Guitar'} ${S.strings} strings, ${T.getTuning(S.instrument, S.strings, S.tuningId).name}, ${S.bpm} BPM\n`;
    for (const sec of S.sections) {
      out += `\n[${sec.name}]${sec.bpm ? ' ' + sec.bpm + ' BPM' : ''}\n`;
      for (let s = S.strings - 1; s >= 0; s--) {
        let line = (T.noteName(t[s]) + ' ').slice(0, 2) + '|';
        for (let i = 0; i < sec.bars * SPB; i++) {
          const f = sec.cells[keyOf(s, i)];
          line += f == null ? '---' : (String(f) + '--').slice(0, 3);
          if ((i + 1) % SPB === 0) line += '|';
        }
        out += line + '\n';
      }
    }
    return out;
  }
  function newProject() {
    stopPlay();
    const hasContent = S.sections.length > 1 || S.sections.some((s) => Object.keys(s.cells).length);
    if (hasContent && !confirm('Start a new empty project? Everything in the current one is cleared (Ctrl+Z brings it back).')) return;
    snapshot();
    S.sections = [newSection('Riff 1')];
    S.current = 0;
    S.cursor = { string: 0, step: 0 };
    S.selScale = null; S.selChord = null;
    S.title = 'Untitled';
    S.bpm = 110;
    S.audio = null;
    fileHandle = null;
    setDir(null);
    window.Player.setData(null);
    renderAll();
  }
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 1800);
  }

  /* project files: File System Access API (Save overwrites the same file), with plain download / file input as fallback */
  let fileHandle = null;
  const JSON_TYPES = [{ description: 'Riff Lab project', accept: { 'application/json': ['.json'] } }];
  async function saveFile(asNew) {
    if (PJ) return saveProject(asNew === true);
    const text = JSON.stringify(S, null, 1);
    const name = (S.title || 'untitled').replace(/[^\w-]+/g, '-') + '.riff-lab.json';
    if (window.showSaveFilePicker) {
      try {
        if (!fileHandle || asNew === true) fileHandle = await window.showSaveFilePicker({ suggestedName: name, types: JSON_TYPES });
        const w = await fileHandle.createWritable();
        await w.write(text);
        await w.close();
        toast('Saved ' + fileHandle.name);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
        fileHandle = null;      // fall through to a normal download
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Downloaded ' + name);
  }
  function loadProject(text) {
    try {
      const d = JSON.parse(text);
      if (!Array.isArray(d.sections) || !d.sections.length) throw new Error('no sections');
      stopPlay();
      snapshot();
      S = Object.assign(defaults(), d);
      clampCursor(); renderAll();
      window.Player.setData(S.audio);
      return true;
    } catch (err) {
      alert('Could not read that file.');
      return false;
    }
  }
  async function openFile() {
    if (PJ) return openProjectsDialog();
    if (window.showOpenFilePicker) {
      try {
        const [h] = await window.showOpenFilePicker({ types: JSON_TYPES });
        const text = await (await h.getFile()).text();
        if (loadProject(text)) { fileHandle = h; toast('Opened ' + h.name); }
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    $('#fileIn').click();
  }

  /* ================= project folders (desktop app) ================= */
  const MIME = { mp4: 'video/mp4', m4a: 'audio/mp4', webm: 'video/webm', mp3: 'audio/mpeg', opus: 'audio/ogg', ogg: 'audio/ogg',
    wav: 'audio/wav', flac: 'audio/flac', mkv: 'video/x-matroska', mov: 'video/quicktime' };
  function setDir(d) {
    projectDir = d || null;
    try { if (d) localStorage.setItem('rifflab.dir', d); else localStorage.removeItem('rifflab.dir'); } catch (e) { /* ignore */ }
  }
  function askName(def) {
    return new Promise((resolve) => {
      const dlg = $('#nameDlg'), inp = $('#nameInput');
      inp.value = def || '';
      let done = false;
      const finish = (v) => { if (done) return; done = true; dlg.close(); resolve(v); };
      $('#nameOk').onclick = () => finish(inp.value.trim() || null);
      $('#nameCancel').onclick = () => finish(null);
      inp.onkeydown = (e) => { if (e.key === 'Enter') finish(inp.value.trim() || null); };
      dlg.onclose = () => finish(null);
      dlg.showModal(); inp.focus(); inp.select();
    });
  }
  // the folder is created the first time something has to be stored in it (save, download, loading a track)
  async function ensureDir() {
    if (projectDir) return projectDir;
    const name = S.title && S.title !== 'Untitled' ? S.title : await askName('');
    if (!name) return null;
    const r = await PJ.saveAs(null, name, JSON.stringify(S, null, 1));
    S.title = name;
    $('#projName').value = name;
    setDir(r.dir);
    save();
    return r.dir;
  }
  async function saveProject(asNew) {
    try {
      if (!projectDir || asNew) {
        let name = S.title;
        if (asNew || !name || name === 'Untitled') name = await askName(asNew ? (S.title === 'Untitled' ? '' : S.title + ' copy') : '');
        if (!name) return;
        S.title = name;
        $('#projName').value = name;
        const r = await PJ.saveAs(asNew ? projectDir : null, name, JSON.stringify(S, null, 1));
        setDir(r.dir);
        toast('Saved in ' + r.dir);
      } else {
        await PJ.write(projectDir, JSON.stringify(S, null, 1));
        toast('Saved');
      }
      save();
    } catch (err) { alert('Could not save: ' + err.message); }
  }
  async function openProjectsDialog() {
    const list = await PJ.list();
    $('#projList').innerHTML = list.length
      ? list.map((p) => `<div class="proj${p.dir === projectDir ? ' on' : ''}" data-dir="${esc(p.dir)}"><b>${esc(p.name)}</b>
          <span class="mut">${new Date(p.modified).toLocaleString()} · ${p.media.count} media file${p.media.count === 1 ? '' : 's'}, ${(p.media.bytes / 1048576).toFixed(0)} MB</span></div>`).join('')
      : '<div class="mut">No projects yet. Save one and it shows up here.</div>';
    $('#openDlg').showModal();
  }
  async function openProjectDir(dir) {
    try {
      if (!loadProject(await PJ.read(dir))) return;
      setDir(dir);
      toast('Opened ' + dir.split(/[\\/]/).pop());
      await restoreMedia();
    } catch (err) { alert('Could not open that project: ' + err.message); }
  }
  // a project saved by an older version (loose .json): copy it into a new project folder
  async function importLegacy(r) {
    if (!loadProject(r.text)) return;
    if (!S.title || S.title === 'Untitled') S.title = r.legacyName;
    const res = await PJ.saveAs(null, S.title, JSON.stringify(S, null, 1));
    setDir(res.dir);
    $('#projName').value = S.title;
    toast('Imported into ' + res.dir);
    await restoreMedia();
  }
  async function loadMedia(rel, name) {
    const bytes = await PJ.readMedia(projectDir, rel);
    const ext = rel.split('.').pop().toLowerCase();
    window.Player.loadFile(new File([bytes], name || rel.split('/').pop(), { type: MIME[ext] || '' }), { media: rel });
  }
  async function restoreMedia() {
    const a = S.audio;
    if (!PJ || !projectDir || !a || !a.media) return;
    try { await loadMedia(a.media, a.name); } catch (err) { toast('Media file is missing: ' + a.media); }
  }
  // a track picked with the player button is copied into the project's media folder
  async function adoptMedia(f) {
    if (!PJ) return;
    const p = PJ.pathOf(f);
    if (!p) return;
    if (S.audio && S.audio.media && S.audio.name === f.name) return;
    const dir = await ensureDir();
    if (!dir) return;
    try {
      const rel = await PJ.addMedia(dir, p);
      window.Player.setMedia(rel);
      await PJ.write(dir, JSON.stringify(S, null, 1));
      toast('Copied into the project folder');
    } catch (err) { toast('Could not copy the file: ' + err.message); }
  }
  async function initProject() {
    if (!PJ) return;
    let d = null;
    try { d = localStorage.getItem('rifflab.dir'); } catch (e) { /* ignore */ }
    if (!d) return;
    try { await PJ.read(d); } catch (e) { setDir(null); return; }    // the folder is gone
    setDir(d);
    await restoreMedia();
  }
  function bindProjects() {
    if (!PJ) return;
    $('#projList').addEventListener('click', (e) => {
      const el = e.target.closest('.proj');
      if (el) { $('#openDlg').close(); openProjectDir(el.dataset.dir); }
    });
    $('#openClose').onclick = () => $('#openDlg').close();
    $('#openFolder').onclick = () => PJ.reveal(null);
    $('#openBrowse').onclick = async () => {
      const r = await PJ.openFile();
      if (!r) return;
      $('#openDlg').close();
      if (r.dir) await openProjectDir(r.dir); else await importLegacy(r);
    };
    $('#btnFolder').onclick = () => PJ.reveal(projectDir);
  }

  /* ================= generator ================= */
  const GEN_EXAMPLES = [
    'fast dark thrash riff in E minor', 'metalcore breakdown', 'shred solo in A harmonic minor', 'slow doomy sludge, 60 bpm',
    'djent groove', 'full metalcore song with breakdown and solo', 'arabic hijaz metal riff in D', 'clean sad arpeggio intro',
    'bluesy boogie in A', 'happy punk song', 'funky dorian groove', 'epic lead melody in D minor',
  ];
  // Riff = one section; Whole song = intro, verses, choruses, breakdown, solo, outro from scratch
  function setGenMode(m) {
    S.genMode = m === 'song' ? 'song' : 'riff';
    const song = S.genMode === 'song';
    $('#genDlg').dataset.mode = S.genMode;
    document.querySelectorAll('#genMode button').forEach((b) => b.classList.toggle('on', b.dataset.gm === S.genMode));
    $('#genBarsLbl').textContent = song ? 'Bars per part' : 'Bars';
    $('#genBars').querySelector('option[value="1"], option:first-child').disabled = song;
    if (song && $('#genBars').value === '1') $('#genBars').value = '4';
    $('#genIntro').textContent = song
      ? 'Writes a whole song from scratch: intro, two verses, the chorus three times, breakdown, solo and outro. It replaces all sections (Ctrl+Z brings them back).'
      : 'Describe a riff. It is written as tablature for your instrument and tuning, and played. Offline, with musical rules: it writes tabs, not audio.';
    $('#genGo').textContent = song ? 'Generate song and play' : 'Generate and play';
  }
  function bindGenerator() {
    const G = window.Generator;
    $('#genStyle').innerHTML = '<option value="auto">Auto (from description)</option>'
      + G.STYLES.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
    $('#genKey').innerHTML = '<option value="auto">Auto</option>'
      + T.NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
    $('#genScale').innerHTML = '<option value="auto">Auto</option>'
      + T.SCALES.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
    $('#genExamples').innerHTML = GEN_EXAMPLES.map((x) => `<button data-ex="${esc(x)}">${esc(x)}</button>`).join('');
    $('#genExamples').addEventListener('click', (e) => {
      if (e.target.dataset.ex) { $('#genPrompt').value = e.target.dataset.ex; runGenerator(); }
    });
    document.querySelectorAll('#genMode button').forEach((b) => { b.onclick = () => { setGenMode(b.dataset.gm); save(); }; });
    setGenMode(S.genMode);
    $('#btnGen').onclick = () => { setGenMode(S.genMode); $('#genDlg').showModal(); $('#genPrompt').focus(); };
    $('#genClose').onclick = () => $('#genDlg').close();
    $('#genGo').onclick = runGenerator;
    $('#genPrompt').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) runGenerator();
    });
  }
  function runGenerator() {
    stopPlay();
    // "full song ..." in the description switches to the whole song mode
    if (S.genMode !== 'song' && window.Generator.parsePrompt($('#genPrompt').value).song) setGenMode('song');
    const target = S.genMode === 'song' ? 'song' : $('#genTarget').value;
    const seed = Math.floor(Math.random() * 2147483647);
    const r = window.Generator.generate({
      prompt: $('#genPrompt').value, styleId: $('#genStyle').value, key: $('#genKey').value,
      scaleId: $('#genScale').value, bars: +$('#genBars').value, song: target === 'song',
      parts: { breakdown: $('#genBreakdown').checked, solo: $('#genSolo').checked },
      tun: tun(), instrument: S.instrument, seed,
    });
    snapshot();
    const made = r.sections.map((s) => ({ id: uid(), name: s.name, bars: s.bars, cells: s.cells, bpm: s.bpm || null }));
    if (target === 'song') {
      S.sections = made; S.current = 0;
      if (S.title === 'Untitled') S.title = r.styleName + ' song';
    } else if (target === 'add') {
      S.sections.splice(S.current + 1, 0, made[0]); S.current++;
    } else {
      const sec = cur();
      sec.cells = made[0].cells; sec.bars = made[0].bars;
      if (/^Riff \d+$/.test(sec.name)) sec.name = made[0].name;
    }
    S.cursor.step = 0;
    S.selScale = { root: r.key, id: r.scaleId };
    S.selChord = null;
    if ($('#genTempo').checked) {
      S.bpm = r.bpm;
      $('#chkDist').checked = r.dist;
      A.setDist(r.dist);
    }
    clampCursor();
    renderAll();
    const sc = T.scaleById(r.scaleId);
    const what = r.song ? `${r.styleName} song, ${r.sections.length} parts` : r.styleName;
    $('#genStatus').textContent = `${what} in ${T.NAMES[r.key]} ${sc.name}, ${r.bpm} BPM (take #${seed % 10000}).`;
    startPlay(target === 'song');
  }

  // first visit to the browser version: start with a short generated song instead of an empty tab
  function demoSong() {
    try {
      const r = window.Generator.generate({ prompt: 'dark metal riff in E minor', styleId: 'auto', key: 'auto', scaleId: 'auto',
        bars: 2, song: true, tun: tun(), instrument: S.instrument, seed: 20261217 });
      S.sections = r.sections.map((x) => ({ id: uid(), name: x.name, bars: x.bars, cells: x.cells }));
      S.current = 0;
      S.title = 'Demo song';
      S.bpm = r.bpm;
      S.selScale = { root: r.key, id: r.scaleId };
    } catch (e) { /* keep the empty project */ }
  }

  /* ================= audio analysis ================= */
  let lastAudio = null;
  function bindAudio() {
    $('#audioClose').onclick = () => $('#audioDlg').close();
    $('#audioIn').onchange = (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) analyzeFile(f, null);
    };
    $('#audioBody').addEventListener('click', (e) => {
      const card = e.target.closest('.card');
      if (card) {
        S.selScale = { root: +card.dataset.root, id: card.dataset.id };
        refreshAnalysis(); save(); renderAudio();
      } else if (e.target.id === 'audioProg') addProgressionSection();
    });
  }
  async function analyzeFile(f, range) {
    stopPlay();
    const fm = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    const label = f.name + (range ? ` [${fm(range.start)}-${fm(range.end)}]` : '');
    $('#audioBody').innerHTML = '';
    $('#audioStatus').textContent = 'Decoding ' + label + '...';
    $('#audioDlg').showModal();
    try {
      const r = await window.AudioAnalysis.analyze(f, { enabledScales: S.enabledScales, enabledChords: S.enabledChords, range },
        (p) => { $('#audioStatus').textContent = `Analyzing ${label}... ${Math.round(p * 100)}%`; });
      lastAudio = { name: label, r };
      renderAudio();
    } catch (err) {
      $('#audioStatus').textContent = 'Could not analyze this file (' + err.message + ').';
    }
  }
  function renderAudio() {
    const { name, r } = lastAudio;
    const mins = Math.floor(r.duration / 60), secs = Math.round(r.duration % 60);
    $('#audioStatus').innerHTML = `<b>${esc(name)}</b> (${mins}:${String(secs).padStart(2, '0')}) · likely key: <b>${T.NAMES[r.key.root]} ${r.key.mode}</b>`;
    const scales = r.scales.map((s) => {
      const pcs = T.scalePcs(s.root, s.scale);
      const on = S.selScale && S.selScale.root === s.root && S.selScale.id === s.scale.id;
      const chips = pcs.map((p) => `<span class="chip${r.chroma[p] > 0.04 ? ' u' : ''}${p === s.root ? ' r' : ''}">${T.NAMES[p]}</span>`).join('');
      return `<div class="card${on ? ' on' : ''}" data-root="${s.root}" data-id="${s.scale.id}">
        <div class="t"><span>${T.NAMES[s.root]} ${s.scale.name}</span><small class="ok">${Math.round(s.frac * 100)}% of energy</small></div>
        <div class="chips">${chips}</div></div>`;
    }).join('');
    const total = r.chords.reduce((a, c) => a + c.dur, 0) || 1;
    const strip = r.chords.map((c) => {
      const w = (c.dur / total) * 100;
      const label = c.root === null ? '' : T.chordName(c.root, T.chordById(c.id));
      return `<div class="${c.root === null ? 'nc' : ''}" style="width:${w}%" title="${label || 'no chord'} · ${c.start.toFixed(1)}s">${w > 3 ? label : ''}</div>`;
    }).join('');
    const usage = r.usage.map((u) =>
      `<span class="chip u">${T.chordName(u.root, T.chordById(u.id))} ${Math.round(u.frac * 100)}%</span>`).join('');
    $('#audioBody').innerHTML = `
      <h4>Scales that fit (click to show on the fretboard)</h4>
      <div class="cards">${scales}</div>
      <h4>Chords over time</h4>
      <div class="strip">${strip}</div>
      <h4>Most used chords</h4>
      <div class="chips">${usage || '<span class="mut">No clear chords found.</span>'}</div>
      <div class="row"><button id="audioProg" class="primary">Add chord progression as a new section</button></div>`;
  }
  function addProgressionSection() {
    const seq = [];
    for (const c of lastAudio.r.chords) {
      if (c.root === null) continue;
      const prev = seq[seq.length - 1];
      if (!prev || prev.root !== c.root || prev.id !== c.id) seq.push(c);
    }
    if (!seq.length) return;
    const list = seq.slice(0, 16);
    snapshot();
    const sec = newSection(('From ' + lastAudio.name).slice(0, 40), list.length);
    list.forEach((c, i) => {
      const v = chordVoicing(c.root, T.chordById(c.id));
      if (!v) return;
      [0, 8].forEach((st) => v.frets.forEach((f, s) => { if (f !== null) sec.cells[keyOf(s, i * SPB + st)] = f; }));
    });
    S.sections.splice(S.current + 1, 0, sec);
    S.current++;
    S.cursor.step = 0;
    renderAll();
    $('#audioDlg').close();
  }

  /* ================= downloader (desktop app: yt-dlp via the main process) ================= */
  function bindDownload() {
    const rl = window.riffLab;
    const lines = [];
    let lastPath = null;
    const show = () => { const el = $('#dlLog'); el.textContent = lines.join('\n'); el.scrollTop = el.scrollHeight; };
    const log = (t) => {
      if (t.startsWith('[download]') && lines.length && lines[lines.length - 1].startsWith('[download]')) lines[lines.length - 1] = t;
      else lines.push(t);
      show();
    };
    $('#dlClose').onclick = () => $('#dlDlg').close();
    $('#btnDownload').onclick = async () => {
      lines.length = 0; show();
      $('#dlFolder').hidden = true;
      $('#dlDlg').showModal();
      $('#dlUrl').focus();
      if (!rl) {
        log('Downloading works in the desktop app only. The browser version cannot run yt-dlp.');
        $('#dlGo').disabled = true;
        return;
      }
      const c = await rl.ytCheck();
      if (!c.ytdlp) {
        log('yt-dlp is not installed. Install it with:\n  ' + c.hint);
        $('#dlGo').disabled = true;
        return;
      }
      $('#dlGo').disabled = false;
      $('#dlUpdate').hidden = !c.canUpdate;
      log(`yt-dlp ${c.ytdlp}${c.ffmpeg ? '' : ' (ffmpeg is missing: ' + c.hint + ')'}`);
      log(projectDir ? 'Saves into this project: ' + projectDir : 'Saves into the project folder (created when you download).');
    };
    if (rl) rl.onYtProgress(log);
    $('#dlUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#dlGo').click(); });
    $('#dlFolder').onclick = () => PJ.reveal(projectDir);
    $('#dlUpdate').onclick = async () => {
      $('#dlUpdate').disabled = true;
      log('Updating yt-dlp...');
      const r = await rl.ytUpdate();
      log(r.error ? 'Error: ' + r.error : r.output);
      $('#dlUpdate').disabled = false;
    };
    $('#dlGo').onclick = async () => {
      const url = $('#dlUrl').value.trim();
      if (!url || !rl) return;
      $('#dlGo').disabled = true;
      $('#dlFolder').hidden = true;
      const dir = await ensureDir();
      if (!dir) { log('Give the project a name first: the download is stored in its folder.'); $('#dlGo').disabled = false; return; }
      log('Starting...');
      const r = await rl.ytDownload({ url, dir, height: +$('#dlQuality').value, audioOnly: $('#dlAudio').checked });
      $('#dlGo').disabled = false;
      if (r.error) { log('Error: ' + r.error); return; }
      lastPath = r.path;
      log('Saved: ' + r.path);
      $('#dlFolder').hidden = false;
      if ($('#dlLoad').checked) {
        await loadMedia(r.rel, null);
        await PJ.write(dir, JSON.stringify(S, null, 1));
        $('#dlDlg').close();
        toast('Loaded in the player');
      }
    };
  }

  function openExport() {
    $('#asciiOut').value = asciiTab();
    $('#dlg').showModal();
  }

  /* ================= event bindings ================= */
  function bind() {
    $('#selInstr').onchange = (e) => {
      const instr = e.target.value;
      const opts = T.STRING_OPTIONS[instr];
      changeLayout(instr, opts.includes(S.strings) ? S.strings : T.DEFAULT_STRINGS[instr], S.tuningId);
    };
    $('#selStrings').onchange = (e) => changeLayout(S.instrument, +e.target.value, S.tuningId);
    $('#selTuning').onchange = (e) => { S.tuningId = e.target.value; S.selChord = null; renderAll(); };
    $('#bpm').onchange = (e) => { S.bpm = Math.max(40, Math.min(260, +e.target.value || 110)); e.target.value = S.bpm; renderSections(); save(); };
    $('#selAdvance').onchange = (e) => { S.advance = +e.target.value; save(); };
    $('#chkDist').onchange = (e) => A.setDist(e.target.checked);
    $('#btnPlay').onclick = () => startPlay(false);
    $('#btnPlayAll').onclick = () => startPlay(true);
    $('#btnStop').onclick = stopPlay;
    $('#btnUndo').onclick = undo;
    $('#btnRedo').onclick = redo;
    $('#btnExport').onclick = openExport;
    $('#btnClose').onclick = () => $('#dlg').close();
    $('#btnCopy').onclick = () => {
      const ta = $('#asciiOut');
      ta.select();
      try { navigator.clipboard.writeText(ta.value); } catch (e) { document.execCommand('copy'); }
    };
    $('#btnSave').onclick = () => saveFile(false);
    $('#btnSaveAs').onclick = () => saveFile(true);
    $('#btnOpen').onclick = openFile;
    $('#btnNew').onclick = newProject;
    $('#projName').oninput = (e) => { S.title = e.target.value.trim() || 'Untitled'; save(); };
    $('#fileIn').onchange = (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) f.text().then((txt) => { fileHandle = null; loadProject(txt); });
    };
    window.Player.init({
      changed: (d) => { S.audio = d; save(); },
      analyze: analyzeFile,
      loaded: adoptMedia,
      toast,
    });
    bindGenerator();
    bindAudio();
    bindDownload();
    bindLayout();
    bindProjects();

    $('#secBpm').onchange = (e) => {
      const v = Math.round(+e.target.value);
      snapshot();
      cur().bpm = v ? Math.max(30, Math.min(300, v)) : null;
      e.target.value = cur().bpm || '';
      renderSections(); save();
    };
    $('#barDec').onclick = () => setBars(cur().bars - 1);
    $('#barInc').onclick = () => setBars(cur().bars + 1);

    // tab
    $('#tab').addEventListener('click', (e) => {
      const c = e.target.closest('.c');
      if (!c) return;
      setCursor(+c.dataset.s, +c.dataset.t, true);
      $('#tab').focus({ preventScroll: true });
      const f = cur().cells[keyOf(+c.dataset.s, +c.dataset.t)];
      if (f != null) A.play(tun()[+c.dataset.s] + f, A.now(), +c.dataset.s);
    });

    // fretboard
    $('#fb').addEventListener('click', (e) => {
      const r = e.target.closest('.fb-hit');
      if (!r) return;
      fbClick(+r.dataset.s, +r.dataset.f, e.shiftKey);
    });
    $('#chkPart').onchange = (e) => { S.showPart = e.target.checked; renderFretboard(); save(); };
    $('#chkAdv').onchange = (e) => { S.autoAdv = e.target.checked; save(); };
    $('#btnClearOv').onclick = () => { S.selScale = null; S.selChord = null; refreshAnalysis(); save(); };

    // sections
    $('#secList').addEventListener('click', (e) => {
      const el = e.target.closest('.sec');
      if (el && e.target.tagName !== 'INPUT') selectSection(+el.dataset.i);
    });
    $('#secList').addEventListener('dblclick', (e) => {
      const nm = e.target.closest('.nm');
      if (nm) renameSection(+nm.parentElement.dataset.i, nm);
    });
    $('#secAdd').onclick = () => addSection(false);
    $('#secDup').onclick = () => addSection(true);
    $('#secDel').onclick = delSection;
    $('#secUp').onclick = () => moveSection(-1);
    $('#secDown').onclick = () => moveSection(1);

    // analysis
    document.querySelectorAll('#scopeSeg button').forEach((b) => {
      b.onclick = () => { S.scope = b.dataset.scope; renderHeader(); refreshAnalysis(); save(); };
    });
    $('#keySel').onchange = (e) => { S.keyFilter = e.target.value === '' ? null : +e.target.value; refreshAnalysis(); save(); };
    document.addEventListener('click', (e) => {
      const b = e.target.closest('.fold');
      if (!b) return;
      const id = b.dataset.fold;
      S.folded = S.folded || {};
      S.folded[id] = !S.folded[id];
      applyFolds();
      renderFretboard(); renderTab();
      save();
    });
    let rz = null;
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { renderTab(); renderFretboard(); }, 120); });
    $('#chkOnlyScale').onchange = (e) => { S.onlyScale = e.target.checked; refreshAnalysis(); save(); };
    $('#scaleList').addEventListener('click', (e) => {
      const c = e.target.closest('.card');
      if (!c) return;
      const root = +c.dataset.root, id = c.dataset.id;
      const same = S.selScale && S.selScale.root === root && S.selScale.id === id;
      S.selScale = same ? null : { root, id };
      refreshAnalysis(); save();
    });
    $('#chordList').addEventListener('click', (e) => {
      const c = e.target.closest('.card');
      if (!c) return;
      const root = +c.dataset.root, ch = T.chordById(c.dataset.id);
      const act = e.target.dataset.act;
      if (act === 'play') return playChord(root, ch);
      if (act === 'ins') return insertChord(root, ch);
      const same = S.selChord && S.selChord.root === root && S.selChord.id === ch.id;
      S.selChord = same ? null : { root, id: ch.id };
      refreshAnalysis(); save();
      if (!same) playChord(root, ch);
    });
    document.addEventListener('click', (e) => {
      const x = e.target.closest('[data-clr]');
      if (!x) return;
      if (x.dataset.clr === 'scale') S.selScale = null; else S.selChord = null;
      refreshAnalysis(); save();
    });
    $('#scalePills').addEventListener('change', (e) => {
      const id = e.target.dataset.sid;
      S.enabledScales = S.enabledScales.filter((x) => x !== id);
      if (e.target.checked) S.enabledScales.push(id);
      renderTypeCounts(); refreshAnalysis(); save();
    });
    $('#chordPills').addEventListener('change', (e) => {
      const id = e.target.dataset.cid;
      S.enabledChords = S.enabledChords.filter((x) => x !== id);
      if (e.target.checked) S.enabledChords.push(id);
      renderTypeCounts(); refreshAnalysis(); save();
    });
    document.querySelectorAll('[data-types]').forEach((b) => {
      b.onclick = () => {
        const list = b.dataset.types === 'scale' ? T.SCALES : T.CHORDS;
        const ids = list.filter((x) => b.dataset.set === 'all' || (b.dataset.set === 'def' && x.def)).map((x) => x.id);
        if (b.dataset.types === 'scale') S.enabledScales = ids; else S.enabledChords = ids;
        renderPills(); refreshAnalysis(); save();
      };
    });
    bindMenus();
    window.Help.init();

    // keyboard
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', (e) => window.Player.handleKeyUp(e));
    window.addEventListener('blur', () => window.Player.handleKeyUp({ key: 'ArrowLeft' }));
    for (const ev of ['focusin', 'focusout', 'click']) document.addEventListener(ev, () => setTimeout(updateKbMode, 0));
    updateKbMode();
  }

  /* drop-down menus (File, Media, Help) and the Types popovers */
  function closeMenus(except) {
    document.querySelectorAll('.mlist').forEach((m) => { if (m !== except) m.hidden = true; });
    document.querySelectorAll('.mbtn').forEach((b) => b.classList.toggle('open', !!except && $(b.dataset.menu) === except));
  }
  // menus float above everything (panels clip their content), below the button or above it when there is no room
  function placeMenu(m, btn) {
    const r = btn.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    Object.assign(m.style, { position: 'fixed', top: '', bottom: '', left: '', right: '', maxHeight: '' });
    if (m.classList.contains('right')) m.style.right = Math.max(4, W - r.right) + 'px'; else m.style.left = Math.max(4, r.left) + 'px';
    const below = H - r.bottom - 8, above = r.top - 8;
    if (below >= Math.min(m.scrollHeight, 320) || below >= above) { m.style.top = (r.bottom + 4) + 'px'; m.style.maxHeight = below + 'px'; }
    else { m.style.bottom = (H - r.top + 4) + 'px'; m.style.maxHeight = above + 'px'; }
  }
  function bindMenus() {
    window.addEventListener('resize', () => closeMenus(null));
    document.body.classList.toggle('web', !PJ);
    // the browser version (e.g. on GitHub Pages) points to the desktop app once, until it is closed
    let hideBar = false;
    try { hideBar = localStorage.getItem('rifflab.webbar') === 'off'; } catch (e) { /* ignore */ }
    $('#webBar').hidden = !!PJ || hideBar;
    $('#webBarClose').onclick = () => {
      $('#webBar').hidden = true;
      try { localStorage.setItem('rifflab.webbar', 'off'); } catch (e) { /* ignore */ }
      renderTab(); renderFretboard();
    };
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.mbtn');
      if (btn) {
        const m = $(btn.dataset.menu);
        const show = m.hidden;
        closeMenus(show ? m : null);
        m.hidden = !show;
        if (show) placeMenu(m, btn);
        return;
      }
      const list = e.target.closest('.mlist');
      if (list && list.classList.contains('pop')) return;         // the Types popovers stay open while you tick boxes
      if (list && !e.target.closest('button, label')) return;
      closeMenus(null);
    });
  }

  // which part the keyboard drives: the tab editor (digits = frets, arrows = cursor) or the music player
  function updateKbMode() {
    const el = $('#kbMode');
    if (!el) return;
    const inTab = document.activeElement === $('#tab');
    el.textContent = inTab ? 'Keys: tab editor' : 'Keys: player';
    el.classList.toggle('tab', inTab);
  }

  function onKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape' && document.querySelector('.mlist:not([hidden])')) { closeMenus(null); e.preventDefault(); return; }
    if (e.key === 'F1') { e.preventDefault(); closeMenus(null); window.Help.open('manual'); return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(e.shiftKey); return; }
    if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openFile(); return; }
    const tg = e.target.tagName;
    if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || document.querySelector('dialog[open]')) return;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (mod || e.altKey) return;
    if (tg === 'BUTTON') e.target.blur();
    if (e.key === '?') { e.preventDefault(); window.Help.open('keys'); return; }
    if (e.key === 'Escape' && document.activeElement === $('#tab')) { $('#tab').blur(); updateKbMode(); return; }
    // with a track loaded, keys outside the tab editor control the music player (1-9 = markers, Space = play)
    if (window.Player.active() && document.activeElement !== $('#tab') && window.Player.handleKey(e)) {
      e.preventDefault();
      return;
    }
    const { string: s, step: t } = S.cursor;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); typeDigit(+e.key); return; }
    switch (e.key) {
      case 'ArrowLeft': setCursor(s, t - 1); break;
      case 'ArrowRight': setCursor(s, t + 1); break;
      case 'ArrowUp': setCursor(s + 1, t); break;
      case 'ArrowDown': setCursor(s - 1, t); break;
      case 'Home': setCursor(s, 0); break;
      case 'End': setCursor(s, cur().bars * SPB - 1); break;
      case 'Enter': case 'Tab':
        if (e.key === 'Tab' && e.shiftKey) setCursor(s, t - S.advance); else advanceCursor(S.advance);
        break;
      case 'Backspace': case 'Delete':
        if (cur().cells[keyOf(s, t)] != null) { snapshot(); setFret(s, t, null); }
        break;
      case ' ': P.on ? stopPlay() : startPlay(false); break;
      default: return;
    }
    e.preventDefault();
  }

  /* ================= start ================= */
  S = load();
  if (!T.STRING_OPTIONS[S.instrument] || !T.STRING_OPTIONS[S.instrument].includes(S.strings)) {
    S.instrument = 'guitar'; S.strings = 6;
  }
  clampCursor();
  A.setDist(false);
  bind();
  if (firstVisit && !PJ) demoSong();
  renderAll();
  window.Player.setData(S.audio);
  initProject();
})();
