import { describe, expect, it } from 'vitest'
import { emptyData, type AppData, type Task } from './schema'
import { parseData } from './schema'
import { setDaySkipped, setDone, setSkipped } from './schedule'
import { sealsOf, withSeals } from './seals'

const DAILY = [0, 1, 2, 3, 4, 5, 6]
const task = (id: string, days = DAILY): Task => ({ id, title: id, mode: 'check', rules: [{ days, time: '', min: 0 }] })
const key = (d: number) => `2026-12-${String(d).padStart(2, '0')}`
const base = (tasks = [task('a')]): AppData => ({ ...emptyData(), tasks, seals: {} })
const tick = (d: AppData, day: number, today: string, done = true) => withSeals(d, setDone(d, 'a', key(day), done), today)

describe('seals', () => {
  it('seals a complete day and unseals it when unticked', () => {
    let d = tick(base(), 8, key(8))
    expect(d.seals).toEqual({ [key(8)]: 1 })
    d = tick(d, 8, key(8), false)
    expect(d.seals).toEqual({})
  })

  it('keeps earned seals when tasks are added or deleted', () => {
    const d = tick(base(), 8, key(8))
    expect(withSeals(d, { ...d, tasks: [...d.tasks, task('b')] }, key(9)).seals).toEqual(d.seals)
    expect(withSeals(d, { ...d, tasks: [] }, key(9)).seals).toEqual(d.seals)
  })

  it('keeps a sealed day that is skipped afterwards, and drops a seal earned by an undone skip', () => {
    const d = tick(base(), 8, key(8))
    expect(withSeals(d, setDaySkipped(d, key(8), true), key(8)).seals![key(8)]).toBe(1)

    const two = tick(base([task('a'), task('b')]), 8, key(8))
    expect(two.seals).toEqual({})
    const skipped = withSeals(two, setSkipped(two, 'b', key(8), true), key(8))
    expect(skipped.seals![key(8)]).toBe(1)
    expect(withSeals(skipped, setSkipped(skipped, 'b', key(8), false), key(8)).seals).toEqual({})
  })

  it('seals a week on its last day, not before, with days off allowed', () => {
    let d = base()
    d = withSeals(d, setDaySkipped(d, key(25), true), key(21))
    for (const n of [21, 22, 23, 24, 26]) d = tick(d, n, key(n))
    expect(d.seals!['w2026-12-21']).toBeUndefined()
    d = tick(d, 27, key(27))
    expect(d.seals!['w2026-12-21']).toBe(1)
    d = tick(d, 23, key(28), false)
    expect(d.seals!['w2026-12-21']).toBeUndefined()
  })

  it('does not seal a week with an open day, nor early when the rest has no tasks', () => {
    let d = base()
    for (const n of [21, 22, 23, 24, 25, 27]) d = tick(d, n, key(n))
    expect(sealsOf(d, key(30))['w2026-12-21']).toBeUndefined()

    let w = base([task('a', [1, 2, 3])])
    for (const n of [21, 22, 23]) w = tick(w, n, key(n))
    expect(sealsOf(w, key(23))['w2026-12-21']).toBeUndefined()
    expect(sealsOf(w, key(28))['w2026-12-21']).toBe(1)
    // settled by the next change, before a new task can reopen that week
    const later = withSeals(w, { ...w, tasks: [...w.tasks, task('b')] }, key(28))
    expect(later.seals!['w2026-12-21']).toBe(1)
  })

  it('seals a whole month', () => {
    let d = base()
    for (let n = 1; n <= 30; n++) d = tick(d, n, key(n))
    expect(d.seals!['m2026-12']).toBeUndefined()
    expect(tick(d, 31, key(31)).seals!['m2026-12']).toBe(1)
  })

  it('rebuilds seals for older data and survives a round trip', () => {
    const { seals: _, ...old } = setDone(setDone(base(), 'a', key(8), true), 'gone', key(9), true)
    expect(sealsOf(old, key(10))).toEqual({ [key(8)]: 1 })
    const d = tick(old, 10, key(10))
    expect(d.seals).toEqual({ [key(8)]: 1, [key(10)]: 1 })
    expect(parseData(JSON.parse(JSON.stringify(d)))!.seals).toEqual(d.seals)
  })
})
