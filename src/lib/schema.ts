import { z } from 'zod'

const time = z.string().regex(/^(\d{2}:\d{2})?$/) // '' means no set time

/** A weekly slot: on these weekdays, at this time, for this long. */
export const WeeklyRule = z.object({
  days: z.array(z.number().int().min(0).max(6)),
  time,
  min: z.number().int().min(0).max(1440),
  sec: z.number().int().min(0).max(59).optional(),
})

/** A one-off slot on a single date. */
export const DateRule = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time,
  min: z.number().int().min(0).max(1440),
  sec: z.number().int().min(0).max(59).optional(),
})

export const Rule = z.union([WeeklyRule, DateRule])

/** Configuration for rounds (interval) and pomodoro timers. All durations are in seconds. */
export const IntervalConfig = z.object({
  workSec: z.number().int().min(1).max(86400),
  restSec: z.number().int().min(0).max(86400),
  rounds: z.number().int().min(1).max(99),
  /** short countdown before round 1 starts (rounds mode) */
  prepSec: z.number().int().min(0).max(300).optional(),
  /** warning cue N seconds before each round ends (rounds mode) */
  warnSec: z.number().int().min(0).max(300).optional(),
})

export const TaskMode = z.enum(['timer', 'check', 'rounds', 'pomodoro'])

/**
 * A step inside a task; checked off per day, like the task itself. It has its own kind:
 * a checkbox (the default when `mode` is missing), a timer, rounds or a pomodoro.
 */
export const Subtask = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  mode: TaskMode.optional(),
  /** timer length (mode 'timer') */
  min: z.number().int().min(0).max(1440).optional(),
  sec: z.number().int().min(0).max(59).optional(),
  /** interval settings when mode is 'rounds' or 'pomodoro' */
  interval: IntervalConfig.optional(),
})

export const Task = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  mode: TaskMode,
  rules: z.array(Rule).min(1),
  /** interval settings when mode is 'rounds' or 'pomodoro' */
  interval: IntervalConfig.optional(),
  /** minutes before the task to remind (Android app). null = off; missing = on time */
  remind: z.number().int().min(0).max(1440).nullable().optional(),
  /** steps inside the task, checked off per day */
  subtasks: z.array(Subtask).max(50).optional(),
  /** shows on its days until checked off once, then disappears */
  untilDone: z.boolean().optional(),
  /** YYYY-MM-DD it was checked off (untilDone tasks only) */
  completedOn: z.string().optional(),
})

export const Run = z.object({
  taskId: z.string(),
  /** set when the timer belongs to one of the task's subtasks */
  subId: z.string().optional(),
  date: z.string(),
  total: z.number(),
  /** epoch ms when the timer reaches zero (while running) */
  end: z.number(),
  paused: z.boolean(),
  /** ms left at the moment it was paused */
  left: z.number(),
  /** timer kind snapshotted at start; omitted means standard 'timer' */
  kind: z.enum(['timer', 'rounds', 'pomodoro']).optional(),
  /** interval config snapshotted at start (rounds / pomodoro only) */
  interval: IntervalConfig.optional(),
})

export const AppData = z.object({
  v: z.literal(1),
  updatedAt: z.number(),
  tasks: z.array(Task),
  /** done[YYYY-MM-DD][taskId] = 1 */
  done: z.record(z.string(), z.record(z.string(), z.literal(1))),
  /** subDone[YYYY-MM-DD][taskId][subtaskId] = 1 */
  subDone: z.record(z.string(), z.record(z.string(), z.record(z.string(), z.literal(1)))).optional(),
  /** skipped[YYYY-MM-DD][taskId] = 1; the key '*' skips the whole day */
  skipped: z.record(z.string(), z.record(z.string(), z.literal(1))).optional(),
  /** the seal book: earned day, week and month seals (see lib/seals.ts). Missing = not rebuilt yet */
  seals: z.record(z.string(), z.literal(1)).optional(),
  run: Run.nullable(),
})

export type WeeklyRule = z.infer<typeof WeeklyRule>
export type DateRule = z.infer<typeof DateRule>
export type Rule = z.infer<typeof Rule>
export type IntervalConfig = z.infer<typeof IntervalConfig>
export type Subtask = z.infer<typeof Subtask>
export type TaskMode = z.infer<typeof TaskMode>
export type Task = z.infer<typeof Task>
export type Run = z.infer<typeof Run>
export type AppData = z.infer<typeof AppData>

export const isDateRule = (r: Rule): r is DateRule => 'date' in r
export const isTimedMode = (mode: TaskMode): boolean => mode !== 'check'
export const isIntervalMode = (mode: TaskMode): mode is 'rounds' | 'pomodoro' =>
  mode === 'rounds' || mode === 'pomodoro'
export const ruleDurationSec = (r: { min: number; sec?: number }): number =>
  Math.max(1, r.min * 60 + (r.sec ?? 0))

export const subMode = (s: Subtask): TaskMode => s.mode ?? 'check'
export const subDurationSec = (s: Subtask): number => ruleDurationSec({ min: s.min ?? 0, sec: s.sec })

export const emptyData = (): AppData => ({ v: 1, updatedAt: 0, tasks: [], done: {}, run: null })

export const parseData = (raw: unknown): AppData | null => {
  const r = AppData.safeParse(raw)
  return r.success ? r.data : null
}
