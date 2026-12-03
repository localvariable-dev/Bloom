import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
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
  const res = await c.env.DB.prepare(
    `SELECT id, title, content, mood, entry_date, created_at, updated_at
     FROM journal_entries WHERE user_id = ? ORDER BY entry_date DESC`,
  )
    .bind(user.id)
    .all<{
      id: string
      title: string
      content: string
      mood: string
      entry_date: string
      created_at: string
      updated_at: string
    }>()

  return c.json({
    entries: (res.results || []).map((r) => ({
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

  const id = crypto.randomUUID()
  const nowIso = new Date().toISOString()
  const d = parsed.data

  await c.env.DB.prepare(
    `INSERT INTO journal_entries (id, user_id, title, content, mood, entry_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, user.id, d.title, d.content, d.mood, d.date, nowIso, nowIso)
    .run()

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

  const existing = await c.env.DB.prepare(
    'SELECT id, created_at FROM journal_entries WHERE id = ? AND user_id = ?',
  )
    .bind(id, user.id)
    .first<{ id: string; created_at: string }>()

  if (!existing) {
    return c.json({ error: 'Journal entry not found' }, 404)
  }

  const nowIso = new Date().toISOString()
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE journal_entries
     SET title = ?, content = ?, mood = ?, entry_date = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  )
    .bind(d.title, d.content, d.mood, d.date, nowIso, id, user.id)
    .run()

  return c.json({
    entry: {
      id,
      title: d.title,
      content: d.content,
      mood: d.mood,
      date: d.date,
      createdAt: existing.created_at,
      updatedAt: nowIso,
    },
  })
})

journalRoutes.delete('/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')

  const res = await c.env.DB.prepare('DELETE FROM journal_entries WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run()

  if (!res.meta.changes) {
    return c.json({ error: 'Journal entry not found' }, 404)
  }

  return c.json({ ok: true })
})
