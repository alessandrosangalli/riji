/** Android-only wiring: notifications, reminders kept in step with the tasks, back button. */
import { App } from '@capacitor/app'
import { armRunAlarms } from '../lib/alarm'
import { remainingMs } from '../lib/schedule'
import { actions, useStore } from '../store'
import { setupNotifications, syncReminders } from './notifications'
import { checkForUpdate } from './updater'

export const startNative = async () => {
  void checkForUpdate(true)
  void App.addListener('resume', () => void checkForUpdate())

  // Back closes whatever is on top before leaving the app.
  void App.addListener('backButton', () => {
    const s = useStore.getState()
    if (s.editing) actions.closeEditor()
    else if (s.settingsOpen) actions.openSettings(false)
    else if (s.focusOpen) actions.openFocus(false)
    else void App.minimizeApp()
  })

  const { data } = useStore.getState()
  if (data.run && !data.run.paused) {
    const left = remainingMs(data.run, Date.now())
    if (left > 0) armRunAlarms(data.run, data.tasks.find((t) => t.id === data.run!.taskId)?.title ?? '')
  }

  try {
    await setupNotifications()
  } catch (err) {
    console.error('notifications unavailable', err)
    return
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const resync = () => {
    clearTimeout(timer)
    timer = setTimeout(() => void syncReminders(useStore.getState().data).catch(console.error), 400)
  }
  useStore.subscribe((s, prev) => {
    const d = s.data, p = prev.data
    if (d.tasks !== p.tasks || d.skipped !== p.skipped || d.done !== p.done || s.mode !== prev.mode) resync()
  })
  resync()
  // the window of scheduled reminders rolls forward each time the app comes back
  void App.addListener('resume', resync)
}
