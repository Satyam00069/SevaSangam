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
  ComponentScore,
  ComponentStatus,
  ExerciseAnalyzer,
  MovementAnalysisFrame,
  RepEvaluation,
  RepFeedback,
  SquatThresholds,
} from '@/types/exercise';
import { LandmarkIndex, type PoseFrame, type PoseLandmark } from '@/types/pose';

interface SquatFrameTelemetry {
  kneeAngleDeg: number;
  torsoLeanDeg: number;
  kneeToAnkleRatio: number | null;
}

function statusFromScore(score: number): ComponentStatus {
  if (score >= 82) return 'strong';
  if (score >= 65) return 'good';
  return 'needs_work';
}

export function scoreSquatRep(params: {
  repNumber: number;
  setNumber: number;
  minKneeAngleDeg: number;
  maxKneeAngleDeg: number;
  peakTorsoLeanDeg: number;
  minKneeToAnkleRatio: number | null;
  repDurationMs: number;
  eccentricMs: number;
  concentricMs: number;
  timestampMs: number;
  thresholds?: SquatThresholds;
}): RepEvaluation {
  const cfg = EXERCISES.squats.scoringConfig;
  const t = params.thresholds ?? (cfg.thresholds as SquatThresholds);

  // 1. Depth (25%) — smaller knee angle = deeper squat
  const depthScore = scoreLinear(
    params.minKneeAngleDeg,
    t.idealDepthKneeAngleDeg,
    t.bottomMaxKneeAngleDeg + 18,
    25
  );

  // 2. Knee Alignment (25%) — knee width vs ankle width during bottom/descent
  let kneeAlignmentScore = 82;
  let kneeExplanation =
    'Bilateral knee tracking estimated conservatively (side profile view limits frontal valgus measurement).';
  if (params.minKneeToAnkleRatio !== null) {
    // Ratio >= 0.92 means knees track cleanly outside/over ankles; < 0.72 indicates inward valgus collapse
    kneeAlignmentScore = scoreLinear(params.minKneeToAnkleRatio, 0.95, 0.65, 25);
    kneeExplanation =
      params.minKneeToAnkleRatio >= 0.9
        ? 'Knees stayed well aligned over your toes throughout the descent.'
        : params.minKneeToAnkleRatio >= 0.78
          ? 'Slight inward knee drift noticed near the bottom; press knees gently outward.'
          : 'Noticeable inward knee collapse (valgus) near the bottom; push knees out over mid-foot.';
  }

  // 3. Torso Control (20%)
  const torsoScore = scoreLinear(
    params.peakTorsoLeanDeg,
    t.idealTorsoLeanDeg,
    t.maxTorsoLeanDeg + 15,
    25
  );

  // 4. Tempo (15%)
  const tempoScore = scoreTargetWindow(
    params.repDurationMs,
    t.idealTempoMinMs,
    t.idealTempoMaxMs,
    1800
  );

  // 5. Range of Motion (15%) — combines standing lockout + excursion
  const excursion = Math.max(0, params.maxKneeAngleDeg - params.minKneeAngleDeg);
  const lockoutScore = scoreLinear(params.maxKneeAngleDeg, 168, 145, 35);
  const excursionScore = scoreLinear(excursion, 78, 35, 30);
  const romScore = Math.round(lockoutScore * 0.45 + excursionScore * 0.55);

  const weightsMap = Object.fromEntries(cfg.weights.map((w) => [w.key, w]));

  const rawComponents: Array<{
    key: string;
    score: number;
    explanation: string;
  }> = [
    {
      key: 'depth',
      score: depthScore,
      explanation:
        params.minKneeAngleDeg <= t.idealDepthKneeAngleDeg + 5
          ? `Reached ${Math.round(params.minKneeAngleDeg)}° knee angle — strong parallel or below-parallel depth.`
          : params.minKneeAngleDeg <= 105
            ? `Reached ${Math.round(params.minKneeAngleDeg)}° knee angle — solid depth, slightly above parallel.`
            : `Minimum knee angle was ${Math.round(params.minKneeAngleDeg)}° — try sinking slightly deeper if mobility allows.`,
    },
    {
      key: 'kneeAlignment',
      score: kneeAlignmentScore,
      explanation: kneeExplanation,
    },
    {
      key: 'torsoControl',
      score: torsoScore,
      explanation:
        params.peakTorsoLeanDeg <= t.idealTorsoLeanDeg + 6
          ? `Torso stayed upright (${Math.round(params.peakTorsoLeanDeg)}° max forward lean).`
          : `Torso leaned forward up to ${Math.round(params.peakTorsoLeanDeg)}° — brace your core and keep chest proud.`,
    },
    {
      key: 'tempo',
      score: tempoScore,
      explanation:
        params.repDurationMs < t.idealTempoMinMs
          ? `Rep completed quickly (${(params.repDurationMs / 1000).toFixed(1)}s) — slow the lowering phase slightly.`
          : params.repDurationMs > t.idealTempoMaxMs
            ? `Long rep duration (${(params.repDurationMs / 1000).toFixed(1)}s) — keep a steady cadence.`
            : `Controlled tempo (${(params.repDurationMs / 1000).toFixed(1)}s total: ${(params.eccentricMs / 1000).toFixed(1)}s down / ${(params.concentricMs / 1000).toFixed(1)}s up).`,
    },
    {
      key: 'rangeOfMotion',
      score: romScore,
      explanation:
        params.maxKneeAngleDeg >= 160
          ? `Full standing extension (${Math.round(params.maxKneeAngleDeg)}°) with ${Math.round(excursion)}° total knee excursion.`
          : `Finish tall at the top (max knee angle ${Math.round(params.maxKneeAngleDeg)}°).`,
    },
  ];

  const componentScores: ComponentScore[] = rawComponents.map((c) => {
    const weight = weightsMap[c.key]?.weight ?? 0.2;
    const label = weightsMap[c.key]?.label ?? c.key;
    const clampedScore = clamp(Math.round(c.score), 0, 100);
    return {
      key: c.key,
      label,
      score: clampedScore,
      weight,
      weightedPoints: Math.round(clampedScore * weight * 10) / 10,
      status: statusFromScore(clampedScore),
      explanation: c.explanation,
    };
  });

  const totalScore = Math.round(
    componentScores.reduce((sum, c) => sum + c.score * c.weight, 0)
  );

  // Determine single clear corrective cue + strengths
  const lowest = componentScores.slice().sort((a, b) => a.score - b.score)[0];
  const strengths = componentScores
    .filter((c) => c.score >= 82)
    .map((c) => `${c.label} (${c.score}/100)`);

  let primaryCue = 'Strong, controlled squat — maintain that rhythm.';
  const cues: string[] = [];

  if (lowest && lowest.score < 80) {
    if (lowest.key === 'depth') {
      primaryCue = 'Try a slightly deeper squat while keeping heels grounded.';
    } else if (lowest.key === 'kneeAlignment') {
      primaryCue = 'Press your knees gently outward over your toes.';
    } else if (lowest.key === 'torsoControl') {
      primaryCue = 'Keep your torso more stable and chest proud.';
    } else if (lowest.key === 'tempo') {
      primaryCue =
        params.repDurationMs < t.idealTempoMinMs
          ? 'Slow down the descent for more control.'
          : 'Keep a steady, smooth rhythm through the rep.';
    } else if (lowest.key === 'rangeOfMotion') {
      primaryCue = 'Stand tall to full extension between repetitions.';
    }
    cues.push(primaryCue);
  } else {
    cues.push(primaryCue);
  }

  const feedback: RepFeedback = {
    primaryCue,
    cues,
    strengths: strengths.length > 0 ? strengths : ['Completed full repetition cycle'],
    summary: `Scored ${totalScore}/100 with ${Math.round(params.minKneeAngleDeg)}° bottom knee flexion and ${Math.round(params.peakTorsoLeanDeg)}° peak torso lean.`,
  };

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `rep_${params.setNumber}_${params.repNumber}_${Date.now()}`,
    repNumber: params.repNumber,
    setNumber: params.setNumber,
    exerciseId: 'squats',
    isValid: true,
    formScore: clamp(totalScore, 0, 100),
    componentScores,
    feedback,
    durationMs: Math.round(params.repDurationMs),
    eccentricMs: Math.round(params.eccentricMs),
    concentricMs: Math.round(params.concentricMs),
    minPrimaryAngleDeg: Math.round(params.minKneeAngleDeg),
    maxPrimaryAngleDeg: Math.round(params.maxKneeAngleDeg),
    timestampMs: params.timestampMs,
  };
}

