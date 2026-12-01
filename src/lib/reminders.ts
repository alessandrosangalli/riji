import { isDateRule, type Task } from './schema'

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

/** One scheduled notification: weekly (weekday 1 = Sunday … 7 = Saturday) or on a single date. */
export type Reminder = {
  id: number
  title: string
  body: string
  weekly?: { weekday: number; hour: number; minute: number }
  at?: Date
}

const WEEK = 7 * 24 * 60
export const FIRST_REMINDER_ID = 1000

/** Every reminder the phone should hold for these tasks. Untimed tasks never remind. */
export const remindersFor = (tasks: Task[], now = new Date()): Reminder[] => {
  const out: Reminder[] = []
  for (const task of tasks) {
    const lead = remindOf(task)
    if (lead === null || (task.untilDone && task.completedOn)) continue
    const body = (time: string) => (lead === 0 ? `Now · ${time}` : `In ${lead === 60 ? '1 hour' : `${lead} min`} · ${time}`)
    for (const rule of task.rules) {
      if (!rule.time) continue
      const [h = 0, m = 0] = rule.time.split(':').map(Number)
      if (isDateRule(rule)) {
        const at = new Date(`${rule.date}T${rule.time}`)
        at.setMinutes(at.getMinutes() - lead)
        if (at > now) out.push({ id: 0, title: task.title, body: body(rule.time), at })
        continue
      }
      for (const day of rule.days) {
        // shift back by the lead time, wrapping across midnight and across the week
        const t = (((day * 1440 + h * 60 + m - lead) % WEEK) + WEEK) % WEEK
        out.push({
          id: 0,
          title: task.title,
          body: body(rule.time),
          weekly: { weekday: Math.floor(t / 1440) + 1, hour: Math.floor((t % 1440) / 60), minute: t % 60 },
        })
      }
    }
  }
  return out.map((r, i) => ({ ...r, id: FIRST_REMINDER_ID + i }))
}
