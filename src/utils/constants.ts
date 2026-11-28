import type { CommunityTopic, MoodOption, SymptomType, TrackingGoal } from '@/types/bloom'

export const SYMPTOM_OPTIONS: SymptomType[] = [
  'Cramps',
  'Headaches',
  'Bloating',
  'Acne',
  'Fatigue',
  'Back pain',
  'Nausea',
  'Breast tenderness',
  'Anxiety',
  'Irritability',
  'Mood changes',
  'Sleep quality',
]

export const QUICK_SYMPTOMS: SymptomType[] = [
  'Cramps',
  'Fatigue',
  'Bloating',
  'Headaches',
  'Anxiety',
  'Breast tenderness',
]

export const MOOD_OPTIONS: Array<{
  value: MoodOption
  label: string
  tone: string
  score: number
}> = [
  { value: 'happy', label: 'Happy', tone: 'bg-sage text-ink', score: 5 },
  { value: 'calm', label: 'Calm', tone: 'bg-sage/70 text-ink', score: 4 },
  { value: 'grounded', label: 'Grounded', tone: 'bg-lavender text-ink', score: 4 },
  { value: 'sensitive', label: 'Sensitive', tone: 'bg-blush text-ink', score: 3 },
  { value: 'tired', label: 'Tired', tone: 'bg-lavender/80 text-ink', score: 2 },
  { value: 'anxious', label: 'Anxious', tone: 'bg-blush/90 text-ink', score: 2 },
  { value: 'irritable', label: 'Irritable', tone: 'bg-blush text-accent', score: 1 },
]

export const TRACKING_GOAL_OPTIONS: Array<{
  value: TrackingGoal
  label: string
  description: string
}> = [
  {
    value: 'predict-periods',
    label: 'Predict upcoming periods',
    description: 'Estimate cycle timing from your recorded history',
  },
  {
    value: 'understand-symptoms',
    label: 'Understand symptom patterns',
    description: 'Spot recurring cramps, headaches, or fatigue across phases',
  },
  {
    value: 'mood-energy',
    label: 'Track mood & energy shifts',
    description: 'Log daily emotional tone and energy levels',
  },
  {
    value: 'cycle-awareness',
    label: 'Build cycle literacy',
    description: 'Learn how menstrual, follicular, and luteal phases feel for you',
  },
  {
    value: 'medical-prep',
    label: 'Prepare for doctor visits',
    description: 'Keep a clean, exportable local record of cycle lengths and symptoms',
  },
]

export const COMMUNITY_TOPICS: CommunityTopic[] = [
  'Cycle & Flow',
  'Symptoms & Relief',
  'Mood & Wellness',
  'PCOS & Endo',
  'Lifestyle',
]

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}
