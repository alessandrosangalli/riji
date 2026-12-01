import { create } from 'zustand'
import { armAlarm, disarmAlarm, setAlarmHandlers } from './lib/alarm'
import { dayKey, formatMonthDay, parseDayKey, todayKey, DOW } from './lib/date'
import { postpone, remainingMs, ruleFor, setDaySkipped, setDone, setSkipped } from './lib/schedule'
import { emptyData, type AppData, type Task } from './lib/schema'
import { loadLocalData, loadMode, type Mode } from './storage/local'

export type SyncStatus = 'off' | 'syncing' | 'saved' | 'needs-auth' | 'offline' | 'error'

/** A newer APK on GitHub (Android app only). progress is 0–1 while downloading. */
export type Update = { version: string; url: string; progress: number | null; error?: string }

export type Toast = { id: number; message: string; undo?: () => void }

type State = {
  mode: Mode | null
  data: AppData
  sync: SyncStatus
  /** selected day, YYYY-MM-DD */
  day: string
  focusOpen: boolean
  /** set when a timer ran out, so the focus screen can show "Pronto" */
  finished: { title: string } | null
  editing: Task | 'new' | null
  settingsOpen: boolean
  toast: Toast | null
  update: Update | null
}

const initialMode = loadMode()

export const useStore = create<State>()(() => ({
  mode: initialMode,
  data: loadLocalData() ?? emptyData(),
  sync: initialMode === 'google' ? 'syncing' : 'off',
  day: todayKey(),
  focusOpen: false,
  finished: null,
  editing: null,
  settingsOpen: false,
  toast: null,
  update: null,
}))

const set = useStore.setState
const get = useStore.getState

/** Applies a change to the user's data and stamps it, which triggers save + sync. */
const mutate = (fn: (d: AppData) => AppData) => set((s) => ({ data: { ...fn(s.data), updatedAt: Date.now() } }))

let toastSeq = 0
export const showToast = (message: string, undo?: () => void) => set({ toast: { id: ++toastSeq, message, undo } })

