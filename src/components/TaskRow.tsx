import { formatCountdown } from '../lib/date'
import { unlockAudio } from '../lib/feedback'
import { defaultIntervalFor, formatDurationShort, formatIntervalSummary, runPhase } from '../lib/interval'
import { remainingMs } from '../lib/schedule'
import { isIntervalMode, isTimedMode, ruleDurationSec, type Rule, type Task } from '../lib/schema'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'
import { CheckIcon, PlayIcon } from './icons'

type Props = { task: Task; rule: Rule; dateKey: string; done: boolean }

export const TaskRow = ({ task, rule, dateKey, done }: Props) => {
  const run = useStore((s) => s.data.run)
  const live = !!run && run.taskId === task.id && run.date === dateKey
  const now = useNow(live && !run.paused)
  const left = live ? remainingMs(run, now) : 0
  const phase = live && run ? runPhase(run, left) : null
  const isTimed = isTimedMode(task.mode)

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
          className={`text-[17px] leading-snug [overflow-wrap:anywhere] ${done ? 'text-mute line-through decoration-ink/60' : ''}`}
        >
          <span className={live ? 'marker' : ''}>{task.title}</span>
        </span>
        {(durationLabel || task.untilDone) && (
          <span className="tabular mt-0.5 font-mono text-[12px] text-mute">
            {[durationLabel, task.untilDone && 'until done'].filter(Boolean).join(' · ')}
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

      {live && (
        <div className="absolute right-0 -bottom-px left-[60px] h-px lg:left-[72px]">
          <i className="block h-full bg-ink" style={{ width: `${(1 - left / run.total) * 100}%` }} />
        </div>
      )}
    </div>
  )
}
