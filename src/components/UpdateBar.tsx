import { installUpdate } from '../native/updater'
import { useStore } from '../store'

/** One quiet line above the day when a new version of the Android app is out. */
export const UpdateBar = () => {
  const update = useStore((s) => s.update)
  if (!update) return null
  const busy = update.progress !== null
  return (
    <div className="mx-auto flex max-w-[560px] items-center gap-3 border-b border-rule px-[max(5vw,16px)] pt-[calc(env(safe-area-inset-top)+10px)] pb-2.5 font-mono text-[12px]">
      <span className="flex-1 text-mute">
        {update.error ?? (busy ? `Downloading ${update.version}… ${Math.round((update.progress ?? 0) * 100)}%` : `Riji ${update.version} is available`)}
      </span>
      {!busy && (
        <>
          <button className="py-1 text-mute hover:text-ink" onClick={() => useStore.setState({ update: null })}>
            Later
          </button>
          <button className="py-1 text-ink underline decoration-marker decoration-2 underline-offset-4" onClick={() => void installUpdate()}>
            {update.error ? 'Retry' : 'Install'}
          </button>
        </>
      )}
    </div>
  )
}
