import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Award, Calendar, Clock, Repeat, Trophy } from 'lucide-react';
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
} from 'recharts';
import { EmptyState } from '@/components/ui/EmptyState';
import { MetricCard } from '@/components/ui/MetricCard';
import { EXERCISES, EXERCISE_LIST } from '@/config/exercises';
import { useWorkoutHistory } from '@/hooks/useWorkoutHistory';
import {
  calculateScoreConsistency,
  calculateWeightedAverageFromSets,
  formatDurationHuman,
  getAllSessionRepScores,
} from '@/lib/metrics';
import type { ExerciseId } from '@/types/exercise';

type DateRangeKey = '7d' | '30d' | '90d' | 'all';

export function AnalyticsPage() {
  const { sessions, loading, error } = useWorkoutHistory();
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [exerciseFilter, setExerciseFilter] = useState<'all' | ExerciseId>('all');

  const filteredSessions = useMemo(() => {
    const now = new Date();
    const cutoff = new Date(now);
    if (dateRange === '7d') cutoff.setDate(now.getDate() - 7);
    else if (dateRange === '30d') cutoff.setDate(now.getDate() - 30);
    else if (dateRange === '90d') cutoff.setDate(now.getDate() - 90);

    return sessions
      .filter((s) => {
        if (dateRange !== 'all' && new Date(s.startedAt) < cutoff) return false;
        if (exerciseFilter !== 'all') {
          return s.sets.some((st) => st.exerciseId === exerciseFilter);
        }
        return true;
      })
      .slice()
      .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());
  }, [dateRange, exerciseFilter, sessions]);

  const analytics = useMemo(() => {
    const allSets = filteredSessions.flatMap((s) =>
      exerciseFilter === 'all' ? s.sets : s.sets.filter((st) => st.exerciseId === exerciseFilter)
    );
    const totalReps = allSets.reduce((sum, s) => sum + s.validReps, 0);
    const totalDurationSec = filteredSessions.reduce((sum, s) => sum + s.durationSeconds, 0);
    const avgScore = calculateWeightedAverageFromSets(allSets);

    const allRepScores = filteredSessions.flatMap((s) => getAllSessionRepScores(s));
    const consistency = calculateScoreConsistency(allRepScores);

    // Session timeline points
    const sessionSeries = filteredSessions.map((s) => {
      const relevantSets =
        exerciseFilter === 'all' ? s.sets : s.sets.filter((st) => st.exerciseId === exerciseFilter);
      const reps = relevantSets.reduce((sum, st) => sum + st.validReps, 0);
      const score = calculateWeightedAverageFromSets(relevantSets);
      return {
        date: new Date(s.startedAt).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        score,
        reps,
        minutes: Math.round((s.durationSeconds / 60) * 10) / 10,
      };
    });

    // Weekly frequency bucket
    const weekBuckets = new Map<string, { week: string; workouts: number; reps: number }>();
    for (const s of filteredSessions) {
      const d = new Date(s.startedAt);
      const day = d.getDay();
      const diffToMonday = (day + 6) % 7;
      const monday = new Date(d);
      monday.setDate(d.getDate() - diffToMonday);
      const key = monday.toISOString().slice(0, 10);
      const label = monday.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const current = weekBuckets.get(key) ?? { week: label, workouts: 0, reps: 0 };
      current.workouts += 1;
      current.reps += s.validReps;
      weekBuckets.set(key, current);
    }

    // Personal bests per exercise
    const personalBests: Array<{
      exerciseId: ExerciseId;
      name: string;
      bestRepScore: number;
      bestSessionAvg: number;
      totalReps: number;
    }> = [];

    for (const ex of EXERCISE_LIST.filter((e) => e.aiSupported)) {
      const exSets = sessions.flatMap((s) => s.sets.filter((st) => st.exerciseId === ex.id));
      if (exSets.length === 0) continue;
      const repScores = exSets.flatMap((st) => st.repScores.map((r) => r.formScore));
      const bestRepScore = repScores.length > 0 ? Math.max(...repScores) : 0;
      const bestSessionAvg = Math.max(...exSets.map((st) => st.averageScore));
      const exTotalReps = exSets.reduce((sum, st) => sum + st.validReps, 0);
      personalBests.push({
        exerciseId: ex.id,
        name: ex.shortName,
        bestRepScore: Math.round(bestRepScore),
        bestSessionAvg: Math.round(bestSessionAvg * 10) / 10,
        totalReps: exTotalReps,
      });
    }

    return {
      totalReps,
      totalDurationSec,
      avgScore,
      consistency,
      sessionSeries,
      weeklyFrequency: Array.from(weekBuckets.values()),
      personalBests,
    };
  }, [exerciseFilter, filteredSessions, sessions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Progress Analytics</h1>
          <p className="mt-1 text-sm text-muted">
            Longitudinal form quality, repetition volume, and consistency derived from saved sessions.
          </p>
        </div>

        {/* Date & Exercise Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Date Range Filter"
            className="inline-flex rounded-control border border-border-strong bg-surface p-1"
          >
            {(
              [
                { key: '7d', label: '7D' },
                { key: '30d', label: '30D' },
                { key: '90d', label: '90D' },
                { key: 'all', label: 'All' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDateRange(opt.key)}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  dateRange === opt.key
                    ? 'bg-primary text-bg'
                    : 'text-muted hover:text-text'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by exercise"
            value={exerciseFilter}
            onChange={(e) => setExerciseFilter(e.target.value as 'all' | ExerciseId)}
            className="rounded-control border border-border-strong bg-surface px-3 py-2 text-xs text-text focus:border-primary focus:outline-none"
          >
            <option value="all">All Exercises</option>
            {EXERCISE_LIST.filter((e) => e.aiSupported).map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-card border border-error/30 bg-error/10 p-4 text-sm text-error">
          {error}
        </div>
      )}

      {!loading && filteredSessions.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No saved sessions in this filter window"
          description={
            sessions.length === 0
              ? 'Complete and save your first coached workout to unlock form score trends and personal bests.'
              : 'Try expanding the date range or switching back to All Exercises.'
          }
          action={
            <Link to="/coach/squats" className="aura-btn-primary">
              Start a Workout
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Sessions Completed"
              value={filteredSessions.length}
              subtext="Saved sessions in range"
              icon={Activity}
              accent="primary"
            />
            <MetricCard
              label="Rep-Weighted Form Avg"
              value={`${analytics.avgScore}/100`}
              subtext={`Consistency index: ${analytics.consistency}/100`}
              icon={Award}
              accent="success"
            />
            <MetricCard
              label="Total Valid Volume"
              value={analytics.totalReps}
              subtext={
                exerciseFilter === 'all'
                  ? 'Across all exercises'
                  : EXERCISES[exerciseFilter].shortName
              }
              icon={Repeat}
            />
            <MetricCard
              label="Total Time Trained"
              value={formatDurationHuman(analytics.totalDurationSec)}
              subtext="Active + rest workout duration"
              icon={Clock}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Average Form Score Trend */}
            <section className="aura-panel p-6 xl:col-span-7">
              <h2 className="text-base font-semibold text-text">Form Score Progression</h2>
              <p className="text-xs text-muted">
                Session-by-session rep-weighted average form score
              </p>

              <div className="mt-5 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={analytics.sessionSeries}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="auraScoreFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#B9F34A" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#B9F34A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(245,247,242,0.08)" />
                    <XAxis
                      dataKey="date"
                      stroke="#8B9588"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#8B9588"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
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
                    <Area
                      type="monotone"
                      dataKey="score"
                      name="Form Score"
                      stroke="#B9F34A"
                      strokeWidth={2.5}
                      fill="url(#auraScoreFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Weekly Frequency & Volume */}
            <section className="aura-panel p-6 xl:col-span-5">
              <h2 className="text-base font-semibold text-text">Weekly Workout Frequency</h2>
              <p className="text-xs text-muted">Completed sessions per calendar week</p>

              <div className="mt-5 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.weeklyFrequency}
                    margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(245,247,242,0.08)" />
                    <XAxis
                      dataKey="week"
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
                    <Bar
                      dataKey="workouts"
                      name="Workouts"
                      fill="#35C98A"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Repetition Volume & Duration Trends + Personal Bests */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="aura-panel p-6 xl:col-span-7">
              <h2 className="text-base font-semibold text-text">Repetition Volume Trend</h2>
              <p className="text-xs text-muted">Valid repetitions per session</p>

              <div className="mt-5 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.sessionSeries}
                    margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(245,247,242,0.08)" />
                    <XAxis
                      dataKey="date"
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
              </div>
            </section>

            <section className="aura-panel p-6 xl:col-span-5">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold text-text">Personal Bests</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Highest single-rep and set-average form scores achieved
              </p>

              <div className="mt-4 space-y-3">
                {analytics.personalBests.map((pb) => (
                  <div
                    key={pb.exerciseId}
                    className="flex items-center justify-between rounded-control border border-border bg-surface-subtle p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-text">{pb.name}</p>
                      <p className="text-xs text-muted">{pb.totalReps} lifetime valid reps</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-sm font-bold text-primary">
                        Best Rep: {pb.bestRepScore}/100
                      </p>
                      <p className="text-xs text-muted">Best Set Avg: {pb.bestSessionAvg}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
