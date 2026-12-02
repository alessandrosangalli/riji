/**
 * Google Drive storage: one JSON file in the user's own Drive.
 *
 * Uses Google Identity Services (token model) + Drive REST via fetch. Scope is
 * `drive.file`, so the app can only see files it created itself, and no API key is needed.
 */
import { registerPlugin } from '@capacitor/core'
import { DRIVE_FILE_NAME, STORAGE_PREFIX } from '../config'
import { GOOGLE_CLIENT_ID } from '../env'
import { parseData, type AppData } from '../lib/schema'
import { isNative } from '../platform'

const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const FILE_NAME = DRIVE_FILE_NAME
const APP_TAG = `${STORAGE_PREFIX}-app`
const TOKEN_KEY = `${STORAGE_PREFIX}.google.token`
const FILE_KEY = `${STORAGE_PREFIX}.google.fileId`
const ACCOUNT_KEY = `${STORAGE_PREFIX}.google.email`

const SilentAuth = registerPlugin<{
  authorize(options: { scope: string; email?: string }): Promise<{ accessToken: string }>
  clearToken(options: { token: string }): Promise<void>
}>('SilentAuth')

export class AuthError extends Error {
  constructor() {
    super('Google session expired')
  }
}

type Token = { value: string; exp: number }

let token: Token | null = (() => {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as Token | null
    return t && t.exp > Date.now() ? t : null
  } catch {
    return null
  }
})()
let fileId: string | null = (() => {
  try {
    return localStorage.getItem(FILE_KEY)
  } catch {
    return null
  }
})()
let accountEmail: string | null = (() => {
  try {
    return localStorage.getItem(ACCOUNT_KEY)
  } catch {
    return null
  }
})()

const remember = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

export const hasValidToken = () => !!token && token.exp > Date.now() + 30_000

let gisPromise: Promise<void> | null = null
const loadGis = () =>
  (gisPromise ??= new Promise<void>((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve()
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      gisPromise = null
      reject(new Error('Could not load Google sign-in'))
    }
    document.head.appendChild(s)
  }))

/**
 * Opens Google's consent popup. Call it from a click handler, or browsers block the popup.
 * `prompt: ''` skips the account chooser when the user already granted access.
 */
export const signIn = async (prompt: '' | 'select_account' = ''): Promise<void> => {
  if (isNative) return nativeSignIn(true)
  await loadGis()
  await new Promise<void>((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) return reject(new Error(resp.error ?? 'Sign-in cancelled'))
        setToken(resp.access_token, Number(resp.expires_in) || 3600)
        resolve()
      },
      error_callback: (err) => reject(new Error(err.message ?? err.type ?? 'Sign-in cancelled')),
    })
    client.requestAccessToken({ prompt })
  })
}

const setToken = (value: string, seconds: number) => {
  token = { value, exp: Date.now() + seconds * 1000 }
  remember(TOKEN_KEY, JSON.stringify(token))
}

/**
 * Android: native Google sign-in (Credential Manager + AuthorizationClient). The web popup
 * flow is not allowed inside apps.
 */
let nativeReady: Promise<void> | null = null
const nativeSignIn = async (interactive: boolean) => {
  const { SocialLogin } = await import('@capgo/capacitor-social-login')
  nativeReady ??= SocialLogin.initialize({ google: { webClientId: GOOGLE_CLIENT_ID } })
  await nativeReady
  const res = await SocialLogin.login({
    provider: 'google',
    options: interactive
      ? { scopes: [SCOPE] }
      : { scopes: [SCOPE], style: 'bottom', filterByAuthorizedAccounts: true, autoSelectEnabled: true },
  })
  const access = 'accessToken' in res.result ? res.result.accessToken?.token : undefined
  if (!access) throw new Error('Google did not return an access token')
  const email = 'profile' in res.result ? res.result.profile?.email : undefined
  if (email) {
    accountEmail = email
    remember(ACCOUNT_KEY, email)
  }
  setToken(access, 55 * 60) // Google tokens last an hour
}

