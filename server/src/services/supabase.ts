import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Env } from '../types/env'

/**
 * Create a per-request Supabase service-role client for Cloudflare Workers.
 * Session persistence and auto-refresh are disabled for stateless edge execution.
 */
export function getSupabase(env: Env): SupabaseClient {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY
  if (!env.SUPABASE_URL || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SERVICE_KEY')
  }

  return createClient(env.SUPABASE_URL, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

export function assertNoDbError(
  error: { message: string; code?: string } | null,
  operation: string,
): void {
  if (error) {
    throw new Error(`${operation}: ${error.message}`)
  }
}
