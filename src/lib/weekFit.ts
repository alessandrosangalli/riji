import { DOW, WEEK_ORDER, addDays, dayKey, parseDayKey, todayKey, weekStart } from './date'
import { isSkipped, ruleFor } from './schedule'
import { isDateRule, type AppData, type Task } from './schema'

export const DEFAULT_DURATION_MIN = 15

export type DraftSlot = {
  days: number[]
  time: string
  min: string | number
  sec?: string | number
}

export type WeekFitDraft = {
  id: string | null
  title: string
  once: boolean
  slots: DraftSlot[]
  one: { date: string; time: string; min: string | number; sec?: string | number }
}

export type FitBlock = {
  task?: Task
  start: number
  end: number
}

export type Conflict = {
  dow: number
  dateKey?: string
  dayLabel: string
  start: number
  end: number
  task: Task
}

export type ConflictGroup = {
  task: Task
  start: number
  end: number
  days: string[]
}

export type WeekFitColumn = {
  dow: number
  label: string
  date?: Date
  dateKey?: string
  existing: FitBlock[]
  draft: FitBlock[]
  conflicts: Conflict[]
}

export type WeekFitResult = {
  columns: WeekFitColumn[]
  conflicts: Conflict[]
  conflictGroups: ConflictGroup[]
  hasTimedDraft: boolean
  startHour: number
  endHour: number
  isOnce: boolean
  weekDates?: Date[]
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const HH_MM = /^(\d{2}):(\d{2})$/

/** Parses "HH:MM" into minutes since midnight [0, 1439], or null if untimed/invalid. */
export const parseTimeMin = (time: string): number | null => {
  const m = HH_MM.exec(time)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h < 0 || h > 23 || min < 0 || min > 59) return null
  return h * 60 + min
}

/** Formats minutes since midnight [0, 1440] as "HH:MM". */
export const formatTimeMin = (total: number): string => {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(total)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Normalizes a duration input to [1, 1440] minutes, defaulting to 15 minutes. */
export const clampDuration = (raw: string | number, rawSec?: string | number): number => {
  const m = Math.max(0, Math.floor(Number(raw) || 0))
  const s = Math.max(0, Math.floor(Number(rawSec) || 0))
  const totalSec = m * 60 + s
  if (!Number.isFinite(totalSec) || totalSec <= 0) return DEFAULT_DURATION_MIN
  return Math.min(1440, Math.max(1, Math.ceil(totalSec / 60)))
}

/**
 * Computes the 7-day weekly fit preview and any time overlaps for a task draft
 * against the existing schedule in `data`.
 *
 * - Excludes the task being edited (`draft.id`) so it never conflicts with itself.
 * - Untimed tasks (`time === ''`) are ignored on both sides.
 * - For `once` (one-day) drafts, resolves the exact Mon–Sun week of `draft.one.date`,
 *   including one-off tasks and respecting skipped days/tasks.
 */
export const computeWeekFit = (data: AppData, draft: WeekFitDraft): WeekFitResult => {
  const isOnce = draft.once
  let weekDates: Date[] | undefined
  if (isOnce) {
    const anchor = ISO_DATE.test(draft.one.date) ? parseDayKey(draft.one.date) : parseDayKey(todayKey())
    const start = weekStart(anchor)
    weekDates = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  }

  const columns: WeekFitColumn[] = WEEK_ORDER.map((dow, i) => {
    const date = weekDates?.[i]
    return {
      dow,
      label: DOW[dow],
      ...(date ? { date, dateKey: dayKey(date) } : {}),
      existing: [],
      draft: [],
      conflicts: [],
    }
  })

  // Existing tasks
  for (const task of data.tasks) {
    if (draft.id && task.id === draft.id) continue
    if (!isOnce && task.untilDone && task.completedOn) continue

    for (const col of columns) {
      const rule =
        isOnce && col.date && col.dateKey
          ? isSkipped(data, task.id, col.dateKey)
            ? undefined
            : ruleFor(task, col.date)
          : task.rules.find((r) => !isDateRule(r) && r.days.includes(col.dow))

      if (!rule || !rule.time) continue
      const start = parseTimeMin(rule.time)
      if (start === null) continue
      const end = Math.min(24 * 60, start + clampDuration(rule.min, rule.sec))
      if (end <= start) continue
      col.existing.push({ task, start, end })
    }
  }

  // Draft blocks
  let hasTimedDraft = false
  if (isOnce) {
    const start = parseTimeMin(draft.one.time)
    if (start !== null && ISO_DATE.test(draft.one.date)) {
      const end = Math.min(24 * 60, start + clampDuration(draft.one.min, draft.one.sec))
      const col = columns.find((c) => c.dateKey === draft.one.date)
      if (col && end > start) {
        hasTimedDraft = true
        col.draft.push({ start, end })
      }
    }
  } else {
    for (const slot of draft.slots) {
      const start = parseTimeMin(slot.time)
      if (start === null || !slot.days.length) continue
      const end = Math.min(24 * 60, start + clampDuration(slot.min, slot.sec))
      if (end <= start) continue
      for (const dow of slot.days) {
        const col = columns.find((c) => c.dow === dow)
        if (col) {
          hasTimedDraft = true
          col.draft.push({ start, end })
        }
      }
    }
  }

  // Detect overlaps (touching endpoints [a, b) and [b, c) do not overlap)
  const conflicts: Conflict[] = []
  for (const col of columns) {
    const dayLabel = col.date ? `${col.label} ${col.date.getDate()}` : col.label
    for (const d of col.draft) {
      for (const ex of col.existing) {
        const ovStart = Math.max(d.start, ex.start)
        const ovEnd = Math.min(d.end, ex.end)
        if (ovStart < ovEnd && ex.task) {
          const conflict: Conflict = {
            dow: col.dow,
            ...(col.dateKey ? { dateKey: col.dateKey } : {}),
            dayLabel,
            start: ovStart,
            end: ovEnd,
            task: ex.task,
          }
          col.conflicts.push(conflict)
          conflicts.push(conflict)
        }
      }
    }
  }

  // Group identical task + overlap time range across days for a compact summary
  const groupMap = new Map<string, ConflictGroup>()
  for (const c of conflicts) {
    const key = `${c.task.id}|${c.start}|${c.end}`
    let g = groupMap.get(key)
    if (!g) {
      g = { task: c.task, start: c.start, end: c.end, days: [] }
      groupMap.set(key, g)
    }
    if (!g.days.includes(c.dayLabel)) g.days.push(c.dayLabel)
  }

  // Auto-zoom vertical hour range to active hours (+1h padding on both ends)
  let minM = 24 * 60
  let maxM = 0
  for (const col of columns) {
    for (const b of col.existing) {
      minM = Math.min(minM, b.start)
      maxM = Math.max(maxM, b.end)
    }
    for (const b of col.draft) {
      minM = Math.min(minM, b.start)
      maxM = Math.max(maxM, b.end)
    }
  }

  let startHour: number
  let endHour: number
  if (minM >= maxM) {
    startHour = 8
    endHour = 20
  } else {
    startHour = Math.max(0, Math.floor(minM / 60) - 1)
    endHour = Math.min(24, Math.ceil(maxM / 60) + 1)
    if (endHour - startHour < 2) {
      endHour = Math.min(24, startHour + 2)
      startHour = Math.max(0, endHour - 2)
    }
  }

  return {
    columns,
    conflicts,
    conflictGroups: [...groupMap.values()],
    hasTimedDraft,
    startHour,
    endHour,
    isOnce,
    ...(weekDates ? { weekDates } : {}),
  }
}
