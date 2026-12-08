import { useState, type FormEvent } from 'react'
import { DOW, WEEK_ORDER, formatMonthDay, parseDayKey, todayKey } from '../lib/date'
import {
  clampSec,
  defaultIntervalFor,
  formatDurationShort,
  intervalTotalMin,
  intervalTotalSec,
  normalizeMinSec,
  presetsFor,
  type IntervalKind,
} from '../lib/interval'
import { POSTPONE_OPTIONS, isSkipped, postponedKey, ruleFor } from '../lib/schedule'
import { REMIND_OPTIONS, remindOf } from '../lib/reminders'
import { isDateRule, isIntervalMode, type DateRule, type IntervalConfig, type Subtask, type Task } from '../lib/schema'
import { DEFAULT_DURATION_MIN } from '../lib/weekFit'
import { isNative } from '../platform'
import { actions, useStore } from '../store'
import { Sheet } from './Sheet'
import { WeekFitPreview } from './WeekFitPreview'

type Slot = { days: number[]; time: string; min: string; sec: string }
type IntervalDraft = {
  workMin: string
  workSec: string
  restMin: string
  restSec: string
  rounds: string
  prepSec: string
  warnSec: string
}
type Draft = {
  id: string | null
  title: string
  mode: Task['mode']
  once: boolean
  untilDone: boolean
  completedOn?: string
  slots: Slot[]
  one: { date: string; time: string; min: string; sec: string }
  interval: IntervalDraft
  /** one-off dates of a repeating task (e.g. postponed occurrences), kept as they are */
  extra: DateRule[]
  remind: number | null
  subtasks: Subtask[]
}

const DEFAULT_MIN = String(DEFAULT_DURATION_MIN)
const newId = () => crypto.randomUUID().slice(0, 8)

const toIntervalDraft = (cfg: IntervalConfig): IntervalDraft => ({
  workMin: String(Math.floor(cfg.workSec / 60)),
  workSec: String(cfg.workSec % 60),
  restMin: String(Math.floor(cfg.restSec / 60)),
  restSec: String(cfg.restSec % 60),
  rounds: String(cfg.rounds),
  prepSec: String(cfg.prepSec ?? 0),
  warnSec: String(cfg.warnSec ?? 0),
})

const fromIntervalDraft = (kind: IntervalKind, d: IntervalDraft): IntervalConfig => {
  const def = defaultIntervalFor(kind)
  const workSec = clampSec(d.workMin, d.workSec, 1, 86400, def.workSec)
  const restSec = clampSec(d.restMin, d.restSec, 0, 86400, def.restSec)
  const rawRounds = Math.floor(Number(d.rounds))
  const rounds = Number.isFinite(rawRounds) && rawRounds >= 1 ? Math.min(99, rawRounds) : def.rounds
  if (kind === 'pomodoro') return { workSec, restSec, rounds }
  const rawPrep = Math.floor(Number(d.prepSec))
  const prepSec = Number.isFinite(rawPrep) && rawPrep >= 0 ? Math.min(300, rawPrep) : (def.prepSec ?? 10)
  const rawWarn = Math.floor(Number(d.warnSec))
  const warnSec = Number.isFinite(rawWarn) && rawWarn >= 0 ? Math.min(300, rawWarn) : (def.warnSec ?? 10)
  return { workSec, restSec, rounds, prepSec, warnSec }
}

const sameConfig = (a: IntervalConfig, b: IntervalConfig) =>
  a.workSec === b.workSec &&
  a.restSec === b.restSec &&
  a.rounds === b.rounds &&
  (a.prepSec ?? 0) === (b.prepSec ?? 0) &&
  (a.warnSec ?? 0) === (b.warnSec ?? 0)

const toDraft = (task: Task | 'new', dayKey: string): Draft => {
  const dow = parseDayKey(dayKey).getDay()
  if (task === 'new')
    return {
      id: null,
      title: '',
      mode: 'timer',
      once: false,
      untilDone: false,
      slots: [{ days: [dow], time: '', min: DEFAULT_MIN, sec: '' }],
      one: { date: dayKey, time: '', min: DEFAULT_MIN, sec: '' },
      interval: toIntervalDraft(defaultIntervalFor('rounds')),
      extra: [],
      remind: 0,
      subtasks: [],
    }
  const first = task.rules[0]!
  const once = isDateRule(first)
  const intervalCfg = isIntervalMode(task.mode)
    ? (task.interval ?? defaultIntervalFor(task.mode))
    : defaultIntervalFor('rounds')
  return {
    id: task.id,
    title: task.title,
    mode: task.mode,
    once,
    untilDone: !!task.untilDone && !once,
    completedOn: task.completedOn,
    slots: once
      ? [{ days: [dow], time: first.time, min: String(first.min), sec: first.sec ? String(first.sec) : '' }]
      : task.rules.flatMap((r) =>
          isDateRule(r) ? [] : [{ days: [...r.days], time: r.time, min: String(r.min), sec: r.sec ? String(r.sec) : '' }],
        ),
    one: once
      ? { date: first.date, time: first.time, min: String(first.min), sec: first.sec ? String(first.sec) : '' }
      : { date: dayKey, time: '', min: DEFAULT_MIN, sec: '' },
    interval: toIntervalDraft(intervalCfg),
    extra: once ? [] : task.rules.filter(isDateRule),
    remind: remindOf(task),
    subtasks: (task.subtasks ?? []).map((st) => ({ ...st })),
  }
}

