import { zodResolver } from '@hookform/resolvers/zod'
import { Download, LogOut, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { FieldLabel, Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'
import type { CycleRegularity, ThemePreference, TrackingGoal } from '@/types/bloom'
import { cn } from '@/utils/cn'
import { createId, TRACKING_GOAL_OPTIONS } from '@/utils/constants'
import { toIsoDate } from '@/utils/cycleCalculations'
import { requestNotificationPermissionIfSupported } from '@/services/reminders/reminderService'

const profileSchema = z.object({
  preferredName: z.string().min(1, 'Please enter a preferred name').max(40),
  lastPeriodStartDate: z.string().optional(),
  averageCycleLength: z.number().min(15).max(90),
  averagePeriodDuration: z.number().min(1).max(15),
  cycleRegularity: z.enum(['regular', 'somewhat-irregular', 'irregular', 'unsure']),
})

type ProfileFormValues = z.infer<typeof profileSchema>

export function ProfileSettingsPage() {
  const {
    profile,
    settings,
    saveProfile,
    saveSettings,
    exportAllData,
    logout,
    deleteAccount,
    loadDemoData,
  } = useBloomStore()
  const { toast } = useToast()

  const [resetDialogOpen, setResetDialogOpen] = useState(false)
  const [goals, setGoals] = useState<TrackingGoal[]>(profile?.trackingGoals ?? [])

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
      preferredName: profile?.preferredName ?? 'Friend',
      lastPeriodStartDate: profile?.lastPeriodStartDate ?? '',
      averageCycleLength: profile?.averageCycleLength ?? 29,
      averagePeriodDuration: profile?.averagePeriodDuration ?? 5,
      cycleRegularity: profile?.cycleRegularity ?? 'regular',
    },
  })

  const onSaveProfile = (values: ProfileFormValues) => {
    const now = new Date().toISOString()
    saveProfile({
      id: profile?.id ?? createId('user'),
      preferredName: values.preferredName.trim(),
      lastPeriodStartDate: values.lastPeriodStartDate?.trim() || undefined,
      averageCycleLength: values.averageCycleLength,
      averagePeriodDuration: values.averagePeriodDuration,
      cycleRegularity: values.cycleRegularity as CycleRegularity,
      trackingGoals: goals,
      onboardingCompleted: true,
      createdAt: profile?.createdAt ?? now,
      updatedAt: now,
    })
    toast({
      title: 'Profile & cycle preferences saved',
      description: 'Updated locally in your browser.',
    })
  }

  const toggleGoal = (goal: TrackingGoal) => {
    setGoals((prev) =>
      prev.includes(goal) ? prev.filter((item) => item !== goal) : [...prev, goal],
    )
  }

  const handleThemeChange = (theme: ThemePreference) => {
    saveSettings({
      ...settings,
      theme,
      updatedAt: new Date().toISOString(),
    })
    toast({ title: 'Theme preference updated' })
  }

  const handleNotificationToggle = (
    key: 'periodReminder' | 'dailyCheckInReminder' | 'symptomLogReminder',
  ) => {
    const enabling = !settings.notifications[key]
    saveSettings({
      ...settings,
      notifications: {
        ...settings.notifications,
        [key]: enabling,
      },
      updatedAt: new Date().toISOString(),
    })
    if (enabling) {
      void requestNotificationPermissionIfSupported()
    }
    toast({ title: 'Reminder preference saved' })
  }

  const handleExport = async () => {
    try {
      const payload = await exportAllData()
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `bloom-backup-${toIsoDate(new Date())}.json`
      link.click()
      URL.revokeObjectURL(url)
      toast({
        title: 'Data exported',
        description: 'Saved as a JSON backup from your Bloom database.',
      })
    } catch (err) {
      toast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export data',
        variant: 'error',
      })
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl text-ink sm:text-4xl">Profile &amp; Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Manage your cycle preferences, theme, reminders, and cloud backups.
        </p>
      </div>

      {/* Personal Profile & Cycle Preferences */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Personal &amp; Cycle Preferences</CardTitle>
            <CardDescription>
              Used as your baseline when fewer than two completed cycles are logged.
            </CardDescription>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit(onSaveProfile)} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="profName">Preferred Name</FieldLabel>
              <Input id="profName" {...register('preferredName')} />
              {errors.preferredName && (
                <p className="mt-1 text-xs text-accent">{errors.preferredName.message}</p>
              )}
            </div>
            <div>
              <FieldLabel htmlFor="profLastPeriod" optional>
                Last Period Start Date
              </FieldLabel>
              <Input id="profLastPeriod" type="date" {...register('lastPeriodStartDate')} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="profCycleLen">Avg. Cycle Length (days)</FieldLabel>
              <Input id="profCycleLen" type="number" min={15} max={90} {...register('averageCycleLength', { valueAsNumber: true })} />
            </div>
            <div>
              <FieldLabel htmlFor="profPeriodDur">Avg. Period Duration</FieldLabel>
              <Input id="profPeriodDur" type="number" min={1} max={15} {...register('averagePeriodDuration', { valueAsNumber: true })} />
            </div>
            <div>
              <FieldLabel htmlFor="profReg">Cycle Regularity</FieldLabel>
              <Select id="profReg" {...register('cycleRegularity')}>
                <option value="regular">Mostly regular</option>
                <option value="somewhat-irregular">Somewhat irregular</option>
                <option value="irregular">Irregular</option>
                <option value="unsure">Not sure yet</option>
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel>Tracking Goals</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {TRACKING_GOAL_OPTIONS.map((goal) => {
                const active = goals.includes(goal.value)
                return (
                  <button
                    key={goal.value}
                    type="button"
                    onClick={() => toggleGoal(goal.value)}
                    className={cn(
                      'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-accent bg-blush text-accent'
                        : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
                    )}
                  >
                    {goal.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit">Save Profile &amp; Cycle Preferences</Button>
          </div>
        </form>
      </Card>

      {/* Theme & Notification Preferences */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Theme Preferences</CardTitle>
              <CardDescription>Choose a warm editorial surface tone.</CardDescription>
            </div>
          </CardHeader>
          <div className="space-y-2.5">
            {(
              [
                {
                  id: 'warm-editorial',
                  name: 'Warm Editorial (Default)',
                  desc: 'Cream canvas (#F7F1E9) with soft blush and rose accents.',
                },
                {
                  id: 'rose-warmth',
                  name: 'Rose Linen',
                  desc: 'Subtle blush-tinted background warmth.',
                },
                {
                  id: 'high-contrast',
                  name: 'High Contrast Editorial',
                  desc: 'Crisper borders and deeper ink text for readability.',
                },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => handleThemeChange(option.id)}
                className={cn(
                  'w-full rounded-xl border p-3.5 text-left transition-colors',
                  settings.theme === option.id
                    ? 'border-accent bg-blush/40'
                    : 'border-[var(--bloom-border)] bg-raised hover:bg-canvas',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">{option.name}</span>
                  {settings.theme === option.id && <Badge tone="accent">Active</Badge>}
                </div>
                <p className="mt-1 text-xs text-ink-muted">{option.desc}</p>
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                UI-level MVP preferences saved locally (no push server).
              </CardDescription>
            </div>
            <Badge tone="neutral">UI Preview</Badge>
          </CardHeader>

          <div className="space-y-4">
            {[
              {
                key: 'periodReminder' as const,
                title: 'Upcoming period reminder',
                desc: `Show reminder ${settings.notifications.periodReminderDaysBefore} days before predicted start.`,
              },
              {
                key: 'dailyCheckInReminder' as const,
                title: 'Daily mood & energy check-in',
                desc: 'Gentle prompt to log daily mood and energy.',
              },
              {
                key: 'symptomLogReminder' as const,
                title: 'Symptom logging reminder',
                desc: 'Evening reminder to record any physical or emotional symptoms.',
              },
            ].map((item) => {
              const enabled = settings.notifications[item.key]
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[var(--bloom-border)] bg-raised p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                    <p className="text-xs text-ink-muted">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => handleNotificationToggle(item.key)}
                    className={cn(
                      'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                      enabled ? 'bg-accent' : 'bg-[var(--bloom-border-strong)]',
                    )}
                  >
                    <span
                      className={cn(
                        'block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform',
                        enabled ? 'translate-x-5.5' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      {/* Account & Data Management */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Account &amp; Data Management</CardTitle>
            <CardDescription>
              Export a JSON backup of your Bloom records, load sample data, or delete your account.
            </CardDescription>
          </div>
        </CardHeader>

        <div className="mb-5 flex items-start gap-3 rounded-xl border border-[var(--bloom-border)] bg-canvas/75 p-4 text-xs leading-relaxed text-ink-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p>
            <strong className="text-ink">Privacy &amp; Ownership:</strong> Your cycle, symptom,
            check-in, and journal records are stored privately under your account in Supabase and
            cached locally for offline use. You can export or permanently delete your account at any
            time.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => void handleExport()}>
            <Download className="h-4 w-4" />
            Export My Data (JSON)
          </Button>

          <Button
            variant="secondary"
            onClick={() => {
              void loadDemoData().then(() =>
                toast({
                  title: 'Sample demo data loaded',
                  description: 'Added sample cycles, symptoms, and journal entries to your account.',
                }),
              )
            }}
          >
            <Sparkles className="h-4 w-4" />
            Load Demo Data
          </Button>

          <Button variant="outline" onClick={() => void logout()}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>

          <Button variant="danger" onClick={() => setResetDialogOpen(true)}>
            <Trash2 className="h-4 w-4" />
            Delete Account &amp; All Data
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
        onConfirm={() => {
          void deleteAccount().then(() =>
            toast({
              title: 'Account deleted',
              description: 'Your account and all private health records have been removed.',
            }),
          )
        }}
        title="Delete Account & All Data?"
        description="This permanently deletes your account, profile, cycles, symptoms, check-ins, and journal entries from the database. Export a backup first if you want to keep your records."
        confirmLabel="Delete Account"
      />
    </div>
  )
}
