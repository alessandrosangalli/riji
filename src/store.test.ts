import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sampleData } from './lib/seed'
import { actions, useStore } from './store'

const KEY = '2026-11-30' // a Monday: "Study music" is 30 min at 18:15

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-30T18:15:00'))
  useStore.setState({ data: sampleData(), day: KEY, focusOpen: false, finished: null })
})
afterEach(() => vi.useRealTimers())

const run = () => useStore.getState().data.run!
const left = () => run().end - Date.now()

describe('timer', () => {
  it('starts with the duration of that day’s slot', () => {
    actions.startTimer('music', KEY)
    expect(run().total).toBe(30 * 60_000)
    expect(left()).toBe(30 * 60_000)
  })

  it('adds and removes minutes', () => {
    actions.startTimer('music', KEY)
    vi.advanceTimersByTime(10 * 60_000)
    actions.adjustTimer(5)
    expect(left()).toBe(25 * 60_000)
    expect(run().total).toBe(35 * 60_000)
    actions.adjustTimer(-1)
    expect(left()).toBe(24 * 60_000)
    expect(run().total).toBe(34 * 60_000)
  })

  it('never removes more than is left', () => {
    actions.startTimer('music', KEY)
    vi.advanceTimersByTime(29 * 60_000 + 30_000)
    actions.adjustTimer(-1)
    expect(left()).toBe(30_000)
  })

  it('adjusts a paused timer without starting it', () => {
    actions.startTimer('music', KEY)
    vi.advanceTimersByTime(5 * 60_000)
    actions.togglePause()
    actions.adjustTimer(-5)
    vi.advanceTimersByTime(60 * 60_000)
    expect(run().paused).toBe(true)
    expect(run().left).toBe(20 * 60_000)
  })

  it('checks the task off when finished', () => {
    actions.startTimer('music', KEY)
    actions.finishTimer()
    expect(useStore.getState().data.run).toBeNull()
    expect(useStore.getState().data.done[KEY]?.music).toBe(1)
  })
})

describe('import', () => {
  it('replaces the data and can be undone', () => {
    const before = useStore.getState().data
    const incoming = { ...sampleData(), tasks: sampleData().tasks.slice(0, 2) }
    actions.importData(incoming)
    expect(useStore.getState().data.tasks).toHaveLength(2)
    expect(useStore.getState().data.updatedAt).toBeGreaterThanOrEqual(before.updatedAt)
    useStore.getState().toast?.undo?.()
    expect(useStore.getState().data.tasks).toHaveLength(6)
  })
})

describe('postpone and restore', () => {
  it('hides intermediate days when postponed and restores a range at once', () => {
    actions.postponeTask('russian', KEY, '2026-12-05')
    expect(useStore.getState().data.skipped?.['2026-12-01']?.russian).toBe(1)
    expect(useStore.getState().data.skipped?.['2026-12-04']?.russian).toBe(1)
    actions.unskipTask('russian', ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
    expect(useStore.getState().data.skipped?.['2026-12-01']?.russian).toBeUndefined()
  })
})
