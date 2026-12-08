import { createContext, useContext } from 'react'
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
import type { ComputedCycleSummary } from '@/utils/cycleCalculations'

export interface AuthUser {
  id: string
  email: string
}

export interface BloomContextValue {
  authUser: AuthUser | null
  isAuthLoading: boolean
  isDataLoading: boolean
  isOnline: boolean
  pendingSyncCount: number
  apiError: string | null
  profile: UserProfile | null
  cycles: PeriodRecord[]
  symptoms: SymptomRecord[]
  checkins: DailyCheckIn[]
  journal: JournalEntry[]
  community: CommunityPost[]
  settings: AppSettings
  cycleSummary: ComputedCycleSummary
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, preferredName?: string) => Promise<void>
  logout: () => Promise<void>
  deleteAccount: () => Promise<void>
  saveProfile: (profile: UserProfile) => Promise<void>
  savePeriodRecord: (record: PeriodRecord) => Promise<void>
  deletePeriodRecord: (id: string) => Promise<void>
  saveSymptomRecord: (record: SymptomRecord) => Promise<void>
  deleteSymptomRecord: (id: string) => Promise<void>
  saveCheckIn: (checkIn: DailyCheckIn) => Promise<void>
  saveJournalEntry: (entry: JournalEntry) => Promise<void>
  deleteJournalEntry: (id: string) => Promise<void>
  saveCommunityPost: (post: CommunityPost) => Promise<void>
  deleteCommunityPost: (id: string) => Promise<void>
  toggleCommunityLike: (postId: string) => Promise<void>
  addCommunityComment: (postId: string, comment: CommunityComment) => Promise<void>
  saveSettings: (settings: AppSettings) => Promise<void>
  toggleArticleBookmark: (articleId: string) => Promise<void>
  loadDemoData: () => Promise<void>
  resetAllData: () => Promise<void>
  exportAllData: () => Promise<unknown>
  importAllData: (rawJson: string) => { success: true } | { success: false; error: string }
}

export const BloomContext = createContext<BloomContextValue | null>(null)

export function useBloomStore() {
  const ctx = useContext(BloomContext)
  if (!ctx) {
    throw new Error('useBloomStore must be used within BloomProvider')
  }
  return ctx
}
