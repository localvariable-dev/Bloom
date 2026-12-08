import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { assertNoDbError, getSupabase } from '../services/supabase'
import type { AppVariables, Env } from '../types/env'

const symptomSchema = z.object({
  symptom: z.enum([
    'Cramps',
    'Headaches',
    'Bloating',
    'Acne',
    'Fatigue',
    'Back pain',
    'Nausea',
    'Breast tenderness',
    'Anxiety',
    'Irritability',
    'Mood changes',
    'Sleep quality',
  ]),
  severity: z.number().int().min(1).max(5),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(400).nullable().optional(),
})

export const symptomRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

symptomRoutes.use('*', requireAuth)

symptomRoutes.get('/', async (c) => {
  const user = c.get('user')
  const supabase = getSupabase(c.env)

  const { data, error } = await supabase
    .from('symptom_logs')
    .select('id, symptom, severity, log_date, notes, created_at, updated_at')
    .eq('user_id', user.id)
    .order('log_date', { ascending: false })
  assertNoDbError(error, 'symptoms.list')

  return c.json({
    symptoms: (data || []).map((r) => ({
      id: r.id,
      symptom: r.symptom,
      severity: r.severity,
      date: r.log_date,
      notes: r.notes ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  })
})

symptomRoutes.post('/', async (c) => {
  const user = c.get('user')
  const parsed = await parseJsonBody(c, symptomSchema)
  if (!parsed.ok) return parsed.response

  const supabase = getSupabase(c.env)
  const id = crypto.randomUUID()
  const nowIso = new Date().toISOString()
  const d = parsed.data

  const { error } = await supabase.from('symptom_logs').insert({
    id,
    user_id: user.id,
    symptom: d.symptom,
    severity: d.severity,
    log_date: d.date,
    notes: d.notes ?? null,
    created_at: nowIso,
    updated_at: nowIso,
  })
  assertNoDbError(error, 'symptoms.insert')

  return c.json(
    {
      symptom: {
        id,
        symptom: d.symptom,
        severity: d.severity,
        date: d.date,
        notes: d.notes ?? undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    },
    201,
  )
})

symptomRoutes.put('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')
  const parsed = await parseJsonBody(c, symptomSchema)
  if (!parsed.ok) return parsed.response

  const supabase = getSupabase(c.env)
  const nowIso = new Date().toISOString()
  const d = parsed.data

  const { data: updated, error } = await supabase
    .from('symptom_logs')
    .update({
      symptom: d.symptom,
      severity: d.severity,
      log_date: d.date,
      notes: d.notes ?? null,
      updated_at: nowIso,
    })
    .eq('id', id)
    .eq('user_id', user.id)
    .select('created_at')
    .maybeSingle()
  assertNoDbError(error, 'symptoms.update')

  if (!updated) {
    return c.json({ error: 'Symptom record not found' }, 404)
  }

  return c.json({
    symptom: {
      id,
      symptom: d.symptom,
      severity: d.severity,
      date: d.date,
      notes: d.notes ?? undefined,
      createdAt: updated.created_at,
      updatedAt: nowIso,
    },
  })
})

symptomRoutes.delete('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')
  const supabase = getSupabase(c.env)

  const { data: deleted, error } = await supabase
    .from('symptom_logs')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id')
  assertNoDbError(error, 'symptoms.delete')

  if (!deleted || deleted.length === 0) {
    return c.json({ error: 'Symptom record not found' }, 404)
  }

  return c.json({ ok: true })
})
