import { BarChart3, CalendarHeart, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'
import { MOOD_OPTIONS } from '@/utils/constants'
import { formatDisplayDate } from '@/utils/cycleCalculations'

export function InsightsPage() {
  const { cycles, symptoms, checkins, cycleSummary, loadDemoData } = useBloomStore()
  const { toast } = useToast()
  const navigate = useNavigate()

  const cycleHistoryChartData = useMemo(() => {
    return cycleSummary.cycleLengths.map((item, index) => ({
      label: formatDisplayDate(item.startDate, 'MMM d'),
      cycleNumber: `Cycle ${index + 1}`,
      lengthDays: item.lengthDays,
      durationDays: item.durationDays ?? cycleSummary.effectivePeriodDuration,
    }))
  }, [cycleSummary])

  const symptomFrequencyData = useMemo(() => {
    const counts = new Map<string, { count: number; totalSeverity: number }>()
    for (const s of symptoms) {
      const prev = counts.get(s.symptom) ?? { count: 0, totalSeverity: 0 }
      counts.set(s.symptom, {
        count: prev.count + 1,
        totalSeverity: prev.totalSeverity + s.severity,
      })
    }
    return Array.from(counts.entries())
      .map(([symptom, stats]) => ({
        symptom,
        count: stats.count,
        avgSeverity: Number((stats.totalSeverity / stats.count).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
  }, [symptoms])

  const moodEnergyData = useMemo(() => {
    const moodScoreMap = new Map(MOOD_OPTIONS.map((m) => [m.value, m.score]))
    return [...checkins]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((item) => ({
        date: formatDisplayDate(item.date, 'MMM d'),
        energy: item.energy,
        moodScore: moodScoreMap.get(item.mood) ?? 3,
        moodLabel: MOOD_OPTIONS.find((m) => m.value === item.mood)?.label ?? item.mood,
      }))
  }, [checkins])

  const hasAnyData = cycles.length > 0 || symptoms.length > 0 || checkins.length > 0

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Insights &amp; Patterns</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Visual summaries computed directly from your local cycle, symptom, and check-in records.
          </p>
        </div>
        {!hasAnyData && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              loadDemoData()
              toast({
                title: 'Sample data loaded',
                description: 'Insights now reflect demo cycle and symptom history.',
              })
            }}
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Load Demo Data
          </Button>
        )}
      </div>

      {/* Summary Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Avg. Cycle Length
          </p>
          <p className="mt-2 font-serif text-3xl text-ink">
            {cycleSummary.isUsingRecordedAverage ? `${cycleSummary.effectiveCycleLength} days` : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {cycleSummary.isUsingRecordedAverage
              ? `From ${cycleSummary.cycleLengths.length} completed cycle(s)`
              : 'Needs 2+ recorded period starts'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Avg. Period Duration
          </p>
          <p className="mt-2 font-serif text-3xl text-ink">
            {cycles.length > 0 ? `${cycleSummary.effectivePeriodDuration} days` : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {cycles.length > 0 ? `Across ${cycles.length} period(s)` : 'No periods logged yet'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Logged Symptoms
          </p>
          <p className="mt-2 font-serif text-3xl text-ink">{symptoms.length}</p>
          <p className="mt-1 text-xs text-ink-muted">
            {symptomFrequencyData[0]
              ? `Most frequent: ${symptomFrequencyData[0].symptom}`
              : 'No symptoms logged yet'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Daily Check-ins
          </p>
          <p className="mt-2 font-serif text-3xl text-ink">{checkins.length}</p>
          <p className="mt-1 text-xs text-ink-muted">Mood &amp; energy entries saved locally</p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Cycle Length History</CardTitle>
              <CardDescription>Number of days between consecutive recorded period starts.</CardDescription>
            </div>
          </CardHeader>

          {cycleHistoryChartData.length === 0 ? (
            <EmptyState
              icon={<CalendarHeart className="h-5 w-5" />}
              title="Insufficient cycle history"
              description="Log at least 2 period start dates in Cycle Tracker to visualize your cycle length trend."
              action={
                <Button size="sm" onClick={() => navigate('/cycle')}>
                  Go to Cycle Tracker
                </Button>
              }
              className="py-10"
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cycleHistoryChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(41,35,33,0.08)" />
                  <XAxis dataKey="label" tick={{ fill: '#74645F', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#74645F', fontSize: 12 }} domain={[0, 'dataMax + 5']} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: 'rgba(41,35,33,0.12)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="lengthDays" name="Cycle Length (days)" fill="#A83F53" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Symptom Frequency</CardTitle>
              <CardDescription>Most commonly logged symptoms across your history.</CardDescription>
            </div>
          </CardHeader>

          {symptomFrequencyData.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title="No symptom data yet"
              description="Log symptoms as they appear to see which ones recur most often."
              action={
                <Button size="sm" onClick={() => navigate('/symptoms')}>
                  Log a Symptom
                </Button>
              }
              className="py-10"
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={symptomFrequencyData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(41,35,33,0.08)" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: '#74645F', fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="symptom"
                    width={110}
                    tick={{ fill: '#292321', fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: 'rgba(41,35,33,0.12)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Times Logged" fill="#A83F53" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Mood & Energy Trends */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Mood &amp; Energy Trends</CardTitle>
            <CardDescription>Recent daily check-ins (1–5 scale).</CardDescription>
          </div>
        </CardHeader>

        {moodEnergyData.length < 2 ? (
          <EmptyState
            title="Need at least 2 daily check-ins"
            description="Record your mood and energy on the Dashboard over a couple of days to view trends here."
            action={
              <Button size="sm" onClick={() => navigate('/')}>
                Go to Dashboard
              </Button>
            }
            className="py-10"
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={moodEnergyData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(41,35,33,0.08)" />
                <XAxis dataKey="date" tick={{ fill: '#74645F', fontSize: 12 }} />
                <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fill: '#74645F', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: 'rgba(41,35,33,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="energy"
                  name="Energy (1–5)"
                  stroke="#A83F53"
                  fill="#F0DFE4"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="moodScore"
                  name="Mood Tone (1–5)"
                  stroke="#5C8362"
                  fill="#DDE8DC"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  )
}
