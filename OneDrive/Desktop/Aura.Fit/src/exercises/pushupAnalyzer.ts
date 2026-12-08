import { EXERCISES } from '@/config/exercises';
import { evaluatePoseConfidence, getLandmarkConfidence } from '@/engine/confidence';
import {
  calculateAngle2D,
  clamp,
  scoreLinear,
  scoreTargetWindow,
} from '@/engine/geometry';
import { RepStateMachine } from '@/engine/repStateMachine';
import { LandmarkSmoother } from '@/engine/smoothing';
import type {
  ComponentScore,
  ComponentStatus,
  ExerciseAnalyzer,
  MovementAnalysisFrame,
  PushupThresholds,
  RepEvaluation,
  RepFeedback,
} from '@/types/exercise';
import { LandmarkIndex, type PoseFrame, type PoseLandmark } from '@/types/pose';

function statusFromScore(score: number): ComponentStatus {
  if (score >= 82) return 'strong';
  if (score >= 65) return 'good';
  return 'needs_work';
}

export function scorePushupRep(params: {
  repNumber: number;
  setNumber: number;
  minElbowAngleDeg: number;
  maxElbowAngleDeg: number;
  maxBodySagDeg: number;
  repDurationMs: number;
  eccentricMs: number;
  concentricMs: number;
  timestampMs: number;
  thresholds?: PushupThresholds;
}): RepEvaluation {
  const cfg = EXERCISES.pushups.scoringConfig;
  const t = params.thresholds ?? (cfg.thresholds as PushupThresholds);

  // Body Alignment (25%) — deviation from 180° shoulder-hip-ankle line
  const alignmentScore = scoreLinear(params.maxBodySagDeg, 5, t.maxBodySagDeg + 12, 25);

  // Depth (25%) — lower elbow angle at bottom
  const depthScore = scoreLinear(
    params.minElbowAngleDeg,
    t.idealDepthElbowAngleDeg,
    t.bottomMaxElbowAngleDeg + 16,
    25
  );

  // Elbow Control (20%) — smooth ratio between eccentric & concentric speed
  const ratio = params.eccentricMs / Math.max(200, params.concentricMs);
  const elbowControlScore = scoreTargetWindow(ratio, 0.85, 2.2, 1.2);

  // Extension (15%) — top lockout
  const extensionScore = scoreLinear(params.maxElbowAngleDeg, 168, 145, 30);

  // Tempo (15%)
  const tempoScore = scoreTargetWindow(
    params.repDurationMs,
    t.idealTempoMinMs,
    t.idealTempoMaxMs,
    1600
  );

  const weightsMap = Object.fromEntries(cfg.weights.map((w) => [w.key, w]));
  const raw = [
    {
      key: 'bodyAlignment',
      score: alignmentScore,
      explanation:
        params.maxBodySagDeg <= 10
          ? `Solid plank alignment (${Math.round(params.maxBodySagDeg)}° max hip deviation).`
          : `Hips drifted ${Math.round(params.maxBodySagDeg)}° off plank line — brace glutes and core.`,
    },
    {
      key: 'depth',
      score: depthScore,
      explanation:
        params.minElbowAngleDeg <= 94
          ? `Strong push-up depth (${Math.round(params.minElbowAngleDeg)}° minimum elbow angle).`
          : `Elbow bent to ${Math.round(params.minElbowAngleDeg)}° — lower chest slightly closer to the floor.`,
    },
    {
      key: 'elbowMovement',
      score: elbowControlScore,
      explanation:
        elbowControlScore >= 80
          ? 'Controlled lowering and balanced press velocity.'
          : 'Avoid dropping rapidly into the bottom; control the eccentric lowering.',
    },
    {
      key: 'extension',
      score: extensionScore,
      explanation:
        params.maxElbowAngleDeg >= 160
          ? `Clean top lockout (${Math.round(params.maxElbowAngleDeg)}°).`
          : `Press fully to lockout at the top (reached ${Math.round(params.maxElbowAngleDeg)}°).`,
    },
    {
      key: 'tempo',
      score: tempoScore,
      explanation: `Completed rep in ${(params.repDurationMs / 1000).toFixed(1)}s.`,
    },
  ];

  const componentScores: ComponentScore[] = raw.map((c) => {
    const weight = weightsMap[c.key]?.weight ?? 0.2;
    const label = weightsMap[c.key]?.label ?? c.key;
    const score = clamp(Math.round(c.score), 0, 100);
    return {
      key: c.key,
      label,
      score,
      weight,
      weightedPoints: Math.round(score * weight * 10) / 10,
      status: statusFromScore(score),
      explanation: c.explanation,
    };
  });

  const totalScore = Math.round(
    componentScores.reduce((sum, c) => sum + c.score * c.weight, 0)
  );

  const lowest = componentScores.slice().sort((a, b) => a.score - b.score)[0];
  let primaryCue = 'Clean push-up — strong plank and depth.';
  if (lowest && lowest.score < 80) {
    if (lowest.key === 'bodyAlignment') primaryCue = 'Brace your core to keep hips in line with shoulders.';
    else if (lowest.key === 'depth') primaryCue = 'Lower your chest closer to the floor.';
    else if (lowest.key === 'extension') primaryCue = 'Press all the way to full arm extension.';
    else primaryCue = 'Control the lowering speed before pressing back up.';
  }

  const strengths = componentScores
    .filter((c) => c.score >= 82)
    .map((c) => `${c.label} (${c.score}/100)`);

  const feedback: RepFeedback = {
    primaryCue,
    cues: [primaryCue],
    strengths: strengths.length > 0 ? strengths : ['Full push-up cycle completed'],
    summary: `Scored ${totalScore}/100 with ${Math.round(params.minElbowAngleDeg)}° elbow depth and ${Math.round(params.maxBodySagDeg)}° max plank deviation.`,
  };

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `rep_${params.setNumber}_${params.repNumber}_${Date.now()}`,
    repNumber: params.repNumber,
    setNumber: params.setNumber,
    exerciseId: 'pushups',
    isValid: true,
    formScore: clamp(totalScore, 0, 100),
    componentScores,
    feedback,
    durationMs: Math.round(params.repDurationMs),
    eccentricMs: Math.round(params.eccentricMs),
    concentricMs: Math.round(params.concentricMs),
    minPrimaryAngleDeg: Math.round(params.minElbowAngleDeg),
    maxPrimaryAngleDeg: Math.round(params.maxElbowAngleDeg),
    timestampMs: params.timestampMs,
  };
}

