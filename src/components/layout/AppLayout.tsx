import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  CalendarHeart,
  Flower2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  NotebookPen,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useBloomStore } from '@/hooks/useBloomStore'
import {
  computeActiveReminders,
  dismissReminderForToday,
  notifyOncePerDay,
  syncPushSubscriptionIfGranted,
  type ReminderId,
} from '@/services/reminders/reminderService'
import { sessionStorageAdapter } from '@/services/storage/localStorageAdapter'
import { SESSION_KEYS } from '@/services/storage/storageKeys'
import { cn } from '@/utils/cn'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/cycle', label: 'Cycle Tracker', icon: CalendarHeart },
  { to: '/symptoms', label: 'Symptoms', icon: Activity },
  { to: '/insights', label: 'Insights', icon: BarChart3 },
  { to: '/journal', label: 'Journal', icon: NotebookPen },
  { to: '/community', label: 'Community', icon: MessageSquareHeart },
  { to: '/learn', label: 'Learn', icon: BookOpen },
  { to: '/profile', label: 'Profile & Settings', icon: Settings },
]

export function AppLayout() {
  const {
    authUser,
    profile,
    logout,
    isOnline,
    pendingSyncCount,
    settings,
    cycleSummary,
    checkins,
    symptoms,
  } = useBloomStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [dismissedTick, setDismissedTick] = useState(0)
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() =>
    sessionStorageAdapter.getItem(SESSION_KEYS.privacyBannerDismissed, false),
  )

  const activeReminders = useMemo(
    () =>
      computeActiveReminders({
        settings,
        cycleSummary,
        checkins,
        symptoms,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings, cycleSummary, checkins, symptoms, dismissedTick],
  )

  const topReminder = activeReminders[0] ?? null

  useEffect(() => {
    void syncPushSubscriptionIfGranted()
  }, [])

  useEffect(() => {
    if (topReminder) {
      notifyOncePerDay(topReminder)
    }
  }, [topReminder])

  const handleDismissReminder = (id: ReminderId) => {
    dismissReminderForToday(id)
    setDismissedTick((t) => t + 1)
  }

  const dismissBanner = () => {
    setBannerDismissed(true)
    sessionStorageAdapter.setItem(SESSION_KEYS.privacyBannerDismissed, true)
  }

  return (
    <div className="flex min-h-dvh bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--bloom-border)] bg-card px-4 py-6 lg:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blush text-accent">
            <Flower2 className="h-5 w-5" />
          </div>
          <div>
            <span className="font-serif text-2xl tracking-tight text-ink">BLOOM</span>
            <p className="text-[11px] uppercase tracking-widest text-ink-muted">Local Wellness</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-blush/80 text-accent'
                      : 'text-ink-muted hover:bg-canvas hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="mt-6 rounded-2xl border border-[var(--bloom-border)] bg-canvas/70 p-3.5 text-xs text-ink-muted">
          <div className="flex items-center gap-2 font-medium text-ink">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <span>Private &amp; Encrypted</span>
          </div>
          <p className="mt-1.5 leading-relaxed">
            Secured with HTTP-only session cookies, synced to your Bloom database, and cached
            locally when offline.
          </p>
          {authUser && (
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--bloom-border)] pt-2.5 text-[11px]">
              <span className="truncate font-medium text-ink">
                {profile?.preferredName || authUser.email}
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                <LogOut className="h-3 w-3" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#292321]/30 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="flex h-dvh w-72 flex-col overflow-y-auto overscroll-contain bg-card px-4 py-6 shadow-[var(--bloom-shadow-md)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between px-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blush text-accent">
                  <Flower2 className="h-5 w-5" />
                </div>
                <span className="font-serif text-2xl text-ink">BLOOM</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-xl p-1.5 text-ink-muted hover:bg-canvas"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-blush/80 text-accent'
                          : 'text-ink-muted hover:bg-canvas hover:text-ink',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
            {authUser && (
              <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--bloom-border)] pt-4 text-xs">
                <span className="truncate font-medium text-ink">
                  {profile?.preferredName || authUser.email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false)
                    void logout()
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 font-medium text-accent hover:bg-canvas"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--bloom-border)] bg-card/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm lg:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blush text-accent">
              <Flower2 className="h-4 w-4" />
            </div>
            <span className="font-serif text-xl text-ink">BLOOM</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-xl border border-[var(--bloom-border)] bg-raised p-2 text-ink"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {/* Offline / Pending Sync Banner */}
        {(!isOnline || pendingSyncCount > 0) && (
          <div className="border-b border-[var(--bloom-border)] bg-lavender/40 px-4 py-2 text-xs text-ink sm:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <p className="leading-snug">
                {!isOnline ? (
                  <>
                    <span className="font-medium">Offline Mode:</span> You can keep logging—changes
                    are cached locally
                    {pendingSyncCount > 0
                      ? ` (${pendingSyncCount} pending sync)`
                      : ' and will sync automatically when back online'}
                    .
                  </>
                ) : (
                  <>
                    <span className="font-medium">Syncing:</span> Uploading {pendingSyncCount}{' '}
                    offline {pendingSyncCount === 1 ? 'change' : 'changes'} to cloud…
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Active Reminder Banner */}
        {topReminder && (
          <div className="border-b border-[var(--bloom-border)] bg-sage/35 px-4 py-2 text-xs text-ink sm:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Bell className="h-3.5 w-3.5 shrink-0 text-accent" />
                <p className="truncate leading-snug">
                  <span className="font-medium">{topReminder.title}:</span>{' '}
                  {topReminder.description}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <NavLink
                  to={topReminder.to}
                  className="rounded-lg bg-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-accent-hover"
                >
                  {topReminder.ctaLabel}
                </NavLink>
                <button
                  type="button"
                  onClick={() => handleDismissReminder(topReminder.id)}
                  aria-label="Dismiss reminder for today"
                  className="rounded-lg p-1 text-ink-muted hover:bg-raised/60 hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Session Cloud-Sync Notice Banner */}
        {!bannerDismissed && (
          <div className="border-b border-[var(--bloom-border)] bg-blush/45 px-4 py-2 text-xs text-ink sm:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
              <p className="leading-snug">
                <span className="font-medium">Cloud-Synced &amp; Offline-Ready:</span> Your entries
                sync securely to your Bloom account and cache locally if your internet disconnects.
              </p>
              <button
                type="button"
                onClick={dismissBanner}
                aria-label="Dismiss data sync notice"
                className="shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-raised/60 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-8 lg:py-8 lg:pb-12">
          <Outlet />
        </main>

        {/* Mobile Bottom Quick Nav */}
        <nav
          aria-label="Quick navigation"
          className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-[var(--bloom-border)] bg-card/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden"
        >
          {NAV_ITEMS.slice(0, 5).map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] min-w-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium',
                    isActive ? 'text-accent' : 'text-ink-muted',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label.split(' ')[0]}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
