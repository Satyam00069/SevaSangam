import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  RefreshCw,
  Repeat,
  Save,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/ui/EmptyState';
import { MetricCard } from '@/components/ui/MetricCard';
import { ScoreRing } from '@/components/ui/ScoreRing';
import { EXERCISES, PROTOTYPE_SCORING_DISCLAIMER } from '@/config/exercises';
import { useAuth } from '@/hooks/useAuth';
import { useWorkoutHistory } from '@/hooks/useWorkoutHistory';
import {
  calculateScoreConsistency,
  formatDurationHuman,
  getAllSessionRepScores,
  getScoreBadgeClass,
} from '@/lib/metrics';
import {
  buildLocalSessionRecord,
  fetchWorkoutSessionById,
  saveDraftToLocalCache,
  saveWorkoutSession,
} from '@/services/workoutService';
import type { ActiveWorkoutSummary, RepScoreRecord, WorkoutSessionRecord } from '@/types/workout';

export function WorkoutReportPage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isSupabaseReady } = useAuth();
  const { sessions, refresh } = useWorkoutHistory();

  const incomingSummary = (location.state as { workoutSummary?: ActiveWorkoutSummary } | null)
    ?.workoutSummary;

  const effectiveUserId = user?.id ?? (!isSupabaseReady ? 'local-preview-user' : null);

  const [reportSession, setReportSession] = useState<WorkoutSessionRecord | null>(() => {
    if (incomingSummary && effectiveUserId) {
      return buildLocalSessionRecord(effectiveUserId, incomingSummary);
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(Boolean(sessionId));
  const [saving, setSaving] = useState<boolean>(false);
  const [savedState, setSavedState] = useState<'unsaved' | 'saved_cloud' | 'saved_local' | 'error'>(
    sessionId ? 'saved_cloud' : 'unsaved'
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selectedRepIndex, setSelectedRepIndex] = useState<number>(0);

  // Load saved session when navigating to /report/:sessionId
  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    setLoading(true);

    const localMatch = sessions.find((s) => s.id === sessionId);
    if (localMatch) {
      setReportSession(localMatch);
      setSavedState(isSupabaseReady ? 'saved_cloud' : 'saved_local');
      setLoading(false);
      return;
    }

    fetchWorkoutSessionById(sessionId)
      .then((found) => {
        if (!active) return;
        setReportSession(found);
        setSavedState(found ? 'saved_cloud' : 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isSupabaseReady, sessionId, sessions]);

  const handleSaveSession = useCallback(async () => {
    if (!incomingSummary || !effectiveUserId || saving) return;
    if (savedState === 'saved_cloud' || savedState === 'saved_local') return;

    setSaving(true);
    setSaveError(null);
    const res = await saveWorkoutSession(effectiveUserId, incomingSummary);
    setSaving(false);

    if (res.error) {
      // Preserve draft locally so user never loses session data
      if (res.session) {
        saveDraftToLocalCache(effectiveUserId, res.session);
      }
      setSavedState('error');
      setSaveError(res.error);
    } else if (res.session) {
      setReportSession(res.session);
      setSavedState(res.savedToCloud ? 'saved_cloud' : 'saved_local');
      await refresh();
    }
  }, [effectiveUserId, incomingSummary, refresh, savedState, saving]);

  const allReps: Array<RepScoreRecord & { setNumber: number; exerciseId: string }> = useMemo(() => {
    if (!reportSession) return [];
    const list: Array<RepScoreRecord & { setNumber: number; exerciseId: string }> = [];
    for (const setItem of reportSession.sets) {
      for (const rep of setItem.repScores) {
        list.push({
          ...rep,
          setNumber: setItem.setNumber,
          exerciseId: setItem.exerciseId,
        });
      }
    }
    return list;
  }, [reportSession]);

  const chartData = useMemo(
    () =>
      allReps.map((r, idx) => ({
        label: `R${idx + 1}`,
        score: r.formScore,
        set: `Set ${r.setNumber}`,
      })),
    [allReps]
  );

  const insights = useMemo(() => {
    if (!reportSession) {
      return {
        strengths: [] as string[],
        mostFrequentCorrection: 'No reps recorded in this session.',
        consistency: 0,
        previousComparison: null as null | { delta: number; prevAvg: number; prevDate: string },
      };
    }

    const scores = getAllSessionRepScores(reportSession);
    const consistency = calculateScoreConsistency(scores);

    // Aggregate component averages & cue counts
    const compSums = new Map<string, { label: string; sum: number; count: number }>();
    const cueCounts = new Map<string, number>();

    for (const rep of allReps) {
      for (const c of rep.componentScores) {
        const entry = compSums.get(c.key) ?? { label: c.label, sum: 0, count: 0 };
        entry.sum += c.score;
        entry.count += 1;
        compSums.set(c.key, entry);
      }
      if (rep.feedback.primaryCue && rep.formScore < 85) {
        cueCounts.set(rep.feedback.primaryCue, (cueCounts.get(rep.feedback.primaryCue) ?? 0) + 1);
      }
    }

    const sortedComps = Array.from(compSums.values())
      .map((v) => ({ label: v.label, avg: Math.round(v.sum / Math.max(1, v.count)) }))
      .sort((a, b) => b.avg - a.avg);

    const strengths = sortedComps
      .filter((c) => c.avg >= 78)
      .slice(0, 3)
      .map((c) => `${c.label} averaged ${c.avg}/100`);

    const topCorrection = Array.from(cueCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];

    // Compare against the most recent earlier session matching the same primary exercise
    const primaryExercise = reportSession.sets[0]?.exerciseId;
    const previousSession = sessions.find(
      (s) =>
        s.id !== reportSession.id &&
        s.clientSubmissionId !== reportSession.clientSubmissionId &&
        new Date(s.startedAt).getTime() < new Date(reportSession.startedAt).getTime() &&
        (!primaryExercise || s.sets.some((st) => st.exerciseId === primaryExercise))
    );

    const previousComparison = previousSession
      ? {
          delta: Math.round((reportSession.averageScore - previousSession.averageScore) * 10) / 10,
          prevAvg: previousSession.averageScore,
          prevDate: new Date(previousSession.startedAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          }),
        }
      : null;

    return {
      strengths: strengths.length > 0 ? strengths : ['Consistent completion of repetitions'],
      mostFrequentCorrection:
        topCorrection ??
        (allReps.length > 0
          ? 'Technique remained steady across all repetitions — maintain current control.'
          : 'No completed reps recorded to evaluate.'),
      consistency,
      previousComparison,
    };
  }, [allReps, reportSession, sessions]);

  if (loading) {
    return (
      <div className="aura-panel p-10 text-center text-sm text-muted">
        Loading workout report…
      </div>
    );
  }

  if (!reportSession) {
    return (
      <EmptyState
        icon={Award}
        title="Workout report not found"
        description="Start a live workout session or select one of your saved workouts from the Dashboard."
        action={
          <Link to="/dashboard" className="aura-btn-primary">
            Return to Dashboard
          </Link>
        }
      />
    );
  }

  const selectedRep = allReps[selectedRepIndex] ?? allReps[0] ?? null;
  const primaryExId = reportSession.sets[0]?.exerciseId ?? 'squats';
  const exerciseName = EXERCISES[primaryExId]?.name ?? primaryExId;

  return (
    <div className="space-y-6">
      {/* Header & Save Bar */}
      <div className="aura-panel flex flex-col gap-4 p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Back to Dashboard"
            className="aura-btn-ghost border border-border px-3 py-2"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Workout Report
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">{exerciseName}</h1>
            <p className="mt-0.5 text-xs text-muted">
              {new Date(reportSession.startedAt).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {incomingSummary && savedState === 'unsaved' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSession}
              className="aura-btn-primary"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving Workout…' : 'Save Workout'}
            </button>
          )}

          {savedState === 'saved_cloud' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/35 bg-success/15 px-3 py-1.5 text-xs font-semibold text-success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved to Supabase
            </span>
          )}

          {savedState === 'saved_local' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/15 px-3 py-1.5 text-xs font-semibold text-primary">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved to Local Browser Storage
            </span>
          )}

          {savedState === 'error' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSession}
              className="aura-btn-secondary border-error/40 text-error"
            >
              <RefreshCw className="h-4 w-4" />
              Retry Cloud Save
            </button>
          )}

          <Link to="/dashboard" className="aura-btn-secondary">
            Return to Dashboard
          </Link>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-card border border-error/35 bg-error/10 p-4 text-xs text-error"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Cloud save failed — a draft copy was preserved locally.</p>
            <p className="mt-0.5 text-muted">{saveError}</p>
          </div>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Average Form Score"
          value={reportSession.validReps > 0 ? `${reportSession.averageScore}/100` : '—'}
          subtext={`Consistency: ${insights.consistency}/100 (rep-weighted)`}
          icon={Award}
          accent="primary"
        />
        <MetricCard
          label="Valid / Total Reps"
          value={`${reportSession.validReps} / ${reportSession.totalReps}`}
          subtext={`Best rep: ${reportSession.bestRepScore}/100`}
          icon={Repeat}
          accent="success"
        />
        <MetricCard
          label="Total Duration"
          value={formatDurationHuman(reportSession.durationSeconds)}
          subtext={`Active ${formatDurationHuman(reportSession.activeDurationSeconds)} · Rest ${formatDurationHuman(reportSession.restDurationSeconds)}`}
          icon={Clock}
        />
        <MetricCard
          label="vs Previous Session"
          value={
            insights.previousComparison
              ? `${insights.previousComparison.delta >= 0 ? '+' : ''}${insights.previousComparison.delta} pts`
              : 'Baseline'
          }
          subtext={
            insights.previousComparison
              ? `Previous avg ${insights.previousComparison.prevAvg} on ${insights.previousComparison.prevDate}`
              : 'First recorded session for comparison'
          }
          icon={
            insights.previousComparison && insights.previousComparison.delta < 0
              ? TrendingDown
              : TrendingUp
          }
        />
      </div>

      {/* Timeline Chart + Insights */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="aura-panel p-6 xl:col-span-7" aria-label="Rep-by-Rep Score Timeline">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-text">Rep-by-Rep Score Timeline</h2>
              <p className="text-xs text-muted">
                Track form consistency and fatigue across every completed repetition
              </p>
            </div>
            <ScoreRing score={reportSession.averageScore} size={64} strokeWidth={5} />
          </div>

          <div className="mt-4 h-64 w-full">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-control border border-dashed border-border bg-surface-subtle text-xs text-muted">
                No valid repetitions were completed during this session.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(245,247,242,0.08)" />
                  <XAxis
                    dataKey="label"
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
                  <Line
                    type="monotone"
                    dataKey="score"
                    name="Form Score"
                    stroke="#B9F34A"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#B9F34A', stroke: '#101410', strokeWidth: 1.5 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="aura-panel p-6 xl:col-span-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-text">Technique Summary</h2>
            <p className="mt-1 text-xs text-muted">
              Actionable patterns aggregated across your valid repetitions
            </p>
          </div>

          <div className="rounded-control border border-success/25 bg-success/10 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-success">
              Technique Strengths
            </h3>
            <ul className="mt-2 space-y-1 text-xs text-text">
              {insights.strengths.map((s, idx) => (
                <li key={idx}>• {s}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-control border border-warning/25 bg-warning/10 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-warning">
              Most Frequent Correction
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-text">
              {insights.mostFrequentCorrection}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">
              Set Breakdown
            </h3>
            <div className="space-y-2">
              {reportSession.sets.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-control border border-border bg-surface-subtle px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-text">
                      Set {s.setNumber} · {EXERCISES[s.exerciseId]?.shortName ?? s.exerciseId}
                    </span>
                    <p className="text-muted">
                      {s.validReps} valid reps · {formatDurationHuman(s.durationSeconds)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-semibold tabular-nums ${getScoreBadgeClass(
                      s.averageScore
                    )}`}
                  >
                    {Math.round(s.averageScore)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Interactive Rep Inspector */}
      {allReps.length > 0 && selectedRep && (
        <section className="aura-panel p-6" aria-label="Repetition Score Inspector">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-text">Explainable Rep Inspector</h2>
              <p className="text-xs text-muted">
                Select any repetition to inspect why its form score was awarded
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allReps.map((r, idx) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRepIndex(idx)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
                    idx === selectedRepIndex
                      ? 'border-primary bg-primary text-bg'
                      : getScoreBadgeClass(r.formScore)
                  }`}
                >
                  S{r.setNumber}·R{r.repNumber}: {r.formScore}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-control border border-border bg-surface-subtle p-5 lg:col-span-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted">
                    Set {selectedRep.setNumber} · Rep #{selectedRep.repNumber}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-text">
                    {selectedRep.feedback.primaryCue}
                  </p>
                </div>
                <ScoreRing score={selectedRep.formScore} size={80} strokeWidth={7} />
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                {selectedRep.feedback.summary}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8">
              {selectedRep.componentScores.map((comp) => (
                <div
                  key={comp.key}
                  className="rounded-control border border-border bg-surface-subtle p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-text">
                      {comp.label}{' '}
                      <span className="font-normal text-muted">
                        ({Math.round(comp.weight * 100)}%)
                      </span>
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${getScoreBadgeClass(
                        comp.score
                      )}`}
                    >
                      {comp.score}/100
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{comp.explanation}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <p className="text-center text-xs text-muted">{PROTOTYPE_SCORING_DISCLAIMER}</p>
    </div>
  );
}
