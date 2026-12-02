/** Sound, vibration and screen wake lock for the focus timer. Every call is best-effort. */

let ctx: AudioContext | null = null
let wakeLock: WakeLockSentinel | null = null

/** Must run inside a user gesture (tapping ▶) so the end-of-timer beep is allowed to play. */
export const unlockAudio = () => {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
  } catch {
    /* no audio */
  }
}

export const beep = () => {
  if (!ctx) return
  try {
    const t0 = ctx.currentTime
    // same three tones as android/app/src/main/res/raw/chime.wav
    ;[0, 0.3, 0.6].forEach((offset) => {
      const gain = ctx!.createGain()
      const osc = ctx!.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = 1046.5
      gain.gain.setValueAtTime(0, t0 + offset)
      gain.gain.linearRampToValueAtTime(0.35, t0 + offset + 0.003)
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + offset + 0.45)
      osc.connect(gain).connect(ctx!.destination)
      osc.start(t0 + offset)
      osc.stop(t0 + offset + 0.47)
    })
  } catch {
    /* ignore */
  }
}

export const vibrate = () => {
  try {
    navigator.vibrate?.([300, 150, 300, 150, 500])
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
