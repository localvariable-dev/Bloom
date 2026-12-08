import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { assertNoDbError, getSupabase } from '../services/supabase'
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
  const supabase = getSupabase(c.env)

  const [cyclesRes, periodLogsRes] = await Promise.all([
    supabase
      .from('cycle_logs')
      .select('id, start_date, end_date, notes, created_at, updated_at')
      .eq('user_id', user.id)
      .order('start_date', { ascending: true }),
    supabase
      .from('period_logs')
      .select('cycle_id, log_date, flow_intensity')
      .eq('user_id', user.id),
  ])

  assertNoDbError(cyclesRes.error, 'cycles.list')
  assertNoDbError(periodLogsRes.error, 'cycles.periodLogs')

  const flowMap = new Map<string, Record<string, string>>()
  for (const row of periodLogsRes.data || []) {
    const existing = flowMap.get(row.cycle_id) ?? {}
    existing[row.log_date] = row.flow_intensity
    flowMap.set(row.cycle_id, existing)
  }

  const cycles = (cyclesRes.data || []).map((row) => ({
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

  const supabase = getSupabase(c.env)
  const cycleId = crypto.randomUUID()
  const nowIso = new Date().toISOString()
  const d = parsed.data
  const flowEntries = Object.entries(d.flowByDate ?? {})

  const { error: cycleErr } = await supabase.from('cycle_logs').insert({
    id: cycleId,
    user_id: user.id,
    start_date: d.startDate,
    end_date: d.endDate ?? null,
    notes: d.notes ?? null,
    created_at: nowIso,
    updated_at: nowIso,
  })
  assertNoDbError(cycleErr, 'cycles.insert')

  if (flowEntries.length > 0) {
    const { error: flowErr } = await supabase.from('period_logs').insert(
      flowEntries.map(([logDate, flow]) => ({
        cycle_id: cycleId,
        user_id: user.id,
        log_date: logDate,
        flow_intensity: flow,
        created_at: nowIso,
        updated_at: nowIso,
      })),
    )
    if (flowErr) {
      await supabase.from('cycle_logs').delete().eq('id', cycleId).eq('user_id', user.id)
      assertNoDbError(flowErr, 'cycles.insertPeriodLogs')
    }
  }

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

  const supabase = getSupabase(c.env)
  const { data: existing, error: lookupErr } = await supabase
    .from('cycle_logs')
    .select('id, created_at')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle()
  assertNoDbError(lookupErr, 'cycles.lookup')

  if (!existing) {
    return c.json({ error: 'Cycle record not found' }, 404)
  }

  const nowIso = new Date().toISOString()
  const d = parsed.data
  const flowEntries = Object.entries(d.flowByDate ?? {})

  const { error: updateErr } = await supabase
    .from('cycle_logs')
    .update({
      start_date: d.startDate,
      end_date: d.endDate ?? null,
      notes: d.notes ?? null,
      updated_at: nowIso,
    })
    .eq('id', id)
    .eq('user_id', user.id)
  assertNoDbError(updateErr, 'cycles.update')

  const { error: delFlowErr } = await supabase
    .from('period_logs')
    .delete()
    .eq('cycle_id', id)
    .eq('user_id', user.id)
  assertNoDbError(delFlowErr, 'cycles.deletePeriodLogs')

  if (flowEntries.length > 0) {
    const { error: insFlowErr } = await supabase.from('period_logs').insert(
      flowEntries.map(([logDate, flow]) => ({
        cycle_id: id,
        user_id: user.id,
        log_date: logDate,
        flow_intensity: flow,
        created_at: nowIso,
        updated_at: nowIso,
      })),
    )
    assertNoDbError(insFlowErr, 'cycles.insertPeriodLogs')
  }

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
  const supabase = getSupabase(c.env)

  const { data: deleted, error } = await supabase
    .from('cycle_logs')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id')
  assertNoDbError(error, 'cycles.delete')

  if (!deleted || deleted.length === 0) {
    return c.json({ error: 'Cycle record not found' }, 404)
  }

  return c.json({ ok: true })
})
