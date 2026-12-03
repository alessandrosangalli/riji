/**
 * Persistence. Data is always cached in localStorage; in Google mode it is also
 * mirrored to one JSON file in the user's Drive (last write wins, by `updatedAt`).
 */
import { DRIVE_FILE_NAME } from './config'
import { armRunAlarms, disarmAlarm } from './lib/alarm'
import { driveConfigured } from './env'
import { remainingMs } from './lib/schedule'
import { sampleData } from './lib/seed'
import { emptyData, type AppData } from './lib/schema'
import { isNative } from './platform'
import { useStore } from './store'
import * as drive from './storage/drive'
import { clearLocalData, saveLocalData, saveMode, type Mode } from './storage/local'

const PUSH_DELAY = 1200

/** updatedAt of the version known to be in Drive. */
let syncedAt = -1
let pushTimer: ReturnType<typeof setTimeout> | undefined
let busy = false

const setSync = (sync: ReturnType<typeof useStore.getState>['sync']) => useStore.setState({ sync })

const failed = (err: unknown) => {
  if (err instanceof drive.AuthError) setSync('needs-auth')
  else if (!navigator.onLine) setSync('offline')
  else {
    console.error(err)
    setSync('error')
  }
}

/** A usable Google token: in the Android app an expired one is renewed silently. */
const ensureToken = async () => {
  if (drive.hasValidToken()) return
  try {
    await drive.silentSignIn()
  } catch {
    throw new drive.AuthError()
  }
}

const pushNow = async () => {
  clearTimeout(pushTimer)
  const { mode, data } = useStore.getState()
  if (mode !== 'google' || data.updatedAt === syncedAt) return
  if (busy) return schedulePush()
  busy = true
  setSync('syncing')
  try {
    await ensureToken()
    await drive.push(data)
    syncedAt = data.updatedAt
    setSync(useStore.getState().data.updatedAt === syncedAt ? 'saved' : 'syncing')
    if (useStore.getState().data.updatedAt !== syncedAt) schedulePush()
  } catch (err) {
    failed(err)
  } finally {
    busy = false
  }
}

const schedulePush = () => {
  clearTimeout(pushTimer)
  pushTimer = setTimeout(pushNow, PUSH_DELAY)
}

/** Pulls Drive and keeps whichever side changed last. */
const reconcile = async () => {
  if (busy) return
  busy = true
  setSync('syncing')
  try {
    await ensureToken()
    const remote = await drive.pull()
    const local = useStore.getState().data
    if (remote && remote.updatedAt >= local.updatedAt) {
      syncedAt = remote.updatedAt
      if (remote.run && !remote.run.paused) {
        const left = remainingMs(remote.run, Date.now())
        if (left > 0) armRunAlarms(remote.run, remote.tasks.find((t) => t.id === remote.run!.taskId)?.title ?? '')
        else disarmAlarm()
      } else {
        disarmAlarm()
      }
      useStore.setState({ data: remote })
      saveLocalData(remote)
      setSync('saved')
    } else {
      busy = false
      syncedAt = remote?.updatedAt ?? -1
      await pushNow()
    }
  } catch (err) {
    failed(err)
  } finally {
    busy = false
  }
}

/** Call once at startup. */
export const startSync = () => {
  useStore.subscribe((s, prev) => {
    if (s.data === prev.data) return
    saveLocalData(s.data)
    if (s.mode === 'google' && s.data.updatedAt !== syncedAt) schedulePush()
  })

  const { mode } = useStore.getState()
  if (mode === 'google') {
    if (drive.hasValidToken() || isNative) void reconcile()
    else setSync('needs-auth')
  }

  const refresh = () => {
    const s = useStore.getState()
    if (s.mode !== 'google') return
    if (!drive.hasValidToken() && !isNative) return setSync('needs-auth')
    if (s.data.updatedAt !== syncedAt && syncedAt !== -1) void pushNow()
    else void reconcile()
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh())
  window.addEventListener('online', refresh)
}

/** First choice on the welcome screen. */
export const chooseMode = async (mode: Mode) => {
  if (mode === 'local') {
    const data = useStore.getState().data
    if (data.updatedAt === 0) useStore.setState({ data: sampleData() })
    saveMode('local')
    useStore.setState({ mode: 'local', sync: 'off' })
    return
  }
  await connectGoogle()
}

/** Signs in (must be called from a click) and syncs. Local trial data is uploaded if Drive is empty. */
export const connectGoogle = async () => {
  if (!driveConfigured) return
  await drive.signIn(useStore.getState().mode === 'google' ? '' : 'select_account')
  saveMode('google')
  useStore.setState({ mode: 'google' })
  syncedAt = -1
  await reconcile()
}

/** Leaves Google mode. Data stays on this device in local mode. */
export const disconnectGoogle = () => {
  drive.signOut()
  saveMode('local')
  syncedAt = -1
  useStore.setState({ mode: 'local', sync: 'off', settingsOpen: false })
}

/** Back to the welcome screen with nothing stored on this device. */
export const resetDevice = () => {
  drive.signOut()
  clearLocalData()
  saveMode(null)
  syncedAt = -1
  useStore.setState({ mode: null, data: emptyData(), sync: 'off', settingsOpen: false })
}

export const exportJson = async (data: AppData) => {
  if (isNative) {
    // a download link does nothing inside the app: write a file and open the share sheet
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const { uri } = await Filesystem.writeFile({
      path: DRIVE_FILE_NAME,
      data: JSON.stringify(data, null, 2),
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    })
    await Share.share({ title: DRIVE_FILE_NAME, files: [uri] })
    return
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = DRIVE_FILE_NAME
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
