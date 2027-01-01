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
import { POSTPONE_OPTIONS, isSkipped, nextScheduledKey, postponedKey, ruleFor } from '../lib/schedule'
import { REMIND_OPTIONS, remindOf } from '../lib/reminders'
import { isDateRule, isIntervalMode, subMode, type DateRule, type IntervalConfig, type Subtask, type Task } from '../lib/schema'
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
  subtasks: SubDraft[]
  /** text typed in "Add a subtask" but not added yet; saved with the task */
  newSub: string
}
type SubDraft = { id: string; title: string; mode: Task['mode']; min: string; sec: string; interval: IntervalDraft }

const DEFAULT_SUB_MIN = '5'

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
      newSub: '',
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
    subtasks: (task.subtasks ?? []).map(toSubDraft),
    newSub: '',
  }
}

const toSubDraft = (st: Subtask): SubDraft => {
  const mode = subMode(st)
  return {
    id: st.id,
    title: st.title,
    mode,
    min: st.min !== undefined ? String(st.min) : DEFAULT_SUB_MIN,
    sec: st.sec ? String(st.sec) : '',
    interval: toIntervalDraft(
      isIntervalMode(mode) ? (st.interval ?? defaultIntervalFor(mode)) : defaultIntervalFor('rounds'),
    ),
  }
}

const newSubDraft = (title: string): SubDraft => ({
  id: newId(),
  title,
  mode: 'check',
  min: DEFAULT_SUB_MIN,
  sec: '',
  interval: toIntervalDraft(defaultIntervalFor('rounds')),
})

