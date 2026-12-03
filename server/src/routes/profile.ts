import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import type { AppVariables, Env } from '../types/env'

const profileSchema = z.object({
  preferredName: z.string().trim().min(1).max(40),
  lastPeriodStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  averageCycleLength: z.number().int().min(15).max(90),
  averagePeriodDuration: z.number().int().min(1).max(15),
  cycleRegularity: z.enum(['regular', 'somewhat-irregular', 'irregular', 'unsure']),
  trackingGoals: z.array(
    z.enum([
      'predict-periods',
      'understand-symptoms',
      'mood-energy',
      'cycle-awareness',
      'medical-prep',
    ]),
  ),
  onboardingCompleted: z.boolean(),
})

const settingsSchema = z.object({
  theme: z.enum(['warm-editorial', 'rose-warmth', 'high-contrast']),
  notifications: z.object({
    periodReminder: z.boolean(),
    periodReminderDaysBefore: z.number().int().min(1).max(14),
    dailyCheckInReminder: z.boolean(),
    symptomLogReminder: z.boolean(),
  }),
})

export const profileRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

profileRoutes.use('*', requireAuth)

profileRoutes.get('/', async (c) => {
  const user = c.get('user')

  const profileRow = await c.env.DB.prepare(
    `SELECT id, preferred_name, last_period_start_date, average_cycle_length, average_period_duration,
            cycle_regularity, tracking_goals, onboarding_completed, created_at, updated_at
     FROM profiles WHERE user_id = ?`,
  )
    .bind(user.id)
    .first<{
      id: string
      preferred_name: string
      last_period_start_date: string | null
      average_cycle_length: number
      average_period_duration: number
      cycle_regularity: string
      tracking_goals: string
      onboarding_completed: number
      created_at: string
      updated_at: string
    }>()

  const settingsRow = await c.env.DB.prepare(
    `SELECT theme, period_reminder, period_reminder_days_before, daily_checkin_reminder,
            symptom_log_reminder, updated_at
     FROM user_settings WHERE user_id = ?`,
  )
    .bind(user.id)
    .first<{
      theme: string
      period_reminder: number
      period_reminder_days_before: number
      daily_checkin_reminder: number
      symptom_log_reminder: number
      updated_at: string
    }>()

  const savedArticles = await c.env.DB.prepare(
    'SELECT article_id FROM saved_articles WHERE user_id = ?',
  )
    .bind(user.id)
    .all<{ article_id: string }>()

  const bookmarkedArticleIds = (savedArticles.results || []).map((r) => r.article_id)

  return c.json({
    profile: profileRow
      ? {
          id: profileRow.id,
          preferredName: profileRow.preferred_name,
          lastPeriodStartDate: profileRow.last_period_start_date ?? undefined,
          averageCycleLength: profileRow.average_cycle_length,
          averagePeriodDuration: profileRow.average_period_duration,
          cycleRegularity: profileRow.cycle_regularity,
          trackingGoals: JSON.parse(profileRow.tracking_goals || '[]'),
          onboardingCompleted: Boolean(profileRow.onboarding_completed),
          createdAt: profileRow.created_at,
          updatedAt: profileRow.updated_at,
        }
      : null,
    settings: {
      theme: settingsRow?.theme ?? 'warm-editorial',
      notifications: {
        periodReminder: Boolean(settingsRow?.period_reminder ?? 1),
        periodReminderDaysBefore: settingsRow?.period_reminder_days_before ?? 2,
        dailyCheckInReminder: Boolean(settingsRow?.daily_checkin_reminder ?? 1),
        symptomLogReminder: Boolean(settingsRow?.symptom_log_reminder ?? 0),
      },
      bookmarkedArticleIds,
      updatedAt: settingsRow?.updated_at ?? new Date().toISOString(),
    },
  })
})

profileRoutes.put('/', async (c) => {
  const user = c.get('user')
  const parsed = await parseJsonBody(c, profileSchema)
  if (!parsed.ok) return parsed.response

  const nowIso = new Date().toISOString()
  const existing = await c.env.DB.prepare('SELECT id, created_at FROM profiles WHERE user_id = ?')
    .bind(user.id)
    .first<{ id: string; created_at: string }>()

  const profileId = existing?.id ?? crypto.randomUUID()
  const createdAt = existing?.created_at ?? nowIso
  const d = parsed.data

  await c.env.DB.prepare(
    `INSERT INTO profiles (id, user_id, preferred_name, last_period_start_date, average_cycle_length,
                           average_period_duration, cycle_regularity, tracking_goals, onboarding_completed,
                           created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       preferred_name = excluded.preferred_name,
       last_period_start_date = excluded.last_period_start_date,
       average_cycle_length = excluded.average_cycle_length,
       average_period_duration = excluded.average_period_duration,
       cycle_regularity = excluded.cycle_regularity,
       tracking_goals = excluded.tracking_goals,
       onboarding_completed = excluded.onboarding_completed,
       updated_at = excluded.updated_at`,
  )
    .bind(
      profileId,
      user.id,
      d.preferredName,
      d.lastPeriodStartDate ?? null,
      d.averageCycleLength,
      d.averagePeriodDuration,
      d.cycleRegularity,
      JSON.stringify(d.trackingGoals),
      d.onboardingCompleted ? 1 : 0,
      createdAt,
      nowIso,
    )
    .run()

  return c.json({
    profile: {
      id: profileId,
      preferredName: d.preferredName,
      lastPeriodStartDate: d.lastPeriodStartDate ?? undefined,
      averageCycleLength: d.averageCycleLength,
      averagePeriodDuration: d.averagePeriodDuration,
      cycleRegularity: d.cycleRegularity,
      trackingGoals: d.trackingGoals,
      onboardingCompleted: d.onboardingCompleted,
      createdAt,
      updatedAt: nowIso,
    },
  })
})

