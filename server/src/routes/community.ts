import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { rateLimit } from '../services/rateLimit'
import type { AppVariables, Env } from '../types/env'

const postSchema = z.object({
  topic: z.enum([
    'Cycle & Flow',
    'Symptoms & Relief',
    'Mood & Wellness',
    'PCOS & Endo',
    'Lifestyle',
  ]),
  title: z.string().trim().min(3).max(120),
  content: z.string().trim().min(10).max(1500),
  isAnonymous: z.boolean().default(false),
})

const commentSchema = z.object({
  content: z.string().trim().min(1).max(600),
  isAnonymous: z.boolean().default(false),
})

export const communityRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

communityRoutes.use('*', requireAuth)

communityRoutes.get('/posts', async (c) => {
  const user = c.get('user')
  const page = Math.max(1, Number.parseInt(c.req.query('page') || '1', 10) || 1)
  const limit = Math.min(50, Math.max(1, Number.parseInt(c.req.query('limit') || '20', 10) || 20))
  const topic = c.req.query('topic')
  const offset = (page - 1) * limit

  const whereClause = topic && topic !== 'all' ? 'WHERE p.topic = ?' : ''
  const params: unknown[] = topic && topic !== 'all' ? [topic] : []

  const postsRes = await c.env.DB.prepare(
    `SELECT p.id, p.user_id, p.author_display_name, p.is_anonymous, p.topic, p.title, p.content, p.created_at,
            (SELECT COUNT(*) FROM community_reactions r WHERE r.post_id = p.id) AS likes,
            EXISTS(SELECT 1 FROM community_reactions r2 WHERE r2.post_id = p.id AND r2.user_id = ?) AS liked_by_user
     FROM community_posts p
     ${whereClause}
     ORDER BY p.created_at DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(user.id, ...params, limit, offset)
    .all<{
      id: string
      user_id: string
      author_display_name: string
      is_anonymous: number
      topic: string
      title: string
      content: string
      created_at: string
      likes: number
      liked_by_user: number
    }>()

  const postIds = (postsRes.results || []).map((p) => p.id)
  const commentsByPost = new Map<string, Array<{
    id: string
    postId: string
    authorName: string
    isAnonymous: boolean
    content: string
    createdAt: string
    isOwnDemo: boolean
  }>>()

  if (postIds.length > 0) {
    const placeholders = postIds.map(() => '?').join(', ')
    const commentsRes = await c.env.DB.prepare(
      `SELECT id, post_id, user_id, author_display_name, is_anonymous, content, created_at
       FROM community_comments
       WHERE post_id IN (${placeholders})
       ORDER BY created_at ASC`,
    )
      .bind(...postIds)
      .all<{
        id: string
        post_id: string
        user_id: string
        author_display_name: string
        is_anonymous: number
        content: string
        created_at: string
      }>()

    for (const row of commentsRes.results || []) {
      const list = commentsByPost.get(row.post_id) ?? []
      list.push({
        id: row.id,
        postId: row.post_id,
        authorName: row.author_display_name,
        isAnonymous: Boolean(row.is_anonymous),
        content: row.content,
        createdAt: row.created_at,
        isOwnDemo: row.user_id === user.id,
      })
      commentsByPost.set(row.post_id, list)
    }
  }

  const countRow = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total FROM community_posts p ${whereClause}`,
  )
    .bind(...params)
    .first<{ total: number }>()

  return c.json({
    posts: (postsRes.results || []).map((row) => ({
      id: row.id,
      authorName: row.author_display_name,
      isAnonymous: Boolean(row.is_anonymous),
      topic: row.topic,
      title: row.title,
      content: row.content,
      likes: row.likes,
      likedByUser: Boolean(row.liked_by_user),
      comments: commentsByPost.get(row.id) ?? [],
      createdAt: row.created_at,
      isOwnDemo: row.user_id === user.id,
    })),
    pagination: {
      page,
      limit,
      total: countRow?.total ?? 0,
    },
  })
})

