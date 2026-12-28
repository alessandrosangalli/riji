/** Sound, vibration and screen wake lock for the focus timer. Every call is best-effort. */
import type { SoundId } from './interval'

let ctx: AudioContext | null = null
let wakeLock: WakeLockSentinel | null = null

/** The shared AudioContext, created on demand (call from a user gesture). */
export const audio = () => {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    /* no audio */
  }
  return ctx
}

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

/** Rounded tone with a slow attack and long tail, for the gentle "done" chime. */
const playSoftTone = (c: AudioContext, t0: number, offset: number, freq: number, peak: number) => {
  const gain = c.createGain()
  const osc = c.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = freq
  const start = t0 + offset
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(peak, start + 0.03)
  gain.gain.setTargetAtTime(0.0001, start + 0.03, 0.45)
  osc.connect(gain).connect(c.destination)
  osc.start(start)
  osc.stop(start + 1.4)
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
        // Soft rising G-C-E after a short pause so the vibration comes first (matches chime.wav).
        playSoftTone(c, t0, 0.3, 392, 0.09)
        playSoftTone(c, t0, 0.72, 523.25, 0.13)
        playSoftTone(c, t0, 1.14, 659.25, 0.16)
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
    // Final: two short, spaced taps instead of a long buzz.
    navigator.vibrate?.(short ? [160, 80, 160] : [120, 220, 180])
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
