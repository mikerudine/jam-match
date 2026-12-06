import type { Session } from '@supabase/supabase-js'
import { ensureProfile } from '@/api/profile'
import { supabaseConfig } from '@/lib/config'
import {
  applyAuthRedirectUrl,
  isNativeApp,
  openNativeAuthSession,
  openNativeTelegramBridge,
} from '@/lib/nativeAuth'
import { getSupabase } from '@/lib/supabase'
import type {
  AuthAdapter,
  AuthSession,
  OAuthProvider,
  TelegramWidgetUser,
} from './types'

function mapSession(session: Session | null): AuthSession | null {
  if (!session?.user) return null
  return {
    user: {
      id: session.user.id,
      email: session.user.email ?? null,
    },
    accessToken: session.access_token,
  }
}

interface TelegramAuthResponse {
  token_hash?: string
  email?: string
  user_id?: string
  ok?: boolean
  error?: string
  telegram?: {
    id: number
    username: string | null
    first_name: string | null
    last_name: string | null
    photo_url: string | null
  }
}

function displayFromTelegram(
  tg: TelegramAuthResponse['telegram'] | undefined,
): string | null {
  if (!tg) return null
  return (
    [tg.first_name, tg.last_name].filter(Boolean).join(' ').trim() ||
    tg.username ||
    null
  )
}

