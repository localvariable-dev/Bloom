import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { FlowIntensity, PeriodRecord, SymptomRecord } from '@/types/bloom'
import { cn } from '@/utils/cn'
import {
  getPredictedPeriodDateSet,
  getRecordedPeriodDateSet,
  toIsoDate,
  type ComputedCycleSummary,
} from '@/utils/cycleCalculations'

interface CycleCalendarProps {
  periods: PeriodRecord[]
  symptoms: SymptomRecord[]
  cycleSummary: ComputedCycleSummary
  selectedDate: string
  onSelectDate: (isoDate: string) => void
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function CycleCalendar({
  periods,
  symptoms,
  cycleSummary,
  selectedDate,
  onSelectDate,
}: CycleCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(() => new Date())

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(currentMonth)
  const gridStart = startOfWeek(monthStart)
  const gridEnd = endOfWeek(monthEnd)
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd })

  const recordedDates = getRecordedPeriodDateSet(periods)
  const predictedDates = getPredictedPeriodDateSet(cycleSummary)

  const flowMap = new Map<string, FlowIntensity>()
  for (const period of periods) {
    for (const [date, flow] of Object.entries(period.flowByDate || {})) {
      flowMap.set(date, flow)
    }
  }

  const symptomDateSet = new Set(symptoms.map((s) => s.date))

  const isInEstOvulation = (iso: string) => {
    const win = cycleSummary.estimatedOvulationWindow
    if (!win) return false
    return iso >= win.start && iso <= win.end && !recordedDates.has(iso)
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-serif text-xl text-ink">{format(currentMonth, 'MMMM yyyy')}</h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
            aria-label="Previous month"
            className="rounded-xl border border-[var(--bloom-border)] bg-raised p-2 text-ink hover:bg-canvas"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentMonth(new Date())}
            className="rounded-xl border border-[var(--bloom-border)] bg-raised px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
            aria-label="Next month"
            className="rounded-xl border border-[var(--bloom-border)] bg-raised p-2 text-ink hover:bg-canvas"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            {day}
          </div>
        ))}

        {days.map((day) => {
          const iso = toIsoDate(day)
          const inMonth = isSameMonth(day, currentMonth)
          const today = isToday(day)
          const isRecorded = recordedDates.has(iso)
          const isPredicted = !isRecorded && predictedDates.has(iso)
          const isEstOv = isInEstOvulation(iso)
          const hasSymptom = symptomDateSet.has(iso)
          const flow = flowMap.get(iso)
          const isSelected = selectedDate === iso

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              className={cn(
                'relative flex h-12 flex-col items-center justify-center rounded-xl border text-xs transition-all sm:h-14',
                !inMonth && 'opacity-40',
                isRecorded
                  ? 'border-accent bg-accent text-white font-semibold'
                  : isPredicted
                    ? 'border-dashed border-accent/70 bg-blush/45 text-ink'
                    : isEstOv
                      ? 'border-lavender bg-lavender/65 text-ink'
                      : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
                isSelected && 'ring-2 ring-ink ring-offset-1',
                today && !isRecorded && 'border-ink font-semibold',
              )}
            >
              <span>{format(day, 'd')}</span>
              <div className="mt-1 flex items-center gap-1">
                {flow && (
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      isRecorded ? 'bg-white' : 'bg-accent',
                    )}
                    title={`Flow: ${flow}`}
                  />
                )}
                {hasSymptom && (
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      isRecorded ? 'bg-blush' : 'bg-[#5c8362]',
                    )}
                    title="Symptom logged"
                  />
                )}
              </div>
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[var(--bloom-border)] pt-4 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-accent" />
          Recorded period
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-dashed border-accent bg-blush/50" />
          Predicted period
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-lavender" />
          Est. mid-cycle window (not confirmed)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#5c8362]" />
          Symptom logged
        </span>
      </div>
    </div>
  )
}
