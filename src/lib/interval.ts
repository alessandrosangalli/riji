import type { IntervalConfig, Run } from './schema'

export type IntervalKind = 'rounds' | 'pomodoro'
export type TimerKind = 'timer' | IntervalKind
export type PhaseKind = 'prep' | 'work' | 'rest'

export type SoundId =
  | 'chime'
  | 'bell_start'
  | 'bell_rest'
  | 'bell_end'
  | 'clapper'
  | 'countdown'
  | 'pomo_rest'
  | 'pomo_work'

export type PhaseSegment = {
  kind: PhaseKind
  round: number
  rounds: number
  startMs: number
  endMs: number
  durationMs: number
}

export type PhaseState = {
  kind: PhaseKind
  round: number
  rounds: number
  phaseLeftMs: number
  phaseTotalMs: number
  phaseElapsedMs: number
  nextPhaseStartMs: number | null
  label: string
  shortLabel: string
}

export type TimerCue = {
  /** ms from the start of the run */
  atMs: number
  sound: SoundId
  body: string
  isFinal?: boolean
}

export type IntervalPreset = {
  label: string
  config: IntervalConfig
}

export const DEFAULT_ROUNDS: IntervalConfig = {
  workSec: 180,
  restSec: 60,
  rounds: 5,
  prepSec: 10,
  warnSec: 10,
}

export const DEFAULT_POMODORO: IntervalConfig = {
  workSec: 1500,
  restSec: 300,
  rounds: 4,
}

export const ROUNDS_PRESETS: IntervalPreset[] = [
  { label: 'Boxing 3m/1m', config: { workSec: 180, restSec: 60, rounds: 5, prepSec: 10, warnSec: 10 } },
  { label: 'MMA 5m/1m', config: { workSec: 300, restSec: 60, rounds: 3, prepSec: 10, warnSec: 10 } },
  { label: 'HIIT 40s/20s', config: { workSec: 40, restSec: 20, rounds: 8, prepSec: 10, warnSec: 10 } },
]

export const POMODORO_PRESETS: IntervalPreset[] = [
  { label: '25 / 5 × 4', config: { workSec: 1500, restSec: 300, rounds: 4 } },
  { label: '50 / 10 × 2', config: { workSec: 3000, restSec: 600, rounds: 2 } },
  { label: '15 / 3 × 4', config: { workSec: 900, restSec: 180, rounds: 4 } },
]

export const defaultIntervalFor = (kind: IntervalKind): IntervalConfig =>
  kind === 'rounds' ? { ...DEFAULT_ROUNDS } : { ...DEFAULT_POMODORO }

export const presetsFor = (kind: IntervalKind): IntervalPreset[] =>
  kind === 'rounds' ? ROUNDS_PRESETS : POMODORO_PRESETS

/** Total duration of an interval session in seconds (no rest after the final round). */
export const intervalTotalSec = (cfg: IntervalConfig): number => {
  const prep = cfg.prepSec ?? 0
  return prep + cfg.rounds * cfg.workSec + Math.max(0, cfg.rounds - 1) * cfg.restSec
}

export const intervalTotalMs = (cfg: IntervalConfig): number => intervalTotalSec(cfg) * 1000

/** Rounded-up minutes for schedule/weekFit display. */
export const intervalTotalMin = (cfg: IntervalConfig): number =>
  Math.max(1, Math.min(1440, Math.ceil(intervalTotalSec(cfg) / 60)))

/** Builds the deterministic sequence of prep / work / rest segments for an interval config. */
export const buildPhases = (cfg: IntervalConfig): PhaseSegment[] => {
  const phases: PhaseSegment[] = []
  let cursor = 0
  const prepMs = (cfg.prepSec ?? 0) * 1000
  const workMs = cfg.workSec * 1000
  const restMs = cfg.restSec * 1000

  if (prepMs > 0) {
    phases.push({ kind: 'prep', round: 1, rounds: cfg.rounds, startMs: 0, endMs: prepMs, durationMs: prepMs })
    cursor = prepMs
  }

  for (let r = 1; r <= cfg.rounds; r++) {
    phases.push({ kind: 'work', round: r, rounds: cfg.rounds, startMs: cursor, endMs: cursor + workMs, durationMs: workMs })
    cursor += workMs
    if (r < cfg.rounds && restMs > 0) {
      phases.push({ kind: 'rest', round: r, rounds: cfg.rounds, startMs: cursor, endMs: cursor + restMs, durationMs: restMs })
      cursor += restMs
    }
  }
  return phases
}

/** Resolves the active phase at `elapsedMs` from the start of the session. */
export const phaseAt = (kind: IntervalKind, cfg: IntervalConfig, elapsedMs: number): PhaseState => {
  const phases = buildPhases(cfg)
  const total = phases.at(-1)?.endMs ?? 0
  const clamped = Math.max(0, Math.min(total, elapsedMs))
  let idx = phases.findIndex((p) => clamped < p.endMs)
  if (idx === -1) idx = phases.length - 1
  const seg = phases[idx]!
  const next = phases[idx + 1] ?? null
  const phaseElapsedMs = Math.max(0, Math.min(seg.durationMs, clamped - seg.startMs))
  const phaseLeftMs = Math.max(0, seg.endMs - clamped)

  let label: string
  let shortLabel: string
  if (seg.kind === 'prep') {
    label = 'Get ready'
    shortLabel = 'PREP'
  } else if (seg.kind === 'work') {
    label = kind === 'rounds' ? `Round ${seg.round} / ${seg.rounds}` : `Focus ${seg.round} / ${seg.rounds}`
    shortLabel = kind === 'rounds' ? `R${seg.round}/${seg.rounds}` : `P${seg.round}/${seg.rounds}`
  } else {
    label = kind === 'rounds' ? 'Rest' : 'Break'
    shortLabel = kind === 'rounds' ? 'REST' : 'BREAK'
  }

  return {
    kind: seg.kind,
    round: seg.round,
    rounds: seg.rounds,
    phaseLeftMs,
    phaseTotalMs: seg.durationMs,
    phaseElapsedMs,
    nextPhaseStartMs: next ? next.startMs : null,
    label,
    shortLabel,
  }
}

