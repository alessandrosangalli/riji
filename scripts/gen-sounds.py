#!/usr/bin/env python3
"""
Generates the chime sound used by Android notification channels (needs numpy):

  android/app/src/main/res/raw/chime.wav   three short, clean tones (~1.1 s)

Run from the repo root:  python3 scripts/gen-sounds.py
"""
import wave
from pathlib import Path

import numpy as np

RATE = 24_000
OUT = Path('android/app/src/main/res/raw/chime.wav')


def tone(freq: float, length: float) -> np.ndarray:
    """A short, clean struck tone: a sine with a quiet octave and a fast decay."""
    t = np.arange(int(RATE * length)) / RATE
    body = np.sin(2 * np.pi * freq * t) + 0.18 * np.sin(2 * np.pi * freq * 2 * t)
    return body * np.minimum(1, t / 0.003) * np.exp(-t / 0.11)


def chime() -> np.ndarray:
    """Three identical short tones, 0.3 s apart (~1.1 s in total)."""
    out = np.zeros(int(RATE * 1.15))
    for offset in (0.0, 0.3, 0.6):
        s = tone(1046.5, 0.5)
        i = int(RATE * offset)
        out[i : i + len(s)] += s[: len(out) - i]
    return out / np.abs(out).max() * 0.8


def write_wav(path: Path, samples: np.ndarray) -> None:
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((samples * 32767).astype('<i2').tobytes())


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    write_wav(OUT, chime())
    print(OUT, OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
