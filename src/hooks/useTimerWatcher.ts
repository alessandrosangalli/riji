import { useEffect, useRef } from 'react'
import { alarmArmed } from '../lib/alarm'
import { keepScreenOn, playSound, vibrate } from '../lib/feedback'
import { buildCues } from '../lib/interval'
import { remainingMs } from '../lib/schedule'
import { actions, timerExpired, useStore } from '../store'

/**
 * Watches the active timer: fires Web Audio phase cues on transitions (when native Android
 * alarms are not handling them), finishes the timer at zero, and keeps the screen awake.
 */
export const useTimerWatcher = () => {
  const run = useStore((s) => s.data.run)
  const lastElapsedRef = useRef<number>(0)

  useEffect(() => {
    if (!run) {
      lastElapsedRef.current = 0
      void keepScreenOn(false)
      return
    }
    if (!run.paused) void keepScreenOn(true)

    const cues = buildCues(run.kind ?? 'timer', run.total, run.interval)
    // Start tracking from the current elapsed position so resuming/skipping doesn't replay old cues.
    lastElapsedRef.current = Math.max(0, run.total - remainingMs(run, Date.now()))

    const check = () => {
      const data = useStore.getState().data
      const cur = data.run
      if (!cur || cur.paused) return
      const now = Date.now()
      const left = remainingMs(cur, now)
      const elapsed = cur.total - left

      if (timerExpired(data, now)) {
        const ringing = alarmArmed()
        const finalCue = cues.at(-1)
        actions.finishTimer()
        if (!ringing) {
          playSound(finalCue?.sound ?? 'chime')
          vibrate(false)
        }
        return
      }

      const prev = lastElapsedRef.current
      if (elapsed > prev) {
        const crossed = cues.filter((c) => !c.isFinal && c.atMs > prev && c.atMs <= elapsed)
        lastElapsedRef.current = elapsed
        if (crossed.length && !alarmArmed()) {
          // If the tab woke up after skipping several cues, play only the latest one.
          const latest = crossed.at(-1)!
          playSound(latest.sound)
          vibrate(true)
        }
      }
    }

    check()
    const id = setInterval(check, 200)
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      check()
      if (!run.paused) void keepScreenOn(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [run])
}