/** Builds every audio/notification cue for a run, ordered by `atMs` from the start of the run. */
export const buildCues = (kind: TimerKind, totalMs: number, cfg?: IntervalConfig): TimerCue[] => {
  if (kind === 'timer' || !cfg) {
    return [{ atMs: totalMs, sound: 'chime', body: 'Done. Time is up.', isFinal: true }]
  }

  const phases = buildPhases(cfg)
  const cues: TimerCue[] = []
  const warnMs = kind === 'rounds' ? (cfg.warnSec ?? 0) * 1000 : 0

  for (const seg of phases) {
    if (seg.kind === 'prep') {
      if (seg.durationMs >= 3000) {
        cues.push({ atMs: seg.endMs - 3000, sound: 'countdown', body: 'Round 1 starting…' })
      }
      continue
    }

    if (seg.kind === 'work') {
      if (seg.startMs > 0) {
        if (kind === 'rounds') {
          const body = seg.round === seg.rounds ? 'Final round' : `Round ${seg.round} of ${seg.rounds}`
          cues.push({ atMs: seg.startMs, sound: 'bell_start', body })
        } else {
          cues.push({ atMs: seg.startMs, sound: 'pomo_work', body: `Focus ${seg.round} of ${seg.rounds}` })
        }
      }
      if (warnMs > 0 && seg.durationMs > warnMs) {
        cues.push({
          atMs: seg.endMs - warnMs,
          sound: 'clapper',
          body: `${cfg.warnSec}s left — Round ${seg.round}`,
        })
      }
      continue
    }

    // rest phase
    if (kind === 'rounds') {
      cues.push({ atMs: seg.startMs, sound: 'bell_rest', body: `Rest — Round ${seg.round} done` })
      if (seg.durationMs >= 5000) {
        cues.push({ atMs: seg.endMs - 3000, sound: 'countdown', body: `Round ${seg.round + 1} next…` })
      }
    } else {
      cues.push({ atMs: seg.startMs, sound: 'pomo_rest', body: `Break — Focus ${seg.round} done` })
    }
  }

  const endMs = phases.at(-1)?.endMs ?? totalMs
  cues.push({
    atMs: endMs,
    sound: kind === 'rounds' ? 'bell_end' : 'chime',
    body: kind === 'rounds' ? 'Done. All rounds complete.' : 'Done. All pomodoros complete.',
    isFinal: true,
  })

  return cues.sort((a, b) => a.atMs - b.atMs)
}

/** Returns the active phase for a Run if it is an interval run, otherwise null. */
export const runPhase = (run: Run, leftMs: number): PhaseState | null => {
  if (!run.interval || (run.kind !== 'rounds' && run.kind !== 'pomodoro')) return null
  const elapsedMs = Math.max(0, run.total - leftMs)
  return phaseAt(run.kind, run.interval, elapsedMs)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Formats seconds as `m:ss` (e.g. `3:00`, `0:40`, `25:00`). */
export const formatClock = (totalSec: number): string => {
  const s = Math.max(0, Math.round(totalSec))
  const m = Math.floor(s / 60)
  return `${m}:${pad(s % 60)}`
}

/** Compact human duration: `45s`, `1m 30s`, `15 min`. */
export const formatDurationShort = (totalSec: number): string => {
  const s = Math.max(0, Math.round(totalSec))
  const m = Math.floor(s / 60)
  const r = s % 60
  if (m === 0) return `${r}s`
  if (r === 0) return `${m} min`
  return `${m}m ${r}s`
}

/** Short summary shown under a task title: `5× 3:00 / 1:00` or `4× 25:00 / 5:00`. */
export const formatIntervalSummary = (cfg: IntervalConfig): string =>
  cfg.restSec > 0
    ? `${cfg.rounds}× ${formatClock(cfg.workSec)} / ${formatClock(cfg.restSec)}`
    : `${cfg.rounds}× ${formatClock(cfg.workSec)}`

/** Clamps a minutes + seconds pair into normalized `{ min, sec }` with total >= 1s and <= 1440m. */
export const normalizeMinSec = (rawMin: string | number, rawSec: string | number): { min: number; sec: number } => {
  const m = Math.max(0, Math.floor(Number(rawMin) || 0))
  const s = Math.max(0, Math.floor(Number(rawSec) || 0))
  let total = m * 60 + s
  if (!Number.isFinite(total) || total <= 0) return { min: 15, sec: 0 }
  total = Math.min(1440 * 60, total)
  return { min: Math.floor(total / 60), sec: total % 60 }
}

/** Parses minutes + seconds inputs into seconds within [minSec, maxSec]. */
export const clampSec = (rawMin: string | number, rawSec: string | number, minSec: number, maxSec: number, fallback: number): number => {
  const m = Math.max(0, Math.floor(Number(rawMin) || 0))
  const s = Math.max(0, Math.floor(Number(rawSec) || 0))
  const total = m * 60 + s
  if (!Number.isFinite(total)) return fallback
  if (total < minSec) return minSec
  return Math.min(maxSec, total)
}
