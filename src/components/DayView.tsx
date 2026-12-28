import { useEffect, useRef } from 'react'
import { DOW, DOW_LONG, MONTHS, addDays, dayKey, formatMonthDay, parseDayKey, todayKey, weekStart } from '../lib/date'
import { instancesFor, isDaySkipped, isDone, isSkipped, progressFor } from '../lib/schedule'
import { actions, useStore } from '../store'
import { ChevronLeftIcon, ChevronRightIcon, DotsIcon, HankoSeal, PlusIcon } from './icons'
import { SyncBadge } from './SyncBadge'
import { TaskRow } from './TaskRow'

export const DayView = () => {
  const data = useStore((s) => s.data)
  const day = useStore((s) => s.day)
  const date = parseDayKey(day)
  const today = todayKey()
  const list = instancesFor(data.tasks, date)
  // skipped tasks stay out of sight; they are listed under Settings → Skipped
  const visible = list.filter(({ task }) => !isSkipped(data, task.id, day))
  const { done, total } = progressFor(data, date)
  const dayOff = isDaySkipped(data, day)
  const dayComplete = !dayOff && total > 0 && done === total
  const sealing = useStore((s) => s.sealing)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const hasUpdate = useStore((s) => !!s.update)
  const overlayOpen = useStore((s) => !!s.editing || s.settingsOpen || s.focusOpen || s.bookOpen)

  useEffect(() => {
    if (overlayOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        actions.shiftDay(-1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        actions.shiftDay(1)
      } else if (e.key === 't' || e.key === 'T') {
        actions.selectDay(todayKey())
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [overlayOpen])

  const pageFoot = (
    <div className="flex items-center justify-between gap-4 font-mono text-[12px] text-mute">
      {dayOff ? (
        <>
          <span>Day skipped.</span>
          <button className="py-2 text-ink underline decoration-marker decoration-2 underline-offset-4" onClick={() => actions.unskipDay(day)}>
            Undo
          </button>
        </>
      ) : (
        visible.length > 0 && (
          <button className="py-2 underline underline-offset-4 hover:text-ink" onClick={() => actions.skipDay(day)}>
            Skip this day
          </button>
        )
      )}
      <button
        aria-label="Open seal book"
        className="-mr-2 ml-auto grid h-11 place-items-center px-2 tracking-[0.15em] text-seal underline decoration-seal/40 underline-offset-4 select-none hover:decoration-seal"
        onClick={() => actions.openBook(true)}
      >
        日记
      </button>
    </div>
  )

  return (
    <main
      className={`relative mx-auto w-full max-w-[1160px] px-page ${
        hasUpdate ? 'pt-4 compact-land:pt-2' : 'pt-[calc(env(safe-area-inset-top)+24px)] compact-land:pt-[calc(env(safe-area-inset-top)+12px)]'
      } pb-[calc(9rem+env(safe-area-inset-bottom))] wide:grid wide:grid-cols-[clamp(228px,32vw,288px)_minmax(0,1fr)] wide:items-start wide:gap-8 wide:pb-[calc(6rem+env(safe-area-inset-bottom))] lg:grid-cols-[308px_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[340px_minmax(0,1fr)] xl:gap-14`}
      onTouchStart={(e) => {
        const t = e.touches[0]
        if (t) touch.current = { x: t.clientX, y: t.clientY }
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0]
        const start = touch.current
        if (!t || !start) return
        const dx = t.clientX - start.x
        if (Math.abs(dx) > 70 && Math.abs(t.clientY - start.y) < 45) actions.shiftDay(dx < 0 ? 1 : -1)
      }}
    >
      {/* Notebook ribbon bookmark marking today's page */}
      {day === today && !hasUpdate && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-[env(safe-area-inset-top)] right-[calc(max(var(--page-pad),env(safe-area-inset-right))+40px)] z-10 h-6 w-3 bg-seal [clip-path:polygon(0_0,100%_0,100%_100%,50%_72%,0_100%)] compact-land:h-4"
        />
      )}

      <div className="wide:sticky wide:top-[calc(env(safe-area-inset-top)+24px)] compact-land:top-[calc(env(safe-area-inset-top)+12px)]">
        <header>
          <div className="flex h-10 compact-land:h-8 items-center justify-between font-mono text-[12px] text-mute">
            <div className="flex items-center gap-3">
              <span>{formatMonthDay(date)}</span>
              {day !== today && (
                <button className="text-ink underline decoration-seal underline-offset-4" onClick={() => actions.selectDay(today)}>
                  Today
                </button>
              )}
              <SyncBadge />
            </div>
            <button aria-label="Settings" className="-mr-2 grid size-10 compact-land:size-8 place-items-center hover:text-ink" onClick={() => actions.openSettings(true)}>
              <DotsIcon className="size-5" />
            </button>
          </div>
          <div className="flex items-end justify-between gap-4">
            <h1 className="font-serif text-[clamp(40px,11.5vw,60px)] leading-[0.98] tracking-[-0.02em] wide:text-[clamp(30px,3.8vw,50px)] compact-land:text-[28px]">
              {DOW_LONG[date.getDay()]}
            </h1>
            <p className="tabular flex items-center gap-2 pb-2 compact-land:pb-1 font-mono text-[13px] whitespace-nowrap text-mute" aria-label={dayOff ? 'Day skipped' : `${done} of ${total} done`}>
              {dayComplete && <HankoSeal className={`h-4 w-3.5 text-seal -rotate-6 ${sealing === day ? 'animate-stamp' : ''}`} />}
              {sealing === day && <span role="status" className="sr-only">Day complete</span>}
              {dayOff ? 'day off' : (
                <>
                  <span className="text-ink">{done}</span> / {total}
                </>
              )}
            </p>
          </div>
          <div className="mt-4 compact-land:mt-2 h-px bg-rule">
            <div className="h-px bg-ink transition-[width] duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
        </header>

        <WeekStrip selected={date} />

        <button
          onClick={() => actions.openEditor('new')}
          className="mt-5 compact-land:mt-3 hidden h-11 compact-land:h-9 w-full items-center justify-center gap-2 bg-ink text-[14px] font-medium text-paper transition-opacity hover:opacity-90 active:scale-[0.99] wide:flex"
        >
          <PlusIcon className="size-4" />
          New task
        </button>

        <div className="mt-4 compact-land:mt-2 hidden wide:block">{pageFoot}</div>
      </div>

      {/* the page: ruled lines with a red margin rule; times sit in the margin */}
      <div className="min-w-0">
        <section className="relative mt-2 border-t border-transparent before:absolute before:inset-y-0 before:left-[60px] before:w-px before:bg-margin wide:mt-0 wide:border-rule lg:before:left-[72px]">
          {visible.length ? (
            visible.map(({ task, rule }) => (
              <TaskRow key={task.id} task={task} rule={rule} dateKey={day} done={isDone(data, task.id, day)} />
            ))
          ) : list.length ? (
            <div className="border-b border-rule py-14 compact-land:py-10 pl-[76px] text-mute lg:pl-[92px]">
              <p className="font-serif text-2xl text-ink">{dayOff ? 'Day off.' : 'Nothing left here.'}</p>
              <p className="mt-2 text-[15px]">{dayOff ? 'Nothing on this day counts or reminds.' : 'Everything on this day was skipped or moved.'}</p>
            </div>
          ) : (
            <div className="border-b border-rule py-14 compact-land:py-10 pl-[76px] text-mute lg:pl-[92px]">
              <p className="font-serif text-2xl text-ink">A blank page.</p>
              <button className="mt-2 text-[15px] underline decoration-margin underline-offset-4 hover:text-ink" onClick={() => actions.openEditor('new')}>
                Write a task
              </button>
            </div>
          )}
        </section>

        <div className="mt-6 wide:hidden">{pageFoot}</div>
      </div>
    </main>
  )
}

const formatWeekLabel = (start: Date) => {
  const end = addDays(start, 6)
  const m1 = MONTHS[start.getMonth()]!.slice(0, 3)
  const m2 = MONTHS[end.getMonth()]!.slice(0, 3)
  return start.getMonth() === end.getMonth()
    ? `${m1} ${start.getDate()}–${end.getDate()}`
    : `${m1} ${start.getDate()}–${m2} ${end.getDate()}`
}

const WeekStrip = ({ selected }: { selected: Date }) => {
  const data = useStore((s) => s.data)
  const start = weekStart(selected)
  const selectedKey = dayKey(selected)
  const today = todayKey()
  return (
    <nav aria-label="Week" className="mt-5 compact-land:mt-2.5">
      <div className="mb-1.5 hidden items-center justify-between font-mono text-[11px] text-mute wide:flex">
        <span>{formatWeekLabel(start)}</span>
        <div className="flex items-center">
          <button
            aria-label="Previous week"
            onClick={() => actions.shiftDay(-7)}
            className="grid size-7 place-items-center hover:bg-wash hover:text-ink"
          >
            <ChevronLeftIcon className="size-3.5" />
          </button>
          <button
            aria-label="Next week"
            onClick={() => actions.shiftDay(7)}
            className="grid size-7 place-items-center hover:bg-wash hover:text-ink"
          >
            <ChevronRightIcon className="size-3.5" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 border-y border-rule">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(start, i)
          const key = dayKey(d)
          const { done, total } = progressFor(data, d)
          const sel = key === selectedKey
          const complete = total > 0 && done === total
          const off = isDaySkipped(data, key)
          return (
            <button
              key={key}
              aria-current={sel ? 'date' : undefined}
              onClick={() => actions.selectDay(key)}
              className={`relative flex flex-col items-center gap-1 py-2.5 compact-land:gap-0.5 compact-land:py-1.5 transition-colors ${sel ? 'bg-ink text-paper' : 'hover:bg-wash'}`}
            >
              <small className={`font-mono text-[11px] wide:text-[10px] lg:text-[11px] ${sel ? 'opacity-60' : 'text-mute'}`}>{DOW[d.getDay()]}</small>
              <b className={`tabular text-[17px] wide:text-[15px] lg:text-[17px] compact-land:text-[14px] font-medium ${!sel && key === today ? 'underline decoration-seal decoration-2 underline-offset-4' : ''}`}>
                {d.getDate()}
              </b>
              <i
                className={`block ${off ? 'h-px w-2.5 bg-mute' : 'size-1'} ${
                  off ? '' : complete ? (sel ? 'bg-paper' : 'bg-ink') : total && done ? 'bg-mute' : 'bg-transparent'
                }`}
              />
            </button>
          )
        })}
      </div>
    </nav>
  )
}
