const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
const NATIVE_SESSION_KEY = 'bloom:native:session_token'

function isNativeCapacitor(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
  )
}

export function setNativeSessionToken(token: string | null): void {
  if (!isNativeCapacitor()) return
  try {
    if (token) {
      window.localStorage.setItem(NATIVE_SESSION_KEY, token)
    } else {
      window.localStorage.removeItem(NATIVE_SESSION_KEY)
    }
  } catch {
    // ignore
  }
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (isNativeCapacitor() && !headers.has('Authorization')) {
    try {
      const token = window.localStorage.getItem(NATIVE_SESSION_KEY)
      if (token) {
        headers.set('Authorization', `Bearer ${token}`)
      }
    } catch {
      // ignore
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const errBody = (await response.json()) as { error?: string }
      if (errBody?.error) message = errBody.error
    } catch {
      // ignore non-JSON error bodies
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}
