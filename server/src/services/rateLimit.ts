import type { Context, Next } from 'hono'
import { assertNoDbError, getSupabase } from './supabase'
import type { AppVariables, Env } from '../types/env'

interface RateLimitOptions {
  bucket: string
  limit: number
  windowSeconds: number
}

export function rateLimit({ bucket, limit, windowSeconds }: RateLimitOptions) {
  return async (c: Context<{ Bindings: Env; Variables: AppVariables }>, next: Next) => {
    const ip =
      c.req.header('CF-Connecting-IP') ||
      c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ||
      'local'
    const userId = c.get('user')?.id
    const identifier = userId ? `user:${userId}` : `ip:${ip}`
    const key = `${bucket}:${identifier}`

    const supabase = getSupabase(c.env)
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    })
    assertNoDbError(error, 'check_rate_limit')

    const row = Array.isArray(data) ? data[0] : data
    if (row && !row.allowed) {
      c.header('Retry-After', String(row.retry_after ?? windowSeconds))
      return c.json(
        { error: 'Too many requests. Please wait a moment and try again.' },
        429,
      )
    }

    await next()
  }
}
