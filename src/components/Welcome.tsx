import { useState } from 'react'
import { APP_NAME } from '../config'
import { driveConfigured } from '../env'
import { chooseMode } from '../sync'

export const Welcome = () => {
  const [error, setError] = useState('')
  return (
    <main className="mx-auto flex min-h-svh max-w-[560px] flex-col px-[max(6vw,20px)] pt-[calc(env(safe-area-inset-top)+28px)] pb-[calc(env(safe-area-inset-bottom)+28px)]">
      {/* a notebook cover: ruled page with the red margin */}
      <div className="relative flex flex-1 flex-col justify-center border-y border-rule bg-[repeating-linear-gradient(transparent_0_39px,var(--rule)_39px_40px)] py-10 pl-14 before:absolute before:inset-y-0 before:left-8 before:w-px before:bg-margin">
        <h1 className="font-serif text-[clamp(64px,19vw,96px)] leading-[0.9]">{APP_NAME}</h1>
        <p className="mt-5 max-w-[17em] text-[17px] leading-[40px] text-mute">
          One page a day. <span className="marker text-ink">A timer</span> when you need focus.
        </p>
      </div>

      <div className="mt-8 space-y-2">
        {driveConfigured && (
          <button
            className="h-14 w-full bg-ink font-medium text-paper"
            onClick={() => chooseMode('google').catch(() => setError('Could not sign in with Google.'))}
          >
            Continue with Google
          </button>
        )}
        <button
          className={`h-14 w-full font-medium ${driveConfigured ? 'border border-ink' : 'bg-ink text-paper'}`}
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
