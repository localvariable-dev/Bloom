/**
 * Low-level browser storage adapter.
 * Isolates direct window.localStorage and window.sessionStorage calls
 * with safe fallbacks for SSR/restricted environments or corrupted JSON.
 */

export const localStorageAdapter = {
  readRaw(key: string): string | null {
    try {
      return window.localStorage.getItem(key)
    } catch {
      return null
    }
  },

  writeRaw(key: string, value: string): boolean {
    try {
      window.localStorage.setItem(key, value)
      return true
    } catch {
      return false
    }
  },

  deleteRaw(key: string): void {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  },
}

export const sessionStorageAdapter = {
  getItem<T>(key: string, fallback: T): T {
    try {
      const raw = window.sessionStorage.getItem(key)
      if (raw === null) return fallback
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  },

  setItem<T>(key: string, value: T): void {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Ignore sessionStorage errors
    }
  },

  removeItem(key: string): void {
    try {
      window.sessionStorage.removeItem(key)
    } catch {
      // Ignore sessionStorage errors
    }
  },
}
