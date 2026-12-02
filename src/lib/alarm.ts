/**
 * End-of-timer alarm for the Android app, scheduled as a native local notification so it
 * chimes and vibrates on time even with the screen locked or the app closed.
 *
 * On the web this is a no-op; the open tab plays the chime via Web Audio (feedback.ts).
 */
import { cancelTimerEnd, scheduleTimerEnd } from '../native/notifications'
import { isNative } from '../platform'

let armed = false

/** Schedules (or reschedules) the timer-end notification `ms` from now. */
export const armAlarm = (ms: number, title: string) => {
  if (!isNative || ms <= 0) return
  armed = true
  void scheduleTimerEnd(ms, title).catch(() => {
    armed = false
  })
}

/** Cancels any pending timer-end notification (pause, cancel, early finish). */
export const disarmAlarm = () => {
  armed = false
  if (!isNative) return
  void cancelTimerEnd()
}

/** True when a native notification is scheduled to ring the chime, so the page should not beep itself. */
export const alarmArmed = () => isNative && armed
