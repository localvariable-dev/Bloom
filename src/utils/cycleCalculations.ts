import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  isValid,
  parseISO,
  startOfDay,
} from 'date-fns'
import type { CyclePhase, PeriodRecord, UserProfile } from '@/types/bloom'

export interface ComputedCycleSummary {
  sortedPeriods: PeriodRecord[]
  latestPeriod: PeriodRecord | null
  effectiveCycleLength: number
  effectivePeriodDuration: number
  isUsingRecordedAverage: boolean
  cycleLengths: Array<{ startDate: string; lengthDays: number; durationDays: number | null }>
  currentCycleDay: number | null
  currentPhase: CyclePhase
  phaseDescription: string
  nextPredictedPeriodStart: string | null
  nextPredictedPeriodEnd: string | null
  daysRemaining: number | null
  cycleProgressPercent: number
  estimatedOvulationWindow: { start: string; end: string } | null
}

export function safeParseDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null
  const parsed = parseISO(dateStr)
  return isValid(parsed) ? startOfDay(parsed) : null
}

export function formatDisplayDate(dateStr?: string | null, pattern = 'MMM d, yyyy'): string {
  const d = safeParseDate(dateStr)
  return d ? format(d, pattern) : '—'
}

export function toIsoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function getPeriodDurationDays(record: PeriodRecord): number | null {
  const start = safeParseDate(record.startDate)
  const end = safeParseDate(record.endDate)
  if (start && end && end >= start) {
    return differenceInCalendarDays(end, start) + 1
  }
  const flowDates = Object.keys(record.flowByDate || {})
  if (flowDates.length > 0) {
    return flowDates.length
  }
  return null
}

export function getRecordedPeriodDateSet(periods: PeriodRecord[]): Set<string> {
  const dates = new Set<string>()
  for (const period of periods) {
    const start = safeParseDate(period.startDate)
    if (!start) continue
    const end = safeParseDate(period.endDate)
    if (end && end >= start) {
      for (const day of eachDayOfInterval({ start, end })) {
        dates.add(toIsoDate(day))
      }
    } else {
      dates.add(toIsoDate(start))
    }
    for (const flowDate of Object.keys(period.flowByDate || {})) {
      dates.add(flowDate)
    }
  }
  return dates
}

/**
 * Predicts cycle length using an exponentially weighted moving average (EWMA)
 * with outlier dampening so recent cycles matter more and one-off anomalies
 * don't skew the forecast.
 */
export function predictEffectiveCycleLength(lengths: number[], fallback: number): number {
  if (lengths.length === 0) return fallback
  if (lengths.length === 1) return lengths[0]

  const sorted = [...lengths].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]

  const decay = 0.75
  const outlierThresholdDays = 7
  let weightedSum = 0
  let totalWeight = 0

  for (let i = 0; i < lengths.length; i++) {
    const age = lengths.length - 1 - i
    let weight = Math.pow(decay, age)
    if (Math.abs(lengths[i] - median) > outlierThresholdDays) {
      weight *= 0.35
    }
    weightedSum += lengths[i] * weight
    totalWeight += weight
  }

  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : fallback
}

