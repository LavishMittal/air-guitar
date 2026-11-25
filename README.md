# Air Guitar Studio

A browser-based gesture guitar with a local Python camera prototype.

## Start the web app

From this folder in the VS Code terminal:

```powershell
.\.venv\Scripts\python.exe serve.py
```

Open **http://127.0.0.1:8000** in Chrome or Edge. Keep the terminal open.
Stop the server with Ctrl+C. If port 8000 is busy, run `serve.py --port 8001`
and open the matching address. The server binds only to this computer and serves
only the app assets and hand model, not the repository or Python environment.

## Play

- Select any of the eight chord cards or use keys 1-8.
- Press Space or click **Strum chord**. Shift+Space reverses the stroke.
- Press M or click **Mute strings** to stop the notes.
- Choose warm acoustic, bright steel, or soft nylon. These use locally bundled steel and nylon guitar note recordings.
- Adjust volume, room ambience, picking strength, and rhythm. Settings persist in your browser.
- Choose a song for guided current/next chord practice.

## Camera controls

Close the Python camera window first. Click **Enable camera**, allow access,
and wait for the tracker. The tracking library loads from a pinned CDN version,
so internet is needed. The model is read from `models/hand_landmarker.task`.
Camera frames are processed in the browser; this app does not record or upload them.
The library's own behavior is governed by its upstream terms.

### New hand controls

- LEFT hand is the play gate: raise the index finger and extend the thumb into
  an L shape. Fold the middle, ring, and little fingers. Hold still to play.
- RIGHT hand selects chords. Raise fingers in order from index to little finger:

| Right fingers up | Thumb folded | Thumb extended |
| --- | --- | --- |
| 1 | C | D |
| 2 | G | Em |
| 3 | Am | A |
| 4 | F | Dm |

The app confirms the shape briefly and strums at the selected 40–140 BPM tempo.
Lowering the left hand or losing a required hand stops the sound. M mutes until
the left play pose is released and formed again. No sweeping movement is needed.
When the camera is off, buttons and Space remain available for previewing sounds.

The camera view includes small chord icons, a live right-hand finger/thumb
readout, a compact current chord, a play indicator, and an audio-output waveform.
Only grey dots are drawn on hand landmarks. Wave and stage accents change with
the selected chord. No microphone is used for the waveform.

The Dm detector now accepts a shorter straight little finger and a modestly
extended thumb; it uses joint angles and palm-relative distances rather than
only strict wrist-distance ratios. Live recognition still depends on lighting,
camera angle, and hand shape; use the readout to see the detected finger count.

### Beginner song guides

Six simplified accompaniment exercises: Tay Hai (Rustom), Let It Be, Stand by Me, I'm Yours,
Perfect, and Knockin' on Heaven's Door. Each includes chord order, number of
strums, a slow practice tempo, right-hand icons, and a link to a full lesson.
They are accompaniment excerpts, not exact full arrangements or original keys.

Click a song card to open live training on the camera screen. The camera starts if needed. Learn with my hands waits for your correct RIGHT-hand chord; Easy: change chords for me selects the chord automatically. Hold the LEFT play pose to play. The overlay shows current/next icons and beat progress; detailed feedback and controls sit below the camera. Exit restores the prior free-play mode. With the camera off, chord buttons and Space also work for practice.

Stop camera releases the device. Switching tabs also stops tracking and mutes
notes. Enable the camera again when you return.

## Python prototype

The existing `camera_check.py`, `hand_tracking.py`, and 12-chord two-hand gesture
mapping remain available. Run the camera app with:

```powershell
.\.venv\Scripts\python.exe hand_tracking.py
```

Left fingers 1-4 select a row; right middle/ring/little fingers 1-3 select a column:

| Left fingers | Right 1 | Right 2 | Right 3 |
| --- | --- | --- | --- |
| 1 | C | D | E |
| 2 | F | G | A |
| 3 | Am | Em | Dm |
| 4 | Cm | Gm | Fm |

Python controls: A/D sensitivity, [/ ] cooldown, H swap hands, R reset, Q quit.
Calibration saves to `air_guitar_settings.json`. Synthesized chord arrays are
cached to avoid regenerating the same chord on every strum. The browser engine
also caches strings and allows overlapping notes rather than stopping each chord.

## Setup on another computer

