# Air Guitar Studio

Play a virtual acoustic guitar with your hands, right in your browser. Choose
chords with your right hand, hold the rhythm with your left, and learn through
guided song practice. Buttons and keyboard controls also work without a camera.

**Status:** v1.0 beta — main features implemented; online deployment pending.

![Air Guitar Studio with its rose-and-plum theme](docs/images/studio.jpg)

## Features

- Real-time tracking of both hands, with eight chord gestures.
- 38 recorded steel-string and nylon guitar notes, with real six-string voicings.
- Downstrokes, upstrokes, individual string picking, and five rhythm styles.
- Per-string decay and damping for smoother chord transitions.
- Six song exercises with current/next hand gestures and beat progress.
- Compact camera guides, grey landmark dots, and an audio-output waveform.
- Adjustable tempo, picking strength, volume, and room ambience.
- Responsive rose-and-plum interface and browser-saved preferences.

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
| **Space** / Strum chord | Play one downstroke |
| **Shift+Space** | Play one upstroke |
| **M** / Mute strings | Stop ringing notes |
| String buttons | Pick an individual unmuted string |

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

Hold each shape briefly so it can settle. Use **Swap left / right hand labels**
if handedness is reversed. During camera play, the left play pose also gates
button-triggered sounds. After muting with M, release and form the play pose again
to resume. **Stop camera** releases the device. Switching tabs stops tracking and
mutes sound; enable the camera again when you return.

## Guided song practice

Choose Tay Hai (Rustom), Let It Be, Stand by Me, I'm Yours, Perfect, or
Knockin' on Heaven's Door to open the live trainer.

- **Learn with my hands:** waits for the correct right-hand chord.
- **Easy: change chords for me:** selects each target chord automatically.
- Hold the left play pose to play. The corner card shows current/next gestures
  and beat progress; settings and detailed feedback stay below the camera.
- With the camera off, select the requested chord and press Space to practise.

These are simplified accompaniment exercises in beginner-friendly keys. They do
not reproduce original vocals, melody tracks, or full song arrangements.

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
are scheduled with the audio clock, while training counts main beats rather than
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
```

Checks cover chord gestures, Dm recognition, timing, tracking loss, song progress,
sample integrity, guitar voicings, rhythm subdivisions, and audio scheduling.
Live hand accuracy and speaker latency still require hands-on testing.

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

The bundled steel and nylon recordings are CC0. Source records and licenses are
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
