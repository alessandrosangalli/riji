/**
 * The seal book: which days, weeks and months were completed.
 *
 * Seals are stored rather than recomputed, because tasks have no start date: adding, editing
 * or deleting one today would otherwise rewrite every past day. Keys in `data.seals`:
 *   YYYY-MM-DD   a day with everything done
 *   wYYYY-MM-DD  a week (its Monday) without an open day
 *   mYYYY-MM     a month without an open day
 */
import { addDays, dayKey, parseDayKey, todayKey, weekStart } from './date'
import { isDaySkipped, progressFor } from './schedule'
import type { AppData } from './schema'

export type Seals = Record<string, 1>
export type DayState = 'sealed' | 'off' | 'empty' | 'today' | 'future' | 'open'

/** Fewest sealed days that make a week or month worth a seal of its own. */
const MIN_WEEK = 3
const MIN_MONTH = 10

export const weekSealKey = (d: Date) => `w${dayKey(weekStart(d))}`
export const monthSealKey = (d: Date) => `m${dayKey(d).slice(0, 7)}`

export const isDayComplete = (data: AppData, key: string) => {
  if (isDaySkipped(data, key)) return false
  const { done, total } = progressFor(data, parseDayKey(key))
  return total > 0 && done === total
}

export const dayState = (data: AppData, seals: Seals, key: string, today: string): DayState => {
  if (seals[key]) return 'sealed'
  if (isDaySkipped(data, key)) return 'off'
  if (progressFor(data, parseDayKey(key)).total === 0) return key > today ? 'future' : 'empty'
  return key === today ? 'today' : key > today ? 'future' : 'open'
}

const isDayKey = (key: string) => /^\d/.test(key)

/** Adds the seals of finished weeks and months. A period only counts from its last day on. */
const settle = (data: AppData, seals: Seals, today: string): Seals => {
  const next = { ...seals }
  const seen = new Set<string>()
  const check = (sealKey: string, first: Date, length: number, min: number) => {
    if (seen.has(sealKey)) return
    seen.add(sealKey)
    if (next[sealKey] || dayKey(addDays(first, length - 1)) > today) return
    let sealed = 0
    for (let i = 0; i < length; i++) {
      const state = dayState(data, seals, dayKey(addDays(first, i)), today)
      if (state === 'sealed') sealed++
      else if (state !== 'off' && state !== 'empty') return
    }
    if (sealed >= min) next[sealKey] = 1
  }
  for (const key of Object.keys(seals).filter(isDayKey)) {
    const d = parseDayKey(key)
    check(weekSealKey(d), weekStart(d), 7, MIN_WEEK)
    check(monthSealKey(d), new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), MIN_MONTH)
  }
  return next
}

/** Every seal earned so far. Data from before the book existed is rebuilt from today's tasks. */
export const sealsOf = (data: AppData, today = todayKey()): Seals => {
  const days =
    data.seals ??
    Object.fromEntries(Object.keys(data.done).filter((k) => isDayComplete(data, k)).map((k) => [k, 1 as const]))
  return settle(data, days, today)
}

/**
 * Carries the seals across a change. A day is sealed when checking off or skipping completes it,
 * and unsealed (with its week and month) only when that is undone. Changing tasks never touches it.
 */
export const withSeals = (before: AppData, after: AppData, today = todayKey()): AppData => {
  const seals = sealsOf(before, today)
  const keys = new Set([before.done, after.done, before.skipped ?? {}, after.skipped ?? {}].flatMap(Object.keys))
  for (const key of keys) {
    if (before.done[key] === after.done[key] && before.skipped?.[key] === after.skipped?.[key]) continue
    if (isDayComplete(after, key)) seals[key] = 1
    else if (isDayComplete(before, key) && progressFor(after, parseDayKey(key)).total > 0) {
      const d = parseDayKey(key)
      delete seals[key]
      delete seals[weekSealKey(d)]
      delete seals[monthSealKey(d)]
    }
  }
  return { ...after, seals: settle(after, seals, today) }
}
