import { useState, type FormEvent } from 'react'
import { DOW, WEEK_ORDER, parseDayKey } from '../lib/date'
import { isDateRule, type Task } from '../lib/schema'
import { actions, useStore } from '../store'
import { Sheet } from './Sheet'

type Slot = { days: number[]; time: string; min: string }
type Draft = {
  id: string | null
  title: string
  mode: Task['mode']
  once: boolean
  slots: Slot[]
  one: { date: string; time: string; min: string }
}

const newId = () => crypto.randomUUID().slice(0, 8)

const toDraft = (task: Task | 'new', dayKey: string): Draft => {
  const dow = parseDayKey(dayKey).getDay()
  if (task === 'new')
    return {
      id: null,
      title: '',
      mode: 'timer',
      once: false,
      slots: [{ days: [dow], time: '', min: '30' }],
      one: { date: dayKey, time: '', min: '30' },
    }
  const first = task.rules[0]!
  const once = isDateRule(first)
  return {
    id: task.id,
    title: task.title,
    mode: task.mode,
    once,
    slots: once
      ? [{ days: [dow], time: first.time, min: String(first.min) }]
      : task.rules.flatMap((r) => (isDateRule(r) ? [] : [{ days: [...r.days], time: r.time, min: String(r.min) }])),
    one: once ? { date: first.date, time: first.time, min: String(first.min) } : { date: dayKey, time: '', min: '30' },
  }
}

const minutes = (v: string) => Math.min(1440, Math.max(1, Math.round(Number(v)) || 30))

const Segmented = <T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) => (
  <div className="mb-2.5 grid grid-cols-2 rounded-2xl bg-soft p-1">
    {options.map(([v, label]) => (
      <button
        key={v}
        type="button"
        aria-pressed={value === v}
        onClick={() => onChange(v)}
        className={`h-10 rounded-xl text-[15px] ${value === v ? 'bg-bg font-semibold text-ink shadow-sm' : 'font-medium text-mute'}`}
      >
        {label}
      </button>
    ))}
  </div>
)

const field = 'h-11 w-full rounded-xl border border-line bg-soft px-2.5 text-base text-ink'
const labelCls = 'flex flex-[1_1_110px] flex-col gap-1 text-[13px] text-mute'

export const TaskSheet = () => {
  const editing = useStore((s) => s.editing)
  const day = useStore((s) => s.day)
  if (!editing) return null
  return <TaskForm key={editing === 'new' ? 'new' : editing.id} initial={toDraft(editing, day)} />
}

