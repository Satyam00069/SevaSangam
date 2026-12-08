import { EXERCISES } from '@/config/exercises';
import { evaluatePoseConfidence, getLandmarkConfidence } from '@/engine/confidence';
import {
  calculateAngle2D,
  calculateTiltFromVerticalDeg,
  clamp,
  distance2D,
  midpoint,
  scoreLinear,
  scoreTargetWindow,
} from '@/engine/geometry';
import { RepStateMachine } from '@/engine/repStateMachine';
import { LandmarkSmoother } from '@/engine/smoothing';
import type {
  BicepCurlThresholds,
  ComponentScore,
  ComponentStatus,
  ExerciseAnalyzer,
  MovementAnalysisFrame,
  RepEvaluation,
  RepFeedback,
} from '@/types/exercise';
import { LandmarkIndex, type PoseFrame, type PoseLandmark } from '@/types/pose';

function statusFromScore(score: number): ComponentStatus {
  if (score >= 82) return 'strong';
  if (score >= 65) return 'good';
  return 'needs_work';
}

export function scoreBicepCurlRep(params: {
  repNumber: number;
  setNumber: number;
  minElbowAngleDeg: number;
  maxElbowAngleDeg: number;
  maxElbowDriftRatio: number;
  torsoSwingRangeDeg: number;
  repDurationMs: number;
  eccentricMs: number;
  concentricMs: number;
  timestampMs: number;
  thresholds?: BicepCurlThresholds;
}): RepEvaluation {
  const cfg = EXERCISES.bicep_curls.scoringConfig;
  const t = params.thresholds ?? (cfg.thresholds as BicepCurlThresholds);

  // 1. Elbow Stability (30%) — horizontal drift relative to torso height
  const elbowStabilityScore = scoreLinear(
    params.maxElbowDriftRatio,
    0.07,
    t.maxElbowDriftRatio + 0.14,
    25
  );

  // 2. Range of Motion (30%) — full bottom extension + peak flexion
  const peakFlexionScore = scoreLinear(
    params.minElbowAngleDeg,
    t.idealPeakElbowAngleDeg,
    t.peakMaxElbowAngleDeg + 18,
    25
  );
  const bottomExtScore = scoreLinear(params.maxElbowAngleDeg, 165, 138, 30);
  const romScore = Math.round(peakFlexionScore * 0.6 + bottomExtScore * 0.4);

  // 3. Torso Swing (25%) — delta in torso tilt during the curl
  const torsoScore = scoreLinear(
    params.torsoSwingRangeDeg,
    3,
    t.maxTorsoSwingDeg + 10,
    25
  );

  // 4. Tempo (15%)
  const tempoScore = scoreTargetWindow(
    params.repDurationMs,
    t.idealTempoMinMs,
    t.idealTempoMaxMs,
    1800
  );

  const weightsMap = Object.fromEntries(cfg.weights.map((w) => [w.key, w]));
  const raw = [
    {
      key: 'elbowStability',
      score: elbowStabilityScore,
      explanation:
        params.maxElbowDriftRatio <= 0.14
          ? 'Upper arm stayed pinned cleanly beside your torso.'
          : 'Elbow drifted forward during the curl — keep upper arms anchored to your ribs.',
    },
    {
      key: 'rangeOfMotion',
      score: romScore,
      explanation:
        params.minElbowAngleDeg <= 55 && params.maxElbowAngleDeg >= 152
          ? `Full curl range (${Math.round(params.maxElbowAngleDeg)}° extended to ${Math.round(params.minElbowAngleDeg)}° peak).`
          : `Aim for full extension at bottom (${Math.round(params.maxElbowAngleDeg)}°) and strong peak curl (${Math.round(params.minElbowAngleDeg)}°).`,
    },
    {
      key: 'torsoSwing',
      score: torsoScore,
      explanation:
        params.torsoSwingRangeDeg <= 7
          ? `Minimal torso momentum (${Math.round(params.torsoSwingRangeDeg)}° sway).`
          : `Torso swayed ${Math.round(params.torsoSwingRangeDeg)}° — brace core to isolate the biceps.`,
    },
    {
      key: 'tempo',
      score: tempoScore,
      explanation: `Rep duration ${(params.repDurationMs / 1000).toFixed(1)}s.`,
    },
  ];

  const componentScores: ComponentScore[] = raw.map((c) => {
    const weight = weightsMap[c.key]?.weight ?? 0.25;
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
  let primaryCue = 'Strict, controlled bicep curl — great isolation.';
  if (lowest && lowest.score < 80) {
    if (lowest.key === 'elbowStability') primaryCue = 'Pin your elbows closer to your sides.';
    else if (lowest.key === 'torsoSwing') primaryCue = 'Avoid swinging your torso to lift the weight.';
    else if (lowest.key === 'rangeOfMotion') primaryCue = 'Extend fully at the bottom and curl higher.';
    else primaryCue = 'Lower the weight with a slower, controlled tempo.';
  }

  const strengths = componentScores
    .filter((c) => c.score >= 82)
    .map((c) => `${c.label} (${c.score}/100)`);

  const feedback: RepFeedback = {
    primaryCue,
    cues: [primaryCue],
    strengths: strengths.length > 0 ? strengths : ['Full curl repetition completed'],
    summary: `Scored ${totalScore}/100 with ${Math.round(params.minElbowAngleDeg)}° peak flexion and ${Math.round(params.torsoSwingRangeDeg)}° torso sway.`,
  };

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `rep_${params.setNumber}_${params.repNumber}_${Date.now()}`,
    repNumber: params.repNumber,
    setNumber: params.setNumber,
    exerciseId: 'bicep_curls',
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

export class BicepCurlAnalyzer implements ExerciseAnalyzer {
  readonly exerciseId = 'bicep_curls' as const;
  private readonly smoother = new LandmarkSmoother();
  private readonly thresholds = EXERCISES.bicep_curls.scoringConfig.thresholds as BicepCurlThresholds;
  private readonly stateMachine: RepStateMachine;

  private repCounter = 0;
  private startElbowOffsetRatio: number | null = null;
  private maxElbowDriftRatioInRep = 0;
  private minTorsoTiltInRep = 90;
  private maxTorsoTiltInRep = 0;

  constructor() {
    this.stateMachine = new RepStateMachine({
      extendedAngleDeg: this.thresholds.extendedMinElbowAngleDeg,
      startDescentAngleDeg: this.thresholds.startFlexionElbowAngleDeg,
      bottomMaxAngleDeg: this.thresholds.peakMaxElbowAngleDeg,
      ascentEndAngleDeg: this.thresholds.returnExtensionElbowAngleDeg,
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
    this.startElbowOffsetRatio = null;
    this.maxElbowDriftRatioInRep = 0;
    this.minTorsoTiltInRep = 90;
    this.maxTorsoTiltInRep = 0;
  }

  setPaused(paused: boolean): void {
    this.stateMachine.setPaused(paused);
  }

  private extractMetrics(landmarks: PoseLandmark[]): {
    elbowAngleDeg: number;
    elbowOffsetRatio: number;
    torsoTiltDeg: number;
  } {
    const leftConf =
      (getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_SHOULDER]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_ELBOW]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.LEFT_WRIST])) /
      3;
    const rightConf =
      (getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_SHOULDER]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_ELBOW]) +
        getLandmarkConfidence(landmarks[LandmarkIndex.RIGHT_WRIST])) /
      3;

    const lAngle = calculateAngle2D(
      landmarks[LandmarkIndex.LEFT_SHOULDER],
      landmarks[LandmarkIndex.LEFT_ELBOW],
      landmarks[LandmarkIndex.LEFT_WRIST]
    );
    const rAngle = calculateAngle2D(
      landmarks[LandmarkIndex.RIGHT_SHOULDER],
      landmarks[LandmarkIndex.RIGHT_ELBOW],
      landmarks[LandmarkIndex.RIGHT_WRIST]
    );

    // Pick the active curling arm (smaller angle when curling, or higher confidence)
    const useLeft =
      leftConf >= 0.55 && rightConf >= 0.55
        ? lAngle <= rAngle
        : leftConf >= rightConf;

    const shoulder = landmarks[useLeft ? LandmarkIndex.LEFT_SHOULDER : LandmarkIndex.RIGHT_SHOULDER];
    const elbow = landmarks[useLeft ? LandmarkIndex.LEFT_ELBOW : LandmarkIndex.RIGHT_ELBOW];
    const hip = landmarks[useLeft ? LandmarkIndex.LEFT_HIP : LandmarkIndex.RIGHT_HIP];

    const shoulderMid = midpoint(
      landmarks[LandmarkIndex.LEFT_SHOULDER],
      landmarks[LandmarkIndex.RIGHT_SHOULDER]
    );
    const hipMid = midpoint(
      landmarks[LandmarkIndex.LEFT_HIP],
      landmarks[LandmarkIndex.RIGHT_HIP]
    );

    const torsoHeight = Math.max(0.08, distance2D(shoulderMid, hipMid));
    const elbowOffsetRatio = Math.abs(elbow.x - shoulder.x) / torsoHeight;
    const torsoTiltDeg = calculateTiltFromVerticalDeg(hip, shoulder);

    return {
      elbowAngleDeg: useLeft ? lAngle : rAngle,
      elbowOffsetRatio,
      torsoTiltDeg,
    };
  }

  processFrame(frame: PoseFrame, setNumber: number): MovementAnalysisFrame {
    const confidence = evaluatePoseConfidence(frame.landmarks, [
      [
        LandmarkIndex.LEFT_SHOULDER,
        LandmarkIndex.LEFT_ELBOW,
        LandmarkIndex.LEFT_WRIST,
        LandmarkIndex.LEFT_HIP,
      ],
      [
        LandmarkIndex.RIGHT_SHOULDER,
        LandmarkIndex.RIGHT_ELBOW,
        LandmarkIndex.RIGHT_WRIST,
        LandmarkIndex.RIGHT_HIP,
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
    const { elbowAngleDeg, elbowOffsetRatio, torsoTiltDeg } = this.extractMetrics(smoothed);

    const prevPhase = this.stateMachine.getPhase();
    const step = this.stateMachine.update(elbowAngleDeg, frame.timestampMs);

    if (prevPhase === 'idle' && step.phase !== 'idle') {
      this.startElbowOffsetRatio = elbowOffsetRatio;
      this.maxElbowDriftRatioInRep = 0;
      this.minTorsoTiltInRep = torsoTiltDeg;
      this.maxTorsoTiltInRep = torsoTiltDeg;
    } else if (step.phase !== 'idle') {
      const drift = Math.abs(elbowOffsetRatio - (this.startElbowOffsetRatio ?? elbowOffsetRatio));
      this.maxElbowDriftRatioInRep = Math.max(this.maxElbowDriftRatioInRep, drift);
      this.minTorsoTiltInRep = Math.min(this.minTorsoTiltInRep, torsoTiltDeg);
      this.maxTorsoTiltInRep = Math.max(this.maxTorsoTiltInRep, torsoTiltDeg);
    }

    let completedRep: RepEvaluation | undefined;
    if (step.completedWindow) {
      this.repCounter += 1;
      const swingRange = Math.max(0, this.maxTorsoTiltInRep - this.minTorsoTiltInRep);
      completedRep = scoreBicepCurlRep({
        repNumber: this.repCounter,
        setNumber,
        minElbowAngleDeg: step.completedWindow.minAngleDeg,
        maxElbowAngleDeg: step.completedWindow.maxAngleDeg,
        maxElbowDriftRatio: this.maxElbowDriftRatioInRep,
        torsoSwingRangeDeg: swingRange,
        repDurationMs: step.completedWindow.repDurationMs,
        eccentricMs: step.completedWindow.eccentricMs,
        concentricMs: step.completedWindow.concentricMs,
        timestampMs: step.completedWindow.timestampMs,
        thresholds: this.thresholds,
      });
      this.startElbowOffsetRatio = null;
      this.maxElbowDriftRatioInRep = 0;
    }

    let liveCue = 'Keep elbows pinned at your sides and curl smoothly.';
    if (step.incompleteReason) {
      liveCue = step.incompleteReason;
    } else if (completedRep) {
      liveCue = completedRep.feedback.primaryCue;
    } else if (step.phase === 'descending') {
      liveCue = 'Curl up without swinging your upper arm forward.';
    } else if (step.phase === 'bottom') {
      liveCue = 'Squeeze at the top — lower slowly.';
    } else if (step.phase === 'ascending') {
      liveCue = 'Control the lowering to full arm extension.';
    }

    return {
      phase: step.phase,
      primaryAngleDeg: Math.round(elbowAngleDeg),
      secondaryMetricDeg: Math.round(torsoTiltDeg),
      repProgress: step.repProgress,
      liveCue,
      confidence,
      completedRep,
      invalidAttempt: step.incompleteReason
        ? {
            reason: step.incompleteReason,
            cue: 'Curl higher toward your shoulder before lowering.',
            timestampMs: frame.timestampMs,
          }
        : undefined,
    };
  }
}
