import { useEffect, type ReactNode } from 'react'

/** Bottom sheet with a dimmed backdrop. Closes on backdrop tap and Escape. */
export const Sheet = ({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-20" role="dialog" aria-modal aria-label={label}>
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="animate-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[92svh] max-w-[560px] overflow-auto border-t border-rule bg-paper px-[max(5vw,20px)] pt-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
        {children}
      </div>
    </div>
  )
}
