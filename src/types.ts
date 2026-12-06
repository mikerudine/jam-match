export type Instrument = 'drums' | 'bass' | 'guitar' | 'keys' | 'vocals' | 'other'
export type Level = 'beginner' | 'intermediate' | 'advanced'
export type JamFormat = 'free_jam' | 'cover_practice' | 'permanent_band'
export type JamStatus = 'matching' | 'confirmed' | 'cancelled' | 'completed'
export type SeatStatus = 'open' | 'invited' | 'filled'
export type InviteStatus = 'pending' | 'accepted' | 'skipped' | 'expired'
export type JoinRequestStatus = 'pending' | 'accepted' | 'declined'
/** open = public feed; friends = fr_ link circle; invite = jam link only */
export type JamAudience = 'open' | 'friends' | 'invite'
export type Locale = 'uk' | 'en'

export const INSTRUMENTS: Instrument[] = [
  'drums',
  'bass',
  'guitar',
  'keys',
  'vocals',
  'other',
]

export const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced']

export const JAM_FORMATS: JamFormat[] = [
  'free_jam',
  'cover_practice',
  'permanent_band',
]

export const GENRE_OPTIONS = [
  'rock',
  'indie',
  'punk',
  'metal',
  'jazz',
  'blues',
  'funk',
  'soul',
  'electronic',
  'folk',
  'pop',
  'hiphop',
  'experimental',
] as const

export const AREA_OPTIONS = [
  'Podil',
  'Kontraktova',
  'Vokzalna',
  'Lukianivka',
  'Center',
  'Other Kyiv',
] as const

/** Weekly grid: Mon=0 … Sun=6, hours 00–23 inclusive (full day). */
export const AVAIL_DAYS = 7
export const AVAIL_HOUR_START = 0
export const AVAIL_HOUR_END = 23

export interface Profile {
  id: string
  display_name: string
  telegram_handle: string | null
  telegram_id: number | null
  telegram_first_name: string | null
  telegram_last_name: string | null
  telegram_photo_url: string | null
  /** Bot may message this user (Login Widget write / Mini App requestWriteAccess). */
  telegram_write_access?: boolean
  instruments: Instrument[]
  genres: string[]
  level: Level
  preferred_areas: string[]
  demo_url: string | null
  reliability_score: number
  reliability_count: number
  locale: Locale
  created_at: string
  updated_at: string
}

export interface AvailabilitySlot {
  id?: string
  user_id: string
  day_of_week: number
  hour: number
}

/** Weekly hour marked red — definitely can't (separate from free slots). */
export interface AvailabilityBlockedSlot {
  user_id: string
  day_of_week: number
  hour: number
}

/** Calendar-day override on top of the weekly grid. */
export type AvailabilityDateOverrideMode = 'full' | 'off'

export interface AvailabilityDateOverride {
  user_id: string
  on_date: string
  mode: AvailabilityDateOverrideMode
}

export interface JamRequest {
  id: string
  creator_id: string
  /** Free-text idea / title — enough to create a jam. */
  theme: string | null
  format: JamFormat
  genres: string[]
  area: string | null
  base_name: string | null
  /** Optional until the organizer picks a slot. */
  window_start: string | null
  window_end: string | null
  status: JamStatus
  invite_ttl_hours: number
  audience: JamAudience
  created_at: string
}

export interface JamSeat {
  id: string
  jam_id: string
  role: Instrument
  /** Freeform label when role is other (e.g. maracas). */
  role_label: string | null
  filled_by: string | null
  is_creator: boolean
  status: SeatStatus
  sort_order: number
}

export interface JamJoinRequest {
  id: string
  jam_id: string
  requester_id: string
  role: string
  note: string | null
  status: JoinRequestStatus
  seat_id: string | null
  created_at: string
  responded_at: string | null
}

/** Safe preview for non-participants (no base_name / contacts / member ids). */
export interface PublicJamSeat {
  role: Instrument
  role_label: string | null
  is_creator: boolean
  filled: boolean
}

export interface PublicJam {
  id: string
  format: JamFormat
  genres: string[]
  area: string | null
  window_start: string | null
  window_end: string | null
  status: JamStatus
  audience?: JamAudience
  initiator_display_name: string
  seats: PublicJamSeat[]
  filled_count: number
  open_count: number
  /** Present when window is unset — nearest overlap from schedules. */
  suggested_window_start?: string | null
  suggested_window_end?: string | null
  suggested_match_count?: number | null
  suggested_participant_count?: number | null
  suggested_matched_names?: string[] | null
}

export interface SuggestedJamWindow {
  window_start: string
  window_end: string
  match_count: number
  participant_count: number
  matched_user_ids?: string[]
  matched_names?: string[]
}

/** Explicit deny payload from get_public_jam for friends-only jams. */
export interface PublicJamDenied {
  denied: 'friends_only'
}

export function isPublicJamDenied(
  value: unknown,
): value is PublicJamDenied {
  return (
    !!value &&
    typeof value === 'object' &&
    (value as PublicJamDenied).denied === 'friends_only'
  )
}

/** Matching or confirmed, and not past — open for join requests. */
export function isJamOpenForJoin(
  status: JamStatus,
  windowEnd: string | Date | null | undefined,
): boolean {
  if (status !== 'matching' && status !== 'confirmed') return false
  if (!windowEnd) return true
  return new Date(windowEnd).getTime() > Date.now()
}

/** Past by date, or finished/cancelled — belongs in profile archive. */
export function isJamArchived(
  jam: Pick<JamRequest, 'status' | 'window_end'>,
): boolean {
  if (jam.status === 'completed' || jam.status === 'cancelled') return true
  if (jam.window_end && new Date(jam.window_end).getTime() < Date.now()) {
    return true
  }
  return false
}

export function jamDisplayTitle(
  jam: Pick<JamRequest, 'theme' | 'format'>,
  formats: Record<JamFormat, string>,
): string {
  const theme = jam.theme?.trim()
  if (theme) return theme
  return formats[jam.format]
}

export interface JamInvite {
  id: string
  jam_id: string
  seat_id: string
  invitee_id: string
  status: InviteStatus
  expires_at: string
  created_at: string
}

export interface JamFeedback {
  id: string
  jam_id: string
  from_user_id: string
  rating: number
  everyone_showed_up: boolean
  created_at: string
}

export interface InboxInvite extends JamInvite {
  jam: JamRequest
  seat: JamSeat
  creator?: Pick<Profile, 'id' | 'display_name' | 'telegram_handle'>
}

export interface ConfirmedMember {
  seat_id: string
  role: Instrument
  profile: Pick<
    Profile,
    'id' | 'display_name' | 'telegram_handle' | 'instruments' | 'demo_url'
  >
}
