import { useRef } from 'react'
import { DOW, DOW_LONG, MONTHS, addDays, dayKey, parseDayKey, todayKey, weekStart } from '../lib/date'
import { instancesFor, isDone, progressFor } from '../lib/schedule'
import { actions, useStore } from '../store'
import { DotsIcon } from './icons'
import { ProgressRing } from './ProgressRing'
import { SyncBadge } from './SyncBadge'
import { TaskRow } from './TaskRow'

export const DayView = () => {
  const data = useStore((s) => s.data)
  const day = useStore((s) => s.day)
  const date = parseDayKey(day)
  const today = todayKey()
  const list = instancesFor(data.tasks, date)
  const { done, total } = progressFor(data, date)
  const touch = useRef<{ x: number; y: number } | null>(null)

  return (
    <main
      className="mx-auto max-w-[560px] px-[max(5vw,16px)] pt-[calc(env(safe-area-inset-top)+28px)] pb-40"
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
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(36px,10vw,46px)] leading-none font-extrabold tracking-[-0.03em]">
            {DOW_LONG[date.getDay()]}
          </h1>
          <div className="mt-2 flex items-center gap-2.5 text-mute">
            <span>
              {date.getDate()} de {MONTHS[date.getMonth()]}
            </span>
            {day !== today && (
              <button
                className="rounded-full bg-soft px-2.5 py-0.5 text-[13px] font-semibold text-ink"
                onClick={() => actions.selectDay(today)}
              >
                Hoje
              </button>
            )}
            <SyncBadge />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            aria-label="Ajustes"
            className="grid size-10 place-items-center rounded-full text-mute hover:bg-soft"
            onClick={() => actions.openSettings(true)}
          >
            <DotsIcon className="size-5" />
          </button>
          <ProgressRing done={done} total={total} />
        </div>
      </header>

      <WeekStrip selected={date} />

      <section className="mt-2.5">
        {list.length ? (
          list.map(({ task, rule }) => (
            <TaskRow key={task.id} task={task} rule={rule} dateKey={day} done={isDone(data, task.id, day)} />
          ))
        ) : (
          <div className="py-12 text-center text-mute">
            Nada para {DOW_LONG[date.getDay()]?.toLowerCase()}.
            <br />
            <button className="mt-3.5 border-b-2 border-acc font-semibold text-ink" onClick={() => actions.openEditor('new')}>
              Adicionar tarefa
            </button>
          </div>
        )}
      </section>
    </main>
  )
}

const WeekStrip = ({ selected }: { selected: Date }) => {
  const data = useStore((s) => s.data)
  const start = weekStart(selected)
  const selectedKey = dayKey(selected)
  const today = todayKey()
  return (
    <nav aria-label="Semana" className="mt-6 mb-2 grid grid-cols-7 gap-1">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i)
        const key = dayKey(d)
        const { done, total } = progressFor(data, d)
        const sel = key === selectedKey
        return (
          <button
            key={key}
            aria-current={sel ? 'date' : undefined}
            onClick={() => actions.selectDay(key)}
            className={`flex flex-col items-center gap-0.5 rounded-2xl pt-2 pb-2.5 transition-colors ${sel ? 'bg-ink text-bg' : ''}`}
          >
            <small className={`text-xs ${sel ? 'opacity-60' : 'text-mute'}`}>{DOW[d.getDay()]}</small>
            <b className={`tabular font-display text-[17px] font-bold ${!sel && key === today ? 'text-acc' : ''}`}>{d.getDate()}</b>
            <i className={`mt-1 block h-[3px] w-[18px] overflow-hidden rounded-full ${sel ? 'bg-bg/25' : 'bg-line'}`}>
              <em className="block h-full bg-acc" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
            </i>
          </button>
        )
      })}
    </nav>
  )
}
