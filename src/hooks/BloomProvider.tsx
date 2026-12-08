import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '@/components/ui/Toast'
import { createDemoBundle, DEFAULT_SETTINGS } from '@/data/demoData'
import { apiRequest, ApiError } from '@/services/api/apiClient'
import {
  flushUserOutbox,
  isOfflineOrNetworkError,
  offlineStore,
  type CachedUserData,
} from '@/services/offline/offlineStore'
import type {
  AppSettings,
  CommunityComment,
  CommunityPost,
  DailyCheckIn,
  JournalEntry,
  PeriodRecord,
  SymptomRecord,
  UserProfile,
} from '@/types/bloom'
import { computeCycleSummary } from '@/utils/cycleCalculations'
import { BloomContext, type AuthUser } from './bloomContext'

export function BloomProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast()

  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const [isAuthLoading, setIsAuthLoading] = useState(true)
  const [isDataLoading, setIsDataLoading] = useState(false)
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [pendingSyncCount, setPendingSyncCount] = useState(0)
  const [apiError, setApiError] = useState<string | null>(null)

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [cycles, setCycles] = useState<PeriodRecord[]>([])
  const [symptoms, setSymptoms] = useState<SymptomRecord[]>([])
  const [checkins, setCheckins] = useState<DailyCheckIn[]>([])
  const [journal, setJournal] = useState<JournalEntry[]>([])
  const [community, setCommunity] = useState<CommunityPost[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)

  const syncInFlightRef = useRef(false)
  const stateRef = useRef<CachedUserData>({
    profile: null,
    cycles: [],
    symptoms: [],
    checkins: [],
    journal: [],
    community: [],
    settings: DEFAULT_SETTINGS,
    cachedAt: new Date().toISOString(),
  })

  useEffect(() => {
    stateRef.current = {
      profile,
      cycles,
      symptoms,
      checkins,
      journal,
      community,
      settings,
      cachedAt: new Date().toISOString(),
    }
    if (authUser) {
      offlineStore.setCache(authUser.id, stateRef.current)
    }
  }, [authUser, profile, cycles, symptoms, checkins, journal, community, settings])

  useEffect(() => {
    document.documentElement.setAttribute('data-bloom-theme', settings.theme)
  }, [settings.theme])

  const applyCachedData = useCallback((cached: CachedUserData) => {
    setProfile(cached.profile)
    setSettings(cached.settings ?? DEFAULT_SETTINGS)
    setCycles(cached.cycles ?? [])
    setSymptoms(cached.symptoms ?? [])
    setCheckins(cached.checkins ?? [])
    setJournal(cached.journal ?? [])
    setCommunity(cached.community ?? [])
  }, [])

  const clearState = useCallback(() => {
    setProfile(null)
    setCycles([])
    setSymptoms([])
    setCheckins([])
    setJournal([])
    setCommunity([])
    setSettings(DEFAULT_SETTINGS)
    setPendingSyncCount(0)
  }, [])

  const loadAllUserData = useCallback(
    async (targetUserId?: string) => {
      const uid = targetUserId ?? authUser?.id
      if (!uid) return

      setIsDataLoading(true)
      setApiError(null)

      // 1. Hydrate immediately from local cache for instant offline/fast render
      const cached = offlineStore.getCache(uid)
      if (cached) {
        applyCachedData(cached)
      }
      setPendingSyncCount(offlineStore.getOutbox(uid).length)

      try {
        // 2. Push any queued offline mutations before pulling fresh cloud state
        if (offlineStore.getOutbox(uid).length > 0 && !syncInFlightRef.current) {
          syncInFlightRef.current = true
          try {
            const { remainingCount } = await flushUserOutbox(uid)
            setPendingSyncCount(remainingCount)
          } finally {
            syncInFlightRef.current = false
          }
        }

        const [profileRes, cyclesRes, symptomsRes, checkinsRes, journalRes, communityRes] =
          await Promise.all([
            apiRequest<{ profile: UserProfile | null; settings: AppSettings }>('/api/profile'),
            apiRequest<{ cycles: PeriodRecord[] }>('/api/cycles'),
            apiRequest<{ symptoms: SymptomRecord[] }>('/api/symptoms'),
            apiRequest<{ checkins: DailyCheckIn[] }>('/api/checkins'),
            apiRequest<{ entries: JournalEntry[] }>('/api/journal'),
            apiRequest<{ posts: CommunityPost[] }>('/api/community/posts?page=1&limit=25'),
          ])

        const freshData: CachedUserData = {
          profile: profileRes.profile,
          settings: profileRes.settings ?? DEFAULT_SETTINGS,
          cycles: cyclesRes.cycles,
          symptoms: symptomsRes.symptoms,
          checkins: checkinsRes.checkins,
          journal: journalRes.entries,
          community: communityRes.posts,
          cachedAt: new Date().toISOString(),
        }
        applyCachedData(freshData)
        offlineStore.setCache(uid, freshData)
      } catch (err) {
        if (isOfflineOrNetworkError(err) && cached) {
          setApiError('Offline mode: showing cached data. Changes will sync when back online.')
        } else {
          const message = err instanceof Error ? err.message : 'Failed to load data from server'
          setApiError(message)
          toast({ title: 'Could not load records', description: message, variant: 'error' })
        }
      } finally {
        setIsDataLoading(false)
      }
    },
    [applyCachedData, authUser?.id, toast],
  )

  const syncOutboxNow = useCallback(async () => {
    if (!authUser || syncInFlightRef.current) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    const pending = offlineStore.getOutbox(authUser.id)
    if (pending.length === 0) return

    syncInFlightRef.current = true
    try {
      const { syncedCount, remainingCount } = await flushUserOutbox(authUser.id)
      setPendingSyncCount(remainingCount)
      if (syncedCount > 0 && remainingCount === 0) {
        toast({
          title: 'Back online',
          description: `Synced ${syncedCount} offline ${syncedCount === 1 ? 'change' : 'changes'} to cloud.`,
          variant: 'success',
        })
        await loadAllUserData(authUser.id)
      }
    } finally {
      syncInFlightRef.current = false
    }
  }, [authUser, loadAllUserData, toast])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      void syncOutboxNow()
    }
    const handleOffline = () => {
      setIsOnline(false)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        setIsOnline(true)
        void syncOutboxNow()
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [syncOutboxNow])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await apiRequest<{ user: AuthUser }>('/api/auth/me')
        if (!active) return
        setAuthUser(res.user)
        offlineStore.setLastUser(res.user)
        await loadAllUserData(res.user.id)
      } catch (err) {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          const prevUser = offlineStore.getLastUser()
          if (prevUser) offlineStore.clearUserStorage(prevUser.id)
          offlineStore.setLastUser(null)
          setAuthUser(null)
          clearState()
        } else if (isOfflineOrNetworkError(err)) {
          const lastUser = offlineStore.getLastUser()
          if (lastUser) {
            setAuthUser(lastUser)
            const cached = offlineStore.getCache(lastUser.id)
            if (cached) applyCachedData(cached)
            setPendingSyncCount(offlineStore.getOutbox(lastUser.id).length)
            setApiError('Offline mode: changes are saved locally and will sync automatically.')
          }
        } else {
          setApiError(err instanceof Error ? err.message : 'Unable to reach API')
        }
      } finally {
        if (active) setIsAuthLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [applyCachedData, clearState, loadAllUserData])

  const queueOffline = useCallback(
    (item: Parameters<typeof offlineStore.enqueue>[1]) => {
      if (!authUser) return
      const next = offlineStore.enqueue(authUser.id, item)
      setPendingSyncCount(next.length)
      toast({
        title: 'Saved offline',
        description: 'This change is cached locally and will sync when you are back online.',
        variant: 'info',
      })
    },
    [authUser, toast],
  )

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      setAuthUser(res.user)
      offlineStore.setLastUser(res.user)
      await loadAllUserData(res.user.id)
    },
    [loadAllUserData],
  )

  const register = useCallback(
    async (email: string, password: string, preferredName?: string) => {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, preferredName }),
      })
      setAuthUser(res.user)
      offlineStore.setLastUser(res.user)
      await loadAllUserData(res.user.id)
    },
    [loadAllUserData],
  )

  const logout = useCallback(async () => {
    const uid = authUser?.id
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' })
    } finally {
      if (uid) offlineStore.clearUserStorage(uid)
      offlineStore.setLastUser(null)
      setAuthUser(null)
      clearState()
    }
  }, [authUser?.id, clearState])

  const deleteAccount = useCallback(async () => {
    const uid = authUser?.id
    await apiRequest('/api/auth/account', { method: 'DELETE' })
    if (uid) offlineStore.clearUserStorage(uid)
    offlineStore.setLastUser(null)
    setAuthUser(null)
    clearState()
  }, [authUser?.id, clearState])

  const saveProfile = useCallback(
    async (next: UserProfile) => {
      const payload = {
        preferredName: next.preferredName,
        lastPeriodStartDate: next.lastPeriodStartDate ?? null,
        averageCycleLength: next.averageCycleLength,
        averagePeriodDuration: next.averagePeriodDuration,
        cycleRegularity: next.cycleRegularity,
        trackingGoals: next.trackingGoals,
        onboardingCompleted: next.onboardingCompleted,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ profile: UserProfile }>('/api/profile', {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
        setProfile(res.profile)
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setProfile({ ...next, updatedAt: new Date().toISOString() })
        queueOffline({ entity: 'profile', op: 'upsert', payload })
      }
    },
    [queueOffline],
  )

  const savePeriodRecord = useCallback(
    async (record: PeriodRecord) => {
      const exists = cycles.some((c) => c.id === record.id)
      const payload = {
        startDate: record.startDate,
        endDate: record.endDate ?? null,
        flowByDate: record.flowByDate,
        notes: record.notes ?? null,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ cycle: PeriodRecord }>(
          exists ? `/api/cycles/${record.id}` : '/api/cycles',
          {
            method: exists ? 'PUT' : 'POST',
            body: JSON.stringify(payload),
          },
        )
        setCycles((prev) =>
          exists
            ? prev.map((item) => (item.id === record.id ? res.cycle : item))
            : [...prev, res.cycle],
        )
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        const localId = exists ? record.id : `offline-${crypto.randomUUID()}`
        const localRecord: PeriodRecord = {
          ...record,
          id: localId,
          updatedAt: new Date().toISOString(),
        }
        setCycles((prev) =>
          exists
            ? prev.map((item) => (item.id === record.id ? localRecord : item))
            : [...prev, localRecord],
        )
        queueOffline({
          entity: 'cycle',
          op: exists ? 'update' : 'create',
          targetId: exists ? record.id : undefined,
          localId: exists ? undefined : localId,
          payload,
        })
      }
    },
    [cycles, queueOffline],
  )

  const deletePeriodRecord = useCallback(
    async (id: string) => {
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        await apiRequest(`/api/cycles/${id}`, { method: 'DELETE' })
        setCycles((prev) => prev.filter((item) => item.id !== id))
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setCycles((prev) => prev.filter((item) => item.id !== id))
        queueOffline({ entity: 'cycle', op: 'delete', targetId: id })
      }
    },
    [queueOffline],
  )

  const saveSymptomRecord = useCallback(
    async (record: SymptomRecord) => {
      const exists = symptoms.some((s) => s.id === record.id)
      const payload = {
        symptom: record.symptom,
        severity: record.severity,
        date: record.date,
        notes: record.notes ?? null,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ symptom: SymptomRecord }>(
          exists ? `/api/symptoms/${record.id}` : '/api/symptoms',
          {
            method: exists ? 'PUT' : 'POST',
            body: JSON.stringify(payload),
          },
        )
        setSymptoms((prev) =>
          exists
            ? prev.map((item) => (item.id === record.id ? res.symptom : item))
            : [res.symptom, ...prev],
        )
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        const localId = exists ? record.id : `offline-${crypto.randomUUID()}`
        const localRecord: SymptomRecord = {
          ...record,
          id: localId,
          updatedAt: new Date().toISOString(),
        }
        setSymptoms((prev) =>
          exists
            ? prev.map((item) => (item.id === record.id ? localRecord : item))
            : [localRecord, ...prev],
        )
        queueOffline({
          entity: 'symptom',
          op: exists ? 'update' : 'create',
          targetId: exists ? record.id : undefined,
          localId: exists ? undefined : localId,
          payload,
        })
      }
    },
    [queueOffline, symptoms],
  )

  const deleteSymptomRecord = useCallback(
    async (id: string) => {
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        await apiRequest(`/api/symptoms/${id}`, { method: 'DELETE' })
        setSymptoms((prev) => prev.filter((item) => item.id !== id))
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setSymptoms((prev) => prev.filter((item) => item.id !== id))
        queueOffline({ entity: 'symptom', op: 'delete', targetId: id })
      }
    },
    [queueOffline],
  )

  const saveCheckIn = useCallback(
    async (checkIn: DailyCheckIn) => {
      const payload = {
        date: checkIn.date,
        mood: checkIn.mood,
        energy: checkIn.energy,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ checkin: DailyCheckIn }>('/api/checkins', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        setCheckins((prev) => {
          const index = prev.findIndex((item) => item.date === res.checkin.date)
          return index >= 0
            ? prev.map((item, idx) => (idx === index ? res.checkin : item))
            : [res.checkin, ...prev]
        })
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        const localCheckin: DailyCheckIn = {
          ...checkIn,
          id: checkIn.id || `offline-${crypto.randomUUID()}`,
          updatedAt: new Date().toISOString(),
        }
        setCheckins((prev) => {
          const index = prev.findIndex((item) => item.date === localCheckin.date)
          return index >= 0
            ? prev.map((item, idx) => (idx === index ? localCheckin : item))
            : [localCheckin, ...prev]
        })
        queueOffline({ entity: 'checkin', op: 'upsert', payload })
      }
    },
    [queueOffline],
  )

  const saveJournalEntry = useCallback(
    async (entry: JournalEntry) => {
      const exists = journal.some((j) => j.id === entry.id)
      const payload = {
        title: entry.title,
        content: entry.content,
        mood: entry.mood,
        date: entry.date,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ entry: JournalEntry }>(
          exists ? `/api/journal/${entry.id}` : '/api/journal',
          {
            method: exists ? 'PUT' : 'POST',
            body: JSON.stringify(payload),
          },
        )
        setJournal((prev) =>
          exists
            ? prev.map((item) => (item.id === entry.id ? res.entry : item))
            : [res.entry, ...prev],
        )
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        const localId = exists ? entry.id : `offline-${crypto.randomUUID()}`
        const localEntry: JournalEntry = {
          ...entry,
          id: localId,
          updatedAt: new Date().toISOString(),
        }
        setJournal((prev) =>
          exists
            ? prev.map((item) => (item.id === entry.id ? localEntry : item))
            : [localEntry, ...prev],
        )
        queueOffline({
          entity: 'journal',
          op: exists ? 'update' : 'create',
          targetId: exists ? entry.id : undefined,
          localId: exists ? undefined : localId,
          payload,
        })
      }
    },
    [journal, queueOffline],
  )

  const deleteJournalEntry = useCallback(
    async (id: string) => {
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        await apiRequest(`/api/journal/${id}`, { method: 'DELETE' })
        setJournal((prev) => prev.filter((item) => item.id !== id))
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setJournal((prev) => prev.filter((item) => item.id !== id))
        queueOffline({ entity: 'journal', op: 'delete', targetId: id })
      }
    },
    [queueOffline],
  )

  const saveCommunityPost = useCallback(
    async (post: CommunityPost) => {
      const payload = {
        topic: post.topic,
        title: post.title,
        content: post.content,
        isAnonymous: post.isAnonymous,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ post: CommunityPost }>('/api/community/posts', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        setCommunity((prev) => [res.post, ...prev])
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        const localId = `offline-${crypto.randomUUID()}`
        const localPost: CommunityPost = { ...post, id: localId, isOwnDemo: true }
        setCommunity((prev) => [localPost, ...prev])
        queueOffline({ entity: 'community_post', op: 'create', localId, payload })
      }
    },
    [queueOffline],
  )

  const deleteCommunityPost = useCallback(
    async (id: string) => {
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        await apiRequest(`/api/community/posts/${id}`, { method: 'DELETE' })
        setCommunity((prev) => prev.filter((item) => item.id !== id))
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setCommunity((prev) => prev.filter((item) => item.id !== id))
        queueOffline({ entity: 'community_post', op: 'delete', targetId: id })
      }
    },
    [queueOffline],
  )

  const toggleCommunityLike = useCallback(
    async (postId: string) => {
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ likedByUser: boolean; likes: number }>(
          `/api/community/posts/${postId}/reactions`,
          { method: 'POST' },
        )
        setCommunity((prev) =>
          prev.map((post) =>
            post.id === postId
              ? { ...post, likedByUser: res.likedByUser, likes: res.likes }
              : post,
          ),
        )
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setCommunity((prev) =>
          prev.map((post) =>
            post.id === postId
              ? {
                  ...post,
                  likedByUser: !post.likedByUser,
                  likes: Math.max(0, post.likes + (post.likedByUser ? -1 : 1)),
                }
              : post,
          ),
        )
        queueOffline({ entity: 'community_like', op: 'toggle', targetId: postId })
      }
    },
    [queueOffline],
  )

  const addCommunityComment = useCallback(
    async (postId: string, comment: CommunityComment) => {
      const payload = {
        content: comment.content,
        isAnonymous: comment.isAnonymous,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ comment: CommunityComment }>(
          `/api/community/posts/${postId}/comments`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        )
        setCommunity((prev) =>
          prev.map((post) =>
            post.id === postId
              ? { ...post, comments: [...post.comments, res.comment] }
              : post,
          ),
        )
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        const localComment: CommunityComment = {
          ...comment,
          id: comment.id || `offline-${crypto.randomUUID()}`,
          isOwnDemo: true,
        }
        setCommunity((prev) =>
          prev.map((post) =>
            post.id === postId
              ? { ...post, comments: [...post.comments, localComment] }
              : post,
          ),
        )
        queueOffline({
          entity: 'community_comment',
          op: 'create',
          targetId: postId,
          payload,
        })
      }
    },
    [queueOffline],
  )

  const saveSettings = useCallback(
    async (next: AppSettings) => {
      const payload = {
        theme: next.theme,
        notifications: next.notifications,
      }
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        await apiRequest('/api/profile/settings', {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
        setSettings(next)
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setSettings(next)
        queueOffline({ entity: 'settings', op: 'upsert', payload })
      }
    },
    [queueOffline],
  )

  const toggleArticleBookmark = useCallback(
    async (articleId: string) => {
      try {
        if (!navigator.onLine) throw new TypeError('Offline')
        const res = await apiRequest<{ bookmarked: boolean }>(
          `/api/profile/articles/${articleId}/bookmark`,
          { method: 'POST' },
        )
        setSettings((prev) => {
          const nextIds = res.bookmarked
            ? Array.from(new Set([...prev.bookmarkedArticleIds, articleId]))
            : prev.bookmarkedArticleIds.filter((id) => id !== articleId)
          return {
            ...prev,
            bookmarkedArticleIds: nextIds,
            updatedAt: new Date().toISOString(),
          }
        })
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err
        setSettings((prev) => {
          const isBookmarked = prev.bookmarkedArticleIds.includes(articleId)
          const nextIds = isBookmarked
            ? prev.bookmarkedArticleIds.filter((id) => id !== articleId)
            : [...prev.bookmarkedArticleIds, articleId]
          return {
            ...prev,
            bookmarkedArticleIds: nextIds,
            updatedAt: new Date().toISOString(),
          }
        })
        queueOffline({ entity: 'bookmark', op: 'toggle', targetId: articleId })
      }
    },
    [queueOffline],
  )

  const loadDemoData = useCallback(async () => {
    const demo = createDemoBundle()
    await saveProfile({
      ...demo.profile,
      preferredName: profile?.preferredName || demo.profile.preferredName,
    })
    for (const c of demo.cycles) {
      await apiRequest('/api/cycles', {
        method: 'POST',
        body: JSON.stringify({
          startDate: c.startDate,
          endDate: c.endDate ?? null,
          flowByDate: c.flowByDate,
          notes: c.notes ?? null,
        }),
      })
    }
    for (const s of demo.symptoms) {
      await apiRequest('/api/symptoms', {
        method: 'POST',
        body: JSON.stringify({
          symptom: s.symptom,
          severity: s.severity,
          date: s.date,
          notes: s.notes ?? null,
        }),
      })
    }
    for (const chk of demo.checkins) {
      await apiRequest('/api/checkins', {
        method: 'POST',
        body: JSON.stringify({ date: chk.date, mood: chk.mood, energy: chk.energy }),
      })
    }
    for (const j of demo.journal) {
      await apiRequest('/api/journal', {
        method: 'POST',
        body: JSON.stringify({ title: j.title, content: j.content, mood: j.mood, date: j.date }),
      })
    }
    await loadAllUserData()
  }, [loadAllUserData, profile?.preferredName, saveProfile])

  const resetAllData = useCallback(async () => {
    await deleteAccount()
  }, [deleteAccount])

  const exportAllData = useCallback(async () => {
    return apiRequest<unknown>('/api/profile/export')
  }, [])

  const importAllData = useCallback(() => {
    return {
      success: false as const,
      error: 'Account data is synced with your Bloom Supabase database.',
    }
  }, [])

  const cycleSummary = useMemo(
    () => computeCycleSummary(cycles, profile),
    [cycles, profile],
  )

  return (
    <BloomContext.Provider
      value={{
        authUser,
        isAuthLoading,
        isDataLoading,
        isOnline,
        pendingSyncCount,
        apiError,
        profile,
        cycles,
        symptoms,
        checkins,
        journal,
        community,
        settings,
        cycleSummary,
        login,
        register,
        logout,
        deleteAccount,
        saveProfile,
        savePeriodRecord,
        deletePeriodRecord,
        saveSymptomRecord,
        deleteSymptomRecord,
        saveCheckIn,
        saveJournalEntry,
        deleteJournalEntry,
        saveCommunityPost,
        deleteCommunityPost,
        toggleCommunityLike,
        addCommunityComment,
        saveSettings,
        toggleArticleBookmark,
        loadDemoData,
        resetAllData,
        exportAllData,
        importAllData,
      }}
    >
      {children}
    </BloomContext.Provider>
  )
}
