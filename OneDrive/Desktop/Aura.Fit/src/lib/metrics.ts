import type { RepEvaluation } from '@/types/exercise';
import type { WorkoutSessionRecord } from '@/types/workout';

/**
 * Computes repetition-weighted average score across a list of scores.
 * Never averages set averages unweighted when sets have different rep counts.
 */
export function calculateRepWeightedAverage(scores: number[]): number {
  if (scores.length === 0) return 0;
  const total = scores.reduce((sum, score) => sum + score, 0);
  return Math.round((total / scores.length) * 10) / 10;
}

/**
 * Computes workout-level weighted average directly from sets by weighting each set's
 * average score by its valid rep count (or directly from underlying rep scores if present).
 */
export function calculateWeightedAverageFromSets(
  sets: Array<{ validReps: number; averageScore: number; repScores?: Array<{ formScore: number }> }>
): number {
  const allRepScores: number[] = [];
  for (const s of sets) {
    if (s.repScores && s.repScores.length > 0) {
      for (const r of s.repScores) {
        allRepScores.push(r.formScore);
      }
    }
  }
  if (allRepScores.length > 0) {
    return calculateRepWeightedAverage(allRepScores);
  }

  let weightedSum = 0;
  let totalWeight = 0;
  for (const s of sets) {
    if (s.validReps > 0) {
      weightedSum += s.averageScore * s.validReps;
      totalWeight += s.validReps;
    }
  }
  if (totalWeight === 0) return 0;
  return Math.round((weightedSum / totalWeight) * 10) / 10;
}

export function calculateScoreConsistency(scores: number[]): number {
  if (scores.length <= 1) return scores.length === 1 ? 100 : 0;
  const mean = scores.reduce((acc, s) => acc + s, 0) / scores.length;
  const variance =
    scores.reduce((acc, s) => acc + (s - mean) * (s - mean), 0) / scores.length;
  const stdDev = Math.sqrt(variance);
  // 0 stdDev => 100 consistency; 25+ stdDev => 0 consistency
  return Math.max(0, Math.min(100, Math.round(100 - stdDev * 4)));
}

export function summarizeRepScores(reps: RepEvaluation[]): {
  validCount: number;
  averageScore: number;
  bestScore: number;
  lowestScore: number;
  consistency: number;
} {
  const validReps = reps.filter((r) => r.isValid);
  const scores = validReps.map((r) => r.formScore);
  if (scores.length === 0) {
    return {
      validCount: 0,
      averageScore: 0,
      bestScore: 0,
      lowestScore: 0,
      consistency: 0,
    };
  }
  return {
    validCount: validReps.length,
    averageScore: calculateRepWeightedAverage(scores),
    bestScore: Math.max(...scores),
    lowestScore: Math.min(...scores),
    consistency: calculateScoreConsistency(scores),
  };
}

export function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  if (clamped < 60) return `${clamped}s`;
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

export function getScoreColorClass(score: number): string {
  if (score >= 82) return 'text-success';
  if (score >= 65) return 'text-warning';
  return 'text-error';
}

export function getScoreBadgeClass(score: number): string {
  if (score >= 82) return 'bg-success/15 text-success border-success/30';
  if (score >= 65) return 'bg-warning/15 text-warning border-warning/30';
  return 'bg-error/15 text-error border-error/30';
}

export function getScoreLabel(score: number): string {
  if (score >= 88) return 'Excellent';
  if (score >= 76) return 'Strong';
  if (score >= 62) return 'Developing';
  return 'Needs Focus';
}

export function getAllSessionRepScores(session: WorkoutSessionRecord): number[] {
  const scores: number[] = [];
  for (const set of session.sets) {
    for (const rep of set.repScores) {
      scores.push(rep.formScore);
    }
  }
  return scores;
}
