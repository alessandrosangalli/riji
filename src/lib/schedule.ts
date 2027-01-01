import { dayKey } from './date'
import { isDateRule, type AppData, type Rule, type Task } from './schema'

export type Instance = { task: Task; rule: Rule }

/** The rule of `task` that applies on `date`, if any. A one-off date wins over a weekly slot. */
export const ruleFor = (task: Task, date: Date): Rule | undefined => {
  const key = dayKey(date)
  // an until-done task is gone after the day it was checked off
  if (task.untilDone && task.completedOn && key > task.completedOn) return undefined
  const dow = date.getDay()
  return (
    task.rules.find((r) => isDateRule(r) && r.date === key) ??
    task.rules.find((r) => !isDateRule(r) && r.days.includes(dow))
  )
}

/** Tasks scheduled on `date`, untimed first, then by time. */
export const instancesFor = (tasks: Task[], date: Date): Instance[] =>
  tasks
    .flatMap((task) => {
      const rule = ruleFor(task, date)
      return rule ? [{ task, rule }] : []
    })
    .sort((a, b) => a.rule.time.localeCompare(b.rule.time))

export const isDone = (data: AppData, taskId: string, key: string) => !!data.done[key]?.[taskId]

/**
 * Marks a task done or not done on one day. For until-done tasks this also records or
 * clears the day it was finished for good.
 */
export const setDone = (data: AppData, taskId: string, key: string, done: boolean): AppData => {
  const day = { ...data.done[key] }
  if (done) day[taskId] = 1
  else delete day[taskId]
  const tasks = data.tasks.map((t) => {
    if (t.id !== taskId || !t.untilDone) return t
    if (done) return { ...t, completedOn: key }
    if (t.completedOn !== key) return t
    const { completedOn: _, ...rest } = t
    return rest
  })
  return { ...data, tasks, done: { ...data.done, [key]: day } }
}

/** What a running timer is called: the subtask's title, or the task's. */
export const runTitle = (data: Pick<AppData, 'tasks'>, run: { taskId: string; subId?: string }) => {
  const task = data.tasks.find((t) => t.id === run.taskId)
  if (!run.subId) return task?.title ?? ''
  return task?.subtasks?.find((s) => s.id === run.subId)?.title ?? task?.title ?? ''
}

export const isSubDone = (data: AppData, taskId: string, subId: string, key: string) =>
  !!data.subDone?.[key]?.[taskId]?.[subId]

/** done / total of a task's subtasks on one day (subtasks since removed don't count). */
export const subProgress = (data: AppData, task: Task, key: string) => {
  const subs = task.subtasks ?? []
  return { done: subs.filter((s) => isSubDone(data, task.id, s.id, key)).length, total: subs.length }
}

/**
 * Checks or unchecks one subtask on one day. A checkbox task is checked off when its
 * last subtask is, and unchecked again when one of them is unchecked.
 */
export const setSubDone = (data: AppData, taskId: string, subId: string, key: string, done: boolean): AppData => {
  const forTask = { ...data.subDone?.[key]?.[taskId] }
  if (done) forTask[subId] = 1
  else delete forTask[subId]
  const day = { ...data.subDone?.[key], [taskId]: forTask }
  if (!Object.keys(forTask).length) delete day[taskId]
  const subDone = { ...data.subDone, [key]: day }
  if (!Object.keys(day).length) delete subDone[key]
  let next: AppData = { ...data, subDone }
  const task = next.tasks.find((t) => t.id === taskId)
  if (task?.mode === 'check' && task.subtasks?.length) {
    const p = subProgress(next, task, key)
    const all = p.done === p.total
    if (all !== isDone(next, taskId, key)) next = setDone(next, taskId, key, all)
  }
  return next
}

/** Whether the user set this task, or the whole day, aside for that date. */
export const isSkipped = (data: AppData, taskId: string, key: string) => {
  const day = data.skipped?.[key]
  return !!day && (!!day['*'] || !!day[taskId])
}

export const isDaySkipped = (data: AppData, key: string) => !!data.skipped?.[key]?.['*']

/**
 * Skips or restores one task on one day. Restoring a task on a skipped day turns the
 * day-wide skip into per-task skips for the others.
 */
export const setSkipped = (data: AppData, taskId: string, key: string, skip: boolean): AppData => {
  const day = { ...data.skipped?.[key] }
  if (skip) day[taskId] = 1
  else {
    if (day['*']) {
      delete day['*']
      for (const { task } of instancesFor(data.tasks, new Date(`${key}T12:00`))) if (task.id !== taskId) day[task.id] = 1
    }
    delete day[taskId]
  }
  const skipped = { ...data.skipped, [key]: day }
  if (!Object.keys(day).length) delete skipped[key]
  return { ...data, skipped }
}

/** Skips or restores the whole day. */
export const setDaySkipped = (data: AppData, key: string, skip: boolean): AppData => {
  const skipped = { ...data.skipped }
  if (skip) skipped[key] = { '*': 1 }
  else delete skipped[key]
  return { ...data, skipped }
}

