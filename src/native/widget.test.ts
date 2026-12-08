import { describe, expect, it } from 'vitest'
import { emptyData, type AppData } from '../lib/schema'
import { applyWidgetActions, buildWidgetSnapshot } from './widget'

const sampleData = (): AppData => ({
  ...emptyData(),
  tasks: [
    {
      id: 't1',
      title: 'Morning review',
      mode: 'check',
      rules: [{ days: [0, 1, 2, 3, 4, 5, 6], time: '08:30', min: 10 }],
    },
    {
      id: 't2',
      title: 'Deep work',
      mode: 'timer',
      rules: [{ days: [0, 1, 2, 3, 4, 5, 6], time: '10:00', min: 25 }],
    },
    {
      id: 't3',
      title: 'Send invoice',
      mode: 'check',
      untilDone: true,
      rules: [{ days: [0, 1, 2, 3, 4, 5, 6], time: '', min: 5 }],
    },
  ],
  done: {
    '2026-12-04': { t1: 1 },
  },
  skipped: {
    '2026-12-05': { '*': 1 },
  },
  run: null,
})

describe('buildWidgetSnapshot', () => {
  it('builds a 7-day snapshot with pending tasks, done counts, and skipped days', () => {
    const now = new Date('2026-12-04T09:15:00')
    const snap = buildWidgetSnapshot(sampleData(), now)

    expect(Object.keys(snap.days)).toHaveLength(7)
    expect(snap.run).toBeNull()

    const today = snap.days['2026-12-04']!
    expect(today.skipped).toBe(false)
    expect(today.done).toBe(1)
    expect(today.total).toBe(3)
    // untimed first, then by time; completed t1 is excluded from pending
    expect(today.tasks.map((t) => t.id)).toEqual(['t3', 't2'])

    const tomorrow = snap.days['2026-12-05']!
    expect(tomorrow.skipped).toBe(true)
    expect(tomorrow.tasks).toEqual([])
    expect(tomorrow.total).toBe(0)
  })

  it('includes active run with resolved task title', () => {
    const data: AppData = {
      ...sampleData(),
      run: {
        taskId: 't2',
        date: '2026-12-04',
        total: 1_500_000,
        end: 1_796_400_000_000,
        paused: false,
        left: 1_500_000,
      },
    }
    const snap = buildWidgetSnapshot(data, new Date('2026-12-04T10:00:00'))
    expect(snap.run?.title).toBe('Deep work')
    expect(snap.run?.taskId).toBe('t2')
  })
})

describe('applyWidgetActions', () => {
  it('reconciles complete_task including untilDone tasks', () => {
    const next = applyWidgetActions(sampleData(), [
      { type: 'complete_task', taskId: 't3', date: '2026-12-04', at: 1000 },
    ])
    expect(next.done['2026-12-04']?.t3).toBe(1)
    expect(next.tasks.find((t) => t.id === 't3')?.completedOn).toBe('2026-12-04')
  })

  it('reconciles start_timer, toggle_pause, and finish_timer in sequence', () => {
    const started = applyWidgetActions(sampleData(), [
      { type: 'start_timer', taskId: 't2', date: '2026-12-04', total: 1_500_000, end: 2_500_000, at: 1_000_000 },
    ])
    expect(started.run).toEqual({
      taskId: 't2',
      date: '2026-12-04',
      total: 1_500_000,
      end: 2_500_000,
      paused: false,
      left: 1_500_000,
    })

    const paused = applyWidgetActions(started, [
      { type: 'toggle_pause', taskId: 't2', date: '2026-12-04', paused: true, end: 2_500_000, left: 900_000, at: 1_600_000 },
    ])
    expect(paused.run?.paused).toBe(true)
    expect(paused.run?.left).toBe(900_000)

    const finished = applyWidgetActions(paused, [
      { type: 'finish_timer', taskId: 't2', date: '2026-12-04', at: 1_700_000 },
    ])
    expect(finished.run).toBeNull()
    expect(finished.done['2026-12-04']?.t2).toBe(1)
  })

  it('ignores start_timer for a task that no longer exists', () => {
    const base = sampleData()
    const next = applyWidgetActions(base, [
      { type: 'start_timer', taskId: 'missing', date: '2026-12-04', total: 60_000, end: 120_000, at: 60_000 },
    ])
    expect(next.run).toBeNull()
  })
})

describe('widget with subtask timers', () => {
  const withSub = (): AppData => {
    const d = sampleData()
    d.tasks[1] = { ...d.tasks[1]!, subtasks: [{ id: 's', title: 'Outline', mode: 'timer', min: 10 }] }
    d.run = { taskId: 't2', subId: 's', date: '2026-12-01', total: 600_000, end: 1_000, paused: false, left: 600_000, kind: 'timer' }
    return d
  }

  it('shows the subtask title for a running subtask timer', () => {
    expect(buildWidgetSnapshot(withSub(), new Date('2026-12-01T10:00')).run?.title).toBe('Outline')
  })

  it('finishing from the widget checks off the subtask, not the task', () => {
    const next = applyWidgetActions(withSub(), [{ type: 'finish_timer', taskId: 't2', date: '2026-12-01', at: 1 }])
    expect(next.subDone?.['2026-12-01']?.['t2']?.['s']).toBe(1)
    expect(next.done['2026-12-01']?.['t2']).toBeUndefined()
    expect(next.run).toBeNull()
  })
})
