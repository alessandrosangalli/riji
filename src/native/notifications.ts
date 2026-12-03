/**
 * Android reminders and timer alarm, scheduled on the phone itself: they fire with the app
 * closed, the screen locked, and offline.
 *
 * - reminders: one notification per task per day for the next weeks, minus skipped days
 * - timer: exact AlarmManager.setAlarmClock alarm that plays res/raw/chime.wav on USAGE_ALARM
 *   and vibrates, so it rings even on vibrate/silent or while the app is in the foreground
 */
import { registerPlugin } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { FIRST_REMINDER_ID, remindersFor } from '../lib/reminders'
import type { AppData } from '../lib/schema'

export type NativeAlarmCue = {
  at: number
  title: string
  body: string
  sound: string
  isFinal?: boolean
}

const TimerAlarm = registerPlugin<{
  schedule(options: { at: number; title: string; body?: string; sound?: string; isFinal?: boolean }): Promise<void>
  scheduleMany(options: { cues: NativeAlarmCue[] }): Promise<void>
  cancel(): Promise<void>
}>('TimerAlarm')

/** Timer schedule/cancel calls run in order, so a quick start-then-cancel can't race. */
let queue: Promise<unknown> = Promise.resolve()
const inOrder = <T>(job: () => Promise<T>) => {
  const next = queue.then(job, job)
  queue = next.catch(() => {})
  return next
}

export const setupNotifications = async () => {
  await LocalNotifications.createChannel({
    id: 'reminders',
    name: 'Reminders',
    description: 'When a task is about to start',
    importance: 4,
    sound: 'chime.wav',
    vibration: true,
    visibility: 1,
  })
  const { display } = await LocalNotifications.checkPermissions()
  if (display !== 'granted') await LocalNotifications.requestPermissions()
}

/** Replaces every scheduled reminder with the ones these tasks need. */
export const syncReminders = async (data: AppData) => {
  const { notifications } = await LocalNotifications.getPending()
  const stale = notifications.filter((n) => n.id >= FIRST_REMINDER_ID)
  if (stale.length) await LocalNotifications.cancel({ notifications: stale.map((n) => ({ id: n.id })) })

  const reminders = remindersFor(data)
  if (!reminders.length) return
  await LocalNotifications.schedule({
    notifications: reminders.map((r) => ({
      id: r.id,
      channelId: 'reminders',
      title: r.title,
      body: r.body,
      smallIcon: 'ic_stat_riji',
      schedule: { at: r.at, allowWhileIdle: true },
    })),
  })
}

export const scheduleTimerEnd = (ms: number, title: string) =>
  inOrder(async () => {
    if (ms <= 0) return TimerAlarm.cancel()
    await TimerAlarm.schedule({ at: Date.now() + ms, title })
  })

export const scheduleTimerCues = (cues: NativeAlarmCue[]) =>
  inOrder(async () => {
    const future = cues.filter((c) => c.at > Date.now())
    if (!future.length) return TimerAlarm.cancel()
    await TimerAlarm.scheduleMany({ cues: future })
  })

export const cancelTimerEnd = () => inOrder(() => TimerAlarm.cancel()).catch(() => {})
