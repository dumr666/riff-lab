# Riff Lab manual

Riff Lab helps you write riffs as guitar or bass tablature, find the scales and chords that go with them,
and practise along with songs. This manual is also in the app under **Help → Manual** (<kbd>F1</kbd>).

- [The screen](#the-screen)
- [Writing a riff](#writing-a-riff)
- [Scales and chords](#scales-and-chords)
- [Song sections and playback](#song-sections-and-playback)
- [Generator](#generator)
- [Practising along with a song](#practising-along-with-a-song)
- [Downloading videos and audio](#downloading-videos-and-audio)
- [Audio analysis](#audio-analysis)
- [Projects and files](#projects-and-files)
- [Keyboard shortcuts](#keyboard-shortcuts)

## The screen

![Main window](docs/screenshots/main.png)

| Part | What it is for |
|---|---|
| Top bar | Project name, the **File**, **Media** and **Help** menus, **Generate**, instrument and tuning, playback |
| Riff | The tablature of the current section |
| Fretboard | Click to write notes; shows the riff, the scale and the chord |
| Scales / Chords | Suggestions that update while you write |
| Sections | The parts of your song |
| Player and video | They appear when you open an MP3 or a video |

Every panel folds with its ▾ arrow. Drag the borders between the panels to resize them.

## Writing a riff

1. Choose the **instrument** (guitar or bass), the **number of strings** and the **tuning** in the top bar.
   Guitars have 6 to 9 strings and basses 4 to 6. Tunings include standard, drop and lowered ones (E, D, Drop D, Drop C…).
2. Click a cell in the tab. Each row is a string and each column a 1/16 step.
3. Type a fret number. For frets 10–24, type both digits quickly.
4. Move with the arrow keys. <kbd>Enter</kbd> or <kbd>Tab</kbd> jumps forward by the **Step** size (1/16, 1/8 or 1/4).
5. <kbd>Backspace</kbd> deletes a note and <kbd>Ctrl+Z</kbd> undoes.

On the **fretboard**, a click writes the note at the cursor and moves on. Shift+click writes it and stays on the same step,
so you can build a chord. Untick **Advance** to make a plain click stay too.
**Riff notes** shows or hides the notes of the section on the fretboard, and **Clear** removes the scale and chord overlay.

Fretboard colours:

| Colour | Meaning |
|---|---|
| Blue | Notes in your riff |
| Pink | The selected scale (the root is filled) |
| Green | Chord notes that are already in the riff |
| Orange | Chord notes you would need to add |
| Dashed ring | A suggested chord voicing |

## Scales and chords

**Scales** lists the scales that contain the notes you used, best fit first. Each card shows how well the scale fits
and which of your notes it misses. Click a card to show the scale on the fretboard, and click it again to hide it.

- **Any key** limits the list to one key.
- **Section / Song** chooses whether only this section's notes count or the whole song's.
- **Types** chooses which scale types are suggested. There are 32: natural and harmonic minor, major,
  the pentatonics and blues, all modes, melodic minor, Hijaz (Phrygian dominant), Hijaz Kar (double harmonic),
  Nikriz, Hungarian, Persian, Egyptian, Neapolitan, Enigmatic, Prometheus, Hirajoshi, In Sen, Iwato, Pelog and more.
  **Default**, **All** and **None** are quick presets.

**Chords** lists the chords that fit the selected scale, or the best fitting one if none is selected. On each chord,
green notes are already in your riff and **+orange** notes are missing.

- Click a chord to hear it and see it on the fretboard.
- **▶** plays it, and **Insert into tab** writes the voicing at the cursor.
- **In scale** shows only chords built from the scale. Untick it to see more.
- **Types** chooses the chord types (power chords, triads, sus, 7ths, 9ths, diminished…).

## Song sections and playback

Each section can have its own tempo: type it in **BPM** above the tab (leave it empty to follow the song tempo in the top bar).
The generator gives a breakdown of a fast song half the tempo. **▶▶ Song** and the metronome follow these changes.

The **Sections** column holds the parts of your song. **+ New** adds an empty section, **Copy** duplicates the current one,
▲ ▼ reorder them, and a double-click renames one. The number of bars is set above the tab with **−** / **+**.

In the top bar, **▶** plays the current section and **▶▶ Song** plays all sections in order. **■** stops.
**BPM** sets the tempo, **Click** turns on the metronome and **Dist** switches to a distorted guitar sound.

## Generator

**✨ Generate** writes music for your instrument and tuning from a short description, for example:

- *fast dark thrash riff in E minor*
- *metalcore breakdown*
- *shred solo in A harmonic minor*
- *full metalcore song with breakdown and solo*
- *arabic hijaz metal riff in D*

At the top of the dialog choose what to write:

- **Riff** writes one section. **Result** chooses whether it replaces this section or is added as a new one.
- **Whole song** writes a song from scratch and replaces all sections: intro, verse 1, chorus, verse 2, chorus,
  breakdown, solo, chorus and outro. Untick **Breakdown** or **Solo** to leave them out, and **Bars per part** sets the length.
  Writing *full song*, *with breakdown* or *without solo* in the description does the same.

It understands styles (metal chug, metalcore, metalcore breakdown, thrash gallop, djent, doom, punk, rock, blues boogie,
funk, clean arpeggio, lead melody, guitar solo), keys, scales and tempo. Every click gives a new take, and
<kbd>Ctrl+Z</kbd> brings back the previous one. It runs offline with musical rules. It writes tablature, not audio.

## Practising along with a song

![Practice player](docs/screenshots/player.png)

**Media → Open MP3 or video** loads a track. In the desktop app it is copied into the project folder, and it opens again
with the project next time, together with its markers, loop and speed.

**Speed.** The slider goes from 5 % to 150 % and the pitch stays the same. The buttons jump to 10, 25, 50, 75 and 100 %,
and <kbd>↑</kbd> <kbd>↓</kbd> change the speed in steps of 5 %.

**Loop.** Press <kbd>A</kbd> where the part starts and a 30 s loop is set from there. Press <kbd>B</kbd> where it should end.
You can also drag over the waveform to select a loop, or drag the orange loop edges to fine-tune it.
<kbd>L</kbd> turns the loop on and off, and **✕** clears it.

**Markers.** <kbd>M</kbd> adds a marker at the current time, and <kbd>1</kbd>–<kbd>9</kbd> jump to them.
Markers are always numbered in time order, so marker 2 never comes before marker 1. <kbd>Shift</kbd>+number moves that
marker to the current time. Drag a marker on the waveform to move it, and click **✕** on its chip to remove it.

**Moving around.** Click the waveform to jump. <kbd>←</kbd> <kbd>→</kbd> step 0.25 s, and holding them scrubs faster and faster.
<kbd>,</kbd> and <kbd>.</kbd> jump 5 s.

**Metronome along with the song.** Play the track and tap <kbd>T</kbd> on every beat, starting on beat 1 of a bar.
After four taps the tempo is set from that point and the clicks line up with the music; keep tapping to refine it.
Songs often change tempo (a half-time breakdown, a slow bridge): tap again where that happens, or press **+** next to Tempo
to add a change at the play head. The changes show as violet dashed lines on the waveform, with bar lines along the bottom.

- Click a tempo chip (♩120 4/4 · 0:00) to set its BPM and time signature (4/4, 3/4, 2/4, 5/4, 6/4, 6/8, 7/8, 9/8, 12/8),
  halve or double it, move beat 1 to the play head, or delete it. Drag it on the waveform to move it.
- <kbd>C</kbd> or **🥁 Click** turns the clicks on and off. They follow the playback speed, the loop and every jump,
  so they stay in time at 50 % too. The dot next to it flashes on every beat, orange on beat 1.
- **⚙** sets the clicks (every beat, eighths, sixteenths or triplets) and their volume, and turns on the **count-in**:
  one bar of clicks before playing and before every round of the loop.
- **Speed trainer** (also under ⚙): the loop starts slower and gets faster by a step every few rounds, for example
  from 70 % to 100 % by 5 % every 2 loops. Pressing <kbd>A</kbd> for a new loop starts it again from the lowest speed.

**Video.** Videos appear on the right. Drag the divider to make the video bigger. **Focus** hides the analysis panels,
**⤢** goes full screen, and a click on the video plays or pauses it.

**Who gets the keys.** While you type in the tab, the keys belong to the tab editor. Press <kbd>Esc</kbd> or click outside the tab
to give them back to the player. The badge in the player shows which one has them.

## Downloading videos and audio

**Media → Download from a link** (desktop app) saves a video or audio track from YouTube, Vimeo, SoundCloud, Bandcamp and
about a thousand other sites into the project's `media` folder, and opens it in the player.

- Choose the quality (360p to 1080p) or **Audio only**.
- On Windows the downloader is built in. On Linux install `yt-dlp` and `ffmpeg`
  (`sudo dnf install yt-dlp ffmpeg-free` or `sudo apt install yt-dlp ffmpeg`).
- If a site stops working, press **Update downloader** on Windows or update `yt-dlp` with your package manager on Linux.

Only download what you are allowed to, for example your own uploads, free or licensed material, or practice copies
where your local law permits it. Downloading from YouTube is against its terms of service.

## Audio analysis

**Analyze** in the player, or **Media → Analyze an audio file**, guesses the key, the scales that fit and the chords over time.
When a loop is set, only the looped part is analysed. **Add chord progression as a new section** writes the chords it found
into the tab. It works best on guitar, bass or keys. Drums, vocals and heavy distortion blur the result.

## Projects and files

In the desktop app every project is a folder:

```
Documents/Riff Lab/
  My Song/
    project.riff-lab.json    the tab, the sections, the settings, markers and loop
    media/                   MP3s and videos of this project
```

- Changes are saved automatically a moment after you make them. <kbd>Ctrl+S</kbd> saves right away.
- **File → New project** starts empty, and **Save as** makes a copy under a new name, media included.
- **File → Open** lists your projects. **Open a .json file** imports a project saved somewhere else.
- **File → Show project folder** opens the folder in your file manager.
- **File → Export tab as text** gives a plain ASCII tab that you can paste into a forum, a chat or a document.

In the browser version, **Save** downloads a `.json` file and **Open** loads one. Media files are not stored there.

## Keyboard shortcuts

**Project**

| Key | Action |
|---|---|
| <kbd>Ctrl+S</kbd> | Save |
| <kbd>Ctrl+Shift+S</kbd> | Save as a new project |
| <kbd>Ctrl+O</kbd> | Open a project |
| <kbd>Ctrl+Z</kbd> | Undo |
| <kbd>Ctrl+Shift+Z</kbd>, <kbd>Ctrl+Y</kbd> | Redo |
| <kbd>F1</kbd> | Manual |
| <kbd>?</kbd> | Keyboard shortcuts |

**Tab editor** (click into the tab first)

| Key | Action |
|---|---|
| <kbd>0</kbd>–<kbd>9</kbd> | Write a fret (two digits quickly for 10–24) |
| <kbd>←</kbd> <kbd>→</kbd> | Previous / next step |
| <kbd>↑</kbd> <kbd>↓</kbd> | Higher / lower string |
| <kbd>Enter</kbd>, <kbd>Tab</kbd> | Forward by the step size |
| <kbd>Shift+Tab</kbd> | Back by the step size |
| <kbd>Home</kbd> <kbd>End</kbd> | Start / end of the section |
| <kbd>Backspace</kbd>, <kbd>Delete</kbd> | Delete the note |
| <kbd>Space</kbd> | Play / stop the section |
| <kbd>Esc</kbd> | Leave the tab (the keys go back to the player) |

**Player** (a track is loaded and the tab is not focused)

| Key | Action |
|---|---|
| <kbd>Space</kbd> | Play / pause |
| <kbd>←</kbd> <kbd>→</kbd> | Step 0.25 s; hold to scrub faster |
| <kbd>,</kbd> <kbd>.</kbd> | Back / forward 5 s |
| <kbd>↑</kbd> <kbd>↓</kbd> | Speed +5 % / −5 % |
| <kbd>A</kbd> | Start a 30 s loop here |
| <kbd>B</kbd> | End the loop here |
| <kbd>L</kbd> | Loop on / off |
| <kbd>T</kbd> | Tap tempo (tap every beat, starting on beat 1) |
| <kbd>C</kbd> | Metronome on / off |
| <kbd>M</kbd> | Add a marker |
| <kbd>1</kbd>–<kbd>9</kbd> | Jump to a marker |
| <kbd>Shift</kbd>+<kbd>1</kbd>–<kbd>9</kbd> | Move that marker here |

**Mouse**

| Where | Action |
|---|---|
| Fretboard | Click writes a note; Shift+click stays on the step |
| Waveform | Click jumps; drag selects a loop; drag a loop edge, a marker or a tempo change to move it |
| Video | Click plays or pauses; double-click goes full screen |
