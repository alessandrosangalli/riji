/**
 * Quiet rewards for finishing things: a soft pen "tok" for each task or step, and a stamp
 * with a warm chord the first time a day is complete. Best-effort and never in the way:
 * no sound while the phone is on vibrate/silent or with "Completion sounds" off.
 */
import { read, write } from '../storage/local'
import { STORAGE_PREFIX } from '../config'
import { isNative } from '../platform'
import { nativeHaptic, ringerNormal, type HapticKind } from '../native/haptics'
import { audio } from './feedback'

const SOUND_KEY = `${STORAGE_PREFIX}.rewardSound`
const SEALED_KEY = `${STORAGE_PREFIX}.sealed`

export const rewardSoundOn = () => read(SOUND_KEY) !== 'off'
export const setRewardSound = (on: boolean) => write(SOUND_KEY, on ? null : 'off')

/** Days already celebrated, so unticking and ticking again doesn't replay the stamp. */
export const claimSeal = (key: string): boolean => {
  let days: string[] = []
  try {
    days = JSON.parse(read(SEALED_KEY) ?? '[]') as string[]
  } catch {
    /* corrupt: start over */
  }
  if (days.includes(key)) return false
  write(SEALED_KEY, JSON.stringify([...days, key].slice(-60)))
  return true
}

const noise = (c: AudioContext, seconds: number) => {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate)
  const ch = buf.getChannelData(0)
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  return src
}

const env = (c: AudioContext, start: number, peak: number, attack: number, decay: number) => {
  const g = c.createGain()
  g.gain.setValueAtTime(0, start)
  g.gain.linearRampToValueAtTime(peak, start + attack)
  g.gain.setTargetAtTime(0.0001, start + attack, decay)
  return g
}

/** A pen touching paper: a tiny filtered-noise tap with a soft low body. Under 0.1 s. */
const playTick = (c: AudioContext) => {
  const t = c.currentTime + 0.01
  const n = noise(c, 0.08)
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1900
  bp.Q.value = 1.1
  n.connect(bp).connect(env(c, t, 0.05, 0.003, 0.012)).connect(c.destination)
  n.start(t)
  n.stop(t + 0.08)

  const o = c.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(320, t)
  o.frequency.exponentialRampToValueAtTime(190, t + 0.05)
  o.connect(env(c, t, 0.05, 0.004, 0.018)).connect(c.destination)
  o.start(t)
  o.stop(t + 0.1)
}

/** A stamp pressed on paper (soft low thud), then a warm C major chord that blooms and fades. */
const playSeal = (c: AudioContext) => {
  const t = c.currentTime + 0.01
  const o = c.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(150, t)
  o.frequency.exponentialRampToValueAtTime(70, t + 0.12)
  o.connect(env(c, t, 0.16, 0.004, 0.05)).connect(c.destination)
  o.start(t)
  o.stop(t + 0.3)

  const n = noise(c, 0.1)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 700
  n.connect(lp).connect(env(c, t, 0.08, 0.002, 0.02)).connect(c.destination)
  n.start(t)
  n.stop(t + 0.1)

  const chord: [number, number, number][] = [
    [261.63, 0.045, 0.16],
    [329.63, 0.035, 0.22],
    [392.0, 0.032, 0.28],
    [523.25, 0.018, 0.34],
  ]
  for (const [freq, peak, delay] of chord) {
    const s = t + delay
    const tone = c.createOscillator()
    tone.type = 'sine'
    tone.frequency.value = freq
    tone.connect(env(c, s, peak, 0.04, 0.5)).connect(c.destination)
    tone.start(s)
    tone.stop(s + 2.2)
  }
}

const haptic = (kind: HapticKind) => {
  if (isNative) {
    void nativeHaptic(kind).catch(() => {})
    return
  }
  try {
    navigator.vibrate?.(kind === 'tick' ? 8 : 24)
  } catch {
    /* ignore */
  }
}

const sound = async (kind: HapticKind) => {
  if (!rewardSoundOn()) return
  const c = audio()
  if (!c) return
  if (isNative && !(await ringerNormal().catch(() => true))) return
  if (kind === 'tick') playTick(c)
  else playSeal(c)
}

/** Feedback for one task or step checked off. */
export const rewardTick = () => {
  haptic('tick')
  void sound('tick')
}

/** Feedback for the first time a day is complete. `quiet` skips sound and haptic (the timer chime is already ringing). */
export const rewardSeal = (quiet = false) => {
  if (quiet) return
  haptic('seal')
  void sound('seal')
}
