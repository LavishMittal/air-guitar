# Air Guitar Studio

Play a virtual acoustic guitar with your hands, right in your browser. Choose
chords with your right hand, hold the rhythm with your left, and learn through
guided song practice. Buttons and keyboard controls also work without a camera.

**Status:** v2.0 beta — playable browser guitar with recorded audio and hand controls.

![Air Guitar Studio with its cold-blue studio theme](docs/images/studio.jpg)

## Features

- Real-time tracking of both hands, with eight chord gestures.
- 90 recorded steel-string and nylon guitar notes, with real six-string voicings.
- Downstrokes, upstrokes, individual string picking, and nine rhythm styles.
- Per-string decay and damping for smoother chord transitions.
- Seven accompaniment studies with current/next hand gestures and beat progress.
- A clear camera image with gesture guides below it, grey dots, and an output waveform.
- Expanded camera view, 720p preview where supported, and adjustable gesture response.
- Adjustable tempo, picking strength, volume, and room ambience.
- Responsive cold-blue interface and browser-saved preferences.
- Camera-independent Listen mode, a four-chord sound check, and a real output meter.
- Background hand tracking, an independent audio clock, and explicit manual control.
- A playable 0–12 fretboard, extra chord voicings, key shift, and palm muting.

## Technology

| Technology | Role |
| --- | --- |
| HTML and CSS | Page structure, responsive layouts, and theme |
| JavaScript modules | App state, gesture rules, audio scheduling, and training |
| MediaPipe Hand Landmarker | Pretrained hand landmark detection |
| Web Audio API | Recorded-note playback, effects, and waveform analysis |
| Python | Local server, release builder, downloader, and desktop prototype |

The pretrained model supplies hand landmarks. The app interprets them using
geometry, chord mappings, and timing rules; no custom AI model was trained.

## Run locally

You need Python 3 and a modern browser. The browser app uses a Python
standard-library server; it does not need the desktop prototype's dependencies.

### 1. Get the project

```powershell
git clone https://github.com/LavishMittal/air-guitar.git
cd air-guitar
```

If you already have this repository, open a terminal in its folder instead.

### 2. Download the hand model

The model is excluded from Git. Run these commands in PowerShell:

```powershell
New-Item -ItemType Directory -Path models -Force
Invoke-WebRequest -Uri 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task' -OutFile 'models/hand_landmarker.task'
```

Recordings are bundled in `web/samples/`. To restore missing recordings:

```powershell
python download_samples.py
```

### 3. Start the app

```powershell
python serve.py
```

Open **http://127.0.0.1:8000/**. Keep the terminal open; press **Ctrl+C** to stop.
If the port is busy, run `python serve.py --port 8001` and open the matching address.
The server binds to this computer and serves only app assets and the hand model.

## How to play

### Buttons and keyboard

| Control | Action |
| --- | --- |
| Chord cards or keys **1–8** | Select C, G, Am, F, D, Em, A, or Dm |
| **Space** / Strum | Play one downstroke |
| **Shift+Space** | Play one upstroke |
| **M** / Mute strings | Stop ringing notes |
| String buttons | Pick an individual unmuted string |
| **Play rhythm** | Start/pause steady playback without hand-pose requirements |
| Fretboard buttons | Play any note on six strings, frets 0–12 |

### Hand gestures

Click **Enable camera**, allow access, and keep both palms visible in good light.
Close any Python camera preview or other app already using the device.

**Left hand — hold to play:** raise the index finger and extend the thumb into an
L shape. Fold the other fingers. Hold still for the selected rhythm; lower your
hand to pause. No sweeping movement is required.

**Right hand — choose a chord:** raise fingers from index to little finger.

| Right fingers raised | Thumb folded | Thumb extended |
| --- | --- | --- |
| 1 | C | D |
| 2 | G | Em |
| 3 | Am | A |
| 4 | F | Dm |

Hold each shape briefly so it can settle. Use **Swap hand labels** if needed.
Clicking a chord switches to manual control, so tracking cannot overwrite it.
Manual strums and note buttons work with the camera on or off. The L shape controls
automatic rhythm; it does not block explicit button presses. Lower and reform the
pose after Stop to resume camera playback.

**Hands-only rhythm changes:** keep the existing left thumb-and-index L shape
and select **Right-hand gestures** with **Easy · hold left L shape**. After a
chord is recognized, close the right hand into a fist for 0.3–1.2 seconds, then
return to a chord shape to request the next rhythm. Hold the fist for at least
1.2 seconds before returning to restore **Automatic song rhythm**. One release
produces one command. The recognized chord is held through the fist gesture;
normal open-finger chord shapes retain their existing mappings. Tracking loss
or releasing the left play pose cancels the command.

