"""Draw the finger joints detected in the laptop camera preview."""

from pathlib import Path
import time

import cv2
import mediapipe as mp
from strum_detector import StrumDetector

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
    detector = StrumDetector()
    strum_count = 0
    flash_until = 0
    swap_hand_labels = SWAP_HAND_LABELS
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
                # Use only the right wrist (landmark 0), not whichever hand is first.
                right_wrist = None
                for hand, categories in zip(result.hand_landmarks, result.handedness):
                    if not categories:
                        continue
                    label = categories[0].category_name
                    if swap_hand_labels:
                        label = {'Left': 'Right', 'Right': 'Left'}.get(label, label)
                    wrist = hand[0]
                    cv2.putText(frame, label,
                                (int(wrist.x * frame.shape[1]),
                                 max(20, int(wrist.y * frame.shape[0]) - 15)),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
                    if label == 'Right':
                        right_wrist = hand[0]
                if detector.update(right_wrist.y if right_wrist else None, timestamp):
                    strum_count += 1
                    flash_until = timestamp + 300
                    print(f'STRUM {strum_count}')

                height, width = frame.shape[:2]
                line_y = int(detector.line_y * height)
                flashing = timestamp < flash_until
                color = (0, 255, 255) if flashing else (255, 180, 0)
                cv2.line(frame, (0, line_y), (width - 1, line_y), color, 3)
                for edge in (-detector.margin, detector.margin):
                    y = int((detector.line_y + edge) * height)
                    cv2.line(frame, (0, y), (width - 1, y), (100, 100, 100), 1)
                if right_wrist:
                    wrist_point = (int(right_wrist.x * width), int(right_wrist.y * height))
                    cv2.circle(frame, wrist_point, 10, (255, 0, 255), 2)
                status = 'STRUM!' if flashing else (
                    'Ready: move down' if detector.armed else 'Raise right wrist above upper line')
                if right_wrist is None:
                    status = 'Show your RIGHT hand to the camera'
                cv2.putText(frame, status, (20, 70), cv2.FONT_HERSHEY_SIMPLEX,
                            0.55, color, 2)
                cv2.putText(frame, f'Strums: {strum_count}', (20, 100),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 255, 255), 2)
                text = f'Hands: {len(result.hand_landmarks)} | Q: quit | H: swap labels'
                cv2.putText(frame, text, (20, 35), cv2.FONT_HERSHEY_SIMPLEX,
                            0.7, (0, 255, 0), 2)
                cv2.imshow('Air Guitar - Hand Tracking', frame)
                key = cv2.waitKey(1) & 0xFF
                if key in (ord('q'), ord('Q')):
                    break
                if key in (ord('h'), ord('H')):
                    swap_hand_labels = not swap_hand_labels
                    detector.update(None, timestamp)
                    flash_until = 0
    finally:
        camera.release()
        cv2.destroyAllWindows()


if __name__ == '__main__':
    main()
