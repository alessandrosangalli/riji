import { describe, expect, it } from 'vitest'
import { formatCountdown } from './date'
import { instancesFor, isDaySkipped, isDone, isSkipped, postpone, postponedKey, progressFor, skippedFrom, remainingMs, ruleFor, setDaySkipped, setDone, setSkipped } from './schedule'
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
  const data = (...tasks: Task[]) => ({ ...sampleData(), tasks })
  const now = new Date('2026-11-30T12:00') // Monday noon

  it('reminds on time by default, on each scheduled day ahead', () => {
    const r = remindersFor(data(task(undefined, [{ days: [1, 3], time: '18:15', min: 30 }])), now)
    expect(r.slice(0, 3).map((x) => x.at)).toEqual([
      new Date('2026-11-30T18:15'),
      new Date('2026-12-02T18:15'),
      new Date('2026-12-07T18:15'),
    ])
    expect(r).toHaveLength(8) // 4 weeks x 2 days
    expect(r[0]?.body).toBe('Now · 18:15')
  })

  it('moves back by the lead time, across midnight', () => {
    const r = remindersFor(data(task(60, [{ days: [2], time: '00:30', min: 30 }])), now)
    expect(r[0]?.at).toEqual(new Date('2026-11-30T23:30'))
    expect(r[0]?.body).toBe('In 1 hour · 00:30')
  })

  it('skips untimed slots, disabled reminders, past times and one-off dates in the past', () => {
    expect(remindersFor(data(task(5, [{ days: [1], time: '', min: 30 }])), now)).toEqual([])
    expect(remindersFor(data(task(null, [{ days: [1], time: '08:00', min: 30 }])), now)).toEqual([])
    expect(remindersFor(data(task(0, [{ date: '2026-11-30', time: '08:00', min: 30 }])), now)).toEqual([])
    const future = remindersFor(data(task(5, [{ date: '2026-12-01', time: '08:00', min: 30 }])), now)
    expect(future.map((r) => r.at)).toEqual([new Date('2026-12-01T07:55')])
  })

  it('leaves out skipped days, skipped tasks and tasks already done', () => {
    const t = task(0, [{ days: [1, 2, 3], time: '18:00', min: 30 }])
    let d = setDaySkipped(data(t), '2026-11-30', true)
    d = setSkipped(d, 't', '2026-12-01', true)
    d = setDone(d, 't', '2026-12-02', true)
    expect(remindersFor(d, now)[0]?.at).toEqual(new Date('2026-12-07T18:00'))
  })
})

