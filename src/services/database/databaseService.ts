import { storageService } from '@/services/storage/storageService'
import { STORAGE_KEYS } from '@/services/storage/storageKeys'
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
import type { DatabaseAdapter } from './databaseAdapter'

/**
 * Local-first implementation of DatabaseAdapter backed by browser localStorage.
 *
 * TODO(backend): When migrating to a real backend:
 * 1. Replace synchronous localStorage reads/writes with async API client calls.
 * 2. Add authentication headers / session handling in an HTTP client layer.
 * 3. Keep localStorage as an offline cache or optimistic layer if desired.
 */
class LocalStorageDatabaseAdapter implements DatabaseAdapter {
  getProfile(): UserProfile | null {
    return storageService.getItem<UserProfile | null>(STORAGE_KEYS.profile, null)
  }

  saveProfile(profile: UserProfile): UserProfile {
    // TODO(backend): PUT /api/v1/profile
    storageService.setItem(STORAGE_KEYS.profile, profile)
    return profile
  }

  getPeriodRecords(): PeriodRecord[] {
    return storageService.getItem<PeriodRecord[]>(STORAGE_KEYS.cycles, [])
  }

  savePeriodRecord(record: PeriodRecord): PeriodRecord {
    // TODO(backend): POST /api/v1/cycles or PATCH /api/v1/cycles/:id
    const current = this.getPeriodRecords()
    const index = current.findIndex((item) => item.id === record.id)
    const next =
      index >= 0
        ? current.map((item) => (item.id === record.id ? record : item))
        : [...current, record]
    storageService.setItem(STORAGE_KEYS.cycles, next)
    return record
  }

  deletePeriodRecord(id: string): void {
    // TODO(backend): DELETE /api/v1/cycles/:id
    const next = this.getPeriodRecords().filter((item) => item.id !== id)
    storageService.setItem(STORAGE_KEYS.cycles, next)
  }

  getSymptomRecords(): SymptomRecord[] {
    return storageService.getItem<SymptomRecord[]>(STORAGE_KEYS.symptoms, [])
  }

  saveSymptomRecord(record: SymptomRecord): SymptomRecord {
    // TODO(backend): POST /api/v1/symptoms or PATCH /api/v1/symptoms/:id
    const current = this.getSymptomRecords()
    const index = current.findIndex((item) => item.id === record.id)
    const next =
      index >= 0
        ? current.map((item) => (item.id === record.id ? record : item))
        : [...current, record]
    storageService.setItem(STORAGE_KEYS.symptoms, next)
    return record
  }

  deleteSymptomRecord(id: string): void {
    // TODO(backend): DELETE /api/v1/symptoms/:id
    const next = this.getSymptomRecords().filter((item) => item.id !== id)
    storageService.setItem(STORAGE_KEYS.symptoms, next)
  }

  getCheckIns(): DailyCheckIn[] {
    return storageService.getItem<DailyCheckIn[]>(STORAGE_KEYS.checkins, [])
  }

  saveCheckIn(checkIn: DailyCheckIn): DailyCheckIn {
    // TODO(backend): PUT /api/v1/checkins/:date
    const current = this.getCheckIns()
    const index = current.findIndex((item) => item.date === checkIn.date || item.id === checkIn.id)
    const next =
      index >= 0
        ? current.map((item, idx) => (idx === index ? checkIn : item))
        : [...current, checkIn]
    storageService.setItem(STORAGE_KEYS.checkins, next)
    return checkIn
  }

  getJournalEntries(): JournalEntry[] {
    return storageService.getItem<JournalEntry[]>(STORAGE_KEYS.journal, [])
  }

  saveJournalEntry(entry: JournalEntry): JournalEntry {
    // TODO(backend): POST /api/v1/journal or PATCH /api/v1/journal/:id
    const current = this.getJournalEntries()
    const index = current.findIndex((item) => item.id === entry.id)
    const next =
      index >= 0
        ? current.map((item) => (item.id === entry.id ? entry : item))
        : [...current, entry]
    storageService.setItem(STORAGE_KEYS.journal, next)
    return entry
  }

  deleteJournalEntry(id: string): void {
    // TODO(backend): DELETE /api/v1/journal/:id
    const next = this.getJournalEntries().filter((item) => item.id !== id)
    storageService.setItem(STORAGE_KEYS.journal, next)
  }

  getCommunityPosts(): CommunityPost[] {
    return storageService.getItem<CommunityPost[]>(STORAGE_KEYS.community, [])
  }

  saveCommunityPost(post: CommunityPost): CommunityPost {
    // TODO(backend): POST /api/v1/community/posts or PATCH /api/v1/community/posts/:id
    const current = this.getCommunityPosts()
    const index = current.findIndex((item) => item.id === post.id)
    const next =
      index >= 0
        ? current.map((item) => (item.id === post.id ? post : item))
        : [post, ...current]
    storageService.setItem(STORAGE_KEYS.community, next)
    return post
  }

  deleteCommunityPost(id: string): void {
    // TODO(backend): DELETE /api/v1/community/posts/:id
    const next = this.getCommunityPosts().filter((item) => item.id !== id)
    storageService.setItem(STORAGE_KEYS.community, next)
  }

  addCommunityComment(postId: string, comment: CommunityComment): CommunityPost | null {
    // TODO(backend): POST /api/v1/community/posts/:id/comments
    const current = this.getCommunityPosts()
    let updatedPost: CommunityPost | null = null
    const next = current.map((post) => {
      if (post.id !== postId) return post
      updatedPost = {
        ...post,
        comments: [...post.comments, comment],
      }
      return updatedPost
    })
    storageService.setItem(STORAGE_KEYS.community, next)
    return updatedPost
  }

  getSettings(): AppSettings | null {
    return storageService.getItem<AppSettings | null>(STORAGE_KEYS.settings, null)
  }

  saveSettings(settings: AppSettings): AppSettings {
    // TODO(backend): PUT /api/v1/settings
    storageService.setItem(STORAGE_KEYS.settings, settings)
    return settings
  }
}

export const databaseService: DatabaseAdapter = new LocalStorageDatabaseAdapter()
