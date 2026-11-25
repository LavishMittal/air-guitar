"""Draw the finger joints detected in the laptop camera preview."""

from pathlib import Path
import json
import time
from types import SimpleNamespace

import cv2
import mediapipe as mp
from strum_detector import FingerStrumDetector
from guitar_audio import GuitarAudio

# Each pair joins two of the 21 landmarks to draw the hand skeleton.
CONNECTIONS = (
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (0, 17), (17, 18), (18, 19), (19, 20),
)
MODEL_PATH = Path(__file__).parent / 'models' / 'hand_landmarker.task'

# The mirrored camera preview reverses the model labels on this setup.
# Press H to switch this mapping if a different camera behaves differently.
SWAP_HAND_LABELS = True

FINGER_TIPS = (8, 12, 16, 20)
FINGER_PIPS = (6, 10, 14, 18)
CHORD_GRID = (
    ('C', 'D', 'E'),
    ('F', 'G', 'A'),
    ('Am', 'Em', 'Dm'),
    ('Cm', 'Gm', 'Fm'),
)
SETTINGS_PATH = Path(__file__).parent / 'air_guitar_settings.json'
DEFAULT_SETTINGS = {
    'line_y': 0.65,
    'margin': 0.018,
    'cooldown_ms': 350,
    'swap_hand_labels': True,
}


class ChordStabilizer:
    def __init__(self, required_frames=4):
        self.required_frames = required_frames
        self.current = None
        self.frames = 0
        self.confirmed = None

    def update(self, candidate):
        if candidate == self.current:
            self.frames += 1
        else:
            self.current = candidate
            self.frames = 1

        if candidate is not None and self.frames >= self.required_frames:
            self.confirmed = candidate
        elif candidate is None:
            self.confirmed = None
        return self.confirmed


def load_settings():
    try:
        with SETTINGS_PATH.open('r', encoding='utf-8') as file:
            saved = json.load(file)
    except (FileNotFoundError, json.JSONDecodeError, OSError, TypeError, ValueError):
        return DEFAULT_SETTINGS.copy()

    settings = DEFAULT_SETTINGS.copy()
    if not isinstance(saved, dict):
        return settings
    try:
        settings['line_y'] = min(0.85, max(0.30, float(saved.get('line_y', settings['line_y']))))
        settings['margin'] = min(0.15, max(0.008, float(saved.get('margin', settings['margin']))))
        settings['cooldown_ms'] = min(1000, max(100, int(saved.get('cooldown_ms', settings['cooldown_ms']))))
        settings['swap_hand_labels'] = bool(saved.get('swap_hand_labels', settings['swap_hand_labels']))
    except (TypeError, ValueError, OverflowError):
        return DEFAULT_SETTINGS.copy()
    return settings


def save_settings(settings):
    try:
        with SETTINGS_PATH.open('w', encoding='utf-8') as file:
            json.dump(settings, file, indent=2)
    except OSError as error:
        print(f'Could not save calibration settings: {error}')


class PointSmoother:
    def __init__(self, alpha=0.38):
        self.alpha = alpha
        self.x = None
        self.y = None

    def update(self, x, y):
        if self.x is None:
            self.x, self.y = x, y
        else:
            self.x = self.alpha * x + (1 - self.alpha) * self.x
            self.y = self.alpha * y + (1 - self.alpha) * self.y
        return self.x, self.y

    def reset(self):
        self.x = None
        self.y = None


def count_extended_fingers(landmarks, tips=FINGER_TIPS, pips=FINGER_PIPS):
    """Count selected extended fingers using distance from the wrist."""
    wrist = landmarks[0]
    extended = 0
    for tip_index, pip_index in zip(tips, pips):
        tip_distance = (
            (landmarks[tip_index].x - wrist.x) ** 2
            + (landmarks[tip_index].y - wrist.y) ** 2
        ) ** 0.5
        pip_distance = (
            (landmarks[pip_index].x - wrist.x) ** 2
            + (landmarks[pip_index].y - wrist.y) ** 2
        ) ** 0.5
        if tip_distance > pip_distance * 1.08:
            extended += 1
    return extended


