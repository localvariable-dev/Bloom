import { Hono } from 'hono'
import { requireAuth } from '../middleware/auth'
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

  const [cyclesRes, symptomsCount, checkinsCount, journalCount] = await Promise.all([
    c.env.DB.prepare(
      'SELECT start_date, end_date FROM cycle_logs WHERE user_id = ? ORDER BY start_date ASC',
    )
      .bind(user.id)
      .all<{ start_date: string; end_date: string | null }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM symptom_logs WHERE user_id = ?')
      .bind(user.id)
      .first<{ count: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM daily_checkins WHERE user_id = ?')
      .bind(user.id)
      .first<{ count: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM journal_entries WHERE user_id = ?')
      .bind(user.id)
      .first<{ count: number }>(),
  ])

  const cycles = cyclesRes.results || []
  const lengths: number[] = []
  const durations: number[] = []

  for (let i = 0; i < cycles.length; i++) {
    if (cycles[i].end_date) {
      const dur = daysBetweenIso(cycles[i].start_date, cycles[i].end_date!) + 1
      if (dur >= 1 && dur <= 15) durations.push(dur)
    }
    if (i < cycles.length - 1) {
      const diff = daysBetweenIso(cycles[i].start_date, cycles[i + 1].start_date)
      if (diff >= 15 && diff <= 90) lengths.push(diff)
    }
  }

  return c.json({
    totalCycles: cycles.length,
    averageCycleLength:
      lengths.length > 0 ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : null,
    averagePeriodDuration:
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null,
    totalSymptoms: symptomsCount?.count ?? 0,
    totalCheckins: checkinsCount?.count ?? 0,
    totalJournalEntries: journalCount?.count ?? 0,
  })
})

insightsRoutes.get('/symptoms', async (c) => {
  const user = c.get('user')
  const res = await c.env.DB.prepare(
    `SELECT symptom, COUNT(*) AS count, ROUND(AVG(severity), 1) AS avg_severity
     FROM symptom_logs
     WHERE user_id = ?
     GROUP BY symptom
     ORDER BY count DESC`,
  )
    .bind(user.id)
    .all<{ symptom: string; count: number; avg_severity: number }>()

  return c.json({
    symptoms: (res.results || []).map((r) => ({
      symptom: r.symptom,
      count: r.count,
      avgSeverity: r.avg_severity,
    })),
  })
})

insightsRoutes.get('/cycles', async (c) => {
  const user = c.get('user')
  const res = await c.env.DB.prepare(
    'SELECT start_date, end_date FROM cycle_logs WHERE user_id = ? ORDER BY start_date ASC',
  )
    .bind(user.id)
    .all<{ start_date: string; end_date: string | null }>()

  const rows = res.results || []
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
