import { useEffect } from 'react'
import { alarmArmed } from '../lib/alarm'
import { beep, keepScreenOn, vibrate } from '../lib/feedback'
import { actions, timerExpired, useStore } from '../store'

/** Finishes the timer when it reaches zero (also after reopening the app) and keeps the screen awake meanwhile. */
export const useTimerWatcher = () => {
  const run = useStore((s) => s.data.run)

  useEffect(() => {
    if (!run) {
      void keepScreenOn(false)
      return
    }
    if (!run.paused) void keepScreenOn(true)
    const check = () => {
      if (timerExpired(useStore.getState().data, Date.now())) {
        const ringing = alarmArmed() // on Android, the scheduled notification chimes and vibrates
        actions.finishTimer()
        if (!ringing) {
          beep()
          vibrate()
        }
      }
    }
    check()
    const id = setInterval(check, 250)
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
