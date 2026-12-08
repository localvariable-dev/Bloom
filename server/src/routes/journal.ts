import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { assertNoDbError, getSupabase } from '../services/supabase'
import type { AppVariables, Env } from '../types/env'

const journalSchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(4000),
  mood: z.enum(['calm', 'happy', 'grounded', 'sensitive', 'tired', 'anxious', 'irritable']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export const journalRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

journalRoutes.use('*', requireAuth)

journalRoutes.get('/', async (c) => {
  const user = c.get('user')
  const supabase = getSupabase(c.env)

  const { data, error } = await supabase
    .from('journal_entries')
    .select('id, title, content, mood, entry_date, created_at, updated_at')
    .eq('user_id', user.id)
    .order('entry_date', { ascending: false })
  assertNoDbError(error, 'journal.list')

  return c.json({
    entries: (data || []).map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      mood: r.mood,
      date: r.entry_date,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  })
})

journalRoutes.post('/', async (c) => {
  const user = c.get('user')
  const parsed = await parseJsonBody(c, journalSchema)
  if (!parsed.ok) return parsed.response

  const supabase = getSupabase(c.env)
  const id = crypto.randomUUID()
  const nowIso = new Date().toISOString()
  const d = parsed.data

  const { error } = await supabase.from('journal_entries').insert({
    id,
    user_id: user.id,
    title: d.title,
    content: d.content,
    mood: d.mood,
    entry_date: d.date,
    created_at: nowIso,
    updated_at: nowIso,
  })
  assertNoDbError(error, 'journal.insert')

  return c.json(
    {
      entry: {
        id,
        title: d.title,
        content: d.content,
        mood: d.mood,
        date: d.date,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    },
    201,
  )
})

journalRoutes.put('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')
  const parsed = await parseJsonBody(c, journalSchema)
  if (!parsed.ok) return parsed.response

  const supabase = getSupabase(c.env)
  const nowIso = new Date().toISOString()
  const d = parsed.data

  const { data: updated, error } = await supabase
    .from('journal_entries')
    .update({
      title: d.title,
      content: d.content,
      mood: d.mood,
      entry_date: d.date,
      updated_at: nowIso,
    })
    .eq('id', id)
    .eq('user_id', user.id)
    .select('created_at')
    .maybeSingle()
  assertNoDbError(error, 'journal.update')

  if (!updated) {
    return c.json({ error: 'Journal entry not found' }, 404)
  }

  return c.json({
    entry: {
      id,
      title: d.title,
      content: d.content,
      mood: d.mood,
      date: d.date,
      createdAt: updated.created_at,
      updatedAt: nowIso,
    },
  })
})

journalRoutes.delete('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')
  const supabase = getSupabase(c.env)

  const { data: deleted, error } = await supabase
    .from('journal_entries')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id')
  assertNoDbError(error, 'journal.delete')

  if (!deleted || deleted.length === 0) {
    return c.json({ error: 'Journal entry not found' }, 404)
  }

  return c.json({ ok: true })
})