export function computeCycleSummary(
  periods: PeriodRecord[],
  profile: UserProfile | null,
  referenceDate: Date = new Date(),
): ComputedCycleSummary {
  const today = startOfDay(referenceDate)

  const sortedPeriods = [...periods]
    .filter((p) => safeParseDate(p.startDate) !== null)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))

  const cycleLengths: Array<{
    startDate: string
    lengthDays: number
    durationDays: number | null
  }> = []

  for (let i = 0; i < sortedPeriods.length - 1; i++) {
    const currentStart = safeParseDate(sortedPeriods[i].startDate)
    const nextStart = safeParseDate(sortedPeriods[i + 1].startDate)
    if (currentStart && nextStart) {
      const diff = differenceInCalendarDays(nextStart, currentStart)
      if (diff >= 15 && diff <= 90) {
        cycleLengths.push({
          startDate: sortedPeriods[i].startDate,
          lengthDays: diff,
          durationDays: getPeriodDurationDays(sortedPeriods[i]),
        })
      }
    }
  }

  const profileCycleLength = profile?.averageCycleLength ?? 29
  const profilePeriodDuration = profile?.averagePeriodDuration ?? 5

  const isUsingRecordedAverage = cycleLengths.length > 0
  const effectiveCycleLength = predictEffectiveCycleLength(
    cycleLengths.map((item) => item.lengthDays),
    profileCycleLength,
  )

  const recordedDurations = sortedPeriods
    .map((p) => getPeriodDurationDays(p))
    .filter((d): d is number => d !== null && d >= 1 && d <= 15)

  const effectivePeriodDuration =
    recordedDurations.length > 0
      ? Math.round(recordedDurations.reduce((a, b) => a + b, 0) / recordedDurations.length)
      : profilePeriodDuration

  const latestPeriod =
    sortedPeriods.length > 0 ? sortedPeriods[sortedPeriods.length - 1] : null

  const anchorStart =
    safeParseDate(latestPeriod?.startDate) ?? safeParseDate(profile?.lastPeriodStartDate)

  if (!anchorStart) {
    return {
      sortedPeriods,
      latestPeriod,
      effectiveCycleLength,
      effectivePeriodDuration,
      isUsingRecordedAverage,
      cycleLengths,
      currentCycleDay: null,
      currentPhase: 'Unknown',
      phaseDescription: 'Log your last period start date to see your current cycle day and phase.',
      nextPredictedPeriodStart: null,
      nextPredictedPeriodEnd: null,
      daysRemaining: null,
      cycleProgressPercent: 0,
      estimatedOvulationWindow: null,
    }
  }

  const rawDayOffset = differenceInCalendarDays(today, anchorStart) + 1
  const currentCycleDay = rawDayOffset >= 1 ? rawDayOffset : 1

  // Predict next period based on anchorStart + effectiveCycleLength
  // If today is already past the first predicted cycle, roll forward by effectiveCycleLength
  let nextStart = addDays(anchorStart, effectiveCycleLength)
  while (differenceInCalendarDays(nextStart, today) < -3) {
    nextStart = addDays(nextStart, effectiveCycleLength)
  }

  const nextEnd = addDays(nextStart, Math.max(1, effectivePeriodDuration) - 1)
  const daysRemaining = differenceInCalendarDays(nextStart, today)

  // Estimated ovulation window (~14 days before next predicted period, +/- 2 days)
  // Always labeled as an estimate, never confirmed.
  const estOvulationDay = Math.max(effectivePeriodDuration + 2, effectiveCycleLength - 14)
  const ovStart = addDays(anchorStart, Math.max(0, estOvulationDay - 3))
  const ovEnd = addDays(anchorStart, Math.max(0, estOvulationDay + 1))

  // Determine phase based on current cycle day relative to effectiveCycleLength
  const cycleDayMod = ((currentCycleDay - 1) % effectiveCycleLength) + 1
  let currentPhase: CyclePhase = 'Follicular'
  let phaseDescription =
    'Estrogen gradually rises as your body prepares for the next phase. Many people notice steadier energy.'

  if (cycleDayMod <= effectivePeriodDuration) {
    currentPhase = 'Menstrual'
    phaseDescription =
      'Shedding of the uterine lining. Rest, warmth, and gentle hydration can help support comfort.'
  } else if (cycleDayMod >= estOvulationDay - 2 && cycleDayMod <= estOvulationDay + 2) {
    currentPhase = 'Ovulatory Window (Est.)'
    phaseDescription =
      'An estimated mid-cycle window based on your cycle length—not a confirmed ovulation indicator.'
  } else if (cycleDayMod > estOvulationDay + 2) {
    currentPhase = 'Luteal'
    phaseDescription =
      'Progesterone rises after mid-cycle. You may notice shifting energy, sensitivity, or premenstrual cues.'
  }

  const cycleProgressPercent = Math.min(
    100,
    Math.max(4, Math.round((cycleDayMod / effectiveCycleLength) * 100)),
  )

  return {
    sortedPeriods,
    latestPeriod,
    effectiveCycleLength,
    effectivePeriodDuration,
    isUsingRecordedAverage,
    cycleLengths,
    currentCycleDay,
    currentPhase,
    phaseDescription,
    nextPredictedPeriodStart: toIsoDate(nextStart),
    nextPredictedPeriodEnd: toIsoDate(nextEnd),
    daysRemaining,
    cycleProgressPercent,
    estimatedOvulationWindow: {
      start: toIsoDate(ovStart),
      end: toIsoDate(ovEnd),
    },
  }
}

export function getPredictedPeriodDateSet(summary: ComputedCycleSummary): Set<string> {
  const set = new Set<string>()
  const start = safeParseDate(summary.nextPredictedPeriodStart)
  const end = safeParseDate(summary.nextPredictedPeriodEnd)
  if (!start || !end || end < start) return set
  for (const d of eachDayOfInterval({ start, end })) {
    set.add(toIsoDate(d))
  }
  return set
}
