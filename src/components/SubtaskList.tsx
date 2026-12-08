import { isSubDone } from '../lib/schedule'
import type { Task } from '../lib/schema'
import { actions, useStore } from '../store'
import { CheckIcon } from './icons'

type Props = { task: Task; dateKey: string; className?: string }

/** The task's subtasks for one day, each with its own checkbox. */
export const SubtaskList = ({ task, dateKey, className = '' }: Props) => {
  const data = useStore((s) => s.data)
  const subs = task.subtasks ?? []
  if (!subs.length) return null
  return (
    <ul className={className} aria-label={`Subtasks of ${task.title}`}>
      {subs.map((sub) => {
        const done = isSubDone(data, task.id, sub.id, dateKey)
        return (
          <li key={sub.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={done}
              aria-label={sub.title}
              onClick={() => actions.toggleSubtask(task.id, sub.id, dateKey)}
              className="group flex min-h-9 w-full items-center gap-3 text-left"
            >
              <span
                className={`grid size-[16px] shrink-0 place-items-center border-[1.5px] transition-colors ${
                  done ? 'border-ink bg-ink text-paper' : 'border-mute text-transparent group-hover:border-ink'
                }`}
              >
                <CheckIcon className="size-2.5" />
              </span>
              <span
                className={`text-[15px] leading-snug [overflow-wrap:anywhere] ${done ? 'text-mute line-through decoration-ink/60' : ''}`}
              >
                {sub.title}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
