/**
 * telegram-auth — verify Telegram Login Widget / Mini App initData.
 *
 * Modes:
 *   widget | webapp — create-or-find auth user, return hashed_token for verifyOtp
 *   link — bind Telegram to the JWT caller (no session switch)
 *
 * Secrets (Dashboard / `supabase secrets set`, never in the repo):
 *   TELEGRAM_BOT_TOKEN
 * Auto-injected by Supabase:
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import {
  DEFAULT_MAX_AUTH_AGE_SECONDS,
  checkAuthDateFreshness,
  extractUserFromFields,
  fieldsFromWidgetUser,
  parseInitData,
  verifyTelegramHash,
  type TelegramAuthMode,
  type TelegramUserPayload,
} from './telegram_crypto.ts'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const SYNTHETIC_EMAIL_DOMAIN = 'telegram.jam-match.local'

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function syntheticEmail(telegramId: number): string {
  return `tg${telegramId}@${SYNTHETIC_EMAIL_DOMAIN}`
}

function displayNameFrom(user: TelegramUserPayload): string {
  const fromNames = [user.first_name, user.last_name]
    .filter(Boolean)
    .join(' ')
    .trim()
  return fromNames || user.username || `tg${user.id}`
}

function telegramPayload(user: TelegramUserPayload) {
  return {
    id: user.id,
    username: user.username ?? null,
    first_name: user.first_name ?? null,
    last_name: user.last_name ?? null,
    photo_url: user.photo_url ?? null,
  }
}

function telegramMetadata(user: TelegramUserPayload) {
  return {
    display_name: displayNameFrom(user),
    telegram_id: user.id,
    telegram_username: user.username ?? null,
    telegram_first_name: user.first_name ?? null,
    telegram_last_name: user.last_name ?? null,
    telegram_photo_url: user.photo_url ?? null,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' })
  }

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')

  if (!botToken || !supabaseUrl || !serviceRoleKey || !anonKey) {
    console.error('Missing TELEGRAM_BOT_TOKEN or Supabase env')
    return json(500, { error: 'server_misconfigured' })
  }

  let body: {
    mode?: TelegramAuthMode | 'link'
    initData?: string
    user?: Record<string, unknown>
  }
  try {
    body = await req.json()
  } catch {
    return json(400, { error: 'invalid_json' })
  }

  const isLink = body.mode === 'link'
  const mode: TelegramAuthMode =
    body.mode === 'webapp' || body.initData ? 'webapp' : 'widget'

  let fields: Record<string, string>
  if (!isLink && mode === 'webapp') {
    if (!body.initData || typeof body.initData !== 'string') {
      return json(400, { error: 'missing_init_data' })
    }
    fields = parseInitData(body.initData)
  } else {
    if (!body.user || typeof body.user !== 'object') {
      return json(400, { error: 'missing_user' })
    }
    fields = fieldsFromWidgetUser(body.user)
  }

  const hashMode: TelegramAuthMode = isLink ? 'widget' : mode
  const okHash = await verifyTelegramHash(fields, botToken, hashMode)
  if (!okHash) {
    return json(401, { error: 'invalid_hash' })
  }

  const tgUser = extractUserFromFields(fields, hashMode)
  if (!tgUser) {
    return json(400, { error: 'invalid_user_payload' })
  }

  if (
    !checkAuthDateFreshness(tgUser.auth_date, DEFAULT_MAX_AUTH_AGE_SECONDS)
  ) {
    return json(401, { error: 'auth_date_expired' })
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const jam = createClient(supabaseUrl, serviceRoleKey, {
    db: { schema: 'jam' },
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const metadata = telegramMetadata(tgUser)

  // --- Link Telegram to the current (email/OAuth) session ---
  if (isLink) {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return json(401, { error: 'missing_authorization' })
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser()
    if (userErr || !user) {
      return json(401, { error: 'invalid_session' })
    }

    const { data: ownerProfile } = await jam
      .from('profiles')
      .select('id')
      .eq('telegram_id', tgUser.id)
      .maybeSingle()

    if (ownerProfile?.id && ownerProfile.id !== user.id) {
      return json(409, { error: 'telegram_already_linked' })
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(
      user.id,
      { user_metadata: metadata },
    )
    if (updateErr) {
      console.error('link updateUserById failed', updateErr)
      return json(500, { error: 'link_failed' })
    }

    return json(200, {
      ok: true,
      user_id: user.id,
      telegram: telegramPayload(tgUser),
    })
  }

  // --- Sign-in / sign-up via Telegram (existing flow) ---
  const email = syntheticEmail(tgUser.id)

  const { data: existingProfile } = await jam
    .from('profiles')
    .select('id')
    .eq('telegram_id', tgUser.id)
    .maybeSingle()

  let userId = existingProfile?.id as string | undefined

  if (!userId) {
    const { data: created, error: createErr } = await admin.auth.admin.createUser(
      {
        email,
        email_confirm: true,
        user_metadata: metadata,
      },
    )

    if (createErr) {
      const { data: linkProbe, error: linkErr } =
        await admin.auth.admin.generateLink({
          type: 'magiclink',
          email,
        })
      if (linkErr || !linkProbe?.user) {
        console.error('createUser/generateLink failed', createErr, linkErr)
        return json(500, { error: 'user_upsert_failed' })
      }
      userId = linkProbe.user.id
      await admin.auth.admin.updateUserById(userId, {
        user_metadata: metadata,
      })
    } else {
      userId = created.user!.id
    }
  } else {
    await admin.auth.admin.updateUserById(userId, {
      email,
      email_confirm: true,
      user_metadata: metadata,
    })
  }

  const { data: linkData, error: linkError } =
    await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    })
  if (linkError || !linkData?.properties?.hashed_token) {
    console.error('generateLink failed', linkError)
    return json(500, { error: 'session_token_failed' })
  }

  return json(200, {
    token_hash: linkData.properties.hashed_token,
    email,
    user_id: userId,
    telegram: telegramPayload(tgUser),
  })
})
