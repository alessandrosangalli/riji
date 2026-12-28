import { formatCountdown } from '../lib/date'
import { unlockAudio } from '../lib/feedback'
import { defaultIntervalFor, formatDurationShort, formatIntervalSummary, runPhase } from '../lib/interval'
import { remainingMs, subProgress } from '../lib/schedule'
import { isIntervalMode, isTimedMode, ruleDurationSec, type Rule, type Task } from '../lib/schema'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'
import { CheckIcon, PlayIcon } from './icons'
import { SubtaskList } from './SubtaskList'

type Props = { task: Task; rule: Rule; dateKey: string; done: boolean }

export const TaskRow = ({ task, rule, dateKey, done }: Props) => {
  const run = useStore((s) => s.data.run)
  const live = !!run && run.taskId === task.id && !run.subId && run.date === dateKey
  const now = useNow(live && !run.paused)
  const left = live ? remainingMs(run, now) : 0
  const phase = live && run ? runPhase(run, left) : null
  const isTimed = isTimedMode(task.mode)
  const data = useStore((s) => s.data)
  const subs = subProgress(data, task, dateKey)
  const subsLabel = subs.total ? `${subs.done}/${subs.total} subtasks` : null

  const durationLabel = isIntervalMode(task.mode)
    ? formatIntervalSummary(task.interval ?? defaultIntervalFor(task.mode))
    : isTimed
      ? formatDurationShort(ruleDurationSec(rule))
      : null

  return (
    <div className="relative grid min-h-16 grid-cols-[60px_minmax(0,1fr)_auto] items-center border-b border-rule transition-colors hover:bg-wash/50 lg:grid-cols-[72px_minmax(0,1fr)_auto]">
      <span className={`tabular font-mono text-[13px] whitespace-nowrap ${live ? 'text-ink' : 'text-mute'}`}>{rule.time || '—'}</span>

      <button className="flex flex-col py-3 pr-3 pl-4 text-left lg:pl-5" onClick={() => actions.openEditor(task)}>
        <span
          className={`text-[17px] leading-snug [overflow-wrap:anywhere] transition-colors duration-300 ${done ? 'text-mute' : ''}`}
        >
          <span className={live ? 'marker' : `strike ${done ? 'strike-on' : ''}`}>{task.title}</span>
        </span>
        {(durationLabel || task.untilDone || subsLabel) && (
          <span className="tabular mt-0.5 font-mono text-[12px] text-mute">
            {[durationLabel, task.untilDone && 'until done', subsLabel].filter(Boolean).join(' · ')}
          </span>
        )}
      </button>

      {live ? (
        <button
          aria-label="Open timer"
          className="tabular h-10 px-1 font-mono text-[15px] font-medium underline decoration-marker decoration-2 underline-offset-[6px]"
          onClick={() => actions.openFocus(true)}
        >
          {run.paused
            ? 'paused'
            : phase
              ? `${phase.shortLabel} ${formatCountdown(phase.phaseLeftMs)}`
              : formatCountdown(left)}
        </button>
      ) : isTimed && !done ? (
        <button
          aria-label={`Start ${task.title}`}
          className="grid size-10 place-items-center border border-rule text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper active:scale-95"
          onClick={() => {
            unlockAudio()
            actions.startTimer(task.id, dateKey)
          }}
        >
          <PlayIcon className="size-3.5" />
        </button>
      ) : (
        <button
          role="checkbox"
          aria-checked={done}
          aria-label={task.title}
          className="grid size-10 place-items-center"
          onClick={() => actions.toggleDone(task.id, dateKey)}
        >
          <span
            className={`grid size-[22px] place-items-center border-[1.5px] transition-colors ${
              done ? 'border-ink bg-ink text-paper' : 'border-mute text-transparent hover:border-ink'
            }`}
          >
            <CheckIcon className="size-3.5" />
          </span>
        </button>
      )}

      {!done && subs.total > 0 && (
        <SubtaskList task={task} dateKey={dateKey} className="col-span-2 col-start-2 -mt-2 pr-1 pb-2 pl-4 lg:pl-5" />
      )}

      {live && (
        <div className="absolute right-0 -bottom-px left-[60px] h-px lg:left-[72px]">
          <i className="block h-full bg-ink" style={{ width: `${(1 - left / run.total) * 100}%` }} />
        </div>
      )}
    </div>
  )
}