/** A subtask as stored: checkbox steps keep only id and title. */
const fromSubDraft = (st: SubDraft): Subtask | null => {
  const title = st.title.trim()
  if (!title) return null
  if (st.mode === 'check') return { id: st.id, title }
  if (isIntervalMode(st.mode)) return { id: st.id, title, mode: st.mode, interval: fromIntervalDraft(st.mode, st.interval) }
  const { min, sec } = normalizeMinSec(st.min, st.sec)
  return { id: st.id, title, mode: st.mode, min, ...(sec ? { sec } : {}) }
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

/** Round / rest / count settings (plus prep and warning for rounds) with presets. */
const IntervalFields = ({
  kind,
  draft,
  onChange,
  className = '',
}: {
  kind: IntervalKind
  draft: IntervalDraft
  onChange: (p: Partial<IntervalDraft>) => void
  className?: string
}) => {
  const resolved = fromIntervalDraft(kind, draft)
  return (
    <div className={`border border-rule p-3 space-y-4 ${className}`}>
      <div className="flex flex-wrap gap-1.5">
        {presetsFor(kind).map((p) => {
          const active = sameConfig(resolved, p.config)
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(toIntervalDraft(p.config))}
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
          <span className="font-mono text-[11px] text-mute">{kind === 'rounds' ? 'Round' : 'Focus'}</span>
          <div className="flex gap-2">
            <label className={smallLabelCls}>
              min
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={1440}
                aria-label={kind === 'rounds' ? 'Round minutes' : 'Focus minutes'}
                className={field}
                value={draft.workMin}
                onChange={(e) => onChange({ workMin: e.target.value })}
              />
            </label>
            <label className={smallLabelCls}>
              sec
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                aria-label={kind === 'rounds' ? 'Round seconds' : 'Focus seconds'}
                className={field}
                value={draft.workSec}
                onChange={(e) => onChange({ workSec: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="space-y-1">
          <span className="font-mono text-[11px] text-mute">{kind === 'rounds' ? 'Rest' : 'Break'}</span>
          <div className="flex gap-2">
            <label className={smallLabelCls}>
              min
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={1440}
                aria-label={kind === 'rounds' ? 'Rest minutes' : 'Break minutes'}
                className={field}
                value={draft.restMin}
                onChange={(e) => onChange({ restMin: e.target.value })}
              />
            </label>
            <label className={smallLabelCls}>
              sec
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                aria-label={kind === 'rounds' ? 'Rest seconds' : 'Break seconds'}
                className={field}
                value={draft.restSec}
                onChange={(e) => onChange({ restSec: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="space-y-1">
          <span className="font-mono text-[11px] text-mute">{kind === 'rounds' ? 'Rounds' : 'Cycles'}</span>
          <label className={smallLabelCls}>
            count
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              aria-label={kind === 'rounds' ? 'Rounds count' : 'Cycles count'}
              className={field}
              value={draft.rounds}
              onChange={(e) => onChange({ rounds: e.target.value })}
            />
          </label>
        </div>
      </div>

      {kind === 'rounds' && (
        <div className="grid grid-cols-2 gap-3 pt-1">
          <label className={labelCls}>
            Prep (sec, 0 = off)
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={300}
              className={field}
              value={draft.prepSec}
              onChange={(e) => onChange({ prepSec: e.target.value })}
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
              value={draft.warnSec}
              onChange={(e) => onChange({ warnSec: e.target.value })}
            />
          </label>
        </div>
      )}

      <p className="tabular font-mono text-[12px] text-mute">
        Total {formatDurationShort(intervalTotalSec(resolved))} · automatic transitions
      </p>
    </div>
  )
}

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
    const pending = d.newSub.trim() ? [newSubDraft(d.newSub)] : []
    const subtasks = [...d.subtasks, ...pending].map(fromSubDraft).filter((st): st is Subtask => !!st).slice(0, 50)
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

        <SubtaskEditor
          subtasks={d.subtasks}
          onChange={(subtasks) => patch({ subtasks })}
          pending={d.newSub}
          onPending={(newSub) => patch({ newSub })}
        />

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
          <IntervalFields kind={intervalKind} draft={d.interval} onChange={patchInterval} className="mt-5" />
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

const SUB_MODES: [Task['mode'], string][] = [
  ['check', 'Check'],
  ['timer', 'Timer'],
  ['rounds', 'Rounds'],
  ['pomodoro', 'Pomo'],
]

/**
 * The task's steps. Each one is a checkbox, a timer, rounds or a pomodoro; rename inline,
 * reorder with ↑ ↓, remove with ×, add with Enter or +.
 */
const SubtaskEditor = ({
  subtasks,
  onChange,
  pending,
  onPending,
}: {
  subtasks: SubDraft[]
  onChange: (s: SubDraft[]) => void
  pending: string
  onPending: (v: string) => void
}) => {
  const patchSub = (id: string, p: Partial<SubDraft>) => onChange(subtasks.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const move = (i: number, by: number) => {
    const next = [...subtasks]
    const [it] = next.splice(i, 1)
    next.splice(i + by, 0, it!)
    onChange(next)
  }
  const add = () => {
    if (!pending.trim() || subtasks.length >= 50) return
    onChange([...subtasks, newSubDraft(pending.trim())])
    onPending('')
  }
  const iconBtn = 'size-8 shrink-0 text-mute hover:text-ink disabled:opacity-25 disabled:hover:text-mute'
  return (
    <div className="mb-6">
      <p className="mb-1 font-mono text-[11px] text-mute">Subtasks</p>
      <ul>
        {subtasks.map((st, i) => {
          const kind = isIntervalMode(st.mode) ? st.mode : null
          return (
            <li key={st.id} data-subtask={i + 1} className="border-b border-rule pb-2">
              <div className="flex items-center gap-1">
                <span className="w-5 shrink-0 font-mono text-[11px] text-mute">{i + 1}.</span>
                <input
                  value={st.title}
                  maxLength={120}
                  aria-label={`Subtask ${i + 1}`}
                  onChange={(e) => patchSub(st.id, { title: e.target.value })}
                  className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                />
                <button type="button" aria-label={`Move ${st.title} up`} disabled={i === 0} className={iconBtn} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${st.title} down`}
                  disabled={i === subtasks.length - 1}
                  className={iconBtn}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Remove subtask ${st.title}`}
                  className={`${iconBtn} text-lg`}
                  onClick={() => onChange(subtasks.filter((x) => x.id !== st.id))}
                >
                  ×
                </button>
              </div>
              <div className="ml-6 flex flex-wrap items-end gap-3">
                <div className="grid grid-cols-4 border border-rule" role="group" aria-label={`Kind of ${st.title}`}>
                  {SUB_MODES.map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={st.mode === m}
                      onClick={() =>
                        patchSub(st.id, {
                          mode: m,
                          ...(isIntervalMode(m) && m !== st.mode ? { interval: toIntervalDraft(defaultIntervalFor(m)) } : {}),
                        })
                      }
                      className={`h-8 px-2 font-mono text-[11px] transition-colors ${
                        st.mode === m ? 'bg-ink text-paper' : 'text-mute hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {st.mode === 'timer' && (
                  <div className="flex gap-3">
                    <label className="flex w-16 flex-col font-mono text-[11px] text-mute">
                      min
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        aria-label={`${st.title} minutes`}
                        className="h-8 w-full border-b border-rule bg-transparent font-mono text-[14px] text-ink outline-none focus:border-ink"
                        value={st.min}
                        onChange={(e) => patchSub(st.id, { min: e.target.value })}
                      />
                    </label>
                    <label className="flex w-16 flex-col font-mono text-[11px] text-mute">
                      sec
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={59}
                        placeholder="0"
                        aria-label={`${st.title} seconds`}
                        className="h-8 w-full border-b border-rule bg-transparent font-mono text-[14px] text-ink outline-none focus:border-ink"
                        value={st.sec}
                        onChange={(e) => patchSub(st.id, { sec: e.target.value })}
                      />
                    </label>
                  </div>
                )}
              </div>
              {kind && (
                <IntervalFields
                  kind={kind}
                  draft={st.interval}
                  onChange={(p) => patchSub(st.id, { interval: { ...st.interval, ...p } })}
                  className="mt-2 ml-6"
                />
              )}
            </li>
          )
        })}
      </ul>
      <div className="flex items-center gap-2 border-b border-dashed border-mute/60">
        <input
          value={pending}
          maxLength={120}
          aria-label="New subtask"
          placeholder="Add a subtask"
          onChange={(e) => onPending(e.target.value)}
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
          disabled={!pending.trim()}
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

/** Hides a repeating task for at least the chosen period (resuming on its next scheduled day), or moves a one-off task. */
const PostponeRow = ({ taskId, day }: { taskId: string; day: string }) => {
  const task = useStore((s) => {
    const t = s.data.tasks.find((item) => item.id === taskId)
    return t && ruleFor(t, parseDayKey(day)) && !isSkipped(s.data, taskId, day) && !s.data.done[day]?.[taskId] ? t : null
  })
  if (!task) return null
  const repeating = task.rules.some((r) => !isDateRule(r))
  return (
    <div className="mt-3">
      <p className="mb-2 font-mono text-[11px] text-mute">Postpone {day === todayKey() ? 'today' : 'this day'} by</p>
      <div className="grid grid-cols-5 gap-px border border-rule bg-rule">
        {POSTPONE_OPTIONS.map(([delay, label]) => {
          const to = postponedKey(day, delay)
          const resumeKey = repeating ? (nextScheduledKey(task, to) ?? to) : to
          const date = parseDayKey(resumeKey)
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
