import { Hono } from 'hono'
import { z } from 'zod'
import {
  clearSessionCookie,
  requireAuth,
  SESSION_TTL_SECONDS,
  setSessionCookie,
} from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { generateSessionToken, hashSessionToken } from '../services/crypto'
import { rateLimit } from '../services/rateLimit'
import { assertNoDbError, getSupabase } from '../services/supabase'
import type { AppVariables, Env } from '../types/env'

const googleAuthSchema = z.object({
  credential: z.string().trim().min(20, 'Valid Google ID token is required'),
})

interface GoogleTokenInfo {
  aud?: string
  iss?: string
  email?: string
  email_verified?: boolean | string
  given_name?: string
  name?: string
  exp?: string
}

export const authRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

authRoutes.post(
  '/google',
  rateLimit({ bucket: 'auth-google', limit: 20, windowSeconds: 60 }),
  async (c) => {
    const expectedClientId = c.env.GOOGLE_CLIENT_ID?.trim()
    if (!expectedClientId) {
      return c.json({ error: 'Google Sign-In is not configured on the server' }, 500)
    }

    const parsed = await parseJsonBody(c, googleAuthSchema)
    if (!parsed.ok) return parsed.response

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.credential)}`,
    )
    if (!verifyRes.ok) {
      return c.json({ error: 'Invalid or expired Google token' }, 401)
    }

    const tokenInfo = (await verifyRes.json()) as GoogleTokenInfo
    const isValidIssuer =
      tokenInfo.iss === 'accounts.google.com' || tokenInfo.iss === 'https://accounts.google.com'
    const isVerifiedEmail =
      tokenInfo.email_verified === true || tokenInfo.email_verified === 'true'
    const expSec = Number.parseInt(tokenInfo.exp || '0', 10)

    if (
      tokenInfo.aud !== expectedClientId ||
      !isValidIssuer ||
      !tokenInfo.email ||
      !isVerifiedEmail ||
      expSec <= Math.floor(Date.now() / 1000)
    ) {
      return c.json({ error: 'Google token verification failed' }, 401)
    }

    const email = tokenInfo.email.toLowerCase()
    const supabase = getSupabase(c.env)

    const { data: existingUser, error: lookupErr } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', email)
      .maybeSingle()
    assertNoDbError(lookupErr, 'googleAuth.lookupUser')

    let userId = existingUser?.id
    const nowIso = new Date().toISOString()

    if (!userId) {
      userId = crypto.randomUUID()
      const preferredName = (tokenInfo.given_name || tokenInfo.name || 'Friend')
        .trim()
        .slice(0, 40)

      const { error: userErr } = await supabase.from('users').insert({
        id: userId,
        email,
        password_hash: 'google-oauth',
        password_salt: 'google-oauth',
        created_at: nowIso,
        updated_at: nowIso,
      })
      assertNoDbError(userErr, 'googleAuth.insertUser')

      const [profileRes, settingsRes] = await Promise.all([
        supabase.from('profiles').insert({
          user_id: userId,
          preferred_name: preferredName || 'Friend',
          average_cycle_length: 29,
          average_period_duration: 5,
          cycle_regularity: 'regular',
          tracking_goals: [],
          onboarding_completed: false,
          created_at: nowIso,
          updated_at: nowIso,
        }),
        supabase.from('user_settings').insert({
          user_id: userId,
          theme: 'warm-editorial',
          period_reminder: true,
          period_reminder_days_before: 2,
          daily_checkin_reminder: true,
          symptom_log_reminder: false,
          updated_at: nowIso,
        }),
      ])

      const initErr = profileRes.error || settingsRes.error
      if (initErr) {
        await supabase.from('users').delete().eq('id', userId)
        assertNoDbError(initErr, 'googleAuth.initUserRecords')
      }
    }

    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()
    const rawToken = generateSessionToken()
    const secret = c.env.SESSION_SECRET || 'dev-fallback-secret'
    const tokenHash = await hashSessionToken(rawToken, secret)

    const { error: sessionErr } = await supabase.from('sessions').insert({
      user_id: userId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_at: nowIso,
    })
    assertNoDbError(sessionErr, 'googleAuth.createSession')

    setSessionCookie(c, rawToken)

    return c.json({
      user: { id: userId, email },
      sessionToken: rawToken,
    })
  },
)

authRoutes.post('/logout', requireAuth, async (c) => {
  const sessionId = c.get('sessionId')
  const supabase = getSupabase(c.env)
  const { error } = await supabase.from('sessions').delete().eq('id', sessionId)
  assertNoDbError(error, 'logout.deleteSession')
  clearSessionCookie(c)
  return c.json({ ok: true })
})

authRoutes.get('/me', requireAuth, async (c) => {
  const user = c.get('user')
  return c.json({ user })
})

authRoutes.delete('/account', requireAuth, async (c) => {
  const user = c.get('user')
  const supabase = getSupabase(c.env)
  const { error } = await supabase.from('users').delete().eq('id', user.id)
  assertNoDbError(error, 'account.deleteUser')
  clearSessionCookie(c)
  return c.json({ ok: true })
})
