import { LandmarkIndex } from '@/types/pose';

export const VISION_CONFIG = {
  // Served locally from public/wasm (copied from @mediapipe/tasks-vision/wasm), overridable via env
  wasmRootUrl: import.meta.env.VITE_MEDIAPIPE_WASM_URL || '/wasm',
  poseModelUrl:
    import.meta.env.VITE_MEDIAPIPE_POSE_MODEL_URL ||
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  targetInferenceFps: 24,
  minPoseDetectionConfidence: 0.55,
  minPosePresenceConfidence: 0.55,
  minTrackingConfidence: 0.55,
  defaultLandmarkVisibilityThreshold: 0.55,
  smoothingAlpha: 0.42, // Exponential moving average factor (higher = lower latency, lower = smoother)
} as const;

export const POSE_SKELETON_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // Torso
  [LandmarkIndex.LEFT_SHOULDER, LandmarkIndex.RIGHT_SHOULDER],
  [LandmarkIndex.LEFT_SHOULDER, LandmarkIndex.LEFT_HIP],
  [LandmarkIndex.RIGHT_SHOULDER, LandmarkIndex.RIGHT_HIP],
  [LandmarkIndex.LEFT_HIP, LandmarkIndex.RIGHT_HIP],
  // Left arm
  [LandmarkIndex.LEFT_SHOULDER, LandmarkIndex.LEFT_ELBOW],
  [LandmarkIndex.LEFT_ELBOW, LandmarkIndex.LEFT_WRIST],
  // Right arm
  [LandmarkIndex.RIGHT_SHOULDER, LandmarkIndex.RIGHT_ELBOW],
  [LandmarkIndex.RIGHT_ELBOW, LandmarkIndex.RIGHT_WRIST],
  // Left leg
  [LandmarkIndex.LEFT_HIP, LandmarkIndex.LEFT_KNEE],
  [LandmarkIndex.LEFT_KNEE, LandmarkIndex.LEFT_ANKLE],
  [LandmarkIndex.LEFT_ANKLE, LandmarkIndex.LEFT_HEEL],
  [LandmarkIndex.LEFT_ANKLE, LandmarkIndex.LEFT_FOOT_INDEX],
  // Right leg
  [LandmarkIndex.RIGHT_HIP, LandmarkIndex.RIGHT_KNEE],
  [LandmarkIndex.RIGHT_KNEE, LandmarkIndex.RIGHT_ANKLE],
  [LandmarkIndex.RIGHT_ANKLE, LandmarkIndex.RIGHT_HEEL],
  [LandmarkIndex.RIGHT_ANKLE, LandmarkIndex.RIGHT_FOOT_INDEX],
];

export const LANDMARK_FRIENDLY_NAMES: Record<number, string> = {
  [LandmarkIndex.NOSE]: 'head',
  [LandmarkIndex.LEFT_SHOULDER]: 'left shoulder',
  [LandmarkIndex.RIGHT_SHOULDER]: 'right shoulder',
  [LandmarkIndex.LEFT_ELBOW]: 'left elbow',
  [LandmarkIndex.RIGHT_ELBOW]: 'right elbow',
  [LandmarkIndex.LEFT_WRIST]: 'left wrist',
  [LandmarkIndex.RIGHT_WRIST]: 'right wrist',
  [LandmarkIndex.LEFT_HIP]: 'left hip',
  [LandmarkIndex.RIGHT_HIP]: 'right hip',
  [LandmarkIndex.LEFT_KNEE]: 'left knee',
  [LandmarkIndex.RIGHT_KNEE]: 'right knee',
  [LandmarkIndex.LEFT_ANKLE]: 'left ankle',
  [LandmarkIndex.RIGHT_ANKLE]: 'right ankle',
};
