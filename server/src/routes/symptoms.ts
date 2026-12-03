import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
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
  const res = await c.env.DB.prepare(
    `SELECT id, symptom, severity, log_date, notes, created_at, updated_at
     FROM symptom_logs WHERE user_id = ? ORDER BY log_date DESC`,
  )
    .bind(user.id)
    .all<{
      id: string
      symptom: string
      severity: number
      log_date: string
      notes: string | null
      created_at: string
      updated_at: string
    }>()

  return c.json({
    symptoms: (res.results || []).map((r) => ({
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

  const id = crypto.randomUUID()
  const nowIso = new Date().toISOString()
  const d = parsed.data

  await c.env.DB.prepare(
    `INSERT INTO symptom_logs (id, user_id, symptom, severity, log_date, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, user.id, d.symptom, d.severity, d.date, d.notes ?? null, nowIso, nowIso)
    .run()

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

  const existing = await c.env.DB.prepare(
    'SELECT id, created_at FROM symptom_logs WHERE id = ? AND user_id = ?',
  )
    .bind(id, user.id)
    .first<{ id: string; created_at: string }>()

  if (!existing) {
    return c.json({ error: 'Symptom record not found' }, 404)
  }

  const nowIso = new Date().toISOString()
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE symptom_logs
     SET symptom = ?, severity = ?, log_date = ?, notes = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  )
    .bind(d.symptom, d.severity, d.date, d.notes ?? null, nowIso, id, user.id)
    .run()

  return c.json({
    symptom: {
      id,
      symptom: d.symptom,
      severity: d.severity,
      date: d.date,
      notes: d.notes ?? undefined,
      createdAt: existing.created_at,
      updatedAt: nowIso,
    },
  })
})

symptomRoutes.delete('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')

  const res = await c.env.DB.prepare('DELETE FROM symptom_logs WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run()

  if (!res.meta.changes) {
    return c.json({ error: 'Symptom record not found' }, 404)
  }

  return c.json({ ok: true })
})
