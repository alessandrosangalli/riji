import { formatCountdown } from '../lib/date'
import { remainingMs } from '../lib/schedule'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'

/** Slim bar pinned to the bottom while a timer runs and the focus screen is minimised. */
export const RunningBar = () => {
  const run = useStore((s) => s.data.run)
  const focusOpen = useStore((s) => s.focusOpen)
  const title = useStore((s) => s.data.tasks.find((t) => t.id === s.data.run?.taskId)?.title)
  const now = useNow(!!run && !run.paused && !focusOpen)
  if (!run || focusOpen) return null
  const left = remainingMs(run, now)

  return (
    <button
      className="fixed inset-x-0 bottom-0 z-[4] bg-ink pb-[env(safe-area-inset-bottom)] text-left text-paper"
      onClick={() => actions.openFocus(true)}
    >
      <div className="h-[3px] bg-paper/15">
        <div className="h-full bg-marker" style={{ width: `${(1 - left / run.total) * 100}%` }} />
      </div>
      <div className="mx-auto flex h-16 compact-land:h-12 w-full max-w-[1160px] items-center gap-3 px-page">
        <span className="flex-1 truncate">{title}</span>
        <b className="tabular font-mono text-lg compact-land:text-base font-normal">{run.paused ? 'paused' : formatCountdown(left)}</b>
      </div>
    </button>
  )
}
