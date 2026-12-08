import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { assertNoDbError, getSupabase } from '../services/supabase'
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
  const supabase = getSupabase(c.env)

  const [profileRes, settingsRes, savedRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, preferred_name, last_period_start_date, average_cycle_length, average_period_duration, cycle_regularity, tracking_goals, onboarding_completed, created_at, updated_at',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('user_settings')
      .select(
        'theme, period_reminder, period_reminder_days_before, daily_checkin_reminder, symptom_log_reminder, updated_at',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase.from('saved_articles').select('article_id').eq('user_id', user.id),
  ])

  assertNoDbError(profileRes.error, 'profile.getProfile')
  assertNoDbError(settingsRes.error, 'profile.getSettings')
  assertNoDbError(savedRes.error, 'profile.getSavedArticles')

  const profileRow = profileRes.data
  const settingsRow = settingsRes.data
  const bookmarkedArticleIds = (savedRes.data || []).map((r) => r.article_id)

  return c.json({
    profile: profileRow
      ? {
          id: profileRow.id,
          preferredName: profileRow.preferred_name,
          lastPeriodStartDate: profileRow.last_period_start_date ?? undefined,
          averageCycleLength: profileRow.average_cycle_length,
          averagePeriodDuration: profileRow.average_period_duration,
          cycleRegularity: profileRow.cycle_regularity,
          trackingGoals: profileRow.tracking_goals ?? [],
          onboardingCompleted: Boolean(profileRow.onboarding_completed),
          createdAt: profileRow.created_at,
          updatedAt: profileRow.updated_at,
        }
      : null,
    settings: {
      theme: settingsRow?.theme ?? 'warm-editorial',
      notifications: {
        periodReminder: Boolean(settingsRow?.period_reminder ?? true),
        periodReminderDaysBefore: settingsRow?.period_reminder_days_before ?? 2,
        dailyCheckInReminder: Boolean(settingsRow?.daily_checkin_reminder ?? true),
        symptomLogReminder: Boolean(settingsRow?.symptom_log_reminder ?? false),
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

  const supabase = getSupabase(c.env)
  const d = parsed.data
  const nowIso = new Date().toISOString()

  const { data: profileRow, error } = await supabase
    .from('profiles')
    .upsert(
      {
        user_id: user.id,
        preferred_name: d.preferredName,
        last_period_start_date: d.lastPeriodStartDate ?? null,
        average_cycle_length: d.averageCycleLength,
        average_period_duration: d.averagePeriodDuration,
        cycle_regularity: d.cycleRegularity,
        tracking_goals: d.trackingGoals,
        onboarding_completed: d.onboardingCompleted,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' },
    )
    .select(
      'id, preferred_name, last_period_start_date, average_cycle_length, average_period_duration, cycle_regularity, tracking_goals, onboarding_completed, created_at, updated_at',
    )
    .single()
  assertNoDbError(error, 'profile.upsert')
  if (!profileRow) throw new Error('profile.upsert: empty result')

  return c.json({
    profile: {
      id: profileRow.id,
      preferredName: profileRow.preferred_name,
      lastPeriodStartDate: profileRow.last_period_start_date ?? undefined,
      averageCycleLength: profileRow.average_cycle_length,
      averagePeriodDuration: profileRow.average_period_duration,
      cycleRegularity: profileRow.cycle_regularity,
      trackingGoals: profileRow.tracking_goals ?? [],
      onboardingCompleted: Boolean(profileRow.onboarding_completed),
      createdAt: profileRow.created_at,
      updatedAt: profileRow.updated_at,
    },
  })
})

profileRoutes.put('/settings', async (c) => {
  const user = c.get('user')
  const parsed = await parseJsonBody(c, settingsSchema)
  if (!parsed.ok) return parsed.response

  const supabase = getSupabase(c.env)
  const d = parsed.data
  const nowIso = new Date().toISOString()

  const { error } = await supabase.from('user_settings').upsert(
    {
      user_id: user.id,
      theme: d.theme,
      period_reminder: d.notifications.periodReminder,
      period_reminder_days_before: d.notifications.periodReminderDaysBefore,
      daily_checkin_reminder: d.notifications.dailyCheckInReminder,
      symptom_log_reminder: d.notifications.symptomLogReminder,
      updated_at: nowIso,
    },
    { onConflict: 'user_id' },
  )
  assertNoDbError(error, 'profile.upsertSettings')

  return c.json({ ok: true, updatedAt: nowIso })
})

profileRoutes.post('/articles/:articleId/bookmark', async (c) => {
  const user = c.get('user')
  const articleId = c.req.param('articleId')
  const supabase = getSupabase(c.env)

  const { data: existing, error: lookupErr } = await supabase
    .from('saved_articles')
    .select('id')
    .eq('user_id', user.id)
    .eq('article_id', articleId)
    .maybeSingle()
  assertNoDbError(lookupErr, 'profile.bookmarkLookup')

  if (existing) {
    const { error: delErr } = await supabase
      .from('saved_articles')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', user.id)
    assertNoDbError(delErr, 'profile.bookmarkDelete')
    return c.json({ bookmarked: false })
  }

  const { error: insErr } = await supabase.from('saved_articles').insert({
    user_id: user.id,
    article_id: articleId,
  })
  assertNoDbError(insErr, 'profile.bookmarkInsert')

  return c.json({ bookmarked: true })
})

profileRoutes.get('/export', async (c) => {
  const user = c.get('user')
  const supabase = getSupabase(c.env)

  const [profile, cycles, periodLogs, symptoms, checkins, journal, settings, saved] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('cycle_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('start_date', { ascending: false }),
      supabase.from('period_logs').select('*').eq('user_id', user.id),
      supabase
        .from('symptom_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('log_date', { ascending: false }),
      supabase
        .from('daily_checkins')
        .select('*')
        .eq('user_id', user.id)
        .order('log_date', { ascending: false }),
      supabase
        .from('journal_entries')
        .select('*')
        .eq('user_id', user.id)
        .order('entry_date', { ascending: false }),
      supabase.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('saved_articles').select('article_id, created_at').eq('user_id', user.id),
    ])

  assertNoDbError(profile.error, 'export.profile')
  assertNoDbError(cycles.error, 'export.cycles')
  assertNoDbError(periodLogs.error, 'export.periodLogs')
  assertNoDbError(symptoms.error, 'export.symptoms')
  assertNoDbError(checkins.error, 'export.checkins')
  assertNoDbError(journal.error, 'export.journal')
  assertNoDbError(settings.error, 'export.settings')
  assertNoDbError(saved.error, 'export.saved')

  return c.json({
    version: 1,
    app: 'BLOOM',
    exportedAt: new Date().toISOString(),
    data: {
      profile: profile.data,
      cycles: cycles.data || [],
      periodLogs: periodLogs.data || [],
      symptoms: symptoms.data || [],
      checkins: checkins.data || [],
      journal: journal.data || [],
      settings: settings.data,
      savedArticles: saved.data || [],
    },
  })
})
