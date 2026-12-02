import { useState } from 'react'
import { APP_NAME } from '../config'
import { driveConfigured } from '../env'
import { chooseMode } from '../sync'
import { HankoSeal } from './icons'

export const Welcome = () => {
  const [error, setError] = useState('')
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-[560px] flex-col px-page pt-[calc(env(safe-area-inset-top)+28px)] pb-[calc(env(safe-area-inset-bottom)+28px)] wide:grid wide:max-w-[960px] wide:grid-cols-[1.25fr_1fr] wide:items-center wide:gap-10 lg:gap-16 compact-land:pt-[calc(env(safe-area-inset-top)+16px)] compact-land:pb-[calc(env(safe-area-inset-bottom)+16px)]">
      {/* a notebook cover: ruled page with the vermilion margin and hanko seal */}
      <div className="relative flex flex-1 flex-col justify-center border-y border-rule bg-[repeating-linear-gradient(transparent_0_39px,var(--rule)_39px_40px)] py-10 pl-14 pr-4 before:absolute before:inset-y-0 before:left-8 before:w-px before:bg-margin wide:min-h-[340px] compact-land:min-h-0 compact-land:py-6">
        <HankoSeal className="absolute top-4 right-4 h-8 w-7 text-seal opacity-90 compact-land:h-6 compact-land:w-5" />
        <p className="mb-2 font-mono text-[11px] tracking-[0.14em] text-mute uppercase">日记 · daily notebook</p>
        <h1 className="font-serif text-[clamp(56px,16vw,84px)] leading-[0.95] tracking-[-0.02em] wide:text-[clamp(56px,7vw,92px)] compact-land:text-[44px]">{APP_NAME}</h1>
        <p className="mt-5 compact-land:mt-3 max-w-[17em] text-[17px] leading-[40px] text-mute">
          One page a day. <span className="marker text-ink">A timer</span> when you need focus.
        </p>
      </div>

      <div className="mt-8 space-y-2.5 wide:mt-0">
        {driveConfigured && (
          <button
            className="h-14 compact-land:h-12 w-full bg-ink font-medium text-paper transition-opacity hover:opacity-90"
            onClick={() => chooseMode('google').catch(() => setError('Could not sign in with Google.'))}
          >
            Continue with Google
          </button>
        )}
        <button
          className={`h-14 compact-land:h-12 w-full font-medium transition-colors ${driveConfigured ? 'border border-ink hover:bg-wash' : 'bg-ink text-paper hover:opacity-90'}`}
          onClick={() => void chooseMode('local')}
        >
          Use without an account
        </button>
        {error && <p className="text-center text-sm text-danger">{error}</p>}
        <p className="pt-2 text-center font-mono text-[11px] text-mute">
          {driveConfigured ? 'With Google, your data lives in a file in your own Drive.' : 'Your data stays on this device.'}
        </p>
      </div>
    </main>
  )
}
