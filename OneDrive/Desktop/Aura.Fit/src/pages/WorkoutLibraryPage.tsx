import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, Clock, Dumbbell, Play, Sparkles } from 'lucide-react';
import { EXERCISE_LIST } from '@/config/exercises';

export function WorkoutLibraryPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Workout Library</h1>
          <p className="mt-1 text-sm text-muted">
            Select an AI-supported movement to launch live webcam coaching and rep-by-rep form scoring.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-xs text-muted">
          <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>3 AI-calibrated exercises active · 2 in calibration</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {EXERCISE_LIST.map((exercise) => {
          const difficultyColor =
            exercise.difficulty === 'Beginner'
              ? 'border-success/30 bg-success/10 text-success'
              : exercise.difficulty === 'Intermediate'
                ? 'border-warning/30 bg-warning/10 text-warning'
                : 'border-error/30 bg-error/10 text-error';

          return (
            <article
              key={exercise.id}
              className="aura-panel flex flex-col justify-between p-6 transition-colors hover:border-border-strong"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-text">{exercise.name}</h2>
                      {exercise.aiSupported ? (
                        <span className="rounded-full border border-primary/35 bg-primary/15 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          AI Supported
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-surface-elevated px-2.5 py-0.5 text-[11px] font-medium text-muted">
                          <Clock className="h-3 w-3" />
                          Coming Soon
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Target: {exercise.targetMuscles.join(' · ')}
                    </p>
                  </div>

                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${difficultyColor}`}
                  >
                    {exercise.difficulty}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4 rounded-control border border-border bg-surface-subtle px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text">
                    <Camera className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <strong className="font-medium">Camera Angle:</strong> {exercise.requiredCameraAngle}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                    Default: {exercise.defaultSets} × {exercise.defaultTargetReps} reps
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Execution
                    </h3>
                    <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-text/90">
                      {exercise.instructions.map((step, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-semibold text-primary">{i + 1}.</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Key Technique Checks
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted">
                      {exercise.techniqueChecks.map((check, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success"
                            aria-hidden="true"
                          />
                          <span>{check}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-4">
                <p className="text-xs text-muted">{exercise.supportStatusLabel}</p>
                {exercise.aiSupported ? (
                  <Link to={`/coach/${exercise.id}`} className="aura-btn-primary shrink-0">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    Start Coaching
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="aura-btn-secondary shrink-0"
                    title="Detector and scoring calibration in progress"
                  >
                    Detector Coming Soon
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
