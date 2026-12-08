import { describe, expect, it } from 'vitest';
import {
  calculateAngle2D,
  calculateAngle3D,
  calculateTiltFromVerticalDeg,
  scoreLinear,
  scoreTargetWindow,
} from '@/engine/geometry';

describe('geometry utilities', () => {
  it('calculates 90-degree and 180-degree 2D angles accurately', () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 0, y: 1, z: 0 };
    const c = { x: 1, y: 1, z: 0 };
    expect(calculateAngle2D(a, b, c)).toBeCloseTo(90, 4);

    const straightC = { x: 0, y: 2, z: 0 };
    expect(calculateAngle2D(a, b, straightC)).toBeCloseTo(180, 4);
  });

  it('handles degenerate zero-length segments safely', () => {
    const p = { x: 0.5, y: 0.5, z: 0 };
    expect(calculateAngle2D(p, p, p)).toBe(180);
    expect(calculateAngle3D(p, p, p)).toBe(180);
  });

  it('calculates 3D joint angles across z-depth', () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 0, y: 1, z: 0 };
    const c = { x: 0, y: 1, z: 1 };
    expect(calculateAngle3D(a, b, c)).toBeCloseTo(90, 4);
  });

  it('measures torso tilt from vertical axis', () => {
    const hip = { x: 0.5, y: 0.8, z: 0 };
    const uprightShoulder = { x: 0.5, y: 0.4, z: 0 };
    expect(calculateTiltFromVerticalDeg(hip, uprightShoulder)).toBeCloseTo(0, 4);

    const leanedShoulder = { x: 0.7, y: 0.6, z: 0 };
    expect(calculateTiltFromVerticalDeg(hip, leanedShoulder)).toBeCloseTo(45, 3);
  });

  it('scores linear and target window metrics within [0, 100]', () => {
    expect(scoreLinear(90, 90, 130)).toBe(100);
    expect(scoreLinear(130, 90, 130, 25)).toBe(25);
    expect(scoreTargetWindow(2500, 1600, 4200, 1800)).toBe(100);
    expect(scoreTargetWindow(800, 1600, 4200, 1600)).toBeLessThan(80);
  });
});
