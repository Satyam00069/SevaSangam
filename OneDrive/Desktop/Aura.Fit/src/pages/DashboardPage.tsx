import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Dumbbell,
  Play,
  Repeat,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/ui/EmptyState';
import { MetricCard } from '@/components/ui/MetricCard';
import { EXERCISES } from '@/config/exercises';
import { useAuth } from '@/hooks/useAuth';
import { useWorkoutHistory } from '@/hooks/useWorkoutHistory';
import {
  calculateWeightedAverageFromSets,
  formatDurationHuman,
  getScoreBadgeClass,
} from '@/lib/metrics';

export function DashboardPage() {
  const { user, profile, isSupabaseReady } = useAuth();
  const { sessions, loading, error } = useWorkoutHistory();

  const displayName =
    profile?.username ??
    (user?.user_metadata?.username as string | undefined) ??
    user?.email?.split('@')[0] ??
    'Athlete';

  const stats = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    weekAgo.setHours(0, 0, 0, 0);

    const weeklySessions = sessions.filter((s) => new Date(s.startedAt) >= weekAgo);
    const weeklyCount = weeklySessions.length;
    const totalReps = sessions.reduce((sum, s) => sum + s.validReps, 0);
    const totalDurationSec = sessions.reduce((sum, s) => sum + s.durationSeconds, 0);

    // Rep-weighted average form score across all sessions
    const allSets = sessions.flatMap((s) => s.sets);
    const avgFormScore = calculateWeightedAverageFromSets(allSets);

    // Build 7-day activity chart from actual saved sessions (0 on days with no workouts)
    const days: Array<{ day: string; reps: number; avgScore: number; sessions: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const matching = sessions.filter((s) => s.startedAt.slice(0, 10) === dayKey);
      const dayReps = matching.reduce((sum, s) => sum + s.validReps, 0);
      const dayAvg = calculateWeightedAverageFromSets(matching.flatMap((s) => s.sets));
      days.push({
        day: label,
        reps: dayReps,
        avgScore: dayAvg,
        sessions: matching.length,
      });
    }

    return {
      weeklyCount,
      totalReps,
      totalDurationSec,
      avgFormScore,
      days,
    };
  }, [sessions]);

  const isNewAccount = !loading && sessions.length === 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="aura-panel flex flex-col gap-5 p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>On-Device Form Coaching</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-text sm:text-3xl">
            Welcome back, {displayName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Move better. Get stronger. Know your form — every repetition scored transparently.
          </p>
          {!isSupabaseReady && (
            <p className="mt-2 text-xs text-warning">
              Running in Local Browser Mode (sessions stored in this browser until Supabase `.env` keys are added).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link to="/library" className="aura-btn-secondary">
            <Dumbbell className="h-4 w-4" aria-hidden="true" />
            Browse Exercises
          </Link>
          <Link to="/coach/squats" className="aura-btn-primary">
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Start Workout
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-card border border-error/30 bg-error/10 p-4 text-sm text-error"
        >
          {error}
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Weekly Workouts"
          value={loading ? '—' : stats.weeklyCount}
          subtext="Last 7 days"
          icon={Activity}
          accent="primary"
        />
        <MetricCard
          label="Average Form Score"
          value={loading ? '—' : sessions.length > 0 ? `${stats.avgFormScore}/100` : 'No data'}
          subtext="Rep-weighted across saved sets"
          icon={Award}
          accent="success"
        />
        <MetricCard
          label="Total Valid Reps"
          value={loading ? '—' : stats.totalReps}
          subtext={`Across ${sessions.length} saved session${sessions.length === 1 ? '' : 's'}`}
          icon={Repeat}
        />
        <MetricCard
          label="Workout Duration"
          value={loading ? '—' : formatDurationHuman(stats.totalDurationSec)}
          subtext="Cumulative tracked training time"
          icon={Clock}
        />
      </div>

      {/* Onboarding Guidance for New Accounts */}
      {isNewAccount && (
        <div className="aura-panel p-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-lg font-semibold text-text">
                Get ready for your first AI-coached session
              </h2>
              <p className="mt-1 text-sm text-muted">
                No sessions recorded yet — all metrics above reflect your real history (zero
                fabricated data). Complete these steps to log your baseline form score:
              </p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-control border border-border bg-surface-subtle p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>1. Choose Exercise</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    Start with Bodyweight Squats, Push-ups, or Bicep Curls in the library.
                  </p>
                </div>
                <div className="rounded-control border border-border bg-surface-subtle p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Camera className="h-4 w-4" />
                    <span>2. Frame Your Body</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    Stand 6–8 ft back with good front lighting so MediaPipe locks all joints.
                  </p>
                </div>
                <div className="rounded-control border border-border bg-surface-subtle p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Award className="h-4 w-4" />
                    <span>3. Review Form Report</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    Save your workout to inspect rep-by-rep breakdowns and track progress.
                  </p>
                </div>
              </div>
            </div>

            <Link to="/coach/squats" className="aura-btn-primary shrink-0">
              Start Baseline Squat Session
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Main Content Split: Weekly Activity Chart + Recent Sessions */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="aura-panel p-6 xl:col-span-7" aria-label="Weekly Activity Chart">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-text">Weekly Repetition Volume</h2>
              <p className="text-xs text-muted">
                Valid repetitions logged per day over the past 7 days
              </p>
            </div>
            <Link
              to="/analytics"
              className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
            >
              Full Analytics
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 h-64 w-full">
            {sessions.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-control border border-dashed border-border bg-surface-subtle text-xs text-muted">
                Complete and save a workout to populate your 7-day volume chart.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.days} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(245,247,242,0.08)" />
                  <XAxis
                    dataKey="day"
                    stroke="#8B9588"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#8B9588"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1B211B',
                      border: '1px solid rgba(245,247,242,0.14)',
                      borderRadius: '12px',
                      color: '#F5F7F2',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="reps" name="Valid Reps" fill="#B9F34A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="aura-panel p-6 xl:col-span-5" aria-label="Recent Sessions">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-text">Recent Sessions</h2>
              <p className="text-xs text-muted">Latest completed workouts and form scores</p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {loading ? (
              <p className="py-8 text-center text-xs text-muted">Loading sessions…</p>
            ) : sessions.length === 0 ? (
              <EmptyState
                icon={Dumbbell}
                title="No saved workouts yet"
                description="Your completed sessions will appear here with rep counts and average form scores."
                action={
                  <Link to="/coach/squats" className="aura-btn-secondary">
                    Launch Live AI Coach
                  </Link>
                }
              />
            ) : (
              sessions.slice(0, 5).map((session) => {
                const primaryExerciseId = session.sets[0]?.exerciseId ?? 'squats';
                const exerciseName = EXERCISES[primaryExerciseId]?.shortName ?? primaryExerciseId;
                const dateLabel = new Date(session.startedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <Link
                    key={session.id}
                    to={`/report/${session.id}`}
                    className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface-subtle p-3.5 transition-colors hover:border-primary/35 hover:bg-surface-elevated"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-text">{exerciseName}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {dateLabel} · {session.validReps} valid reps ·{' '}
                        {formatDurationHuman(session.durationSeconds)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${getScoreBadgeClass(
                        session.averageScore
                      )}`}
                    >
                      {Math.round(session.averageScore)}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
