import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { VISION_CONFIG } from '@/config/vision';
import type { PoseFrame } from '@/types/pose';

export class PoseLandmarkerService {
  private landmarker: PoseLandmarker | null = null;
  private lastTimestampMs = -1;
  private initializingPromise: Promise<void> | null = null;

  async initialize(): Promise<void> {
    if (this.landmarker) return;
    if (this.initializingPromise) return this.initializingPromise;

    this.initializingPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(VISION_CONFIG.wasmRootUrl);

        try {
          this.landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: VISION_CONFIG.poseModelUrl,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: VISION_CONFIG.minPoseDetectionConfidence,
            minPosePresenceConfidence: VISION_CONFIG.minPosePresenceConfidence,
            minTrackingConfidence: VISION_CONFIG.minTrackingConfidence,
          });
        } catch {
          // Graceful fallback to CPU delegate if WebGL/GPU fails on the browser
          this.landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: VISION_CONFIG.poseModelUrl,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: VISION_CONFIG.minPoseDetectionConfidence,
            minPosePresenceConfidence: VISION_CONFIG.minPosePresenceConfidence,
            minTrackingConfidence: VISION_CONFIG.minTrackingConfidence,
          });
        }
      } catch (err) {
        this.landmarker = null;
        throw new Error(
          err instanceof Error
            ? `Pose model failed to load: ${err.message}`
            : 'Pose model failed to load. Check your connection and retry.'
        );
      } finally {
        this.initializingPromise = null;
      }
    })();

    return this.initializingPromise;
  }

  isReady(): boolean {
    return this.landmarker !== null;
  }

  detectForVideo(video: HTMLVideoElement, timestampMs: number): PoseFrame | null {
    if (!this.landmarker) return null;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    // MediaPipe requires strictly increasing timestamps in VIDEO mode
    const monotonicTimestamp =
      timestampMs <= this.lastTimestampMs ? this.lastTimestampMs + 1 : timestampMs;
    this.lastTimestampMs = monotonicTimestamp;

    const result = this.landmarker.detectForVideo(video, monotonicTimestamp);
    const primaryLandmarks = result.landmarks?.[0] ?? [];
    const primaryWorld = result.worldLandmarks?.[0];

    return {
      landmarks: primaryLandmarks.map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
        presence: lm.presence,
      })),
      worldLandmarks: primaryWorld?.map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
        presence: lm.presence,
      })),
      timestampMs: monotonicTimestamp,
    };
  }

  dispose(): void {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.lastTimestampMs = -1;
    this.initializingPromise = null;
  }
}
