/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_TELEGRAM_BOT_USERNAME?: string
  /** Optional BotFather /newapp short name; empty = Main Mini App link. */
  readonly VITE_TELEGRAM_APP_NAME?: string
  /** Default on. Set "false" to hide email sign-in / sign-up. */
  readonly VITE_ENABLE_EMAIL_LOGIN?: string
  /** Default on. Set "false" to hide Google OAuth. */
  readonly VITE_ENABLE_GOOGLE_LOGIN?: string
  /** Default off. Set "true" to show Apple OAuth. */
  readonly VITE_ENABLE_APPLE_LOGIN?: string
  /** Hosted SPA origin for Capacitor Telegram bridge (no trailing slash). */
  readonly VITE_PUBLIC_SITE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface TelegramWebApp {
  initData: string
  initDataUnsafe: {
    start_param?: string
    [key: string]: unknown
  }
  ready: () => void
  expand: () => void
  openTelegramLink?: (url: string) => void
  /** Bot API 6.9+ — ask the user to allow the bot to message them. */
  requestWriteAccess?: (callback?: (granted: boolean) => void) => void
  isVersionAtLeast?: (version: string) => boolean
  colorScheme?: 'light' | 'dark'
}

interface TelegramNamespace {
  WebApp?: TelegramWebApp
}

interface Window {
  Telegram?: TelegramNamespace
  /** Official Login Widget data-onauth callback (bound by TelegramLoginButton). */
  __jamTgAuth?: (user: {
    id: number
    first_name: string
    last_name?: string
    username?: string
    photo_url?: string
    auth_date: number
    hash: string
  }) => void
  onTelegramAuth?: (user: {
    id: number
    first_name: string
    last_name?: string
    username?: string
    photo_url?: string
    auth_date: number
    hash: string
  }) => void
}
