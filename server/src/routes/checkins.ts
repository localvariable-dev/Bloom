import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import type { AppVariables, Env } from '../types/env'

const checkinSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mood: z.enum(['calm', 'happy', 'grounded', 'sensitive', 'tired', 'anxious', 'irritable']),
  energy: z.number().int().min(1).max(5),
})

export const checkinRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

checkinRoutes.use('*', requireAuth)

checkinRoutes.get('/', async (c) => {
  const user = c.get('user')
  const res = await c.env.DB.prepare(
    `SELECT id, log_date, mood, energy, created_at, updated_at
     FROM daily_checkins WHERE user_id = ? ORDER BY log_date DESC`,
  )
    .bind(user.id)
    .all<{
      id: string
      log_date: string
      mood: string
      energy: number
      created_at: string
      updated_at: string
    }>()

  return c.json({
    checkins: (res.results || []).map((r) => ({
      id: r.id,
      date: r.log_date,
      mood: r.mood,
      energy: r.energy,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  })
})

checkinRoutes.post('/', async (c) => {
  const user = c.get('user')
  const parsed = await parseJsonBody(c, checkinSchema)
  if (!parsed.ok) return parsed.response

  const d = parsed.data
  const nowIso = new Date().toISOString()

  const existing = await c.env.DB.prepare(
    'SELECT id, created_at FROM daily_checkins WHERE user_id = ? AND log_date = ?',
  )
    .bind(user.id, d.date)
    .first<{ id: string; created_at: string }>()

  const id = existing?.id ?? crypto.randomUUID()
  const createdAt = existing?.created_at ?? nowIso

  await c.env.DB.prepare(
    `INSERT INTO daily_checkins (id, user_id, log_date, mood, energy, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, log_date) DO UPDATE SET
       mood = excluded.mood,
       energy = excluded.energy,
       updated_at = excluded.updated_at`,
  )
    .bind(id, user.id, d.date, d.mood, d.energy, createdAt, nowIso)
    .run()

  return c.json(
    {
      checkin: {
        id,
        date: d.date,
        mood: d.mood,
        energy: d.energy,
        createdAt,
        updatedAt: nowIso,
      },
    },
    existing ? 200 : 201,
  )
})
