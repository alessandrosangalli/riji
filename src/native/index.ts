/** Android-only wiring: notifications, reminders kept in step with the tasks, home widget, back button. */
import { App } from '@capacitor/app'
import { armRunAlarms } from '../lib/alarm'
import { remainingMs, runTitle } from '../lib/schedule'
import { actions, useStore } from '../store'
import { setupNotifications, syncReminders } from './notifications'
import { checkForUpdate } from './updater'
import { drainWidgetActions, syncWidget } from './widget'

export const startNative = async () => {
  void checkForUpdate(true)
  void App.addListener('resume', () => void checkForUpdate())

  // Back closes whatever is on top before leaving the app.
  void App.addListener('backButton', () => {
    const s = useStore.getState()
    if (s.editing) actions.closeEditor()
    else if (s.settingsOpen) actions.openSettings(false)
    else if (s.focusOpen) actions.openFocus(false)
    else if (s.bookOpen) actions.openBook(false)
    else void App.minimizeApp()
  })

  // Apply any direct actions tapped on the home screen widget before reading or pushing state.
  await drainWidgetActions().catch(console.error)

  const { data } = useStore.getState()
  if (data.run && !data.run.paused) {
    const left = remainingMs(data.run, Date.now())
    if (left > 0) armRunAlarms(data.run, runTitle(data, data.run))
  }

  let widgetTimer: ReturnType<typeof setTimeout> | undefined
  const resyncWidget = () => {
    clearTimeout(widgetTimer)
    widgetTimer = setTimeout(() => void syncWidget(useStore.getState().data).catch(console.error), 150)
  }
  useStore.subscribe((s, prev) => {
    const d = s.data, p = prev.data
    if (d.tasks !== p.tasks || d.skipped !== p.skipped || d.done !== p.done || d.run !== p.run) resyncWidget()
  })
  void syncWidget(useStore.getState().data).catch(console.error)
  void App.addListener('resume', () => {
    void drainWidgetActions()
      .catch(console.error)
      .finally(() => void syncWidget(useStore.getState().data).catch(console.error))
  })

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
