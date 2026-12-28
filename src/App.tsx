import { DayView } from './components/DayView'
import { FocusScreen } from './components/FocusScreen'
import { PlusIcon } from './components/icons'
import { RunningBar } from './components/RunningBar'
import { SealBook } from './components/SealBook'
import { SettingsSheet } from './components/SettingsSheet'
import { TaskSheet } from './components/TaskSheet'
import { Toast } from './components/Toast'
import { UpdateBar } from './components/UpdateBar'
import { Welcome } from './components/Welcome'
import { useTimerWatcher } from './hooks/useTimerWatcher'
import { actions, useStore } from './store'

export const App = () => {
  const mode = useStore((s) => s.mode)
  const barVisible = useStore((s) => !!s.data.run && !s.focusOpen)
  useTimerWatcher()

  if (!mode) return <Welcome />

  return (
    <>
      <UpdateBar />
      <DayView />
      <button
        aria-label="New task"
        onClick={() => actions.openEditor('new')}
        className={`fixed right-[max(16px,env(safe-area-inset-right))] z-[5] grid size-14 place-items-center bg-ink text-paper transition-[bottom,transform] active:scale-95 wide:hidden ${
          barVisible ? 'bottom-[calc(88px+env(safe-area-inset-bottom))]' : 'bottom-[calc(22px+env(safe-area-inset-bottom))]'
        }`}
      >
        <PlusIcon className="size-6" />
      </button>
      <SealBook />
      <RunningBar />
      <FocusScreen />
      <TaskSheet />
      <SettingsSheet />
      <Toast />
    </>
  )
}
