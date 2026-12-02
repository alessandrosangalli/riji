import { describe, expect, it } from 'vitest'
import { emptyData, type AppData, type Task } from './schema'
import { sampleData } from './seed'
import { DEFAULT_DURATION_MIN, clampDuration, computeWeekFit, formatTimeMin, parseTimeMin, type WeekFitDraft } from './weekFit'

const draft = (overrides: Partial<WeekFitDraft> = {}): WeekFitDraft => ({
  id: null,
  title: 'Gym',
  once: false,
  slots: [{ days: [1, 3, 5], time: '18:30', min: '45' }],
  one: { date: '2026-12-02', time: '18:30', min: '15' },
  ...overrides,
})

describe('time & duration helpers', () => {
  it('parses valid HH:MM strings and rejects empty or invalid times', () => {
    expect(parseTimeMin('00:00')).toBe(0)
    expect(parseTimeMin('09:30')).toBe(570)
    expect(parseTimeMin('23:59')).toBe(1439)
    expect(parseTimeMin('')).toBeNull()
    expect(parseTimeMin('24:00')).toBeNull()
    expect(parseTimeMin('12:60')).toBeNull()
    expect(parseTimeMin('9:30')).toBeNull()
  })

  it('formats minutes since midnight cleanly', () => {
    expect(formatTimeMin(0)).toBe('00:00')
    expect(formatTimeMin(570)).toBe('09:30')
    expect(formatTimeMin(1440)).toBe('24:00')
    expect(formatTimeMin(-10)).toBe('00:00')
  })

  it('defaults invalid or empty durations to 15 minutes and clamps bounds', () => {
    expect(DEFAULT_DURATION_MIN).toBe(15)
    expect(clampDuration('')).toBe(15)
    expect(clampDuration('0')).toBe(15)
    expect(clampDuration('-5')).toBe(15)
    expect(clampDuration('abc')).toBe(15)
    expect(clampDuration('45')).toBe(45)
    expect(clampDuration(2000)).toBe(1440)
  })
})

describe('computeWeekFit — repeating tasks', () => {
  it('detects overlaps and groups identical collisions across weekdays', () => {
    // sampleData has Study music (Mon/Wed/Fri 18:15–18:45) and Study software dev (Mon–Fri 18:45–19:45)
    const fit = computeWeekFit(sampleData(), draft({ slots: [{ days: [1, 3, 5], time: '18:30', min: '45' }] }))

    expect(fit.hasTimedDraft).toBe(true)
    expect(fit.isOnce).toBe(false)
    expect(fit.conflicts).toHaveLength(6) // 2 overlapping tasks x 3 days
    expect(fit.conflictGroups.map((g) => ({ id: g.task.id, days: g.days, start: g.start, end: g.end }))).toEqual([
      { id: 'music', days: ['Mon', 'Wed', 'Fri'], start: 18 * 60 + 30, end: 18 * 60 + 45 },
      { id: 'software', days: ['Mon', 'Wed', 'Fri'], start: 18 * 60 + 45, end: 19 * 60 + 15 },
    ])
  })

  it('treats back-to-back touching slots as non-conflicting', () => {
    // Study music ends at 18:45 on Mon/Wed/Fri; Study software dev starts at 18:45.
    // A slot at 17:45–18:15 touches Study music's start cleanly without overlapping.
    const fit = computeWeekFit(sampleData(), draft({ slots: [{ days: [1, 3, 5], time: '17:45', min: '30' }] }))
    expect(fit.hasTimedDraft).toBe(true)
    expect(fit.conflicts).toEqual([])
    expect(fit.conflictGroups).toEqual([])
  })

  it('excludes the task being edited so it never conflicts with itself', () => {
    const fit = computeWeekFit(
      sampleData(),
      draft({
        id: 'music',
        title: 'Study music',
        slots: [
          { days: [1, 3, 5], time: '18:15', min: '30' },
          { days: [2, 4], time: '20:30', min: '45' },
          { days: [6], time: '16:00', min: '60' },
        ],
      }),
    )
    expect(fit.hasTimedDraft).toBe(true)
    expect(fit.conflicts).toEqual([])
    // Verify 'music' is not in any column's existing list
    for (const col of fit.columns) {
      expect(col.existing.some((b) => b.task?.id === 'music')).toBe(false)
    }
  })

  it('handles checkbox tasks with duration (default 15 min or custom) identically to timers', () => {
    // Reading in sampleData is mode: 'check', every day 21:45 (30m).
    const fit = computeWeekFit(sampleData(), draft({ slots: [{ days: [1], time: '21:50', min: '' }] }))
    expect(fit.conflicts).toHaveLength(1)
    expect(fit.conflicts[0]).toMatchObject({
      dow: 1,
      start: 21 * 60 + 50,
      end: 22 * 60 + 5, // 15-min default
    })
    expect(fit.conflicts[0]!.task.id).toBe('reading')
  })

  it('ignores untimed existing tasks and untimed draft slots', () => {
    const untimedExisting: Task = {
      id: 'u1',
      title: 'Water plants',
      mode: 'check',
      rules: [{ days: [1, 2, 3], time: '', min: 15 }],
    }
    const data: AppData = { ...emptyData(), tasks: [untimedExisting] }
    const withTimedDraft = computeWeekFit(data, draft({ slots: [{ days: [1], time: '10:00', min: '15' }] }))
    expect(withTimedDraft.columns[0]!.existing).toEqual([])
    expect(withTimedDraft.conflicts).toEqual([])

    const withUntimedDraft = computeWeekFit(sampleData(), draft({ slots: [{ days: [1, 3], time: '', min: '15' }] }))
    expect(withUntimedDraft.hasTimedDraft).toBe(false)
    expect(withUntimedDraft.conflicts).toEqual([])
    expect(withUntimedDraft.columns.every((c) => c.draft.length === 0)).toBe(true)
  })

  it('ignores completed until-done tasks in the weekly routine view', () => {
    const finishedChore: Task = {
      id: 'ac',
      title: 'Fix AC',
      mode: 'check',
      untilDone: true,
      completedOn: '2026-11-30',
      rules: [{ days: [1], time: '10:00', min: 30 }],
    }
    const data: AppData = { ...emptyData(), tasks: [finishedChore] }
    const fit = computeWeekFit(data, draft({ slots: [{ days: [1], time: '10:00', min: '15' }] }))
    expect(fit.conflicts).toEqual([])
  })

  it('supports multiple slots on different days for the same draft', () => {
    const fit = computeWeekFit(
      sampleData(),
      draft({
        slots: [
          { days: [2], time: '12:00', min: '15' }, // overlaps Cleaning (Tue 12:00-12:15)
          { days: [6], time: '16:15', min: '30' }, // overlaps Study music (Sat 16:00-17:00)
        ],
      }),
    )
    expect(fit.conflicts).toHaveLength(2)
    expect(fit.conflicts.map((c) => [c.dayLabel, c.task.id])).toEqual([
      ['Tue', 'cleaning'],
      ['Sat', 'music'],
    ])
  })
})