Rhythm changes enter at the next four-pulse bar boundary during playback.
While paused, they apply immediately. The rhythm status shows the current or
queued pattern. Selecting a song or starting practice restores automatic rhythm;
the pattern follows the song's intro, verse and chorus as the lesson advances.
The checkbox and rhythm menu provide equivalent on-screen controls. Song Coach
mode keeps chord selection with the player; Follow chooses chords automatically.

Optional **Expressive** mode uses a left-hand downward/upward motion for strokes;
motion speed controls strength. Hold mode preserves stationary L-shape playing.
**Stop camera** releases the device without stopping an intentional camera-free
demo. Switching tabs pauses all sound and tracking.

## Guided song practice

Choose Tum Hi Ho, Tay Hai (Rustom), Let It Be, Stand by Me, I'm Yours, Perfect,
or Knockin' on Heaven's Door.

1. **Listen to accompaniment:** plays the selected excerpt from beginning to end,
   without a camera. Loop phrase is optional; playback otherwise stops naturally.
2. **Practise this song:** opens the compact current/next gesture guide. Press
   Play rhythm for keyboard practice, or enable the camera and use the left pose.
3. **Easy:** handles chord changes automatically. **Coach:** waits for the correct
   chord while retaining the beat grid. Buttons or right-hand gestures can select it.

**Recording key** is the default. Easy gestures stay the same while the sound
uses the reference key. **Easy shape key** removes the shift. Each lesson resets
its key and tempo, so a previous song's settings cannot accidentally carry over.
Choose 100%, 85% or 70% speed to practise without changing pitch.

| Song | Gesture key → recording key | Reference pulse | Excerpt |
| --- | --- | --- | --- |
| Tum Hi Ho | Am → Fm | 87 BPM | Intro, verse and chorus, 23 bars |
| Tay Hai | C → C | Approx. 63.5 BPM, half-time | Simplified refrain, 8 bars |
| Let It Be | C → C | 72 BPM | Beginner verse and chorus, 12 bars |
| Stand by Me | G → A | 120 BPM | Main progression, 8 bars |
| I'm Yours | G → B | 76 BPM, half-time | Verse and chorus with A7 tag, 17 bars |
| Perfect | G → A♭ | 63 dotted-quarter pulses/min | Verse in 12/8, 8 bars |
| Knockin' on Heaven's Door | G → G | 69 BPM | Main phrase, 8 bars |

Tum Hi Ho begins at bar 5 of the linked guitar chart, omitting the four-bar piano
opening. Its verse ending holds F for six beats. In the chorus, Em lasts 1.5 beats
and F lasts 2.5; the scheduler handles that eighth-note change. Destination-key
guitar voicings keep Fm/B♭m/E♭/Cm/D♭ within standard guitar range. The current shape
and sounding chord are labelled separately. The generic picked introduction is
an accompaniment texture, not a transcription of the recognizable piano motif.

These are guitar accompaniment excerpts, not complete recordings. They contain
no original vocals or lead melody and do not automatically synchronize with an
external recording. Tempos are practice references, not a live tempo map.
The fretboard provides notes for your own melody playing. Em7/Cadd9/A7/Fmaj7 use
their base chord's gesture. Each song links to its arrangement reference.

The camera expands on startup and preserves the full received image without
cropping. All instructions and beat indicators sit below the video. **Compact
view** restores the sound desk beside it on wide screens. **Gesture response**
offers Responsive (default), Balanced and Steady: Responsive confirms a chord
after 65 ms of consistent observations instead of 180 ms and accepts a slightly
bent finger. Actual latency also includes camera capture and model inference;
brief release protection still prevents a single missed frame cutting the sound.

