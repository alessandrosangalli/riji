import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { intervalTotalMs } from './lib/interval'
import { isDone, isSubDone, runTitle } from './lib/schedule'
import { emptyData, parseData, type AppData, type Task } from './lib/schema'
import { actions, useStore } from './store'

const KEY = '2026-11-30' // Monday

const workout: Task = {
  id: 'w',
  title: 'Workout',
  mode: 'check',
  rules: [{ days: [1], time: '07:00', min: 45 }],
  subtasks: [
    { id: 'warm', title: 'Warm up', mode: 'timer', min: 5, sec: 30 },
    { id: 'hiit', title: 'HIIT', mode: 'rounds', interval: { workSec: 40, restSec: 20, rounds: 3, prepSec: 0, warnSec: 0 } },
    { id: 'read', title: 'Read', mode: 'pomodoro', interval: { workSec: 1500, restSec: 300, rounds: 2 } },
    { id: 'shower', title: 'Shower' },
  ],
}
const essay: Task = {
  id: 'e',
  title: 'Essay',
  mode: 'timer',
  rules: [{ days: [1], time: '09:00', min: 50 }],
  subtasks: [
    { id: 'outline', title: 'Outline', mode: 'timer', min: 10 },
    { id: 'draft', title: 'Draft' },
  ],
}
const data = (): AppData => ({ ...emptyData(), tasks: [workout, essay] })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(`${KEY}T07:00:00`))
  useStore.setState({ data: data(), day: KEY, focusOpen: false, finished: null, toast: null })
})
afterEach(() => vi.useRealTimers())

const state = () => useStore.getState()
const run = () => state().data.run

describe('subtask timers', () => {
  it('a timer subtask runs for its own minutes and seconds', () => {
    actions.startTimer('w', KEY, 'warm')
    expect(run()).toMatchObject({ taskId: 'w', subId: 'warm', kind: 'timer', total: 330_000 })
    expect(state().focusOpen).toBe(true)
  })

  it('a rounds subtask uses its own interval settings', () => {
    actions.startTimer('w', KEY, 'hiit')
    const cfg = workout.subtasks![1]!.interval!
    expect(run()).toMatchObject({ subId: 'hiit', kind: 'rounds', interval: cfg, total: intervalTotalMs(cfg) })
  })

  it('a pomodoro subtask uses its own interval settings', () => {
    actions.startTimer('w', KEY, 'read')
    expect(run()).toMatchObject({ subId: 'read', kind: 'pomodoro', total: intervalTotalMs(workout.subtasks![2]!.interval!) })
  })

  it('falls back to the default preset when an interval subtask has no settings', () => {
    const bare: Task = { ...workout, subtasks: [{ id: 'p', title: 'Pomo', mode: 'pomodoro' }] }
    useStore.setState({ data: { ...emptyData(), tasks: [bare] } })
    actions.startTimer('w', KEY, 'p')
    expect(run()?.kind).toBe('pomodoro')
    expect(run()?.interval?.rounds).toBeGreaterThan(0)
  })

  it('does not start a checkbox subtask, an unknown subtask, or on a day the task is not scheduled', () => {
    actions.startTimer('w', KEY, 'shower')
    actions.startTimer('w', KEY, 'nope')
    actions.startTimer('w', '2026-12-01', 'warm') // Tuesday
    expect(run()).toBeNull()
  })

  it('a timer subtask runs even when the task itself is a checkbox', () => {
    actions.startTimer('w', KEY, 'warm')
    expect(run()).not.toBeNull()
  })

  it('finishing checks off only that subtask on that day', () => {
    actions.startTimer('e', KEY, 'outline')
    actions.finishTimer()
    const d = state().data
    expect(isSubDone(d, 'e', 'outline', KEY)).toBe(true)
    expect(isSubDone(d, 'e', 'outline', '2026-12-07')).toBe(false)
    expect(isDone(d, 'e', KEY)).toBe(false) // the timer task still has its own timer
    expect(d.run).toBeNull()
    expect(state().finished).toEqual({ title: 'Outline' })
  })

  it('a checkbox task checks itself off when its last subtask timer finishes', () => {
    actions.toggleSubtask('w', 'shower', KEY)
    for (const sub of ['warm', 'hiit', 'read']) {
      expect(isDone(state().data, 'w', KEY)).toBe(false)
      actions.startTimer('w', KEY, sub)
      actions.finishTimer()
    }
    expect(isDone(state().data, 'w', KEY)).toBe(true)
  })

  it('starting a subtask while the task timer runs cancels the task timer, and vice versa', () => {
    actions.startTimer('e', KEY)
    actions.startTimer('e', KEY, 'outline')
    expect(run()?.subId).toBe('outline')
    expect(state().toast?.message).toBe('Previous timer cancelled')
    useStore.setState({ toast: null })
    actions.startTimer('e', KEY)
    expect(run()?.subId).toBeUndefined()
    expect(state().toast?.message).toBe('Previous timer cancelled')
  })

  it('restarting the same subtask is not reported as cancelling another', () => {
    actions.startTimer('w', KEY, 'warm')
    actions.startTimer('w', KEY, 'warm')
    expect(state().toast).toBeNull()
  })

  it('pause, adjust and skip phase work on subtask timers', () => {
    actions.startTimer('w', KEY, 'warm')
    actions.togglePause()
    expect(run()?.paused).toBe(true)
    actions.togglePause()
    actions.adjustTimer(1)
    expect(run()!.total).toBe(390_000)
    actions.cancelTimer()
    actions.startTimer('w', KEY, 'hiit')
    actions.skipPhase() // round 1 → rest
    expect(run()!.end - Date.now()).toBe(intervalTotalMs(workout.subtasks![1]!.interval!) - 40_000)
  })

  it('names the run after the subtask', () => {
    actions.startTimer('w', KEY, 'hiit')
    expect(runTitle(state().data, run()!)).toBe('HIIT')
    expect(runTitle(state().data, { taskId: 'w' })).toBe('Workout')
  })
})

