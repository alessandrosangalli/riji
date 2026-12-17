#!/usr/bin/env python3
"""
Generates the timer audio cues used by Android alarms/notifications (stdlib only):

  android/app/src/main/res/raw/chime.wav       soft rising G-C-E arpeggio after a short pause (timer / pomodoro end, reminders)
  android/app/src/main/res/raw/bell_start.wav  single boxing bell strike (round start)
  android/app/src/main/res/raw/bell_rest.wav   double boxing bell strike (round end -> rest)
  android/app/src/main/res/raw/bell_end.wav    triple boxing bell strike (all rounds complete)
  android/app/src/main/res/raw/clapper.wav     three sharp wooden clacks (10s round warning)
  android/app/src/main/res/raw/countdown.wav   three 1-second ticks (3-2-1 before round)
  android/app/src/main/res/raw/pomo_rest.wav   soft descending two-tone chime (focus -> break)
  android/app/src/main/res/raw/pomo_work.wav   crisp ascending two-tone chime (break -> focus)

Run from the repo root:  python3 scripts/gen-sounds.py
"""
import array
import math
import random
import wave
from pathlib import Path

RATE = 24_000
RAW_DIR = Path('android/app/src/main/res/raw')


def mix_into(buf: list[float], samples: list[float], offset_sec: float) -> None:
    start = int(RATE * offset_sec)
    limit = min(len(buf) - start, len(samples))
    for i in range(max(0, limit)):
        buf[start + i] += samples[i]


def normalize(buf: list[float], peak: float = 0.85) -> list[float]:
    m = max((abs(x) for x in buf), default=0.0)
    if m <= 0:
        return buf
    scale = peak / m
    return [x * scale for x in buf]


def tone(freq: float, length: float, decay: float = 0.11, harmonic: float = 0.18) -> list[float]:
    n = int(RATE * length)
    out = [0.0] * n
    w = 2.0 * math.pi * freq
    for i in range(n):
        t = i / RATE
        env = min(1.0, t / 0.003) * math.exp(-t / decay)
        out[i] = (math.sin(w * t) + harmonic * math.sin(2.0 * w * t)) * env
    return out


def bell_strike(length: float = 1.05) -> list[float]:
    """Metallic boxing ring bell: strong fundamental + slightly inharmonic overtones."""
    partials = (
        (680.0, 1.00, 0.36),
        (1340.0, 0.62, 0.24),
        (2110.0, 0.42, 0.16),
        (2890.0, 0.26, 0.11),
        (3780.0, 0.15, 0.07),
    )
    n = int(RATE * length)
    out = [0.0] * n
    for i in range(n):
        t = i / RATE
        attack = min(1.0, t / 0.0015)
        s = 0.0
        for freq, amp, decay in partials:
            s += amp * math.sin(2.0 * math.pi * freq * t) * math.exp(-t / decay)
        out[i] = s * attack
    return out


def wood_clack(length: float = 0.09, seed: int = 1) -> list[float]:
    """Crisp wooden clapper hit (classic boxing 10-second warning)."""
    rng = random.Random(seed)
    n = int(RATE * length)
    out = [0.0] * n
    for i in range(n):
        t = i / RATE
        attack = min(1.0, t / 0.0008)
        body = (
            1.0 * math.sin(2.0 * math.pi * 1380.0 * t) * math.exp(-t / 0.014)
            + 0.65 * math.sin(2.0 * math.pi * 2320.0 * t) * math.exp(-t / 0.010)
            + 0.45 * (rng.uniform(-1.0, 1.0)) * math.exp(-t / 0.006)
        )
        out[i] = body * attack
    return out


