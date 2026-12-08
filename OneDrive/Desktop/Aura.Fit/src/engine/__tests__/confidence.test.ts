import { describe, expect, it } from 'vitest';
import { evaluatePoseConfidence } from '@/engine/confidence';
import { LandmarkIndex, type PoseLandmark } from '@/types/pose';

function createBaseLandmarks(visibility = 0.95): PoseLandmark[] {
  const arr: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility,
    presence: visibility,
  }));

  // Set realistic full-body vertical span
  arr[LandmarkIndex.NOSE] = { x: 0.5, y: 0.15, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_SHOULDER] = { x: 0.42, y: 0.28, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_SHOULDER] = { x: 0.58, y: 0.28, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_HIP] = { x: 0.44, y: 0.52, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_HIP] = { x: 0.56, y: 0.52, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_KNEE] = { x: 0.44, y: 0.72, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_KNEE] = { x: 0.56, y: 0.72, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.LEFT_ANKLE] = { x: 0.44, y: 0.9, z: 0, visibility, presence: visibility };
  arr[LandmarkIndex.RIGHT_ANKLE] = { x: 0.56, y: 0.9, z: 0, visibility, presence: visibility };
  return arr;
}

describe('pose confidence gating', () => {
  const squatGroups = [
    [LandmarkIndex.LEFT_SHOULDER, LandmarkIndex.LEFT_HIP, LandmarkIndex.LEFT_KNEE, LandmarkIndex.LEFT_ANKLE],
    [LandmarkIndex.RIGHT_SHOULDER, LandmarkIndex.RIGHT_HIP, LandmarkIndex.RIGHT_KNEE, LandmarkIndex.RIGHT_ANKLE],
  ];

  it('marks well-framed high-confidence pose as reliable', () => {
    const report = evaluatePoseConfidence(createBaseLandmarks(0.95), squatGroups);
    expect(report.isReliable).toBe(true);
    expect(report.framingStatus).toBe('ok');
  });

  it('rejects empty landmarks when no person is detected', () => {
    const report = evaluatePoseConfidence([], squatGroups);
    expect(report.isReliable).toBe(false);
    expect(report.framingStatus).toBe('no_person');
  });

  it('rejects pose when required lower-body landmarks are occluded', () => {
    const lms = createBaseLandmarks(0.95);
    lms[LandmarkIndex.LEFT_KNEE].visibility = 0.2;
    lms[LandmarkIndex.RIGHT_KNEE].visibility = 0.2;
    lms[LandmarkIndex.LEFT_ANKLE].visibility = 0.2;
    lms[LandmarkIndex.RIGHT_ANKLE].visibility = 0.2;

    const report = evaluatePoseConfidence(lms, squatGroups);
    expect(report.isReliable).toBe(false);
    expect(report.framingStatus).toBe('low_confidence');
    expect(report.occludedLandmarks.length).toBeGreaterThan(0);
  });

  it('flags out-of-frame landmarks near screen edge', () => {
    const lms = createBaseLandmarks(0.95);
    lms[LandmarkIndex.LEFT_ANKLE].y = 0.995;
    lms[LandmarkIndex.RIGHT_ANKLE].y = 0.995;

    const report = evaluatePoseConfidence(lms, squatGroups);
    expect(report.isReliable).toBe(false);
    expect(report.framingStatus).toBe('out_of_frame');
  });
});
