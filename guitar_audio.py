"""Small synthesized guitar-chord player."""

import numpy as np
import sounddevice as sd
from functools import lru_cache


SAMPLE_RATE = 44100
CHORDS = {
    'C': (130.81, 164.81, 196.00, 261.63, 329.63),
    'D': (146.83, 185.00, 220.00, 293.66, 369.99),
    'E': (164.81, 207.65, 246.94, 329.63, 415.30),
    'F': (87.31, 130.81, 174.61, 220.00, 261.63),
    'G': (98.00, 123.47, 146.83, 196.00, 246.94),
    'A': (110.00, 138.59, 164.81, 220.00, 277.18),
    'Am': (110.00, 130.81, 164.81, 220.00, 261.63),
    'Em': (82.41, 123.47, 164.81, 196.00, 246.94),
    'Dm': (146.83, 174.61, 220.00, 293.66, 349.23),
    'Cm': (130.81, 155.56, 196.00, 261.63, 311.13),
    'Gm': (98.00, 116.54, 146.83, 196.00, 233.08),
    'Fm': (87.31, 103.83, 130.81, 174.61, 207.65),
}


def karplus_strong(frequency, duration, seed, brightness=0.48):
    length = int(SAMPLE_RATE * duration)
    delay = max(2, int(round(SAMPLE_RATE / frequency)))
    rng = np.random.default_rng(seed)
    ringing = rng.uniform(-brightness, brightness, delay).astype(np.float32)
    output = np.zeros(length, dtype=np.float32)

    for index in range(length):
        if index < delay:
            output[index] = ringing[index]
            continue
        damped = 0.5 * (output[index - delay] + output[max(0, index - delay - 1)])
        output[index] = 0.996 * damped

    time = np.arange(length, dtype=np.float32) / SAMPLE_RATE
    body = (
        1.0 * np.sin(2 * np.pi * frequency * time)
        + 0.28 * np.sin(2 * np.pi * frequency * 2 * time)
        + 0.12 * np.sin(2 * np.pi * frequency * 3 * time)
    )
    output = output * 0.78 + body * 0.18 * np.exp(-1.8 * time)
    return output


@lru_cache(maxsize=24)
def guitar_chord(name, duration=2.4):
    if name not in CHORDS:
        raise ValueError(f'Unknown chord: {name}')

    frequencies = CHORDS[name]
    output = np.zeros(int(SAMPLE_RATE * duration), dtype=np.float32)

    for index, frequency in enumerate(frequencies):
        start = int(index * 0.045 * SAMPLE_RATE)
        string = karplus_strong(
            frequency,
            duration - index * 0.045,
            seed=1009 + index * 97,
            brightness=0.50,
        )
        available = min(len(string), len(output) - start)
        if available > 0:
            output[start:start + available] += string[:available]

    time = np.arange(len(output), dtype=np.float32) / SAMPLE_RATE
    output *= np.exp(-0.78 * time)

    peak = float(np.max(np.abs(output))) if len(output) else 0
    if peak > 0:
        output *= 0.72 / peak
    return output


class GuitarAudio:
    def __init__(self):
        self.audio_ready = True
        try:
            sd.query_devices(kind='output')
        except (sd.PortAudioError, OSError):
            self.audio_ready = False

    def play(self, chord):
        if not self.audio_ready:
            print('No audio output device available.')
            return
        try:
            sd.stop()
            sd.play(guitar_chord(chord), SAMPLE_RATE)
        except (sd.PortAudioError, OSError, ValueError) as error:
            print(f'Could not play audio: {error}')

    def stop(self):
        if self.audio_ready:
            sd.stop()
