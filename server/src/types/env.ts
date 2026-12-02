export interface Env {
  DB: D1Database
  SESSION_SECRET: string
  FRONTEND_ORIGIN: string
  COOKIE_SECURE?: string
}

export interface AuthUser {
  id: string
  email: string
}

export interface AppVariables {
  user: AuthUser
  sessionId: string
}
