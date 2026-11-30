import { connectGoogle } from '../sync'
import { showToast, useStore } from '../store'

/** Quiet sync state next to the date. Only speaks up when something needs the user. */
export const SyncBadge = () => {
  const sync = useStore((s) => s.sync)
  if (sync === 'off' || sync === 'saved') return null
  if (sync === 'syncing') return <span aria-label="Syncing" className="size-1.5 animate-pulse bg-mute" />
  if (sync === 'needs-auth')
    return (
      <button
        className="text-ink underline decoration-marker decoration-2 underline-offset-4"
        onClick={() => connectGoogle().catch(() => showToast('Could not connect to Google'))}
      >
        Reconnect
      </button>
    )
  return <span className="text-danger">{sync === 'offline' ? 'offline' : 'not saved'}</span>
}