describe('editing and skipping with a subtask timer running', () => {
  it('keeps the timer when the task is saved unchanged', () => {
    actions.startTimer('w', KEY, 'warm')
    actions.saveTask(workout)
    expect(run()?.subId).toBe('warm')
  })

  it('stops it when that subtask is removed', () => {
    actions.startTimer('w', KEY, 'warm')
    actions.saveTask({ ...workout, subtasks: workout.subtasks!.filter((s) => s.id !== 'warm') })
    expect(run()).toBeNull()
  })

  it('stops it when that subtask becomes a checkbox', () => {
    actions.startTimer('w', KEY, 'warm')
    actions.saveTask({ ...workout, subtasks: workout.subtasks!.map((s) => (s.id === 'warm' ? { id: 'warm', title: 'Warm up' } : s)) })
    expect(run()).toBeNull()
  })

  it('keeps it when the task itself becomes a checkbox', () => {
    useStore.setState({ data: data() })
    actions.startTimer('e', KEY, 'outline')
    actions.saveTask({ ...essay, mode: 'check' })
    expect(run()?.subId).toBe('outline')
  })

  it('stops it when the task is skipped, postponed or deleted', () => {
    actions.startTimer('w', KEY, 'warm')
    actions.skipTask('w', KEY)
    expect(run()).toBeNull()

    useStore.setState({ data: data() })
    actions.startTimer('w', KEY, 'warm')
    actions.postponeTask('w', KEY, '2026-12-07')
    expect(run()).toBeNull()

    useStore.setState({ data: data() })
    actions.startTimer('w', KEY, 'warm')
    actions.deleteTask('w')
    expect(run()).toBeNull()
  })
})

describe('stored data', () => {
  it('round-trips every subtask kind and a subtask run', () => {
    actions.startTimer('w', KEY, 'hiit')
    const d = state().data
    expect(parseData(JSON.parse(JSON.stringify(d)))).toEqual(d)
  })

  it('reads subtasks saved before they had kinds as checkboxes', () => {
    const old = { ...emptyData(), tasks: [{ ...workout, subtasks: [{ id: 'a', title: 'Old step' }] }] }
    const parsed = parseData(JSON.parse(JSON.stringify(old)))!
    expect(parsed.tasks[0]!.subtasks![0]).toEqual({ id: 'a', title: 'Old step' })
    actions.startTimer('w', KEY, 'a')
    expect(run()).toBeNull()
  })

  it('rejects broken subtask settings', () => {
    const bad = (sub: object) => parseData({ ...emptyData(), tasks: [{ ...workout, subtasks: [sub] }] })
    expect(bad({ id: 'x', title: '' })).toBeNull()
    expect(bad({ id: 'x', title: 'X', mode: 'stopwatch' })).toBeNull()
    expect(bad({ id: 'x', title: 'X', mode: 'timer', sec: 75 })).toBeNull()
    expect(bad({ id: 'x', title: 'X', mode: 'rounds', interval: { workSec: 0, restSec: 0, rounds: 1 } })).toBeNull()
  })
})
