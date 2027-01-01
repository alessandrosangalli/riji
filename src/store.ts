import { create } from 'zustand'
import { armRunAlarms, disarmAlarm } from './lib/alarm'
import { dayKey, formatMonthDay, parseDayKey, todayKey, DOW } from './lib/date'
import { playSound } from './lib/feedback'
import { defaultIntervalFor, intervalTotalMs, runPhase } from './lib/interval'
import { isSubDone, nextScheduledKey, postpone, remainingMs, ruleFor, runTitle, setDaySkipped, setDone, setSkipped, setSubDone } from './lib/schedule'
import { emptyData, isDateRule, isIntervalMode, isTimedMode, ruleDurationSec, subDurationSec, subMode, type AppData, type Run, type Task } from './lib/schema'
import { claimSeal, rewardSeal, rewardTick } from './lib/reward'
import { isDayComplete, withSeals } from './lib/seals'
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
  /** set when a timer ran out, so the focus screen can show "Done." */
  finished: { title: string } | null
  editing: Task | 'new' | null
  settingsOpen: boolean
  bookOpen: boolean
  toast: Toast | null
  update: Update | null
  /** day key whose seal was just stamped, for the one-time stamp animation */
  sealing: string | null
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
  bookOpen: false,
  toast: null,
  update: null,
  sealing: null,
}))

const set = useStore.setState
const get = useStore.getState

/** Applies a change to the user's data and stamps it, which triggers save + sync. */
const mutate = (fn: (d: AppData) => AppData) =>
  set((s) => ({ data: { ...withSeals(s.data, fn(s.data)), updatedAt: Date.now() } }))

/** Swaps in a whole other data set (import), with its own seals. */
const replaceData = (data: AppData) => set({ data: { ...data, updatedAt: Date.now() } })

let sealTimer: ReturnType<typeof setTimeout> | undefined

/**
 * After something on day `key` was checked off: stamps the day the first time it becomes
 * complete, otherwise a small tick. `byTimer` stays silent, since the timer chime is ringing.
 */
