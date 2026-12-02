import { useEffect, type ReactNode } from 'react'

/** Bottom sheet on mobile portrait; centered modal dialog on landscape, tablet, and desktop. Closes on backdrop tap and Escape. */
export const Sheet = ({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-20 flex items-end justify-center wide:items-center wide:p-6 compact-land:px-[max(12px,env(safe-area-inset-left))] compact-land:pt-[calc(env(safe-area-inset-top)+12px)] compact-land:pb-[calc(env(safe-area-inset-bottom)+12px)]"
      role="dialog"
      aria-modal
      aria-label={label}
    >
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="animate-sheet wide:animate-dialog relative z-[1] max-h-[92svh] w-full overflow-y-auto border-t border-rule bg-paper px-page pt-5 pb-[calc(20px+env(safe-area-inset-bottom))] wide:max-h-[88svh] wide:max-w-[580px] wide:border wide:border-rule wide:px-7 wide:py-6 wide:shadow-2xl compact-land:max-h-[92svh] compact-land:px-5 compact-land:py-4">
        {children}
      </div>
    </div>
  )
}
