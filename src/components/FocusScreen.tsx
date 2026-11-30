import { formatCountdown } from '../lib/date'
import { remainingMs } from '../lib/schedule'
import { useNow } from '../hooks/useNow'
import { actions, useStore } from '../store'
import { ChevronDownIcon } from './icons'

const C = 2 * Math.PI * 90

/** Full-screen countdown. Also shows the "Pronto" state once a timer finishes. */
export const FocusScreen = () => {
  const open = useStore((s) => s.focusOpen)
  const run = useStore((s) => s.data.run)
  const finished = useStore((s) => s.finished)
  const title = useStore((s) => s.data.tasks.find((t) => t.id === s.data.run?.taskId)?.title)
  const now = useNow(open && !!run && !run.paused)
  if (!open || (!run && !finished)) return null

  const left = run ? remainingMs(run, now) : 0
  const fraction = run ? Math.max(0, left / run.total) : 1
  const isDone = !run

  return (
    <div className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-3.5 bg-bg px-6 pt-[calc(env(safe-area-inset-top)+24px)] pb-[calc(env(safe-area-inset-bottom)+24px)] text-center">
      <button
        aria-label="Minimizar"
        className="absolute top-[calc(env(safe-area-inset-top)+14px)] left-3.5 grid size-11 place-items-center rounded-full"
        onClick={() => actions.openFocus(false)}
      >
        <ChevronDownIcon className="size-6" />
      </button>

      <p className="text-sm text-mute">{isDone ? 'Concluído' : run.paused ? 'Pausado' : 'Focando'}</p>
      <h2 className="max-w-md font-display text-[clamp(24px,6.5vw,32px)] leading-tight font-extrabold tracking-[-0.02em]">
        {isDone ? finished?.title : title}
      </h2>

      <div className="relative my-3.5 aspect-square w-[min(74vw,300px)]">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90">
          <circle cx="100" cy="100" r="90" fill="none" strokeWidth="7" className="stroke-line" />
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fraction)}
            className="stroke-acc"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <b
            className={`tabular font-display text-[clamp(48px,15vw,64px)] leading-none font-extrabold tracking-[-0.03em] ${
              isDone ? 'text-acc' : run.paused ? 'opacity-45' : ''
            }`}
          >
            {isDone ? 'Pronto' : formatCountdown(left)}
          </b>
          <span className="mt-2 text-sm text-mute">
            {isDone ? 'marcada como feita' : `de ${Math.round(run.total / 60_000)} min`}
          </span>
        </div>
      </div>

      <div className="flex w-[min(100%,340px)] gap-2.5">
        {!isDone && (
          <button className="h-13 flex-1 rounded-2xl bg-soft font-semibold" onClick={actions.togglePause}>
            {run.paused ? 'Continuar' : 'Pausar'}
          </button>
        )}
        <button
          className="h-13 flex-1 rounded-2xl bg-acc font-semibold text-on-acc"
          onClick={() => (isDone ? actions.openFocus(false) : actions.finishTimer())}
        >
          {isDone ? 'Fechar' : 'Concluir'}
        </button>
      </div>
      {!isDone && (
        <>
          <button className="p-2.5 text-[15px] text-mute" onClick={actions.cancelTimer}>
            Cancelar timer
          </button>
          <p className="max-w-[300px] text-[13px] text-mute">Deixe esta tela aberta para ouvir o apito no fim.</p>
        </>
      )}
    </div>
  )
}
