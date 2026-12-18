<div align="center">

<img src="build/icon.png" width="96" alt="Riff Lab logo">

# Riff Lab

**Write guitar and bass riffs. Find the scales and chords that fit. Practise along with any song.**

[![Try it in your browser](https://img.shields.io/badge/▶_Try_it_in_your_browser-ff9d3d?style=for-the-badge)](https://dumr666.github.io/riff-lab/)

**Download version 1.2.0:**

[![Windows](https://img.shields.io/badge/⬇_Windows-.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/Dumr666/riff-lab/releases/latest/download/Riff-Lab-1.2.0-portable.exe)
[![Linux AppImage](https://img.shields.io/badge/⬇_Linux-AppImage-FCC624?style=for-the-badge&logo=linux&logoColor=black)](https://github.com/Dumr666/riff-lab/releases/latest/download/Riff-Lab-1.2.0-x86_64.AppImage)
[![Fedora](https://img.shields.io/badge/⬇_Fedora-.rpm-51A2DA?style=for-the-badge&logo=fedora&logoColor=white)](https://github.com/Dumr666/riff-lab/releases/latest/download/riff-lab-1.2.0.x86_64.rpm)
[![Ubuntu / Debian](https://img.shields.io/badge/⬇_Ubuntu_/_Debian-.deb-E95420?style=for-the-badge&logo=ubuntu&logoColor=white)](https://github.com/Dumr666/riff-lab/releases/latest/download/riff-lab_1.2.0_amd64.deb)

<sub>[All downloads and release notes](https://github.com/Dumr666/riff-lab/releases/latest)</sub>

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<br>

<img src="docs/screenshots/main.png" alt="Riff Lab: tab editor, fretboard, scale and chord suggestions" width="100%">

</div>

<br>

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🎼 Tab editor
Click a cell and type the fret. Guitars with **6 to 9 strings** and basses with **4 to 6**, with standard, drop and lowered tunings.

</td>
<td width="50%" valign="top">

### 🎸 Fretboard
Click to write notes, Shift+click to stack a chord. It shows your riff, the selected scale and chord voicings.

</td>
</tr>
<tr>
<td valign="top">

### 🧭 Scales that fit
Lists the scales that contain your notes, best fit first. **32 scale types**: major, minor and the modes, Hijaz, Hijaz Kar, Nikriz, Persian, Hirajoshi, In Sen, Pelog and more.

</td>
<td valign="top">

### 🎹 Chords in context
Lists the chords that fit the scale and shows which notes are already in your riff and which are missing. Play a chord, or insert it into the tab.

</td>
</tr>
<tr>
<td valign="top">

### 🔁 Practice player
Load an MP3 or a video. Slow it down to **5 % without changing the pitch**. Press **A** for a 30 s loop and **B** to set its end. A **metronome that follows the song**: tap the tempo, add tempo changes, count-in and a **speed trainer** for the loop.

</td>
<td valign="top">

### ✨ Riff generator
Type *"fast dark thrash riff in E minor"* and it writes a riff, or a **whole song** with verses, choruses, a **metalcore breakdown** and a **solo**, as tablature. It works offline, with musical rules.

</td>
</tr>
<tr>
<td valign="top">

### 🎧 Audio analysis
Finds the key, the scales and the chords of a track, or of the looped part only.

</td>
<td valign="top">

### 📁 Projects and downloads
Each project is a folder with its tab, MP3s and videos, and it saves automatically. The desktop app can download a video or audio track from a link.

</td>
</tr>
</table>

## 📸 Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/player.png" alt="Practice player with video, loop and markers"><br><sub><b>Practice player</b>: video, A–B loop, markers, 75 % speed</sub></td>
<td width="50%"><img src="docs/screenshots/generator.png" alt="Riff and song generator"><br><sub><b>Generator</b>: describe it and it writes the tab</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/shortcuts.png" alt="Keyboard shortcuts"><br><sub><b>Built-in manual and shortcuts</b> (F1, ?)</sub></td>
<td><img src="docs/screenshots/about.png" alt="About"><br><sub><b>About</b></sub></td>
</tr>
</table>

## ⬇️ Download

Get the latest version from the **[Releases page](https://github.com/Dumr666/riff-lab/releases/latest)**.

| | System | Download (click to download) | Install |
|:-:|---|---|---|
| 🪟 | **Windows** 10 / 11 | [Riff-Lab-1.2.0-portable.exe](https://github.com/Dumr666/riff-lab/releases/latest/download/Riff-Lab-1.2.0-portable.exe) | Run it. Nothing gets installed, and the downloader is built in. |
| 🎩 | **Fedora**, RHEL, openSUSE | [riff-lab-1.2.0.x86_64.rpm](https://github.com/Dumr666/riff-lab/releases/latest/download/riff-lab-1.2.0.x86_64.rpm) | `sudo dnf install ./riff-lab-*.rpm` |
| 🐧 | **Debian**, Ubuntu, Mint | [riff-lab_1.2.0_amd64.deb](https://github.com/Dumr666/riff-lab/releases/latest/download/riff-lab_1.2.0_amd64.deb) | `sudo apt install ./riff-lab_*.deb` |
| 📦 | **Any Linux** | [Riff-Lab-1.2.0-x86_64.AppImage](https://github.com/Dumr666/riff-lab/releases/latest/download/Riff-Lab-1.2.0-x86_64.AppImage) | `chmod +x Riff-Lab-*.AppImage`, then run it |
| 🌐 | **Browser** | nothing to download | Open **[dumr666.github.io/riff-lab](https://dumr666.github.io/riff-lab/)** |

> [!NOTE]
> **Windows:** the exe is not code-signed, so SmartScreen may warn the first time. Click **More info → Run anyway**.
>
> **Linux:** the downloader uses the `yt-dlp` and `ffmpeg` installed on your system:
> `sudo dnf install yt-dlp ffmpeg-free` (Fedora) or `sudo apt install yt-dlp ffmpeg` (Debian/Ubuntu).
>
> **Browser:** it can do everything except downloading, and media files are not kept in projects.
> Your work stays in your browser and nothing is uploaded.

## 📖 How to use it

Read the **[manual](MANUAL.md)**. It is also in the app under **Help → Manual** (<kbd>F1</kbd>),
and <kbd>?</kbd> shows every keyboard shortcut.

<details>
<summary><b>⌨️ Most used keys</b></summary>
<br>

| Key | Tab editor (click into the tab) | Player (tab not focused) |
|---|---|---|
| <kbd>0</kbd>–<kbd>9</kbd> | Write a fret (two digits quickly for 10–24) | Jump to marker 1–9 |
| <kbd>←</kbd> <kbd>→</kbd> | Previous / next step | Step back / forward, hold to scrub |
| <kbd>↑</kbd> <kbd>↓</kbd> | Higher / lower string | Speed +5 % / −5 % |
| <kbd>Space</kbd> | Play / stop the section | Play / pause |
| <kbd>A</kbd> / <kbd>B</kbd> | | Start a 30 s loop / end the loop here |
| <kbd>M</kbd> / <kbd>L</kbd> | | Add a marker / loop on or off |
| <kbd>T</kbd> / <kbd>C</kbd> | | Tap tempo / metronome on or off |
| <kbd>Esc</kbd> | Leave the tab, the keys go back to the player | |

</details>

<details>
<summary><b>🛠️ Building from source</b></summary>
<br>

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/Dumr666/riff-lab.git
cd riff-lab
npm ci
npm start          # run the desktop app
npm run web        # or serve the browser version on http://localhost:8080
```

Packages go into `dist/`:

```bash
./build-linux.sh   # .rpm, .deb and .AppImage (the .rpm needs rpm-build)
./build-win.sh     # portable Windows .exe, built on Linux without Wine
```

`build-win.sh` runs `scripts/fetch-win-tools.sh` first. That script downloads `yt-dlp.exe` and `ffmpeg.exe` into `vendor/win`,
checks their checksums, and they are packed into the exe. They are too large to keep in git.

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

</details>

## 🔒 Privacy

Everything runs on your computer. Riff Lab has no account, no tracking and no server.
It only goes online when you use the downloader.

## 📄 License

[MIT](LICENSE) © 2026 Denis Leskovar

<sub>The Windows version includes [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense) and [FFmpeg](https://ffmpeg.org)
(GPL v3, a [gyan.dev](https://www.gyan.dev/ffmpeg/builds/) build; its license is next to it in the app's `resources/bin`,
and the source code is at [ffmpeg.org](https://ffmpeg.org/download.html)). Both run as separate programs.
The app is built with [Electron](https://www.electronjs.org).</sub>

---

<div align="center">

Made by **Denis Leskovar** · [leskovar.denis@gmail.com](mailto:leskovar.denis@gmail.com)

Found a bug or have an idea? [Open an issue](https://github.com/Dumr666/riff-lab/issues).

</div>
