# Air Guitar

A planned webcam-controlled virtual guitar using Python and hand tracking.

## Status
Camera preview, hand tracking, and a downward-strum detector are implemented. Chord selection and audio playback are not implemented yet.

## First prototype
- Track both hands using the laptop camera.
- Select C, G, Am, and F with simple left-hand gestures.
- Trigger a guitar chord with a right-hand downward strum.
- Display the selected chord and prevent repeated triggers from one strum.

## Milestones
1. Camera preview and hand tracking.
2. One strum plays one chord.
3. Four chord gestures and visual feedback.
4. Tune responsiveness and document limitations.
5. Record a demo and publish measured results.

## Development workflow
Make a focused change, test it, commit it with a descriptive message, then push to GitHub.

## Hand tracking preview

Install the dependencies in your project environment:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Download the hand tracking model once:

```powershell
New-Item -ItemType Directory -Path models -Force | Out-Null
Invoke-WebRequest -Uri 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task' -OutFile 'models/hand_landmarker.task'
```

Run the preview and hold one or both hands up to the camera:

```powershell
.\.venv\Scripts\python.exe hand_tracking.py
```

Press Q in the preview window to quit. This milestone draws hand landmarks; chord selection and music playback are not implemented yet.


## Strum detection

Run `hand_tracking.py`. Show your right hand; its wrist is marked with a purple circle.
Raise that wrist above the upper grey line, then move downward across the blue line
and below the lower grey line. A detected movement flashes STRUM and increases the
counter. Raise the wrist again to prepare the next strum. Upward movement does not
trigger a strum. A short cooldown and a gap around the string reduce repeated triggers.
Tracking loss resets readiness. This is a visual movement test; it does not play sound.

Keep your hand visible in good light. Detection thresholds may need tuning for your
camera and movement. Press Q to quit.