Arrangement verification: [Tum Hi Ho chord timing](https://strumtheguitar.com/wp-content/uploads/2016/08/Aashiqui-2-Tum-Hi-Ho-Guitar-Chords.pdf),
[Tum Hi Ho published key](https://www.musicnotes.com/sheetmusic/arijit-singh/tum-hi-ho/MN0126344_D3),
[Stand by Me](https://tomasmichaud.com/stand-by-me-guitar/),
[I'm Yours](https://www.musikalessons.com/blog/2016/11/im-yours-chords-tutorial/),
[Perfect](https://www.fender.com/articles/songs/learn-perfect-ed-sheeran-guitar).

## How it works

```text
Camera → hand landmarks → gesture rules → stable chord + left play gate
                                                    ↓
Buttons and keyboard → app state → rhythm timing → recorded guitar strings
                                                    ↓
                                        sound + visual feedback
```

Chord confirmation filters brief recognition changes. A confirmed chord is retained
for up to 700 ms during visible finger changes, with a shorter 200 ms grace when
the right hand disappears. The left play pose filters 120 ms glitches. Strokes
are scheduled by an independent look-ahead audio-clock transport. A worker runs
hand inference off the UI thread. Training counts main beats rather than
every stroke. Each guitar string has its own ringing voice and damping.

## Project structure

```text
web/
  index.html          Page structure
  style.css           Theme and responsive layouts
  app.mjs             Controls, camera loop, and app state
  gestures.mjs        Finger geometry and gesture timing
  music.mjs           Guitar notes, rhythms, and audio engine
  songs.mjs           Song exercises and progress
  hand-icons.mjs      Gesture illustrations
  transport.mjs       Camera-independent beat clock and stroke detection
  tracker.worker.mjs  Background hand inference
  audio-quality.html Local-only offline audio rendering checks
  samples/            Recorded notes and source/license records
models/               Downloaded hand model (ignored by Git)
serve.py              Local web server
build_release.py      Static release builder
download_samples.py   Recording downloader and integrity checks
test_web.mjs          Browser-logic and audio checks
```

## Checks

With Node.js available:

```powershell
node test_web.mjs
node test_transport.mjs
node test_deploy.mjs
```

Checks cover chord gestures, Dm recognition, timing, tracking loss, song progress,
sample integrity, guitar voicings, rhythm subdivisions, and audio scheduling.
For an actual recorded-audio check, start the local server, open
http://127.0.0.1:8000/audio-quality.html and click Run audio check. It renders C/Am/F/G
and all seven complete study timelines, checking non-silent beats, distinct chord
waveforms, finite samples and output headroom. This test page is excluded from
release builds. Live hand accuracy and speaker latency still need hands-on checks.

## Deployment

### Vercel

The repository includes `vercel.json`, which selects the **Other** framework
preset, skips package installation, builds with `node build_static.mjs`, and
publishes only `dist/`. This is a static website; the Python prototype is not
a Vercel Python service. No Python entrypoint is needed.

The Node build verifies the guitar recordings and automatically downloads the
ignored hand model from its pinned official URL if missing, checking its SHA-256
before publishing. An existing local model is also verified. It needs Node.js
18 or later, with no npm dependencies.

```powershell
node build_static.mjs
node test_deploy.mjs
```

Import this repository into Vercel, keep the repository root as Root Directory,
and choose **Other** if the dashboard previously detected Python. The committed
configuration supplies the build and output settings. Push the configuration
before redeploying; redeploying an older commit will not include the fix.

### Other static hosts

Build the static website after downloading the hand model:

```powershell
python build_release.py
```

The builder verifies the recordings and copies website assets, sound licenses,
and the model into `dist/`. It excludes the Python environment, personal settings,
prototype source files, and documentation images.

Publish `dist/` at the **root of an HTTPS static website**. No Python runtime or
database is required on the host. The app uses absolute asset paths; hosting under
a repository subpath such as `/air-guitar/` requires path changes first.
The generated `_headers` file provides basic headers on hosts that support it.

Before announcing a live URL, check camera permission approval/denial, both sound
banks, chord changes, song start/exit, tab switching, and camera stop in Chrome,
Edge, and on a real phone. Phone-size desktop checks do not establish mobile
camera compatibility.

## Privacy and troubleshooting

- Camera frames are processed in the browser; this app does not record or upload
  them. The waveform uses guitar output audio, not the microphone.
- The pinned tracking library and WASM load from a CDN, so hand tracking requires
  internet access. The hand model is served with the app.
- Hosted camera access requires HTTPS; localhost works for development.
- If camera permission is denied or the device is busy, use the buttons.
- **BACKUP SOUND** identifies synthesized fallback if recordings fail to load.
  **RECORDED** appears after recordings are decoded successfully.
- Recognition varies with lighting, camera angle, device speed, and hand position.

## Sound files

The 90 bundled steel and nylon recordings are CC0 and cover native MIDI 40–84.
Notes outside that range, when transposing, reuse the nearest recording with pitch
conversion. Picking strength adjusts level and brightness; small stroke variations
are generated, not additional recorded velocity layers. The bundled recordings are CC0. Source records and licenses are
retained in [steel](web/samples/steel/LICENSE.txt) and
[nylon](web/samples/nylon/LICENSE.txt). The downloader and release builder verify
SHA-256 hashes. Sample licensing applies to the sound files.

## Optional Python prototype

The earlier desktop prototype is separate from the website. Create a virtual
environment and install its dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe camera_check.py
.\.venv\Scripts\python.exe hand_tracking.py
```

Close the camera-check window with **Q** before starting hand tracking. The
prototype has a different 12-chord mapping: left fingers 1–4 choose a row;
right middle/ring/little fingers 1–3 choose a column.

| Left fingers | Right 1 | Right 2 | Right 3 |
| --- | --- | --- | --- |
| 1 | C | D | E |
| 2 | F | G | A |
| 3 | Am | Em | Dm |
| 4 | Cm | Gm | Fm |

Controls: **A/D** sensitivity, **[ / ]** cooldown, **H** swap hands, **R** reset,
**Q** quit. Calibration is saved to an ignored settings file.

Run desktop tests after installing those dependencies:

```powershell
.\.venv\Scripts\python.exe -m unittest -v test_air_guitar.py
```
