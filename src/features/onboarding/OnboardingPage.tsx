import { zodResolver } from '@hookform/resolvers/zod'
import { Flower2, ShieldCheck, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FieldLabel, Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'
import type { CycleRegularity, TrackingGoal } from '@/types/bloom'
import { cn } from '@/utils/cn'
import { createId, TRACKING_GOAL_OPTIONS } from '@/utils/constants'
import { toIsoDate } from '@/utils/cycleCalculations'

const onboardingSchema = z.object({
  preferredName: z.string().max(40, 'Name must be 40 characters or fewer').optional(),
  lastPeriodStartDate: z.string().optional(),
  averageCycleLength: z.number().min(15, 'Min 15 days').max(90, 'Max 90 days'),
  averagePeriodDuration: z.number().min(1, 'Min 1 day').max(15, 'Max 15 days'),
  cycleRegularity: z.enum(['regular', 'somewhat-irregular', 'irregular', 'unsure']),
  trackingGoals: z.array(
    z.enum([
      'predict-periods',
      'understand-symptoms',
      'mood-energy',
      'cycle-awareness',
      'medical-prep',
    ]),
  ),
})

type OnboardingFormValues = z.infer<typeof onboardingSchema>

export function OnboardingPage() {
  const { saveProfile, savePeriodRecord, loadDemoData } = useBloomStore()
  const { toast } = useToast()
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      preferredName: '',
      lastPeriodStartDate: '',
      averageCycleLength: 29,
      averagePeriodDuration: 5,
      cycleRegularity: 'regular',
      trackingGoals: ['predict-periods', 'understand-symptoms'],
    },
  })

  const selectedGoals = watch('trackingGoals')

  const toggleGoal = (goal: TrackingGoal) => {
    const exists = selectedGoals.includes(goal)
    const next = exists
      ? selectedGoals.filter((item) => item !== goal)
      : [...selectedGoals, goal]
    setValue('trackingGoals', next, { shouldDirty: true })
  }

  const completeOnboarding = async (values: OnboardingFormValues) => {
    setSubmitting(true)
    try {
      const now = new Date().toISOString()
      const cleanName = values.preferredName?.trim() || 'Friend'
      const cleanDate = values.lastPeriodStartDate?.trim() || undefined

      await saveProfile({
        id: createId('user'),
        preferredName: cleanName,
        lastPeriodStartDate: cleanDate,
        averageCycleLength: values.averageCycleLength,
        averagePeriodDuration: values.averagePeriodDuration,
        cycleRegularity: values.cycleRegularity as CycleRegularity,
        trackingGoals: values.trackingGoals,
        onboardingCompleted: true,
        createdAt: now,
        updatedAt: now,
      })

      if (cleanDate) {
        await savePeriodRecord({
          id: createId('cycle'),
          startDate: cleanDate,
          flowByDate: { [cleanDate]: 'medium' },
          notes: 'Initial period start logged during onboarding',
          createdAt: now,
          updatedAt: now,
        })
      }

      toast({
        title: `Welcome to BLOOM, ${cleanName}`,
        description: 'Your preferences have been saved to your private account.',
      })
    } catch (err) {
      toast({
        title: 'Could not save onboarding',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleSkipOptional = async () => {
    setSubmitting(true)
    try {
      const now = new Date().toISOString()
      await saveProfile({
        id: createId('user'),
        preferredName: 'Friend',
        averageCycleLength: 29,
        averagePeriodDuration: 5,
        cycleRegularity: 'unsure',
        trackingGoals: ['cycle-awareness'],
        onboardingCompleted: true,
        createdAt: now,
        updatedAt: now,
      })
      toast({
        title: 'Welcome to BLOOM',
        description: 'You can update your cycle details anytime in Profile & Settings.',
      })
    } catch (err) {
      toast({
        title: 'Could not complete onboarding',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleLoadDemo = async () => {
    setSubmitting(true)
    try {
      await loadDemoData()
      toast({
        title: 'Demo data loaded',
        description: 'Sample cycles, symptoms, check-ins, and journal entries are ready.',
      })
    } catch (err) {
      toast({
        title: 'Could not load demo data',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-canvas px-4 py-10 sm:px-6 lg:py-14">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blush text-accent">
            <Flower2 className="h-6 w-6" />
          </div>
          <h1 className="font-serif text-4xl text-ink sm:text-5xl">Welcome to BLOOM</h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-ink-muted sm:text-base">
            A calm, local-first space to track your menstrual cycle, symptoms, mood, and reflections
            — stored strictly on your device.
          </p>
        </div>

        <Card className="p-6 sm:p-8">
          <form onSubmit={handleSubmit(completeOnboarding)} className="space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="preferredName" optional>
                  Preferred Name
                </FieldLabel>
                <Input
                  id="preferredName"
                  placeholder="e.g. Maya"
                  {...register('preferredName')}
                />
                {errors.preferredName && (
                  <p className="mt-1 text-xs text-accent">{errors.preferredName.message}</p>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="lastPeriodStartDate" optional>
                  Last Period Start Date
                </FieldLabel>
                <Input
                  id="lastPeriodStartDate"
                  type="date"
                  max={toIsoDate(new Date())}
                  {...register('lastPeriodStartDate')}
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="averageCycleLength">Avg. Cycle Length (days)</FieldLabel>
                <Input
                  id="averageCycleLength"
                  type="number"
                  min={15}
                  max={90}
                  {...register('averageCycleLength', { valueAsNumber: true })}
                />
                {errors.averageCycleLength && (
                  <p className="mt-1 text-xs text-accent">{errors.averageCycleLength.message}</p>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="averagePeriodDuration">Avg. Period Duration</FieldLabel>
                <Input
                  id="averagePeriodDuration"
                  type="number"
                  min={1}
                  max={15}
                  {...register('averagePeriodDuration', { valueAsNumber: true })}
                />
                {errors.averagePeriodDuration && (
                  <p className="mt-1 text-xs text-accent">{errors.averagePeriodDuration.message}</p>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="cycleRegularity">Cycle Regularity</FieldLabel>
                <Select id="cycleRegularity" {...register('cycleRegularity')}>
                  <option value="regular">Mostly regular</option>
                  <option value="somewhat-irregular">Somewhat irregular</option>
                  <option value="irregular">Irregular</option>
                  <option value="unsure">Not sure yet</option>
                </Select>
              </div>
            </div>

            <div>
              <FieldLabel optional>Main Tracking Goals</FieldLabel>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {TRACKING_GOAL_OPTIONS.map((goal) => {
                  const active = selectedGoals.includes(goal.value)
                  return (
                    <button
                      key={goal.value}
                      type="button"
                      onClick={() => toggleGoal(goal.value)}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-colors',
                        active
                          ? 'border-accent bg-blush/50'
                          : 'border-[var(--bloom-border)] bg-raised hover:bg-canvas',
                      )}
                    >
                      <p className="text-sm font-medium text-ink">{goal.label}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">{goal.description}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--bloom-border)] bg-canvas/70 p-3.5 text-xs text-ink-muted">
              <div className="flex items-center gap-2 font-medium text-ink">
                <ShieldCheck className="h-4 w-4 text-accent" />
                <span>Private Account Storage</span>
              </div>
              <p className="mt-1 leading-relaxed">
                Your cycle and wellness records are saved privately to your Cloudflare D1 account
                using HTTP-only session cookies—never shared with third-party trackers.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void handleSkipOptional()}
                >
                  Skip optional &amp; start
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void handleLoadDemo()}
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  Load Demo Data
                </Button>
              </div>
              <Button type="submit" size="lg" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save & Continue'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
