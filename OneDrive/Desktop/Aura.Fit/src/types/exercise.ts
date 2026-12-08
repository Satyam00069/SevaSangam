import type { PoseFrame, PoseConfidenceReport } from './pose';

export type ExerciseId =
  | 'squats'
  | 'pushups'
  | 'bicep_curls'
  | 'shoulder_press'
  | 'lunges';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type RequiredCameraView = 'Front or 45° angle' | 'Side profile (90°)' | 'Front view';

export type RepPhase =
  | 'idle'
  | 'starting'
  | 'descending'
  | 'bottom'
  | 'ascending'
  | 'completed';

export interface ScoringWeightConfig {
  key: string;
  label: string;
  weight: number; // 0..1, sum = 1
  description: string;
}

export interface SquatThresholds {
  standingKneeAngleDeg: number;
  startDescentKneeAngleDeg: number;
  bottomMaxKneeAngleDeg: number;
  idealDepthKneeAngleDeg: number;
  ascentEndKneeAngleDeg: number;
  hysteresisDeg: number;
  minPhaseDurationMs: number;
  minRepDurationMs: number;
  maxRepDurationMs: number;
  debounceMs: number;
  maxTorsoLeanDeg: number;
  idealTorsoLeanDeg: number;
  idealTempoMinMs: number;
  idealTempoMaxMs: number;
}

export interface PushupThresholds {
  plankTopElbowAngleDeg: number;
  startDescentElbowAngleDeg: number;
  bottomMaxElbowAngleDeg: number;
  idealDepthElbowAngleDeg: number;
  ascentEndElbowAngleDeg: number;
  hysteresisDeg: number;
  minPhaseDurationMs: number;
  minRepDurationMs: number;
  debounceMs: number;
  maxBodySagDeg: number;
  idealTempoMinMs: number;
  idealTempoMaxMs: number;
}

export interface BicepCurlThresholds {
  extendedMinElbowAngleDeg: number;
  startFlexionElbowAngleDeg: number;
  peakMaxElbowAngleDeg: number;
  idealPeakElbowAngleDeg: number;
  returnExtensionElbowAngleDeg: number;
  hysteresisDeg: number;
  minPhaseDurationMs: number;
  minRepDurationMs: number;
  debounceMs: number;
  maxElbowDriftRatio: number;
  maxTorsoSwingDeg: number;
  idealTempoMinMs: number;
  idealTempoMaxMs: number;
}

export interface ExerciseScoringConfig {
  weights: ScoringWeightConfig[];
  thresholds: SquatThresholds | PushupThresholds | BicepCurlThresholds | Record<string, number>;
  disclaimer: string;
}

export interface ExerciseDefinition {
  id: ExerciseId;
  name: string;
  shortName: string;
  targetMuscles: string[];
  difficulty: DifficultyLevel;
  requiredCameraAngle: RequiredCameraView;
  cameraSetupGuide: string;
  instructions: string[];
  techniqueChecks: string[];
  aiSupported: boolean;
  supportStatusLabel: string;
  defaultTargetReps: number;
  defaultSets: number;
  scoringConfig: ExerciseScoringConfig;
}

export type ComponentStatus = 'strong' | 'good' | 'needs_work';

export interface ComponentScore {
  key: string;
  label: string;
  score: number; // 0-100
  weight: number; // 0-1
  weightedPoints: number;
  status: ComponentStatus;
  explanation: string;
}

export interface RepFeedback {
  primaryCue: string;
  cues: string[];
  strengths: string[];
  summary: string;
}

export interface RepEvaluation {
  id: string;
  repNumber: number;
  setNumber: number;
  exerciseId: ExerciseId;
  isValid: boolean;
  invalidReason?: string;
  formScore: number; // 0-100
  componentScores: ComponentScore[];
  feedback: RepFeedback;
  durationMs: number;
  eccentricMs: number;
  concentricMs: number;
  minPrimaryAngleDeg: number;
  maxPrimaryAngleDeg: number;
  timestampMs: number;
}

export interface InvalidAttemptEvent {
  reason: string;
  cue: string;
  timestampMs: number;
}

export interface MovementAnalysisFrame {
  phase: RepPhase;
  primaryAngleDeg: number | null;
  secondaryMetricDeg: number | null;
  repProgress: number; // 0..1
  liveCue: string;
  confidence: PoseConfidenceReport;
  completedRep?: RepEvaluation;
  invalidAttempt?: InvalidAttemptEvent;
}

export interface ExerciseAnalyzer {
  readonly exerciseId: ExerciseId;
  processFrame(frame: PoseFrame, setNumber: number): MovementAnalysisFrame;
  reset(): void;
  setPaused(paused: boolean): void;
}