export class PushupAnalyzer implements ExerciseAnalyzer {
  readonly exerciseId = 'pushups' as const;
  private readonly smoother = new LandmarkSmoother();
  private readonly thresholds = EXERCISES.pushups.scoringConfig.thresholds as PushupThresholds;
  private readonly stateMachine: RepStateMachine;

  private repCounter = 0;
  private maxBodySagInRep = 0;

  constructor() {
    this.stateMachine = new RepStateMachine({
      extendedAngleDeg: this.thresholds.plankTopElbowAngleDeg,
      startDescentAngleDeg: this.thresholds.startDescentElbowAngleDeg,
      bottomMaxAngleDeg: this.thresholds.bottomMaxElbowAngleDeg,
      ascentEndAngleDeg: this.thresholds.ascentEndElbowAngleDeg,
      hysteresisDeg: this.thresholds.hysteresisDeg,
      minPhaseDurationMs: this.thresholds.minPhaseDurationMs,
      minRepDurationMs: this.thresholds.minRepDurationMs,
      debounceMs: this.thresholds.debounceMs,
    });
  }

  reset(): void {
    this.smoother.reset();
    this.stateMachine.reset();
    this.repCounter = 0;
    this.maxBodySagInRep = 0;
  }

  setPaused(paused: boolean): void {
    this.stateMachine.setPaused(paused);
  }

