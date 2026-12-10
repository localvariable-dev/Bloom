export interface Env {
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY?: string
  SUPABASE_SERVICE_KEY?: string
  GOOGLE_CLIENT_ID?: string
  SESSION_SECRET: string
  FRONTEND_ORIGIN: string
  COOKIE_SECURE?: string
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  VAPID_SUBJECT?: string
  CRON_SECRET?: string
}

export interface AuthUser {
  id: string
  email: string
}

export interface AppVariables {
  user: AuthUser
  sessionId: string
}
