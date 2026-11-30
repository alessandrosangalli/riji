import { useState } from 'react'
import { driveConfigured } from '../env'
import { connectGoogle, disconnectGoogle, exportJson, resetDevice } from '../sync'
import { actions, showToast, useStore } from '../store'
import { Sheet } from './Sheet'

const row = 'flex h-13 w-full items-center justify-between rounded-2xl bg-soft px-4 text-left font-medium'

export const SettingsSheet = () => {
  const open = useStore((s) => s.settingsOpen)
  const mode = useStore((s) => s.mode)
  const sync = useStore((s) => s.sync)
  const [confirmReset, setConfirmReset] = useState(false)
  if (!open) return null
  const close = () => {
    setConfirmReset(false)
    actions.openSettings(false)
  }

  return (
    <Sheet onClose={close} label="Ajustes">
      <h2 className="font-display text-2xl font-extrabold tracking-[-0.02em]">Ajustes</h2>
      <p className="mt-1 mb-5 text-[15px] text-mute">
        {mode === 'google'
          ? `Salvando no seu Google Drive, no arquivo Tarefas.json.${sync === 'needs-auth' ? ' Sessão expirada.' : ''}`
          : 'Sem login. Tudo fica só neste aparelho.'}
      </p>

      <div className="space-y-2">
        {mode === 'google' ? (
          <>
            {sync === 'needs-auth' && (
              <button className={`${row} bg-acc text-on-acc`} onClick={() => connectGoogle().catch(() => showToast('Não foi possível conectar'))}>
                Reconectar ao Google
              </button>
            )}
            <button className={row} onClick={disconnectGoogle}>
              Sair do Google <span className="text-sm text-mute">dados ficam aqui</span>
            </button>
          </>
        ) : (
          <button
            className={`${row} disabled:opacity-50`}
            disabled={!driveConfigured}
            onClick={() =>
              connectGoogle()
                .then(() => {
                  close()
                  showToast('Conectado ao Google Drive')
                })
                .catch(() => showToast('Não foi possível conectar'))
            }
          >
            Salvar no Google Drive <span className="text-sm text-mute">{driveConfigured ? 'entrar' : 'em breve'}</span>
          </button>
        )}
        <button className={row} onClick={() => exportJson(useStore.getState().data)}>
          Exportar dados <span className="text-sm text-mute">.json</span>
        </button>
        <button
          className={`${row} ${confirmReset ? 'bg-danger text-bg' : 'text-danger'}`}
          onClick={() => (confirmReset ? resetDevice() : setConfirmReset(true))}
        >
          {confirmReset ? 'Toque de novo para apagar' : 'Apagar dados deste aparelho'}
        </button>
      </div>
    </Sheet>
  )
}
