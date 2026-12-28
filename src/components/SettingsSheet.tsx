import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { DRIVE_FILE_NAME } from '../config'
import { driveConfigured } from '../env'
import { DOW, formatMonthDay, parseDayKey, todayKey } from '../lib/date'
import { rewardSoundOn, setRewardSound } from '../lib/reward'
import { skippedFrom } from '../lib/schedule'
import { parseData } from '../lib/schema'
import { connectGoogle, disconnectGoogle, exportJson, resetDevice } from '../sync'
import { actions, showToast, useStore } from '../store'
import { Sheet } from './Sheet'

const Row = ({ onClick, hint, danger, disabled, children }: { onClick: () => void; hint?: string; danger?: boolean; disabled?: boolean; children: ReactNode }) => (
  <button
    disabled={disabled}
    onClick={onClick}
    className={`flex h-14 w-full items-center justify-between border-b border-rule text-left text-[16px] disabled:opacity-40 ${danger ? 'text-danger' : 'hover:bg-wash'}`}
  >
    {children}
    {hint && <span className="font-mono text-[12px] text-mute">{hint}</span>}
  </button>
)

export const SettingsSheet = () => {
  const open = useStore((s) => s.settingsOpen)
  const mode = useStore((s) => s.mode)
  const sync = useStore((s) => s.sync)
  const [confirmReset, setConfirmReset] = useState(false)
  const [rewardSound, setRewardSoundState] = useState(rewardSoundOn)
  const fileInput = useRef<HTMLInputElement>(null)
  if (!open) return null
  const close = () => {
    setConfirmReset(false)
    actions.openSettings(false)
  }
  const importFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    let data = null
    try {
      data = parseData(JSON.parse(await file.text()))
    } catch {
      /* not JSON */
    }
    if (data) actions.importData(data)
    else showToast('That file is not a Riji export')
  }
  const connect = () =>
    connectGoogle()
      .then(() => {
        close()
        showToast('Connected to Google Drive')
      })
      .catch(() => showToast('Could not connect to Google'))

  return (
    <Sheet onClose={close} label="Settings">
      <div className="flex items-baseline justify-between">
        <h2 className="font-serif text-[32px] leading-none">Settings</h2>
        <button type="button" className="py-2 text-[15px] text-mute underline-offset-4 hover:text-ink hover:underline" onClick={close}>
          Close
        </button>
      </div>
      <p className="mt-2 mb-5 text-[15px] text-mute">
        {mode === 'google'
          ? `Saved to your Google Drive as ${DRIVE_FILE_NAME}.${sync === 'needs-auth' ? ' Session expired.' : ''}`
          : 'No account. Everything stays on this device.'}
      </p>

      <SkippedList />

      <div className="border-t border-rule">
        {mode === 'google' ? (
          <>
            {sync === 'needs-auth' && (
              <Row onClick={connect} hint="sign in">
                Reconnect Google
              </Row>
            )}
            <Row onClick={disconnectGoogle} hint="data stays here">
              Sign out of Google
            </Row>
          </>
        ) : (
          <Row onClick={connect} disabled={!driveConfigured} hint={driveConfigured ? 'sign in' : 'soon'}>
            Save to Google Drive
          </Row>
        )}
        <Row
          onClick={() => {
            setRewardSound(!rewardSound)
            setRewardSoundState(!rewardSound)
          }}
          hint={rewardSound ? 'on' : 'off'}
        >
          Completion sounds
        </Row>
        <Row onClick={() => void exportJson(useStore.getState().data).catch(() => {})} hint=".json">
          Export data
        </Row>
        <Row onClick={() => fileInput.current?.click()} hint="replaces current">
          Import data
        </Row>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={importFile} />
        <Row danger onClick={() => (confirmReset ? resetDevice() : setConfirmReset(true))}>
          {confirmReset ? 'Tap again to erase' : 'Erase data on this device'}
        </Row>
      </div>
    </Sheet>
  )
}

/** Days and tasks set aside from today on, each with a way back. Hidden from the day pages. */
const SkippedList = () => {
  const data = useStore((s) => s.data)
  const today = todayKey()
  const items = skippedFrom(data, today)
  if (!items.length) return null
  const labelFor = (k: string) => {
    if (k === today) return 'Today'
    const d = parseDayKey(k)
    return `${DOW[d.getDay()]} ${formatMonthDay(d)}`
  }
  return (
    <section className="mb-6">
      <p className="mb-2 font-mono text-[11px] text-mute">Skipped</p>
      <ul className="border-t border-rule">
        {items.map(({ key, keys, task }) => (
          <li key={`${key}-${task?.id ?? '*'}`} className="flex min-h-14 items-center justify-between gap-3 border-b border-rule">
            <div className="flex min-w-0 flex-col py-2">
              <span className="text-[16px] [overflow-wrap:anywhere]">{task ? task.title : 'Whole day'}</span>
              <span className="font-mono text-[12px] text-mute">
                {keys.length > 1 ? `${labelFor(key)} – ${labelFor(keys.at(-1)!)}` : labelFor(key)}
              </span>
            </div>
            <button
              className="h-10 shrink-0 px-1 font-mono text-[12px] text-mute underline underline-offset-4 hover:text-ink"
              onClick={() => (task ? actions.unskipTask(task.id, keys) : actions.unskipDay(key))}
            >
              Restore
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
