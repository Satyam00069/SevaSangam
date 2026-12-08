import { describe, expect, it } from 'vitest';
import { RepStateMachine } from '@/engine/repStateMachine';

const SQUAT_TEST_CONFIG = {
  extendedAngleDeg: 162,
  startDescentAngleDeg: 152,
  bottomMaxAngleDeg: 118,
  ascentEndAngleDeg: 158,
  hysteresisDeg: 6,
  minPhaseDurationMs: 100,
  minRepDurationMs: 800,
  debounceMs: 300,
};

function runAngleSequence(
  sm: RepStateMachine,
  samples: Array<{ angle: number; t: number }>
) {
  const completed: number[] = [];
  const incomplete: string[] = [];
  for (const s of samples) {
    const res = sm.update(s.angle, s.t);
    if (res.completedWindow) completed.push(res.completedWindow.repDurationMs);
    if (res.incompleteReason) incomplete.push(res.incompleteReason);
  }
  return { completed, incomplete };
}

describe('RepStateMachine', () => {
  it('completes a valid repetition through all phases', () => {
    const sm = new RepStateMachine(SQUAT_TEST_CONFIG);
    const { completed, incomplete } = runAngleSequence(sm, [
      { angle: 170, t: 0 },
      { angle: 150, t: 150 }, // starting
      { angle: 138, t: 320 }, // descending
      { angle: 95, t: 650 }, // bottom
      { angle: 130, t: 850 }, // ascending
      { angle: 165, t: 1150 }, // completed
    ]);

    expect(completed).toHaveLength(1);
    expect(incomplete).toHaveLength(0);
    expect(completed[0]).toBeGreaterThanOrEqual(800);
  });

  it('rejects partial/shallow reps without counting them', () => {
    const sm = new RepStateMachine(SQUAT_TEST_CONFIG);
    const { completed, incomplete } = runAngleSequence(sm, [
      { angle: 170, t: 0 },
      { angle: 150, t: 150 },
      { angle: 135, t: 320 },
      { angle: 130, t: 500 }, // never reaches <= 118
      { angle: 164, t: 900 }, // stands back up
    ]);

    expect(completed).toHaveLength(0);
    expect(incomplete).toHaveLength(1);
  });

  it('prevents duplicate counting under repeated phase-boundary oscillation and debounce', () => {
    const sm = new RepStateMachine(SQUAT_TEST_CONFIG);
    const { completed } = runAngleSequence(sm, [
      { angle: 170, t: 0 },
      { angle: 150, t: 150 },
      { angle: 140, t: 300 },
      // Oscillate near bottom threshold 118 +/- 4
      { angle: 116, t: 500 },
      { angle: 121, t: 620 }, // within hysteresis (118+6=124), stays in bottom
      { angle: 114, t: 740 },
      { angle: 132, t: 900 }, // ascending
      { angle: 165, t: 1150 }, // completed (1 rep)
      // Immediate fast bounce within 300ms debounce
      { angle: 148, t: 1250 },
      { angle: 165, t: 1350 },
    ]);

    expect(completed).toHaveLength(1);
  });

  it('compensates pause duration so paused time does not inflate rep duration', () => {
    const sm = new RepStateMachine(SQUAT_TEST_CONFIG);
    sm.update(170, 0);
    sm.update(150, 150);
    sm.update(138, 320);

    // Pause for 5 seconds mid-rep
    sm.setPaused(true, 400);
    const duringPause = sm.update(90, 2000);
    expect(duringPause.completedWindow).toBeUndefined();
    sm.setPaused(false, 5400);

    sm.update(95, 5600);
    sm.update(135, 5800);
    const done = sm.update(166, 6100);

    expect(done.completedWindow).toBeDefined();
    // Elapsed active rep duration should be ~1100ms, not 6100ms
    expect(done.completedWindow!.repDurationMs).toBeLessThan(1500);
  });
});
