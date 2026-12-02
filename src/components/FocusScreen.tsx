import { formatCountdown } from '../lib/date'
import { remainingMs } from '../lib/schedule'
import { isNative } from '../platform'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'
import { ChevronDownIcon, HankoSeal } from './icons'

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
    <div className="fixed inset-0 z-10 flex flex-col overflow-y-auto bg-paper px-page pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+24px)] compact-land:pt-[calc(env(safe-area-inset-top)+6px)] compact-land:pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <div className="mx-auto flex h-11 compact-land:h-9 w-full max-w-[960px] shrink-0 items-center justify-between font-mono text-[12px] text-mute">
        <button aria-label="Minimise" className="-ml-2.5 grid size-11 compact-land:size-9 place-items-center hover:text-ink" onClick={() => actions.openFocus(false)}>
          <ChevronDownIcon className="size-6" />
        </button>
        <span className="flex items-center gap-1.5">
          {!isDone && !run.paused && <span aria-hidden className="size-1.5 bg-seal" />}
          {isDone ? 'done' : run.paused ? 'paused' : 'focus'}
        </span>
      </div>

      <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-between gap-6 wide:grid wide:max-w-[960px] wide:grid-cols-[minmax(0,1.25fr)_minmax(240px,0.85fr)] wide:items-center wide:gap-10 lg:gap-16">
        <div className="flex flex-1 flex-col justify-center wide:flex-none">
          <h2 className="font-serif text-[clamp(26px,7.5vw,38px)] leading-[1.1] tracking-[-0.02em] wide:text-[clamp(24px,3.4vw,42px)] compact-land:text-[22px]">
            <span className={isDone ? 'line-through decoration-1' : ''}>{isDone ? finished?.title : title}</span>
          </h2>

          <div className="mt-10 flex items-center justify-between gap-4 wide:mt-6 compact-land:mt-3">
            <p
              className={`tabular font-mono text-[clamp(72px,24vw,120px)] leading-none font-light tracking-[-0.04em] wide:text-[clamp(60px,10vw,128px)] compact-land:text-[clamp(48px,15vh,84px)] ${
                run?.paused ? 'opacity-35' : ''
              }`}
            >
              {isDone ? <span className="font-serif tracking-[-0.02em]">Done.</span> : formatCountdown(left)}
            </p>
            {isDone && <HankoSeal className="h-14 w-12 shrink-0 text-seal -rotate-6 opacity-90 compact-land:h-10 compact-land:w-9" />}
          </div>

          <div className="mt-6 compact-land:mt-3 h-[3px] bg-rule">
            <div className="h-full bg-marker" style={{ width: `${elapsed * 100}%` }} />
          </div>
          <p className="tabular mt-2 flex justify-between font-mono text-[12px] text-mute">
            <span>{isDone ? 'checked off' : `${Math.round(run.total / 60_000)} min`}</span>
            {!isDone && <span>{Math.round(elapsed * 100)}%</span>}
          </p>
        </div>

        <div className="flex w-full flex-col gap-5 compact-land:gap-3 wide:border-l wide:border-rule wide:pl-10 lg:pl-14">
          {!isDone && (
            <div className="grid grid-cols-4 border border-rule" role="group" aria-label="Adjust time">
              {[-5, -1, 1, 5].map((m) => (
                <button
                  key={m}
                  disabled={m < 0 && left <= -m * 60_000}
                  aria-label={`${m > 0 ? 'Add' : 'Remove'} ${Math.abs(m)} min`}
                  onClick={() => actions.adjustTimer(m)}
                  className="tabular h-12 compact-land:h-10 border-r border-rule font-mono text-[15px] last:border-r-0 hover:bg-wash active:bg-ink active:text-paper disabled:text-mute/40 disabled:hover:bg-transparent"
                >
                  {m > 0 ? `+${m}` : `−${-m}`}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            {!isDone && (
              <button className="h-13 compact-land:h-11 flex-1 border border-ink font-medium hover:bg-wash" onClick={actions.togglePause}>
                {run.paused ? 'Resume' : 'Pause'}
              </button>
            )}
            <button
              className="h-13 compact-land:h-11 flex-1 bg-ink font-medium text-paper transition-opacity hover:opacity-90"
              onClick={() => (isDone ? actions.openFocus(false) : actions.finishTimer())}
            >
              {isDone ? 'Close' : 'Finish'}
            </button>
          </div>

          {!isDone && (
            <div className="flex items-center justify-between gap-3 text-[13px] text-mute">
              <span>{isNative ? 'Chimes at the end, even with the screen locked.' : 'Chimes at the end.'}</span>
              <button className="shrink-0 py-2 pl-3 underline underline-offset-4 hover:text-ink" onClick={actions.cancelTimer}>
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
