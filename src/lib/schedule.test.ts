import { describe, expect, it } from 'vitest'
import { formatCountdown } from './date'
import { instancesFor, progressFor, remainingMs, ruleFor } from './schedule'
import { parseData, type Task } from './schema'
import { sampleData } from './seed'

const music: Task = {
  id: 'm',
  title: 'Estudar música',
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
    data.done['2026-11-30'] = { russo: 1, leitura: 1 }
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
