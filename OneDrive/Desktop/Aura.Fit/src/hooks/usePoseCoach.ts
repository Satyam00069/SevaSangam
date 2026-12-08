import { useCallback, useEffect, useRef, useState } from 'react';
import { POSE_SKELETON_CONNECTIONS, VISION_CONFIG } from '@/config/vision';
import { PoseLandmarkerService } from '@/engine/poseLandmarkerService';
import { createExerciseAnalyzer } from '@/exercises';
import type {
  ExerciseAnalyzer,
  ExerciseId,
  MovementAnalysisFrame,
  RepEvaluation,
} from '@/types/exercise';
import type { PoseLandmark } from '@/types/pose';

export type ModelLoadState = 'idle' | 'loading' | 'ready' | 'error';

interface UsePoseCoachOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  exerciseId: ExerciseId;
  cameraReady: boolean;
  isActive: boolean;
  isPaused: boolean;
  setNumber: number;
  showSkeleton: boolean;
  mirror: boolean;
  onRepCompleted: (rep: RepEvaluation) => void;
  onInvalidAttempt: (reason: string) => void;
}

export interface PoseCoachRuntimeState {
  modelState: ModelLoadState;
  modelError: string | null;
  analysis: MovementAnalysisFrame | null;
  fps: number;
  retryModelLoad: () => Promise<void>;
  resetAnalyzer: () => void;
}

function drawPoseOverlay(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  landmarks: PoseLandmark[],
  isReliable: boolean,
  primaryAngleDeg: number | null,
  mirror: boolean
): void {
  const width = video.videoWidth || canvas.clientWidth;
  const height = video.videoHeight || canvas.clientHeight;
  if (!width || !height) return;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);

  if (landmarks.length === 0) return;

  ctx.save();
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }

  const lineColor = isReliable ? 'rgba(185, 243, 74, 0.85)' : 'rgba(255, 189, 89, 0.75)';
  const jointFill = isReliable ? '#B9F34A' : '#FFBD59';

  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = lineColor;

  for (const [startIdx, endIdx] of POSE_SKELETON_CONNECTIONS) {
    const a = landmarks[startIdx];
    const b = landmarks[endIdx];
    if (!a || !b) continue;
    const visA = a.visibility ?? 1;
    const visB = b.visibility ?? 1;
    if (visA < 0.35 || visB < 0.35) continue;

    ctx.beginPath();
    ctx.moveTo(a.x * width, a.y * height);
    ctx.lineTo(b.x * width, b.y * height);
    ctx.stroke();
  }

  for (let i = 11; i < landmarks.length; i++) {
    const lm = landmarks[i];
    if (!lm || (lm.visibility ?? 1) < 0.35) continue;
    const cx = lm.x * width;
    const cy = lm.y * height;

    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#101410';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = jointFill;
    ctx.stroke();
  }

  ctx.restore();

  // Draw crisp un-mirrored angle badge in top-right corner of canvas if available
  if (primaryAngleDeg !== null && isReliable) {
    ctx.save();
    ctx.fillStyle = 'rgba(16, 20, 16, 0.78)';
    ctx.strokeStyle = 'rgba(185, 243, 74, 0.45)';
    ctx.lineWidth = 1.5;
    const boxW = 116;
    const boxH = 34;
    const x = width - boxW - 14;
    const y = 14;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F5F7F2';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.fillText(`Angle: ${primaryAngleDeg}°`, x + 14, y + 22);
    ctx.restore();
  }
}

