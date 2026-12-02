// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authorizeMock = vi.fn()
const clearTokenMock = vi.fn()
const socialInitMock = vi.fn()
const socialLoginMock = vi.fn()
const socialLogoutMock = vi.fn()

vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    authorize: authorizeMock,
    clearToken: clearTokenMock,
  }),
}))

vi.mock('@capgo/capacitor-social-login', () => ({
  SocialLogin: {
    initialize: socialInitMock,
    login: socialLoginMock,
    logout: socialLogoutMock,
  },
}))

vi.mock('../platform', () => ({ isNative: true }))

describe('drive native silent auth', () => {
  beforeEach(() => {
    vi.resetModules()
    localStorage.clear()
    authorizeMock.mockReset()
    clearTokenMock.mockReset().mockResolvedValue(undefined)
    socialInitMock.mockReset().mockResolvedValue(undefined)
    socialLoginMock.mockReset()
    socialLogoutMock.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renews silently via SilentAuth without invoking SocialLogin', async () => {
    authorizeMock.mockResolvedValueOnce({ accessToken: 'fresh-token' })
    const drive = await import('./drive')

    await drive.silentSignIn()

    expect(authorizeMock).toHaveBeenCalledWith({
      scope: 'https://www.googleapis.com/auth/drive.file',
    })
    expect(socialLoginMock).not.toHaveBeenCalled()
    expect(drive.hasValidToken()).toBe(true)
  })

  it('persists account email from interactive signIn and passes it to SilentAuth', async () => {
    socialLoginMock.mockResolvedValueOnce({
      result: {
        accessToken: { token: 'initial-token' },
        profile: { email: 'user@example.com' },
      },
    })
    authorizeMock.mockResolvedValueOnce({ accessToken: 'renewed-token' })

    const drive = await import('./drive')
    await drive.signIn()
    await drive.silentSignIn()

    expect(authorizeMock).toHaveBeenCalledWith({
      scope: 'https://www.googleapis.com/auth/drive.file',
      email: 'user@example.com',
    })
  })

  it('falls back to SocialLogin when SilentAuth rejects and caches email for next renewal', async () => {
    authorizeMock.mockRejectedValueOnce(new Error('RESOLUTION_REQUIRED'))
    socialLoginMock.mockResolvedValueOnce({
      result: {
        accessToken: { token: 'fallback-token' },
        profile: { email: 'fallback@example.com' },
      },
    })
    authorizeMock.mockResolvedValueOnce({ accessToken: 'silent-after-fallback' })

    const drive = await import('./drive')
    await drive.silentSignIn()
    expect(socialLoginMock).toHaveBeenCalledTimes(1)

    await drive.silentSignIn()
    expect(authorizeMock).toHaveBeenLastCalledWith({
      scope: 'https://www.googleapis.com/auth/drive.file',
      email: 'fallback@example.com',
    })
    expect(socialLoginMock).toHaveBeenCalledTimes(1)
  })

  it('deduplicates concurrent silentSignIn calls', async () => {
    let resolveAuth!: (v: { accessToken: string }) => void
    authorizeMock.mockImplementationOnce(
      () => new Promise<{ accessToken: string }>((r) => (resolveAuth = r)),
    )

    const drive = await import('./drive')
    const p1 = drive.silentSignIn()
    const p2 = drive.silentSignIn()
    resolveAuth({ accessToken: 'shared-token' })
    await Promise.all([p1, p2])

    expect(authorizeMock).toHaveBeenCalledTimes(1)
  })

  it('clears cached token, renews silently, and retries once on 401', async () => {
    authorizeMock
      .mockResolvedValueOnce({ accessToken: 'stale-token' })
      .mockResolvedValueOnce({ accessToken: 'new-token' })

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const drive = await import('./drive')
    await drive.silentSignIn()
    const result = await drive.pull()

    expect(result).toBeNull()
    expect(clearTokenMock).toHaveBeenCalledWith({ token: 'stale-token' })
    expect(authorizeMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('throws AuthError instead of looping if retry also returns 401', async () => {
    authorizeMock
      .mockResolvedValueOnce({ accessToken: 'bad-1' })
      .mockResolvedValueOnce({ accessToken: 'bad-2' })

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)

    const drive = await import('./drive')
    await drive.silentSignIn()

    await expect(drive.pull()).rejects.toBeInstanceOf(drive.AuthError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('clears token and saved email on signOut', async () => {
    socialLoginMock.mockResolvedValueOnce({
      result: {
        accessToken: { token: 'tok-123' },
        profile: { email: 'user@example.com' },
      },
    })

    const drive = await import('./drive')
    await drive.signIn()
    drive.signOut()

    expect(drive.hasValidToken()).toBe(false)
    expect(clearTokenMock).toHaveBeenCalledWith({ token: 'tok-123' })
    expect(localStorage.getItem('riji.google.email')).toBeNull()
  })
})