  private extractMetrics(landmarks: PoseLandmark[]): { elbowAngleDeg: number; bodySagDeg: number } {
    const leftSideConf =
      (getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_SHOULDER]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_ELBOW]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_WRIST]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_HIP]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_ANKLE])) /
      5;

    const rightSideConf =
      (getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_SHOULDER]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_ELBOW]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_WRIST]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_HIP]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_ANKLE])) /
      5;

    const useLeft = leftSideConf >= rightSideConf;
    const shoulder = landmarks[useLeft ? LandmarkIndex.LEFT_SHOULDER : LandmarkIndex.RIGHT_SHOULDER];
    const elbow = landmarks[useLeft ? LandmarkIndex.LEFT_ELBOW : LandmarkIndex.RIGHT_ELBOW];
    const wrist = landmarks[useLeft ? LandmarkIndex.LEFT_WRIST : LandmarkIndex.RIGHT_WRIST];
    const hip = landmarks[useLeft ? LandmarkIndex.LEFT_HIP : LandmarkIndex.RIGHT_HIP];
    const ankle = landmarks[useLeft ? LandmarkIndex.LEFT_ANKLE : LandmarkIndex.RIGHT_ANKLE];

    const elbowAngleDeg = calculateAngle2D(shoulder, elbow, wrist);
    const plankAngleDeg = calculateAngle2D(shoulder, hip, ankle);
    const bodySagDeg = Math.abs(180 - plankAngleDeg);

    return { elbowAngleDeg, bodySagDeg };
  }

  processFrame(frame: PoseFrame, setNumber: number): MovementAnalysisFrame {
    const confidence = evaluatePoseConfidence(frame.landmarks, [
      [
        LandmarkIndex.LEFT_SHOULDER,
        LandmarkIndex.LEFT_ELBOW,
        LandmarkIndex.LEFT_WRIST,
        LandmarkIndex.LEFT_HIP,
        LandmarkIndex.LEFT_ANKLE,
      ],
      [
        LandmarkIndex.RIGHT_SHOULDER,
        LandmarkIndex.RIGHT_ELBOW,
        LandmarkIndex.RIGHT_WRIST,
        LandmarkIndex.RIGHT_HIP,
        LandmarkIndex.RIGHT_ANKLE,
      ],
    ]);

    if (!confidence.isReliable) {
      return {
        phase: this.stateMachine.getPhase(),
        primaryAngleDeg: null,
        secondaryMetricDeg: null,
        repProgress: 0,
        liveCue: confidence.message,
        confidence,
      };
    }

    const smoothed = this.smoother.smooth(frame.landmarks);
    const { elbowAngleDeg, bodySagDeg } = this.extractMetrics(smoothed);

    const prevPhase = this.stateMachine.getPhase();
    const step = this.stateMachine.update(elbowAngleDeg, frame.timestampMs);

    if (prevPhase === 'idle' && step.phase !== 'idle') {
      this.maxBodySagInRep = bodySagDeg;
    } else if (step.phase !== 'idle') {
      this.maxBodySagInRep = Math.max(this.maxBodySagInRep, bodySagDeg);
    }

    let completedRep: RepEvaluation | undefined;
    if (step.completedWindow) {
      this.repCounter += 1;
      completedRep = scorePushupRep({
        repNumber: this.repCounter,
        setNumber,
        minElbowAngleDeg: step.completedWindow.minAngleDeg,
        maxElbowAngleDeg: step.completedWindow.maxAngleDeg,
        maxBodySagDeg: this.maxBodySagInRep,
        repDurationMs: step.completedWindow.repDurationMs,
        eccentricMs: step.completedWindow.eccentricMs,
        concentricMs: step.completedWindow.concentricMs,
        timestampMs: step.completedWindow.timestampMs,
        thresholds: this.thresholds,
      });
      this.maxBodySagInRep = 0;
    }

    let liveCue = 'Hold a strong plank with arms extended.';
    if (step.incompleteReason) {
      liveCue = step.incompleteReason;
    } else if (completedRep) {
      liveCue = completedRep.feedback.primaryCue;
    } else if (bodySagDeg > this.thresholds.maxBodySagDeg) {
      liveCue = 'Keep hips aligned — brace your glutes and core.';
    } else if (step.phase === 'descending') {
      liveCue = 'Lower chest steadily toward the floor.';
    } else if (step.phase === 'bottom') {
      liveCue = 'Strong depth — drive evenly back to plank.';
    } else if (step.phase === 'ascending') {
      liveCue = 'Press to full arm lockout.';
    }

    return {
      phase: step.phase,
      primaryAngleDeg: Math.round(elbowAngleDeg),
      secondaryMetricDeg: Math.round(bodySagDeg),
      repProgress: step.repProgress,
      liveCue,
      confidence,
      completedRep,
      invalidAttempt: step.incompleteReason
        ? {
            reason: step.incompleteReason,
            cue: 'Lower elbows near 90° before pressing up.',
            timestampMs: frame.timestampMs,
          }
        : undefined,
    };
  }
}
