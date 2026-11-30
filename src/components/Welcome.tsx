import { useState } from 'react'
import { driveConfigured } from '../env'
import { chooseMode } from '../sync'

export const Welcome = () => {
  const [error, setError] = useState('')
  return (
    <main className="mx-auto flex min-h-svh max-w-[560px] flex-col justify-end px-[max(5vw,16px)] pt-[calc(env(safe-area-inset-top)+40px)] pb-[calc(env(safe-area-inset-bottom)+32px)]">
      <div className="mb-auto pt-[12svh]">
        <div className="mb-8 size-14 rounded-full border-[6px] border-acc" aria-hidden />
        <h1 className="font-display text-[clamp(44px,13vw,64px)] leading-none font-extrabold tracking-[-0.03em]">Tarefas</h1>
        <p className="mt-3 max-w-xs text-lg text-mute">Seu dia, uma lista. Com timer quando precisa de foco.</p>
      </div>

      <div className="space-y-2.5">
        {driveConfigured && (
          <button
            className="h-14 w-full rounded-2xl bg-ink font-semibold text-bg"
            onClick={() => chooseMode('google').catch(() => setError('Não foi possível entrar com o Google.'))}
          >
            Entrar com Google
          </button>
        )}
        <button
          className={`h-14 w-full rounded-2xl font-semibold ${driveConfigured ? 'bg-soft' : 'bg-ink text-bg'}`}
          onClick={() => void chooseMode('local')}
        >
          Usar sem login
        </button>
        {error && <p className="text-center text-sm text-danger">{error}</p>}
        <p className="pt-2 text-center text-[13px] text-mute">
          {driveConfigured
            ? 'Com Google, seus dados ficam num arquivo no seu próprio Drive. Sem login, só neste aparelho.'
            : 'Sem login, seus dados ficam só neste aparelho.'}
        </p>
      </div>
    </main>
  )
}
