import type { SVGProps } from 'react'

const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const PlayIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </svg>
)
export const CheckIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} strokeWidth={3} aria-hidden {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
)
export const PlusIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} strokeWidth={2.4} aria-hidden {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const ChevronDownIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} strokeWidth={2.2} aria-hidden {...p}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)
export const ChevronLeftIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} strokeWidth={2.2} aria-hidden {...p}>
    <path d="m15 6-6 6 6 6" />
  </svg>
)
export const ChevronRightIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} strokeWidth={2.2} aria-hidden {...p}>
    <path d="m9 6 6 6-6 6" />
  </svg>
)
export const DotsIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}>
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
)
/** Vermilion hanko-style stamp featuring the geometric 日 ("day") mark. */
export const HankoSeal = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 32 36" fill="none" aria-hidden {...p}>
    <rect x="1.25" y="1.25" width="29.5" height="33.5" stroke="currentColor" strokeWidth="2.5" />
    <path d="M9 8.5h14v19H9z" stroke="currentColor" strokeWidth="2.6" />
    <path d="M9 18h14" stroke="currentColor" strokeWidth="2.6" />
  </svg>
)

/** Solid seal with the 周 ("week") mark cut out of the ink. */
export const WeekSeal = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 32 36" fill="none" aria-hidden {...p}>
    <path d="M0 0h32v36H0z" fill="currentColor" />
    <path d="M8 28.5V8h16v20.5M12 12.5h8M11.5 17h9M16 9.5V17M13 21h6v5h-6z" stroke="var(--paper)" strokeWidth="2.1" />
  </svg>
)
/** Round seal with the 月 ("month") mark. */
export const MonthSeal = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden {...p}>
    <circle cx="18" cy="18" r="16.8" />
    <path d="M12 27.5c1.2-2 1.6-4 1.6-6.5V8.5h10.8v19M13.6 14.5h10.8M13.6 20.5h10.8" />
  </svg>
)
export const CloseIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base} strokeWidth={1.8} aria-hidden {...p}>
    <path d="M5 5l14 14M19 5 5 19" />
  </svg>
)
