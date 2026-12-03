/** Sound, vibration and screen wake lock for the focus timer. Every call is best-effort. */
import type { SoundId } from './interval'

let ctx: AudioContext | null = null
let wakeLock: WakeLockSentinel | null = null

/** Must run inside a user gesture (tapping ▶) so timer cues are allowed to play. */
export const unlockAudio = () => {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
  } catch {
    /* no audio */
  }
}

const playTone = (c: AudioContext, t0: number, offset: number, freq: number, dur: number, peak = 0.35) => {
  const gain = c.createGain()
  const osc = c.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, t0 + offset)
  gain.gain.linearRampToValueAtTime(peak, t0 + offset + 0.003)
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + offset + dur)
  osc.connect(gain).connect(c.destination)
  osc.start(t0 + offset)
  osc.stop(t0 + offset + dur + 0.02)
}

const playBellStrike = (c: AudioContext, t0: number, offset: number) => {
  const partials: [number, number, number][] = [
    [680, 0.28, 0.9],
    [1340, 0.17, 0.65],
    [2110, 0.11, 0.45],
    [2890, 0.07, 0.3],
  ]
  for (const [freq, peak, dur] of partials) {
    playTone(c, t0, offset, freq, dur, peak)
  }
}

const playClack = (c: AudioContext, t0: number, offset: number) => {
  playTone(c, t0, offset, 1380, 0.06, 0.32)
  playTone(c, t0, offset, 2320, 0.045, 0.22)
}

/** Plays a distinct Web Audio cue matching the Android res/raw/*.wav files. */
export const playSound = (sound: SoundId) => {
  if (!ctx) return
  try {
    const c = ctx
    const t0 = c.currentTime
    switch (sound) {
      case 'chime':
        ;[0, 0.3, 0.6].forEach((o) => playTone(c, t0, o, 1046.5, 0.45))
        break
      case 'bell_start':
        playBellStrike(c, t0, 0)
        break
      case 'bell_rest':
        playBellStrike(c, t0, 0)
        playBellStrike(c, t0, 0.28)
        break
      case 'bell_end':
        playBellStrike(c, t0, 0)
        playBellStrike(c, t0, 0.24)
        playBellStrike(c, t0, 0.48)
        break
      case 'clapper':
        ;[0, 0.14, 0.28].forEach((o) => playClack(c, t0, o))
        break
      case 'countdown':
        ;[0, 1, 2].forEach((o) => playTone(c, t0, o, 880, 0.15, 0.3))
        break
      case 'pomo_rest':
        playTone(c, t0, 0, 880, 0.42, 0.3)
        playTone(c, t0, 0.26, 659.25, 0.58, 0.3)
        break
      case 'pomo_work':
        playTone(c, t0, 0, 659.25, 0.38, 0.3)
        playTone(c, t0, 0.24, 987.77, 0.58, 0.3)
        break
    }
  } catch {
    /* ignore */
  }
}

export const beep = () => playSound('chime')

export const vibrate = (short = false) => {
  try {
    navigator.vibrate?.(short ? [160, 80, 160] : [300, 150, 300, 150, 500])
  } catch {
    /* ignore */
  }
}

export const keepScreenOn = async (on: boolean) => {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen')
      wakeLock.addEventListener('release', () => (wakeLock = null))
    } else if (!on && wakeLock) {
      await wakeLock.release()
      wakeLock = null
    }
  } catch {
    /* ignore */
  }
}