async function exchangeTelegramAuth(
  body: Record<string, unknown>,
  options: { accessToken?: string } = {},
): Promise<TelegramAuthResponse> {
  const url = `${supabaseConfig.url.replace(/\/$/, '')}/functions/v1/telegram-auth`
  const bearer = options.accessToken ?? supabaseConfig.anonKey

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearer}`,
      apikey: supabaseConfig.anonKey,
    },
    body: JSON.stringify(body),
  })

  let payload: TelegramAuthResponse
  try {
    payload = (await res.json()) as TelegramAuthResponse
  } catch {
    throw new Error(`telegram-auth: HTTP ${res.status}`)
  }

  if (!res.ok) {
    throw new Error(payload.error ?? `telegram-auth: HTTP ${res.status}`)
  }

  return payload
}

async function completeTelegramSignIn(payload: TelegramAuthResponse): Promise<void> {
  if (!payload.token_hash) {
    throw new Error(payload.error ?? 'telegram-auth: missing token')
  }

  const supabase = getSupabase()
  const { error } = await supabase.auth.verifyOtp({
    token_hash: payload.token_hash,
    type: 'email',
  })
  if (error) throw error

  const tg = payload.telegram
  await ensureProfile({
    display_name: displayFromTelegram(tg),
    telegram_id: tg?.id ?? null,
    telegram_username: tg?.username ?? null,
    telegram_first_name: tg?.first_name ?? null,
    telegram_last_name: tg?.last_name ?? null,
    telegram_photo_url: tg?.photo_url ?? null,
  })
}

async function completeTelegramLink(payload: TelegramAuthResponse): Promise<void> {
  const tg = payload.telegram
  if (!tg?.id) {
    throw new Error(payload.error ?? 'telegram-auth: link missing telegram')
  }
  await ensureProfile({
    display_name: displayFromTelegram(tg),
    telegram_id: tg.id,
    telegram_username: tg.username ?? null,
    telegram_first_name: tg.first_name ?? null,
    telegram_last_name: tg.last_name ?? null,
    telegram_photo_url: tg.photo_url ?? null,
  })
}

function oauthDisplayName(user: {
  user_metadata?: Record<string, unknown>
}): string | null {
  const meta = user.user_metadata ?? {}
  for (const key of ['display_name', 'full_name', 'name']) {
    const v = meta[key]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return null
}

export function createSupabaseAuthAdapter(): AuthAdapter {
  const supabase = getSupabase()

  async function signInWithTelegramWidget(user: TelegramWidgetUser) {
    const payload = await exchangeTelegramAuth({ mode: 'widget', user })
    await completeTelegramSignIn(payload)
  }

  async function linkTelegramWidget(user: TelegramWidgetUser) {
    const {
      data: { session },
      error: sessionErr,
    } = await supabase.auth.getSession()
    if (sessionErr) throw sessionErr
    if (!session?.access_token) {
      throw new Error('not_authenticated')
    }
    const payload = await exchangeTelegramAuth(
      { mode: 'link', user },
      { accessToken: session.access_token },
    )
    await completeTelegramLink(payload)
  }

  return {
    async getSession() {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      return mapSession(data.session)
    },

    onAuthStateChange(callback) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        callback(mapSession(session))
      })
      return () => data.subscription.unsubscribe()
    },

    signInWithTelegramWidget,

    async signInWithTelegramInitData(initData: string) {
      const payload = await exchangeTelegramAuth({ mode: 'webapp', initData })
      await completeTelegramSignIn(payload)
    },

    async signInWithTelegramNative() {
      const redirected = await openNativeTelegramBridge()
      const result = await applyAuthRedirectUrl(redirected)
      if (result.kind !== 'telegram') {
        throw new Error('telegram_native_no_user')
      }
      await signInWithTelegramWidget(result.user)
    },

    linkTelegramWidget,

    async linkTelegramNative() {
      const redirected = await openNativeTelegramBridge()
      const result = await applyAuthRedirectUrl(redirected)
      if (result.kind !== 'telegram') {
        throw new Error('telegram_native_no_user')
      }
      await linkTelegramWidget(result.user)
    },

    async signInWithMagicLink(email, redirectTo) {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo },
      })
      if (error) throw error
    },

    async signInWithPassword(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      await ensureProfile()
    },

    async signUpWithEmail(email, password) {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      if (data.session) {
        await ensureProfile({
          display_name: oauthDisplayName(data.user ?? { user_metadata: {} }),
        })
      }
    },

    async signInWithOAuth(provider: OAuthProvider, redirectTo: string) {
      if (isNativeApp()) {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo, skipBrowserRedirect: true },
        })
        if (error) throw error
        if (!data.url) throw new Error('oauth_url_missing')
        const redirected = await openNativeAuthSession(data.url)
        const result = await applyAuthRedirectUrl(redirected)
        if (result.kind !== 'session') {
          // Race with App.appUrlOpen may have already applied the session.
          const {
            data: { session },
          } = await supabase.auth.getSession()
          if (!session) throw new Error('oauth_native_no_session')
        }
        const {
          data: { user },
        } = await supabase.auth.getUser()
        await ensureProfile({
          display_name: oauthDisplayName(user ?? { user_metadata: {} }),
        })
        return
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo, skipBrowserRedirect: false },
      })
      if (error) throw error
    },

    async linkOAuthIdentity(provider: OAuthProvider, redirectTo: string) {
      const { data, error } = await supabase.auth.linkIdentity({
        provider,
        options: { redirectTo, skipBrowserRedirect: true },
      })
      if (error) throw error
      if (!data?.url) {
        throw new Error('oauth_link_url_missing')
      }
      if (isNativeApp()) {
        const redirected = await openNativeAuthSession(data.url)
        const result = await applyAuthRedirectUrl(redirected)
        if (result.kind !== 'session') {
          const {
            data: { session },
          } = await supabase.auth.getSession()
          if (!session) throw new Error('oauth_native_no_session')
        }
        return
      }
      window.location.assign(data.url)
    },

    async handleNativeOpenUrl(url: string) {
      const result = await applyAuthRedirectUrl(url)
      if (result.kind === 'telegram') {
        await signInWithTelegramWidget(result.user)
        return 'telegram'
      }
      if (result.kind === 'session') {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (user) {
          await ensureProfile({
            display_name: oauthDisplayName(user),
          })
        }
        return 'session'
      }
      return 'none'
    },

    async listLinkedProviders(): Promise<string[]> {
      const { data, error } = await supabase.auth.getUserIdentities()
      if (error) throw error
      return (data?.identities ?? []).map((i) => i.provider)
    },

    async signOut() {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    },
  }
}
