import { create } from 'zustand'
import { dayKey, todayKey } from './lib/date'
import { remainingMs, ruleFor } from './lib/schedule'
import { emptyData, type AppData, type Task } from './lib/schema'
import { loadLocalData, loadMode, type Mode } from './storage/local'

export type SyncStatus = 'off' | 'syncing' | 'saved' | 'needs-auth' | 'offline' | 'error'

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
      return { ...d, tasks, run }
    }),

  deleteTask: (id: string) => {
    const before = get().data
    const task = before.tasks.find((t) => t.id === id)
    mutate((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id), run: d.run?.taskId === id ? null : d.run }))
    if (before.run?.taskId === id) set({ focusOpen: false })
    showToast(`“${task?.title ?? 'Tarefa'}” apagada`, () =>
      mutate((d) => ({ ...d, tasks: before.tasks, run: before.run })),
    )
  },

  toggleDone: (taskId: string, key: string) =>
    mutate((d) => {
      const day = { ...d.done[key] }
      if (day[taskId]) delete day[taskId]
      else day[taskId] = 1
      return { ...d, done: { ...d.done, [key]: day } }
    }),

  startTimer: (taskId: string, key: string) => {
    const { data } = get()
    const task = data.tasks.find((t) => t.id === taskId)
    const rule = task && ruleFor(task, new Date(`${key}T12:00`))
    if (!rule) return
    if (data.run && data.run.taskId !== taskId) showToast('Timer anterior cancelado')
    const total = rule.min * 60_000
    mutate((d) => ({ ...d, run: { taskId, date: key, total, end: Date.now() + total, paused: false, left: total } }))
    set({ focusOpen: true, finished: null })
  },

  togglePause: () =>
    mutate((d) => {
      if (!d.run) return d
      const now = Date.now()
      return d.run.paused
        ? { ...d, run: { ...d.run, paused: false, end: now + d.run.left } }
        : { ...d, run: { ...d.run, paused: true, left: d.run.end - now } }
    }),

  /** Marks the running task done. `auto` means the countdown reached zero. */
  finishTimer: () => {
    const { data } = get()
    const run = data.run
    if (!run) return
    const title = data.tasks.find((t) => t.id === run.taskId)?.title ?? ''
    mutate((d) => ({
      ...d,
      run: null,
      done: { ...d.done, [run.date]: { ...d.done[run.date], [run.taskId]: 1 } },
    }))
    set({ finished: { title }, focusOpen: true })
  },

  cancelTimer: () => {
    mutate((d) => ({ ...d, run: null }))
    set({ focusOpen: false })
    showToast('Timer cancelado')
  },

  openFocus: (open: boolean) => set((s) => ({ focusOpen: open, finished: open ? s.finished : null })),
}

/** Whether the running timer has reached zero at `now`. */
export const timerExpired = (data: AppData, now: number) => !!data.run && !data.run.paused && remainingMs(data.run, now) <= 0
