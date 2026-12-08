import { Hono } from 'hono'
import { requireAuth } from '../middleware/auth'
import { assertNoDbError, getSupabase } from '../services/supabase'
import type { AppVariables, Env } from '../types/env'

export const insightsRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

insightsRoutes.use('*', requireAuth)

function daysBetweenIso(a: string, b: string): number {
  const msA = Date.parse(`${a}T00:00:00Z`)
  const msB = Date.parse(`${b}T00:00:00Z`)
  return Math.round((msB - msA) / (1000 * 60 * 60 * 24))
}

insightsRoutes.get('/overview', async (c) => {
  const user = c.get('user')
  const supabase = getSupabase(c.env)

  const { data, error } = await supabase.rpc('get_insights_overview', {
    p_user_id: user.id,
  })
  assertNoDbError(error, 'insights.overview')

  return c.json(data)
})

insightsRoutes.get('/symptoms', async (c) => {
  const user = c.get('user')
  const supabase = getSupabase(c.env)

  const { data, error } = await supabase.rpc('get_insights_symptoms', {
    p_user_id: user.id,
  })
  assertNoDbError(error, 'insights.symptoms')

  return c.json({
    symptoms: (data || []).map((r: { symptom: string; count: number; avg_severity: number }) => ({
      symptom: r.symptom,
      count: Number(r.count),
      avgSeverity: Number(r.avg_severity),
    })),
  })
})

insightsRoutes.get('/cycles', async (c) => {
  const user = c.get('user')
  const supabase = getSupabase(c.env)

  const { data, error } = await supabase
    .from('cycle_logs')
    .select('start_date, end_date')
    .eq('user_id', user.id)
    .order('start_date', { ascending: true })
  assertNoDbError(error, 'insights.cycles')

  const rows = data || []
  const intervals: Array<{ startDate: string; lengthDays: number; durationDays: number | null }> =
    []

  for (let i = 0; i < rows.length - 1; i++) {
    const lengthDays = daysBetweenIso(rows[i].start_date, rows[i + 1].start_date)
    if (lengthDays >= 15 && lengthDays <= 90) {
      const durationDays = rows[i].end_date
        ? daysBetweenIso(rows[i].start_date, rows[i].end_date!) + 1
        : null
      intervals.push({
        startDate: rows[i].start_date,
        lengthDays,
        durationDays,
      })
    }
  }

  return c.json({ cycles: intervals })
})
