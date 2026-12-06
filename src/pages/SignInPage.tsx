import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { takePendingTelegramWidgetUser } from '@/auth/telegramWidgetAuth'
import type { TelegramWidgetUser } from '@/auth/types'
import { TelegramLoginButton } from '@/components/TelegramLoginButton'
import {
  appleLoginEnabled,
  authRedirectTo,
  emailLoginEnabled,
  googleLoginEnabled,
  telegramBotUsername,
} from '@/lib/config'
import { useLocale } from '@/i18n/LocaleContext'
import { isNativeApp } from '@/lib/nativePlatform'

type EmailMode = 'signin' | 'signup' | 'magic'

export function SignInPage() {
  const { auth } = useAuth()
  const { t, locale } = useLocale()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [emailMode, setEmailMode] = useState<EmailMode>('signin')
  const [miniAppTrying, setMiniAppTrying] = useState(false)
  const miniAppAttempted = useRef(false)
  const redirectAttempted = useRef(false)

  function telegramErrorMessage(err: unknown): string {
    const detail = err instanceof Error ? err.message : ''
    return detail
      ? `${t.auth.telegramAuthFailed}: ${detail}`
      : t.auth.telegramAuthFailed
  }

  useEffect(() => {
    if (!auth || redirectAttempted.current) return
    const user = takePendingTelegramWidgetUser()
    if (!user) return

    redirectAttempted.current = true
    setBusy(true)
    setError(null)
    auth
      .signInWithTelegramWidget(user)
      .catch((err) => setError(telegramErrorMessage(err)))
      .finally(() => setBusy(false))
  }, [auth, t.auth.telegramAuthFailed])

  useEffect(() => {
    if (!auth || miniAppAttempted.current) return
    const initData = window.Telegram?.WebApp?.initData
    if (!initData) return

    miniAppAttempted.current = true
    setMiniAppTrying(true)
    setError(null)
    window.Telegram?.WebApp?.ready()
    window.Telegram?.WebApp?.expand?.()

    auth
      .signInWithTelegramInitData(initData)
      .catch((err) => setError(telegramErrorMessage(err)))
      .finally(() => setMiniAppTrying(false))
  }, [auth, t.auth.telegramAuthFailed])

  async function onTelegramWidget(user: TelegramWidgetUser) {
    if (!auth) return
    setBusy(true)
    setError(null)
    try {
      await auth.signInWithTelegramWidget(user)
    } catch (err) {
      setError(telegramErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onTelegramNative() {
    if (!auth) return
    setBusy(true)
    setError(null)
    try {
      await auth.signInWithTelegramNative()
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (msg.includes('canceled') || msg.includes('CANCELED')) return
      setError(telegramErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onOAuth(provider: 'google' | 'apple') {
    if (!auth) return
    setBusy(true)
    setError(null)
    try {
      await auth.signInWithOAuth(provider, authRedirectTo())
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (msg.includes('canceled') || msg.includes('CANCELED')) return
      setError(msg || t.common.error)
    } finally {
      setBusy(false)
    }
  }

  async function onEmailSubmit(e: FormEvent) {
    e.preventDefault()
    if (!auth) return
    setBusy(true)
    setError(null)
    setSent(false)
    try {
      if (emailMode === 'magic') {
        await auth.signInWithMagicLink(email.trim(), authRedirectTo())
        setSent(true)
      } else if (emailMode === 'signup') {
        await auth.signUpWithEmail(email.trim(), password)
        // If email confirmation is required, session stays null — show hint.
        const session = await auth.getSession()
        if (!session) setSent(true)
      } else {
        await auth.signInWithPassword(email.trim(), password)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="safe-pt mx-auto flex min-h-dvh w-full min-w-0 max-w-lg flex-col justify-center overflow-x-hidden px-5 pb-10">
      <div className="anim-rise">
        <p className="font-brand text-5xl leading-none text-cream">{t.brand}</p>
        <p className="mt-2 text-mute">{t.tagline}</p>
      </div>

      <div className="mt-8 min-w-0 space-y-4 overflow-x-hidden rounded-2xl border border-line bg-panel/90 p-5 anim-rise-delay">
        <h1 className="font-display text-2xl">{t.auth.title}</h1>
        <p className="text-sm text-mute">{t.auth.multiHint}</p>

        {(googleLoginEnabled || appleLoginEnabled) && (
          <div className="flex flex-col gap-2">
            {googleLoginEnabled && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onOAuth('google')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-ink px-4 py-3 text-sm font-semibold text-cream transition hover:border-amber disabled:opacity-60"
              >
                <GoogleGlyph />
                {t.auth.googleButton}
              </button>
            )}
            {appleLoginEnabled && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onOAuth('apple')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-ink px-4 py-3 text-sm font-semibold text-cream transition hover:border-amber disabled:opacity-60"
              >
                {t.auth.appleButton}
              </button>
            )}
          </div>
        )}

        {emailLoginEnabled && (
          <form onSubmit={onEmailSubmit} className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  ['signin', t.auth.emailSignIn],
                  ['signup', t.auth.emailSignUp],
                  ['magic', t.auth.magicLink],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setEmailMode(mode)
                    setSent(false)
                  }}
                  className={`rounded-full px-3 py-1 ${
                    emailMode === mode
                      ? 'bg-amber text-ink'
                      : 'border border-line text-mute'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {emailMode === 'magic' && (
              <p className="text-sm text-mute">
                {isNativeApp() ? t.auth.magicNativeHint : t.auth.magicHint}
              </p>
            )}
            <label className="block text-sm text-mute">
              {t.auth.email}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-3 text-cream outline-none focus:border-amber"
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>
            {emailMode !== 'magic' && (
              <label className="block text-sm text-mute">
                {t.auth.password}
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-ink px-3 py-3 text-cream outline-none focus:border-amber"
                  autoComplete={
                    emailMode === 'signup' ? 'new-password' : 'current-password'
                  }
                />
              </label>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-amber px-4 py-3 font-semibold text-ink transition hover:bg-amber-deep disabled:opacity-60"
            >
              {emailMode === 'magic'
                ? t.auth.sendLink
                : emailMode === 'signup'
                  ? t.auth.emailSignUp
                  : t.auth.emailSignIn}
            </button>
            {sent && (
              <p className="text-sm text-teal">
                {emailMode === 'signup' ? t.auth.confirmEmail : t.auth.sent}
              </p>
            )}
          </form>
        )}

        <div className="relative py-1">
          <div className="absolute inset-0 flex items-center" aria-hidden>
            <div className="w-full border-t border-line" />
          </div>
          <div className="relative flex justify-center text-xs uppercase tracking-wide">
            <span className="bg-panel px-2 text-mute">{t.auth.orDivider}</span>
          </div>
        </div>

        <p className="text-sm text-mute">{t.auth.telegramHint}</p>
        <p className="text-xs text-mute">{t.auth.linkHint}</p>

        {miniAppTrying ? (
          <p className="text-sm text-teal">{t.auth.telegramMiniApp}</p>
        ) : (
          <div
            className={
              busy
                ? 'max-w-full overflow-hidden pointer-events-none opacity-60'
                : 'max-w-full overflow-hidden'
            }
          >
            <TelegramLoginButton
              onAuth={onTelegramWidget}
              onNativeAuth={onTelegramNative}
              lang={locale}
            />
          </div>
        )}

        {busy && !miniAppTrying && (
          <p className="text-sm text-teal" role="status">
            {t.auth.signingIn}
          </p>
        )}

        {!telegramBotUsername && (
          <p className="text-xs text-mute">{t.auth.telegramBotMissing}</p>
        )}

        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.2 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.5-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 16.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.2 6.1 29.3 4 24 4 16.3 4 9.6 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.3 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l.0.0 6.2 5.2C39.2 36.3 44 31 44 24c0-1.3-.1-2.5-.4-3.5z"
      />
    </svg>
  )
}
