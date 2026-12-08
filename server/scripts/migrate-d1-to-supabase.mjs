#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://supabase.antigpt.space'
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Error: SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SERVICE_KEY is required.')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

function queryD1(table) {
  const stdout = execFileSync(
    'npx',
    [
      'wrangler',
      'd1',
      'execute',
      'bloom-db',
      '--remote',
      '--json',
      '--command',
      `SELECT * FROM ${table};`,
    ],
    { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 },
  )
  const parsed = JSON.parse(stdout)
  return parsed?.[0]?.results ?? []
}

async function upsertBatch(table, rows, options = { onConflict: 'id' }) {
  if (!rows.length) {
    console.log(`  ${table}: 0 rows (skipped)`)
    return
  }
  const chunkSize = 200
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    const { error } = await supabase.from(table).upsert(chunk, options)
    if (error) {
      throw new Error(`Failed upserting ${table}: ${error.message}`)
    }
  }
  console.log(`  ${table}: ${rows.length} rows migrated`)
}

async function main() {
  console.log(`Migrating bloom-db (D1) -> ${SUPABASE_URL}...`)

  const users = queryD1('users')
  await upsertBatch('users', users)

  const sessions = queryD1('sessions')
  await upsertBatch('sessions', sessions)

  const profiles = queryD1('profiles').map((r) => ({
    ...r,
    tracking_goals: (() => {
      try {
        const parsed = JSON.parse(r.tracking_goals || '[]')
        return Array.isArray(parsed) ? parsed : []
      } catch {
        return []
      }
    })(),
    onboarding_completed: Boolean(r.onboarding_completed),
  }))
  await upsertBatch('profiles', profiles)

  const settings = queryD1('user_settings').map((r) => ({
    ...r,
    period_reminder: Boolean(r.period_reminder),
    daily_checkin_reminder: Boolean(r.daily_checkin_reminder),
    symptom_log_reminder: Boolean(r.symptom_log_reminder),
  }))
  await upsertBatch('user_settings', settings)

  const savedArticles = queryD1('saved_articles')
  await upsertBatch('saved_articles', savedArticles)

  const cycleLogs = queryD1('cycle_logs')
  await upsertBatch('cycle_logs', cycleLogs)

  const periodLogs = queryD1('period_logs')
  await upsertBatch('period_logs', periodLogs)

  const symptomLogs = queryD1('symptom_logs')
  await upsertBatch('symptom_logs', symptomLogs)

  const dailyCheckins = queryD1('daily_checkins')
  await upsertBatch('daily_checkins', dailyCheckins)

  const journalEntries = queryD1('journal_entries')
  await upsertBatch('journal_entries', journalEntries)

  const communityPosts = queryD1('community_posts').map((r) => ({
    ...r,
    is_anonymous: Boolean(r.is_anonymous),
  }))
  await upsertBatch('community_posts', communityPosts)

  const communityComments = queryD1('community_comments').map((r) => ({
    ...r,
    is_anonymous: Boolean(r.is_anonymous),
  }))
  await upsertBatch('community_comments', communityComments, {
    onConflict: 'id',
    ignoreDuplicates: true,
  })

  const communityReactions = queryD1('community_reactions')
  await upsertBatch('community_reactions', communityReactions, {
    onConflict: 'id',
    ignoreDuplicates: true,
  })

  console.log('Migration complete!')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
