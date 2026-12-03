import { describe, expect, it } from 'vitest'
import {
  DEFAULT_POMODORO,
  DEFAULT_ROUNDS,
  buildCues,
  buildPhases,
  formatDurationShort,
  formatIntervalSummary,
  intervalTotalSec,
  normalizeMinSec,
  phaseAt,
} from './interval'

describe('interval engine', () => {
  it('computes total duration without trailing rest after the final round', () => {
    // 10s prep + 5 * 180s work + 4 * 60s rest = 1150s
    expect(intervalTotalSec(DEFAULT_ROUNDS)).toBe(1150)
    // 4 * 1500s focus + 3 * 300s break = 6900s (115 min)
    expect(intervalTotalSec(DEFAULT_POMODORO)).toBe(6900)
  })

  it('resolves prep, work, and rest phases accurately over elapsed time', () => {
    const cfg = { workSec: 60, restSec: 30, rounds: 2, prepSec: 10, warnSec: 10 }
    const phases = buildPhases(cfg)
    expect(phases.map((p) => p.kind)).toEqual(['prep', 'work', 'rest', 'work'])

    // In prep at 4s
    const p0 = phaseAt('rounds', cfg, 4_000)
    expect(p0.kind).toBe('prep')
    expect(p0.phaseLeftMs).toBe(6_000)
    expect(p0.nextPhaseStartMs).toBe(10_000)

    // In round 1 at 25s (15s into round 1)
    const p1 = phaseAt('rounds', cfg, 25_000)
    expect(p1.kind).toBe('work')
    expect(p1.round).toBe(1)
    expect(p1.label).toBe('Round 1 / 2')
    expect(p1.phaseLeftMs).toBe(45_000)
    expect(p1.nextPhaseStartMs).toBe(70_000)

    // In rest at 80s (10s into rest)
    const p2 = phaseAt('rounds', cfg, 80_000)
    expect(p2.kind).toBe('rest')
    expect(p2.label).toBe('Rest')
    expect(p2.phaseLeftMs).toBe(20_000)
    expect(p2.nextPhaseStartMs).toBe(100_000)

    // In final round at 120s
    const p3 = phaseAt('rounds', cfg, 120_000)
    expect(p3.kind).toBe('work')
    expect(p3.round).toBe(2)
    expect(p3.nextPhaseStartMs).toBeNull()
  })

  it('builds distinct audio cues for rounds (countdown, bell_start, clapper, bell_rest, bell_end)', () => {
    const cfg = { workSec: 60, restSec: 30, rounds: 2, prepSec: 10, warnSec: 10 }
    const cues = buildCues('rounds', intervalTotalSec(cfg) * 1000, cfg)
    expect(cues.map((c) => [c.atMs / 1000, c.sound])).toEqual([
      [7, 'countdown'],
      [10, 'bell_start'],
      [60, 'clapper'],
      [70, 'bell_rest'],
      [97, 'countdown'],
      [100, 'bell_start'],
      [150, 'clapper'],
      [160, 'bell_end'],
    ])
    expect(cues.at(-1)?.isFinal).toBe(true)
  })

  it('builds distinct audio cues for pomodoro (pomo_rest, pomo_work, chime)', () => {
    const cfg = { workSec: 1500, restSec: 300, rounds: 2 }
    const cues = buildCues('pomodoro', intervalTotalSec(cfg) * 1000, cfg)
    expect(cues.map((c) => [c.atMs / 1000, c.sound])).toEqual([
      [1500, 'pomo_rest'],
      [1800, 'pomo_work'],
      [3300, 'chime'],
    ])
    expect(cues.at(-1)?.isFinal).toBe(true)
  })

  it('formats durations and normalizes minutes + seconds', () => {
    expect(formatDurationShort(45)).toBe('45s')
    expect(formatDurationShort(90)).toBe('1m 30s')
    expect(formatDurationShort(900)).toBe('15 min')
    expect(formatIntervalSummary(DEFAULT_ROUNDS)).toBe('5× 3:00 / 1:00')
    expect(formatIntervalSummary({ workSec: 40, restSec: 0, rounds: 3 })).toBe('3× 0:40')
    expect(normalizeMinSec('0', '45')).toEqual({ min: 0, sec: 45 })
    expect(normalizeMinSec('1', '90')).toEqual({ min: 2, sec: 30 })
    expect(normalizeMinSec('0', '0')).toEqual({ min: 15, sec: 0 })
  })
})
