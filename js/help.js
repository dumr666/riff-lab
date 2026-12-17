/* Help dialog: a short manual, the keyboard shortcuts and About. */
(function (g) {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const VERSION = '1.2.0';                       // keep in step with package.json (the desktop app reports its own)
  const AUTHOR = 'Denis Leskovar';
  const EMAIL = 'leskovar.denis@gmail.com';
  const REPO = 'https://github.com/Dumr666/riff-lab';

  const k = (s) => s.split(' ').map((x) => `<kbd>${x}</kbd>`).join(' ');
  const table = (rows) => '<table>' + rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('') + '</table>';

  const KEYS = `
    <h4>Project</h4>${table([
      [k('Ctrl+S'), 'Save'], [k('Ctrl+Shift+S'), 'Save as a new project'], [k('Ctrl+O'), 'Open a project'],
      [k('Ctrl+Z'), 'Undo'], [k('Ctrl+Shift+Z') + ' ' + k('Ctrl+Y'), 'Redo'],
      [k('F1'), 'Manual'], [k('?'), 'This list'],
    ])}
    <h4>Tab editor (click into the tab first)</h4>${table([
      [k('0') + '–' + k('9'), 'Write a fret. Type two digits quickly for frets 10–24.'],
      [k('←') + ' ' + k('→'), 'Previous / next step'],
      [k('↑') + ' ' + k('↓'), 'Higher / lower string'],
      [k('Enter') + ' ' + k('Tab'), 'Move forward by the step size (1/16, 1/8, 1/4)'],
      [k('Shift+Tab'), 'Move back by the step size'],
      [k('Home') + ' ' + k('End'), 'Start / end of the section'],
      [k('Backspace') + ' ' + k('Delete'), 'Delete the note'],
      [k('Space'), 'Play / stop the section'],
      [k('Esc'), 'Leave the tab, the keys go back to the player'],
    ])}
    <h4>Fretboard</h4>${table([
      ['Click', 'Write the note at the cursor and move on'],
      ['Shift + click', 'Write the note and stay on the step (build a chord)'],
    ])}
    <h4>Player (a track is loaded and the tab is not focused)</h4>${table([
      [k('Space'), 'Play / pause'],
      [k('←') + ' ' + k('→'), 'Step back / forward 0.25 s. Hold to scrub, it gets faster the longer you hold.'],
      [k(',') + ' ' + k('.'), 'Back / forward 5 s'],
      [k('↑') + ' ' + k('↓'), 'Speed +5 % / −5 % (5 % to 150 %, pitch stays the same)'],
      [k('A'), 'Start a 30 s loop here'],
      [k('B'), 'End the loop here'],
      [k('L'), 'Loop on / off'],
      [k('T'), 'Tap tempo: tap on every beat, starting on beat 1'],
      [k('C'), 'Metronome on / off'],
      [k('M'), 'Add a marker'],
      [k('1') + '–' + k('9'), 'Jump to a marker'],
      [k('Shift+1') + '–' + k('9'), 'Move that marker here'],
    ])}
    <h4>Waveform and video</h4>${table([
      ['Click', 'Jump there'],
      ['Drag', 'Select a loop'],
      ['Drag a loop edge, a marker or a tempo change', 'Move it'],
      ['Click / double-click the video', 'Play-pause / full screen'],
    ])}`;

  const MANUAL = `
    <h3>Getting started</h3>
    <p>Pick the instrument, the number of strings and the tuning at the top. Click a cell in the tab and type a fret number,
      or click the fretboard. Matching scales and chords show up below while you write.</p>

    <h4>Writing a riff</h4>
    <ul>
      <li>Every row of the tab is a string, every column a 1/16 step. Bars are set with <b>−</b> / <b>+</b>.</li>
      <li><b>Step</b> sets how far the cursor jumps after <kbd>Enter</kbd> or a fretboard click.</li>
      <li>A song is made of <b>sections</b> (intro, verse, chorus…). Add, copy, reorder and rename them in the right column.</li>
      <li>Each section can have its own tempo: <b>BPM</b> above the tab. Leave it empty to use the song tempo from the top bar.</li>
      <li><b>▶</b> plays the section, <b>▶▶ Song</b> plays all sections in order. <b>Click</b> turns on the metronome,
        <b>Dist</b> a distorted sound.</li>
    </ul>

    <h4>Scales and chords</h4>
    <ul>
      <li><b>Scales</b> lists the scales that contain the notes you used, best fit first. Click one to see it on the fretboard (pink).
        Pick a key to see only scales in that key, and <b>Section</b> / <b>Song</b> to choose which notes count.</li>
      <li><b>Chords</b> lists chords that fit the selected scale. Green notes are already in your riff, orange ones are missing.
        ▶ plays a chord, <b>Insert into tab</b> writes it at the cursor.</li>
      <li><b>Types</b> chooses which scale and chord types are suggested, from major and minor to Hijaz, Hirajoshi and 9th chords.</li>
    </ul>

    <h4>Generator</h4>
    <p><b>✨ Generate</b> writes music from a description such as <i>“fast dark thrash riff in E minor”</i>, for your instrument and tuning.
      Choose <b>Riff</b> for one section, or <b>Whole song</b> for a song from scratch: intro, two verses, the chorus three times,
      a breakdown, a solo and an outro (tick which ones you want). Styles include metalcore, metalcore breakdowns and guitar solos.
      It works offline with musical rules. Click again for another take, <kbd>Ctrl+Z</kbd> undoes.</p>

    <h3>Practising along with a song</h3>
    <ul>
      <li><b>Media → Open MP3 or video</b> loads a track into the player. Videos appear on the right, drag the divider to make them bigger,
        or press <b>Focus</b> to hide the analysis panels.</li>
      <li>Slow it down to 5 % with the slider, the presets or <kbd>↑</kbd> <kbd>↓</kbd>. The pitch does not change.</li>
      <li>Press <kbd>A</kbd> where a part starts: a 30 s loop is set. Press <kbd>B</kbd> where it should end, or drag the loop edges
        on the waveform.</li>
      <li>Press <kbd>M</kbd> to drop numbered markers (up to 9) and <kbd>1</kbd>–<kbd>9</kbd> to jump to them.
        Markers are numbered in time order.</li>
      <li><b>Metronome along with the song.</b> Play the track and tap <kbd>T</kbd> on every beat, starting on beat 1: after four taps
        the tempo is set from there and the clicks line up with the music. Where the song changes tempo (a breakdown, a slow part),
        tap again there, or add a change with <b>+</b>. Click a tempo chip to set the BPM, the time signature (4/4, 3/4, 6/8, 7/8…),
        to halve or double it, or to put beat 1 at the play head. <kbd>C</kbd> or <b>🥁 Click</b> turns the clicks on. They follow
        the playback speed and the loop, and the dot flashes on every beat (orange on beat 1).</li>
      <li><b>⚙</b> next to it: clicks on every beat, eighths, sixteenths or triplets, the click volume, a <b>count-in</b> (one bar before
        playing and before every loop), and the <b>speed trainer</b>, which starts the loop slower and speeds it up step by step,
        e.g. from 70 % to 100 % by 5 % every 2 loops.</li>
      <li><b>Analyze</b> guesses the key, scales and chords of the track, or of the loop only. It works best on guitar, bass or keys.</li>
      <li>While you type in the tab, the keys belong to the tab editor. Press <kbd>Esc</kbd> to give them back to the player.
        The badge in the player shows who has them.</li>
    </ul>

    <h4>Downloading (desktop app)</h4>
    <p><b>Media → Download from a link</b> saves a video or audio from YouTube, Vimeo, SoundCloud, Bandcamp and many other sites
      into the project. It uses yt-dlp: on Windows it is built in, on Linux install it with
      <code>sudo dnf install yt-dlp ffmpeg-free</code> (Fedora) or <code>sudo apt install yt-dlp ffmpeg</code> (Debian, Ubuntu).
      If a site stops working, press <b>Update downloader</b>. Only download what you are allowed to.</p>

    <h3>Projects</h3>
    <p>In the desktop app every project is a folder in <b>Documents/Riff Lab</b> with the tab (<code>project.riff-lab.json</code>)
      and a <code>media</code> folder with its MP3s and videos. Changes are saved automatically a moment after you make them.
      <b>File → Open</b> lists your projects, <b>File → Export tab</b> gives a plain text tab you can paste anywhere.</p>
    <p>In the browser version projects are saved as <code>.json</code> files and media files are not stored.</p>`;

  let info = null;
  function about() {
    const v = info ? info.version : VERSION;
    const plat = info ? `Desktop app · Electron ${info.electron} · ${info.platform}` : 'Browser version';
    return `<div class="about">
      <div class="logo">🎸</div>
      <h2>Riff Lab</h2>
      <div class="ver">Version ${v} · ${plat}</div>
      <p>Write guitar and bass riffs: tablature, a fretboard, scale and chord suggestions,
        a riff generator and a practice player with loops, markers and slow-down.</p>
      <dl>
        <dt>Author</dt><dd>${AUTHOR}</dd>
        <dt>Email</dt><dd><a href="mailto:${EMAIL}" target="_blank">${EMAIL}</a></dd>
        <dt>Source code</dt><dd><a href="${REPO}" target="_blank">${REPO.replace('https://', '')}</a></dd>
        <dt>License</dt><dd>MIT</dd>
      </dl>
      <div class="credits">
        Built with <a href="https://www.electronjs.org" target="_blank">Electron</a>. Downloads use
        <a href="https://github.com/yt-dlp/yt-dlp" target="_blank">yt-dlp</a> (Unlicense). The Windows version includes
        <a href="https://ffmpeg.org" target="_blank">FFmpeg</a> (GPL v3, build by <a href="https://www.gyan.dev/ffmpeg/builds/" target="_blank">gyan.dev</a>,
        source code at ffmpeg.org). Sounds are synthesized in the app, nothing is sent anywhere.
      </div>
      <p class="mut">© 2026 ${AUTHOR}</p>
    </div>`;
  }

  function open(tab) {
    const dlg = $('#helpDlg');
    tab = tab || 'manual';
    $('#helpBody').innerHTML = tab === 'keys' ? KEYS : tab === 'about' ? about() : MANUAL;
    $('#helpBody').scrollTop = 0;
    document.querySelectorAll('#helpTabs button').forEach((b) => b.classList.toggle('on', b.dataset.help === tab));
    if (!dlg.open) dlg.showModal();
  }

  function init() {
    if (g.riffLab && g.riffLab.appInfo) g.riffLab.appInfo().then((x) => { info = x; }).catch(() => {});
    $('#helpClose').onclick = () => $('#helpDlg').close();
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-help]');
      if (b) open(b.dataset.help);
    });
  }

  g.Help = { init, open, VERSION };
})(window);
