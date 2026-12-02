import { Flower2 } from 'lucide-react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { AuthPage } from '@/features/auth/AuthPage'
import { CommunityPage } from '@/features/community/CommunityPage'
import { CycleTrackerPage } from '@/features/cycle/CycleTrackerPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ArticleDetailPage } from '@/features/education/ArticleDetailPage'
import { LearnPage } from '@/features/education/LearnPage'
import { InsightsPage } from '@/features/insights/InsightsPage'
import { JournalPage } from '@/features/journal/JournalPage'
import { OnboardingPage } from '@/features/onboarding/OnboardingPage'
import { ProfileSettingsPage } from '@/features/profile/ProfileSettingsPage'
import { SymptomsPage } from '@/features/symptoms/SymptomsPage'
import { useBloomStore } from '@/hooks/useBloomStore'

export function AppRoutes() {
  const { authUser, isAuthLoading, isDataLoading, profile } = useBloomStore()

  if (isAuthLoading || (authUser && isDataLoading && !profile)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blush text-accent">
          <Flower2 className="h-6 w-6 animate-pulse" />
        </div>
        <p className="font-serif text-2xl text-ink">BLOOM</p>
        <p className="mt-1 text-sm text-ink-muted">Loading your private wellness space...</p>
      </div>
    )
  }

  if (!authUser) {
    return (
      <Routes>
        <Route path="*" element={<AuthPage />} />
      </Routes>
    )
  }

  if (!profile || !profile.onboardingCompleted) {
    return (
      <Routes>
        <Route path="*" element={<OnboardingPage />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/cycle" element={<CycleTrackerPage />} />
        <Route path="/symptoms" element={<SymptomsPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/journal" element={<JournalPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/learn" element={<LearnPage />} />
        <Route path="/learn/:slug" element={<ArticleDetailPage />} />
        <Route path="/profile" element={<ProfileSettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