export class SquatAnalyzer implements ExerciseAnalyzer {
  readonly exerciseId = 'squats' as const;
  private readonly smoother = new LandmarkSmoother();
  private readonly thresholds = EXERCISES.squats.scoringConfig.thresholds as SquatThresholds;
  private readonly stateMachine: RepStateMachine;

  private repCounter = 0;
  private peakTorsoLeanInRep = 0;
  private minKneeToAnkleRatioInRep: number | null = null;

  constructor() {
    this.stateMachine = new RepStateMachine({
      extendedAngleDeg: this.thresholds.standingKneeAngleDeg,
      startDescentAngleDeg: this.thresholds.startDescentKneeAngleDeg,
      bottomMaxAngleDeg: this.thresholds.bottomMaxKneeAngleDeg,
      ascentEndAngleDeg: this.thresholds.ascentEndKneeAngleDeg,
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
    this.peakTorsoLeanInRep = 0;
    this.minKneeToAnkleRatioInRep = null;
  }

  setPaused(paused: boolean): void {
    this.stateMachine.setPaused(paused);
  }

  private extractTelemetry(landmarks: PoseLandmark[]): SquatFrameTelemetry {
    const lHip = landmarks[LandmarkIndex.LEFT_HIP];
    const lKnee = landmarks[LandmarkIndex.LEFT_KNEE];
    const lAnkle = landmarks[LandmarkIndex.LEFT_ANKLE];
    const rHip = landmarks[LandmarkIndex.RIGHT_HIP];
    const rKnee = landmarks[LandmarkIndex.RIGHT_KNEE];
    const rAnkle = landmarks[LandmarkIndex.RIGHT_ANKLE];
    const lShoulder = landmarks[LandmarkIndex.LEFT_SHOULDER];
    const rShoulder = landmarks[LandmarkIndex.RIGHT_SHOULDER];

    const leftConf = Math.min(
      getLandmarkConfidence(lHip),
      getLandmarkConfidence(lKnee),
      getLandmarkConfidence(lAnkle)
    );
    const rightConf = Math.min(
      getLandmarkConfidence(rHip),
      getLandmarkConfidence(rKnee),
      getLandmarkConfidence(rAnkle)
    );

    const leftAngle = calculateAngle2D(lHip, lKnee, lAnkle);
    const rightAngle = calculateAngle2D(rHip, rKnee, rAnkle);

    let kneeAngleDeg: number;
    if (leftConf >= 0.55 && rightConf >= 0.55) {
      kneeAngleDeg = (leftAngle + rightAngle) / 2;
    } else if (leftConf >= rightConf) {
      kneeAngleDeg = leftAngle;
    } else {
      kneeAngleDeg = rightAngle;
    }

    const hipMid = midpoint(lHip, rHip);
    const shoulderMid = midpoint(lShoulder, rShoulder);
    const torsoLeanDeg = calculateTiltFromVerticalDeg(hipMid, shoulderMid);

    // Frontal knee-to-ankle alignment only meaningful when facing front/angled (shoulders separated horizontally)
    const shoulderWidth = Math.abs(lShoulder.x - rShoulder.x);
    const ankleWidth = distance2D(lAnkle, rAnkle);
    const kneeWidth = distance2D(lKnee, rKnee);
    let kneeToAnkleRatio: number | null = null;
    if (shoulderWidth > 0.08 && ankleWidth > 0.04 && leftConf >= 0.55 && rightConf >= 0.55) {
      kneeToAnkleRatio = kneeWidth / ankleWidth;
    }

    return {
      kneeAngleDeg,
      torsoLeanDeg,
      kneeToAnkleRatio,
    };
  }

  processFrame(frame: PoseFrame, setNumber: number): MovementAnalysisFrame {
    const confidence = evaluatePoseConfidence(frame.landmarks, [
      [
        LandmarkIndex.LEFT_SHOULDER,
        LandmarkIndex.LEFT_HIP,
        LandmarkIndex.LEFT_KNEE,
        LandmarkIndex.LEFT_ANKLE,
      ],
      [
        LandmarkIndex.RIGHT_SHOULDER,
        LandmarkIndex.RIGHT_HIP,
        LandmarkIndex.RIGHT_KNEE,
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
    const telemetry = this.extractTelemetry(smoothed);
    const prevPhase = this.stateMachine.getPhase();
    const step = this.stateMachine.update(telemetry.kneeAngleDeg, frame.timestampMs);

    if (prevPhase === 'idle' && step.phase !== 'idle') {
      this.peakTorsoLeanInRep = telemetry.torsoLeanDeg;
      this.minKneeToAnkleRatioInRep = telemetry.kneeToAnkleRatio;
    } else if (step.phase !== 'idle') {
      this.peakTorsoLeanInRep = Math.max(this.peakTorsoLeanInRep, telemetry.torsoLeanDeg);
      if (telemetry.kneeToAnkleRatio !== null) {
        this.minKneeToAnkleRatioInRep =
          this.minKneeToAnkleRatioInRep === null
            ? telemetry.kneeToAnkleRatio
            : Math.min(this.minKneeToAnkleRatioInRep, telemetry.kneeToAnkleRatio);
      }
    }

    let completedRep: RepEvaluation | undefined;
    if (step.completedWindow) {
      this.repCounter += 1;
      completedRep = scoreSquatRep({
        repNumber: this.repCounter,
        setNumber,
        minKneeAngleDeg: step.completedWindow.minAngleDeg,
        maxKneeAngleDeg: step.completedWindow.maxAngleDeg,
        peakTorsoLeanDeg: this.peakTorsoLeanInRep,
        minKneeToAnkleRatio: this.minKneeToAnkleRatioInRep,
        repDurationMs: step.completedWindow.repDurationMs,
        eccentricMs: step.completedWindow.eccentricMs,
        concentricMs: step.completedWindow.concentricMs,
        timestampMs: step.completedWindow.timestampMs,
        thresholds: this.thresholds,
      });
      this.peakTorsoLeanInRep = 0;
      this.minKneeToAnkleRatioInRep = null;
    }

    let liveCue = 'Stand tall and initiate with hips back.';
    if (step.incompleteReason) {
      liveCue = step.incompleteReason;
    } else if (completedRep) {
      liveCue = completedRep.feedback.primaryCue;
    } else if (step.phase === 'descending') {
      liveCue =
        telemetry.torsoLeanDeg > this.thresholds.maxTorsoLeanDeg
          ? 'Keep your chest upright and core braced.'
          : 'Control the descent toward parallel.';
    } else if (step.phase === 'bottom') {
      liveCue = 'Good depth — drive cleanly through mid-foot.';
    } else if (step.phase === 'ascending') {
      liveCue = 'Push knees gently outward as you stand.';
    }

    return {
      phase: step.phase,
      primaryAngleDeg: Math.round(telemetry.kneeAngleDeg),
      secondaryMetricDeg: Math.round(telemetry.torsoLeanDeg),
      repProgress: step.repProgress,
      liveCue,
      confidence,
      completedRep,
      invalidAttempt: step.incompleteReason
        ? {
            reason: step.incompleteReason,
            cue: 'Sink closer to parallel before standing back up.',
            timestampMs: frame.timestampMs,
          }
        : undefined,
    };
  }
}