const celebrate = (before: AppData, key: string, itemDone: boolean, byTimer = false) => {
  const after = get().data
  if (!isDayComplete(before, key) && isDayComplete(after, key) && claimSeal(key)) {
    clearTimeout(sealTimer)
    set({ sealing: key })
    sealTimer = setTimeout(() => set({ sealing: null }), 1500)
    rewardSeal(byTimer)
    return
  }
  if (itemDone && !byTimer) rewardTick()
}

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
  openBook: (open: boolean) => set({ bookOpen: open }),

  saveTask: (task: Task) =>
    mutate((d) => {
      const exists = d.tasks.some((t) => t.id === task.id)
      const tasks = exists ? d.tasks.map((t) => (t.id === task.id ? task : t)) : [...d.tasks, task]
      const run = d.run?.taskId === task.id && !runStillValid(d.run, task) ? null : d.run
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

  toggleDone: (taskId: string, key: string) => {
    const before = get().data
    const done = !before.done[key]?.[taskId]
    mutate((d) => setDone(d, taskId, key, done))
    celebrate(before, key, done)
  },

  toggleSubtask: (taskId: string, subId: string, key: string) => {
    const before = get().data
    const done = !isSubDone(before, taskId, subId, key)
    mutate((d) => setSubDone(d, taskId, subId, key, done))
    celebrate(before, key, done)
  },

  /** Sets one task aside for one day. */
  skipTask: (taskId: string, key: string) => {
    stopTimerIf((run) => run.taskId === taskId && run.date === key)
    mutate((d) => setSkipped(d, taskId, key, true))
    showToast('Skipped. Restore it in Settings', () => mutate((d) => setSkipped(d, taskId, key, false)))
  },
  unskipTask: (taskId: string, keys: string | string[]) =>
    mutate((d) => (Array.isArray(keys) ? keys : [keys]).reduce((acc, k) => setSkipped(acc, taskId, k, false), d)),

  /** Hides a repeating task until at least `to` (resuming on its next scheduled day), or moves a one-off task to `to`. */
  postponeTask: (taskId: string, from: string, to: string) => {
    const before = get().data
    const task = before.tasks.find((t) => t.id === taskId)
    const repeating = !!task?.rules.some((r) => !isDateRule(r))
    stopTimerIf((run) => run.taskId === taskId && run.date >= from && run.date < to)
    mutate((d) => postpone(d, taskId, from, to))
    const updated = get().data.tasks.find((t) => t.id === taskId) ?? task
    const resumeKey = repeating && updated ? (nextScheduledKey(updated, to) ?? to) : to
    const date = parseDayKey(resumeKey)
    showToast(
      repeating ? `Hidden until ${DOW[date.getDay()]} ${formatMonthDay(date)}` : `Moved to ${DOW[date.getDay()]} ${formatMonthDay(date)}`,
      () => mutate((d) => ({ ...d, tasks: before.tasks, skipped: before.skipped })),
    )
  },

  /** "Not today": nothing on this day counts or reminds. */
  skipDay: (key: string) => {
    stopTimerIf((run) => run.date === key)
    mutate((d) => setDaySkipped(d, key, true))
    showToast('Day skipped. Restore it in Settings', () => mutate((d) => setDaySkipped(d, key, false)))
  },
  unskipDay: (key: string) => mutate((d) => setDaySkipped(d, key, false)),

  /** Starts the timer of a task, or of one of its subtasks when `subId` is given. */
  startTimer: (taskId: string, key: string, subId?: string) => {
    const { data } = get()
    const task = data.tasks.find((t) => t.id === taskId)
    const rule = task && ruleFor(task, new Date(`${key}T12:00`))
    if (!task || !rule) return
    const sub = subId ? task.subtasks?.find((s) => s.id === subId) : undefined
    if (subId && !sub) return
    const mode = sub ? subMode(sub) : task.mode
    if (!isTimedMode(mode)) return
    if (data.run && (data.run.taskId !== taskId || data.run.subId !== subId)) showToast('Previous timer cancelled')

    const now = Date.now()
    const owner = { taskId, date: key, ...(sub ? { subId: sub.id } : {}) }
    let run: Run
    if (isIntervalMode(mode)) {
      const interval = (sub ? sub.interval : task.interval) ?? defaultIntervalFor(mode)
      const total = intervalTotalMs(interval)
      run = { ...owner, total, end: now + total, paused: false, left: total, kind: mode, interval }
      if (mode === 'rounds' && !(interval.prepSec && interval.prepSec > 0)) {
        playSound('bell_start')
      }
    } else {
      const total = (sub ? subDurationSec(sub) : ruleDurationSec(rule)) * 1000
      run = { ...owner, total, end: now + total, paused: false, left: total, kind: 'timer' }
    }

    mutate((d) => ({ ...d, run }))
    armRunAlarms(run, runTitle(get().data, run))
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

  /** Adds (or with a negative value removes) minutes from the running standard timer. */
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

  /** Jumps an interval/pomodoro run straight to the start of the next phase (or finishes on the last phase). */
  skipPhase: () => {
    const run = get().data.run
    if (!run || !run.interval) return
    const now = Date.now()
    const phase = runPhase(run, remainingMs(run, now))
    if (!phase || phase.nextPhaseStartMs === null) {
      actions.finishTimer()
      return
    }
    const left = Math.max(1000, run.total - phase.nextPhaseStartMs)
    mutate((d) => ({ ...d, run: run.paused ? { ...run, left } : { ...run, end: now + left } }))
    rearm()
  },

  /** Marks the running task done. `auto` means the countdown reached zero. */
  finishTimer: () => {
    const { data } = get()
    const run = data.run
    if (!run) return
    const title = runTitle(data, run)
    // when the countdown ran out, let the scheduled Android notification ring
    if (remainingMs(run, Date.now()) > 0) disarmAlarm()
    mutate((d) => ({
      ...(run.subId ? setSubDone(d, run.taskId, run.subId, run.date, true) : setDone(d, run.taskId, run.date, true)),
      run: null,
    }))
    set({ finished: { title }, focusOpen: true })
    celebrate(data, run.date, true, true)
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
    replaceData({ ...incoming, run: null })
    set({ focusOpen: false, finished: null, settingsOpen: false })
    showToast(`Imported ${incoming.tasks.length} task${incoming.tasks.length === 1 ? '' : 's'}`, () =>
      replaceData({ ...before, run: null }),
    )
  },

  openFocus: (open: boolean) => set((s) => ({ focusOpen: open, finished: open ? s.finished : null })),
}

/** Whether the running timer has reached zero at `now`. */
export const timerExpired = (data: AppData, now: number) => !!data.run && !data.run.paused && remainingMs(data.run, now) <= 0

/** Schedules or cancels native timer alarms to match the current timer state. */
const rearm = () => {
  const { data } = get()
  const run = data.run
  if (!run || run.paused) return disarmAlarm()
  armRunAlarms(run, runTitle(data, run))
}

/** Whether a running timer still makes sense after its task was edited. */
const runStillValid = (run: Run, task: Task) => {
  if (!run.subId) return isTimedMode(task.mode)
  const sub = task.subtasks?.find((s) => s.id === run.subId)
  return !!sub && isTimedMode(subMode(sub))
}

/** Cancels the running timer, quietly, when it belongs to what is being skipped. */
const stopTimerIf = (match: (run: NonNullable<AppData['run']>) => boolean) => {
  const run = get().data.run
  if (!run || !match(run)) return
  disarmAlarm()
  mutate((d) => ({ ...d, run: null }))
  set({ focusOpen: false })
}
