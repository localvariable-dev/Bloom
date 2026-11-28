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

/**
 * DatabaseAdapter defines the persistence contract for BLOOM.
 *
 * Currently implemented by `localStorageDatabaseAdapter` in `databaseService.ts`.
 * TODO(backend): Implement an `ApiDatabaseAdapter` (e.g. REST/GraphQL/Supabase/Postgres)
 * that communicates with authenticated backend endpoints without changing UI components.
 */
export interface DatabaseAdapter {
  // User profile
  getProfile(): UserProfile | null
  saveProfile(profile: UserProfile): UserProfile

  // Cycle & period records
  getPeriodRecords(): PeriodRecord[]
  savePeriodRecord(record: PeriodRecord): PeriodRecord
  deletePeriodRecord(id: string): void

  // Symptom records
  getSymptomRecords(): SymptomRecord[]
  saveSymptomRecord(record: SymptomRecord): SymptomRecord
  deleteSymptomRecord(id: string): void

  // Daily check-ins (mood & energy)
  getCheckIns(): DailyCheckIn[]
  saveCheckIn(checkIn: DailyCheckIn): DailyCheckIn

  // Journal records
  getJournalEntries(): JournalEntry[]
  saveJournalEntry(entry: JournalEntry): JournalEntry
  deleteJournalEntry(id: string): void

  // Community posts & comments (currently local demo mode)
  getCommunityPosts(): CommunityPost[]
  saveCommunityPost(post: CommunityPost): CommunityPost
  deleteCommunityPost(id: string): void
  addCommunityComment(postId: string, comment: CommunityComment): CommunityPost | null

  // App settings
  getSettings(): AppSettings | null
  saveSettings(settings: AppSettings): AppSettings
}
