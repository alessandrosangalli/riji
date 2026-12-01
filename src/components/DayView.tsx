import { useRef } from 'react'
import { DOW, DOW_LONG, addDays, dayKey, formatMonthDay, parseDayKey, todayKey, weekStart } from '../lib/date'
import { instancesFor, isDaySkipped, isDone, isSkipped, progressFor } from '../lib/schedule'
import { actions, useStore } from '../store'
import { DotsIcon } from './icons'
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
  const touch = useRef<{ x: number; y: number } | null>(null)
  const hasUpdate = useStore((s) => !!s.update)

  return (
    <main
      className={`mx-auto max-w-[560px] px-[max(5vw,16px)] ${hasUpdate ? 'pt-4' : 'pt-[calc(env(safe-area-inset-top)+24px)]'} pb-40`}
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
      <header>
        <div className="flex h-10 items-center justify-between font-mono text-[12px] text-mute">
          <div className="flex items-center gap-3">
            <span>{formatMonthDay(date)}</span>
            {day !== today && (
              <button className="text-ink underline decoration-margin underline-offset-4" onClick={() => actions.selectDay(today)}>
                Today
              </button>
            )}
            <SyncBadge />
          </div>
          <button aria-label="Settings" className="-mr-2 grid size-10 place-items-center hover:text-ink" onClick={() => actions.openSettings(true)}>
            <DotsIcon className="size-5" />
          </button>
        </div>
        <div className="flex items-end justify-between gap-4">
          <h1 className="font-serif text-[clamp(56px,16vw,76px)] leading-[0.9] tracking-[-0.01em]">{DOW_LONG[date.getDay()]}</h1>
          <p className="tabular pb-2 font-mono text-[13px] whitespace-nowrap text-mute" aria-label={dayOff ? 'Day skipped' : `${done} of ${total} done`}>
            {dayOff ? 'day off' : (
              <>
                <span className="text-ink">{done}</span> / {total}
              </>
            )}
          </p>
        </div>
        <div className="mt-4 h-px bg-rule">
          <div className="h-px bg-ink transition-[width] duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
      </header>

      <WeekStrip selected={date} />

      {/* the page: ruled lines with a red margin rule; times sit in the margin */}
      <section className="relative mt-2 before:absolute before:inset-y-0 before:left-[60px] before:w-px before:bg-margin">
        {visible.length ? (
          visible.map(({ task, rule }) => (
            <TaskRow key={task.id} task={task} rule={rule} dateKey={day} done={isDone(data, task.id, day)} />
          ))
        ) : list.length ? (
          <div className="border-b border-rule py-14 pl-[76px] text-mute">
            <p className="font-serif text-2xl text-ink italic">{dayOff ? 'Day off.' : 'Nothing left here.'}</p>
            <p className="mt-2 text-[15px]">{dayOff ? 'Nothing on this day counts or reminds.' : 'Everything on this day was skipped or moved.'}</p>
          </div>
        ) : (
          <div className="border-b border-rule py-14 pl-[76px] text-mute">
            <p className="font-serif text-2xl text-ink italic">A blank page.</p>
            <button className="mt-2 text-[15px] underline decoration-margin underline-offset-4 hover:text-ink" onClick={() => actions.openEditor('new')}>
              Write a task
            </button>
          </div>
        )}
      </section>

      {list.length > 0 && (
        <div className="mt-6 flex items-center justify-between gap-4 font-mono text-[12px] text-mute">
          {dayOff ? (
            <>
              <span>Day skipped.</span>
              <button className="py-2 text-ink underline decoration-marker decoration-2 underline-offset-4" onClick={() => actions.unskipDay(day)}>
                Undo
              </button>
            </>
          ) : visible.length > 0 && (
            <button className="py-2 underline underline-offset-4 hover:text-ink" onClick={() => actions.skipDay(day)}>
              Skip this day
            </button>
          )}
        </div>
      )}
    </main>
  )
}

const WeekStrip = ({ selected }: { selected: Date }) => {
  const data = useStore((s) => s.data)
  const start = weekStart(selected)
  const selectedKey = dayKey(selected)
  const today = todayKey()
  return (
    <nav aria-label="Week" className="mt-5 grid grid-cols-7 border-y border-rule">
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
            className={`relative flex flex-col items-center gap-1 py-2.5 transition-colors ${sel ? 'bg-ink text-paper' : 'hover:bg-wash'}`}
          >
            <small className={`font-mono text-[11px] ${sel ? 'opacity-60' : 'text-mute'}`}>{DOW[d.getDay()]}</small>
            <b className={`tabular text-[17px] font-medium ${!sel && key === today ? 'underline decoration-margin decoration-2 underline-offset-4' : ''}`}>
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
    </nav>
  )
}
