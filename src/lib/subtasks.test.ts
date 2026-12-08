import { describe, expect, it } from 'vitest'
import { isDone, isSubDone, setSubDone, subProgress } from './schedule'
import { emptyData, parseData, type AppData, type Task } from './schema'

const packing: Task = {
  id: 'p',
  title: 'Pack',
  mode: 'check',
  rules: [{ days: [1], time: '', min: 15 }],
  subtasks: [
    { id: 'a', title: 'Clothes' },
    { id: 'b', title: 'Charger' },
  ],
}
const MON = '2026-11-30'
const base = (task: Task = packing): AppData => ({ ...emptyData(), tasks: [task] })

describe('subtasks', () => {
  it('are checked per day', () => {
    const d = setSubDone(base(), 'p', 'a', MON, true)
    expect(isSubDone(d, 'p', 'a', MON)).toBe(true)
    expect(isSubDone(d, 'p', 'a', '2026-12-07')).toBe(false)
    expect(subProgress(d, packing, MON)).toEqual({ done: 1, total: 2 })
  })

  it('check off a checkbox task when the last one is checked, and undo it when one is unchecked', () => {
    let d = setSubDone(base(), 'p', 'a', MON, true)
    expect(isDone(d, 'p', MON)).toBe(false)
    d = setSubDone(d, 'p', 'b', MON, true)
    expect(isDone(d, 'p', MON)).toBe(true)
    d = setSubDone(d, 'p', 'a', MON, false)
    expect(isDone(d, 'p', MON)).toBe(false)
  })

  it('leave a timer task for the timer to finish', () => {
    const timer = { ...packing, mode: 'timer' as const }
    let d = setSubDone(base(timer), 'p', 'a', MON, true)
    d = setSubDone(d, 'p', 'b', MON, true)
    expect(isDone(d, 'p', MON)).toBe(false)
  })

  it('clean up empty entries and survive a save round trip', () => {
    let d = setSubDone(base(), 'p', 'a', MON, true)
    expect(parseData(JSON.parse(JSON.stringify(d)))).toEqual(d)
    d = setSubDone(d, 'p', 'a', MON, false)
    expect(d.subDone).toEqual({})
  })

  it('ignore removed subtasks in the count', () => {
    const d = setSubDone(base(), 'p', 'a', MON, true)
    const trimmed = { ...packing, subtasks: [{ id: 'b', title: 'Charger' }] }
    expect(subProgress(d, trimmed, MON)).toEqual({ done: 0, total: 1 })
  })
})
