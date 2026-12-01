import { addDays, dayKey } from './date'
import { instancesFor, isDone, isSkipped } from './schedule'
import type { AppData, Task } from './schema'

/** Lead times offered in the task editor, in minutes before the task. null = no reminder. */
export const REMIND_OPTIONS: [number | null, string][] = [
  [null, 'Off'],
  [0, 'On time'],
  [1, '1 min'],
  [5, '5 min'],
  [15, '15 min'],
  [60, '1 hour'],
]

/** Tasks remind on time unless set otherwise. */
export const remindOf = (task: Task) => (task.remind === undefined ? 0 : task.remind)

export const remindLabel = (min: number | null) =>
  min === null ? 'No reminder' : min === 0 ? 'On time' : `${REMIND_OPTIONS.find(([m]) => m === min)?.[1] ?? `${min} min`} before`

/** One scheduled notification at a fixed moment. */
export type Reminder = { id: number; title: string; body: string; at: Date }

export const FIRST_REMINDER_ID = 1000
/** How far ahead reminders are scheduled. The app reschedules whenever it opens or data changes. */
export const REMINDER_DAYS = 28
/** Android allows 500 alarms per app; stay well under it. */
const MAX_REMINDERS = 300

/**
 * Every reminder the phone should hold, one per task per day for the next few weeks.
 * Untimed, skipped, finished and until-done-completed tasks never remind.
 */
export const remindersFor = (data: AppData, now = new Date()): Reminder[] => {
  const out: Reminder[] = []
  const today = new Date(now)
  today.setHours(12, 0, 0, 0)
  for (let i = 0; i < REMINDER_DAYS; i++) {
    const date = addDays(today, i)
    const key = dayKey(date)
    for (const { task, rule } of instancesFor(data.tasks, date)) {
      const lead = remindOf(task)
      if (lead === null || !rule.time || isSkipped(data, task.id, key) || isDone(data, task.id, key)) continue
      const at = new Date(`${key}T${rule.time}`)
      at.setMinutes(at.getMinutes() - lead)
      if (at <= now) continue
      const body = lead === 0 ? `Now · ${rule.time}` : `In ${lead === 60 ? '1 hour' : `${lead} min`} · ${rule.time}`
      out.push({ id: 0, title: task.title, body, at })
    }
  }
  return out
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_REMINDERS)
    .map((r, i) => ({ ...r, id: FIRST_REMINDER_ID + i }))
}
