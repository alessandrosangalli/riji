#!/usr/bin/env python3
"""
Generates the two audio assets behind the end-of-timer chime (needs numpy and ffmpeg):

  src/assets/chime.mp3          a soft three-strike bell, repeated three times (~7 s)
  src/assets/silence-frame.mp3  ONE self-contained MP3 frame of silence (24 ms)

At runtime the app repeats the silent frame to fill the time left and appends the chime,
so the phone's media player rings the bell exactly when the timer ends, even with the
screen locked. Both are encoded at 24 kHz mono without the bit reservoir, so every frame
stands alone and frames can be concatenated freely.

Run from the repo root:  python3 scripts/gen-sounds.py
"""
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

RATE = 24_000
OUT = Path('src/assets')
MP3 = ['-ar', str(RATE), '-ac', '1', '-c:a', 'libmp3lame', '-reservoir', '0', '-write_xing', '0', '-id3v2_version', '0']


def bell(freq: float, length: float) -> np.ndarray:
    t = np.arange(int(RATE * length)) / RATE
    partials = [(1.0, 1.0, 1.6), (2.0, 0.45, 0.9), (3.01, 0.22, 0.6), (4.2, 0.12, 0.4)]
    tone = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * freq * r * t) for r, a, d in partials)
    attack = np.minimum(1, t / 0.004)
    return tone * attack


def chime() -> np.ndarray:
    out = np.zeros(int(RATE * 7.2))
    strikes = [(0.0, 880.0), (0.32, 880.0), (0.64, 1174.66)]
    for block in (0.0, 2.4, 4.8):
        for offset, f in strikes:
            s = bell(f, 2.2)
            i = int(RATE * (block + offset))
            out[i : i + len(s)] += s[: len(out) - i]
    return out / np.abs(out).max() * 0.85


def write_wav(path: Path, samples: np.ndarray) -> None:
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((samples * 32767).astype('<i2').tobytes())


def mp3_frames(data: bytes) -> list[bytes]:
    """Split an MPEG-2 Layer III stream into frames."""
    bitrates = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
    frames, i = [], 0
    while i + 4 <= len(data):
        if data[i] != 0xFF or data[i + 1] & 0xE0 != 0xE0:
            i += 1
            continue
        kbps = bitrates[data[i + 2] >> 4]
        padding = (data[i + 2] >> 1) & 1
        size = 72 * kbps * 1000 // RATE + padding
        frames.append(data[i : i + size])
        i += size
    return frames


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / 'chime.wav'
        write_wav(wav, chime())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), *MP3, '-b:a', '32k', str(OUT / 'chime.mp3')], check=True)

        silent = Path(tmp) / 'silence.mp3'
        subprocess.run(
            ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'anullsrc=r={RATE}:cl=mono', '-t', '3', *MP3, '-b:a', '8k', str(silent)],
            check=True,
        )
        frames = mp3_frames(silent.read_bytes())
        middle = frames[len(frames) // 2]
        assert len(middle) == 24, len(middle)
        (OUT / 'silence-frame.mp3').write_bytes(middle)
    print('chime.mp3', (OUT / 'chime.mp3').stat().st_size, 'bytes; silence frame', len(middle), 'bytes')


if __name__ == '__main__':
    main()
