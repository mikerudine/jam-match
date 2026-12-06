import { useMemo } from 'react'
import type { TelegramWidgetUser } from '@/auth/types'
import { TelegramLoginButton } from '@/components/TelegramLoginButton'
import { useLocale } from '@/i18n/LocaleContext'
import { redirectToNativeAppWithTelegram } from '@/lib/nativeAuth'

/**
 * Hosted-only bridge for Capacitor: runs on mikerudine.github.io so the
 * Telegram Login Widget is allowed, then hands the result to jammatch://.
 */
export function TgBridgePage() {
  const { t, locale } = useLocale()
  const nativeRequested = useMemo(() => {
    if (typeof window === 'undefined') return false
    return new URLSearchParams(window.location.search).get('nativeTg') === '1'
  }, [])

  function onAuth(user: TelegramWidgetUser) {
    if (nativeRequested) {
      redirectToNativeAppWithTelegram(user)
      return
    }
    // Opened in a normal browser tab without nativeTg — send home.
    window.location.hash = '#/'
  }

  return (
    <div className="safe-pt mx-auto flex min-h-dvh w-full min-w-0 max-w-lg flex-col items-center justify-center gap-4 overflow-x-hidden px-5 pb-10 text-center">
      <p className="font-brand text-4xl leading-none text-cream">{t.brand}</p>
      <p className="break-words text-sm text-mute">
        {t.auth.telegramNativeBridgeHint}
      </p>
      <div className="w-full max-w-full overflow-hidden">
        <TelegramLoginButton onAuth={onAuth} lang={locale} />
      </div>
    </div>
  )
}
