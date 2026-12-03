/**
 * Timer alarms for the Android app, scheduled as exact native AlarmManager cues so every
 * round transition, warning, pomodoro break, and finish chimes and vibrates on time even
 * with the screen locked or the app closed.
 *
 * On the web this is a no-op; the open tab plays cues via Web Audio (feedback.ts).
 */
import { buildCues } from './interval'
import type { Run } from './schema'
import { cancelTimerEnd, scheduleTimerCues, type NativeAlarmCue } from '../native/notifications'
import { isNative } from '../platform'

let armed = false

/** Schedules (or reschedules) all remaining native cues for `run`. */
export const armRunAlarms = (run: Run, title: string) => {
  if (!isNative) return
  if (run.paused) {
    disarmAlarm()
    return
  }
  const startEpoch = run.end - run.total
  const now = Date.now()
  const cues: NativeAlarmCue[] = buildCues(run.kind ?? 'timer', run.total, run.interval)
    .map((c) => ({
      at: startEpoch + c.atMs,
      title,
      body: c.body,
      sound: c.sound,
      isFinal: !!c.isFinal,
    }))
    .filter((c) => c.at > now)

  if (!cues.length) {
    disarmAlarm()
    return
  }
  armed = true
  void scheduleTimerCues(cues).catch(() => {
    armed = false
  })
}

/** Cancels any pending timer alarms (pause, cancel, early finish). */
export const disarmAlarm = () => {
  armed = false
  if (!isNative) return
  void cancelTimerEnd()
}

/** True when native alarms are scheduled to ring the cues, so the WebView should not double-play. */
export const alarmArmed = () => isNative && armed