describe('skipping', () => {
  const key = '2026-11-30'
  it('takes skipped tasks out of the day’s progress', () => {
    const d = setSkipped(sampleData(), 'music', key, true)
    expect(isSkipped(d, 'music', key)).toBe(true)
    expect(progressFor(d, day(key))).toEqual({ done: 0, total: 5 })
  })

  it('skips a whole day and restores single tasks from it', () => {
    let d = setDaySkipped(sampleData(), key, true)
    expect(isDaySkipped(d, key)).toBe(true)
    expect(progressFor(d, day(key))).toEqual({ done: 0, total: 0 })
    d = setSkipped(d, 'music', key, false)
    expect(isDaySkipped(d, key)).toBe(false)
    expect(isSkipped(d, 'music', key)).toBe(false)
    expect(isSkipped(d, 'russian', key)).toBe(true)
    expect(isSkipped(sampleData(), 'music', '2026-12-07')).toBe(false)
  })

  it('cleans up when nothing is skipped any more', () => {
    const d = setSkipped(setSkipped(sampleData(), 'music', key, true), 'music', key, false)
    expect(d.skipped?.[key]).toBeUndefined()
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
    expect(remindersFor(data, new Date('2026-12-01T08:00'))).toEqual([])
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

describe('postpone', () => {
  const base = { v: 1 as const, updatedAt: 0, done: {}, run: null }
  const weekly: Task = { id: 'w', title: 'Run', mode: 'check', rules: [{ days: [1, 3], time: '07:00', min: 30 }] }

  it('computes target days, clamping a month to its last day', () => {
    expect(postponedKey('2026-11-30', { days: 1 })).toBe('2026-12-01')
    expect(postponedKey('2026-11-30', { days: 5 })).toBe('2026-12-05')
    expect(postponedKey('2026-11-30', { months: 1 })).toBe('2026-12-30')
    expect(postponedKey('2027-01-31', { months: 1 })).toBe('2027-02-28')
    expect(postponedKey('2026-12-15', { months: 1 })).toBe('2027-01-15')
  })

  it('skips a weekly occurrence without creating an extra one-off day', () => {
    // weekly is Mon/Wed; postponing Mon 11-30 by 1 day (to Tue 12-01) hides Mon and resumes on Wed 12-02
    const next = postpone({ ...base, tasks: [weekly] }, 'w', '2026-11-30', '2026-12-01')
    const task = next.tasks[0]!
    expect(isSkipped(next, 'w', '2026-11-30')).toBe(true)
    expect(ruleFor(task, day('2026-12-01'))).toBeUndefined()
    expect(task.rules.filter((r) => 'date' in r)).toHaveLength(0)
    expect(ruleFor(task, day('2026-12-02'))).toMatchObject({ time: '07:00', min: 30 })
    expect(isSkipped(next, 'w', '2026-12-02')).toBe(false)
  })

  it('waits until the next scheduled day when postponed past unscheduled days', () => {
    // weekly is Mon/Wed; postponing Mon 11-30 by 5 days (to Sat 12-05) skips Mon 11-30 and Wed 12-02 and resumes Mon 12-07
    const next = postpone({ ...base, tasks: [weekly] }, 'w', '2026-11-30', '2026-12-05')
    const task = next.tasks[0]!
    expect(isSkipped(next, 'w', '2026-11-30')).toBe(true)
    expect(isSkipped(next, 'w', '2026-12-02')).toBe(true)
    expect(ruleFor(task, day('2026-12-05'))).toBeUndefined()
    expect(ruleFor(task, day('2026-12-07'))).toMatchObject({ time: '07:00', min: 30 })
    expect(isSkipped(next, 'w', '2026-12-07')).toBe(false)
  })

  it('moves a one-off task without leaving a skip behind', () => {
    const once: Task = { id: 'o', title: 'Dentist', mode: 'check', rules: [{ date: '2026-11-30', time: '09:00', min: 30 }] }
    const next = postpone({ ...base, tasks: [once] }, 'o', '2026-11-30', '2026-12-30')
    expect(next.tasks[0]!.rules).toEqual([{ date: '2026-12-30', time: '09:00', min: 30 }])
    expect(next.skipped?.['2026-11-30']).toBeUndefined()
  })

  it('brings a one-off task back on a skipped target day', () => {
    const once: Task = { id: 'o', title: 'Dentist', mode: 'check', rules: [{ date: '2026-11-30', time: '09:00', min: 30 }] }
    const d = postpone({ ...base, tasks: [once], skipped: { '2026-12-01': { o: 1 } } }, 'o', '2026-11-30', '2026-12-01')
    expect(isSkipped(d, 'o', '2026-12-01')).toBe(false)
  })

  it('skips every intermediate scheduled day when postponed by several days', () => {
    const daily: Task = { id: 'd', title: 'Read', mode: 'check', rules: [{ days: [0, 1, 2, 3, 4, 5, 6], time: '21:00', min: 30 }] }
    const next = postpone({ ...base, tasks: [daily, weekly] }, 'd', '2026-11-30', '2026-12-05')
    // yesterday untouched, today + Tue..Fri hidden, Saturday and Sunday active
    expect(isSkipped(next, 'd', '2026-11-29')).toBe(false)
    for (const k of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
      expect(isSkipped(next, 'd', k)).toBe(true)
    }
    expect(isSkipped(next, 'd', '2026-12-05')).toBe(false)
    expect(ruleFor(next.tasks[0]!, day('2026-12-05'))).toMatchObject({ time: '21:00', min: 30 })
    expect(next.tasks[0]!.rules.filter((r) => 'date' in r)).toHaveLength(0)
    expect(isSkipped(next, 'd', '2026-12-06')).toBe(false)
    expect(remindersFor({ ...next, tasks: [next.tasks[0]!] }, new Date('2026-11-30T12:00'))[0]?.at).toEqual(new Date('2026-12-05T21:00'))
  })

  it('hides an until-done weekday task until its next weekday without creating a weekend slot', () => {
    const chore: Task = { id: 'ac', title: 'Fix the AC', mode: 'check', untilDone: true, rules: [{ days: [1, 2, 3, 4, 5], time: '09:00', min: 15 }] }
    const next = postpone({ ...base, tasks: [chore] }, 'ac', '2026-11-30', '2026-12-05') // Monday -> Saturday
    for (const k of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
      expect(isSkipped(next, 'ac', k)).toBe(true)
      expect(progressFor(next, day(k))).toEqual({ done: 0, total: 0 })
    }
    // Saturday is not a weekday, so it stays off Saturday and resumes on Monday
    expect(progressFor(next, day('2026-12-05'))).toEqual({ done: 0, total: 0 })
    expect(progressFor(next, day('2026-12-07'))).toEqual({ done: 0, total: 1 })
  })
})

describe('skippedFrom', () => {
  it('lists whole days and single tasks from a date on, by date', () => {
    const data = {
      v: 1 as const, updatedAt: 0, done: {}, run: null,
      tasks: [music],
      skipped: { '2026-11-23': { m: 1 as const }, '2026-12-03': { m: 1 as const, gone: 1 as const }, '2026-12-01': { '*': 1 as const } },
    }
    expect(skippedFrom(data, '2026-11-30').map((i) => [i.key, i.task?.id])).toEqual([
      ['2026-12-01', undefined],
      ['2026-12-03', 'm'],
    ])
  })

  it('collapses unbroken multi-day skips of the same task while keeping separate ones apart', () => {
    const base = { v: 1 as const, updatedAt: 0, done: {}, run: null, tasks: [music] }
    let d = postpone(base, 'm', '2026-11-30', '2026-12-05') // skips Mon 11-30, Tue 12-01, Wed 12-02, Thu 12-03, Fri 12-04
    d = setSkipped(d, 'm', '2026-12-09', true) // separate skip after Mon 12-07 and Tue 12-08
    expect(skippedFrom(d, '2026-11-30').map((i) => i.keys)).toEqual([
      ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'],
      ['2026-12-09'],
    ])
  })
})
