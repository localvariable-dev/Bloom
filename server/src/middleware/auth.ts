import type { Context, Next } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { hashSessionToken } from '../services/crypto'
import { assertNoDbError, getSupabase } from '../services/supabase'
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
  const authHeader = c.req.header('Authorization')
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  const rawToken = getCookie(c, SESSION_COOKIE_NAME) || bearerToken
  if (!rawToken) {
    return c.json({ error: 'Authentication required' }, 401)
  }

  const secret = c.env.SESSION_SECRET || 'dev-fallback-secret'
  const tokenHash = await hashSessionToken(rawToken, secret)
  const supabase = getSupabase(c.env)

  const { data: session, error } = await supabase
    .from('sessions')
    .select('id, expires_at, user_id, users!inner(id, email)')
    .eq('token_hash', tokenHash)
    .maybeSingle()
  assertNoDbError(error, 'requireAuth.sessionLookup')

  if (!session) {
    clearSessionCookie(c)
    return c.json({ error: 'Invalid or expired session' }, 401)
  }

  if (Date.parse(session.expires_at) <= Date.now()) {
    await supabase.from('sessions').delete().eq('id', session.id)
    clearSessionCookie(c)
    return c.json({ error: 'Session expired' }, 401)
  }

  const userRecord = Array.isArray(session.users) ? session.users[0] : session.users
  c.set('user', { id: userRecord.id, email: userRecord.email })
  c.set('sessionId', session.id)
  await next()
}
