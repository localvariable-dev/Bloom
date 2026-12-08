import { Hono } from 'hono'
import { z } from 'zod'
import {
  clearSessionCookie,
  requireAuth,
  SESSION_TTL_SECONDS,
  setSessionCookie,
} from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../services/crypto'
import { rateLimit } from '../services/rateLimit'
import { assertNoDbError, getSupabase } from '../services/supabase'
import type { AppVariables, Env } from '../types/env'

const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  preferredName: z.string().trim().max(40).optional(),
})

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
})

export const authRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

authRoutes.post(
  '/register',
  rateLimit({ bucket: 'auth-register', limit: 10, windowSeconds: 60 }),
  async (c) => {
    const parsed = await parseJsonBody(c, registerSchema)
    if (!parsed.ok) return parsed.response

    const email = parsed.data.email.toLowerCase()
    const supabase = getSupabase(c.env)

    const { data: existing, error: existingErr } = await supabase
      .from('users')
      .select('id')
      .eq('email', email)
      .maybeSingle()
    assertNoDbError(existingErr, 'register.checkExisting')

    if (existing) {
      return c.json({ error: 'An account with this email already exists' }, 409)
    }

    const userId = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()

    const { hash, salt } = await hashPassword(parsed.data.password)
    const rawToken = generateSessionToken()
    const secret = c.env.SESSION_SECRET || 'dev-fallback-secret'
    const tokenHash = await hashSessionToken(rawToken, secret)
    const preferredName = parsed.data.preferredName?.trim() || 'Friend'

    const { error: userErr } = await supabase.from('users').insert({
      id: userId,
      email,
      password_hash: hash,
      password_salt: salt,
      created_at: nowIso,
      updated_at: nowIso,
    })
    assertNoDbError(userErr, 'register.insertUser')

    const [profileRes, settingsRes, sessionRes] = await Promise.all([
      supabase.from('profiles').insert({
        user_id: userId,
        preferred_name: preferredName,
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
      supabase.from('sessions').insert({
        user_id: userId,
        token_hash: tokenHash,
        expires_at: expiresAt,
        created_at: nowIso,
      }),
    ])

    const childErr = profileRes.error || settingsRes.error || sessionRes.error
    if (childErr) {
      await supabase.from('users').delete().eq('id', userId)
      assertNoDbError(childErr, 'register.initUserRecords')
    }

    setSessionCookie(c, rawToken)

    return c.json(
      {
        user: { id: userId, email },
      },
      201,
    )
  },
)

authRoutes.post(
  '/login',
  rateLimit({ bucket: 'auth-login', limit: 15, windowSeconds: 60 }),
  async (c) => {
    const parsed = await parseJsonBody(c, loginSchema)
    if (!parsed.ok) return parsed.response

    const email = parsed.data.email.toLowerCase()
    const supabase = getSupabase(c.env)

    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('id, email, password_hash, password_salt')
      .eq('email', email)
      .maybeSingle()
    assertNoDbError(userErr, 'login.lookupUser')

    if (!user) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    const valid = await verifyPassword(parsed.data.password, user.password_hash, user.password_salt)
    if (!valid) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    const nowIso = new Date().toISOString()
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()
    const rawToken = generateSessionToken()
    const secret = c.env.SESSION_SECRET || 'dev-fallback-secret'
    const tokenHash = await hashSessionToken(rawToken, secret)

    const { error: sessionErr } = await supabase.from('sessions').insert({
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_at: nowIso,
    })
    assertNoDbError(sessionErr, 'login.createSession')

    setSessionCookie(c, rawToken)

    return c.json({
      user: { id: user.id, email: user.email },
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
