# 🎸 Riff Lab

**Write guitar and bass riffs and practise along with songs.**
Tablature editor, fretboard, scale and chord suggestions, a riff generator and a practice player
with loops, markers and slow-down. Desktop app for Windows and Linux, and a browser version.

**[▶ Try it in your browser](https://dumr666.github.io/riff-lab/)**, nothing to install. If you like it, [download the desktop app](../../releases/latest).

![Riff Lab: tab editor, fretboard, scales and chords](docs/screenshots/main.png)

## Features

- **Tab editor**: click a cell and type the fret. Guitars with 6 to 9 strings and basses with 4 to 6, with standard, drop and lowered tunings.
- **Fretboard**: click to write notes, Shift+click to stack chords. It shows the notes of your riff, the selected scale and chord voicings.
- **Scales that fit**: lists the scales that contain your notes, best fit first. There are 32 scale types, from major, minor and the modes to Hijaz, Hijaz Kar, Nikriz, Persian, Hirajoshi, In Sen and Pelog.
- **Chords in context**: lists the chords that fit the scale and shows which notes are already in the riff and which are missing. You can play a chord or insert it into the tab.
- **Song sections**: intro, verse, chorus and so on. Play one section or the whole song, with a metronome and a distorted guitar sound.
- **Riff generator**: describe what you want (*"fast dark thrash riff in E minor"*) and it writes a riff or a whole song as tablature. It works offline and uses musical rules, not AI audio.
- **Practice player** for MP3s and videos:
  - Slow down to 5 % without changing the pitch.
  - Start a 30 s loop with **A**, set its end with **B**, or drag the loop edges.
  - Add numbered markers (up to 9) and jump to them with the number keys.
  - Videos play in a resizable panel beside the tab.
- **Audio analysis**: finds the key, the scales and the chords of a track, or of the looped part only.
- **Downloader** (desktop app): gets a video or audio track from a link with [yt-dlp](https://github.com/yt-dlp/yt-dlp). The Windows version includes it.
- **Projects**: each project is a folder in `Documents/Riff Lab` that holds the tab and its media. Changes are saved automatically.

| Practice player with video, loop and markers | Generator |
|---|---|
| ![Player](docs/screenshots/player.png) | ![Generator](docs/screenshots/generator.png) |

## Download

Get the latest version from the **[Releases page](../../releases/latest)**.

| System | File | How to install |
|---|---|---|
| Windows 10/11 | `Riff-Lab-<version>-portable.exe` | Download it and run it. Nothing gets installed, and the downloader is built in. |
| Fedora, RHEL, openSUSE | `riff-lab-<version>.x86_64.rpm` | `sudo dnf install ./riff-lab-<version>.x86_64.rpm` |
| Debian, Ubuntu, Mint | `riff-lab_<version>_amd64.deb` | `sudo apt install ./riff-lab_<version>_amd64.deb` |
| Other Linux | `Riff-Lab-<version>-x86_64.AppImage` | `chmod +x Riff-Lab-*.AppImage`, then run it |

**Windows:** the exe is not code-signed, so SmartScreen may warn the first time you run it.
Click **More info → Run anyway**.

**Linux:** the downloader uses the `yt-dlp` and `ffmpeg` installed on your system:

```bash
sudo dnf install yt-dlp ffmpeg-free        # Fedora
sudo apt install yt-dlp ffmpeg             # Debian / Ubuntu
```

**Browser:** use it at **[dumr666.github.io/riff-lab](https://dumr666.github.io/riff-lab/)**, or serve `index.html` yourself
(for example `python3 -m http.server`). The browser version can do everything except downloading, and it does not keep
media files in projects. Your work stays in your browser; nothing is uploaded.

## How to use it

Read the **[manual](MANUAL.md)**. It is also in the app under **Help → Manual** (<kbd>F1</kbd>),
and **Help → Keyboard shortcuts** (<kbd>?</kbd>) lists every key.

The most used keys:

| Key | Tab editor (click into the tab) | Player (tab not focused) |
|---|---|---|
| <kbd>0</kbd>–<kbd>9</kbd> | Write a fret (two digits quickly for 10–24) | Jump to marker 1–9 |
| <kbd>←</kbd> <kbd>→</kbd> | Previous / next step | Step back / forward (hold to scrub) |
| <kbd>↑</kbd> <kbd>↓</kbd> | Higher / lower string | Speed +5 % / −5 % |
| <kbd>Space</kbd> | Play / stop the section | Play / pause |
| <kbd>A</kbd> / <kbd>B</kbd> | | Start a 30 s loop / end the loop here |
| <kbd>M</kbd> / <kbd>L</kbd> | | Add a marker / loop on or off |
| <kbd>Esc</kbd> | Leave the tab, the keys go back to the player | |

## Building from source

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/Dumr666/riff-lab.git
cd riff-lab
npm ci
npm start                 # run the desktop app
npm run web               # or serve the browser version on http://localhost:8080
```

Packages go into `dist/`:

```bash
./build-linux.sh          # .rpm, .deb and .AppImage (the .rpm needs rpm-build: sudo dnf install rpm-build)
./build-win.sh            # portable Windows .exe, built on Linux without Wine
```

`build-win.sh` runs `scripts/fetch-win-tools.sh` first. That script downloads `yt-dlp.exe` and `ffmpeg.exe` into `vendor/win`,
checks their checksums, and then they are packed into the exe. They are not kept in git because they are large.

The code is plain JavaScript, HTML and CSS with no build step:

| File | What it does |
|---|---|
| `index.html`, `style.css` | Layout and styles |
| `js/app.js` | Tab editor, fretboard, suggestions, projects, keyboard |
| `js/theory.js` | Notes, tunings, scales, chords and their ranking |
| `js/generator.js` | Riff and song generator |
| `js/player.js` | Practice player: waveform, loop, markers, speed |
| `js/audio-analysis.js` | Key, scale and chord detection (FFT, chroma) |
| `js/sound.js` | Plucked string synthesis and metronome |
| `js/help.js` | Manual, shortcuts and About |
| `main.js`, `preload.js` | Electron: project folders, the downloader |

## Privacy

Everything runs on your computer. Riff Lab has no account, no tracking and no server. The only time it goes online is
when you use the downloader or **Update downloader**.

## License

[MIT](LICENSE) © 2026 Denis Leskovar

The Windows version includes [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense) and [FFmpeg](https://ffmpeg.org)
(GPL v3, a [gyan.dev](https://www.gyan.dev/ffmpeg/builds/) build; its license is next to it in the app's `resources/bin`,
and the source code is at [ffmpeg.org](https://ffmpeg.org/download.html)). Both run as separate programs.
The app itself is built with [Electron](https://www.electronjs.org).

## Author

**Denis Leskovar**, [leskovar.denis@gmail.com](mailto:leskovar.denis@gmail.com)

Bug reports and ideas are welcome as [issues](../../issues).
