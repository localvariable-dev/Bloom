export type CycleRegularity = 'regular' | 'somewhat-irregular' | 'irregular' | 'unsure'

export type TrackingGoal =
  | 'predict-periods'
  | 'understand-symptoms'
  | 'mood-energy'
  | 'cycle-awareness'
  | 'medical-prep'

export type FlowIntensity = 'spotting' | 'light' | 'medium' | 'heavy'

export type SymptomType =
  | 'Cramps'
  | 'Headaches'
  | 'Bloating'
  | 'Acne'
  | 'Fatigue'
  | 'Back pain'
  | 'Nausea'
  | 'Breast tenderness'
  | 'Anxiety'
  | 'Irritability'
  | 'Mood changes'
  | 'Sleep quality'

export type MoodOption =
  | 'calm'
  | 'happy'
  | 'grounded'
  | 'sensitive'
  | 'tired'
  | 'anxious'
  | 'irritable'

export type CommunityTopic =
  | 'Cycle & Flow'
  | 'Symptoms & Relief'
  | 'Mood & Wellness'
  | 'PCOS & Endo'
  | 'Lifestyle'

export type ThemePreference = 'warm-editorial' | 'rose-warmth' | 'high-contrast'

export interface UserProfile {
  id: string
  preferredName: string
  lastPeriodStartDate?: string
  averageCycleLength: number
  averagePeriodDuration: number
  cycleRegularity: CycleRegularity
  trackingGoals: TrackingGoal[]
  onboardingCompleted: boolean
  createdAt: string
  updatedAt: string
}

export interface PeriodRecord {
  id: string
  startDate: string
  endDate?: string
  flowByDate: Record<string, FlowIntensity>
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface SymptomRecord {
  id: string
  symptom: SymptomType
  severity: 1 | 2 | 3 | 4 | 5
  date: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface DailyCheckIn {
  id: string
  date: string
  mood: MoodOption
  energy: 1 | 2 | 3 | 4 | 5
  createdAt: string
  updatedAt: string
}

export interface JournalEntry {
  id: string
  title: string
  content: string
  mood: MoodOption
  date: string
  createdAt: string
  updatedAt: string
}

export interface CommunityComment {
  id: string
  postId: string
  authorName: string
  isAnonymous: boolean
  content: string
  createdAt: string
  isOwnDemo?: boolean
}

export interface CommunityPost {
  id: string
  authorName: string
  isAnonymous: boolean
  topic: CommunityTopic
  title: string
  content: string
  likes: number
  likedByUser: boolean
  comments: CommunityComment[]
  createdAt: string
  isOwnDemo?: boolean
}

export interface NotificationPreferences {
  periodReminder: boolean
  periodReminderDaysBefore: number
  dailyCheckInReminder: boolean
  symptomLogReminder: boolean
}

export interface AppSettings {
  theme: ThemePreference
  notifications: NotificationPreferences
  bookmarkedArticleIds: string[]
  updatedAt: string
}

export type CyclePhase = 'Menstrual' | 'Follicular' | 'Ovulatory Window (Est.)' | 'Luteal' | 'Unknown'

export interface EducationArticle {
  id: string
  slug: string
  title: string
  category:
    | 'Cycle Science'
    | 'PMS & Symptoms'
    | 'Conditions'
    | 'Hygiene & Care'
    | 'Irregularity'
  readTimeMinutes: number
  summary: string
  keyTakeaways: string[]
  sections: Array<{
    heading: string
    body: string[]
  }>
  medicalNote: string
}