communityRoutes.post(
  '/posts',
  rateLimit({ bucket: 'community-post', limit: 10, windowSeconds: 60 }),
  async (c) => {
    const user = c.get('user')
    const parsed = await parseJsonBody(c, postSchema)
    if (!parsed.ok) return parsed.response

    const profile = await c.env.DB.prepare(
      'SELECT preferred_name FROM profiles WHERE user_id = ?',
    )
      .bind(user.id)
      .first<{ preferred_name: string }>()

    const d = parsed.data
    const id = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const authorDisplayName = d.isAnonymous
      ? 'Anonymous Bloom'
      : profile?.preferred_name?.trim() || 'Bloom Member'

    await c.env.DB.prepare(
      `INSERT INTO community_posts (id, user_id, author_display_name, is_anonymous, topic, title, content, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        user.id,
        authorDisplayName,
        d.isAnonymous ? 1 : 0,
        d.topic,
        d.title,
        d.content,
        nowIso,
        nowIso,
      )
      .run()

    return c.json(
      {
        post: {
          id,
          authorName: authorDisplayName,
          isAnonymous: d.isAnonymous,
          topic: d.topic,
          title: d.title,
          content: d.content,
          likes: 0,
          likedByUser: false,
          comments: [],
          createdAt: nowIso,
          isOwnDemo: true,
        },
      },
      201,
    )
  },
)

communityRoutes.get('/posts/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')

  const row = await c.env.DB.prepare(
    `SELECT p.id, p.user_id, p.author_display_name, p.is_anonymous, p.topic, p.title, p.content, p.created_at,
            (SELECT COUNT(*) FROM community_reactions r WHERE r.post_id = p.id) AS likes,
            EXISTS(SELECT 1 FROM community_reactions r2 WHERE r2.post_id = p.id AND r2.user_id = ?) AS liked_by_user
     FROM community_posts p WHERE p.id = ?`,
  )
    .bind(user.id, id)
    .first<{
      id: string
      user_id: string
      author_display_name: string
      is_anonymous: number
      topic: string
      title: string
      content: string
      created_at: string
      likes: number
      liked_by_user: number
    }>()

  if (!row) {
    return c.json({ error: 'Post not found' }, 404)
  }

  const commentsRes = await c.env.DB.prepare(
    `SELECT id, post_id, user_id, author_display_name, is_anonymous, content, created_at
     FROM community_comments WHERE post_id = ? ORDER BY created_at ASC`,
  )
    .bind(id)
    .all<{
      id: string
      post_id: string
      user_id: string
      author_display_name: string
      is_anonymous: number
      content: string
      created_at: string
    }>()

  return c.json({
    post: {
      id: row.id,
      authorName: row.author_display_name,
      isAnonymous: Boolean(row.is_anonymous),
      topic: row.topic,
      title: row.title,
      content: row.content,
      likes: row.likes,
      likedByUser: Boolean(row.liked_by_user),
      comments: (commentsRes.results || []).map((cmt) => ({
        id: cmt.id,
        postId: cmt.post_id,
        authorName: cmt.author_display_name,
        isAnonymous: Boolean(cmt.is_anonymous),
        content: cmt.content,
        createdAt: cmt.created_at,
        isOwnDemo: cmt.user_id === user.id,
      })),
      createdAt: row.created_at,
      isOwnDemo: row.user_id === user.id,
    },
  })
})

communityRoutes.post(
  '/posts/:id/comments',
  rateLimit({ bucket: 'community-comment', limit: 20, windowSeconds: 60 }),
  async (c) => {
    const user = c.get('user')
    const postId = c.req.param('id')
    const parsed = await parseJsonBody(c, commentSchema)
    if (!parsed.ok) return parsed.response

    const postExists = await c.env.DB.prepare('SELECT id FROM community_posts WHERE id = ?')
      .bind(postId)
      .first<{ id: string }>()

    if (!postExists) {
      return c.json({ error: 'Post not found' }, 404)
    }

    const profile = await c.env.DB.prepare(
      'SELECT preferred_name FROM profiles WHERE user_id = ?',
    )
      .bind(user.id)
      .first<{ preferred_name: string }>()

    const d = parsed.data
    const id = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const authorDisplayName = d.isAnonymous
      ? 'Anonymous Bloom'
      : profile?.preferred_name?.trim() || 'Bloom Member'

    await c.env.DB.prepare(
      `INSERT INTO community_comments (id, post_id, user_id, author_display_name, is_anonymous, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, postId, user.id, authorDisplayName, d.isAnonymous ? 1 : 0, d.content, nowIso)
      .run()

    return c.json(
      {
        comment: {
          id,
          postId,
          authorName: authorDisplayName,
          isAnonymous: d.isAnonymous,
          content: d.content,
          createdAt: nowIso,
          isOwnDemo: true,
        },
      },
      201,
    )
  },
)

communityRoutes.post('/posts/:id/reactions', async (c) => {
  const user = c.get('user')
  const postId = c.req.param('id')

  const postExists = await c.env.DB.prepare('SELECT id FROM community_posts WHERE id = ?')
    .bind(postId)
    .first<{ id: string }>()

  if (!postExists) {
    return c.json({ error: 'Post not found' }, 404)
  }

  const existing = await c.env.DB.prepare(
    "SELECT id FROM community_reactions WHERE post_id = ? AND user_id = ? AND reaction_type = 'like'",
  )
    .bind(postId, user.id)
    .first<{ id: string }>()

  if (existing) {
    await c.env.DB.prepare('DELETE FROM community_reactions WHERE id = ? AND user_id = ?')
      .bind(existing.id, user.id)
      .run()
  } else {
    await c.env.DB.prepare(
      "INSERT INTO community_reactions (id, post_id, user_id, reaction_type, created_at) VALUES (?, ?, ?, 'like', ?)",
    )
      .bind(crypto.randomUUID(), postId, user.id, new Date().toISOString())
      .run()
  }

  const countRow = await c.env.DB.prepare(
    'SELECT COUNT(*) AS likes FROM community_reactions WHERE post_id = ?',
  )
    .bind(postId)
    .first<{ likes: number }>()

  return c.json({
    likedByUser: !existing,
    likes: countRow?.likes ?? 0,
  })
})

communityRoutes.delete('/posts/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')

  const res = await c.env.DB.prepare('DELETE FROM community_posts WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run()

  if (!res.meta.changes) {
    return c.json({ error: 'Post not found or not owned by user' }, 404)
  }

  return c.json({ ok: true })
})