export function usePoseCoach({
  videoRef,
  canvasRef,
  exerciseId,
  cameraReady,
  isActive,
  isPaused,
  setNumber,
  showSkeleton,
  mirror,
  onRepCompleted,
  onInvalidAttempt,
}: UsePoseCoachOptions): PoseCoachRuntimeState {
  const landmarkerRef = useRef<PoseLandmarkerService | null>(null);
  const analyzerRef = useRef<ExerciseAnalyzer | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastProcessedMsRef = useRef<number>(0);
  const fpsCounterRef = useRef<{ frames: number; windowStart: number }>({
    frames: 0,
    windowStart: performance.now(),
  });

  const [modelState, setModelState] = useState<ModelLoadState>('idle');
  const [modelError, setModelError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<MovementAnalysisFrame | null>(null);
  const [fps, setFps] = useState<number>(0);

  const onRepRef = useRef(onRepCompleted);
  onRepRef.current = onRepCompleted;
  const onInvalidRef = useRef(onInvalidAttempt);
  onInvalidRef.current = onInvalidAttempt;

  useEffect(() => {
    analyzerRef.current = createExerciseAnalyzer(exerciseId);
    setAnalysis(null);
  }, [exerciseId]);

  useEffect(() => {
    analyzerRef.current?.setPaused(isPaused);
  }, [isPaused]);

  const loadModel = useCallback(async () => {
    if (!landmarkerRef.current) {
      landmarkerRef.current = new PoseLandmarkerService();
    }
    if (landmarkerRef.current.isReady()) {
      setModelState('ready');
      setModelError(null);
      return;
    }

    setModelState('loading');
    setModelError(null);
    try {
      await landmarkerRef.current.initialize();
      setModelState('ready');
    } catch (err) {
      setModelState('error');
      setModelError(err instanceof Error ? err.message : 'Unable to load pose model.');
    }
  }, []);

  useEffect(() => {
    void loadModel();
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      landmarkerRef.current?.dispose();
      landmarkerRef.current = null;
    };
  }, [loadModel]);

  const resetAnalyzer = useCallback(() => {
    analyzerRef.current?.reset();
    setAnalysis(null);
  }, []);

  useEffect(() => {
    if (!cameraReady || modelState !== 'ready') {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }

    const minFrameIntervalMs = 1000 / VISION_CONFIG.targetInferenceFps;
    let cancelled = false;

    const tick = (nowMs: number) => {
      if (cancelled) return;
      rafIdRef.current = requestAnimationFrame(tick);

      if (nowMs - lastProcessedMsRef.current < minFrameIntervalMs) {
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const service = landmarkerRef.current;
      const analyzer = analyzerRef.current;

      if (!video || !service || !service.isReady() || video.readyState < 2) {
        return;
      }

      lastProcessedMsRef.current = nowMs;

      const poseFrame = service.detectForVideo(video, nowMs);
      if (!poseFrame) return;

      // Measure actual inference FPS
      fpsCounterRef.current.frames += 1;
      const elapsed = nowMs - fpsCounterRef.current.windowStart;
      if (elapsed >= 1000) {
        setFps(Math.round((fpsCounterRef.current.frames * 1000) / elapsed));
        fpsCounterRef.current.frames = 0;
        fpsCounterRef.current.windowStart = nowMs;
      }

      if (analyzer) {
        const frameAnalysis = analyzer.processFrame(poseFrame, setNumber);
        setAnalysis(frameAnalysis);

        if (isActive && !isPaused) {
          if (frameAnalysis.completedRep) {
            onRepRef.current(frameAnalysis.completedRep);
          }
          if (frameAnalysis.invalidAttempt) {
            onInvalidRef.current(frameAnalysis.invalidAttempt.reason);
          }
        }

        if (canvas) {
          if (showSkeleton) {
            drawPoseOverlay(
              canvas,
              video,
              poseFrame.landmarks,
              frameAnalysis.confidence.isReliable,
              frameAnalysis.primaryAngleDeg,
              mirror
            );
          } else {
            const ctx = canvas.getContext('2d');
            ctx?.clearRect(0, 0, canvas.width, canvas.height);
          }
        }
      }
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [
    cameraReady,
    canvasRef,
    isActive,
    isPaused,
    mirror,
    modelState,
    setNumber,
    showSkeleton,
    videoRef,
  ]);

  return {
    modelState,
    modelError,
    analysis,
    fps,
    retryModelLoad: loadModel,
    resetAnalyzer,
  };
}
