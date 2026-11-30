import { useEffect, useState } from 'react'

/** Current time, refreshed every `ms` while `active`. */
export const useNow = (active: boolean, ms = 250) => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [active, ms])
  return now
}
