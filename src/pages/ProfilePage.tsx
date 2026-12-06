import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { listFriends, removeFriend } from '@/api/friends'
import { listMyJams } from '@/api/jams'
import { upsertProfile, fetchProfile } from '@/api/profile'
import { useAuth } from '@/auth/AuthContext'
import type { TelegramWidgetUser } from '@/auth/types'
import { ChipSelect } from '@/components/ChipSelect'
import { Loading } from '@/components/Loading'
import { TelegramLoginButton } from '@/components/TelegramLoginButton'
import { useLocale } from '@/i18n/LocaleContext'
import {
  authRedirectTo,
  googleLoginEnabled,
  telegramAppName,
  telegramBotUsername,
} from '@/lib/config'
import { buildFriendTelegramLink } from '@/lib/telegramDeepLink'
import { copyTextToClipboard, shareJamLink } from '@/lib/telegramShare'
import {
  GENRE_OPTIONS,
  INSTRUMENTS,
  LEVELS,
  isJamArchived,
  jamDisplayTitle,
  type Instrument,
  type JamRequest,
  type JamSeat,
  type Level,
  type Profile,
} from '@/types'

export function ProfilePage() {
  const { session, auth } = useAuth()
  const { t, locale, setLocale } = useLocale()
  const location = useLocation()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [friendBanner, setFriendBanner] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [telegram, setTelegram] = useState('')
  const [telegramPhoto, setTelegramPhoto] = useState<string | null>(null)
  const [telegramLinked, setTelegramLinked] = useState(false)
  const [instruments, setInstruments] = useState<string[]>([])
  const [genres, setGenres] = useState<string[]>([])
  const [level, setLevel] = useState<Level>('intermediate')
  const [reliability, setReliability] = useState({ score: 1, count: 0 })
  const [friends, setFriends] = useState<Profile[]>([])
  const [friendsBusy, setFriendsBusy] = useState(false)
  const [friendCopied, setFriendCopied] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [showTgConnect, setShowTgConnect] = useState(false)
  const [googleLinked, setGoogleLinked] = useState(false)
  const [linkMessage, setLinkMessage] = useState<string | null>(null)
  const [archiveJams, setArchiveJams] = useState<
    Array<JamRequest & { seats: JamSeat[] }>
  >([])
  const [archiveOpen, setArchiveOpen] = useState(false)

  useEffect(() => {
    const state = location.state as {
      friendBanner?: string
      telegramLinked?: boolean
      telegramLinkError?: string
    } | null
    if (state?.friendBanner) setFriendBanner(state.friendBanner)
    if (state?.telegramLinked) {
      setLinkMessage(t.profile.telegramConnected)
      setTelegramLinked(true)
    }
    if (state?.telegramLinkError) {
      const msg = state.telegramLinkError
      setError(
        msg.includes('telegram_already_linked')
          ? t.auth.telegramAlreadyLinked
          : `${t.auth.telegramLinkFailed}: ${msg}`,
      )
    }
    if (state?.friendBanner || state?.telegramLinked || state?.telegramLinkError) {
      window.history.replaceState({}, '')
    }
  }, [
    location.state,
    t.auth.telegramAlreadyLinked,
    t.auth.telegramLinkFailed,
    t.profile.telegramConnected,
  ])

  useEffect(() => {
    if (!session) return
    let cancelled = false
    Promise.all([
      fetchProfile(session.user.id),
      listMyJams(session.user.id),
      listFriends().catch(() => [] as Profile[]),
      auth?.listLinkedProviders().catch(() => [] as string[]) ??
        Promise.resolve([] as string[]),
    ])
      .then(([p, jams, friendRows, providers]) => {
        if (cancelled) return
        if (p) applyProfile(p)
        setArchiveJams(jams.filter((j) => isJamArchived(j)))
        setFriends(friendRows)
        setGoogleLinked(providers.includes('google'))
      })
      .catch((err) => setError(err instanceof Error ? err.message : t.common.error))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [session, auth, t.common.error])

  function friendInviteUrl(): string | null {
    if (!session || !telegramBotUsername) return null
    try {
      return buildFriendTelegramLink(session.user.id, {
        botUsername: telegramBotUsername,
        appName: telegramAppName,
      })
    } catch {
      return null
    }
  }

  async function onShareFriend() {
    const url = friendInviteUrl()
    if (!url) {
      setError(t.friends.shareUnavailable)
      return
    }
    setFriendsBusy(true)
    setError(null)
    try {
      await shareJamLink({ url, text: t.friends.shareText })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : t.common.error)
    } finally {
      setFriendsBusy(false)
    }
  }

  async function onCopyFriendLink() {
    const url = friendInviteUrl()
    if (!url) {
      setError(t.friends.shareUnavailable)
      return
    }
    const ok = await copyTextToClipboard(url)
    if (ok) {
      setFriendCopied(true)
      window.setTimeout(() => setFriendCopied(false), 2000)
    } else {
      setError(t.common.error)
    }
  }

  async function onRemoveFriend(id: string) {
    setFriendsBusy(true)
    setError(null)
    try {
      await removeFriend(id)
      setFriends((rows) => rows.filter((f) => f.id !== id))
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error)
    } finally {
      setFriendsBusy(false)
    }
  }

  async function onLinkTelegram(user: TelegramWidgetUser) {
    if (!auth || !session) return
    setLinkBusy(true)
    setError(null)
    setLinkMessage(null)
    try {
      await auth.linkTelegramWidget(user)
      const p = await fetchProfile(session.user.id)
      if (p) applyProfile(p)
      setShowTgConnect(false)
      setLinkMessage(t.profile.telegramConnected)
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (msg.includes('telegram_already_linked')) {
        setError(t.auth.telegramAlreadyLinked)
      } else {
        setError(
          msg
            ? `${t.auth.telegramLinkFailed}: ${msg}`
            : t.auth.telegramLinkFailed,
        )
      }
    } finally {
      setLinkBusy(false)
    }
  }

  async function onLinkTelegramNative() {
    if (!auth || !session) return
    setLinkBusy(true)
    setError(null)
    setLinkMessage(null)
    try {
      await auth.linkTelegramNative()
      const p = await fetchProfile(session.user.id)
      if (p) applyProfile(p)
      setShowTgConnect(false)
      setLinkMessage(t.profile.telegramConnected)
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (msg.includes('canceled') || msg.includes('CANCELED')) return
      if (msg.includes('telegram_already_linked')) {
        setError(t.auth.telegramAlreadyLinked)
      } else {
        setError(
          msg
            ? `${t.auth.telegramLinkFailed}: ${msg}`
            : t.auth.telegramLinkFailed,
        )
      }
    } finally {
      setLinkBusy(false)
    }
  }

  async function onLinkGoogle() {
    if (!auth) return
    setLinkBusy(true)
    setError(null)
    setLinkMessage(null)
    try {
      await auth.linkOAuthIdentity('google', authRedirectTo(window, 'profile'))
      const providers = await auth.listLinkedProviders().catch(() => [] as string[])
      setGoogleLinked(providers.includes('google'))
      if (providers.includes('google')) {
        setLinkMessage(t.profile.googleConnected)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.common.error
      if (msg.includes('canceled') || msg.includes('CANCELED')) {
        return
      }
      if (/manual.?link|not.?enabled|disabled/i.test(msg)) {
        setError(t.auth.manualLinkDisabled)
      } else if (msg.includes('oauth_native_no_session')) {
        const providers = await auth.listLinkedProviders().catch(() => [] as string[])
        if (providers.includes('google')) {
          setGoogleLinked(true)
          setLinkMessage(t.profile.googleConnected)
          return
        }
        setError(msg)
      } else {
        setError(msg)
      }
    } finally {
      setLinkBusy(false)
    }
  }

  const archiveSorted = useMemo(
    () =>
      [...archiveJams].sort((a, b) => {
        const ae = a.window_end ?? a.created_at
        const be = b.window_end ?? b.created_at
        return be.localeCompare(ae)
      }),
    [archiveJams],
  )

  function applyProfile(p: Profile) {
    setDisplayName(p.display_name)
    setTelegram(p.telegram_handle ?? '')
    setTelegramPhoto(p.telegram_photo_url ?? null)
    setTelegramLinked(p.telegram_id != null)
    setInstruments(p.instruments)
    setGenres(p.genres)
    setLevel(p.level)
    setReliability({ score: p.reliability_score, count: p.reliability_count })
    if (p.locale === 'uk' || p.locale === 'en') setLocale(p.locale)
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!session) return
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const p = await upsertProfile({
        id: session.user.id,
        display_name: displayName.trim(),
        telegram_handle: telegram.replace(/^@/, '').trim() || null,
        instruments: instruments as Instrument[],
        genres,
        level,
        locale,
      })
      applyProfile(p)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-hidden pb-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 font-display text-2xl">{t.profile.title}</h1>
        <button
          type="button"
          onClick={() => auth?.signOut()}
          className="text-sm text-mute hover:text-danger"
        >
          {t.auth.signOut}
        </button>
      </div>

      {friendBanner ? (
        <p className="rounded-xl border border-teal/40 bg-teal/10 px-3 py-2 text-sm text-teal">
          {friendBanner}
        </p>
      ) : null}

      <section className="min-w-0 space-y-3 overflow-x-hidden rounded-2xl border border-line bg-panel/80 p-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg">{t.profile.linkedAccounts}</h2>
          <p className="mt-1 break-words text-xs text-mute">
            {t.profile.linkedAccountsHint}
          </p>
        </div>

        {telegramPhoto && (
          <img
            src={telegramPhoto}
            alt=""
            className="h-12 w-12 rounded-full border border-line object-cover"
            referrerPolicy="no-referrer"
          />
        )}

        <label className="block text-sm text-mute">
          {t.profile.telegram}
          <input
            value={telegram}
            onChange={(e) => setTelegram(e.target.value)}
            placeholder="@username"
            className="field"
            readOnly={telegramLinked}
            title={telegramLinked ? t.profile.telegramFromAuth : undefined}
          />
        </label>

        {telegramLinked ? (
          <p className="text-xs text-teal">{t.profile.telegramConnected}</p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-mute">{t.profile.telegramConnectHint}</p>
            {!showTgConnect ? (
              <button
                type="button"
                disabled={linkBusy}
                onClick={() => setShowTgConnect(true)}
                className="rounded-xl border border-line px-3 py-2 text-sm text-cream disabled:opacity-60"
              >
                {t.profile.telegramConnect}
              </button>
            ) : (
              <div
                className={
                  linkBusy
                    ? 'max-w-full overflow-hidden pointer-events-none opacity-60'
                    : 'max-w-full overflow-hidden'
                }
              >
                <TelegramLoginButton
                  onAuth={onLinkTelegram}
                  onNativeAuth={onLinkTelegramNative}
                  lang={locale}
                />
              </div>
            )}
          </div>
        )}

        {googleLoginEnabled &&
          (googleLinked ? (
            <p className="text-xs text-teal">{t.profile.googleConnected}</p>
          ) : (
            <button
              type="button"
              disabled={linkBusy}
              onClick={() => void onLinkGoogle()}
              className="rounded-xl border border-line px-3 py-2 text-sm text-cream disabled:opacity-60"
            >
              {t.profile.linkGoogle}
            </button>
          ))}

        {linkMessage && (
          <p className="text-sm text-teal" role="status">
            {linkMessage}
          </p>
        )}
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="min-w-0 space-y-3 overflow-x-hidden rounded-2xl border border-line bg-panel/80 p-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg">{t.friends.title}</h2>
          <p className="mt-1 break-words text-xs text-mute">{t.friends.hint}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={friendsBusy}
            onClick={onShareFriend}
            className="rounded-xl bg-teal px-3 py-2 text-sm font-semibold text-ink disabled:opacity-60"
          >
            {t.friends.share}
          </button>
          <button
            type="button"
            disabled={friendsBusy}
            onClick={onCopyFriendLink}
            className="rounded-xl border border-line px-3 py-2 text-sm text-mute"
          >
            {friendCopied ? t.friends.linkCopied : t.friends.copyLink}
          </button>
        </div>
        {friends.length === 0 ? (
          <p className="text-sm text-mute">{t.friends.empty}</p>
        ) : (
          <ul className="space-y-2">
            {friends.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line/70 bg-panel-2/50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-cream">
                    {f.display_name || '—'}
                  </p>
                  {f.telegram_handle ? (
                    <p className="text-xs text-mute">@{f.telegram_handle}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={friendsBusy}
                  onClick={() => onRemoveFriend(f.id)}
                  className="shrink-0 text-xs text-danger"
                >
                  {t.friends.remove}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={onSave} className="space-y-5">
      <Field label={t.profile.displayName}>
        <input
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="field"
        />
      </Field>

      <Field label={t.profile.instruments}>
        <ChipSelect
          options={INSTRUMENTS.map((i) => ({
            value: i,
            label: t.instruments[i],
          }))}
          value={instruments}
          onChange={setInstruments}
        />
      </Field>

      <Field label={t.profile.genres}>
        <ChipSelect
          options={GENRE_OPTIONS.map((g) => ({ value: g, label: g }))}
          value={genres}
          onChange={setGenres}
        />
      </Field>

      <Field label={t.profile.level}>
        <ChipSelect
          multiple={false}
          options={LEVELS.map((l) => ({ value: l, label: t.levels[l] }))}
          value={[level]}
          onChange={(v) => setLevel((v[0] as Level) || 'intermediate')}
        />
      </Field>

      <p className="text-sm text-mute">
        {t.profile.reliability}:{' '}
        <span className="text-teal">
          {(reliability.score * 100).toFixed(0)}% ({reliability.count})
        </span>
      </p>

      {(!displayName.trim() || instruments.length === 0) && (
        <p className="text-sm text-amber">{t.profile.incomplete}</p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full rounded-xl bg-amber px-4 py-3 font-semibold text-ink hover:bg-amber-deep disabled:opacity-60"
      >
        {t.profile.save}
      </button>
      {saved && <p className="text-sm text-teal">{t.profile.saved}</p>}
      </form>

      {archiveSorted.length > 0 && (
        <section className="rounded-2xl border border-line bg-panel/60 p-3">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 text-left"
            aria-expanded={archiveOpen}
            onClick={() => setArchiveOpen((v) => !v)}
          >
            <div>
              <h2 className="font-display text-lg text-cream">
                {t.profile.archive}
              </h2>
              <p className="text-xs text-mute">
                {t.profile.archiveHint} · {archiveSorted.length}
              </p>
            </div>
            <span className="text-mute">{archiveOpen ? '▴' : '▾'}</span>
          </button>
          {archiveOpen && (
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {archiveSorted.map((jam) => (
                <li key={jam.id} className="py-3">
                  <Link to={`/jams/${jam.id}`} className="block hover:text-amber">
                    <p className="font-medium text-cream">
                      {jamDisplayTitle(jam, t.formats)}
                    </p>
                    <p className="mt-0.5 text-xs text-mute">
                      {jam.window_start
                        ? new Date(jam.window_start).toLocaleString()
                        : t.home.noDate}
                      {jam.area ? ` · ${jam.area}` : ''}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <style>{`
        .field {
          margin-top: 0.4rem;
          box-sizing: border-box;
          display: block;
          width: 100%;
          max-width: 100%;
          min-width: 0;
          border-radius: 0.75rem;
          border: 1px solid var(--color-line);
          background: var(--color-ink);
          padding: 0.75rem 0.85rem;
          color: var(--color-cream);
          outline: none;
        }
        .field:focus { border-color: var(--color-amber); }
      `}</style>
    </div>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="block text-sm text-mute">
      <span>{label}</span>
      <div className="mt-2 text-cream">{children}</div>
    </div>
  )
}
