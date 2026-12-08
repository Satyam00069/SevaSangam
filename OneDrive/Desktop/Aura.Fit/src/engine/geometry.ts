import type { PoseLandmark } from '@/types/pose';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function distance2D(a: PoseLandmark, b: PoseLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function distance3D(a: PoseLandmark, b: PoseLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function midpoint(a: PoseLandmark, b: PoseLandmark): PoseLandmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: ((a.z ?? 0) + (b.z ?? 0)) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
    presence: Math.min(a.presence ?? 1, b.presence ?? 1),
  };
}

/**
 * Calculates the interior angle in degrees [0, 180] at vertex `b` formed by segments b->a and b->c in 2D image plane.
 */
export function calculateAngle2D(
  a: PoseLandmark,
  b: PoseLandmark,
  c: PoseLandmark
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;

  const magBA = Math.hypot(bax, bay);
  const magBC = Math.hypot(bcx, bcy);
  if (magBA < 1e-6 || magBC < 1e-6) {
    return 180;
  }

  const cosTheta = clamp((bax * bcx + bay * bcy) / (magBA * magBC), -1, 1);
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

/**
 * Calculates the interior angle in degrees [0, 180] at vertex `b` in 3D space.
 */
export function calculateAngle3D(
  a: PoseLandmark,
  b: PoseLandmark,
  c: PoseLandmark
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = (a.z ?? 0) - (b.z ?? 0);
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = (c.z ?? 0) - (b.z ?? 0);

  const magBA = Math.sqrt(bax * bax + bay * bay + baz * baz);
  const magBC = Math.sqrt(bcx * bcx + bcy * bcy + bcz * bcz);
  if (magBA < 1e-6 || magBC < 1e-6) {
    return 180;
  }

  const dot = bax * bcx + bay * bcy + baz * bcz;
  const cosTheta = clamp(dot / (magBA * magBC), -1, 1);
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

/**
 * Measures angle in degrees between segment (bottom -> top) and straight upward vertical (0, -1).
 * 0° means upright vertical, 90° means horizontal.
 */
export function calculateTiltFromVerticalDeg(
  bottom: PoseLandmark,
  top: PoseLandmark
): number {
  const vx = top.x - bottom.x;
  const vy = top.y - bottom.y; // negative when top is above bottom
  const mag = Math.hypot(vx, vy);
  if (mag < 1e-6) return 0;

  // Dot product with (0, -1) is -vy
  const cosTheta = clamp(-vy / mag, -1, 1);
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

/**
 * Linearly maps a metric between bestValue (100) and worstValue (0), clamped to [0, 100].
 * Works whether bestValue < worstValue or bestValue > worstValue.
 */
export function scoreLinear(
  value: number,
  bestValue: number,
  worstValue: number,
  minScore = 20
): number {
  if (Math.abs(worstValue - bestValue) < 1e-6) return 100;
  const ratio = (value - worstValue) / (bestValue - worstValue);
  const clamped = clamp(ratio, 0, 1);
  return Math.round(minScore + clamped * (100 - minScore));
}

/**
 * Scores a metric that has an ideal target range [idealMin, idealMax] and drops off outside it.
 */
export function scoreTargetWindow(
  value: number,
  idealMin: number,
  idealMax: number,
  toleranceSpan: number
): number {
  if (value >= idealMin && value <= idealMax) return 100;
  const distance = value < idealMin ? idealMin - value : value - idealMax;
  const ratio = clamp(1 - distance / Math.max(1, toleranceSpan), 0, 1);
  return Math.round(30 + ratio * 70);
}