export const actions = {
  selectDay: (key: string) => set({ day: key }),
  shiftDay: (n: number) =>
    set((s) => {
      const d = new Date(`${s.day}T12:00`)
      d.setDate(d.getDate() + n)
      return { day: dayKey(d) }
    }),

  openEditor: (task: Task | 'new') => set({ editing: task }),
  closeEditor: () => set({ editing: null }),
  openSettings: (open: boolean) => set({ settingsOpen: open }),

  saveTask: (task: Task) =>
    mutate((d) => {
      const exists = d.tasks.some((t) => t.id === task.id)
      const tasks = exists ? d.tasks.map((t) => (t.id === task.id ? task : t)) : [...d.tasks, task]
      const run = d.run?.taskId === task.id && task.mode !== 'timer' ? null : d.run
      if (d.run && !run) disarmAlarm()
      return { ...d, tasks, run }
    }),

  deleteTask: (id: string) => {
    const before = get().data
    const task = before.tasks.find((t) => t.id === id)
    mutate((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id), run: d.run?.taskId === id ? null : d.run }))
    if (before.run?.taskId === id) {
      disarmAlarm()
      set({ focusOpen: false })
    }
    showToast(`“${task?.title ?? 'Task'}” deleted`, () =>
      mutate((d) => ({ ...d, tasks: before.tasks, run: before.run })),
    )
  },

  toggleDone: (taskId: string, key: string) => mutate((d) => setDone(d, taskId, key, !d.done[key]?.[taskId])),

  /** Sets one task aside for one day. */
  skipTask: (taskId: string, key: string) => {
    stopTimerIf((run) => run.taskId === taskId && run.date === key)
    mutate((d) => setSkipped(d, taskId, key, true))
    showToast('Skipped. Restore it in Settings', () => mutate((d) => setSkipped(d, taskId, key, false)))
  },
  unskipTask: (taskId: string, keys: string | string[]) =>
    mutate((d) => (Array.isArray(keys) ? keys : [keys]).reduce((acc, k) => setSkipped(acc, taskId, k, false), d)),

  /** Moves a task from day `from` to day `to`, hiding any occurrences in between. */
  postponeTask: (taskId: string, from: string, to: string) => {
    const before = get().data
    stopTimerIf((run) => run.taskId === taskId && run.date >= from && run.date < to)
    mutate((d) => postpone(d, taskId, from, to))
    const date = parseDayKey(to)
    showToast(`Moved to ${DOW[date.getDay()]} ${formatMonthDay(date)}`, () =>
      mutate((d) => ({ ...d, tasks: before.tasks, skipped: before.skipped })),
    )
  },

  /** "Not today": nothing on this day counts or reminds. */
  skipDay: (key: string) => {
    stopTimerIf((run) => run.date === key)
    mutate((d) => setDaySkipped(d, key, true))
    showToast('Day skipped. Restore it in Settings', () => mutate((d) => setDaySkipped(d, key, false)))
  },
  unskipDay: (key: string) => mutate((d) => setDaySkipped(d, key, false)),

  startTimer: (taskId: string, key: string) => {
    const { data } = get()
    const task = data.tasks.find((t) => t.id === taskId)
    const rule = task && ruleFor(task, new Date(`${key}T12:00`))
    if (!rule) return
    if (data.run && data.run.taskId !== taskId) showToast('Previous timer cancelled')
    const total = rule.min * 60_000
    mutate((d) => ({ ...d, run: { taskId, date: key, total, end: Date.now() + total, paused: false, left: total } }))
    armAlarm(total, task.title)
    set({ focusOpen: true, finished: null })
  },

  togglePause: () => {
    mutate((d) => {
      if (!d.run) return d
      const now = Date.now()
      return d.run.paused
        ? { ...d, run: { ...d.run, paused: false, end: now + d.run.left } }
        : { ...d, run: { ...d.run, paused: true, left: d.run.end - now } }
    })
    rearm()
  },

  /** Adds (or with a negative value removes) minutes from the running timer. */
  adjustTimer: (minutes: number) => {
    const run = get().data.run
    if (!run) return
    const now = Date.now()
    const left = remainingMs(run, now) + minutes * 60_000
    if (left < 1000) return
    const total = Math.max(left, run.total + minutes * 60_000, 60_000)
    mutate((d) => ({ ...d, run: run.paused ? { ...run, total, left } : { ...run, total, end: now + left } }))
    rearm()
  },

  /** Marks the running task done. `auto` means the countdown reached zero. */
  finishTimer: () => {
    const { data } = get()
    const run = data.run
    if (!run) return
    const title = data.tasks.find((t) => t.id === run.taskId)?.title ?? ''
    // when the countdown ran out, the alarm track is ringing the chime: let it play
    if (remainingMs(run, Date.now()) > 0) disarmAlarm()
    mutate((d) => ({ ...setDone(d, run.taskId, run.date, true), run: null }))
    set({ finished: { title }, focusOpen: true })
  },

  cancelTimer: () => {
    disarmAlarm()
    mutate((d) => ({ ...d, run: null }))
    set({ focusOpen: false })
    showToast('Timer cancelled')
  },

  /** Replaces everything with an exported file. Undo restores what was there. */
  importData: (incoming: AppData) => {
    const before = get().data
    if (before.run) disarmAlarm()
    mutate(() => ({ ...incoming, run: null }))
    set({ focusOpen: false, finished: null, settingsOpen: false })
    showToast(`Imported ${incoming.tasks.length} task${incoming.tasks.length === 1 ? '' : 's'}`, () =>
      mutate(() => ({ ...before, run: null })),
    )
  },

  openFocus: (open: boolean) => set((s) => ({ focusOpen: open, finished: open ? s.finished : null })),
}

/** Whether the running timer has reached zero at `now`. */
export const timerExpired = (data: AppData, now: number) => !!data.run && !data.run.paused && remainingMs(data.run, now) <= 0

/** Points the alarm track at the current state of the timer. Call from a tap handler. */
const rearm = () => {
  const { data } = get()
  const run = data.run
  if (!run || run.paused) return disarmAlarm()
  armAlarm(remainingMs(run, Date.now()), data.tasks.find((t) => t.id === run.taskId)?.title ?? '')
}

setAlarmHandlers({
  // the chime finished playing; the watcher may already have marked the task done
  onEnded: () => {
    if (timerExpired(get().data, Date.now())) actions.finishTimer()
    disarmAlarm()
  },
  onPause: () => {
    const run = get().data.run
    if (run && !run.paused) actions.togglePause()
  },
  onPlay: () => {
    const run = get().data.run
    if (run?.paused) actions.togglePause()
  },
})

/** Cancels the running timer, quietly, when it belongs to what is being skipped. */
const stopTimerIf = (match: (run: NonNullable<AppData['run']>) => boolean) => {
  const run = get().data.run
  if (!run || !match(run)) return
  disarmAlarm()
  mutate((d) => ({ ...d, run: null }))
  set({ focusOpen: false })
}