const Segmented = <T extends string>({
  value,
  options,
  onChange,
  cols,
}: {
  value: T
  options: [T, string][]
  onChange: (v: T) => void
  cols?: string
}) => (
  <div className={`grid border border-rule ${cols ?? 'auto-cols-fr grid-flow-col'}`}>
    {options.map(([v, label]) => (
      <button
        key={v}
        type="button"
        aria-pressed={value === v}
        onClick={() => onChange(v)}
        className={`h-11 text-[14px] transition-colors ${value === v ? 'bg-ink text-paper' : 'text-mute hover:text-ink'}`}
      >
        {label}
      </button>
    ))}
  </div>
)

const field = 'h-11 w-full border-b border-rule bg-transparent font-mono text-[15px] text-ink outline-none focus:border-ink'
const labelCls = 'flex flex-[1_1_96px] flex-col font-mono text-[11px] text-mute'
const smallLabelCls = 'flex flex-[1_1_64px] flex-col font-mono text-[11px] text-mute'

export const TaskSheet = () => {
  const editing = useStore((s) => s.editing)
  const day = useStore((s) => s.day)
  if (!editing) return null
  return <TaskForm key={editing === 'new' ? 'new' : editing.id} initial={toDraft(editing, day)} day={day} />
}

const TaskForm = ({ initial, day }: { initial: Draft; day: string }) => {
  const [d, setD] = useState(initial)
  const [error, setError] = useState('')
  const patch = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const patchSlot = (i: number, p: Partial<Slot>) =>
    setD((x) => ({ ...x, slots: x.slots.map((s, j) => (j === i ? { ...s, ...p } : s)) }))
  const patchInterval = (p: Partial<IntervalDraft>) => setD((x) => ({ ...x, interval: { ...x.interval, ...p } }))

  const switchMode = (mode: Task['mode']) => {
    if (isIntervalMode(mode) && mode !== d.mode) {
      patch({ mode, interval: toIntervalDraft(defaultIntervalFor(mode)) })
    } else {
      patch({ mode })
    }
  }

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

  const intervalKind = isIntervalMode(d.mode) ? d.mode : null
  const resolvedInterval = intervalKind ? fromIntervalDraft(intervalKind, d.interval) : null
  const intervalMinStr = resolvedInterval ? String(intervalTotalMin(resolvedInterval)) : null

  /** For WeekFitPreview, reflect the computed total duration when in rounds/pomodoro mode. */
  const weekFitDraft = intervalMinStr
    ? {
        ...d,
        one: { ...d.one, min: intervalMinStr, sec: '' },
        slots: d.slots.map((s) => ({ ...s, min: intervalMinStr, sec: '' })),
      }
    : d

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const title = d.title.trim()
    if (!title) return setError('Give the task a name.')
    let rules: Task['rules']
    if (d.once) {
      if (!d.one.date) return setError('Pick a date.')
      if (resolvedInterval) {
        rules = [{ date: d.one.date, time: d.one.time, min: intervalTotalMin(resolvedInterval) }]
      } else {
        const { min, sec } = normalizeMinSec(d.one.min, d.one.sec)
        rules = [{ date: d.one.date, time: d.one.time, min, ...(sec ? { sec } : {}) }]
      }
    } else {
      rules = d.slots
        .filter((s) => s.days.length)
        .map((s) => {
          if (resolvedInterval) return { days: [...s.days].sort(), time: s.time, min: intervalTotalMin(resolvedInterval) }
          const { min, sec } = normalizeMinSec(s.min, s.sec)
          return { days: [...s.days].sort(), time: s.time, min, ...(sec ? { sec } : {}) }
        })
      if (!rules.length) return setError('Pick at least one day.')
      rules.push(...d.extra)
    }
    const until = !d.once && d.untilDone
    const subtasks = d.subtasks.map((st) => ({ ...st, title: st.title.trim() })).filter((st) => st.title)
    actions.saveTask({
      id: d.id ?? newId(),
      title,
      mode: d.mode,
      rules,
      ...(resolvedInterval ? { interval: resolvedInterval } : {}),
      remind: d.remind,
      ...(subtasks.length ? { subtasks } : {}),
      ...(until ? { untilDone: true, ...(d.completedOn ? { completedOn: d.completedOn } : {}) } : {}),
    })
    actions.closeEditor()
  }

  return (
    <Sheet onClose={actions.closeEditor} label={d.id ? 'Edit task' : 'New task'}>
      <form onSubmit={submit} noValidate>
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-[32px] leading-none">{d.id ? 'Edit' : 'New task'}</h2>
          <button type="button" className="py-2 text-[15px] text-mute underline-offset-4 hover:text-ink hover:underline" onClick={actions.closeEditor}>
            Cancel
          </button>
        </div>

        <input
          id="task-title"
          autoFocus={!d.id}
          value={d.title}
          maxLength={120}
          autoComplete="off"
          placeholder="What will you do?"
          onChange={(e) => patch({ title: e.target.value })}
          className="mt-5 mb-6 w-full border-b border-ink bg-transparent pb-2 text-xl outline-none placeholder:text-mute"
        />

        <SubtaskEditor subtasks={d.subtasks} onChange={(subtasks) => patch({ subtasks })} />

        <div className="space-y-2">
          <Segmented
            value={d.mode}
            onChange={switchMode}
            cols="grid-cols-2 sm:grid-cols-4"
            options={[
              ['timer', 'Timer'],
              ['rounds', 'Rounds'],
              ['pomodoro', 'Pomodoro'],
              ['check', 'Checkbox'],
            ]}
          />
          <Segmented
            value={d.once ? 'once' : d.untilDone ? 'until' : 'repeat'}
            onChange={(v) => patch({ once: v === 'once', untilDone: v === 'until' })}
            options={[
              ['repeat', 'Repeats'],
              ['until', 'Until done'],
              ['once', 'One day'],
            ]}
          />
          {d.untilDone && (
            <p className="pt-1 text-[13px] text-mute">Shows on these days until you check it off once. Then it is gone.</p>
          )}
        </div>

        {intervalKind && resolvedInterval && (
          <div className="mt-5 border border-rule p-3 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {presetsFor(intervalKind).map((p) => {
                const active = sameConfig(resolvedInterval, p.config)
                return (
                  <button
                    key={p.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => patch({ interval: toIntervalDraft(p.config) })}
                    className={`h-8 border px-2.5 font-mono text-[12px] transition-colors ${
                      active ? 'border-ink bg-ink text-paper' : 'border-rule text-mute hover:border-ink hover:text-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <span className="font-mono text-[11px] text-mute">{intervalKind === 'rounds' ? 'Round' : 'Focus'}</span>
                <div className="flex gap-2">
                  <label className={smallLabelCls}>
                    min
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={1440}
                      aria-label={intervalKind === 'rounds' ? 'Round minutes' : 'Focus minutes'}
                      className={field}
                      value={d.interval.workMin}
                      onChange={(e) => patchInterval({ workMin: e.target.value })}
                    />
                  </label>
                  <label className={smallLabelCls}>
                    sec
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={59}
                      aria-label={intervalKind === 'rounds' ? 'Round seconds' : 'Focus seconds'}
                      className={field}
                      value={d.interval.workSec}
                      onChange={(e) => patchInterval({ workSec: e.target.value })}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <span className="font-mono text-[11px] text-mute">{intervalKind === 'rounds' ? 'Rest' : 'Break'}</span>
                <div className="flex gap-2">
                  <label className={smallLabelCls}>
                    min
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={1440}
                      aria-label={intervalKind === 'rounds' ? 'Rest minutes' : 'Break minutes'}
                      className={field}
                      value={d.interval.restMin}
                      onChange={(e) => patchInterval({ restMin: e.target.value })}
                    />
                  </label>
                  <label className={smallLabelCls}>
                    sec
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={59}
                      aria-label={intervalKind === 'rounds' ? 'Rest seconds' : 'Break seconds'}
                      className={field}
                      value={d.interval.restSec}
                      onChange={(e) => patchInterval({ restSec: e.target.value })}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <span className="font-mono text-[11px] text-mute">{intervalKind === 'rounds' ? 'Rounds' : 'Cycles'}</span>
                <label className={smallLabelCls}>
                  count
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    aria-label={intervalKind === 'rounds' ? 'Rounds count' : 'Cycles count'}
                    className={field}
                    value={d.interval.rounds}
                    onChange={(e) => patchInterval({ rounds: e.target.value })}
                  />
                </label>
              </div>
            </div>

            {intervalKind === 'rounds' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className={labelCls}>
                  Prep (sec, 0 = off)
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={300}
                    className={field}
                    value={d.interval.prepSec}
                    onChange={(e) => patchInterval({ prepSec: e.target.value })}
                  />
                </label>
                <label className={labelCls}>
                  Warning before end (sec)
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={300}
                    className={field}
                    value={d.interval.warnSec}
                    onChange={(e) => patchInterval({ warnSec: e.target.value })}
                  />
                </label>
              </div>
            )}

            <p className="tabular font-mono text-[12px] text-mute">
              Total {formatDurationShort(intervalTotalSec(resolvedInterval))} · automatic transitions
            </p>
          </div>
        )}

        <div className="mt-6 space-y-3">
          {d.once ? (
            <div className="flex flex-wrap items-end gap-4 border border-rule p-3">
              <label className={labelCls}>
                Date
                <input type="date" className={field} value={d.one.date} onChange={(e) => patch({ one: { ...d.one, date: e.target.value } })} />
              </label>
              <label className={labelCls}>
                Time
                <input type="time" className={field} value={d.one.time} onChange={(e) => patch({ one: { ...d.one, time: e.target.value } })} />
              </label>
              {!intervalKind && (
                <>
                  <label className={smallLabelCls}>
                    Minutes
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      className={field}
                      value={d.one.min}
                      onChange={(e) => patch({ one: { ...d.one, min: e.target.value } })}
                    />
                  </label>
                  <label className={smallLabelCls}>
                    Seconds
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={59}
                      placeholder="0"
                      className={field}
                      value={d.one.sec}
                      onChange={(e) => patch({ one: { ...d.one, sec: e.target.value } })}
                    />
                  </label>
                </>
              )}
            </div>
          ) : (
            d.slots.map((s, i) => (
              <div key={i} className="border border-rule p-3">
                <div className="grid grid-cols-7 border border-rule">
                  {WEEK_ORDER.map((dow) => (
                    <button
                      key={dow}
                      type="button"
                      aria-pressed={s.days.includes(dow)}
                      onClick={() => toggleDay(i, dow)}
                      className={`h-10 border-r border-rule font-mono text-[12px] last:border-r-0 ${s.days.includes(dow) ? 'bg-ink text-paper' : 'text-mute hover:text-ink'}`}
                    >
                      {DOW[dow]}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-4">
                  <label className={labelCls}>
                    Time
                    <input type="time" className={field} value={s.time} onChange={(e) => patchSlot(i, { time: e.target.value })} />
                  </label>
                  {!intervalKind && (
                    <>
                      <label className={smallLabelCls}>
                        Minutes
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          className={field}
                          value={s.min}
                          onChange={(e) => patchSlot(i, { min: e.target.value })}
                        />
                      </label>
                      <label className={smallLabelCls}>
                        Seconds
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={59}
                          placeholder="0"
                          className={field}
                          value={s.sec}
                          onChange={(e) => patchSlot(i, { sec: e.target.value })}
                        />
                      </label>
                    </>
                  )}
                  {d.slots.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove slot"
                      className="size-11 shrink-0 border border-rule text-xl text-mute hover:border-ink hover:text-ink"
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
              className="h-11 w-full border border-dashed border-mute/60 text-[15px] text-mute hover:border-ink hover:text-ink"
              onClick={() => patch({ slots: [...d.slots, { days: [], time: '', min: d.slots.at(-1)?.min ?? DEFAULT_MIN, sec: d.slots.at(-1)?.sec ?? '' }] })}
            >
              + Another time on other days
            </button>
          )}
        </div>

        <WeekFitPreview draft={weekFitDraft} />

        {isNative && (
          <div className="mt-6">
            <p className="mb-2 font-mono text-[11px] text-mute">Remind me</p>
            <div className="grid grid-cols-3 gap-px border border-rule bg-rule sm:grid-cols-6">
              {REMIND_OPTIONS.map(([m, label]) => (
                <button
                  key={String(m)}
                  type="button"
                  aria-pressed={d.remind === m}
                  onClick={() => patch({ remind: m })}
                  className={`h-10 font-mono text-[12px] ${d.remind === m ? 'bg-ink text-paper' : 'bg-paper text-mute hover:text-ink'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[13px] text-mute">
              {d.remind === null ? 'No notification.' : d.remind === 0 ? 'A notification at the set time.' : `A notification ${REMIND_OPTIONS.find(([m]) => m === d.remind)?.[1]} before.`}
              {' '}Tasks without a time never remind.
            </p>
          </div>
        )}

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}

        {d.id && (
          <>
            <SkipButton taskId={d.id} day={day} />
            <PostponeRow taskId={d.id} day={day} />
          </>
        )}

        <div className="mt-6 flex gap-2">
          {d.id && (
            <button
              type="button"
              className="h-13 border border-rule px-5 text-danger hover:border-danger"
              onClick={() => {
                actions.deleteTask(d.id!)
                actions.closeEditor()
              }}
            >
              Delete
            </button>
          )}
          <button type="submit" className="h-13 flex-1 bg-ink font-medium text-paper">
            Save
          </button>
        </div>
      </form>
    </Sheet>
  )
}

/** The task's steps: rename inline, remove with ×, add with Enter or the + button. */
const SubtaskEditor = ({ subtasks, onChange }: { subtasks: Subtask[]; onChange: (s: Subtask[]) => void }) => {
  const [draft, setDraft] = useState('')
  const add = () => {
    const title = draft.trim()
    if (!title || subtasks.length >= 50) return
    onChange([...subtasks, { id: newId(), title }])
    setDraft('')
  }
  return (
    <div className="mb-6">
      <p className="mb-1 font-mono text-[11px] text-mute">Subtasks</p>
      <ul>
        {subtasks.map((st, i) => (
          <li key={st.id} className="flex items-center gap-2 border-b border-rule">
            <span aria-hidden className="size-[14px] shrink-0 border-[1.5px] border-mute" />
            <input
              value={st.title}
              maxLength={120}
              aria-label={`Subtask ${i + 1}`}
              onChange={(e) => onChange(subtasks.map((x) => (x.id === st.id ? { ...x, title: e.target.value } : x)))}
              className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
            />
            <button
              type="button"
              aria-label={`Remove subtask ${st.title}`}
              className="size-9 shrink-0 text-lg text-mute hover:text-ink"
              onClick={() => onChange(subtasks.filter((x) => x.id !== st.id))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 border-b border-dashed border-mute/60">
        <input
          value={draft}
          maxLength={120}
          aria-label="New subtask"
          placeholder="Add a subtask"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-mute"
        />
        <button
          type="button"
          aria-label="Add subtask"
          disabled={!draft.trim()}
          className="size-9 shrink-0 text-lg text-mute hover:text-ink disabled:opacity-30"
          onClick={add}
        >
          +
        </button>
      </div>
    </div>
  )
}

/** Sets this task aside on the day being viewed, without touching other days. */
const SkipButton = ({ taskId, day }: { taskId: string; day: string }) => {
  const scheduled = useStore((s) => {
    const task = s.data.tasks.find((t) => t.id === taskId)
    return !!task && !!ruleFor(task, parseDayKey(day))
  })
  const skipped = useStore((s) => isSkipped(s.data, taskId, day))
  if (!scheduled) return null
  const date = parseDayKey(day)
  const label = day === todayKey() ? 'today' : `on ${DOW[date.getDay()]} ${formatMonthDay(date)}`
  return (
    <button
      type="button"
      className="mt-6 h-11 w-full border border-rule text-[15px] hover:border-ink"
      onClick={() => {
        if (skipped) actions.unskipTask(taskId, day)
        else actions.skipTask(taskId, day)
        actions.closeEditor()
      }}
    >
      {skipped ? `Restore ${label}` : `Skip ${label} only`}
    </button>
  )
}

/** Pushes the task forward from the viewed day to the chosen date, hiding days in between. */
const PostponeRow = ({ taskId, day }: { taskId: string; day: string }) => {
  const available = useStore((s) => {
    const task = s.data.tasks.find((t) => t.id === taskId)
    return !!task && !!ruleFor(task, parseDayKey(day)) && !isSkipped(s.data, taskId, day) && !s.data.done[day]?.[taskId]
  })
  if (!available) return null
  return (
    <div className="mt-3">
      <p className="mb-2 font-mono text-[11px] text-mute">Postpone {day === todayKey() ? 'today' : 'this day'} by</p>
      <div className="grid grid-cols-5 gap-px border border-rule bg-rule">
        {POSTPONE_OPTIONS.map(([delay, label]) => {
          const to = postponedKey(day, delay)
          const date = parseDayKey(to)
          return (
            <button
              key={label}
              type="button"
              title={`${DOW[date.getDay()]} ${formatMonthDay(date)}`}
              className="h-10 bg-paper font-mono text-[12px] text-mute hover:text-ink"
              onClick={() => {
                actions.postponeTask(taskId, day, to)
                actions.closeEditor()
              }}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
