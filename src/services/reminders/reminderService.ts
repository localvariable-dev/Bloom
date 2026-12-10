import type { AppSettings, DailyCheckIn, SymptomRecord } from '@/types/bloom'
import type { ComputedCycleSummary } from '@/utils/cycleCalculations'
import { toIsoDate } from '@/utils/cycleCalculations'
import { apiRequest } from '@/services/api/apiClient'

export type ReminderId = 'period' | 'checkin' | 'symptom'

export interface ActiveReminder {
  id: ReminderId
  title: string
  description: string
  to: string
  ctaLabel: string
}

const dismissedKey = (dateStr: string) => `bloom:v2:dismissed_reminders:${dateStr}`
const notifiedKey = (dateStr: string) => `bloom:v2:notified_reminders:${dateStr}`

function readStringSet(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed) : new Set()
  } catch {
    return new Set()
  }
}

function writeStringSet(key: string, set: Set<string>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)))
  } catch {
    // ignore storage errors
  }
}

export function dismissReminderForToday(id: ReminderId): void {
  const key = dismissedKey(toIsoDate(new Date()))
  const current = readStringSet(key)
  current.add(id)
  writeStringSet(key, current)
}

export function computeActiveReminders(params: {
  settings: AppSettings
  cycleSummary: ComputedCycleSummary
  checkins: DailyCheckIn[]
  symptoms: SymptomRecord[]
}): ActiveReminder[] {
  const { settings, cycleSummary, checkins, symptoms } = params
  const today = toIsoDate(new Date())
  const dismissed = readStringSet(dismissedKey(today))
  const reminders: ActiveReminder[] = []

  // 1. Upcoming period reminder
  if (
    settings.notifications.periodReminder &&
    !dismissed.has('period') &&
    cycleSummary.daysRemaining !== null &&
    cycleSummary.daysRemaining >= 0 &&
    cycleSummary.daysRemaining <= settings.notifications.periodReminderDaysBefore
  ) {
    const days = cycleSummary.daysRemaining
    reminders.push({
      id: 'period',
      title: 'Upcoming period reminder',
      description:
        days === 0
          ? 'Your next period is predicted to start today.'
          : `Your next period is predicted in ${days} ${days === 1 ? 'day' : 'days'}.`,
      to: '/cycle',
      ctaLabel: 'Open Cycle Tracker',
    })
  }

  // 2. Daily check-in reminder
  const hasCheckinToday = checkins.some((c) => c.date === today)
  if (settings.notifications.dailyCheckInReminder && !dismissed.has('checkin') && !hasCheckinToday) {
    reminders.push({
      id: 'checkin',
      title: 'Daily check-in',
      description: "You haven't logged today's mood & energy yet.",
      to: '/',
      ctaLabel: 'Check in',
    })
  }

  // 3. Evening symptom logging reminder (after 18:00 local time)
  const hasSymptomToday = symptoms.some((s) => s.date === today)
  const isEvening = new Date().getHours() >= 18
  if (
    settings.notifications.symptomLogReminder &&
    !dismissed.has('symptom') &&
    isEvening &&
    !hasSymptomToday
  ) {
    reminders.push({
      id: 'symptom',
      title: 'Evening symptom check',
      description: 'Record any physical or emotional symptoms from today.',
      to: '/symptoms',
      ctaLabel: 'Log symptoms',
    })
  }

  return reminders
}

export async function requestNotificationPermissionIfSupported(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  let permission = Notification.permission
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission()
    } catch {
      return 'unsupported'
    }
  }
  if (permission === 'granted') {
    void syncPushSubscriptionIfGranted()
  }
  return permission
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function syncPushSubscriptionIfGranted(): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return
  }
  if (Notification.permission !== 'granted') return

  try {
    const { publicKey } = await apiRequest<{ publicKey: string | null }>(
      '/api/notifications/vapid-public-key',
    )
    if (!publicKey) return

    const registration = await navigator.serviceWorker.ready
    let subscription = await registration.pushManager.getSubscription()
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      })
    }

    const json = subscription.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return

    await apiRequest('/api/notifications/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      }),
    })
  } catch {
    // Ignore if user is unauthenticated, offline, or WebView lacks PushManager
  }
}

export function notifyOncePerDay(reminder: ActiveReminder): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission !== 'granted') return

  const key = notifiedKey(toIsoDate(new Date()))
  const notified = readStringSet(key)
  if (notified.has(reminder.id)) return

  try {
    new Notification(`BLOOM — ${reminder.title}`, {
      body: reminder.description,
      icon: '/favicon.svg',
      tag: `bloom-${reminder.id}`,
    })
    notified.add(reminder.id)
    writeStringSet(key, notified)
  } catch {
    // Some Android WebViews expose Notification without constructor support
  }
}
