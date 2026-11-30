export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const
/** Weekdays in display order, Monday first. 0 = Sunday, like Date#getDay. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day as YYYY-MM-DD. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const parseDayKey = (key: string) => {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export const todayKey = () => dayKey(new Date())

/** Monday of the week containing `d`. */
export const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))

/** "November 30" */
export const formatMonthDay = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()}`

/** mm:ss, or h:mm:ss from one hour up. Rounds up so 00:00 only shows at the end. */
export const formatCountdown = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
