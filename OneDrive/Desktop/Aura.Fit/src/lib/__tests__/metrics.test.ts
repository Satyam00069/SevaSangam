import { describe, expect, it } from 'vitest';
import {
  calculateRepWeightedAverage,
  calculateScoreConsistency,
  calculateWeightedAverageFromSets,
  formatDuration,
  formatDurationHuman,
} from '@/lib/metrics';

describe('workout metrics calculations', () => {
  it('computes repetition-weighted average instead of unweighted set averages', () => {
    // Set 1: 2 reps averaging 90
    // Set 2: 8 reps averaging 70
    // Unweighted set average would be (90 + 70) / 2 = 80 (WRONG)
    // Rep-weighted average must be (2*90 + 8*70) / 10 = 740 / 10 = 74.0 (CORRECT)
    const weighted = calculateWeightedAverageFromSets([
      { validReps: 2, averageScore: 90 },
      { validReps: 8, averageScore: 70 },
    ]);
    expect(weighted).toBe(74);

    // Also verifies direct repScores take precedence
    const fromReps = calculateWeightedAverageFromSets([
      {
        validReps: 2,
        averageScore: 90,
        repScores: [{ formScore: 92 }, { formScore: 88 }],
      },
      {
        validReps: 8,
        averageScore: 70,
        repScores: Array.from({ length: 8 }, () => ({ formScore: 70 })),
      },
    ]);
    expect(fromReps).toBe(74);
  });

  it('computes score consistency and durations cleanly', () => {
    expect(calculateRepWeightedAverage([80, 90, 100])).toBe(90);
    expect(calculateScoreConsistency([85, 85, 85])).toBe(100);
    expect(calculateScoreConsistency([50, 100])).toBeLessThan(30);
    expect(formatDuration(125)).toBe('02:05');
    expect(formatDurationHuman(125)).toBe('2m 5s');
  });
});
