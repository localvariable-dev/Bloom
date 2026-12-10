import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { assertNoDbError, getSupabase } from '../services/supabase'
import { sendWebPushNotification } from '../services/webPush'
import type { AppVariables, Env } from '../types/env'

const subscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(16).max(512),
    auth: z.string().min(8).max(256),
  }),
})

const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
})

const sendPushSchema = z.object({
  userId: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(500),
  url: z.string().trim().max(500).optional(),
  tag: z.string().trim().max(80).optional(),
})

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export const notificationRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

notificationRoutes.get('/vapid-public-key', (c) => {
  return c.json({ publicKey: c.env.VAPID_PUBLIC_KEY ?? null })
})

notificationRoutes.post('/subscribe', requireAuth, async (c) => {
  const parsed = await parseJsonBody(c, subscribeSchema)
  if (!parsed.ok) return parsed.response

  const user = c.get('user')
  const supabase = getSupabase(c.env)
  const userAgent = c.req.header('user-agent') ?? null

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: user.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      user_agent: userAgent,
    },
    { onConflict: 'endpoint' },
  )
  assertNoDbError(error, 'Failed to save push subscription')

  return c.json({ ok: true })
})

notificationRoutes.delete('/subscribe', requireAuth, async (c) => {
  const parsed = await parseJsonBody(c, unsubscribeSchema)
  if (!parsed.ok) return parsed.response

  const user = c.get('user')
  const supabase = getSupabase(c.env)

  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', user.id)
    .eq('endpoint', parsed.data.endpoint)
  assertNoDbError(error, 'Failed to remove push subscription')

  return c.json({ ok: true })
})

notificationRoutes.post('/send-push', async (c) => {
  const expectedSecret = c.env.CRON_SECRET
  const providedSecret = c.req.header('x-cron-secret') ?? ''
  if (!expectedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const vapidPublicKey = c.env.VAPID_PUBLIC_KEY
  const vapidPrivateKey = c.env.VAPID_PRIVATE_KEY
  if (!vapidPublicKey || !vapidPrivateKey) {
    return c.json({ error: 'VAPID keys are not configured' }, 503)
  }

  const parsed = await parseJsonBody(c, sendPushSchema)
  if (!parsed.ok) return parsed.response

  const supabase = getSupabase(c.env)
  const { data: subs, error } = await supabase
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .eq('user_id', parsed.data.userId)
  assertNoDbError(error, 'Failed to load push subscriptions')

  const subscriptions = subs ?? []
  if (subscriptions.length === 0) {
    return c.json({ ok: true, sent: 0, removed: 0 })
  }

  const vapidSubject = c.env.VAPID_SUBJECT || 'mailto:support@bloomtracker.space'
  let sent = 0
  let removed = 0

  await Promise.all(
    subscriptions.map(async (sub) => {
      const result = await sendWebPushNotification({
        subscription: sub,
        payload: {
          title: parsed.data.title,
          body: parsed.data.body,
          url: parsed.data.url || '/',
          tag: parsed.data.tag || 'bloom-reminder',
        },
        vapidPublicKey,
        vapidPrivateKey,
        vapidSubject,
      })

      if (result.ok) {
        sent++
      } else if (result.expired) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        removed++
      }
    }),
  )

  return c.json({ ok: true, sent, removed })
})
