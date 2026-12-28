/** Bridges the Zustand store with the Android 4x1 "Now" home screen widget. */
import { registerPlugin } from '@capacitor/core'
import { addDays, dayKey, todayKey } from '../lib/date'
import { instancesFor, isDaySkipped, isDone, isSkipped, runTitle, setDone, setSubDone } from '../lib/schedule'
import { isIntervalMode, isTimedMode, type AppData } from '../lib/schema'
import { withSeals } from '../lib/seals'
import { actions, useStore } from '../store'

export type WidgetTask = {
  id: string
  title: string
  mode: 'timer' | 'check'
  time: string
  min: number
}

export type WidgetDay = {
  done: number
  total: number
  skipped: boolean
  tasks: WidgetTask[]
}

export type WidgetRun = {
  taskId: string
  date: string
  title: string
  total: number
  end: number
  paused: boolean
  left: number
}

export type WidgetSnapshot = {
  generatedAt: number
  run: WidgetRun | null
  days: Record<string, WidgetDay>
}

export type WidgetAction =
  | { type: 'complete_task'; taskId: string; date: string; at: number }
  | { type: 'start_timer'; taskId: string; date: string; total: number; end: number; at: number }
  | { type: 'toggle_pause'; taskId: string; date: string; paused: boolean; end: number; left: number; at: number }
  | { type: 'finish_timer'; taskId: string; date: string; at: number }

export type WidgetLaunchIntent = 'open_focus' | 'open_today' | 'new_task'

type RijiWidgetPlugin = {
  updateSnapshot(opts: { snapshot: string }): Promise<void>
  drainActions(): Promise<{ actions: WidgetAction[]; intent?: WidgetLaunchIntent }>
}

const RijiWidget = registerPlugin<RijiWidgetPlugin>('RijiWidget')

const SNAPSHOT_DAYS = 7

/** Builds a self-contained 7-day snapshot so the widget rolls over cleanly at midnight. */
export const buildWidgetSnapshot = (data: AppData, now = new Date()): WidgetSnapshot => {
  const days: Record<string, WidgetDay> = {}
  for (let i = 0; i < SNAPSHOT_DAYS; i++) {
    const date = addDays(now, i)
    const key = dayKey(date)
    const skipped = isDaySkipped(data, key)
    const visible = skipped ? [] : instancesFor(data.tasks, date).filter((inst) => !isSkipped(data, inst.task.id, key))
    const done = visible.filter((inst) => isDone(data, inst.task.id, key)).length
    const tasks: WidgetTask[] = visible
      .filter((inst) => !isDone(data, inst.task.id, key))
      .map(({ task, rule }) => ({
        id: task.id,
        title: task.title,
        mode: isTimedMode(task.mode) ? 'timer' : 'check',
        time: rule.time,
        min: rule.min,
      }))
    days[key] = { done, total: visible.length, skipped, tasks }
  }

  const run: WidgetRun | null = data.run
    ? {
        ...data.run,
        title: runTitle(data, data.run),
      }
    : null

  return { generatedAt: now.getTime(), run, days }
}

/** Applies direct actions performed on the Android widget while the app was closed or in background. */
export const applyWidgetActions = (data: AppData, queued: WidgetAction[]): AppData => {
  if (!queued.length) return data
  let next = data
  for (const a of queued) {
    if (a.type === 'complete_task') {
      next = setDone(next, a.taskId, a.date, true)
    } else if (a.type === 'start_timer') {
      const task = next.tasks.find((t) => t.id === a.taskId)
      if (!task) continue
      next = {
        ...next,
        run: {
          taskId: a.taskId,
          date: a.date,
          total: a.total,
          end: a.end,
          paused: false,
          left: a.total,
          ...(isIntervalMode(task.mode) ? { kind: task.mode, interval: task.interval } : {}),
        },
      }
    } else if (a.type === 'toggle_pause') {
      if (next.run && next.run.taskId === a.taskId) {
        next = {
          ...next,
          run: { ...next.run, paused: a.paused, end: a.end, left: a.left },
        }
      }
    } else if (a.type === 'finish_timer') {
      const run = next.run && next.run.taskId === a.taskId && next.run.date === a.date ? next.run : null
      // a subtask's timer checks off only that subtask
      next = run?.subId ? setSubDone(next, a.taskId, run.subId, a.date, true) : setDone(next, a.taskId, a.date, true)
      if (next.run && next.run.taskId === a.taskId) {
        next = { ...next, run: null }
      }
    }
  }
  return next
}

/** Pushes the current store state to the Android home screen widget. */
export const syncWidget = async (data: AppData) => {
  const snapshot = buildWidgetSnapshot(data)
  await RijiWidget.updateSnapshot({ snapshot: JSON.stringify(snapshot) })
}

/** Reconciles any actions tapped on the widget and handles widget launch intents. */
export const drainWidgetActions = async () => {
  const { actions: queued, intent } = await RijiWidget.drainActions()
  if (queued && queued.length > 0) {
    useStore.setState((s) => ({
      data: { ...withSeals(s.data, applyWidgetActions(s.data, queued)), updatedAt: Date.now() },
    }))
  }
  if (intent) actions.openBook(false)
  if (intent === 'open_focus') {
    if (useStore.getState().data.run) actions.openFocus(true)
  } else if (intent === 'open_today') {
    actions.selectDay(todayKey())
    actions.openFocus(false)
  } else if (intent === 'new_task') {
    actions.selectDay(todayKey())
    actions.openFocus(false)
    actions.openEditor('new')
  }
}
