/** Small ring showing done / total for the selected day. */
export const ProgressRing = ({ done, total }: { done: number; total: number }) => {
  const c = 2 * Math.PI * 22
  const f = total ? done / total : 0
  return (
    <div className="relative size-[52px] shrink-0" aria-label={`${done} de ${total} feitas`}>
      <svg viewBox="0 0 52 52" className="size-full -rotate-90">
        <circle cx="26" cy="26" r="22" fill="none" strokeWidth="4" className="stroke-line" />
        {f > 0 && (
          <circle
            cx="26"
            cy="26"
            r="22"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - f)}
            className="stroke-acc transition-[stroke-dashoffset] duration-500"
          />
        )}
      </svg>
      <span className="tabular absolute inset-0 grid place-items-center font-display text-[13px] font-bold">
        {done}/{total}
      </span>
    </div>
  )
}
