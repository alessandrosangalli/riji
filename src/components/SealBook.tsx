import { useEffect, useState } from 'react'
import { addDays, dayKey, DOW_LONG, formatMonthDay, MONTHS, parseDayKey, todayKey, WEEK_ORDER, DOW, weekStart } from '../lib/date'
import { progressFor } from '../lib/schedule'
import type { AppData } from '../lib/schema'
import { dayState, monthSealKey, sealsOf, weekSealKey, type DayState } from '../lib/seals'
import { actions, useStore } from '../store'
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, HankoSeal, MonthSeal, WeekSeal } from './icons'

const monthOf = (key: string) => key.slice(0, 7)

/** Each stamp lands a little differently, always the same way for the same day. */
const hand = (d: Date) => {
  const j = (d.getDate() * 37 + d.getMonth() * 11) % 13
  return { rotate: `${j - 9}deg`, opacity: 0.82 + (j % 4) * 0.06 }
}

const describe = (data: AppData, key: string, state: DayState) => {
  const { done, total } = progressFor(data, parseDayKey(key))
  if (state === 'sealed') return 'Sealed. Everything done.'
  if (state === 'off') return 'Day off.'
  if (state === 'empty') return 'No tasks.'
  if (state === 'future') return 'Still to come.'
  if (state === 'open' && !Object.keys(data.done).some((k) => k <= key)) return 'Before the first page.'
  return `${state === 'today' ? 'Today. ' : 'Not sealed. '}${done} of ${total} done.`
}

/** The seal book: a month of stamps, with the week's seal in the margin. */
export const SealBook = () => {
  const open = useStore((s) => s.bookOpen)
  return open ? <Book /> : null
}

const Book = () => {
  const data = useStore((s) => s.data)
  const today = todayKey()
  const [selected, setSelected] = useState(() => {
    const day = useStore.getState().day
    return day > today ? today : day
  })
  const [month, setMonth] = useState(() => monthOf(selected))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && actions.openBook(false)
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [])

  const seals = sealsOf(data, today)
  const first = parseDayKey(`${month}-01`)
  const days = Object.keys(seals).filter((k) => /^\d/.test(k))
  const count = days.filter((k) => monthOf(k) === month).length
  const earliest = [monthOf(today), ...days.map(monthOf), ...Object.keys(data.done).map(monthOf)].sort()[0]!
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  const weeks: Date[] = []
  for (let d = weekStart(first); d <= last; d = addDays(d, 7)) weeks.push(d)

  const turn = (n: number) => {
    const next = monthOf(dayKey(new Date(first.getFullYear(), first.getMonth() + n, 1)))
    setMonth(next)
    setSelected(next === monthOf(today) ? today : `${next}-01`)
  }
  const sel = parseDayKey(selected)
  const cols = 'grid grid-cols-[repeat(7,minmax(0,1fr))_44px]'
  const nav = 'grid size-11 place-items-center hover:bg-wash disabled:pointer-events-none disabled:opacity-25'

  return (
    <div
      role="dialog"
      aria-modal
      aria-label="Seal book"
      className="fixed inset-0 z-10 overflow-y-auto bg-paper px-page pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+20px)]"
    >
      <div className="mx-auto flex min-h-full w-full max-w-[520px] flex-col">
        <div className="flex h-11 shrink-0 items-center justify-between font-mono text-[12px] text-mute">
          <span>{first.getFullYear()}</span>
          <button autoFocus aria-label="Close seal book" className="-mr-3 grid size-11 place-items-center hover:text-ink" onClick={() => actions.openBook(false)}>
            <CloseIcon className="size-5" />
          </button>
        </div>
        <div className="flex items-end justify-between">
          <h2 className="flex items-center gap-3 font-serif text-[clamp(36px,11vw,46px)] leading-none tracking-[-0.02em]">
            {MONTHS[first.getMonth()]}
            {seals[monthSealKey(first)] && <MonthSeal role="img" aria-hidden={false} aria-label="Whole month sealed" className="size-9 -rotate-6 text-seal" />}
          </h2>
          <div className="-mr-3 flex">
            <button aria-label="Previous month" className={nav} disabled={month <= earliest} onClick={() => turn(-1)}>
              <ChevronLeftIcon className="size-4" />
            </button>
            <button aria-label="Next month" className={nav} disabled={month >= monthOf(today)} onClick={() => turn(1)}>
              <ChevronRightIcon className="size-4" />
            </button>
          </div>
        </div>
        <p className="mt-3 text-[15px] text-mute">
          <span className="tabular text-ink">{count}</span> {count === 1 ? 'day' : 'days'} sealed
        </p>

        <div aria-hidden className={`${cols} mt-6 border-b border-rule pb-2 text-center font-mono text-[12px] text-mute`}>
          {WEEK_ORDER.map((d) => (
            <span key={d}>{DOW[d][0]}</span>
          ))}
        </div>
        {weeks.map((start) => (
          <div key={dayKey(start)} className={`${cols} h-[74px] border-b border-rule`}>
            {Array.from({ length: 7 }, (_, i) => {
              const d = addDays(start, i)
              const key = dayKey(d)
              const state = dayState(data, seals, key, today)
              const inMonth = monthOf(key) === month
              return (
                <button
                  key={key}
                  aria-label={`${formatMonthDay(d)}. ${describe(data, key, state)}`}
                  aria-pressed={key === selected}
                  onClick={() => setSelected(key)}
                  className={`flex flex-col items-center gap-1.5 pt-2 ${key === selected ? 'bg-wash' : ''}`}
                >
                  <span
                    className={`tabular border-b-2 font-mono text-[12px] leading-[14px] ${key === today ? 'border-seal' : 'border-transparent'} ${
                      !inMonth || state === 'future' ? 'text-mute' : ''
                    }`}
                  >
                    {d.getDate()}
                  </span>
                  {state === 'sealed' && (
                    <span className={inMonth ? '' : 'opacity-40'}>
                      <HankoSeal className="h-[29px] w-[26px] text-seal" style={hand(d)} />
                    </span>
                  )}
                  {state === 'off' && <i className="mt-3.5 h-px w-2.5 bg-mute" />}
                </button>
              )
            })}
            <div className="grid place-items-center border-l border-margin">
              {seals[weekSealKey(start)] && <WeekSeal role="img" aria-hidden={false} aria-label="Whole week sealed" className="h-[32px] w-[28px] rotate-[5deg] text-seal" />}
            </div>
          </div>
        ))}

        <div className="mt-auto pt-6">
          <div className="flex items-center justify-between gap-4 border-t border-ink pt-4">
            <div aria-live="polite">
              <p className="font-serif text-[24px] leading-tight">
                {DOW_LONG[sel.getDay()]} {sel.getDate()}
              </p>
              <p className="mt-1 text-[15px] text-mute">{describe(data, selected, dayState(data, seals, selected, today))}</p>
            </div>
            <button
              className="h-11 shrink-0 text-[15px] underline decoration-seal underline-offset-[5px]"
              onClick={() => {
                actions.selectDay(selected)
                actions.openBook(false)
              }}
            >
              Open day
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
