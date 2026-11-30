/**
 * End-of-timer alarm that still rings with the screen locked.
 *
 * Phones freeze JavaScript when locked but keep media playing. So when a timer starts we
 * play one audio file that is silent for exactly the time left and ends with the chime:
 * the phone's media player rings it on time even if the page is asleep.
 *
 * The file is built in memory from a 24 ms silent MP3 frame repeated as often as needed,
 * plus the chime (see scripts/gen-sounds.py). About 1 KB per second of timer.
 *
 * `play()` needs a user gesture, so arm/disarm are called synchronously from tap handlers.
 *
 * In the Android app none of this is needed: the end is a scheduled system notification.
 */
import chimeUrl from '../assets/chime.mp3?inline'
import silenceUrl from '../assets/silence-frame.mp3?inline'
import { cancelTimerEnd, scheduleTimerEnd } from '../native/notifications'
import { isNative } from '../platform'

const FRAME_MS = 24
/** Beyond this the file would get large; such timers fall back to the in-page beep. */
const MAX_MS = 4 * 60 * 60_000

const bytes = (dataUrl: string) => Uint8Array.from(atob(dataUrl.split(',')[1] ?? ''), (c) => c.charCodeAt(0))
let chime: Uint8Array | null = null
let silence: Uint8Array | null = null

let el: HTMLAudioElement | null = null
let url: string | null = null
let armed = false
let stopping = false

type Handlers = { onEnded: () => void; onPause: () => void; onPlay: () => void }
let handlers: Handlers | null = null

/** Wires lock-screen / headphone controls back to the timer. */
export const setAlarmHandlers = (h: Handlers) => {
  handlers = h
}

const element = () => {
  if (el) return el
  el = new Audio()
  el.preload = 'auto'
  el.addEventListener('ended', () => {
    armed = false
    handlers?.onEnded()
  })
  // paused from the lock screen or by another app taking over the audio
  el.addEventListener('pause', () => {
    if (!stopping && armed && !el!.ended) handlers?.onPause()
  })
  return el
}

const buildFile = (ms: number) => {
  chime ??= bytes(chimeUrl)
  silence ??= bytes(silenceUrl)
  const frames = Math.max(0, Math.round(ms / FRAME_MS))
  const out = new Uint8Array(frames * silence.length + chime.length)
  for (let i = 0; i < frames; i++) out.set(silence, i * silence.length)
  out.set(chime, frames * silence.length)
  return new Blob([out], { type: 'audio/mpeg' })
}

const setMediaSession = (title: string | null) => {
  if (!('mediaSession' in navigator)) return
  try {
    if (!title) {
      navigator.mediaSession.metadata = null
      navigator.mediaSession.setActionHandler('pause', null)
      navigator.mediaSession.setActionHandler('play', null)
      return
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist: 'Riji · focus',
      artwork: [{ src: `${import.meta.env.BASE_URL}icon-512.png`, sizes: '512x512', type: 'image/png' }],
    })
    navigator.mediaSession.setActionHandler('pause', () => handlers?.onPause())
    navigator.mediaSession.setActionHandler('play', () => handlers?.onPlay())
  } catch {
    /* unsupported action */
  }
}

/** Starts (or restarts) the silent track so the chime lands `ms` from now. */
export const armAlarm = (ms: number, title: string) => {
  if (isNative) {
    armed = true
    void scheduleTimerEnd(ms, title).catch(() => (armed = false))
    return
  }
  if (ms > MAX_MS) return disarmAlarm()
  try {
    const audio = element()
    stopping = true
    audio.pause()
    stopping = false
    if (url) URL.revokeObjectURL(url)
    url = URL.createObjectURL(buildFile(ms))
    audio.src = url
    armed = true
    setMediaSession(title)
    audio.play().catch(() => {
      armed = false
    })
  } catch {
    armed = false
  }
}

/** Stops the track (pause, cancel, manual finish). */
export const disarmAlarm = () => {
  armed = false
  if (isNative) return void cancelTimerEnd()
  setMediaSession(null)
  if (!el) return
  stopping = true
  el.pause()
  el.removeAttribute('src')
  el.load()
  stopping = false
  if (url) URL.revokeObjectURL(url)
  url = null
}

/** True while the track is playing towards the chime, so the page should not beep on its own. */
export const alarmArmed = () => (isNative ? armed : armed && !!el && !el.paused)
