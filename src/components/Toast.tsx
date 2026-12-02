import { useEffect } from 'react'
import { useStore } from '../store'

export const Toast = () => {
  const toast = useStore((s) => s.toast)
  const lifted = useStore((s) => !!s.data.run && !s.focusOpen)

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => useStore.setState({ toast: null }), 4000)
    return () => clearTimeout(id)
  }, [toast])

  if (!toast) return null
  return (
    <div
      role="status"
      className={`fixed left-[max(16px,env(safe-area-inset-left))] z-30 flex max-w-[calc(100vw-96px)] items-center gap-5 bg-ink px-4 py-3 text-[15px] text-paper wide:right-[max(var(--page-pad),env(safe-area-inset-right))] wide:left-auto wide:max-w-[420px] ${
        lifted
          ? 'bottom-[calc(88px+env(safe-area-inset-bottom))] compact-land:bottom-[calc(64px+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(22px+env(safe-area-inset-bottom))] compact-land:bottom-[calc(14px+env(safe-area-inset-bottom))]'
      }`}
    >
      <span className="truncate">{toast.message}</span>
      {toast.undo && (
        <button
          className="shrink-0 underline decoration-marker decoration-2 underline-offset-4"
          onClick={() => {
            toast.undo?.()
            useStore.setState({ toast: null })
          }}
        >
          Undo
        </button>
      )}
    </div>
  )
}
