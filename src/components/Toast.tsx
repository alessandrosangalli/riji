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
      className={`fixed left-1/2 z-30 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-4 rounded-2xl bg-ink px-4 py-3 text-[15px] text-bg shadow-lg ${
        lifted ? 'bottom-[calc(170px+env(safe-area-inset-bottom))]' : 'bottom-[calc(96px+env(safe-area-inset-bottom))]'
      }`}
    >
      <span className="truncate">{toast.message}</span>
      {toast.undo && (
        <button
          className="shrink-0 font-semibold text-acc"
          onClick={() => {
            toast.undo?.()
            useStore.setState({ toast: null })
          }}
        >
          Desfazer
        </button>
      )}
    </div>
  )
}
