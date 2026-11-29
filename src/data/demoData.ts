import { subDays, format } from 'date-fns'
import type {
  AppSettings,
  CommunityPost,
  DailyCheckIn,
  JournalEntry,
  PeriodRecord,
  SymptomRecord,
  UserProfile,
} from '@/types/bloom'

function daysAgo(days: number): string {
  return format(subDays(new Date(), days), 'yyyy-MM-dd')
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'warm-editorial',
  notifications: {
    periodReminder: true,
    periodReminderDaysBefore: 2,
    dailyCheckInReminder: true,
    symptomLogReminder: false,
  },
  bookmarkedArticleIds: ['menstrual-cycle-basics'],
  updatedAt: new Date().toISOString(),
}

export const DEMO_COMMUNITY_POSTS: CommunityPost[] = [
  {
    id: 'post_demo_1',
    authorName: 'Maya L.',
    isAnonymous: false,
    topic: 'Symptoms & Relief',
    title: 'Heat patches + magnesium glycinate before Day 1',
    content:
      'Sharing what has genuinely helped my Day 1–2 cramps over the last three cycles: starting warm ginger tea and a wearable heat patch the evening before my predicted start date. Curious what gentle routines others use.',
    likes: 18,
    likedByUser: false,
    createdAt: subDays(new Date(), 2).toISOString(),
    comments: [
      {
        id: 'cmt_demo_1',
        postId: 'post_demo_1',
        authorName: 'Anonymous Bloom',
        isAnonymous: true,
        content:
          'Magnesium in the evening made a noticeable difference for my sleep quality during the late luteal phase too.',
        createdAt: subDays(new Date(), 1).toISOString(),
      },
    ],
  },
  {
    id: 'post_demo_2',
    authorName: 'Anonymous Bloom',
    isAnonymous: true,
    topic: 'Cycle & Flow',
    title: 'Anyone else have a 31-day cycle that shifts by 2–3 days?',
    content:
      'I used to stress whenever my period did not arrive on Day 28. Tracking my actual cycle lengths for 4 months showed my normal is 30–32 days. Seeing my own average instead of a generic 28-day template is such a relief.',
    likes: 24,
    likedByUser: true,
    createdAt: subDays(new Date(), 4).toISOString(),
    comments: [],
  },
  {
    id: 'post_demo_3',
    authorName: 'Sora K.',
    isAnonymous: false,
    topic: 'Mood & Wellness',
    title: 'Planning lighter social weeks during my luteal phase',
    content:
      'Noticed in my journal that I feel much more sensitive around Days 22–26. I started keeping those evenings quieter with early bedtimes and fewer commitments.',
    likes: 15,
    likedByUser: false,
    createdAt: subDays(new Date(), 6).toISOString(),
    comments: [],
  },
]

export function createDemoBundle() {
  const now = new Date().toISOString()

  const profile: UserProfile = {
    id: 'user_local_demo',
    preferredName: 'Elena',
    lastPeriodStartDate: daysAgo(12),
    averageCycleLength: 30,
    averagePeriodDuration: 5,
    cycleRegularity: 'regular',
    trackingGoals: ['predict-periods', 'understand-symptoms', 'mood-energy'],
    onboardingCompleted: true,
    createdAt: now,
    updatedAt: now,
  }

  const cycles: PeriodRecord[] = [
    {
      id: 'cycle_demo_1',
      startDate: daysAgo(72),
      endDate: daysAgo(68),
      flowByDate: {
        [daysAgo(72)]: 'light',
        [daysAgo(71)]: 'heavy',
        [daysAgo(70)]: 'medium',
        [daysAgo(69)]: 'light',
        [daysAgo(68)]: 'spotting',
      },
      notes: 'Mild cramps on day 1, steady energy by day 4.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cycle_demo_2',
      startDate: daysAgo(42),
      endDate: daysAgo(38),
      flowByDate: {
        [daysAgo(42)]: 'medium',
        [daysAgo(41)]: 'heavy',
        [daysAgo(40)]: 'medium',
        [daysAgo(39)]: 'light',
        [daysAgo(38)]: 'spotting',
      },
      notes: '30-day cycle. Slept earlier during first two days.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cycle_demo_3',
      startDate: daysAgo(12),
      endDate: daysAgo(8),
      flowByDate: {
        [daysAgo(12)]: 'light',
        [daysAgo(11)]: 'heavy',
        [daysAgo(10)]: 'medium',
        [daysAgo(9)]: 'light',
        [daysAgo(8)]: 'spotting',
      },
      notes: '30-day cycle. Warm compress helped on day 2.',
      createdAt: now,
      updatedAt: now,
    },
  ]

  const symptoms: SymptomRecord[] = [
    {
      id: 'sym_demo_1',
      symptom: 'Cramps',
      severity: 3,
      date: daysAgo(12),
      notes: 'Lower abdomen tightness in the morning.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sym_demo_2',
      symptom: 'Fatigue',
      severity: 4,
      date: daysAgo(11),
      notes: 'Needed an afternoon rest.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sym_demo_3',
      symptom: 'Bloating',
      severity: 2,
      date: daysAgo(15),
      notes: 'Pre-period bloating.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sym_demo_4',
      symptom: 'Headaches',
      severity: 2,
      date: daysAgo(5),
      notes: 'Mild tension headache after long screen day.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sym_demo_5',
      symptom: 'Cramps',
      severity: 3,
      date: daysAgo(41),
      notes: 'Day 2 cramps, eased after walk.',
      createdAt: now,
      updatedAt: now,
    },
  ]

  const checkins: DailyCheckIn[] = [
    { id: 'chk_demo_1', date: daysAgo(6), mood: 'calm', energy: 4, createdAt: now, updatedAt: now },
    { id: 'chk_demo_2', date: daysAgo(4), mood: 'happy', energy: 4, createdAt: now, updatedAt: now },
    { id: 'chk_demo_3', date: daysAgo(2), mood: 'grounded', energy: 5, createdAt: now, updatedAt: now },
    { id: 'chk_demo_4', date: daysAgo(1), mood: 'calm', energy: 4, createdAt: now, updatedAt: now },
  ]

  const journal: JournalEntry[] = [
    {
      id: 'jrn_demo_1',
      title: 'Follicular clarity',
      content:
        'Noticing how much clearer my mornings feel around day 10–12. Kept my coffee after breakfast and took a 20-minute walk.',
      mood: 'happy',
      date: daysAgo(2),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'jrn_demo_2',
      title: 'Slow start on Day 2',
      content:
        'Gave myself permission to cancel an evening errand and read with herbal tea. Warmth helped cramps settle.',
      mood: 'tired',
      date: daysAgo(11),
      createdAt: now,
      updatedAt: now,
    },
  ]

  return {
    profile,
    cycles,
    symptoms,
    checkins,
    journal,
    community: DEMO_COMMUNITY_POSTS,
    settings: DEFAULT_SETTINGS,
  }
}