def soft_tone(freq: float, length: float, attack: float = 0.03, decay: float = 0.45) -> list[float]:
    """Warm, rounded tone: smooth (raised-cosine) attack with no click, near-pure sine, long tail."""
    n = int(RATE * length)
    out = [0.0] * n
    w = 2.0 * math.pi * freq
    for i in range(n):
        t = i / RATE
        rise = 0.5 - 0.5 * math.cos(math.pi * t / attack) if t < attack else 1.0
        env = rise * math.exp(-max(0.0, t - attack) / decay)
        fade = min(1.0, (n - i) / (RATE * 0.05))  # no click at the cut
        out[i] = (math.sin(w * t) + 0.06 * math.sin(2.0 * w * t)) * env * fade
    return out


def gen_chime() -> list[float]:
    """
    Gentle "done" cue. Kept calm on purpose, since it plays at alarm volume:
    - starts after 0.3 s of silence so the soft vibration is felt first
    - mid-range pitches (392-659 Hz) instead of a piercing 1 kHz beep
    - 30 ms rounded attack instead of a 3 ms click (sharp onsets trigger the startle reflex)
    - each note louder than the last (a short crescendo), slow spacing, consonant major chord
    - lower overall level
    """
    lead = 0.3
    buf = [0.0] * int(RATE * (lead + 2.2))
    for offset, freq, gain in ((0.0, 392.0, 0.55), (0.42, 523.25, 0.78), (0.84, 659.25, 1.0)):
        note = soft_tone(freq, 1.3)
        mix_into(buf, [x * gain for x in note], lead + offset)
    return normalize(buf, 0.55)


def gen_bell_start() -> list[float]:
    buf = [0.0] * int(RATE * 1.15)
    mix_into(buf, bell_strike(1.1), 0.0)
    return normalize(buf, 0.9)


def gen_bell_rest() -> list[float]:
    buf = [0.0] * int(RATE * 1.45)
    mix_into(buf, bell_strike(0.95), 0.0)
    mix_into(buf, bell_strike(1.1), 0.28)
    return normalize(buf, 0.9)


def gen_bell_end() -> list[float]:
    buf = [0.0] * int(RATE * 1.75)
    mix_into(buf, bell_strike(0.85), 0.0)
    mix_into(buf, bell_strike(0.85), 0.24)
    mix_into(buf, bell_strike(1.2), 0.48)
    return normalize(buf, 0.9)


def gen_clapper() -> list[float]:
    buf = [0.0] * int(RATE * 0.50)
    for idx, offset in enumerate((0.0, 0.14, 0.28)):
        mix_into(buf, wood_clack(0.09, seed=idx + 1), offset)
    return normalize(buf, 0.9)


def gen_countdown() -> list[float]:
    buf = [0.0] * int(RATE * 2.25)
    for offset in (0.0, 1.0, 2.0):
        mix_into(buf, tone(880.0, 0.18, decay=0.045, harmonic=0.12), offset)
    return normalize(buf, 0.8)


def gen_pomo_rest() -> list[float]:
    buf = [0.0] * int(RATE * 1.0)
    mix_into(buf, tone(880.0, 0.45, decay=0.14), 0.0)
    mix_into(buf, tone(659.25, 0.65, decay=0.18), 0.26)
    return normalize(buf, 0.8)


def gen_pomo_work() -> list[float]:
    buf = [0.0] * int(RATE * 1.0)
    mix_into(buf, tone(659.25, 0.42, decay=0.12), 0.0)
    mix_into(buf, tone(987.77, 0.65, decay=0.16), 0.24)
    return normalize(buf, 0.8)


def write_wav(path: Path, samples: list[float]) -> None:
    pcm = array.array('h', (max(-32767, min(32767, int(s * 32767))) for s in samples))
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    sounds = {
        'chime.wav': gen_chime(),
        'bell_start.wav': gen_bell_start(),
        'bell_rest.wav': gen_bell_rest(),
        'bell_end.wav': gen_bell_end(),
        'clapper.wav': gen_clapper(),
        'countdown.wav': gen_countdown(),
        'pomo_rest.wav': gen_pomo_rest(),
        'pomo_work.wav': gen_pomo_work(),
    }
    for name, samples in sounds.items():
        path = RAW_DIR / name
        write_wav(path, samples)
        print(path, path.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
