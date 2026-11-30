import { connectGoogle } from '../sync'
import { showToast, useStore } from '../store'

/** Quiet sync state next to the date. Only speaks up when something needs the user. */
export const SyncBadge = () => {
  const sync = useStore((s) => s.sync)
  if (sync === 'off' || sync === 'saved') return null
  if (sync === 'syncing') return <span aria-label="Sincronizando" className="size-1.5 animate-pulse rounded-full bg-acc" />
  if (sync === 'needs-auth')
    return (
      <button
        className="rounded-full bg-acc px-2.5 py-0.5 text-[13px] font-semibold text-on-acc"
        onClick={() => connectGoogle().catch(() => showToast('Não foi possível conectar ao Google'))}
      >
        Reconectar
      </button>
    )
  return <span className="text-[13px]">{sync === 'offline' ? 'offline' : 'erro ao salvar'}</span>
}
