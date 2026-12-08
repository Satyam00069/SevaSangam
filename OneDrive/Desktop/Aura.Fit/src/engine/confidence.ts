import { LANDMARK_FRIENDLY_NAMES, VISION_CONFIG } from '@/config/vision';
import { LandmarkIndex, type PoseConfidenceReport, type PoseLandmark } from '@/types/pose';

export function getLandmarkConfidence(lm: PoseLandmark | undefined): number {
  if (!lm) return 0;
  const vis = lm.visibility ?? 1;
  const pres = lm.presence ?? 1;
  return Math.min(vis, pres);
}

export function isLandmarkInFrame(lm: PoseLandmark, margin = 0.015): boolean {
  return (
    lm.x >= margin &&
    lm.x <= 1 - margin &&
    lm.y >= margin &&
    lm.y <= 1 - margin
  );
}

/**
 * Evaluates whether required pose landmarks are visible, reliable, and well-framed
 * before allowing movement scoring or rep counting.
 */
export function evaluatePoseConfidence(
  landmarks: PoseLandmark[],
  requiredGroups: number[][],
  minConfidence = VISION_CONFIG.defaultLandmarkVisibilityThreshold
): PoseConfidenceReport {
  if (!landmarks || landmarks.length < 33) {
    return {
      overallConfidence: 0,
      isReliable: false,
      framingStatus: 'no_person',
      occludedLandmarks: [],
      message: 'Step into the camera view so your full body is visible.',
    };
  }

  // At least one group (e.g., either left side or right side, or all required joints) must be reliably visible
  let bestGroupScore = 0;
  let bestOccluded: string[] = [];
  let bestOutOfFrame: string[] = [];

  for (const group of requiredGroups) {
    let sum = 0;
    const occluded: string[] = [];
    const outOfFrame: string[] = [];

    for (const idx of group) {
      const lm = landmarks[idx];
      const conf = getLandmarkConfidence(lm);
      sum += conf;
      if (conf < minConfidence) {
        occluded.push(LANDMARK_FRIENDLY_NAMES[idx] ?? `joint ${idx}`);
      } else if (!isLandmarkInFrame(lm)) {
        outOfFrame.push(LANDMARK_FRIENDLY_NAMES[idx] ?? `joint ${idx}`);
      }
    }

    const avg = group.length > 0 ? sum / group.length : 0;
    const isCleaner =
      occluded.length + outOfFrame.length < bestOccluded.length + bestOutOfFrame.length ||
      (occluded.length + outOfFrame.length === bestOccluded.length + bestOutOfFrame.length &&
        avg > bestGroupScore) ||
      bestGroupScore === 0;

    if (isCleaner) {
      bestGroupScore = avg;
      bestOccluded = occluded;
      bestOutOfFrame = outOfFrame;
    }
  }

  // Estimate body span height in normalized coordinates to catch too close / too far
  const spanIndices = [
    LandmarkIndex.NOSE,
    LandmarkIndex.LEFT_SHOULDER,
    LandmarkIndex.RIGHT_SHOULDER,
    LandmarkIndex.LEFT_HIP,
    LandmarkIndex.RIGHT_HIP,
    LandmarkIndex.LEFT_ANKLE,
    LandmarkIndex.RIGHT_ANKLE,
  ];
  const visibleY = spanIndices
    .map((i) => landmarks[i])
    .filter((lm) => lm && getLandmarkConfidence(lm) >= minConfidence * 0.8)
    .map((lm) => lm.y);

  if (visibleY.length >= 3) {
    const spanY = Math.max(...visibleY) - Math.min(...visibleY);
    if (spanY < 0.22) {
      return {
        overallConfidence: bestGroupScore,
        isReliable: false,
        framingStatus: 'too_far',
        occludedLandmarks: bestOccluded,
        message: 'Move slightly closer to the camera so joint angles can be measured accurately.',
      };
    }
  }

  if (bestOutOfFrame.length > 0) {
    const label = bestOutOfFrame.slice(0, 2).join(' and ');
    return {
      overallConfidence: bestGroupScore,
      isReliable: false,
      framingStatus: 'out_of_frame',
      occludedLandmarks: bestOutOfFrame,
      message: `Adjust framing: your ${label} ${bestOutOfFrame.length > 1 ? 'are' : 'is'} near or outside the frame edge.`,
    };
  }

  if (bestOccluded.length > 0 || bestGroupScore < minConfidence) {
    const label = bestOccluded.slice(0, 2).join(' and ');
    return {
      overallConfidence: bestGroupScore,
      isReliable: false,
      framingStatus: 'low_confidence',
      occludedLandmarks: bestOccluded,
      message:
        bestOccluded.length > 0
          ? `Low landmark visibility (${label}). Improve lighting or step back slightly.`
          : 'Pose confidence is too low. Improve lighting and face the camera clearly.',
    };
  }

  return {
    overallConfidence: bestGroupScore,
    isReliable: true,
    framingStatus: 'ok',
    occludedLandmarks: [],
    message: 'Tracking locked — ready for movement analysis.',
  };
}
