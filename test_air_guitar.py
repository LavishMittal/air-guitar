import unittest
from types import SimpleNamespace
import json
import tempfile
from pathlib import Path

from guitar_audio import CHORDS, guitar_chord
import hand_tracking
from hand_tracking import (
    ChordStabilizer,
    CHORD_GRID,
    count_extended_fingers,
    chord_for_hand_counts,
)
from strum_detector import FingerStrumDetector, StrumDetector


class StrumDetectorTests(unittest.TestCase):
    def test_finger_detector_can_retrigger_after_tracking_gap(self):
        detector = FingerStrumDetector()
        detector.update(0.50, 0)
        detector.update(0.54, 50)
        self.assertTrue(detector.update(0.54, 100))
        self.assertFalse(detector.update(0.50, 500))
        detector.update(0.54, 550)
        self.assertTrue(detector.update(0.54, 600))

    def test_finger_strum_uses_horizontal_motion(self):
        detector = FingerStrumDetector(margin=0.018, cooldown_ms=300)

        self.assertFalse(detector.update(0.50, 0))
        self.assertFalse(detector.update(0.51, 50))
        self.assertFalse(detector.update(0.54, 100))
        self.assertTrue(detector.update(0.54, 150))

    def test_downward_movement_detects_strum(self):
        detector = StrumDetector()

        self.assertFalse(detector.update(0.55, 0))
        self.assertTrue(detector.update(0.75, 100))

    def test_upward_movement_does_not_detect_strum(self):
        detector = StrumDetector()

        self.assertFalse(detector.update(0.75, 0))
        self.assertFalse(detector.update(0.55, 100))

    def test_tracking_loss_resets_readiness(self):
        detector = StrumDetector()

        detector.update(0.55, 0)
        self.assertFalse(detector.update(None, 100))
        self.assertFalse(detector.update(0.75, 150))

    def test_cooldown_rejects_repeated_strum(self):
        detector = StrumDetector(cooldown_ms=350)

        detector.update(0.55, 0)
        self.assertTrue(detector.update(0.75, 100))
        detector.update(0.55, 150)
        detector.update(0.75, 200)
        self.assertFalse(detector.update(0.76, 250))

    def test_old_movement_is_discarded(self):
        detector = StrumDetector()

        detector.update(0.55, 0)
        detector.update(0.56, 100)
        self.assertFalse(detector.update(0.75, 400))


class ChordGestureTests(unittest.TestCase):
    @staticmethod
    def landmarks_for_finger_count(count, tips, pips):
        points = [SimpleNamespace(x=0.0, y=0.0) for _ in range(21)]
        for tip_index, pip_index in zip(tips, pips):
            points[pip_index].y = -0.4
            points[tip_index].y = -0.8
        for index in range(count, len(tips)):
            tip_index = tips[index]
            points[tip_index].y = -0.3
        return points

    def test_both_hand_counts_select_all_chords(self):
        left_tips, left_pips = (8, 12, 16, 20), (6, 10, 14, 18)
        right_tips, right_pips = (12, 16, 20), (10, 14, 18)
        for row, expected_row in enumerate(CHORD_GRID, start=1):
            left_hand = self.landmarks_for_finger_count(row, left_tips, left_pips)
            self.assertEqual(count_extended_fingers(left_hand), row)
            for column, expected_chord in enumerate(expected_row, start=1):
                with self.subTest(left=row, right=column):
                    right_hand = self.landmarks_for_finger_count(column, right_tips, right_pips)
                    self.assertEqual(
                        count_extended_fingers(right_hand, right_tips, right_pips),
                        column,
                    )
                    self.assertEqual(chord_for_hand_counts(row, column), expected_chord)

    def test_invalid_finger_combinations_select_no_chord(self):
        self.assertIsNone(chord_for_hand_counts(0, 1))
        self.assertIsNone(chord_for_hand_counts(1, 0))
        self.assertIsNone(chord_for_hand_counts(5, 1))
        self.assertIsNone(chord_for_hand_counts(1, 4))

    def test_chord_must_remain_stable_before_selection(self):
        stabilizer = ChordStabilizer(required_frames=4)

        self.assertIsNone(stabilizer.update('C'))
        self.assertIsNone(stabilizer.update('C'))
        self.assertIsNone(stabilizer.update('C'))
        self.assertEqual(stabilizer.update('C'), 'C')

        stabilizer.update(None)
        self.assertIsNone(stabilizer.confirmed)


class GuitarAudioTests(unittest.TestCase):
    def test_repeated_chord_uses_cached_samples(self):
        self.assertIs(guitar_chord('C'), guitar_chord('C'))

    def test_supported_chords_generate_audio(self):
        for chord in CHORDS:
            with self.subTest(chord=chord):
                audio = guitar_chord(chord)
                self.assertGreater(audio.size, 40000)
                self.assertLessEqual(float(abs(audio).max()), 0.721)


class CalibrationSettingsTests(unittest.TestCase):
    def test_non_object_settings_use_defaults(self):
        original_path = hand_tracking.SETTINGS_PATH
        try:
            with tempfile.TemporaryDirectory() as directory:
                hand_tracking.SETTINGS_PATH = Path(directory) / 'settings.json'
                hand_tracking.SETTINGS_PATH.write_text('[]', encoding='utf-8')
                self.assertEqual(hand_tracking.load_settings(), hand_tracking.DEFAULT_SETTINGS)
        finally:
            hand_tracking.SETTINGS_PATH = original_path

    def test_saved_settings_are_loaded(self):
        original_path = hand_tracking.SETTINGS_PATH
        with tempfile.TemporaryDirectory() as directory:
            hand_tracking.SETTINGS_PATH = Path(directory) / 'settings.json'
            settings = {
                'line_y': 0.72,
                'margin': 0.08,
                'cooldown_ms': 500,
                'swap_hand_labels': False,
            }
            hand_tracking.save_settings(settings)
            self.assertEqual(hand_tracking.load_settings(), settings)
        hand_tracking.SETTINGS_PATH = original_path

    def test_missing_settings_use_defaults(self):
        original_path = hand_tracking.SETTINGS_PATH
        with tempfile.TemporaryDirectory() as directory:
            hand_tracking.SETTINGS_PATH = Path(directory) / 'missing.json'
            self.assertEqual(hand_tracking.load_settings(), hand_tracking.DEFAULT_SETTINGS)
        hand_tracking.SETTINGS_PATH = original_path


if __name__ == '__main__':
    unittest.main()
