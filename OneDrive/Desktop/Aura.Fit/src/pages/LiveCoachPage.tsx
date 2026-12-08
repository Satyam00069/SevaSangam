import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  Square,
  Timer,
} from 'lucide-react';
import { ScoreRing } from '@/components/ui/ScoreRing';
import { EXERCISES, PROTOTYPE_SCORING_DISCLAIMER } from '@/config/exercises';
import { useCamera } from '@/hooks/useCamera';
import { usePoseCoach } from '@/hooks/usePoseCoach';
import { calculateRepWeightedAverage, formatDuration, getScoreBadgeClass } from '@/lib/metrics';
import { loadPreferences, savePreferences } from '@/lib/preferences';
import type { ExerciseId, RepEvaluation } from '@/types/exercise';
import type { ActiveWorkoutSummary } from '@/types/workout';

interface SetAccumulator {
  setNumber: number;
  exerciseId: ExerciseId;
  durationSeconds: number;
  reps: RepEvaluation[];
  invalidAttemptsCount: number;
}

export function LiveCoachPage() {
  const { exerciseId: paramExerciseId } = useParams<{ exerciseId?: string }>();
  const navigate = useNavigate();

  const exerciseId: ExerciseId =
    paramExerciseId && paramExerciseId in EXERCISES
      ? (paramExerciseId as ExerciseId)
      : 'squats';
  const exercise = EXERCISES[exerciseId];

  const prefsInitial = useMemo(() => loadPreferences(), []);
  const [mirror, setMirror] = useState(prefsInitial.mirrorCamera);
  const [showSkeleton, setShowSkeleton] = useState(prefsInitial.showSkeletonOverlay);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const {
    videoRef,
    status: cameraStatus,
    errorMessage: cameraError,
    devices,
    selectedDeviceId,
    startCamera,
    stopCamera,
    switchCamera,
  } = useCamera(prefsInitial.preferredCameraId);

  // Workout session state
  const [sessionState, setSessionState] = useState<'setup' | 'active' | 'paused' | 'resting'>('setup');
  const [startedAtIso, setStartedAtIso] = useState<string | null>(null);
  const [currentSetNumber, setCurrentSetNumber] = useState(1);
  const [completedSets, setCompletedSets] = useState<SetAccumulator[]>([]);
  const [currentSetReps, setCurrentSetReps] = useState<RepEvaluation[]>([]);
  const [currentSetInvalidCount, setCurrentSetInvalidCount] = useState(0);
  const [currentSetElapsedSec, setCurrentSetElapsedSec] = useState(0);
  const [activeDurationSec, setActiveDurationSec] = useState(0);
  const [restDurationSec, setRestDurationSec] = useState(0);
  const [recentInvalidNotice, setRecentInvalidNotice] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);

  const handleRepCompleted = useCallback((rep: RepEvaluation) => {
    setCurrentSetReps((prev) => [...prev, rep]);
    setRecentInvalidNotice(null);
  }, []);

  const handleInvalidAttempt = useCallback((reason: string) => {
    setCurrentSetInvalidCount((c) => c + 1);
    setRecentInvalidNotice(reason);
  }, []);

  const {
    modelState,
    modelError,
    analysis,
    fps,
    retryModelLoad,
    resetAnalyzer,
  } = usePoseCoach({
    videoRef,
    canvasRef,
    exerciseId,
    cameraReady: cameraStatus === 'ready',
    isActive: sessionState === 'active',
    isPaused: sessionState !== 'active',
    setNumber: currentSetNumber,
    showSkeleton,
    mirror,
    onRepCompleted: handleRepCompleted,
    onInvalidAttempt: handleInvalidAttempt,
  });

  // Update persisted camera preferences
  useEffect(() => {
    const current = loadPreferences();
    savePreferences({
      ...current,
      mirrorCamera: mirror,
      showSkeletonOverlay: showSkeleton,
      preferredCameraId: selectedDeviceId,
    });
  }, [mirror, showSkeleton, selectedDeviceId]);

  // Workout clock: ticks once per second while session is running
  useEffect(() => {
    if (sessionState === 'setup') return;
    const interval = window.setInterval(() => {
      if (sessionState === 'active') {
        setActiveDurationSec((s) => s + 1);
        setCurrentSetElapsedSec((s) => s + 1);
      } else if (sessionState === 'resting') {
        setRestDurationSec((s) => s + 1);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [sessionState]);

  // Clear invalid-rep notice after 4 seconds
  useEffect(() => {
    if (!recentInvalidNotice) return;
    const t = window.setTimeout(() => setRecentInvalidNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [recentInvalidNotice]);

  // Reset session when switching exercises
  useEffect(() => {
    setSessionState('setup');
    setStartedAtIso(null);
    setCurrentSetNumber(1);
    setCompletedSets([]);
    setCurrentSetReps([]);
    setCurrentSetInvalidCount(0);
    setCurrentSetElapsedSec(0);
    setActiveDurationSec(0);
    setRestDurationSec(0);
    resetAnalyzer();
  }, [exerciseId, resetAnalyzer]);

  const handleStartWorkout = () => {
    resetAnalyzer();
    setStartedAtIso(new Date().toISOString());
    setSessionState('active');
    setCurrentSetNumber(1);
    setCompletedSets([]);
    setCurrentSetReps([]);
    setCurrentSetInvalidCount(0);
    setCurrentSetElapsedSec(0);
    setActiveDurationSec(0);
    setRestDurationSec(0);
  };

  const handleFinishSetAndRest = () => {
    setCompletedSets((prev) => [
      ...prev,
      {
        setNumber: currentSetNumber,
        exerciseId,
        durationSeconds: currentSetElapsedSec,
        reps: currentSetReps,
        invalidAttemptsCount: currentSetInvalidCount,
      },
    ]);
    setCurrentSetNumber((n) => n + 1);
    setCurrentSetReps([]);
    setCurrentSetInvalidCount(0);
    setCurrentSetElapsedSec(0);
    resetAnalyzer();
    setSessionState('resting');
  };

  const handleStartNextSet = () => {
    resetAnalyzer();
    setSessionState('active');
  };

  const handleEndWorkout = () => {
    const finalSets: SetAccumulator[] = [...completedSets];
    if (currentSetReps.length > 0 || currentSetElapsedSec > 0 || finalSets.length === 0) {
      finalSets.push({
        setNumber: currentSetNumber,
        exerciseId,
        durationSeconds: currentSetElapsedSec,
        reps: currentSetReps,
        invalidAttemptsCount: currentSetInvalidCount,
      });
    }

    stopCamera();

    const summary: ActiveWorkoutSummary = {
      exerciseId,
      startedAtIso: startedAtIso ?? new Date().toISOString(),
      endedAtIso: new Date().toISOString(),
      totalDurationSeconds: activeDurationSec + restDurationSec,
      activeDurationSeconds: activeDurationSec,
      restDurationSeconds: restDurationSec,
      sets: finalSets,
      clientSubmissionId: crypto.randomUUID
        ? crypto.randomUUID()
        : `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    };

    navigate('/report', { state: { workoutSummary: summary } });
  };

  const currentSetAvgScore = useMemo(
    () => calculateRepWeightedAverage(currentSetReps.map((r) => r.formScore)),
    [currentSetReps]
  );

  const latestRep = currentSetReps[currentSetReps.length - 1] ?? null;
  const totalSessionReps =
    completedSets.reduce((sum, s) => sum + s.reps.length, 0) + currentSetReps.length;

  const confidencePercent = analysis
    ? Math.round(analysis.confidence.overallConfidence * 100)
    : 0;
  const isPoseReliable = Boolean(analysis?.confidence.isReliable);

  if (!exercise.aiSupported) {
    return (
      <div className="aura-panel mx-auto max-w-2xl p-8 text-center">
        <h1 className="text-xl font-bold text-text">{exercise.name} — Coming Soon</h1>
        <p className="mt-2 text-sm text-muted">
          The movement state machine and form scoring thresholds for {exercise.shortName} are not
          yet calibrated. Select Squats, Push-ups, or Bicep Curls for live AI coaching.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/library" className="aura-btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Library
          </Link>
          <Link to="/coach/squats" className="aura-btn-primary">
            Launch Squat Coach
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/library"
            className="aura-btn-ghost border border-border px-3 py-2"
            aria-label="Back to Workout Library"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-text sm:text-xl">{exercise.name}</h1>
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                {exercise.requiredCameraAngle}
              </span>
            </div>
            <p className="text-xs text-muted">
              Set {currentSetNumber} · {sessionState === 'setup' ? 'Camera & Framing Check' : sessionState.toUpperCase()}
            </p>
          </div>
        </div>

        {/* Camera & Overlay Quick Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {devices.length > 0 && (
            <select
              aria-label="Select camera"
              value={selectedDeviceId ?? ''}
              onChange={(e) => {
                if (e.target.value) void switchCamera(e.target.value);
              }}
              className="rounded-control border border-border-strong bg-surface px-3 py-2 text-xs text-text focus:border-primary focus:outline-none"
            >
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setMirror((m) => !m)}
            aria-pressed={mirror}
            className="aura-btn-secondary px-3 py-2 text-xs"
            title="Mirror webcam feed"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            Mirror
          </button>

          <button
            type="button"
            onClick={() => setShowSkeleton((s) => !s)}
            aria-pressed={showSkeleton}
            className="aura-btn-secondary px-3 py-2 text-xs"
            title="Toggle pose skeleton overlay"
          >
            {showSkeleton ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Skeleton
          </button>
        </div>
      </div>

      {/* Main 65% / 35% Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left ~65% Camera + Pose Overlay */}
        <section
          aria-label="Live Camera Preview"
          className="aura-panel relative overflow-hidden lg:col-span-8 flex flex-col"
        >
          <div className="relative aspect-video w-full bg-[#090C09] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-contain ${mirror ? '-scale-x-100' : ''} ${
                cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {/* Status Pill Top-Left */}
            <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md ${
                  cameraStatus !== 'ready'
                    ? 'border-border-strong bg-bg/80 text-muted'
                    : isPoseReliable
                      ? 'border-success/40 bg-bg/80 text-success'
                      : 'border-warning/40 bg-bg/80 text-warning'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    cameraStatus !== 'ready'
                      ? 'bg-muted'
                      : isPoseReliable
                        ? 'bg-success'
                        : 'bg-warning'
                  }`}
                />
                {cameraStatus !== 'ready'
                  ? 'Camera Offline'
                  : isPoseReliable
                    ? `Tracking Locked (${confidencePercent}%)`
                    : `Framing / Confidence (${confidencePercent}%)`}
              </span>

              {cameraStatus === 'ready' && modelState === 'ready' && (
                <span className="rounded-full border border-border-strong bg-bg/80 px-2.5 py-1 text-[11px] font-medium text-muted backdrop-blur-md tabular-nums">
                  {fps} FPS · {analysis?.phase ?? 'idle'}
                </span>
              )}
            </div>

            {/* Model Loading Overlay */}
            {cameraStatus === 'ready' && modelState === 'loading' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-bg/75 backdrop-blur-sm p-6 text-center">
                <RefreshCw className="h-8 w-8 animate-spin text-primary" />
                <p className="mt-3 text-sm font-semibold text-text">
                  Loading on-device MediaPipe Pose Landmarker…
                </p>
                <p className="mt-1 text-xs text-muted">
                  First load caches the pose model locally in your browser.
                </p>
              </div>
            )}

            {/* Model Error Overlay */}
            {modelState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-bg/85 p-6 text-center">
                <AlertTriangle className="h-8 w-8 text-error" />
                <p className="mt-3 text-sm font-semibold text-text">Pose Model Unavailable</p>
                <p className="mt-1 max-w-md text-xs text-muted">{modelError}</p>
                <button
                  type="button"
                  onClick={() => void retryModelLoad()}
                  className="aura-btn-primary mt-4"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry Model Load
                </button>
              </div>
            )}

            {/* Pre-permission / Error Overlay */}
            {cameraStatus !== 'ready' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-card border border-border-strong bg-surface text-primary">
                  {cameraStatus === 'permission_denied' ||
                  cameraStatus === 'no_camera' ||
                  cameraStatus === 'disconnected' ||
                  cameraStatus === 'error' ||
                  cameraStatus === 'unsupported' ? (
                    <CameraOff className="h-7 w-7 text-error" />
                  ) : (
                    <Camera className="h-7 w-7" />
                  )}
                </div>

                <h2 className="mt-4 text-base font-semibold text-text">
                  {cameraStatus === 'requesting'
                    ? 'Requesting webcam permission…'
                    : cameraStatus === 'permission_denied'
                      ? 'Camera Permission Required'
                      : cameraStatus === 'no_camera'
                        ? 'No Camera Detected'
                        : cameraStatus === 'disconnected'
                          ? 'Camera Disconnected'
                          : cameraStatus === 'unsupported'
                            ? 'Browser Not Supported'
                            : 'Camera Setup & Positioning Check'}
                </h2>

                <p className="mt-2 max-w-md text-xs leading-relaxed text-muted">
                  {cameraError ?? exercise.cameraSetupGuide}
                </p>

                <div className="mt-4 flex items-center gap-2 rounded-control border border-border bg-surface/90 px-3.5 py-2 text-[11px] text-muted">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    Video stays strictly on your device. No raw frames are recorded or uploaded.
                  </span>
                </div>

                {cameraStatus !== 'unsupported' && (
                  <button
                    type="button"
                    disabled={cameraStatus === 'requesting'}
                    onClick={() => void startCamera(selectedDeviceId)}
                    className="aura-btn-primary mt-5"
                  >
                    <Camera className="h-4 w-4" />
                    {cameraStatus === 'idle'
                      ? 'Enable Camera & Check Framing'
                      : cameraStatus === 'requesting'
                        ? 'Waiting for permission…'
                        : 'Retry Camera'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Live Coaching Feedback Bar below Video */}
          <div className="border-t border-border bg-surface-subtle p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                {recentInvalidNotice ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                ) : !isPoseReliable && cameraStatus === 'ready' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                )}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {recentInvalidNotice
                      ? 'Incomplete Movement (Not Counted)'
                      : !isPoseReliable && cameraStatus === 'ready'
                        ? 'Occlusion / Framing Notice — Rep Scoring Paused'
                        : 'Live Coaching Cue'}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-text">
                    {recentInvalidNotice
                      ? recentInvalidNotice
                      : analysis?.liveCue ?? exercise.cameraSetupGuide}
                  </p>
                </div>
              </div>

              {/* Rep Progress Meter */}
              {cameraStatus === 'ready' && (
                <div className="w-full sm:w-44 shrink-0">
                  <div className="flex justify-between text-[11px] text-muted mb-1">
                    <span>Rep Depth</span>
                    <span className="tabular-nums">
                      {Math.round((analysis?.repProgress ?? 0) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-100"
                      style={{ width: `${Math.round((analysis?.repProgress ?? 0) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right ~35% Metrics & Controls Panel */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Session Controls */}
          <div className="aura-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-muted">
                <Timer className="h-4 w-4 text-primary" />
                <span>Workout Timer</span>
              </div>
              <span className="text-lg font-bold text-text tabular-nums">
                {formatDuration(activeDurationSec + restDurationSec)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-control border border-border bg-surface-subtle px-3 py-2">
                <span className="text-muted">Active</span>
                <p className="mt-0.5 font-semibold text-text tabular-nums">
                  {formatDuration(activeDurationSec)}
                </p>
              </div>
              <div className="rounded-control border border-border bg-surface-subtle px-3 py-2">
                <span className="text-muted">Rest</span>
                <p className="mt-0.5 font-semibold text-text tabular-nums">
                  {formatDuration(restDurationSec)}
                </p>
              </div>
            </div>

            {sessionState === 'setup' ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={cameraStatus !== 'ready' || modelState !== 'ready'}
                  onClick={handleStartWorkout}
                  className="aura-btn-primary w-full"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Set 1
                </button>
                {cameraStatus === 'ready' && !isPoseReliable && (
                  <p className="text-[11px] text-warning">
                    Tip: Step back until the status badge turns green (“Tracking Locked”) before
                    starting.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  {sessionState === 'active' ? (
                    <button
                      type="button"
                      onClick={() => setSessionState('paused')}
                      className="aura-btn-secondary w-full"
                    >
                      <Pause className="h-4 w-4" />
                      Pause
                    </button>
                  ) : sessionState === 'paused' ? (
                    <button
                      type="button"
                      onClick={() => setSessionState('active')}
                      className="aura-btn-primary w-full"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartNextSet}
                      className="aura-btn-primary w-full"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Start Set {currentSetNumber}
                    </button>
                  )}

                  {sessionState !== 'resting' ? (
                    <button
                      type="button"
                      onClick={handleFinishSetAndRest}
                      className="aura-btn-secondary w-full"
                    >
                      <SkipForward className="h-4 w-4" />
                      Next Set
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleEndWorkout}
                      className="aura-btn-secondary border-error/40 text-error hover:bg-error/10 w-full"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      End
                    </button>
                  )}
                </div>

                {sessionState !== 'resting' && (
                  <button
                    type="button"
                    onClick={handleEndWorkout}
                    className="aura-btn-secondary border-error/35 text-error hover:border-error/60 hover:bg-error/10 w-full"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    End Workout & View Report
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Live Rep & Score Telemetry */}
          <div className="aura-panel p-5">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-control border border-border bg-surface-subtle p-3">
                <p className="text-[11px] uppercase tracking-wider text-muted">Set {currentSetNumber}</p>
                <p className="mt-1 text-2xl font-bold text-text tabular-nums">
                  {currentSetReps.length}
                </p>
                <p className="text-[11px] text-muted">valid reps</p>
              </div>
              <div className="rounded-control border border-border bg-surface-subtle p-3">
                <p className="text-[11px] uppercase tracking-wider text-muted">Set Avg</p>
                <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
                  {currentSetReps.length > 0 ? Math.round(currentSetAvgScore) : '—'}
                </p>
                <p className="text-[11px] text-muted">out of 100</p>
              </div>
              <div className="rounded-control border border-border bg-surface-subtle p-3">
                <p className="text-[11px] uppercase tracking-wider text-muted">Total</p>
                <p className="mt-1 text-2xl font-bold text-text tabular-nums">
                  {totalSessionReps}
                </p>
                <p className="text-[11px] text-muted">session reps</p>
              </div>
            </div>

            {currentSetInvalidCount > 0 && (
              <p className="mt-2.5 text-center text-[11px] text-warning">
                {currentSetInvalidCount} incomplete movement
                {currentSetInvalidCount === 1 ? '' : 's'} filtered out
              </p>
            )}

            {/* Latest Rep Score Breakdown */}
            <div className="mt-5 border-t border-border pt-4">
              {latestRep ? (
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Rep #{latestRep.repNumber} Breakdown
                      </p>
                      <p className="mt-1 text-xs text-text">{latestRep.feedback.primaryCue}</p>
                    </div>
                    <ScoreRing score={latestRep.formScore} size={74} strokeWidth={6} />
                  </div>

                  <div className="mt-3 space-y-2">
                    {latestRep.componentScores.map((comp) => (
                      <div key={comp.key}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted">
                            {comp.label} ({Math.round(comp.weight * 100)}%)
                          </span>
                          <span className="font-semibold text-text tabular-nums">{comp.score}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
                          <div
                            className={`h-full rounded-full ${
                              comp.status === 'strong'
                                ? 'bg-success'
                                : comp.status === 'good'
                                  ? 'bg-warning'
                                  : 'bg-error'
                            }`}
                            style={{ width: `${comp.score}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-control border border-dashed border-border bg-surface-subtle p-4 text-center text-xs text-muted">
                  Complete your first valid {exercise.shortName.toLowerCase()} repetition to view
                  component-by-component form scores.
                </div>
              )}
            </div>

            {/* Recent Rep Pills */}
            {currentSetReps.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted mb-2">
                  This Set Timeline
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {currentSetReps.map((r) => (
                    <span
                      key={r.id}
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${getScoreBadgeClass(
                        r.formScore
                      )}`}
                      title={r.feedback.summary}
                    >
                      R{r.repNumber}: {r.formScore}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Exercise Guide */}
          <div className="aura-card p-4">
            <button
              type="button"
              onClick={() => setShowInstructions((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-semibold text-text"
            >
              <span>Technique Checklist & Disclaimer</span>
              <span className="text-primary">{showInstructions ? 'Hide' : 'Show'}</span>
            </button>
            {showInstructions && (
              <div className="mt-3 space-y-2 border-t border-border pt-3 text-xs text-muted">
                <ul className="space-y-1">
                  {exercise.techniqueChecks.map((check, i) => (
                    <li key={i}>• {check}</li>
                  ))}
                </ul>
                <p className="pt-2 text-[11px] leading-relaxed text-muted/80">
                  {PROTOTYPE_SCORING_DISCLAIMER}
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