Python 3.13 is used in this checkout. Create a `.venv` and install:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
New-Item -ItemType Directory -Path models -Force
Invoke-WebRequest -Uri 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task' -OutFile 'models/hand_landmarker.task'
```

Use only `opencv-contrib-python`, not both OpenCV wheel packages: they share the
same `cv2` namespace. On a clean environment the requirements install the correct one.
The web UI and keyboard sound require only a browser and the Python standard-library
server; Python tracking dependencies are for the desktop prototype.

## Validation

```powershell
.\.venv\Scripts\python.exe -m unittest -v test_air_guitar.py
node test_web.mjs
```

The Node checks cover gesture timing, tracking loss, sustained positions,
chord stability, generated sample bounds, and F-major voicing. Live camera accuracy
and audio-device latency depend on your machine and require a hands-on play test.

## Smooth transitions and live training

Free-play chord changes retain the last confirmed shape for up to 700 ms while
fingers reposition. A missing right hand uses a shorter 200 ms grace. The left
play pose filters brief 120 ms recognition glitches; lowering it still pauses.
New chords start on the next beat. Replucked strings fade over 90 ms; changed frets damp over 160 ms. Repeated
strums ring naturally. The beat clock preserves spacing rather than restarting
on each chord change. Mute and camera stop remain explicit pause controls.

Clicking a song opens the live camera trainer directly. Learn with my hands
waits for the target chord and counts only correct strums; Easy: change chords
for me handles chord selection. The trainer displays current/next right-hand
icons, beat progress, detected shape feedback, and restart/exit controls.
## Recorded six-string guitar engine

The browser now plays 38 locally bundled guitar-note recordings: 19 steel-string
and 19 nylon fingerstyle notes, all CC0. The original source records and licenses
are retained under `web/samples/steel/` and `web/samples/nylon/`. Each file is
SHA-256 checked against its source manifest. Download/restore them with:

```powershell
.\.venv\Scripts\python.exe download_samples.py
```

Playback does not need internet after these files are present. The sound badge
says RECORDED only after browser decoding succeeds. If files cannot load it
explicitly shows BACKUP SOUND rather than silently claiming sampled playback.
The download source is the CC0 guitar subset of OpenGM24, recorded from steel
and nylon instruments; no other soundfont banks are bundled.

Chord voicings use standard E-A-D-G-B-E guitar tuning and actual fret positions.
Upstrokes brush treble strings; downstrokes travel bass to treble. Each string
has its own voice and damping. Pick strength changes gain and brightness, and
recorded decays ring between strokes. Individual strings can be picked using
the six string buttons; muted strings are disabled.

Playing styles include steady downstrokes, down/up, acoustic ballad, fingerpicked
arpeggio, and 12/8 sway. The camera play pose drives main beats; the audio engine
schedules the strokes or plucks inside each beat using its own audio clock.
Training progress counts musical beats, not every sub-beat strum. Space remains
a single manual stroke; Shift+Space plays an upstroke.

Tay Hai starts with the acoustic-ballad practice pattern at 80 BPM. The pattern
is D, rest, D U, D U, D U across four main beats. This is a guided accompaniment
exercise, not an exact recording transcription, a vocal track, or a melody player.

## First release and static hosting

The rose-velvet theme keeps the camera center clear. Free play has small left/right
hand guides; song practice has a compact corner card. Training settings and longer
feedback remain below the camera.

Build a deployable folder (Python standard library only):

```powershell
python build_release.py
```

This verifies all 38 recordings and copies only website assets, sound licenses,
and the hand model into `dist/`. It excludes the Python environment, settings,
source prototypes, and screenshots. The model must be downloaded before building;
it is deliberately ignored by Git. Build again after changing website files.

Host the contents of `dist/` at the root of an HTTPS static website. The app uses
absolute asset paths and is not configured for a repository subpath. No Python
server or database is needed on the host. `_headers` supplies camera-only device
permissions and basic response headers on static hosts that support that format.
The tracking library and its WASM files load from a pinned jsDelivr version, so
first-time hand tracking requires internet access. Keyboard and button playback
remain available if camera permission is declined or tracking cannot load.

Before announcing a public URL, test that URL in Chrome and Edge, a phone browser,
and a fresh private window: allow/deny camera access, play both sound banks, switch
chords, start/exit a song, lower the play hand to pause, and switch tabs. Camera
accuracy and speaker latency need a real device check. Desktop browser checks do
not establish phone camera compatibility. Song exercises remain simplified guitar
accompaniments, without original vocals, melody tracks, or full transcriptions.
