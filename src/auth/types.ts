export interface AuthUser {
  id: string
  email: string | null
}

export interface AuthSession {
  user: AuthUser
  accessToken: string
}

/** Payload from Telegram Login Widget `data-onauth` callback. */
export interface TelegramWidgetUser {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
  auth_date: number
  hash: string
}

export type OAuthProvider = 'google' | 'apple'

/**
 * Auth adapter — Supabase session behind Telegram, email, or OAuth.
 * Telegram can sign in or link to an existing (email/OAuth) account.
 */
export interface AuthAdapter {
  getSession(): Promise<AuthSession | null>
  onAuthStateChange(callback: (session: AuthSession | null) => void): () => void
  /** Telegram Login Widget user object (already hashed by Telegram). */
  signInWithTelegramWidget(user: TelegramWidgetUser): Promise<void>
  /** Telegram Mini App `Telegram.WebApp.initData` query string. */
  signInWithTelegramInitData(initData: string): Promise<void>
  /**
   * Capacitor: open hosted Telegram Login Widget bridge via ASWebAuthenticationSession.
   */
  signInWithTelegramNative(): Promise<void>
  /**
   * Bind Telegram to the current session without switching accounts.
   * Requires an active access token.
   */
  linkTelegramWidget(user: TelegramWidgetUser): Promise<void>
  /** Capacitor: same bridge as sign-in, then link to current session. */
  linkTelegramNative(): Promise<void>
  /** Email + password sign-in. */
  signInWithPassword(email: string, password: string): Promise<void>
  /** Email + password registration. */
  signUpWithEmail(email: string, password: string): Promise<void>
  /** Magic link / OTP email. */
  signInWithMagicLink(email: string, redirectTo: string): Promise<void>
  /** Google / Apple OAuth (browser redirect or native auth session). */
  signInWithOAuth(provider: OAuthProvider, redirectTo: string): Promise<void>
  /** Link Google/Apple to the current user (browser redirect or native auth session). */
  linkOAuthIdentity(provider: OAuthProvider, redirectTo: string): Promise<void>
  /**
   * Capacitor deep link / magic-link return (`jammatch://…`).
   * Applies session or returns a Telegram user for the UI to sign-in/link.
   */
  handleNativeOpenUrl(url: string): Promise<'telegram' | 'session' | 'none'>
  /** Provider ids already bound to the current user (`google`, `email`, …). */
  listLinkedProviders(): Promise<string[]>
  signOut(): Promise<void>
}
