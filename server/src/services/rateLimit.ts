import type { Context, Next } from 'hono'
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
    const nowSec = Math.floor(Date.now() / 1000)

    const existing = await c.env.DB.prepare(
      'SELECT count, reset_at FROM rate_limits WHERE key = ?',
    )
      .bind(key)
      .first<{ count: number; reset_at: number }>()

    if (!existing || existing.reset_at <= nowSec) {
      const resetAt = nowSec + windowSeconds
      await c.env.DB.prepare(
        `INSERT INTO rate_limits (key, count, reset_at)
         VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`,
      )
        .bind(key, resetAt)
        .run()
      await next()
      return
    }

    if (existing.count >= limit) {
      const retryAfter = Math.max(1, existing.reset_at - nowSec)
      c.header('Retry-After', String(retryAfter))
      return c.json(
        { error: 'Too many requests. Please wait a moment and try again.' },
        429,
      )
    }

    await c.env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
      .bind(key)
      .run()

    await next()
  }
}
