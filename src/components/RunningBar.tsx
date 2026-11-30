import { formatCountdown } from '../lib/date'
import { remainingMs } from '../lib/schedule'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'

/** Slim bar at the bottom while a timer runs and the focus screen is minimised. */
export const RunningBar = () => {
  const run = useStore((s) => s.data.run)
  const focusOpen = useStore((s) => s.focusOpen)
  const title = useStore((s) => s.data.tasks.find((t) => t.id === s.data.run?.taskId)?.title)
  const now = useNow(!!run && !run.paused && !focusOpen)
  if (!run || focusOpen) return null

  return (
    <div className="fixed inset-x-0 bottom-0 z-[4] border-t border-line bg-bg/85 px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] backdrop-blur-md">
      <button
        className="mx-auto flex w-full max-w-[560px] items-center gap-3 rounded-2xl bg-acc px-4 py-3 text-left text-on-acc"
        onClick={() => actions.openFocus(true)}
      >
        <span className="flex-1 truncate font-semibold">{title}</span>
        <b className="tabular font-display text-lg font-extrabold">
          {run.paused ? 'pausado' : formatCountdown(remainingMs(run, now))}
        </b>
      </button>
    </div>
  )
}
