import { Capacitor } from '@capacitor/core'

/** Custom URL scheme registered in iOS Info.plist (CFBundleURLSchemes). */
export const NATIVE_AUTH_SCHEME = 'jammatch'

/** Exact redirect URI allow-listed in Supabase Auth → URL Configuration. */
export const NATIVE_AUTH_CALLBACK = `${NATIVE_AUTH_SCHEME}://auth/callback`

/**
 * Hosted SPA origin used as an HTTPS bridge for Telegram Login Widget
 * (BotFather /setdomain is mikerudine.github.io — widget cannot run on capacitor://).
 */
export const publicSiteUrl = (
  import.meta.env.VITE_PUBLIC_SITE_URL ?? 'https://mikerudine.github.io/jam-match'
)
  .trim()
  .replace(/\/$/, '')

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

/** Telegram widget bridge opened inside ASWebAuthenticationSession. */
export function nativeTelegramBridgeUrl(): string {
  return `${publicSiteUrl}/?nativeTg=1#/tg-bridge`
}