describe('computeWeekFit — one-day mode', () => {
  it('resolves the exact Mon–Sun week of the chosen date and detects one-off conflicts', () => {
    // 2026-12-03 is Thursday; its week is Mon 2026-11-30 .. Sun 2026-12-06
    const dentist: Task = {
      id: 'dentist',
      title: 'Dentist',
      mode: 'check',
      rules: [{ date: '2026-12-03', time: '15:00', min: 45 }],
    }
    const otherWeek: Task = {
      id: 'other',
      title: 'Next week meeting',
      mode: 'check',
      rules: [{ date: '2026-12-10', time: '15:00', min: 45 }],
    }
    const data: AppData = { ...sampleData(), tasks: [...sampleData().tasks, dentist, otherWeek] }

    const fit = computeWeekFit(
      data,
      draft({
        once: true,
        one: { date: '2026-12-03', time: '15:15', min: '30' },
      }),
    )

    expect(fit.isOnce).toBe(true)
    expect(fit.columns.map((c) => c.dateKey)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
    expect(fit.conflicts).toHaveLength(1)
    expect(fit.conflicts[0]).toMatchObject({
      dateKey: '2026-12-03',
      dayLabel: 'Thu 3',
      start: 15 * 60 + 15,
      end: 15 * 60 + 45,
    })
    expect(fit.conflicts[0]!.task.id).toBe('dentist')
    // Next week's one-off task must not appear in this week
    expect(fit.columns.flatMap((c) => c.existing).some((b) => b.task?.id === 'other')).toBe(false)
  })

  it('respects skipped tasks and skipped days in one-day mode', () => {
    const data: AppData = {
      ...sampleData(),
      skipped: { '2026-12-02': { music: 1 } }, // Study music skipped on Wed Dec 2
    }
    const fit = computeWeekFit(
      data,
      draft({
        once: true,
        one: { date: '2026-12-02', time: '18:15', min: '30' },
      }),
    )
    expect(fit.conflicts).toEqual([])
  })
})

describe('computeWeekFit — bounds & edge cases', () => {
  it('defaults vertical bounds to 08:00–20:00 when there are no timed tasks', () => {
    const fit = computeWeekFit(emptyData(), draft({ slots: [{ days: [1], time: '', min: '15' }] }))
    expect(fit.startHour).toBe(8)
    expect(fit.endHour).toBe(20)
  })

  it('auto-zooms vertical bounds around active blocks and clamps midnight cleanly', () => {
    const late: Task = {
      id: 'late',
      title: 'Night owl',
      mode: 'timer',
      rules: [{ days: [5], time: '23:30', min: 60 }],
    }
    const fit = computeWeekFit({ ...emptyData(), tasks: [late] }, draft({ slots: [{ days: [5], time: '23:45', min: '30' }] }))
    expect(fit.startHour).toBe(22)
    expect(fit.endHour).toBe(24)
    expect(fit.conflicts).toHaveLength(1)
    expect(fit.conflicts[0]).toMatchObject({ start: 23 * 60 + 45, end: 24 * 60 })
  })
})
