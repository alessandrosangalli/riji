import { describe, expect, it } from 'vitest'
import { formatCountdown } from './date'
import { instancesFor, isDone, progressFor, remainingMs, ruleFor, setDone } from './schedule'
import { remindersFor } from './reminders'
import { parseData, type Task } from './schema'
import { sampleData } from './seed'

const music: Task = {
  id: 'm',
  title: 'Study music',
  mode: 'timer',
  rules: [
    { days: [1, 3, 5], time: '18:15', min: 30 },
    { days: [2, 4], time: '20:30', min: 45 },
    { date: '2026-12-02', time: '07:00', min: 20 },
  ],
}

// 2026-11-30 is a Monday
const day = (iso: string) => new Date(`${iso}T12:00`)

describe('ruleFor', () => {
  it('picks the weekly slot for that weekday', () => {
    expect(ruleFor(music, day('2026-11-30'))).toMatchObject({ time: '18:15', min: 30 })
    expect(ruleFor(music, day('2026-12-01'))).toMatchObject({ time: '20:30', min: 45 })
  })
  it('lets a one-off date override the weekly slot', () => {
    expect(ruleFor(music, day('2026-12-02'))).toMatchObject({ time: '07:00', min: 20 })
  })
  it('returns nothing on unscheduled days', () => {
    expect(ruleFor(music, day('2026-12-05'))).toBeUndefined()
  })
})

describe('instancesFor', () => {
  it('sorts by time with untimed tasks first', () => {
    const tasks: Task[] = [
      { id: 'b', title: 'B', mode: 'check', rules: [{ days: [1], time: '20:00', min: 30 }] },
      { id: 'a', title: 'A', mode: 'check', rules: [{ days: [1], time: '', min: 30 }] },
      { id: 'c', title: 'C', mode: 'check', rules: [{ days: [1], time: '08:00', min: 30 }] },
    ]
    expect(instancesFor(tasks, day('2026-11-30')).map((i) => i.task.id)).toEqual(['a', 'c', 'b'])
  })
})

describe('progressFor', () => {
  it('counts done tasks for the day', () => {
    const data = sampleData()
    data.done['2026-11-30'] = { russian: 1, reading: 1 }
    expect(progressFor(data, day('2026-11-30'))).toEqual({ done: 2, total: 6 })
  })
})

describe('timer maths', () => {
  it('uses the frozen value while paused', () => {
    const run = { taskId: 'm', date: '2026-11-30', total: 60_000, end: 10_000, paused: true, left: 42_000 }
    expect(remainingMs(run, 999_999)).toBe(42_000)
    expect(remainingMs({ ...run, paused: false }, 4_000)).toBe(6_000)
  })
  it('formats countdowns', () => {
    expect(formatCountdown(29 * 60_000 + 59_001)).toBe('30:00')
    expect(formatCountdown(61_000)).toBe('01:01')
    expect(formatCountdown(90 * 60_000)).toBe('1:30:00')
    expect(formatCountdown(-5)).toBe('00:00')
  })
})

describe('schema', () => {
  it('accepts the sample data and rejects junk', () => {
    expect(parseData(sampleData())).not.toBeNull()
    expect(parseData({ v: 2 })).toBeNull()
  })
})

describe('remindersFor', () => {
  const task = (remind: number | null | undefined, rules: Task['rules']): Task => ({ id: 't', title: 'T', mode: 'timer', rules, remind })

  it('reminds on time by default, once per weekday', () => {
    const r = remindersFor([task(undefined, [{ days: [1, 3], time: '18:15', min: 30 }])])
    expect(r.map((x) => x.weekly)).toEqual([
      { weekday: 2, hour: 18, minute: 15 },
      { weekday: 4, hour: 18, minute: 15 },
    ])
    expect(r[0]?.body).toBe('Now · 18:15')
  })

  it('moves back by the lead time, across midnight and the week', () => {
    const r = remindersFor([task(60, [{ days: [0], time: '00:30', min: 30 }])])
    expect(r[0]?.weekly).toEqual({ weekday: 7, hour: 23, minute: 30 }) // Saturday 23:30
    expect(r[0]?.body).toBe('In 1 hour · 00:30')
  })

  it('skips untimed slots, disabled reminders and past one-off dates', () => {
    const now = new Date('2026-11-30T12:00')
    expect(remindersFor([task(5, [{ days: [1], time: '', min: 30 }])], now)).toEqual([])
    expect(remindersFor([task(null, [{ days: [1], time: '08:00', min: 30 }])], now)).toEqual([])
    expect(remindersFor([task(5, [{ date: '2026-11-29', time: '08:00', min: 30 }])], now)).toEqual([])
    const future = remindersFor([task(5, [{ date: '2026-12-01', time: '08:00', min: 30 }])], now)
    expect(future[0]?.at).toEqual(new Date('2026-12-01T07:55'))
  })
})

describe('until-done tasks', () => {
  const chore: Task = { id: 'ac', title: 'Fix the AC', mode: 'check', untilDone: true, rules: [{ days: [1, 2, 3, 4, 5], time: '09:00', min: 15 }] }
  const base = () => ({ ...sampleData(), tasks: [chore] })

  it('shows every scheduled day until checked, then disappears', () => {
    const data = setDone(base(), 'ac', '2026-12-01', true) // Tuesday
    expect(instancesFor(data.tasks, day('2026-11-30'))).toHaveLength(1)
    expect(instancesFor(data.tasks, day('2026-12-01'))).toHaveLength(1) // shown as done that day
    expect(isDone(data, 'ac', '2026-12-01')).toBe(true)
    expect(instancesFor(data.tasks, day('2026-12-02'))).toHaveLength(0)
    expect(instancesFor(data.tasks, day('2026-12-08'))).toHaveLength(0)
    expect(remindersFor(data.tasks)).toEqual([])
  })

  it('comes back when unchecked on the day it was finished', () => {
    const data = setDone(setDone(base(), 'ac', '2026-12-01', true), 'ac', '2026-12-01', false)
    expect(data.tasks[0]?.completedOn).toBeUndefined()
    expect(instancesFor(data.tasks, day('2026-12-08'))).toHaveLength(1)
  })

  it('leaves normal repeating tasks alone', () => {
    const data = setDone(sampleData(), 'music', '2026-11-30', true)
    expect(instancesFor(data.tasks, day('2026-12-02')).some((i) => i.task.id === 'music')).toBe(true)
  })
})