profileRoutes.put('/settings', async (c) => {
  const user = c.get('user')
  const parsed = await parseJsonBody(c, settingsSchema)
  if (!parsed.ok) return parsed.response

  const nowIso = new Date().toISOString()
  const d = parsed.data

  await c.env.DB.prepare(
    `INSERT INTO user_settings (id, user_id, theme, period_reminder, period_reminder_days_before,
                                daily_checkin_reminder, symptom_log_reminder, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       theme = excluded.theme,
       period_reminder = excluded.period_reminder,
       period_reminder_days_before = excluded.period_reminder_days_before,
       daily_checkin_reminder = excluded.daily_checkin_reminder,
       symptom_log_reminder = excluded.symptom_log_reminder,
       updated_at = excluded.updated_at`,
  )
    .bind(
      crypto.randomUUID(),
      user.id,
      d.theme,
      d.notifications.periodReminder ? 1 : 0,
      d.notifications.periodReminderDaysBefore,
      d.notifications.dailyCheckInReminder ? 1 : 0,
      d.notifications.symptomLogReminder ? 1 : 0,
      nowIso,
    )
    .run()

  return c.json({ ok: true, updatedAt: nowIso })
})

profileRoutes.post('/articles/:articleId/bookmark', async (c) => {
  const user = c.get('user')
  const articleId = c.req.param('articleId')

  const existing = await c.env.DB.prepare(
    'SELECT id FROM saved_articles WHERE user_id = ? AND article_id = ?',
  )
    .bind(user.id, articleId)
    .first<{ id: string }>()

  if (existing) {
    await c.env.DB.prepare('DELETE FROM saved_articles WHERE id = ? AND user_id = ?')
      .bind(existing.id, user.id)
      .run()
    return c.json({ bookmarked: false })
  }

  await c.env.DB.prepare(
    'INSERT INTO saved_articles (id, user_id, article_id, created_at) VALUES (?, ?, ?, ?)',
  )
    .bind(crypto.randomUUID(), user.id, articleId, new Date().toISOString())
    .run()

  return c.json({ bookmarked: true })
})

profileRoutes.get('/export', async (c) => {
  const user = c.get('user')

  const [profile, cycles, periodLogs, symptoms, checkins, journal, settings, saved] =
    await Promise.all([
      c.env.DB.prepare('SELECT * FROM profiles WHERE user_id = ?').bind(user.id).first(),
      c.env.DB.prepare('SELECT * FROM cycle_logs WHERE user_id = ? ORDER BY start_date DESC')
        .bind(user.id)
        .all(),
      c.env.DB.prepare('SELECT * FROM period_logs WHERE user_id = ?').bind(user.id).all(),
      c.env.DB.prepare('SELECT * FROM symptom_logs WHERE user_id = ? ORDER BY log_date DESC')
        .bind(user.id)
        .all(),
      c.env.DB.prepare('SELECT * FROM daily_checkins WHERE user_id = ? ORDER BY log_date DESC')
        .bind(user.id)
        .all(),
      c.env.DB.prepare('SELECT * FROM journal_entries WHERE user_id = ? ORDER BY entry_date DESC')
        .bind(user.id)
        .all(),
      c.env.DB.prepare('SELECT * FROM user_settings WHERE user_id = ?').bind(user.id).first(),
      c.env.DB.prepare('SELECT article_id, created_at FROM saved_articles WHERE user_id = ?')
        .bind(user.id)
        .all(),
    ])

  return c.json({
    version: 1,
    app: 'BLOOM',
    exportedAt: new Date().toISOString(),
    data: {
      profile,
      cycles: cycles.results || [],
      periodLogs: periodLogs.results || [],
      symptoms: symptoms.results || [],
      checkins: checkins.results || [],
      journal: journal.results || [],
      settings,
      savedArticles: saved.results || [],
    },
  })
})
