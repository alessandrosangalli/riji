import { STORAGE_PREFIX } from '../config'
import { parseData, type AppData } from '../lib/schema'

const DATA_KEY = `${STORAGE_PREFIX}.data.v1`
const MODE_KEY = `${STORAGE_PREFIX}.mode`

export type Mode = 'local' | 'google'

export const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* storage full or blocked */
  }
}

export const loadLocalData = (): AppData | null => {
  const raw = read(DATA_KEY)
  if (!raw) return null
  try {
    return parseData(JSON.parse(raw))
  } catch {
    return null
  }
}

export const saveLocalData = (data: AppData) => write(DATA_KEY, JSON.stringify(data))
export const clearLocalData = () => write(DATA_KEY, null)

export const loadMode = (): Mode | null => {
  const m = read(MODE_KEY)
  return m === 'local' || m === 'google' ? m : null
}
export const saveMode = (mode: Mode | null) => write(MODE_KEY, mode)
