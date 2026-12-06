import { NavLink, Outlet } from 'react-router-dom'
import { useLocale } from '@/i18n/LocaleContext'
import { cn } from '@/lib/utils'

export function Layout() {
  const { t, locale, setLocale } = useLocale()

  const links = [
    { to: '/', label: t.nav.home, end: true },
    { to: '/inbox', label: t.nav.inbox },
    { to: '/availability', label: t.nav.availability },
    { to: '/profile', label: t.nav.profile },
  ]

  return (
    <div className="safe-pt mx-auto flex min-h-full w-full min-w-0 max-w-lg flex-col overflow-x-hidden px-4 pb-24">
      <header className="mb-5 flex shrink-0 items-start justify-between gap-3 anim-rise">
        <div className="min-w-0">
          <p className="font-brand text-4xl leading-none text-cream">
            {t.brand}
          </p>
          <p className="mt-1 text-sm text-mute">{t.tagline}</p>
        </div>
        <div className="flex shrink-0 rounded-full border border-line bg-panel/80 p-1 text-xs">
          {(['uk', 'en'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLocale(code)}
              className={cn(
                'rounded-full px-2.5 py-1 transition',
                locale === code
                  ? 'bg-amber text-ink'
                  : 'text-mute hover:text-cream',
              )}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <main className="min-w-0 flex-1 anim-rise-delay">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 overflow-x-hidden border-t border-line/80 bg-ink/90 backdrop-blur-md safe-pb">
        <div className="mx-auto grid w-full min-w-0 max-w-lg grid-cols-4 gap-1 px-2 pt-2">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'min-w-0 truncate rounded-xl px-1 py-2 text-center text-xs font-medium transition sm:px-2',
                  isActive
                    ? 'bg-panel-2 text-amber'
                    : 'text-mute hover:text-cream',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
