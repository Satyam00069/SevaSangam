import { VISION_CONFIG } from '@/config/vision';
import type { PoseLandmark } from '@/types/pose';

export class LandmarkSmoother {
  private previous: PoseLandmark[] | null = null;
  private readonly alpha: number;

  constructor(alpha: number = VISION_CONFIG.smoothingAlpha) {
    this.alpha = Math.min(1, Math.max(0.05, alpha));
  }

  smooth(landmarks: PoseLandmark[]): PoseLandmark[] {
    if (landmarks.length === 0) {
      this.previous = null;
      return [];
    }

    if (!this.previous || this.previous.length !== landmarks.length) {
      this.previous = landmarks.map((lm) => ({ ...lm }));
      return this.previous;
    }

    const next = landmarks.map((lm, idx) => {
      const prev = this.previous![idx];
      if (
        Number.isNaN(lm.x) ||
        Number.isNaN(lm.y) ||
        Number.isNaN(lm.z)
      ) {
        return { ...prev };
      }

      const vis = lm.visibility ?? 1;
      // Reduce smoothing weight slightly if landmark confidence momentarily dips
      const adaptiveAlpha = vis < 0.4 ? this.alpha * 0.5 : this.alpha;

      return {
        x: prev.x + adaptiveAlpha * (lm.x - prev.x),
        y: prev.y + adaptiveAlpha * (lm.y - prev.y),
        z: (prev.z ?? 0) + adaptiveAlpha * ((lm.z ?? 0) - (prev.z ?? 0)),
        visibility: lm.visibility ?? prev.visibility,
        presence: lm.presence ?? prev.presence,
      };
    });

    this.previous = next;
    return next;
  }

  reset(): void {
    this.previous = null;
  }
}
