export const STORAGE_KEYS = {
  profile: 'bloom:v1:profile',
  cycles: 'bloom:v1:cycles',
  symptoms: 'bloom:v1:symptoms',
  checkins: 'bloom:v1:checkins',
  journal: 'bloom:v1:journal',
  community: 'bloom:v1:community',
  settings: 'bloom:v1:settings',
} as const

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS]

export const ALL_STORAGE_KEYS: StorageKey[] = Object.values(STORAGE_KEYS)

export const SESSION_KEYS = {
  privacyBannerDismissed: 'bloom:session:privacy-banner-dismissed',
  activeCycleFilter: 'bloom:session:cycle-filter',
  lastVisitedRoute: 'bloom:session:last-route',
} as const
