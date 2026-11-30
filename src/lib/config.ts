const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

export const supabaseConfigured = Boolean(url && anonKey)

export const supabaseConfig = {
  url,
  anonKey,
} as const

/** Bot username without @ — required for the Login Widget on the website. */
export const telegramBotUsername = (
  import.meta.env.VITE_TELEGRAM_BOT_USERNAME ?? ''
).trim().replace(/^@/, '')

/**
 * Optional BotFather /newapp short name for t.me/<bot>/<app>?startapp=…
 * Empty (default) → Main Mini App link: t.me/<bot>?startapp=…
 */
export const telegramAppName = (
  import.meta.env.VITE_TELEGRAM_APP_NAME ?? ''
).trim()

/**
 * Show password + magic-link email form on Sign-in (always on for multi-provider).
 * Historically gated seed-only UI; keep env override to hide if needed.
 */
export const emailLoginEnabled =
  (import.meta.env.VITE_ENABLE_EMAIL_LOGIN ?? 'true').trim() !== 'false'

/** Show Google OAuth button (requires Google provider in Supabase Dashboard). */
export const googleLoginEnabled =
  (import.meta.env.VITE_ENABLE_GOOGLE_LOGIN ?? 'true').trim() !== 'false'

/** Show Apple OAuth button (requires Apple provider in Supabase Dashboard). */
export const appleLoginEnabled =
  (import.meta.env.VITE_ENABLE_APPLE_LOGIN ?? '').trim() === 'true'

/**
 * App origin + path for OAuth / magic-link redirects (HashRouter-safe).
 * Optional `hashPath` (e.g. `profile`) is appended as `#/profile` after return.
 */
export function authRedirectTo(
  win: Pick<Window, 'location'> = window,
  hashPath?: string,
): string {
  const base = `${win.location.origin}${win.location.pathname}`
  if (!hashPath) return base
  const clean = hashPath.replace(/^#\/?/, '').replace(/^\//, '')
  return `${base}#/${clean}`
}
