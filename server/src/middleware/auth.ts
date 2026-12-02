import type { Context, Next } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { hashSessionToken } from '../services/crypto'
import type { AppVariables, Env } from '../types/env'

export const SESSION_COOKIE_NAME = 'bloom_session'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14 // 14 days

export function setSessionCookie(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  token: string,
  maxAgeSeconds = SESSION_TTL_SECONDS,
) {
  const isSecure = c.env.COOKIE_SECURE === 'true'
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'None' : 'Lax',
    path: '/',
    maxAge: maxAgeSeconds,
  })
}

export function clearSessionCookie(c: Context<{ Bindings: Env; Variables: AppVariables }>) {
  const isSecure = c.env.COOKIE_SECURE === 'true'
  deleteCookie(c, SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'None' : 'Lax',
    path: '/',
  })
}

export async function requireAuth(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next,
) {
  const rawToken = getCookie(c, SESSION_COOKIE_NAME)
  if (!rawToken) {
    return c.json({ error: 'Authentication required' }, 401)
  }

  const secret = c.env.SESSION_SECRET || 'dev-fallback-secret'
  const tokenHash = await hashSessionToken(rawToken, secret)
  const nowIso = new Date().toISOString()

  const session = await c.env.DB.prepare(
    `SELECT s.id AS session_id, s.expires_at, u.id AS user_id, u.email
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
  )
    .bind(tokenHash)
    .first<{
      session_id: string
      expires_at: string
      user_id: string
      email: string
    }>()

  if (!session) {
    clearSessionCookie(c)
    return c.json({ error: 'Invalid or expired session' }, 401)
  }

  if (session.expires_at <= nowIso) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?')
      .bind(session.session_id)
      .run()
    clearSessionCookie(c)
    return c.json({ error: 'Session expired' }, 401)
  }

  c.set('user', { id: session.user_id, email: session.email })
  c.set('sessionId', session.session_id)
  await next()
}