const TaskForm = ({ initial }: { initial: Draft }) => {
  const [d, setD] = useState(initial)
  const [error, setError] = useState('')
  const isTimer = d.mode === 'timer'
  const patch = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const patchSlot = (i: number, p: Partial<Slot>) => setD((x) => ({ ...x, slots: x.slots.map((s, j) => (j === i ? { ...s, ...p } : s)) }))

  /** A weekday belongs to one slot only, so a task never shows twice on the same day. */
  const toggleDay = (i: number, dow: number) =>
    setD((x) => {
      const on = x.slots[i]!.days.includes(dow)
      return {
        ...x,
        slots: x.slots.map((s, j) =>
          j === i
            ? { ...s, days: on ? s.days.filter((v) => v !== dow) : [...s.days, dow] }
            : { ...s, days: on ? s.days : s.days.filter((v) => v !== dow) },
        ),
      }
    })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const title = d.title.trim()
    if (!title) return setError('Dê um nome para a tarefa.')
    let rules: Task['rules']
    if (d.once) {
      if (!d.one.date) return setError('Escolha o dia.')
      rules = [{ date: d.one.date, time: d.one.time, min: minutes(d.one.min) }]
    } else {
      rules = d.slots
        .filter((s) => s.days.length)
        .map((s) => ({ days: [...s.days].sort(), time: s.time, min: minutes(s.min) }))
      if (!rules.length) return setError('Escolha pelo menos um dia.')
    }
    actions.saveTask({ id: d.id ?? newId(), title, mode: d.mode, rules })
    actions.closeEditor()
  }

  return (
    <Sheet onClose={actions.closeEditor} label={d.id ? 'Editar tarefa' : 'Nova tarefa'}>
      <form onSubmit={submit} noValidate>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-extrabold tracking-[-0.02em]">{d.id ? 'Editar' : 'Nova tarefa'}</h2>
          <button type="button" className="p-2.5 text-[15px] text-mute" onClick={actions.closeEditor}>
            Cancelar
          </button>
        </div>

        <input
          id="task-title"
          autoFocus={!d.id}
          value={d.title}
          maxLength={120}
          autoComplete="off"
          placeholder="O que você vai fazer?"
          onChange={(e) => patch({ title: e.target.value })}
          className="mt-2.5 mb-4 w-full border-b-2 border-line bg-transparent py-3 text-xl font-medium outline-none placeholder:text-mute focus:border-acc"
        />

        <Segmented value={d.mode} onChange={(mode) => patch({ mode })} options={[['timer', 'Com timer'], ['check', 'Só checkbox']]} />
        <Segmented
          value={d.once ? 'once' : 'repeat'}
          onChange={(v) => patch({ once: v === 'once' })}
          options={[['repeat', 'Repete'], ['once', 'Um dia só']]}
        />

        <div className="mt-4 space-y-2.5">
          {d.once ? (
            <div className="flex flex-wrap items-end gap-2.5 rounded-2xl border border-line p-3">
              <label className={labelCls}>
                Dia
                <input type="date" className={field} value={d.one.date} onChange={(e) => patch({ one: { ...d.one, date: e.target.value } })} />
              </label>
              <label className={labelCls}>
                Horário
                <input type="time" className={field} value={d.one.time} onChange={(e) => patch({ one: { ...d.one, time: e.target.value } })} />
              </label>
              {isTimer && (
                <label className={labelCls}>
                  Minutos
                  <input type="number" inputMode="numeric" min={1} className={field} value={d.one.min} onChange={(e) => patch({ one: { ...d.one, min: e.target.value } })} />
                </label>
              )}
            </div>
          ) : (
            d.slots.map((s, i) => (
              <div key={i} className="rounded-2xl border border-line p-3">
                <div className="mb-3 grid grid-cols-7 gap-1">
                  {WEEK_ORDER.map((dow) => (
                    <button
                      key={dow}
                      type="button"
                      aria-pressed={s.days.includes(dow)}
                      onClick={() => toggleDay(i, dow)}
                      className={`h-[38px] rounded-[10px] text-[13px] font-semibold ${s.days.includes(dow) ? 'bg-ink text-bg' : 'bg-soft text-mute'}`}
                    >
                      {DOW[dow]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-end gap-2.5">
                  <label className={labelCls}>
                    Horário
                    <input type="time" className={field} value={s.time} onChange={(e) => patchSlot(i, { time: e.target.value })} />
                  </label>
                  {isTimer && (
                    <label className={labelCls}>
                      Minutos
                      <input type="number" inputMode="numeric" min={1} className={field} value={s.min} onChange={(e) => patchSlot(i, { min: e.target.value })} />
                    </label>
                  )}
                  {d.slots.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remover horário"
                      className="size-11 shrink-0 rounded-xl bg-soft text-xl text-mute"
                      onClick={() => patch({ slots: d.slots.filter((_, j) => j !== i) })}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
          {!d.once && (
            <button
              type="button"
              className="h-11 w-full rounded-2xl border-[1.5px] border-dashed border-line font-medium"
              onClick={() => patch({ slots: [...d.slots, { days: [], time: '', min: d.slots.at(-1)?.min ?? '30' }] })}
            >
              + Outro horário em outros dias
            </button>
          )}
        </div>

        {error && <p className="mt-2 text-sm text-danger">{error}</p>}

        <div className="mt-4 flex gap-2.5">
          {d.id && (
            <button
              type="button"
              className="h-13 rounded-2xl bg-soft px-5 font-semibold text-danger"
              onClick={() => {
                actions.deleteTask(d.id!)
                actions.closeEditor()
              }}
            >
              Apagar
            </button>
          )}
          <button type="submit" className="h-13 flex-1 rounded-2xl bg-acc font-semibold text-on-acc">
            Salvar
          </button>
        </div>
      </form>
    </Sheet>
  )
}
