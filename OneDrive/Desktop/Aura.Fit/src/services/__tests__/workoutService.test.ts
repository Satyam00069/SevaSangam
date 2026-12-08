import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearLocalCachedSessions,
  fetchUserWorkoutSessions,
  saveWorkoutSession,
} from '@/services/workoutService';
import type { ActiveWorkoutSummary } from '@/types/workout';

function makeSummary(submissionId: string): ActiveWorkoutSummary {
  return {
    exerciseId: 'squats',
    startedAtIso: '2026-12-08T00:00:00.000Z',
    endedAtIso: '2026-12-08T00:03:00.000Z',
    totalDurationSeconds: 180,
    activeDurationSeconds: 150,
    restDurationSeconds: 30,
    clientSubmissionId: submissionId,
    sets: [
      {
        setNumber: 1,
        exerciseId: 'squats',
        durationSeconds: 150,
        invalidAttemptsCount: 1,
        reps: [
          {
            id: 'rep-1',
            repNumber: 1,
            setNumber: 1,
            exerciseId: 'squats',
            isValid: true,
            formScore: 88,
            componentScores: [],
            feedback: {
              primaryCue: 'Good depth.',
              cues: ['Good depth.'],
              strengths: ['Depth (92/100)'],
              summary: 'Scored 88/100',
            },
            durationMs: 2200,
            eccentricMs: 1200,
            concentricMs: 1000,
            minPrimaryAngleDeg: 90,
            maxPrimaryAngleDeg: 170,
            timestampMs: 2200,
          },
        ],
      },
    ],
  };
}

describe('workoutService local persistence & validation', () => {
  const userId = 'test-user-123';

  beforeEach(() => {
    clearLocalCachedSessions(userId);
  });

  it('saves and retrieves a valid workout session and prevents duplicate submissions', async () => {
    const summary = makeSummary('submission-uuid-0001');
    const res1 = await saveWorkoutSession(userId, summary);
    expect(res1.error).toBeNull();
    expect(res1.session?.validReps).toBe(1);
    expect(res1.session?.averageScore).toBe(88);

    // Second save with identical clientSubmissionId should not duplicate
    await saveWorkoutSession(userId, summary);
    const history = await fetchUserWorkoutSessions(userId);
    expect(history.sessions).toHaveLength(1);
  });

  it('rejects invalid empty workout payloads via Zod validation', async () => {
    const bad = makeSummary('bad-sub-123456');
    bad.sets = [];
    const res = await saveWorkoutSession(userId, bad);
    expect(res.session).toBeNull();
    expect(res.error).toBeTruthy();
  });
});