let silentPromise: Promise<void> | null = null
/**
 * Renews the token without UI where the platform allows it (the Android app).
 * Calls Play Services' AuthorizationClient directly so Credential Manager's
 * bottom sheet never appears; falls back to Credential Manager only if needed.
 */
export const silentSignIn = async () => {
  if (!isNative) throw new AuthError()
  if (silentPromise) return silentPromise
  silentPromise = (async () => {
    try {
      const { accessToken } = await SilentAuth.authorize({
        scope: SCOPE,
        ...(accountEmail ? { email: accountEmail } : {}),
      })
      setToken(accessToken, 55 * 60)
      return
    } catch {
      // Fall back to Credential Manager (e.g. before an account is cached).
    }
    await nativeSignIn(false)
  })().finally(() => {
    silentPromise = null
  })
  return silentPromise
}

export const signOut = () => {
  if (isNative) {
    if (token?.value) void SilentAuth.clearToken({ token: token.value }).catch(() => {})
    void import('@capgo/capacitor-social-login').then(({ SocialLogin }) => SocialLogin.logout({ provider: 'google' })).catch(() => {})
  } else if (token && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(token.value, () => {})
  }
  token = null
  fileId = null
  accountEmail = null
  remember(TOKEN_KEY, null)
  remember(FILE_KEY, null)
  remember(ACCOUNT_KEY, null)
}

const api = async (url: string, init: RequestInit = {}, retried = false): Promise<Response> => {
  if (!hasValidToken()) throw new AuthError()
  const used = token!.value
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${used}`)
  const res = await fetch(url, { ...init, headers })
  if (res.status === 401) {
    token = null
    remember(TOKEN_KEY, null)
    if (isNative && !retried) {
      await SilentAuth.clearToken({ token: used }).catch(() => {})
      try {
        await silentSignIn()
      } catch {
        throw new AuthError()
      }
      return api(url, init, true)
    }
    throw new AuthError()
  }
  return res
}

const findFile = async (): Promise<string | null> => {
  const q = `name='${FILE_NAME}' and trashed=false and appProperties has { key='app' and value='${APP_TAG}' }`
  const res = await api(
    `https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&orderBy=modifiedTime desc&q=${encodeURIComponent(q)}`,
  )
  if (!res.ok) throw new Error(`Drive list ${res.status}`)
  const json = (await res.json()) as { files?: { id: string }[] }
  return json.files?.[0]?.id ?? null
}

const resolveFileId = async () => {
  if (!fileId) {
    fileId = await findFile()
    remember(FILE_KEY, fileId)
  }
  return fileId
}

/** Reads the data file. Returns null when the user has none yet. */
export const pull = async (): Promise<AppData | null> => {
  const id = await resolveFileId()
  if (!id) return null
  const res = await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)
  if (res.status === 404) {
    fileId = null
    remember(FILE_KEY, null)
    return null
  }
  if (!res.ok) throw new Error(`Drive read ${res.status}`)
  return parseData(await res.json())
}

/** Writes the data file, creating it on first use. */
export const push = async (data: AppData): Promise<void> => {
  const body = JSON.stringify(data)
  const id = await resolveFileId()
  if (id) {
    const res = await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    if (res.ok) return
    if (res.status !== 404) throw new Error(`Drive write ${res.status}`)
    fileId = null // deleted in Drive: create it again
  }
  const form = new FormData()
  const meta = { name: FILE_NAME, mimeType: 'application/json', appProperties: { app: APP_TAG } }
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }))
  form.append('file', new Blob([body], { type: 'application/json' }))
  const res = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    body: form,
  })
  if (!res.ok) throw new Error(`Drive create ${res.status}`)
  fileId = ((await res.json()) as { id: string }).id
  remember(FILE_KEY, fileId)
}
