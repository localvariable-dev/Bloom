import { Hono } from 'hono'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth'
import { parseJsonBody } from '../middleware/validation'
import { rateLimit } from '../services/rateLimit'
import { assertNoDbError, getSupabase } from '../services/supabase'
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
  const from = (page - 1) * limit
  const to = from + limit - 1

  const supabase = getSupabase(c.env)
  let query = supabase
    .from('community_posts')
    .select(
      'id, user_id, author_display_name, is_anonymous, topic, title, content, likes_count, created_at',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .range(from, to)

  if (topic && topic !== 'all') {
    query = query.eq('topic', topic)
  }

  const { data: posts, count, error: postsErr } = await query
  assertNoDbError(postsErr, 'community.listPosts')

  const postIds = (posts || []).map((p) => p.id)
  const likedSet = new Set<string>()
  const commentsByPost = new Map<
    string,
    Array<{
      id: string
      postId: string
      authorName: string
      isAnonymous: boolean
      content: string
      createdAt: string
      isOwnDemo: boolean
    }>
  >()

  if (postIds.length > 0) {
    const [reactionsRes, commentsRes] = await Promise.all([
      supabase
        .from('community_reactions')
        .select('post_id')
        .in('post_id', postIds)
        .eq('user_id', user.id)
        .eq('reaction_type', 'like'),
      supabase
        .from('community_comments')
        .select('id, post_id, user_id, author_display_name, is_anonymous, content, created_at')
        .in('post_id', postIds)
        .order('created_at', { ascending: true }),
    ])

    assertNoDbError(reactionsRes.error, 'community.listUserReactions')
    assertNoDbError(commentsRes.error, 'community.listComments')

    for (const r of reactionsRes.data || []) {
      likedSet.add(r.post_id)
    }

    for (const row of commentsRes.data || []) {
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

  return c.json({
    posts: (posts || []).map((row) => ({
      id: row.id,
      authorName: row.author_display_name,
      isAnonymous: Boolean(row.is_anonymous),
      topic: row.topic,
      title: row.title,
      content: row.content,
      likes: row.likes_count,
      likedByUser: likedSet.has(row.id),
      comments: commentsByPost.get(row.id) ?? [],
      createdAt: row.created_at,
      isOwnDemo: row.user_id === user.id,
    })),
    pagination: {
      page,
      limit,
      total: count ?? 0,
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

    const supabase = getSupabase(c.env)
    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('preferred_name')
      .eq('user_id', user.id)
      .maybeSingle()
    assertNoDbError(profileErr, 'community.getProfile')

    const d = parsed.data
    const id = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const authorDisplayName = d.isAnonymous
      ? 'Anonymous Bloom'
      : profile?.preferred_name?.trim() || 'Bloom Member'

    const { error: insErr } = await supabase.from('community_posts').insert({
      id,
      user_id: user.id,
      author_display_name: authorDisplayName,
      is_anonymous: d.isAnonymous,
      topic: d.topic,
      title: d.title,
      content: d.content,
      created_at: nowIso,
      updated_at: nowIso,
    })
    assertNoDbError(insErr, 'community.insertPost')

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
  const supabase = getSupabase(c.env)

  const [postRes, reactionRes, commentsRes] = await Promise.all([
    supabase
      .from('community_posts')
      .select('id, user_id, author_display_name, is_anonymous, topic, title, content, likes_count, created_at')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('community_reactions')
      .select('id')
      .eq('post_id', id)
      .eq('user_id', user.id)
      .eq('reaction_type', 'like')
      .maybeSingle(),
    supabase
      .from('community_comments')
      .select('id, post_id, user_id, author_display_name, is_anonymous, content, created_at')
      .eq('post_id', id)
      .order('created_at', { ascending: true }),
  ])

  assertNoDbError(postRes.error, 'community.getPost')
  assertNoDbError(reactionRes.error, 'community.getPostReaction')
  assertNoDbError(commentsRes.error, 'community.getPostComments')

  const row = postRes.data
  if (!row) {
    return c.json({ error: 'Post not found' }, 404)
  }

  return c.json({
    post: {
      id: row.id,
      authorName: row.author_display_name,
      isAnonymous: Boolean(row.is_anonymous),
      topic: row.topic,
      title: row.title,
      content: row.content,
      likes: row.likes_count,
      likedByUser: Boolean(reactionRes.data),
      comments: (commentsRes.data || []).map((cmt) => ({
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

    const supabase = getSupabase(c.env)
    const [postRes, profileRes] = await Promise.all([
      supabase.from('community_posts').select('id').eq('id', postId).maybeSingle(),
      supabase.from('profiles').select('preferred_name').eq('user_id', user.id).maybeSingle(),
    ])
    assertNoDbError(postRes.error, 'community.checkPost')
    assertNoDbError(profileRes.error, 'community.getProfileForComment')

    if (!postRes.data) {
      return c.json({ error: 'Post not found' }, 404)
    }

    const d = parsed.data
    const id = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const authorDisplayName = d.isAnonymous
      ? 'Anonymous Bloom'
      : profileRes.data?.preferred_name?.trim() || 'Bloom Member'

    const { error: insErr } = await supabase.from('community_comments').insert({
      id,
      post_id: postId,
      user_id: user.id,
      author_display_name: authorDisplayName,
      is_anonymous: d.isAnonymous,
      content: d.content,
      created_at: nowIso,
    })
    assertNoDbError(insErr, 'community.insertComment')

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
  const supabase = getSupabase(c.env)

  const { data: postExists, error: postErr } = await supabase
    .from('community_posts')
    .select('id')
    .eq('id', postId)
    .maybeSingle()
  assertNoDbError(postErr, 'community.reactionCheckPost')

  if (!postExists) {
    return c.json({ error: 'Post not found' }, 404)
  }

  const { data: existing, error: existingErr } = await supabase
    .from('community_reactions')
    .select('id')
    .eq('post_id', postId)
    .eq('user_id', user.id)
    .eq('reaction_type', 'like')
    .maybeSingle()
  assertNoDbError(existingErr, 'community.reactionLookup')

  if (existing) {
    const { error: delErr } = await supabase
      .from('community_reactions')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', user.id)
    assertNoDbError(delErr, 'community.reactionDelete')
  } else {
    const { error: insErr } = await supabase.from('community_reactions').insert({
      post_id: postId,
      user_id: user.id,
      reaction_type: 'like',
    })
    assertNoDbError(insErr, 'community.reactionInsert')
  }

  const { data: postRow, error: countErr } = await supabase
    .from('community_posts')
    .select('likes_count')
    .eq('id', postId)
    .single()
  assertNoDbError(countErr, 'community.reactionCount')

  return c.json({
    likedByUser: !existing,
    likes: postRow?.likes_count ?? 0,
  })
})

communityRoutes.delete('/posts/:id', async (c) => {
  const user = c.get('user')
  const id = c.req.param('id')
  const supabase = getSupabase(c.env)

  const { data: deleted, error } = await supabase
    .from('community_posts')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id')
  assertNoDbError(error, 'community.deletePost')

  if (!deleted || deleted.length === 0) {
    return c.json({ error: 'Post not found or not owned by user' }, 404)
  }

  return c.json({ ok: true })
})
