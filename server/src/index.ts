import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { authRoutes } from './routes/auth'
import { checkinRoutes } from './routes/checkins'
import { communityRoutes } from './routes/community'
import { cycleRoutes } from './routes/cycles'
import { insightsRoutes } from './routes/insights'
import { journalRoutes } from './routes/journal'
import { notificationRoutes } from './routes/notifications'
import { profileRoutes } from './routes/profile'
import { symptomRoutes } from './routes/symptoms'
import type { AppVariables, Env } from './types/env'

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>()

app.use(
  '/api/*',
  cors({
    origin: (origin, c) => {
      const allowed = (c.env.FRONTEND_ORIGIN || 'http://localhost:5173')
        .split(',')
        .map((s: string) => s.trim())
      if (!origin) return allowed[0]
      return allowed.includes(origin) ? origin : ''
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
)

// Safe structured request logging (never logs bodies, cookies, or health data)
app.use('/api/*', async (c, next) => {
  const start = Date.now()
  await next()
  console.log(
    JSON.stringify({
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - start,
    }),
  )
})

app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'bloom-api' })
})

app.route('/api/auth', authRoutes)
app.route('/api/profile', profileRoutes)
app.route('/api/cycles', cycleRoutes)
app.route('/api/symptoms', symptomRoutes)
app.route('/api/checkins', checkinRoutes)
app.route('/api/journal', journalRoutes)
app.route('/api/community', communityRoutes)
app.route('/api/insights', insightsRoutes)
app.route('/api/notifications', notificationRoutes)

app.notFound((c) => c.json({ error: 'Not found' }, 404))

app.onError((err, c) => {
  console.error(JSON.stringify({ error: err.message, path: c.req.path }))
  return c.json({ error: 'Internal server error' }, 500)
})

export default app
