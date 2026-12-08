import { describe, expect, it } from 'vitest';
import { BicepCurlAnalyzer, scoreBicepCurlRep } from '@/exercises/bicepCurlAnalyzer';
import { PushupAnalyzer, scorePushupRep } from '@/exercises/pushupAnalyzer';
import { SquatAnalyzer, scoreSquatRep } from '@/exercises/squatAnalyzer';
import { LandmarkIndex, type PoseFrame, type PoseLandmark } from '@/types/pose';

function makeSquatPose(kneeAngleDeg: number, torsoLeanDeg: number, visibility = 0.95): PoseLandmark[] {
  const arr: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility,
    presence: visibility,
  }));

  // Place knee at (0.45, 0.72), ankle straight down at (0.45, 0.90)
  // Compute hip position from kneeAngleDeg
  const thighLen = 0.2;
  const rad = (kneeAngleDeg * Math.PI) / 180;
  // Ankle vector from knee is (0, +1). Hip vector from knee rotated by (180 - kneeAngleDeg)?
  // Actually angle at knee between thigh (knee->hip) and shin (knee->ankle=(0,1)):
  // cos(theta) = (dx*0 + dy*1) / L => dy = L * cos(theta), dx = -L * sin(theta)
  const hipX = 0.45 - thighLen * Math.sin(rad);
  const hipY = 0.72 + thighLen * Math.cos(rad);

  const torsoLen = 0.24;
  const leanRad = (torsoLeanDeg * Math.PI) / 180;
  const shoulderX = hipX + torsoLen * Math.sin(leanRad);
  const shoulderY = hipY - torsoLen * Math.cos(leanRad);

  arr[LandmarkIndex.NOSE] = { x: shoulderX, y: Math.max(0.08, shoulderY - 0.1), z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_SHOULDER] = { x: shoulderX - 0.06, y: shoulderY, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_SHOULDER] = { x: shoulderX + 0.06, y: shoulderY, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_HIP] = { x: hipX - 0.05, y: hipY, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_HIP] = { x: hipX + 0.05, y: hipY, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_KNEE] = { x: 0.45 - 0.05, y: 0.72, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_KNEE] = { x: 0.45 + 0.05, y: 0.72, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_ANKLE] = { x: 0.45 - 0.05, y: 0.9, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_ANKLE] = { x: 0.45 + 0.05, y: 0.9, z: 0, visibility, presence: visibility };

  return arr;
}

describe('Exercise scoring and analyzers', () => {
  it('scores deep balanced squats significantly higher than shallow forward-leaning squats', () => {
    const greatSquat = scoreSquatRep({
      repNumber: 1,
      setNumber: 1,
      minKneeAngleDeg: 88,
      maxKneeAngleDeg: 170,
      peakTorsoLeanDeg: 22,
      minKneeToAnkleRatio: 0.98,
      repDurationMs: 2400,
      eccentricMs: 1400,
      concentricMs: 1000,
      timestampMs: 2400,
    });

    const poorSquat = scoreSquatRep({
      repNumber: 2,
      setNumber: 1,
      minKneeAngleDeg: 116,
      maxKneeAngleDeg: 152,
      peakTorsoLeanDeg: 54,
      minKneeToAnkleRatio: 0.68,
      repDurationMs: 950,
      eccentricMs: 450,
      concentricMs: 500,
      timestampMs: 4000,
    });

    expect(greatSquat.formScore).toBeGreaterThanOrEqual(90);
    expect(poorSquat.formScore).toBeLessThan(60);
    expect(greatSquat.componentScores).toHaveLength(5);
    expect(poorSquat.feedback.primaryCue.length).toBeGreaterThan(5);
  });

  it('SquatAnalyzer counts a valid synthetic squat rep and ignores low-confidence frames', () => {
    const analyzer = new SquatAnalyzer();

    // Low confidence frames must never trigger rep scoring
    const lowConfFrame: PoseFrame = {
      landmarks: makeSquatPose(90, 20, 0.2),
      timestampMs: 100,
    };
    const lowRes = analyzer.processFrame(lowConfFrame, 1);
    expect(lowRes.confidence.isReliable).toBe(false);
    expect(lowRes.completedRep).toBeUndefined();

    // Feed realistic 24fps squat sequence (~2.5s total)
    const keyframes = [
      { angle: 172, count: 6 },  // standing
      { angle: 150, count: 6 },  // starting descent
      { angle: 132, count: 8 },  // descending
      { angle: 92, count: 10 },  // bottom depth
      { angle: 130, count: 8 },  // ascending
      { angle: 172, count: 12 }, // standing lockout
    ];

    const completedReps = [];
    let t = 200;
    for (const kf of keyframes) {
      for (let i = 0; i < kf.count; i++) {
        t += 45;
        const res = analyzer.processFrame(
          { landmarks: makeSquatPose(kf.angle, 20, 0.95), timestampMs: t },
          1
        );
        if (res.completedRep) completedReps.push(res.completedRep);
      }
    }

    expect(completedReps).toHaveLength(1);
    expect(completedReps[0].isValid).toBe(true);
    expect(completedReps[0].formScore).toBeGreaterThanOrEqual(75);
  });

  it('PushupAnalyzer and scorePushupRep evaluate plank alignment and depth', () => {
    const good = scorePushupRep({
      repNumber: 1,
      setNumber: 1,
      minElbowAngleDeg: 88,
      maxElbowAngleDeg: 170,
      maxBodySagDeg: 4,
      repDurationMs: 2200,
      eccentricMs: 1200,
      concentricMs: 1000,
      timestampMs: 2200,
    });
    const sagged = scorePushupRep({
      repNumber: 2,
      setNumber: 1,
      minElbowAngleDeg: 110,
      maxElbowAngleDeg: 150,
      maxBodySagDeg: 28,
      repDurationMs: 1000,
      eccentricMs: 400,
      concentricMs: 600,
      timestampMs: 4000,
    });

    expect(good.formScore).toBeGreaterThan(sagged.formScore);
    expect(new PushupAnalyzer().exerciseId).toBe('pushups');
  });

  it('BicepCurlAnalyzer and scoreBicepCurlRep penalize torso swing and elbow drift', () => {
    const strictCurl = scoreBicepCurlRep({
      repNumber: 1,
      setNumber: 1,
      minElbowAngleDeg: 44,
      maxElbowAngleDeg: 166,
      maxElbowDriftRatio: 0.05,
      torsoSwingRangeDeg: 2,
      repDurationMs: 2400,
      eccentricMs: 1300,
      concentricMs: 1100,
      timestampMs: 2400,
    });
    const swingingCurl = scoreBicepCurlRep({
      repNumber: 2,
      setNumber: 1,
      minElbowAngleDeg: 66,
      maxElbowAngleDeg: 142,
      maxElbowDriftRatio: 0.34,
      torsoSwingRangeDeg: 19,
      repDurationMs: 1000,
      eccentricMs: 400,
      concentricMs: 600,
      timestampMs: 4000,
    });

    expect(strictCurl.formScore).toBeGreaterThan(85);
    expect(swingingCurl.formScore).toBeLessThan(60);
    expect(new BicepCurlAnalyzer().exerciseId).toBe('bicep_curls');
  });
});
