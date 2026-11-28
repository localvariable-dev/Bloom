import { z } from 'zod'
import type {
  AppSettings,
  CommunityPost,
  DailyCheckIn,
  JournalEntry,
  PeriodRecord,
  SymptomRecord,
  UserProfile,
} from '@/types/bloom'
import { localStorageAdapter } from './localStorageAdapter'
import { ALL_STORAGE_KEYS, STORAGE_KEYS, type StorageKey } from './storageKeys'

const userProfileSchema = z.object({
  id: z.string(),
  preferredName: z.string(),
  lastPeriodStartDate: z.string().optional(),
  averageCycleLength: z.number().min(15).max(90),
  averagePeriodDuration: z.number().min(1).max(15),
  cycleRegularity: z.enum(['regular', 'somewhat-irregular', 'irregular', 'unsure']),
  trackingGoals: z.array(
    z.enum([
      'predict-periods',
      'understand-symptoms',
      'mood-energy',
      'cycle-awareness',
      'medical-prep',
    ]),
  ),
  onboardingCompleted: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const periodRecordSchema = z.object({
  id: z.string(),
  startDate: z.string(),
  endDate: z.string().optional(),
  flowByDate: z.record(z.string(), z.enum(['spotting', 'light', 'medium', 'heavy'])),
  notes: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const symptomRecordSchema = z.object({
  id: z.string(),
  symptom: z.enum([
    'Cramps',
    'Headaches',
    'Bloating',
    'Acne',
    'Fatigue',
    'Back pain',
    'Nausea',
    'Breast tenderness',
    'Anxiety',
    'Irritability',
    'Mood changes',
    'Sleep quality',
  ]),
  severity: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  date: z.string(),
  notes: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const dailyCheckInSchema = z.object({
  id: z.string(),
  date: z.string(),
  mood: z.enum(['calm', 'happy', 'grounded', 'sensitive', 'tired', 'anxious', 'irritable']),
  energy: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const journalEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  mood: z.enum(['calm', 'happy', 'grounded', 'sensitive', 'tired', 'anxious', 'irritable']),
  date: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const communityCommentSchema = z.object({
  id: z.string(),
  postId: z.string(),
  authorName: z.string(),
  isAnonymous: z.boolean(),
  content: z.string(),
  createdAt: z.string(),
  isOwnDemo: z.boolean().optional(),
})

const communityPostSchema = z.object({
  id: z.string(),
  authorName: z.string(),
  isAnonymous: z.boolean(),
  topic: z.enum([
    'Cycle & Flow',
    'Symptoms & Relief',
    'Mood & Wellness',
    'PCOS & Endo',
    'Lifestyle',
  ]),
  title: z.string(),
  content: z.string(),
  likes: z.number(),
  likedByUser: z.boolean(),
  comments: z.array(communityCommentSchema),
  createdAt: z.string(),
  isOwnDemo: z.boolean().optional(),
})

const appSettingsSchema = z.object({
  theme: z.enum(['warm-editorial', 'rose-warmth', 'high-contrast']),
  notifications: z.object({
    periodReminder: z.boolean(),
    periodReminderDaysBefore: z.number().min(1).max(14),
    dailyCheckInReminder: z.boolean(),
    symptomLogReminder: z.boolean(),
  }),
  bookmarkedArticleIds: z.array(z.string()),
  updatedAt: z.string(),
})

const bloomExportSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  app: z.literal('BLOOM'),
  data: z.object({
    profile: userProfileSchema.nullable().optional(),
    cycles: z.array(periodRecordSchema).optional(),
    symptoms: z.array(symptomRecordSchema).optional(),
    checkins: z.array(dailyCheckInSchema).optional(),
    journal: z.array(journalEntrySchema).optional(),
    community: z.array(communityPostSchema).optional(),
    settings: appSettingsSchema.nullable().optional(),
  }),
})

export type BloomExportData = z.infer<typeof bloomExportSchema>

export const storageService = {
  getItem<T>(key: StorageKey, fallback: T): T {
    const raw = localStorageAdapter.readRaw(key)
    if (raw === null) return fallback
    try {
      return JSON.parse(raw) as T
    } catch {
      // Gracefully recover from corrupted JSON by returning fallback
      return fallback
    }
  },

  setItem<T>(key: StorageKey, value: T): boolean {
    try {
      return localStorageAdapter.writeRaw(key, JSON.stringify(value))
    } catch {
      return false
    }
  },

  removeItem(key: StorageKey): void {
    localStorageAdapter.deleteRaw(key)
  },

  clearAll(): void {
    for (const key of ALL_STORAGE_KEYS) {
      localStorageAdapter.deleteRaw(key)
    }
  },

  exportData(): BloomExportData {
    const profile = this.getItem<UserProfile | null>(STORAGE_KEYS.profile, null)
    const cycles = this.getItem<PeriodRecord[]>(STORAGE_KEYS.cycles, [])
    const symptoms = this.getItem<SymptomRecord[]>(STORAGE_KEYS.symptoms, [])
    const checkins = this.getItem<DailyCheckIn[]>(STORAGE_KEYS.checkins, [])
    const journal = this.getItem<JournalEntry[]>(STORAGE_KEYS.journal, [])
    const community = this.getItem<CommunityPost[]>(STORAGE_KEYS.community, [])
    const settings = this.getItem<AppSettings | null>(STORAGE_KEYS.settings, null)

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'BLOOM',
      data: {
        profile,
        cycles,
        symptoms,
        checkins,
        journal,
        community,
        settings,
      },
    }
  },

  importData(rawJson: string): { success: true } | { success: false; error: string } {
    let parsed: unknown
    try {
      parsed = JSON.parse(rawJson)
    } catch {
      return { success: false, error: 'The selected file does not contain valid JSON.' }
    }

    const result = bloomExportSchema.safeParse(parsed)
    if (!result.success) {
      return {
        success: false,
        error:
          'Invalid BLOOM backup format. Please select a JSON file previously exported from BLOOM.',
      }
    }

    const { data } = result.data

    if (data.profile !== undefined) {
      if (data.profile === null) {
        this.removeItem(STORAGE_KEYS.profile)
      } else {
        this.setItem(STORAGE_KEYS.profile, data.profile)
      }
    }
    if (data.cycles !== undefined) this.setItem(STORAGE_KEYS.cycles, data.cycles)
    if (data.symptoms !== undefined) this.setItem(STORAGE_KEYS.symptoms, data.symptoms)
    if (data.checkins !== undefined) this.setItem(STORAGE_KEYS.checkins, data.checkins)
    if (data.journal !== undefined) this.setItem(STORAGE_KEYS.journal, data.journal)
    if (data.community !== undefined) this.setItem(STORAGE_KEYS.community, data.community)
    if (data.settings !== undefined && data.settings !== null) {
      this.setItem(STORAGE_KEYS.settings, data.settings)
    }

    return { success: true }
  },
}
