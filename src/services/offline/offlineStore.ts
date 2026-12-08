import { apiRequest, ApiError } from '@/services/api/apiClient'
import type {
  AppSettings,
  CommunityPost,
  DailyCheckIn,
  JournalEntry,
  PeriodRecord,
  SymptomRecord,
  UserProfile,
} from '@/types/bloom'

export interface CachedAuthUser {
  id: string
  email: string
}

export interface CachedUserData {
  profile: UserProfile | null
  cycles: PeriodRecord[]
  symptoms: SymptomRecord[]
  checkins: DailyCheckIn[]
  journal: JournalEntry[]
  community: CommunityPost[]
  settings: AppSettings
  cachedAt: string
}

export type OutboxEntity =
  | 'profile'
  | 'cycle'
  | 'symptom'
  | 'checkin'
  | 'journal'
  | 'community_post'
  | 'community_comment'
  | 'community_like'
  | 'settings'
  | 'bookmark'

export type OutboxOp = 'upsert' | 'create' | 'update' | 'delete' | 'toggle'

export interface OutboxItem {
  id: string
  entity: OutboxEntity
  op: OutboxOp
  targetId?: string
  localId?: string
  payload?: unknown
  createdAt: string
}

const LAST_USER_KEY = 'bloom:v2:last_user'
const cacheKey = (userId: string) => `bloom:v2:cache:${userId}`
const outboxKey = (userId: string) => `bloom:v2:outbox:${userId}`

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore quota / private browsing errors
  }
}

export function isOfflineOrNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  if (err instanceof ApiError) {
    return err.status === 0 || err.status >= 502
  }
  return err instanceof TypeError
}

export const offlineStore = {
  getLastUser(): CachedAuthUser | null {
    return safeReadJson<CachedAuthUser | null>(LAST_USER_KEY, null)
  },

  setLastUser(user: CachedAuthUser | null): void {
    if (!user) {
      window.localStorage.removeItem(LAST_USER_KEY)
      return
    }
    safeWriteJson(LAST_USER_KEY, user)
  },

  getCache(userId: string): CachedUserData | null {
    return safeReadJson<CachedUserData | null>(cacheKey(userId), null)
  },

  setCache(userId: string, data: CachedUserData): void {
    safeWriteJson(cacheKey(userId), data)
  },

  clearUserStorage(userId: string): void {
    try {
      window.localStorage.removeItem(cacheKey(userId))
      window.localStorage.removeItem(outboxKey(userId))
    } catch {
      // ignore
    }
  },

  getOutbox(userId: string): OutboxItem[] {
    return safeReadJson<OutboxItem[]>(outboxKey(userId), [])
  },

  setOutbox(userId: string, items: OutboxItem[]): void {
    safeWriteJson(outboxKey(userId), items)
  },

  enqueue(userId: string, item: Omit<OutboxItem, 'id' | 'createdAt'>): OutboxItem[] {
    const current = this.getOutbox(userId)
    const nextItem: OutboxItem = {
      ...item,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    }
    const next = [...current, nextItem]
    this.setOutbox(userId, next)
    return next
  },
}

async function executeOutboxItem(
  item: OutboxItem,
  idMap: Map<string, string>,
): Promise<void> {
  const resolveId = (raw?: string) => (raw ? (idMap.get(raw) ?? raw) : undefined)
  const targetId = resolveId(item.targetId)

  switch (item.entity) {
    case 'profile':
      await apiRequest('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(item.payload),
      })
      return

    case 'settings':
      await apiRequest('/api/profile/settings', {
        method: 'PUT',
        body: JSON.stringify(item.payload),
      })
      return

    case 'bookmark':
      await apiRequest(`/api/profile/articles/${targetId}/bookmark`, {
        method: 'POST',
      })
      return

    case 'cycle': {
      if (item.op === 'delete') {
        if (!targetId || targetId.startsWith('offline-')) return
        await apiRequest(`/api/cycles/${targetId}`, { method: 'DELETE' })
        return
      }
      if (item.op === 'create') {
        const res = await apiRequest<{ cycle: PeriodRecord }>('/api/cycles', {
          method: 'POST',
          body: JSON.stringify(item.payload),
        })
        if (item.localId) idMap.set(item.localId, res.cycle.id)
        return
      }
      await apiRequest(`/api/cycles/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify(item.payload),
      })
      return
    }

    case 'symptom': {
      if (item.op === 'delete') {
        if (!targetId || targetId.startsWith('offline-')) return
        await apiRequest(`/api/symptoms/${targetId}`, { method: 'DELETE' })
        return
      }
      if (item.op === 'create') {
        const res = await apiRequest<{ symptom: SymptomRecord }>('/api/symptoms', {
          method: 'POST',
          body: JSON.stringify(item.payload),
        })
        if (item.localId) idMap.set(item.localId, res.symptom.id)
        return
      }
      await apiRequest(`/api/symptoms/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify(item.payload),
      })
      return
    }

    case 'checkin':
      await apiRequest('/api/checkins', {
        method: 'POST',
        body: JSON.stringify(item.payload),
      })
      return

    case 'journal': {
      if (item.op === 'delete') {
        if (!targetId || targetId.startsWith('offline-')) return
        await apiRequest(`/api/journal/${targetId}`, { method: 'DELETE' })
        return
      }
      if (item.op === 'create') {
        const res = await apiRequest<{ entry: JournalEntry }>('/api/journal', {
          method: 'POST',
          body: JSON.stringify(item.payload),
        })
        if (item.localId) idMap.set(item.localId, res.entry.id)
        return
      }
      await apiRequest(`/api/journal/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify(item.payload),
      })
      return
    }

    case 'community_post': {
      if (item.op === 'delete') {
        if (!targetId || targetId.startsWith('offline-')) return
        await apiRequest(`/api/community/posts/${targetId}`, { method: 'DELETE' })
        return
      }
      const res = await apiRequest<{ post: CommunityPost }>('/api/community/posts', {
        method: 'POST',
        body: JSON.stringify(item.payload),
      })
      if (item.localId) idMap.set(item.localId, res.post.id)
      return
    }

    case 'community_comment':
      if (!targetId || targetId.startsWith('offline-')) return
      await apiRequest(`/api/community/posts/${targetId}/comments`, {
        method: 'POST',
        body: JSON.stringify(item.payload),
      })
      return

    case 'community_like':
      if (!targetId || targetId.startsWith('offline-')) return
      await apiRequest(`/api/community/posts/${targetId}/reactions`, {
        method: 'POST',
      })
      return
  }
}

/**
 * Flush queued offline mutations to the cloud API in FIFO order.
 * Stops on network/5xx errors so remaining items stay queued for retry.
 */
export async function flushUserOutbox(
  userId: string,
): Promise<{ syncedCount: number; remainingCount: number }> {
  const queue = offlineStore.getOutbox(userId)
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0 }
  }

  const idMap = new Map<string, string>()
  let syncedCount = 0

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i]
    try {
      await executeOutboxItem(item, idMap)
      syncedCount++
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        const remaining = queue.slice(i)
        offlineStore.setOutbox(userId, remaining)
        return { syncedCount, remainingCount: remaining.length }
      }
      // Drop non-retryable 4xx items (e.g. deleted record or validation error) so queue doesn't wedge
      syncedCount++
    }
  }

  offlineStore.setOutbox(userId, [])
  return { syncedCount, remainingCount: 0 }
}
