import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays, Droplets, Edit2, Info, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { CycleCalendar } from '@/components/calendar/CycleCalendar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'
import type { FlowIntensity, PeriodRecord } from '@/types/bloom'
import { createId } from '@/utils/constants'
import {
  formatDisplayDate,
  getPeriodDurationDays,
  toIsoDate,
} from '@/utils/cycleCalculations'

const periodSchema = z
  .object({
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().optional(),
    initialFlow: z.enum(['spotting', 'light', 'medium', 'heavy']),
    notes: z.string().max(400).optional(),
  })
  .refine(
    (data) => !data.endDate || data.endDate >= data.startDate,
    {
      message: 'End date cannot be earlier than start date',
      path: ['endDate'],
    },
  )

type PeriodFormValues = z.infer<typeof periodSchema>

export function CycleTrackerPage() {
  const { cycles, symptoms, cycleSummary, savePeriodRecord, deletePeriodRecord } = useBloomStore()
  const { toast } = useToast()

  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDate(new Date()))
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<PeriodRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PeriodRecord | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PeriodFormValues>({
    resolver: zodResolver(periodSchema),
    defaultValues: {
      startDate: selectedDate,
      endDate: '',
      initialFlow: 'medium',
      notes: '',
    },
  })

  const openAddModal = (prefillDate?: string) => {
    setEditingRecord(null)
    reset({
      startDate: prefillDate || selectedDate,
      endDate: '',
      initialFlow: 'medium',
      notes: '',
    })
    setModalOpen(true)
  }

  const openEditModal = (record: PeriodRecord) => {
    setEditingRecord(record)
    reset({
      startDate: record.startDate,
      endDate: record.endDate ?? '',
      initialFlow: record.flowByDate[record.startDate] ?? 'medium',
      notes: record.notes ?? '',
    })
    setModalOpen(true)
  }

  const onSubmit = (values: PeriodFormValues) => {
    const now = new Date().toISOString()
    const nextFlow = { ...(editingRecord?.flowByDate ?? {}) }
    nextFlow[values.startDate] = values.initialFlow

    const record: PeriodRecord = {
      id: editingRecord?.id ?? createId('cycle'),
      startDate: values.startDate,
      endDate: values.endDate?.trim() || undefined,
      flowByDate: nextFlow,
      notes: values.notes?.trim() || undefined,
      createdAt: editingRecord?.createdAt ?? now,
      updatedAt: now,
    }

    savePeriodRecord(record)
    setModalOpen(false)
    toast({
      title: editingRecord ? 'Period record updated' : 'Period record saved',
      description: `Start date ${formatDisplayDate(record.startDate)}.`,
    })
  }

  // Find if selectedDate belongs to an existing period record for flow logging
  const activePeriodForSelectedDate = useMemo(() => {
    return cycles.find((p) => {
      if (p.startDate === selectedDate) return true
      if (p.endDate && selectedDate >= p.startDate && selectedDate <= p.endDate) return true
      return Boolean(p.flowByDate?.[selectedDate])
    })
  }, [cycles, selectedDate])

  const handleLogFlowForDate = (flow: FlowIntensity) => {
    const now = new Date().toISOString()
    if (activePeriodForSelectedDate) {
      savePeriodRecord({
        ...activePeriodForSelectedDate,
        flowByDate: {
          ...activePeriodForSelectedDate.flowByDate,
          [selectedDate]: flow,
        },
        updatedAt: now,
      })
      toast({
        title: 'Flow updated',
        description: `Logged "${flow}" flow for ${formatDisplayDate(selectedDate)}.`,
      })
    } else {
      savePeriodRecord({
        id: createId('cycle'),
        startDate: selectedDate,
        flowByDate: { [selectedDate]: flow },
        createdAt: now,
        updatedAt: now,
      })
      toast({
        title: 'Period started & flow logged',
        description: `Created period record starting ${formatDisplayDate(selectedDate)} (${flow}).`,
      })
    }
  }

  const historyRows = useMemo(() => {
    const sorted = [...cycleSummary.sortedPeriods].reverse()
    return sorted.map((record) => {
      const lengthMatch = cycleSummary.cycleLengths.find((c) => c.startDate === record.startDate)
      return {
        record,
        durationDays: getPeriodDurationDays(record),
        cycleLengthDays: lengthMatch?.lengthDays ?? null,
      }
    })
  }, [cycleSummary])

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Cycle Tracker</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Track period dates, daily flow, and view cycle predictions calculated from your own
            history.
          </p>
        </div>
        <Button onClick={() => openAddModal(selectedDate)}>
          <Plus className="h-4 w-4" />
          Log Period
        </Button>
      </div>

      {/* Prediction & Disclaimer Banner */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Next Predicted Period
          </p>
          <p className="mt-2 font-serif text-2xl text-ink">
            {cycleSummary.nextPredictedPeriodStart
              ? formatDisplayDate(cycleSummary.nextPredictedPeriodStart, 'MMM d, yyyy')
              : 'No prediction yet'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {cycleSummary.daysRemaining !== null
              ? cycleSummary.daysRemaining >= 0
                ? `In ${cycleSummary.daysRemaining} day(s) — estimate`
                : `${Math.abs(cycleSummary.daysRemaining)} day(s) past estimate`
              : 'Add a period start date below'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Calculated Cycle Average
          </p>
          <p className="mt-2 font-serif text-2xl text-ink">
            {cycleSummary.effectiveCycleLength} days
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {cycleSummary.isUsingRecordedAverage
              ? `Computed from ${cycleSummary.cycleLengths.length} recorded interval(s)`
              : 'From your profile preference (log 2+ periods to auto-calculate)'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Avg. Period Duration
          </p>
          <p className="mt-2 font-serif text-2xl text-ink">
            {cycleSummary.effectivePeriodDuration} days
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Estimated windows are non-diagnostic and never confirmed ovulation.
          </p>
        </Card>
      </div>

      {/* Calendar + Selected Day Panel */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CycleCalendar
            periods={cycles}
            symptoms={symptoms}
            cycleSummary={cycleSummary}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
        </Card>

        <Card className="flex flex-col justify-between lg:col-span-4">
          <div>
            <CardHeader>
              <div>
                <CardTitle>{formatDisplayDate(selectedDate, 'MMM d, yyyy')}</CardTitle>
                <CardDescription>Daily flow &amp; period actions</CardDescription>
              </div>
              <CalendarDays className="h-5 w-5 text-accent" />
            </CardHeader>

            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-medium text-ink">Log Flow for Selected Date</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['spotting', 'light', 'medium', 'heavy'] as FlowIntensity[]).map((flow) => {
                    const currentFlow = activePeriodForSelectedDate?.flowByDate?.[selectedDate]
                    const active = currentFlow === flow
                    return (
                      <button
                        key={flow}
                        type="button"
                        onClick={() => handleLogFlowForDate(flow)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                          active
                            ? 'border-accent bg-accent text-white'
                            : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas'
                        }`}
                      >
                        <Droplets className="h-3.5 w-3.5" />
                        {flow}
                      </button>
                    )
                  })}
                </div>
              </div>

              {activePeriodForSelectedDate ? (
                <div className="rounded-xl border border-[var(--bloom-border)] bg-raised p-3.5 text-xs">
                  <p className="font-medium text-ink">Part of recorded period</p>
                  <p className="mt-1 text-ink-muted">
                    Started {formatDisplayDate(activePeriodForSelectedDate.startDate)}
                    {activePeriodForSelectedDate.endDate
                      ? ` • Ended ${formatDisplayDate(activePeriodForSelectedDate.endDate)}`
                      : ' • End date not set'}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => openEditModal(activePeriodForSelectedDate)}
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Edit This Period
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => openAddModal(selectedDate)}
                >
                  <Plus className="h-4 w-4" />
                  Start Period on This Date
                </Button>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2 rounded-xl bg-canvas/80 p-3 text-[11px] leading-relaxed text-ink-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <span>
              Predictions are estimates based on your recorded cycle lengths. Estimated ovulation
              windows are informational only and not confirmed.
            </span>
          </div>
        </Card>
      </div>

      {/* Previous Cycle History */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recorded Cycle History</CardTitle>
            <CardDescription>
              Edit or delete any period record. Cycle lengths update automatically.
            </CardDescription>
          </div>
          <Badge tone="neutral">{historyRows.length} recorded</Badge>
        </CardHeader>

        {historyRows.length === 0 ? (
          <EmptyState
            icon={<Droplets className="h-5 w-5" />}
            title="No period records yet"
            description="Log your period start and end dates to build your personal cycle history and predictions."
            action={
              <Button size="sm" onClick={() => openAddModal()}>
                Log First Period
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[var(--bloom-border)]">
            {historyRows.map(({ record, durationDays, cycleLengthDays }) => (
              <div
                key={record.id}
                className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">
                      {formatDisplayDate(record.startDate, 'MMM d, yyyy')}
                      {record.endDate ? ` — ${formatDisplayDate(record.endDate, 'MMM d, yyyy')}` : ''}
                    </span>
                    {durationDays !== null && (
                      <Badge tone="blush">{durationDays}d duration</Badge>
                    )}
                    {cycleLengthDays !== null && (
                      <Badge tone="sage">{cycleLengthDays}d cycle</Badge>
                    )}
                  </div>
                  {record.notes && (
                    <p className="mt-1 text-xs text-ink-muted">{record.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEditModal(record)}>
                    <Edit2 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(record)}
                    aria-label={`Delete period starting ${record.startDate}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-accent" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Add/Edit Period Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRecord ? 'Edit Period Record' : 'Log Period'}
        description="Record your period start date, optional end date, and initial flow."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="startDate">Start Date</FieldLabel>
              <Input id="startDate" type="date" {...register('startDate')} />
              {errors.startDate && (
                <p className="mt-1 text-xs text-accent">{errors.startDate.message}</p>
              )}
            </div>
            <div>
              <FieldLabel htmlFor="endDate" optional>
                End Date
              </FieldLabel>
              <Input id="endDate" type="date" {...register('endDate')} />
              {errors.endDate && (
                <p className="mt-1 text-xs text-accent">{errors.endDate.message}</p>
              )}
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="initialFlow">Flow Intensity (Start Day)</FieldLabel>
            <Select id="initialFlow" {...register('initialFlow')}>
              <option value="spotting">Spotting</option>
              <option value="light">Light</option>
              <option value="medium">Medium</option>
              <option value="heavy">Heavy</option>
            </Select>
          </div>

          <div>
            <FieldLabel htmlFor="notes" optional>
              Notes
            </FieldLabel>
            <Textarea
              id="notes"
              placeholder="Any notes on cramps, energy, or flow..."
              {...register('notes')}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingRecord ? 'Save Changes' : 'Save Period'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deletePeriodRecord(deleteTarget.id)
            toast({ title: 'Period record deleted' })
          }
        }}
        title="Delete Period Record?"
        description="This removes the selected period entry from your local history."
        confirmLabel="Delete"
      />
    </div>
  )
}
