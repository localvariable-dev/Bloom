import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { assertNoDbError, getSupabase } from '../services/supabase'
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
  const supabase = getSupabase(c.env)

  const { data, error } = await supabase
    .from('daily_checkins')
    .select('id, log_date, mood, energy, created_at, updated_at')
    .eq('user_id', user.id)
    .order('log_date', { ascending: false })
  assertNoDbError(error, 'checkins.list')

  return c.json({
    checkins: (data || []).map((r) => ({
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

  const supabase = getSupabase(c.env)
  const d = parsed.data
  const nowIso = new Date().toISOString()

  const { data: existing, error: lookupErr } = await supabase
    .from('daily_checkins')
    .select('id')
    .eq('user_id', user.id)
    .eq('log_date', d.date)
    .maybeSingle()
  assertNoDbError(lookupErr, 'checkins.lookup')

  const { data: row, error: upsertErr } = await supabase
    .from('daily_checkins')
    .upsert(
      {
        user_id: user.id,
        log_date: d.date,
        mood: d.mood,
        energy: d.energy,
        updated_at: nowIso,
      },
      { onConflict: 'user_id,log_date' },
    )
    .select('id, log_date, mood, energy, created_at, updated_at')
    .single()
  assertNoDbError(upsertErr, 'checkins.upsert')
  if (!row) throw new Error('checkins.upsert: empty result')

  return c.json(
    {
      checkin: {
        id: row.id,
        date: row.log_date,
        mood: row.mood,
        energy: row.energy,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    },
    existing ? 200 : 201,
  )
})
