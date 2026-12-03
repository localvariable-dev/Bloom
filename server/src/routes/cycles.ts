import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import type { AppVariables, Env } from '../types/env'

const flowSchema = z.enum(['spotting', 'light', 'medium', 'heavy'])

const cycleSchema = z
  .object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid startDate (YYYY-MM-DD)'),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    flowByDate: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), flowSchema).optional(),
    notes: z.string().max(400).nullable().optional(),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: 'endDate cannot be earlier than startDate',
    path: ['endDate'],
  })

export const cycleRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

cycleRoutes.use('*', requireAuth)

cycleRoutes.get('/', async (c) => {
  const user = c.get('user')

  const cyclesRes = await c.env.DB.prepare(
    'SELECT id, start_date, end_date, notes, created_at, updated_at FROM cycle_logs WHERE user_id = ? ORDER BY start_date ASC',
  )
    .bind(user.id)
    .all<{
      id: string
      start_date: string
      end_date: string | null
      notes: string | null
      created_at: string
      updated_at: string
    }>()

  const periodLogsRes = await c.env.DB.prepare(
    'SELECT cycle_id, log_date, flow_intensity FROM period_logs WHERE user_id = ?',
  )
    .bind(user.id)
    .all<{
      cycle_id: string
      log_date: string
      flow_intensity: string
    }>()

  const flowMap = new Map<string, Record<string, string>>()
  for (const row of periodLogsRes.results || []) {
    const existing = flowMap.get(row.cycle_id) ?? {}
    existing[row.log_date] = row.flow_intensity
    flowMap.set(row.cycle_id, existing)
  }

  const cycles = (cyclesRes.results || []).map((row) => ({
    id: row.id,
    startDate: row.start_date,
    endDate: row.end_date ?? undefined,
    flowByDate: flowMap.get(row.id) ?? {},
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  return c.json({ cycles })
})

cycleRoutes.post('/', async (c) => {
  const user = c.get('user')
  const parsed = await parseJsonBody(c, cycleSchema)
  if (!parsed.ok) return parsed.response

  const cycleId = crypto.randomUUID()
  const nowIso = new Date().toISOString()
  const d = parsed.data
  const flowEntries = Object.entries(d.flowByDate ?? {})

  const statements = [
    c.env.DB.prepare(
      `INSERT INTO cycle_logs (id, user_id, start_date, end_date, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(cycleId, user.id, d.startDate, d.endDate ?? null, d.notes ?? null, nowIso, nowIso),
    ...flowEntries.map(([logDate, flow]) =>
      c.env.DB.prepare(
        `INSERT INTO period_logs (id, cycle_id, user_id, log_date, flow_intensity, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(crypto.randomUUID(), cycleId, user.id, logDate, flow, nowIso, nowIso),
    ),
  ]

  await c.env.DB.batch(statements)

  return c.json(
    {
      cycle: {
        id: cycleId,
        startDate: d.startDate,
        endDate: d.endDate ?? undefined,
        flowByDate: d.flowByDate ?? {},
        notes: d.notes ?? undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    },
    201,
  )
})

cycleRoutes.put('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')
  const parsed = await parseJsonBody(c, cycleSchema)
  if (!parsed.ok) return parsed.response

  const existing = await c.env.DB.prepare(
    'SELECT id, created_at FROM cycle_logs WHERE id = ? AND user_id = ?',
  )
    .bind(id, user.id)
    .first<{ id: string; created_at: string }>()

  if (!existing) {
    return c.json({ error: 'Cycle record not found' }, 404)
  }

  const nowIso = new Date().toISOString()
  const d = parsed.data
  const flowEntries = Object.entries(d.flowByDate ?? {})

  const statements = [
    c.env.DB.prepare(
      `UPDATE cycle_logs
       SET start_date = ?, end_date = ?, notes = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).bind(d.startDate, d.endDate ?? null, d.notes ?? null, nowIso, id, user.id),
    c.env.DB.prepare('DELETE FROM period_logs WHERE cycle_id = ? AND user_id = ?').bind(
      id,
      user.id,
    ),
    ...flowEntries.map(([logDate, flow]) =>
      c.env.DB.prepare(
        `INSERT INTO period_logs (id, cycle_id, user_id, log_date, flow_intensity, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(crypto.randomUUID(), id, user.id, logDate, flow, nowIso, nowIso),
    ),
  ]

  await c.env.DB.batch(statements)

  return c.json({
    cycle: {
      id,
      startDate: d.startDate,
      endDate: d.endDate ?? undefined,
      flowByDate: d.flowByDate ?? {},
      notes: d.notes ?? undefined,
      createdAt: existing.created_at,
      updatedAt: nowIso,
    },
  })
})

cycleRoutes.delete('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')

  const res = await c.env.DB.prepare('DELETE FROM cycle_logs WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run()

  if (!res.meta.changes) {
    return c.json({ error: 'Cycle record not found' }, 404)
  }

  return c.json({ ok: true })
})
