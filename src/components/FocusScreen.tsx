import { formatCountdown } from '../lib/date'
import { remainingMs } from '../lib/schedule'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'
import { ChevronDownIcon } from './icons'

/** Full-screen countdown, like a single notebook page. Also shows "Done." once a timer finishes. */
export const FocusScreen = () => {
  const open = useStore((s) => s.focusOpen)
  const run = useStore((s) => s.data.run)
  const finished = useStore((s) => s.finished)
  const title = useStore((s) => s.data.tasks.find((t) => t.id === s.data.run?.taskId)?.title)
  const now = useNow(open && !!run && !run.paused)
  if (!open || (!run && !finished)) return null

  const left = run ? remainingMs(run, now) : 0
  const elapsed = run ? 1 - Math.max(0, left / run.total) : 1
  const isDone = !run

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-paper px-[max(6vw,20px)] pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <div className="flex h-11 items-center justify-between font-mono text-[12px] text-mute">
        <button aria-label="Minimise" className="-ml-2.5 grid size-11 place-items-center hover:text-ink" onClick={() => actions.openFocus(false)}>
          <ChevronDownIcon className="size-6" />
        </button>
        <span>{isDone ? 'done' : run.paused ? 'paused' : 'focus'}</span>
      </div>

      <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center">
        <h2 className="font-serif text-[clamp(32px,9vw,44px)] leading-[1.05]">
          <span className={isDone ? 'line-through decoration-1' : ''}>{isDone ? finished?.title : title}</span>
        </h2>

        <p
          className={`tabular mt-10 font-mono text-[clamp(72px,24vw,120px)] leading-none font-light tracking-[-0.04em] ${
            run?.paused ? 'opacity-35' : ''
          }`}
        >
          {isDone ? <span className="font-serif tracking-normal italic">Done.</span> : formatCountdown(left)}
        </p>

        <div className="mt-6 h-[3px] bg-rule">
          <div className="h-full bg-marker" style={{ width: `${elapsed * 100}%` }} />
        </div>
        <p className="tabular mt-2 flex justify-between font-mono text-[12px] text-mute">
          <span>{isDone ? 'checked off' : `${Math.round(run.total / 60_000)} min`}</span>
          {!isDone && <span>{Math.round(elapsed * 100)}%</span>}
        </p>

        {!isDone && (
          <div className="mt-8 grid grid-cols-4 border border-rule" role="group" aria-label="Adjust time">
            {[-5, -1, 1, 5].map((m) => (
              <button
                key={m}
                disabled={m < 0 && left <= -m * 60_000}
                aria-label={`${m > 0 ? 'Add' : 'Remove'} ${Math.abs(m)} min`}
                onClick={() => actions.adjustTimer(m)}
                className="tabular h-12 border-r border-rule font-mono text-[15px] last:border-r-0 hover:bg-wash active:bg-ink active:text-paper disabled:text-mute/40 disabled:hover:bg-transparent"
              >
                {m > 0 ? `+${m}` : `−${-m}`}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-[460px]">
        <div className="flex gap-2">
          {!isDone && (
            <button className="h-13 flex-1 border border-ink font-medium hover:bg-wash" onClick={actions.togglePause}>
              {run.paused ? 'Resume' : 'Pause'}
            </button>
          )}
          <button
            className="h-13 flex-1 bg-ink font-medium text-paper"
            onClick={() => (isDone ? actions.openFocus(false) : actions.finishTimer())}
          >
            {isDone ? 'Close' : 'Finish'}
          </button>
        </div>
        {!isDone && (
          <div className="mt-3 flex items-center justify-between text-[13px] text-mute">
            <span>Chimes at the end, even with the screen locked.</span>
            <button className="py-2 pl-3 underline underline-offset-4 hover:text-ink" onClick={actions.cancelTimer}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
