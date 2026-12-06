import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  applyJamWindowAndMatch,
  cancelJam,
  completeJam,
  getJamDetail,
  getMyJoinRequest,
  getPublicJamResult,
  hasSubmittedFeedback,
  runMatching,
  submitFeedback,
} from '@/api/jams'
import {
  addJamLocation,
  listJamLocations,
  removeJamLocationProposal,
  setLocationVote,
  updateLocation,
  type JamLocationList,
} from '@/api/locations'
import {
  fetchJamScheduleOverlap,
  fetchSuggestedJamWindow,
} from '@/api/schedule'
import {
  addJamSong,
  deleteJamSong,
  listJamSongs,
  setSongVote,
  updateJamSong,
  type JamSongList,
} from '@/api/songs'
import { useAuth } from '@/auth/AuthContext'
import { EditJamSection } from '@/components/EditJamSection'
import { JoinRequestForm } from '@/components/JoinRequestForm'
import { JoinRequestsPanel } from '@/components/JoinRequestsPanel'
import { JamMyAvailabilitySection } from '@/components/JamMyAvailabilitySection'
import { JamScheduleOverlapSection } from '@/components/JamScheduleOverlap'
import { Loading } from '@/components/Loading'
import { LocationSection } from '@/components/LocationSection'
import { PublicJamView } from '@/components/PublicJamView'
import { SongListSection } from '@/components/SongListSection'
import { formatJamWhenLabel } from '@/lib/jamWhen'
import type { JamScheduleOverlap } from '@/lib/scheduleOverlap'
import { useLocale } from '@/i18n/LocaleContext'
import { telegramAppName, telegramBotUsername } from '@/lib/config'
import type { VoteValue as LocationVoteValue } from '@/lib/locationList'
import type { VoteValue } from '@/lib/songList'
import { buildJamTelegramLink } from '@/lib/telegramDeepLink'
import { copyTextToClipboard, shareJamLink } from '@/lib/telegramShare'
import { seatRoleLabel } from '@/lib/utils'
import {
  isJamOpenForJoin,
  type JamJoinRequest,
  type PublicJam,
  type SuggestedJamWindow,
} from '@/types'

function isNoAccessError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string; message?: string }
  if (e.code === 'PGRST116') return true
  const msg = (e.message ?? '').toLowerCase()
  return (
    msg.includes('0 rows') ||
    msg.includes('not found') ||
    msg.includes('row-level security') ||
    msg.includes('permission denied')
  )
}

