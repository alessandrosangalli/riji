import { formatCountdown } from '../lib/date'
import { unlockAudio } from '../lib/feedback'
import { defaultIntervalFor, formatDurationShort, formatIntervalSummary, runPhase } from '../lib/interval'
import { isSubDone, remainingMs } from '../lib/schedule'
import { isIntervalMode, isTimedMode, subDurationSec, subMode, type Subtask, type Task } from '../lib/schema'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'
import { CheckIcon, PlayIcon } from './icons'

type Props = { task: Task; dateKey: string; className?: string }

/** The task's subtasks for one day: checkboxes, or ▶ for timer, rounds and pomodoro steps. */
export const SubtaskList = ({ task, dateKey, className = '' }: Props) => {
  const subs = task.subtasks ?? []
  if (!subs.length) return null
  return (
    <ul className={className} aria-label={`Subtasks of ${task.title}`}>
      {subs.map((sub) => (
        <SubtaskRow key={sub.id} task={task} sub={sub} dateKey={dateKey} />
      ))}
    </ul>
  )
}

/** "25 min", "8 × 20s / 10s" … or nothing for a checkbox step. */
export const subDurationLabel = (sub: Subtask) => {
  const mode = subMode(sub)
  if (isIntervalMode(mode)) return formatIntervalSummary(sub.interval ?? defaultIntervalFor(mode))
  if (isTimedMode(mode)) return formatDurationShort(subDurationSec(sub))
  return null
}

const SubtaskRow = ({ task, sub, dateKey }: { task: Task; sub: Subtask; dateKey: string }) => {
  const done = useStore((s) => isSubDone(s.data, task.id, sub.id, dateKey))
  const run = useStore((s) => s.data.run)
  const live = !!run && run.taskId === task.id && run.subId === sub.id && run.date === dateKey
  const now = useNow(live && !run.paused)
  const left = live ? remainingMs(run, now) : 0
  const phase = live ? runPhase(run, left) : null
  const timed = isTimedMode(subMode(sub))
  const label = subDurationLabel(sub)

  return (
    <li className="relative flex min-h-10 items-center gap-3">
      {live ? (
        <button
          type="button"
          aria-label={`Open timer for ${sub.title}`}
          className="tabular w-[52px] shrink-0 text-left font-mono text-[13px] font-medium underline decoration-marker decoration-2 underline-offset-[5px]"
          onClick={() => actions.openFocus(true)}
        >
          {run.paused ? 'paused' : formatCountdown(phase ? phase.phaseLeftMs : left)}
        </button>
      ) : timed && !done ? (
        <button
          type="button"
          aria-label={`Start ${sub.title}`}
          className="grid size-[22px] shrink-0 place-items-center border border-rule text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper active:scale-95"
          onClick={() => {
            unlockAudio()
            actions.startTimer(task.id, dateKey, sub.id)
          }}
        >
          <PlayIcon className="size-2.5" />
        </button>
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={sub.title}
          onClick={() => actions.toggleSubtask(task.id, sub.id, dateKey)}
          className="group grid size-[22px] shrink-0 place-items-center"
        >
          <span
            className={`grid size-[16px] place-items-center border-[1.5px] transition-colors ${
              done ? 'border-ink bg-ink text-paper' : 'border-mute text-transparent group-hover:border-ink'
            }`}
          >
            <CheckIcon className="size-2.5" />
          </span>
        </button>
      )}
      <span className="flex min-w-0 flex-col py-1.5">
        <span
          className={`text-[15px] leading-snug [overflow-wrap:anywhere] transition-colors duration-300 ${done ? 'text-mute' : ''}`}
        >
          <span className={live ? 'marker' : `strike ${done ? 'strike-on' : ''}`}>{sub.title}</span>
        </span>
        {label && <span className="tabular font-mono text-[11px] text-mute">{label}</span>}
      </span>
    </li>
  )
}
