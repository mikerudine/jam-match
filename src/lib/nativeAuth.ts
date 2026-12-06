import {
  extractTgAuthResult,
  isTelegramWidgetUser,
} from '@/auth/telegramWidgetAuth'
import type { TelegramWidgetUser } from '@/auth/types'
import {
  NATIVE_AUTH_CALLBACK,
  nativeTelegramBridgeUrl,
} from '@/lib/nativePlatform'
import { getSupabase } from '@/lib/supabase'

export {
  isNativeApp,
  NATIVE_AUTH_CALLBACK,
  NATIVE_AUTH_SCHEME,
  nativeTelegramBridgeUrl,
  publicSiteUrl,
} from '@/lib/nativePlatform'

/**
 * Open system auth sheet (ASWebAuthenticationSession on iOS).
 * Resolves with the final custom-scheme redirect URL.
 */
export async function openNativeAuthSession(authEndpoint: string): Promise<string> {
  const { InAppBrowser } = await import('@capgo/capacitor-inappbrowser')
  const { redirectedUri } = await InAppBrowser.openSecureWindow({
    authEndpoint,
    redirectUri: NATIVE_AUTH_CALLBACK,
    prefersEphemeralWebBrowserSession: false,
  })
  if (!redirectedUri) {
    throw new Error('native_auth_no_redirect')
  }
  return redirectedUri
}

function parseCustomSchemeUrl(raw: string): URL {
  try {
    return new URL(raw)
  } catch {
    return new URL(raw.replace(/^jammatch:/i, 'https:'))
  }
}

export function extractTelegramUserFromRedirect(
  rawUrl: string,
): TelegramWidgetUser | null {
  const url = parseCustomSchemeUrl(rawUrl)
  const fromHash = extractTgAuthResult(url.hash, url.search)
  if (fromHash) return fromHash.user

  const tgParam = url.searchParams.get('tg')
  if (tgParam) {
    try {
      const parsed: unknown = JSON.parse(decodeURIComponent(tgParam))
      return isTelegramWidgetUser(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  return null
}

export type AuthRedirectResult =
  | { kind: 'telegram'; user: TelegramWidgetUser }
  | { kind: 'session' }
  | { kind: 'none' }

/** PKCE codes are single-use; appUrlOpen and openSecureWindow may race on the same URL. */
const consumedAuthCodes = new Set<string>()

async function sessionIfPresent(): Promise<AuthRedirectResult> {
  const supabase = getSupabase()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  return session ? { kind: 'session' } : { kind: 'none' }
}

/**
 * Consume Supabase OAuth / magic-link redirect or Telegram bridge result.
 * Telegram is returned for the caller to sign-in or link; session is applied here.
 */
export async function applyAuthRedirectUrl(
  rawUrl: string,
): Promise<AuthRedirectResult> {
  if (!rawUrl || !/^jammatch:/i.test(rawUrl)) return { kind: 'none' }

  const tgUser = extractTelegramUserFromRedirect(rawUrl)
  if (tgUser) {
    return { kind: 'telegram', user: tgUser }
  }

  const url = parseCustomSchemeUrl(rawUrl)
  const supabase = getSupabase()

  const code =
    url.searchParams.get('code') ??
    new URLSearchParams(url.hash.replace(/^#/, '')).get('code')
  if (code) {
    if (consumedAuthCodes.has(code)) {
      return sessionIfPresent()
    }
    consumedAuthCodes.add(code)
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      // Sibling listener may have already exchanged this code.
      const existing = await sessionIfPresent()
      if (existing.kind === 'session') return existing
      consumedAuthCodes.delete(code)
      throw error
    }
    return { kind: 'session' }
  }

  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''))
  const access_token = hashParams.get('access_token')
  const refresh_token = hashParams.get('refresh_token')
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token,
      refresh_token,
    })
    if (error) throw error
    return { kind: 'session' }
  }

  return { kind: 'none' }
}

/** Encode widget user the way telegram-widget.js puts in #tgAuthResult=. */
export function encodeTgAuthResult(user: TelegramWidgetUser): string {
  const json = JSON.stringify(user)
  const b64 = btoa(json)
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function redirectToNativeAppWithTelegram(user: TelegramWidgetUser): void {
  const encoded = encodeTgAuthResult(user)
  window.location.href = `${NATIVE_AUTH_CALLBACK}#tgAuthResult=${encoded}`
}

/** Convenience: open hosted Telegram bridge and return the redirect URL. */
export async function openNativeTelegramBridge(): Promise<string> {
  return openNativeAuthSession(nativeTelegramBridgeUrl())
}