def chord_for_hand_counts(left_count, right_count):
    if not 1 <= left_count <= 4 or not 1 <= right_count <= 3:
        return None
    return CHORD_GRID[left_count - 1][right_count - 1]


def draw_hand(frame, landmarks):
    height, width = frame.shape[:2]
    points = [(int(point.x * width), int(point.y * height)) for point in landmarks]
    for start, end in CONNECTIONS:
        cv2.line(frame, points[start], points[end], (0, 220, 0), 2)
    for point in points:
        cv2.circle(frame, point, 4, (0, 180, 255), -1)


def main():
    if not MODEL_PATH.is_file():
        print('Missing model: models/hand_landmarker.task. Download it using the README instructions.')
        return

    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(MODEL_PATH)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        num_hands=2,
    )
    camera = cv2.VideoCapture(0)
    settings = load_settings()
    detector = FingerStrumDetector(
        margin=max(0.008, min(0.060, settings['margin'])),
        cooldown_ms=min(1000, max(100, settings['cooldown_ms'])),
    )
    guitar = GuitarAudio()
    strum_count = 0
    flash_until = 0
    swap_hand_labels = settings['swap_hand_labels']
    left_finger_count = 0
    right_chord_finger_count = 0
    chord_stabilizer = ChordStabilizer(required_frames=7)
    right_tip_smoother = PointSmoother(alpha=0.38)
    try:
        if not camera.isOpened():
            print('Could not open the camera. Close other camera apps and check camera permissions.')
            return
        with mp.tasks.vision.HandLandmarker.create_from_options(options) as tracker:
            last_timestamp = -1
            while True:
                success, frame = camera.read()
                if not success:
                    print('Could not read a frame from the camera.')
                    break
                frame = cv2.flip(frame, 1)
                rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
                timestamp = max(time.monotonic_ns() // 1_000_000, last_timestamp + 1)
                last_timestamp = timestamp
                result = tracker.detect_for_video(image, timestamp)
                for hand in result.hand_landmarks:
                    draw_hand(frame, hand)
                # The right index tip controls strumming; the left hand selects chords.
                right_index_tip = None
                left_finger_count = 0
                right_chord_finger_count = 0
                for hand, categories in zip(result.hand_landmarks, result.handedness):
                    if not categories:
                        continue
                    label = categories[0].category_name
                    confidence = getattr(categories[0], 'score', 1.0)
                    if confidence < 0.65:
                        continue
                    if swap_hand_labels:
                        label = {'Left': 'Right', 'Right': 'Left'}.get(label, label)
                    wrist = hand[0]
                    cv2.putText(frame, label,
                                (int(wrist.x * frame.shape[1]),
                                 max(20, int(wrist.y * frame.shape[0]) - 15)),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
                    if label == 'Right':
                        smooth_x, smooth_y = right_tip_smoother.update(hand[8].x, hand[8].y)
                        right_index_tip = SimpleNamespace(x=smooth_x, y=smooth_y)
                        right_chord_finger_count = count_extended_fingers(
                            hand, tips=(12, 16, 20), pips=(10, 14, 18)
                        )
                    elif label == 'Left':
                        left_finger_count = count_extended_fingers(hand)
                raw_chord = chord_for_hand_counts(left_finger_count, right_chord_finger_count)
                selected_chord = chord_stabilizer.update(raw_chord)
                if right_index_tip is None:
                    right_tip_smoother.reset()
                    detector.update(None, timestamp)
                if detector.update(right_index_tip.x if right_index_tip else None, timestamp):
                    strum_count += 1
                    flash_until = timestamp + 300
                    print(f'STRUM {strum_count}')
                    if selected_chord:
                        guitar.play(selected_chord)
                        print(f'Chord: {selected_chord}')

                height, width = frame.shape[:2]
                flashing = timestamp < flash_until
                color = (0, 0, 0)
                if right_index_tip:
                    finger_x = int(right_index_tip.x * width)
                    finger_y = int(right_index_tip.y * height)
                    fingertip_point = (finger_x, finger_y)
                    cv2.circle(frame, fingertip_point, 10, (255, 0, 255), 2)
                    line_length = 72
                    cv2.line(frame,
                             (max(0, finger_x - line_length), finger_y),
                             (min(width - 1, finger_x + line_length), finger_y),
                             color, 3)
                    cv2.circle(frame, fingertip_point, 34, (255, 255, 255), 1)
                status = 'STRUM!' if flashing else 'Move right index left/right across the floating string'
                if right_index_tip is None:
                    status = 'Show the RIGHT index fingertip'
                cv2.putText(frame, status, (20, 70), cv2.FONT_HERSHEY_SIMPLEX,
                            0.55, color, 2)
                cv2.putText(frame, f'Strums: {strum_count}', (20, 100),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 255, 255), 2)
                chord_text = selected_chord or '--'
                cv2.putText(frame, f'Chord: {chord_text}', (20, 130),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 0, 0), 2)
                cv2.putText(frame,
                            f'Chord controls: left={left_finger_count} | right={right_chord_finger_count}',
                            (20, 160),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 255, 0), 2)
                cv2.putText(frame, 'Left 1-4 = row | Right middle/ring/little 1-3 = column',
                            (20, 190),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.54, (180, 220, 255), 2)
                cv2.putText(frame,
                            f'Sensitivity: {detector.margin:.3f} | Cooldown: {detector.cooldown_ms} ms',
                            (20, height - 30),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2)
                text = f'Hands: {len(result.hand_landmarks)} | Q quit | H swap | A/D sensitivity | [/] cooldown | R reset'
                cv2.putText(frame, text, (20, 35), cv2.FONT_HERSHEY_SIMPLEX,
                            0.7, (0, 255, 0), 2)
                cv2.imshow('Air Guitar - Hand Tracking', frame)
                key = cv2.waitKey(1) & 0xFF
                if key in (ord('q'), ord('Q')):
                    break
                if key in (ord('h'), ord('H')):
                    swap_hand_labels = not swap_hand_labels
                    settings['swap_hand_labels'] = swap_hand_labels
                    save_settings(settings)
                    chord_stabilizer = ChordStabilizer(required_frames=4)
                    detector.update(None, timestamp)
                    flash_until = 0
                if key in (ord('a'), ord('A')):
                    detector.margin = max(0.008, detector.margin - 0.002)
                    settings['margin'] = detector.margin
                    save_settings(settings)
                    detector.update(None, timestamp)
                if key in (ord('d'), ord('D')):
                    detector.margin = min(0.060, detector.margin + 0.002)
                    settings['margin'] = detector.margin
                    save_settings(settings)
                    detector.update(None, timestamp)
                if key in (ord('['), ord('{')):
                    detector.cooldown_ms = max(100, detector.cooldown_ms - 50)
                    settings['cooldown_ms'] = detector.cooldown_ms
                    save_settings(settings)
                if key in (ord(']',), ord('}')):
                    detector.cooldown_ms = min(1000, detector.cooldown_ms + 50)
                    settings['cooldown_ms'] = detector.cooldown_ms
                    save_settings(settings)
                if key in (ord('r'), ord('R')):
                    detector = FingerStrumDetector(margin=0.018, cooldown_ms=300)
                    swap_hand_labels = DEFAULT_SETTINGS['swap_hand_labels']
                    settings = DEFAULT_SETTINGS.copy()
                    save_settings(settings)
                    chord_stabilizer = ChordStabilizer(required_frames=4)
                    detector.update(None, timestamp)
                    strum_count = 0
                    flash_until = 0
    finally:
        guitar.stop()
        camera.release()
        cv2.destroyAllWindows()


if __name__ == '__main__':
    main()