/** done / total for a day; skipped tasks count for neither. */
export const progressFor = (data: AppData, date: Date) => {
  const key = dayKey(date)
  const list = instancesFor(data.tasks, date).filter((i) => !isSkipped(data, i.task.id, key))
  const done = list.filter((i) => isDone(data, i.task.id, key)).length
  return { done, total: list.length }
}

/** ms left on the running timer at `now`. */
export const remainingMs = (run: NonNullable<AppData['run']>, now: number) =>
  run.paused ? run.left : run.end - now

/** How far a single occurrence can be pushed: days, or one calendar month. */
export type Delay = { days: number } | { months: 1 }

export const POSTPONE_OPTIONS: [Delay, string][] = [
  [{ days: 1 }, '1 day'],
  [{ days: 2 }, '2 days'],
  [{ days: 3 }, '3 days'],
  [{ days: 5 }, '5 days'],
  [{ months: 1 }, '1 month'],
]

/** `key` moved by `delay`. A month from Jan 31 lands on the last day of February. */
export const postponedKey = (key: string, delay: Delay) => {
  const d = new Date(`${key}T12:00`)
  if ('days' in delay) d.setDate(d.getDate() + delay.days)
  else {
    const day = d.getDate()
    d.setDate(1)
    d.setMonth(d.getMonth() + delay.months)
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  }
  return dayKey(d)
}

/** First day on or after `fromKey` where `task` has a scheduled rule (checks 7 days for weekly rules). */
export const nextScheduledKey = (task: Task, fromKey: string): string | undefined => {
  for (let i = 0, d = new Date(`${fromKey}T12:00`); i < 7; i++, d.setDate(d.getDate() + 1)) {
    if (ruleFor(task, d)) return dayKey(d)
  }
  return undefined
}

/**
 * Postpones a task from `from` until at least `to`.
 * - A repeating task is simply skipped across `[from, to)` and resumes on its next
 *   regularly scheduled day on or after `to` (no extra one-off occurrence is created).
 * - A one-off task (no weekly rules) is moved to `to` with the same time and length.
 */
export const postpone = (data: AppData, taskId: string, from: string, to: string): AppData => {
  const task = data.tasks.find((t) => t.id === taskId)
  const rule = task && ruleFor(task, new Date(`${from}T12:00`))
  if (!task || !rule || to <= from) return data
  const repeating = task.rules.some((r) => !isDateRule(r))
  if (!repeating) {
    const moved = { date: to, time: rule.time, min: rule.min, ...(rule.sec ? { sec: rule.sec } : {}) }
    const rules = [
      ...task.rules.filter((r) => !(isDateRule(r) && r.date >= from && r.date <= to)),
      moved,
    ]
    const updated = { ...task, rules }
    let next: AppData = { ...data, tasks: data.tasks.map((t) => (t.id === taskId ? updated : t)) }
    if (isSkipped(next, taskId, to)) next = setSkipped(next, taskId, to, false)
    return next
  }
  const rules = task.rules.filter((r) => !(isDateRule(r) && r.date >= from && r.date < to))
  const updated = rules.length === task.rules.length ? task : { ...task, rules }
  let next: AppData = updated === task ? data : { ...data, tasks: data.tasks.map((t) => (t.id === taskId ? updated : t)) }
  // skip `from` and any scheduled days in between so the task stays hidden until at least `to`
  for (let d = new Date(`${from}T12:00`), key = from; key < to; d.setDate(d.getDate() + 1), key = dayKey(d)) {
    if (ruleFor(updated, d) && !isSkipped(next, taskId, key)) next = setSkipped(next, taskId, key, true)
  }
  return next
}

export type SkippedItem = { key: string; keys: string[]; task?: Task }

const unbroken = (data: AppData, task: Task, after: string, before: string) => {
  const d = new Date(`${after}T12:00`)
  for (d.setDate(d.getDate() + 1); dayKey(d) < before; d.setDate(d.getDate() + 1)) {
    if (ruleFor(task, d) && !isSkipped(data, task.id, dayKey(d))) return false
  }
  return true
}

/**
 * What is set aside from `fromKey` on, by date: whole days (no task) and single tasks.
 * Consecutive skipped occurrences of the same task collapse into one entry; entries for
 * tasks no longer scheduled that day are left out.
 */
export const skippedFrom = (data: AppData, fromKey: string): SkippedItem[] => {
  const out: SkippedItem[] = []
  for (const key of Object.keys(data.skipped ?? {}).filter((k) => k >= fromKey).sort()) {
    const day = data.skipped![key]!
    if (day['*']) {
      out.push({ key, keys: [key] })
      continue
    }
    for (const { task } of instancesFor(data.tasks, new Date(`${key}T12:00`))) {
      if (!day[task.id]) continue
      const prev = [...out].reverse().find((i) => i.task?.id === task.id)
      if (prev && unbroken(data, task, prev.keys.at(-1)!, key)) prev.keys.push(key)
      else out.push({ key, keys: [key], task })
    }
  }
  return out
}