export function JamDetailPage() {
  const { jamId } = useParams<{ jamId: string }>()
  const { session } = useAuth()
  const { t, locale } = useLocale()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [noAccess, setNoAccess] = useState(false)
  const [detail, setDetail] = useState<Awaited<
    ReturnType<typeof getJamDetail>
  > | null>(null)
  const [songList, setSongList] = useState<JamSongList | null>(null)
  const [locationList, setLocationList] = useState<JamLocationList | null>(null)
  const [scheduleOverlap, setScheduleOverlap] =
    useState<JamScheduleOverlap | null>(null)
  const [suggestedWhen, setSuggestedWhen] =
    useState<SuggestedJamWindow | null>(null)
  const [sectionErrors, setSectionErrors] = useState<{
    songs?: string
    locations?: string
    schedule?: string
    suggest?: string
  }>({})
  const [feedbackDone, setFeedbackDone] = useState(false)
  const [rating, setRating] = useState(4)
  const [showedUp, setShowedUp] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [applySuggestedBusy, setApplySuggestedBusy] = useState(false)
  const [lifecycleBusy, setLifecycleBusy] = useState(false)
  const [songsBusy, setSongsBusy] = useState(false)
  const [locationsBusy, setLocationsBusy] = useState(false)
  const [myJoin, setMyJoin] = useState<JamJoinRequest | null>(null)
  const [joinRefresh, setJoinRefresh] = useState(0)
  const [publicJam, setPublicJam] = useState<PublicJam | null>(null)
  const [friendsOnlyDenied, setFriendsOnlyDenied] = useState(false)

  async function refreshSongs(id: string, userId: string) {
    const list = await listJamSongs(id, userId)
    setSongList(list)
  }

  async function refreshLocations(id: string, userId: string) {
    const list = await listJamLocations(id, userId)
    setLocationList(list)
  }

  async function loadPublicPreview(id: string, userId: string) {
    const result = await getPublicJamResult(id)
    const join = await getMyJoinRequest(id, userId)
    if (result.kind === 'jam') {
      setPublicJam(result.jam)
      setFriendsOnlyDenied(false)
      setNoAccess(false)
    } else if (result.kind === 'denied') {
      setPublicJam(null)
      setFriendsOnlyDenied(true)
      setNoAccess(true)
    } else {
      setPublicJam(null)
      setFriendsOnlyDenied(false)
      setNoAccess(true)
    }
    setMyJoin(join)
    setDetail(null)
    setSongList(null)
    setLocationList(null)
    setScheduleOverlap(null)
    setSuggestedWhen(null)
  }

  useEffect(() => {
    if (!jamId || !session) return
    let cancelled = false
    ;(async () => {
      try {
        let d = await getJamDetail(jamId)
        // Matching only works with a concrete window; skip no-op for idea-jams.
        if (
          d.jam.window_start &&
          d.jam.window_end &&
          d.jam.status === 'matching' &&
          (d.jam.audience ?? 'open') !== 'invite'
        ) {
          await runMatching(jamId).catch(() => 0)
          d = await getJamDetail(jamId)
        }
        const done = await hasSubmittedFeedback(jamId, session.user.id)
        const isMemberLoad =
          d.jam.creator_id === session.user.id ||
          d.seats.some((s) => s.filled_by === session.user.id)
        let songs: JamSongList | null = null
        let locations: JamLocationList | null = null
        let schedule: JamScheduleOverlap | null = null
        const nextSectionErrors: {
          songs?: string
          locations?: string
          schedule?: string
          suggest?: string
        } = {}
        try {
          songs = await listJamSongs(jamId, session.user.id)
        } catch {
          // Non-participants get nothing from RLS; leave song list hidden.
          songs = null
          if (isMemberLoad) {
            nextSectionErrors.songs = t.jam.sectionSongsFailed
          }
        }
        try {
          locations = await listJamLocations(jamId, session.user.id)
        } catch {
          locations = null
          if (isMemberLoad) {
            nextSectionErrors.locations = t.jam.sectionLocationsFailed
          }
        }
        try {
          schedule = await fetchJamScheduleOverlap(jamId)
        } catch {
          schedule = null
          if (isMemberLoad) {
            nextSectionErrors.schedule = t.jam.sectionScheduleFailed
          }
        }
        let suggested: SuggestedJamWindow | null = null
        if (!d.jam.window_start) {
          try {
            suggested = await fetchSuggestedJamWindow(jamId)
          } catch {
            suggested = null
            if (isMemberLoad) {
              nextSectionErrors.suggest = t.jam.sectionSuggestFailed
            }
          }
        }
        const join =
          d.jam.creator_id === session.user.id
            ? null
            : await getMyJoinRequest(jamId, session.user.id)
        if (!cancelled) {
          setDetail(d)
          setPublicJam(null)
          setFeedbackDone(done)
          setSongList(songs)
          setLocationList(locations)
          setScheduleOverlap(schedule)
          setSuggestedWhen(suggested)
          setSectionErrors(nextSectionErrors)
          setMyJoin(join)
          setNoAccess(false)
        }
      } catch (err) {
        if (!cancelled) {
          if (isNoAccessError(err)) {
            setError(null)
            try {
              await loadPublicPreview(jamId, session.user.id)
            } catch {
              setNoAccess(true)
              setPublicJam(null)
              setSongList(null)
              setLocationList(null)
              setScheduleOverlap(null)
            }
          } else {
            setError(err instanceof Error ? err.message : t.common.error)
          }
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [jamId, session, t.common.error])

  async function onFeedback() {
    if (!jamId) return
    setSubmitting(true)
    setError(null)
    try {
      await submitFeedback({
        jam_id: jamId,
        rating,
        everyone_showed_up: showedUp,
      })
      setFeedbackDone(true)
      const d = await getJamDetail(jamId)
      setDetail(d)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error)
    } finally {
      setSubmitting(false)
    }
  }

  function jamShareUrl(): string | null {
    if (!jamId || !telegramBotUsername) return null
    try {
      return buildJamTelegramLink(jamId, {
        botUsername: telegramBotUsername,
        appName: telegramAppName,
      })
    } catch {
      return null
    }
  }

  async function onShare() {
    const url = jamShareUrl()
    if (!url) {
      setError(t.jam.shareUnavailable)
      return
    }
    setShareBusy(true)
    setError(null)
    try {
      await shareJamLink({ url, text: t.jam.shareText })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : t.common.error)
    } finally {
      setShareBusy(false)
    }
  }

  async function onCopyLink() {
    const url = jamShareUrl()
    if (!url) {
      setError(t.jam.shareUnavailable)
      return
    }
    const ok = await copyTextToClipboard(url)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      setError(t.common.error)
    }
  }

  async function withSongs(action: () => Promise<void>) {
    if (!jamId || !session) return
    setSongsBusy(true)
    try {
      await action()
      await refreshSongs(jamId, session.user.id)
    } finally {
      setSongsBusy(false)
    }
  }

  async function withLocations(action: () => Promise<void>) {
    if (!jamId || !session) return
    setLocationsBusy(true)
    try {
      await action()
      await refreshLocations(jamId, session.user.id)
    } finally {
      setLocationsBusy(false)
    }
  }

  async function refreshDetail() {
    if (!jamId || !session) return
    try {
      const d = await getJamDetail(jamId)
      setDetail(d)
      setPublicJam(null)
      setNoAccess(false)
      if (d.jam.creator_id !== session.user.id) {
        setMyJoin(await getMyJoinRequest(jamId, session.user.id))
      } else {
        setMyJoin(null)
      }
      try {
        await refreshSongs(jamId, session.user.id)
      } catch {
        setSongList(null)
      }
    } catch (err) {
      if (isNoAccessError(err)) {
        await loadPublicPreview(jamId, session.user.id)
      } else {
        throw err
      }
    }
    setJoinRefresh((n) => n + 1)
  }

  if (loading) return <Loading />

  if (!detail && publicJam && session) {
    return (
      <div className="space-y-5 pb-6">
        <Link to="/" className="text-sm text-mute">
          ← {t.common.back}
        </Link>
        <PublicJamView jam={publicJam} />
        <JoinRequestForm
          jam={{
            id: publicJam.id,
            status: publicJam.status,
            window_end: publicJam.window_end,
          }}
          existing={myJoin}
          onSubmitted={refreshDetail}
        />
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    )
  }

  if (!detail) {
    return (
      <div>
        <Link to="/" className="text-sm text-mute">
          ← {t.common.back}
        </Link>
        {noAccess ? (
          <div className="mt-6 space-y-2">
            <h1 className="font-display text-xl">
              {friendsOnlyDenied
                ? t.jam.friendsOnlyTitle
                : t.jam.noAccessTitle}
            </h1>
            <p className="text-sm text-mute">
              {friendsOnlyDenied
                ? t.jam.friendsOnlyBody
                : t.jam.noAccessBody}
            </p>
          </div>
        ) : (
          <p className="mt-4 text-danger">{error ?? t.common.error}</p>
        )}
      </div>
    )
  }

  const { jam, seats, members } = detail
  const isMember = members.some((m) => m.profile.id === session?.user.id)
  const isInitiator = jam.creator_id === session?.user.id
  const windowEnded =
    jam.window_end == null ||
    new Date(jam.window_end).getTime() < Date.now()
  const canFeedback =
    isMember &&
    (jam.status === 'confirmed' || jam.status === 'completed') &&
    !feedbackDone &&
    windowEnded
  const canCancel =
    isInitiator &&
    (jam.status === 'matching' || jam.status === 'confirmed')
  const canComplete =
    isInitiator && jam.status === 'confirmed' && windowEnded
  const canShare = Boolean(telegramBotUsername)
  const canRequestJoin =
    !isInitiator &&
    !isMember &&
    isJamOpenForJoin(jam.status, jam.window_end)

  return (
    <div className="space-y-5 pb-6">
      <Link to="/" className="text-sm text-mute">
        ← {t.common.back}
      </Link>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs uppercase tracking-wide text-amber">
            {jam.status === 'confirmed'
              ? t.jam.confirmedTitle
              : t.formats[jam.format]}
          </p>
          {(jam.audience ?? 'open') === 'friends' ? (
            <span className="rounded-full bg-teal/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal">
              {t.jam.friendsOnlyBadge}
            </span>
          ) : null}
          {(jam.audience ?? 'open') === 'invite' ? (
            <span className="rounded-full bg-amber/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber">
              {t.jam.inviteOnlyBadge}
            </span>
          ) : null}
        </div>
        <h1 className="font-display mt-1 text-2xl">
          {jam.theme?.trim() || t.formats[jam.format]}
        </h1>
        <p className="mt-2 text-sm text-mute">
          {t.jam.time}:{' '}
          {formatJamWhenLabel(
            {
              window_start: jam.window_start,
              window_end: jam.window_end,
              suggested_window_start: suggestedWhen?.window_start,
              suggested_window_end: suggestedWhen?.window_end,
              suggested_match_count: suggestedWhen?.match_count,
              suggested_participant_count: suggestedWhen?.participant_count,
              suggested_matched_names: suggestedWhen?.matched_names,
            },
            locale,
            {
              noDate: t.home.noDate,
              suggestedSuffix: t.home.suggestedDate,
              partialSuffix: t.home.suggestedPartial,
            },
          )}
        </p>
        <p className="text-sm text-mute">
          {t.jam.place}: {jam.area || '—'}
          {jam.base_name ? ` · ${jam.base_name}` : ''}
        </p>
      </div>

      {canShare && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={shareBusy}
            onClick={onShare}
            className="rounded-xl bg-teal px-4 py-2.5 text-sm font-semibold text-ink disabled:opacity-60"
          >
            {t.jam.shareTelegram}
          </button>
          <button
            type="button"
            onClick={onCopyLink}
            className="rounded-xl border border-line px-4 py-2.5 text-sm text-cream"
          >
            {copied ? t.jam.linkCopied : t.jam.copyLink}
          </button>
        </div>
      )}

      {isInitiator &&
      jam.status === 'matching' &&
      !jam.window_start &&
      (jam.audience ?? 'open') !== 'invite' ? (
        <section className="rounded-2xl border border-amber/40 bg-amber/10 p-4">
          <p className="text-sm text-cream">{t.jam.matchingNeedsDate}</p>
          {(suggestedWhen?.participant_count ?? 0) > 2 ? (
            <p className="mt-2 text-sm text-amber">
              {t.jam.matchingPickFromCalendar}
            </p>
          ) : null}
          {suggestedWhen?.window_start &&
          suggestedWhen.window_end &&
          ((suggestedWhen.participant_count ?? 0) <= 2 ||
            (suggestedWhen.match_count ?? 0) >=
              (suggestedWhen.participant_count ?? 0)) ? (
            <button
              type="button"
              disabled={applySuggestedBusy}
              className="mt-3 rounded-xl bg-teal px-4 py-2.5 text-sm font-semibold text-ink disabled:opacity-60"
              onClick={async () => {
                if (!jamId) return
                setApplySuggestedBusy(true)
                setError(null)
                try {
                  await applyJamWindowAndMatch({
                    jam_id: jamId,
                    window_start: suggestedWhen.window_start,
                    window_end: suggestedWhen.window_end,
                  })
                  await refreshDetail()
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : t.common.error,
                  )
                } finally {
                  setApplySuggestedBusy(false)
                }
              }}
            >
              {applySuggestedBusy
                ? t.common.loading
                : t.jam.applySuggestedMatch}
            </button>
          ) : null}
        </section>
      ) : null}

      {isInitiator ? (
        <EditJamSection jam={jam} seats={seats} onUpdated={refreshDetail} />
      ) : null}

      {isInitiator ? (
        <JoinRequestsPanel
          jam={jam}
          refreshKey={joinRefresh}
          onChanged={refreshDetail}
        />
      ) : null}

      {canRequestJoin || myJoin ? (
        <JoinRequestForm
          jam={jam}
          existing={myJoin}
          onSubmitted={refreshDetail}
        />
      ) : null}

      {isMember && jamId && session ? (
        <JamMyAvailabilitySection
          jamId={jamId}
          userId={session.user.id}
          onSaved={async () => {
            try {
              setScheduleOverlap(await fetchJamScheduleOverlap(jamId))
            } catch {
              setScheduleOverlap(null)
            }
            if (!jam.window_start) {
              try {
                setSuggestedWhen(await fetchSuggestedJamWindow(jamId))
              } catch {
                setSuggestedWhen(null)
              }
            }
          }}
        />
      ) : null}

      {sectionErrors.schedule ? (
        <p className="text-sm text-amber">{sectionErrors.schedule}</p>
      ) : null}
      {sectionErrors.suggest ? (
        <p className="text-sm text-amber">{sectionErrors.suggest}</p>
      ) : null}

      {scheduleOverlap ? (
        <JamScheduleOverlapSection
          data={scheduleOverlap}
          windowStart={jam.window_start}
          windowEnd={jam.window_end}
          canPickWindow={
            isInitiator &&
            jam.status === 'matching' &&
            !jam.window_start &&
            (jam.audience ?? 'open') !== 'invite'
          }
          pickBusy={applySuggestedBusy}
          onPickWindow={async (window) => {
            if (!jamId) return
            setApplySuggestedBusy(true)
            setError(null)
            try {
              await applyJamWindowAndMatch({
                jam_id: jamId,
                window_start: window.window_start,
                window_end: window.window_end,
              })
              await refreshDetail()
            } catch (err) {
              setError(err instanceof Error ? err.message : t.common.error)
            } finally {
              setApplySuggestedBusy(false)
            }
          }}
        />
      ) : null}

      <section className="rounded-2xl border border-line bg-panel/90 p-4">
        <h2 className="text-sm text-mute">{t.home.seats}</h2>
        <ul className="mt-3 space-y-3">
          {seats.map((seat) => {
            const member = members.find((m) => m.seat_id === seat.id)
            return (
              <li
                key={seat.id}
                className="flex items-center justify-between gap-2 border-b border-line/60 pb-2 last:border-0"
              >
                <div>
                  <p className="font-medium">
                    {seatRoleLabel(seat, t.instruments)}
                    {seat.is_creator ? (
                      <span className="text-mute"> ({t.common.me})</span>
                    ) : null}
                  </p>
                  {member ? (
                    <p className="text-sm text-cream">
                      {member.profile.display_name}
                      {member.profile.telegram_handle
                        ? ` · @${member.profile.telegram_handle}`
                        : ''}
                    </p>
                  ) : (
                    <p className="text-sm text-amber">
                      {seat.status === 'invited'
                        ? t.home.matching
                        : t.home.openSeats}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {sectionErrors.locations ? (
        <p className="text-sm text-amber">{sectionErrors.locations}</p>
      ) : null}
      {locationList && session ? (
        <LocationSection
          userId={session.user.id}
          items={locationList.items}
          proposals={locationList.proposals}
          busy={locationsBusy}
          onProposeExisting={async (locationId) => {
            await withLocations(async () => {
              await addJamLocation({
                jam_id: jam.id,
                location_id: locationId,
              })
            })
          }}
          onProposeNew={async (draft) => {
            await withLocations(async () => {
              await addJamLocation({ jam_id: jam.id, draft })
            })
          }}
          onUpdate={async (input) => {
            await withLocations(async () => {
              await updateLocation(input)
            })
          }}
          onRemove={async (proposalId) => {
            await withLocations(async () => {
              await removeJamLocationProposal(proposalId)
            })
          }}
          onVote={async (proposalId, value: LocationVoteValue | null) => {
            await withLocations(async () => {
              await setLocationVote({ proposal_id: proposalId, value })
            })
          }}
        />
      ) : null}

      {sectionErrors.songs ? (
        <p className="text-sm text-amber">{sectionErrors.songs}</p>
      ) : null}
      {songList && session ? (
        <SongListSection
          userId={session.user.id}
          items={songList.items}
          songs={songList.songs}
          busy={songsBusy}
          onAdd={async ({ title, artist }) => {
            await withSongs(async () => {
              await addJamSong({ jam_id: jam.id, title, artist })
            })
          }}
          onUpdate={async ({ id, title, artist }) => {
            await withSongs(async () => {
              await updateJamSong({ id, title, artist })
            })
          }}
          onDelete={async (songId) => {
            await withSongs(async () => {
              await deleteJamSong(songId)
            })
          }}
          onVote={async (songId, value: VoteValue | null) => {
            await withSongs(async () => {
              await setSongVote({ song_id: songId, value })
            })
          }}
        />
      ) : null}

      {jam.status === 'confirmed' && (
        <section className="rounded-2xl border border-ok/30 bg-ok/10 p-4 text-sm">
          <p className="font-medium text-ok">{t.jam.confirmedTitle}</p>
          <p className="mt-2 text-mute">{t.jam.contacts}</p>
          <ul className="mt-2 space-y-1">
            {members.map((m) => (
              <li key={m.seat_id}>
                {m.profile.display_name}
                {m.profile.telegram_handle
                  ? ` — @${m.profile.telegram_handle}`
                  : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {canCancel || canComplete ? (
        <section className="flex flex-wrap gap-2">
          {canComplete ? (
            <button
              type="button"
              disabled={lifecycleBusy}
              className="rounded-xl border border-teal/50 px-4 py-2.5 text-sm font-semibold text-teal disabled:opacity-60"
              onClick={async () => {
                if (!jamId) return
                setLifecycleBusy(true)
                setError(null)
                try {
                  await completeJam(jamId)
                  await refreshDetail()
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : t.common.error,
                  )
                } finally {
                  setLifecycleBusy(false)
                }
              }}
            >
              {t.jam.completeJam}
            </button>
          ) : null}
          {canCancel ? (
            <button
              type="button"
              disabled={lifecycleBusy}
              className="rounded-xl border border-danger/50 px-4 py-2.5 text-sm font-semibold text-danger disabled:opacity-60"
              onClick={async () => {
                if (!jamId) return
                if (!window.confirm(t.jam.cancelConfirm)) return
                setLifecycleBusy(true)
                setError(null)
                try {
                  const { notify } = await cancelJam(jamId)
                  if (!notify.ok) {
                    setError(t.jam.cancelNotifySkipped)
                  }
                  await refreshDetail()
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : t.common.error,
                  )
                } finally {
                  setLifecycleBusy(false)
                }
              }}
            >
              {t.jam.cancelJam}
            </button>
          ) : null}
        </section>
      ) : null}

      {canFeedback && (
        <section className="space-y-3 rounded-2xl border border-line bg-panel p-4">
          <h2 className="font-display text-lg">{t.jam.feedback}</h2>
          <label className="block text-sm text-mute">
            {t.jam.howWasIt} ({rating}/5)
            <input
              type="range"
              min={1}
              max={5}
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="mt-2 w-full"
            />
          </label>
          <div>
            <p className="text-sm text-mute">{t.jam.showedUp}</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setShowedUp(true)}
                className={`rounded-full px-3 py-1.5 text-sm ${
                  showedUp ? 'bg-teal text-ink' : 'border border-line text-mute'
                }`}
              >
                {t.jam.yes}
              </button>
              <button
                type="button"
                onClick={() => setShowedUp(false)}
                className={`rounded-full px-3 py-1.5 text-sm ${
                  !showedUp ? 'bg-danger text-ink' : 'border border-line text-mute'
                }`}
              >
                {t.jam.no}
              </button>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onFeedback}
            className="w-full rounded-xl bg-amber px-4 py-3 font-semibold text-ink disabled:opacity-60"
          >
            {t.jam.submitFeedback}
          </button>
        </section>
      )}

      {feedbackDone && (
        <p className="text-sm text-teal">{t.jam.feedbackDone}</p>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}
