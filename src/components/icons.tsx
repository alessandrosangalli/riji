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

