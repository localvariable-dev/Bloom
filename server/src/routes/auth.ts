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
    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>()

    if (existing) {
      return c.json({ error: 'An account with this email already exists' }, 409)
    }

    const userId = crypto.randomUUID()
    const profileId = crypto.randomUUID()
    const settingsId = crypto.randomUUID()
    const sessionId = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()

    const { hash, salt } = await hashPassword(parsed.data.password)
    const rawToken = generateSessionToken()
    const secret = c.env.SESSION_SECRET || 'dev-fallback-secret'
    const tokenHash = await hashSessionToken(rawToken, secret)
    const preferredName = parsed.data.preferredName?.trim() || 'Friend'

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO users (id, email, password_hash, password_salt, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(userId, email, hash, salt, nowIso, nowIso),
      c.env.DB.prepare(
        `INSERT INTO profiles (id, user_id, preferred_name, average_cycle_length, average_period_duration, cycle_regularity, tracking_goals, onboarding_completed, created_at, updated_at)
         VALUES (?, ?, ?, 29, 5, 'regular', '[]', 0, ?, ?)`,
      ).bind(profileId, userId, preferredName, nowIso, nowIso),
      c.env.DB.prepare(
        `INSERT INTO user_settings (id, user_id, theme, period_reminder, period_reminder_days_before, daily_checkin_reminder, symptom_log_reminder, updated_at)
         VALUES (?, ?, 'warm-editorial', 1, 2, 1, 0, ?)`,
      ).bind(settingsId, userId, nowIso),
      c.env.DB.prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).bind(sessionId, userId, tokenHash, expiresAt, nowIso),
    ])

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
    const user = await c.env.DB.prepare(
      'SELECT id, email, password_hash, password_salt FROM users WHERE email = ?',
    )
      .bind(email)
      .first<{
        id: string
        email: string
        password_hash: string
        password_salt: string
      }>()

    if (!user) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    const valid = await verifyPassword(parsed.data.password, user.password_hash, user.password_salt)
    if (!valid) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    const sessionId = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()
    const rawToken = generateSessionToken()
    const secret = c.env.SESSION_SECRET || 'dev-fallback-secret'
    const tokenHash = await hashSessionToken(rawToken, secret)

    await c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(sessionId, user.id, tokenHash, expiresAt, nowIso)
      .run()

    setSessionCookie(c, rawToken)

    return c.json({
      user: { id: user.id, email: user.email },
    })
  },
)

authRoutes.post('/logout', requireAuth, async (c) => {
  const sessionId = c.get('sessionId')
  await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run()
  clearSessionCookie(c)
  return c.json({ ok: true })
})

authRoutes.get('/me', requireAuth, async (c) => {
  const user = c.get('user')
  return c.json({ user })
})

authRoutes.delete('/account', requireAuth, async (c) => {
  const user = c.get('user')
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run()
  clearSessionCookie(c)
  return c.json({ ok: true })
})
