import { z } from 'zod'

const time = z.string().regex(/^(\d{2}:\d{2})?$/) // '' means no set time

/** A weekly slot: on these weekdays, at this time, for this long. */
export const WeeklyRule = z.object({
  days: z.array(z.number().int().min(0).max(6)),
  time,
  min: z.number().int().min(1).max(1440),
})

/** A one-off slot on a single date. */
export const DateRule = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time,
  min: z.number().int().min(1).max(1440),
})

export const Rule = z.union([WeeklyRule, DateRule])

export const Task = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  mode: z.enum(['timer', 'check']),
  rules: z.array(Rule).min(1),
  /** minutes before the task to remind (Android app). null = off; missing = on time */
  remind: z.number().int().min(0).max(1440).nullable().optional(),
  /** shows on its days until checked off once, then disappears */
  untilDone: z.boolean().optional(),
  /** YYYY-MM-DD it was checked off (untilDone tasks only) */
  completedOn: z.string().optional(),
})

export const Run = z.object({
  taskId: z.string(),
  date: z.string(),
  total: z.number(),
  /** epoch ms when the timer reaches zero (while running) */
  end: z.number(),
  paused: z.boolean(),
  /** ms left at the moment it was paused */
  left: z.number(),
})

export const AppData = z.object({
  v: z.literal(1),
  updatedAt: z.number(),
  tasks: z.array(Task),
  /** done[YYYY-MM-DD][taskId] = 1 */
  done: z.record(z.string(), z.record(z.string(), z.literal(1))),
  /** skipped[YYYY-MM-DD][taskId] = 1; the key '*' skips the whole day */
  skipped: z.record(z.string(), z.record(z.string(), z.literal(1))).optional(),
  run: Run.nullable(),
})

export type WeeklyRule = z.infer<typeof WeeklyRule>
export type DateRule = z.infer<typeof DateRule>
export type Rule = z.infer<typeof Rule>
export type Task = z.infer<typeof Task>
export type Run = z.infer<typeof Run>
export type AppData = z.infer<typeof AppData>

export const isDateRule = (r: Rule): r is DateRule => 'date' in r

export const emptyData = (): AppData => ({ v: 1, updatedAt: 0, tasks: [], done: {}, run: null })

export const parseData = (raw: unknown): AppData | null => {
  const r = AppData.safeParse(raw)
  return r.success ? r.data : null
}
