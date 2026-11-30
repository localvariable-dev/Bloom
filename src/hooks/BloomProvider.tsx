import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useToast } from '@/components/ui/Toast'
import { createDemoBundle, DEFAULT_SETTINGS } from '@/data/demoData'
import { apiRequest, ApiError } from '@/services/api/apiClient'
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
  const [apiError, setApiError] = useState<string | null>(null)

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [cycles, setCycles] = useState<PeriodRecord[]>([])
  const [symptoms, setSymptoms] = useState<SymptomRecord[]>([])
  const [checkins, setCheckins] = useState<DailyCheckIn[]>([])
  const [journal, setJournal] = useState<JournalEntry[]>([])
  const [community, setCommunity] = useState<CommunityPost[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)

  useEffect(() => {
    document.documentElement.setAttribute('data-bloom-theme', settings.theme)
  }, [settings.theme])

  const clearState = useCallback(() => {
    setProfile(null)
    setCycles([])
    setSymptoms([])
    setCheckins([])
    setJournal([])
    setCommunity([])
    setSettings(DEFAULT_SETTINGS)
  }, [])

  const loadAllUserData = useCallback(async () => {
    setIsDataLoading(true)
    setApiError(null)
    try {
      const [profileRes, cyclesRes, symptomsRes, checkinsRes, journalRes, communityRes] =
        await Promise.all([
          apiRequest<{ profile: UserProfile | null; settings: AppSettings }>('/api/profile'),
          apiRequest<{ cycles: PeriodRecord[] }>('/api/cycles'),
          apiRequest<{ symptoms: SymptomRecord[] }>('/api/symptoms'),
          apiRequest<{ checkins: DailyCheckIn[] }>('/api/checkins'),
          apiRequest<{ entries: JournalEntry[] }>('/api/journal'),
          apiRequest<{ posts: CommunityPost[] }>('/api/community/posts?page=1&limit=25'),
        ])

      setProfile(profileRes.profile)
      setSettings(profileRes.settings ?? DEFAULT_SETTINGS)
      setCycles(cyclesRes.cycles)
      setSymptoms(symptomsRes.symptoms)
      setCheckins(checkinsRes.checkins)
      setJournal(journalRes.entries)
      setCommunity(communityRes.posts)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load data from server'
      setApiError(message)
      toast({ title: 'Could not load records', description: message, variant: 'error' })
    } finally {
      setIsDataLoading(false)
    }
  }, [toast])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await apiRequest<{ user: AuthUser }>('/api/auth/me')
        if (!active) return
        setAuthUser(res.user)
        await loadAllUserData()
      } catch (err) {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          setAuthUser(null)
          clearState()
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
  }, [clearState, loadAllUserData])

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      setAuthUser(res.user)
      await loadAllUserData()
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
      await loadAllUserData()
    },
    [loadAllUserData],
  )

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' })
    } finally {
      setAuthUser(null)
      clearState()
    }
  }, [clearState])

  const deleteAccount = useCallback(async () => {
    await apiRequest('/api/auth/account', { method: 'DELETE' })
    setAuthUser(null)
    clearState()
  }, [clearState])

  const saveProfile = useCallback(
    async (next: UserProfile) => {
      const res = await apiRequest<{ profile: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          preferredName: next.preferredName,
          lastPeriodStartDate: next.lastPeriodStartDate ?? null,
          averageCycleLength: next.averageCycleLength,
          averagePeriodDuration: next.averagePeriodDuration,
          cycleRegularity: next.cycleRegularity,
          trackingGoals: next.trackingGoals,
          onboardingCompleted: next.onboardingCompleted,
        }),
      })
      setProfile(res.profile)
    },
    [],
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
    },
    [cycles],
  )

  const deletePeriodRecord = useCallback(async (id: string) => {
    await apiRequest(`/api/cycles/${id}`, { method: 'DELETE' })
    setCycles((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const saveSymptomRecord = useCallback(
    async (record: SymptomRecord) => {
      const exists = symptoms.some((s) => s.id === record.id)
      const payload = {
        symptom: record.symptom,
        severity: record.severity,
        date: record.date,
        notes: record.notes ?? null,
      }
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
    },
    [symptoms],
  )

  const deleteSymptomRecord = useCallback(async (id: string) => {
    await apiRequest(`/api/symptoms/${id}`, { method: 'DELETE' })
    setSymptoms((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const saveCheckIn = useCallback(async (checkIn: DailyCheckIn) => {
    const res = await apiRequest<{ checkin: DailyCheckIn }>('/api/checkins', {
      method: 'POST',
      body: JSON.stringify({
        date: checkIn.date,
        mood: checkIn.mood,
        energy: checkIn.energy,
      }),
    })
    setCheckins((prev) => {
      const index = prev.findIndex((item) => item.date === res.checkin.date)
      return index >= 0
        ? prev.map((item, idx) => (idx === index ? res.checkin : item))
        : [res.checkin, ...prev]
    })
  }, [])

  const saveJournalEntry = useCallback(
    async (entry: JournalEntry) => {
      const exists = journal.some((j) => j.id === entry.id)
      const payload = {
        title: entry.title,
        content: entry.content,
        mood: entry.mood,
        date: entry.date,
      }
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
    },
    [journal],
  )

  const deleteJournalEntry = useCallback(async (id: string) => {
    await apiRequest(`/api/journal/${id}`, { method: 'DELETE' })
    setJournal((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const saveCommunityPost = useCallback(async (post: CommunityPost) => {
    const res = await apiRequest<{ post: CommunityPost }>('/api/community/posts', {
      method: 'POST',
      body: JSON.stringify({
        topic: post.topic,
        title: post.title,
        content: post.content,
        isAnonymous: post.isAnonymous,
      }),
    })
    setCommunity((prev) => [res.post, ...prev])
  }, [])

  const deleteCommunityPost = useCallback(async (id: string) => {
    await apiRequest(`/api/community/posts/${id}`, { method: 'DELETE' })
    setCommunity((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toggleCommunityLike = useCallback(async (postId: string) => {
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
  }, [])

  const addCommunityComment = useCallback(async (postId: string, comment: CommunityComment) => {
    const res = await apiRequest<{ comment: CommunityComment }>(
      `/api/community/posts/${postId}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({
          content: comment.content,
          isAnonymous: comment.isAnonymous,
        }),
      },
    )
    setCommunity((prev) =>
      prev.map((post) =>
        post.id === postId
          ? { ...post, comments: [...post.comments, res.comment] }
          : post,
      ),
    )
  }, [])

  const saveSettings = useCallback(async (next: AppSettings) => {
    await apiRequest('/api/profile/settings', {
      method: 'PUT',
      body: JSON.stringify({
        theme: next.theme,
        notifications: next.notifications,
      }),
    })
    setSettings(next)
  }, [])

  const toggleArticleBookmark = useCallback(async (articleId: string) => {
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
  }, [])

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
      error: 'Account data is now managed directly in your Cloudflare D1 database.',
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
