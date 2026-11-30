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
      className={`fixed left-[max(5vw,16px)] z-30 flex max-w-[calc(100vw-120px)] items-center gap-5 bg-ink px-4 py-3 text-[15px] text-paper ${
        lifted ? 'bottom-[calc(88px+env(safe-area-inset-bottom))]' : 'bottom-[calc(22px+env(safe-area-inset-bottom))]'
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
