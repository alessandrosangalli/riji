import { dayKey } from './date'
import { isDateRule, type AppData, type Rule, type Task } from './schema'

export type Instance = { task: Task; rule: Rule }

/** The rule of `task` that applies on `date`, if any. A one-off date wins over a weekly slot. */
export const ruleFor = (task: Task, date: Date): Rule | undefined => {
  const key = dayKey(date)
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

export const progressFor = (data: AppData, date: Date) => {
  const list = instancesFor(data.tasks, date)
  const key = dayKey(date)
  const done = list.filter((i) => isDone(data, i.task.id, key)).length
  return { done, total: list.length }
}

/** ms left on the running timer at `now`. */
export const remainingMs = (run: NonNullable<AppData['run']>, now: number) =>
  run.paused ? run.left : run.end - now
