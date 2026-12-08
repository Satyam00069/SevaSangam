import type { ComponentScore, ExerciseId, RepEvaluation, RepFeedback } from './exercise';

export interface UserProfile {
  id: string;
  username: string;
  heightCm: number | null;
  weightKg: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  unitSystem: 'metric' | 'imperial';
  preferredCameraId: string | null;
  mirrorCamera: boolean;
  showSkeletonOverlay: boolean;
  audioCuesEnabled: boolean;
  minConfidenceThreshold: number;
}

export interface RepScoreRecord {
  id: string;
  setId: string;
  repNumber: number;
  formScore: number;
  componentScores: ComponentScore[];
  feedback: RepFeedback;
  durationMs: number;
  createdAt: string;
}

export interface ExerciseSetRecord {
  id: string;
  sessionId: string;
  exerciseId: ExerciseId;
  setNumber: number;
  reps: number;
  validReps: number;
  averageScore: number;
  durationSeconds: number;
  repScores: RepScoreRecord[];
}

export interface WorkoutSessionRecord {
  id: string;
  userId: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  activeDurationSeconds: number;
  restDurationSeconds: number;
  totalReps: number;
  validReps: number;
  averageScore: number;
  bestRepScore: number;
  lowestRepScore: number;
  sets: ExerciseSetRecord[];
  clientSubmissionId?: string;
}

export interface ActiveWorkoutSummary {
  exerciseId: ExerciseId;
  startedAtIso: string;
  endedAtIso: string;
  totalDurationSeconds: number;
  activeDurationSeconds: number;
  restDurationSeconds: number;
  sets: Array<{
    setNumber: number;
    exerciseId: ExerciseId;
    durationSeconds: number;
    reps: RepEvaluation[];
    invalidAttemptsCount: number;
  }>;
  clientSubmissionId: string;
}

export interface PersonalBest {
  exerciseId: ExerciseId;
  bestRepScore: number;
  bestSessionAvg: number;
  maxRepsInSet: number;
  achievedAt: string;
}
