import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  BatteryCharging,
  CalendarHeart,
  Droplets,
  NotebookPen,
  Plus,
  Smile,
  Sparkles,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'
import type { MoodOption, SymptomType } from '@/types/bloom'
import { cn } from '@/utils/cn'
import { createId, MOOD_OPTIONS, QUICK_SYMPTOMS } from '@/utils/constants'
import { formatDisplayDate, toIsoDate } from '@/utils/cycleCalculations'

export function DashboardPage() {
  const {
    profile,
    cycles,
    symptoms,
    checkins,
    journal,
    cycleSummary,
    saveCheckIn,
    saveSymptomRecord,
    loadDemoData,
  } = useBloomStore()
  const { toast } = useToast()
  const navigate = useNavigate()

  const todayIso = toIsoDate(new Date())
  const todayCheckIn = useMemo(
    () => checkins.find((c) => c.date === todayIso) ?? null,
    [checkins, todayIso],
  )

  const [selectedMood, setSelectedMood] = useState<MoodOption>(todayCheckIn?.mood ?? 'calm')
  const [selectedEnergy, setSelectedEnergy] = useState<1 | 2 | 3 | 4 | 5>(
    todayCheckIn?.energy ?? 3,
  )

  const handleMoodSelect = (mood: MoodOption) => {
    setSelectedMood(mood)
    const now = new Date().toISOString()
    saveCheckIn({
      id: todayCheckIn?.id ?? createId('chk'),
      date: todayIso,
      mood,
      energy: todayCheckIn?.energy ?? selectedEnergy,
      createdAt: todayCheckIn?.createdAt ?? now,
      updatedAt: now,
    })
    toast({
      title: 'Mood check-in saved',
      description: `Recorded "${MOOD_OPTIONS.find((m) => m.value === mood)?.label}" for today.`,
    })
  }

  const handleEnergySelect = (energy: 1 | 2 | 3 | 4 | 5) => {
    setSelectedEnergy(energy)
    const now = new Date().toISOString()
    saveCheckIn({
      id: todayCheckIn?.id ?? createId('chk'),
      date: todayIso,
      mood: todayCheckIn?.mood ?? selectedMood,
      energy,
      createdAt: todayCheckIn?.createdAt ?? now,
      updatedAt: now,
    })
    toast({
      title: 'Energy level saved',
      description: `Recorded energy ${energy}/5 for today.`,
    })
  }

  const handleQuickSymptom = (symptom: SymptomType) => {
    const now = new Date().toISOString()
    saveSymptomRecord({
      id: createId('sym'),
      symptom,
      severity: 2,
      date: todayIso,
      notes: 'Quick-logged from Dashboard',
      createdAt: now,
      updatedAt: now,
    })
    toast({
      title: `${symptom} logged`,
      description: 'Saved for today with mild-moderate severity (2/5). Edit anytime in Symptoms.',
    })
  }

  const recentJournal = useMemo(
    () => [...journal].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3),
    [journal],
  )

  const todaySymptoms = useMemo(
    () => symptoms.filter((s) => s.date === todayIso),
    [symptoms, todayIso],
  )

  const greetingName = profile?.preferredName || 'Friend'

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-ink-muted">
            {formatDisplayDate(todayIso, 'EEEE, MMMM d')}
          </p>
          <h1 className="mt-1 font-serif text-3xl text-ink sm:text-4xl">
            Good to see you, {greetingName}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {cycles.length === 0 && symptoms.length === 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                loadDemoData()
                toast({
                  title: 'Demo data loaded',
                  description: 'Sample cycles, symptoms, and journal entries added.',
                })
              }}
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Load Sample Data
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => navigate('/symptoms')}>
            <Plus className="h-4 w-4" />
            Log Symptom
          </Button>
          <Button size="sm" onClick={() => navigate('/cycle')}>
            <Droplets className="h-4 w-4" />
            Log Period
          </Button>
        </div>
      </div>

      {/* Cycle Overview Hero Card */}
      <Card className="overflow-hidden bg-gradient-to-br from-card via-card to-blush/35 p-6 sm:p-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blush">{cycleSummary.currentPhase}</Badge>
              {cycleSummary.isUsingRecordedAverage ? (
                <Badge tone="sage">
                  Based on your {cycleSummary.effectiveCycleLength}-day average
                </Badge>
              ) : (
                <Badge tone="neutral">
                  Using {cycleSummary.effectiveCycleLength}-day preference
                </Badge>
              )}
            </div>

            {cycleSummary.currentCycleDay !== null ? (
              <>
                <div className="flex items-baseline gap-3">
                  <span className="font-serif text-5xl text-ink sm:text-6xl">
                    Day {cycleSummary.currentCycleDay}
                  </span>
                  <span className="text-sm text-ink-muted">
                    of ~{cycleSummary.effectiveCycleLength} days
                  </span>
                </div>
                <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
                  {cycleSummary.phaseDescription}
                </p>
              </>
            ) : (
              <>
                <h2 className="font-serif text-3xl text-ink">No cycle start logged yet</h2>
                <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
                  {cycleSummary.phaseDescription}
                </p>
                <Button size="sm" onClick={() => navigate('/cycle')}>
                  Add Last Period Start
                </Button>
              </>
            )}

            {/* Cycle Progress Bar */}
            {cycleSummary.currentCycleDay !== null && (
              <div className="pt-2">
                <div className="mb-2 flex items-center justify-between text-xs text-ink-muted">
                  <span>Cycle progress</span>
                  <span>{cycleSummary.cycleProgressPercent}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-500"
                    style={{ width: `${cycleSummary.cycleProgressPercent}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-ink-muted">
                  <span>Menstrual</span>
                  <span>Follicular</span>
                  <span>Est. Ovulation</span>
                  <span>Luteal</span>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
            <div className="rounded-2xl border border-[var(--bloom-border)] bg-raised p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Next Predicted Period
                </span>
                <CalendarHeart className="h-4 w-4 text-accent" />
              </div>
              <p className="mt-2 font-serif text-2xl text-ink">
                {cycleSummary.nextPredictedPeriodStart
                  ? formatDisplayDate(cycleSummary.nextPredictedPeriodStart, 'MMM d, yyyy')
                  : 'Not yet predicted'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {cycleSummary.daysRemaining !== null
                  ? cycleSummary.daysRemaining > 0
                    ? `${cycleSummary.daysRemaining} day${cycleSummary.daysRemaining === 1 ? '' : 's'} remaining (estimate)`
                    : cycleSummary.daysRemaining === 0
                      ? 'Predicted to start today (estimate)'
                      : `${Math.abs(cycleSummary.daysRemaining)} day${Math.abs(cycleSummary.daysRemaining) === 1 ? '' : 's'} past estimate`
                  : 'Log a period start date to see predictions'}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--bloom-border)] bg-raised p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Cycle &amp; Period Summary
                </span>
                <Link
                  to="/cycle"
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  Open Calendar
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="mt-2 flex items-baseline gap-6">
                <div>
                  <span className="font-serif text-2xl text-ink">
                    {cycleSummary.effectiveCycleLength}d
                  </span>
                  <span className="ml-1.5 text-xs text-ink-muted">avg cycle</span>
                </div>
                <div>
                  <span className="font-serif text-2xl text-ink">
                    {cycleSummary.effectivePeriodDuration}d
                  </span>
                  <span className="ml-1.5 text-xs text-ink-muted">avg period</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Daily Check-in: Mood & Energy */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Smile className="h-5 w-5 text-accent" />
                Daily Mood Check-in
              </CardTitle>
              <CardDescription>
                {todayCheckIn
                  ? `Today's mood is saved as ${MOOD_OPTIONS.find((m) => m.value === todayCheckIn.mood)?.label}.`
                  : 'How are you feeling today? Tap to save immediately.'}
              </CardDescription>
            </div>
            {todayCheckIn && <Badge tone="sage">Saved today</Badge>}
          </CardHeader>
          <div className="flex flex-wrap gap-2">
            {MOOD_OPTIONS.map((mood) => {
              const active = (todayCheckIn?.mood ?? selectedMood) === mood.value && todayCheckIn
              return (
                <button
                  key={mood.value}
                  type="button"
                  onClick={() => handleMoodSelect(mood.value)}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all',
                    active
                      ? 'border-accent bg-accent text-white'
                      : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
                  )}
                >
                  {mood.label}
                </button>
              )
            })}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <BatteryCharging className="h-5 w-5 text-accent" />
                Energy Tracking
              </CardTitle>
              <CardDescription>
                Rate your physical &amp; mental energy today (1 = depleted, 5 = vibrant).
              </CardDescription>
            </div>
            {todayCheckIn && <Badge tone="lavender">{todayCheckIn.energy} / 5</Badge>}
          </CardHeader>
          <div className="grid grid-cols-5 gap-2">
            {([1, 2, 3, 4, 5] as const).map((level) => {
              const active = todayCheckIn?.energy === level
              const labels = ['Low', 'Gentle', 'Steady', 'Good', 'High']
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => handleEnergySelect(level)}
                  className={cn(
                    'flex flex-col items-center rounded-xl border py-3 transition-colors',
                    active
                      ? 'border-accent bg-blush/70 text-accent'
                      : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
                  )}
                >
                  <span className="font-serif text-xl">{level}</span>
                  <span className="mt-0.5 text-[11px] text-ink-muted">{labels[level - 1]}</span>
                </button>
              )
            })}
          </div>
        </Card>
      </div>

      {/* Symptom Shortcuts & Recent Journal Entries */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-accent" />
                Symptom Shortcuts
              </CardTitle>
              <CardDescription>
                Quick-log a symptom for today, or open the full tracker for severity &amp; notes.
              </CardDescription>
            </div>
            <Link
              to="/symptoms"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Full Tracker
              <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>

          <div className="flex flex-wrap gap-2">
            {QUICK_SYMPTOMS.map((sym) => {
              const loggedToday = todaySymptoms.some((s) => s.symptom === sym)
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleQuickSymptom(sym)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors',
                    loggedToday
                      ? 'border-accent/50 bg-blush/50 text-accent'
                      : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
                  )}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {sym}
                  {loggedToday && <span className="text-[10px] opacity-80">✓</span>}
                </button>
              )
            })}
          </div>

          <div className="mt-4 border-t border-[var(--bloom-border)] pt-3 text-xs text-ink-muted">
            {todaySymptoms.length > 0 ? (
              <span>
                Logged today:{' '}
                <strong className="font-medium text-ink">
                  {todaySymptoms.map((s) => `${s.symptom} (${s.severity}/5)`).join(', ')}
                </strong>
              </span>
            ) : (
              <span>No symptoms logged yet today.</span>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <NotebookPen className="h-5 w-5 text-accent" />
                Recent Journal Entries
              </CardTitle>
              <CardDescription>Private reflections saved locally on your device.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/journal')}>
              <Plus className="h-3.5 w-3.5" />
              New Entry
            </Button>
          </CardHeader>

          {recentJournal.length === 0 ? (
            <EmptyState
              title="Your journal is waiting"
              description="Capture how your body, sleep, or emotions feel today."
              action={
                <Button size="sm" onClick={() => navigate('/journal')}>
                  Write First Entry
                </Button>
              }
              className="py-8"
            />
          ) : (
            <div className="space-y-3">
              {recentJournal.map((entry) => (
                <Link
                  key={entry.id}
                  to="/journal"
                  className="block rounded-xl border border-[var(--bloom-border)] bg-raised p-3.5 transition-colors hover:border-[var(--bloom-border-strong)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-medium text-ink">{entry.title}</h3>
                    <span className="text-xs text-ink-muted">
                      {formatDisplayDate(entry.date, 'MMM d')}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                    {entry.content}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
