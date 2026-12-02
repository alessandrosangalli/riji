/**
 * Android notifications, scheduled on the phone itself: they fire with the app closed,
 * the screen locked, after a reboot and offline.
 *
 * - reminders: one notification per task per day for the next weeks, minus skipped days
 * - timer: the end of the running focus timer
 *
 * Both channels play res/raw/chime.wav (the same three tones as the web app).
 */
import { LocalNotifications } from '@capacitor/local-notifications'
import { FIRST_REMINDER_ID, remindersFor } from '../lib/reminders'
import type { AppData } from '../lib/schema'

const TIMER_ID = 1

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
  await LocalNotifications.createChannel({
    id: 'timer',
    name: 'Timer',
    description: 'When a focus timer ends',
    importance: 5,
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
    await LocalNotifications.cancel({ notifications: [{ id: TIMER_ID }] })
    await LocalNotifications.removeDeliveredNotificationsById({ ids: [TIMER_ID] }).catch(() => {})
    if (ms <= 0) return
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TIMER_ID,
          channelId: 'timer',
          title,
          body: 'Done. Time is up.',
          smallIcon: 'ic_stat_riji',
          sound: 'chime.wav',
          schedule: { at: new Date(Date.now() + ms), allowWhileIdle: true },
        },
      ],
    })
  })

export const cancelTimerEnd = () =>
  inOrder(() => LocalNotifications.cancel({ notifications: [{ id: TIMER_ID }] })).catch(() => {})
