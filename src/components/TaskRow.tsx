import { unlockAudio } from '../lib/feedback'
import { formatCountdown } from '../lib/date'
import { remainingMs } from '../lib/schedule'
import type { Rule, Task } from '../lib/schema'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'
import { CheckIcon, PlayIcon } from './icons'

type Props = { task: Task; rule: Rule; dateKey: string; done: boolean }

export const TaskRow = ({ task, rule, dateKey, done }: Props) => {
  const run = useStore((s) => s.data.run)
  const live = !!run && run.taskId === task.id && run.date === dateKey
  const now = useNow(live && !run.paused)
  const left = live ? remainingMs(run, now) : 0
  const isTimer = task.mode === 'timer'

  return (
    <div
      className={`relative grid items-center gap-2.5 border-b border-line py-3 ${live ? 'grid-cols-[54px_minmax(0,1fr)_auto]' : 'grid-cols-[54px_minmax(0,1fr)_44px]'}`}
    >
      <span className={`tabular font-display text-[15px] font-semibold whitespace-nowrap ${live ? 'text-acc' : 'text-mute'}`}>
        {rule.time || '—'}
      </span>

      <button className="flex flex-col py-1 text-left" onClick={() => actions.openEditor(task)}>
        <span
          className={`text-[17px] leading-snug [overflow-wrap:anywhere] ${done ? 'text-mute line-through' : live ? 'font-semibold' : 'font-medium'}`}
        >
          {task.title}
        </span>
        {isTimer && <span className="text-[13px] text-mute">{rule.min} min</span>}
      </button>

      {live ? (
        <button
          aria-label="Abrir timer"
          className="tabular h-11 min-w-16 rounded-full bg-acc px-3 font-display text-sm font-bold text-on-acc active:scale-95"
          onClick={() => actions.openFocus(true)}
        >
          {formatCountdown(left)}
        </button>
      ) : isTimer && !done ? (
        <button
          aria-label={`Começar ${task.title}`}
          className="grid size-11 place-items-center rounded-full bg-soft transition hover:bg-acc hover:text-on-acc active:scale-90"
          onClick={() => {
            unlockAudio()
            actions.startTimer(task.id, dateKey)
          }}
        >
          <PlayIcon className="size-5" />
        </button>
      ) : (
        <button
          role="checkbox"
          aria-checked={done}
          aria-label={task.title}
          className={`grid size-11 place-items-center rounded-full border-2 transition active:scale-90 ${
            done ? 'border-ink bg-ink text-bg' : 'border-mute/50 text-transparent'
          }`}
          onClick={() => actions.toggleDone(task.id, dateKey)}
        >
          <CheckIcon className="size-5" />
        </button>
      )}

      {live && (
        <div className="absolute right-0 -bottom-px left-16 h-0.5">
          <i className="block h-full bg-acc" style={{ width: `${(1 - left / run.total) * 100}%` }} />
        </div>
      )}
    </div>
  )
}
