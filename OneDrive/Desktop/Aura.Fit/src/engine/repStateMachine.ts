import type { RepPhase } from '@/types/exercise';

export interface RepStateConfig {
  /** Angle above which user is in neutral extended position (e.g. standing ~162°) */
  extendedAngleDeg: number;
  /** Angle below which eccentric descent clearly starts (e.g. 152°) */
  startDescentAngleDeg: number;
  /** Angle at or below which user has reached valid bottom/peak flexion (e.g. 118° for squat, 68° for curl) */
  bottomMaxAngleDeg: number;
  /** Angle above which concentric return completes the rep (e.g. 158°) */
  ascentEndAngleDeg: number;
  /** Hysteresis margin in degrees to prevent phase flicker */
  hysteresisDeg: number;
  /** Minimum ms spent in a phase before transitioning further */
  minPhaseDurationMs: number;
  /** Minimum total rep duration in ms */
  minRepDurationMs: number;
  /** Cooldown ms after a completed rep before starting a new rep */
  debounceMs: number;
}

export interface CompletedRepWindow {
  repDurationMs: number;
  eccentricMs: number;
  concentricMs: number;
  minAngleDeg: number;
  maxAngleDeg: number;
  timestampMs: number;
}

export interface RepStateStepResult {
  phase: RepPhase;
  repProgress: number; // 0 (extended) -> 1 (bottom)
  completedWindow?: CompletedRepWindow;
  incompleteReason?: string;
}

/**
 * Deterministic flexion-extension repetition state machine with hysteresis,
 * minimum phase duration, debouncing, pause compensation, and incomplete-rep detection.
 */
export class RepStateMachine {
  private phase: RepPhase = 'idle';
  private phaseEnteredMs = 0;
  private repStartMs = 0;
  private bottomEnteredMs = 0;
  private bottomExitedMs = 0;
  private lastCompletedMs = -Infinity;
  private minAngleInRep = 180;
  private maxAngleInRep = 0;
  private reachedBottom = false;

  private paused = false;
  private pauseStartedMs: number | null = null;
  private readonly config: RepStateConfig;

  constructor(config: RepStateConfig) {
    this.config = config;
  }

  getPhase(): RepPhase {
    return this.phase;
  }

  setPaused(paused: boolean, nowMs: number = performance.now()): void {
    if (paused === this.paused) return;
    if (paused) {
      this.paused = true;
      this.pauseStartedMs = nowMs;
    } else {
      if (this.pauseStartedMs !== null) {
        const pausedDelta = Math.max(0, nowMs - this.pauseStartedMs);
        this.phaseEnteredMs += pausedDelta;
        if (this.repStartMs > 0) this.repStartMs += pausedDelta;
        if (this.bottomEnteredMs > 0) this.bottomEnteredMs += pausedDelta;
        if (this.bottomExitedMs > 0) this.bottomExitedMs += pausedDelta;
        if (Number.isFinite(this.lastCompletedMs)) this.lastCompletedMs += pausedDelta;
      }
      this.paused = false;
      this.pauseStartedMs = null;
    }
  }

  reset(): void {
    this.phase = 'idle';
    this.phaseEnteredMs = 0;
    this.repStartMs = 0;
    this.bottomEnteredMs = 0;
    this.bottomExitedMs = 0;
    this.lastCompletedMs = -Infinity;
    this.minAngleInRep = 180;
    this.maxAngleInRep = 0;
    this.reachedBottom = false;
    this.paused = false;
    this.pauseStartedMs = null;
  }

  private computeProgress(angleDeg: number): number {
    const span = Math.max(10, this.config.extendedAngleDeg - this.config.bottomMaxAngleDeg);
    const ratio = (this.config.extendedAngleDeg - angleDeg) / span;
    return Math.min(1, Math.max(0, ratio));
  }

  update(angleDeg: number, timestampMs: number): RepStateStepResult {
    if (this.paused) {
      return {
        phase: this.phase,
        repProgress: this.computeProgress(angleDeg),
      };
    }

    const {
      extendedAngleDeg,
      startDescentAngleDeg,
      bottomMaxAngleDeg,
      ascentEndAngleDeg,
      hysteresisDeg,
      minPhaseDurationMs,
      minRepDurationMs,
      debounceMs,
    } = this.config;

    const timeInPhase = timestampMs - this.phaseEnteredMs;

    if (this.phase === 'completed') {
      if (timeInPhase >= 150) {
        this.phase = 'idle';
        this.phaseEnteredMs = timestampMs;
      }
    }

    switch (this.phase) {
      case 'idle': {
        this.minAngleInRep = angleDeg;
        this.maxAngleInRep = angleDeg;
        this.reachedBottom = false;

        if (timestampMs - this.lastCompletedMs < debounceMs) {
          break;
        }

        if (angleDeg <= startDescentAngleDeg) {
          this.phase = 'starting';
          this.phaseEnteredMs = timestampMs;
          this.repStartMs = timestampMs;
          this.minAngleInRep = angleDeg;
          this.maxAngleInRep = Math.max(extendedAngleDeg, angleDeg);
        }
        break;
      }

      case 'starting': {
        this.minAngleInRep = Math.min(this.minAngleInRep, angleDeg);
        this.maxAngleInRep = Math.max(this.maxAngleInRep, angleDeg);

        if (angleDeg >= extendedAngleDeg + hysteresisDeg * 0.5 && timeInPhase >= minPhaseDurationMs) {
          // Returned to standing before truly descending
          this.phase = 'idle';
          this.phaseEnteredMs = timestampMs;
        } else if (
          angleDeg <= startDescentAngleDeg - hysteresisDeg &&
          timeInPhase >= minPhaseDurationMs
        ) {
          this.phase = 'descending';
          this.phaseEnteredMs = timestampMs;
        }
        break;
      }

      case 'descending': {
        this.minAngleInRep = Math.min(this.minAngleInRep, angleDeg);
        this.maxAngleInRep = Math.max(this.maxAngleInRep, angleDeg);

        if (angleDeg <= bottomMaxAngleDeg && timeInPhase >= minPhaseDurationMs) {
          this.phase = 'bottom';
          this.phaseEnteredMs = timestampMs;
          this.bottomEnteredMs = timestampMs;
          this.reachedBottom = true;
        } else if (
          angleDeg >= ascentEndAngleDeg &&
          timeInPhase >= minPhaseDurationMs &&
          !this.reachedBottom
        ) {
          // User returned to extended posture without hitting bottom depth
          this.phase = 'idle';
          this.phaseEnteredMs = timestampMs;
          this.lastCompletedMs = timestampMs;
          return {
            phase: 'idle',
            repProgress: this.computeProgress(angleDeg),
            incompleteReason: 'Incomplete range of motion — lower deeper before returning.',
          };
        }
        break;
      }

      case 'bottom': {
        this.minAngleInRep = Math.min(this.minAngleInRep, angleDeg);
        this.maxAngleInRep = Math.max(this.maxAngleInRep, angleDeg);

        if (
          angleDeg >= bottomMaxAngleDeg + hysteresisDeg &&
          timeInPhase >= minPhaseDurationMs
        ) {
          this.phase = 'ascending';
          this.phaseEnteredMs = timestampMs;
          this.bottomExitedMs = timestampMs;
        }
        break;
      }

      case 'ascending': {
        this.minAngleInRep = Math.min(this.minAngleInRep, angleDeg);
        this.maxAngleInRep = Math.max(this.maxAngleInRep, angleDeg);

        if (angleDeg <= bottomMaxAngleDeg - hysteresisDeg * 0.5 && timeInPhase >= minPhaseDurationMs) {
          // Dropped back down to bottom before finishing ascent
          this.phase = 'bottom';
          this.phaseEnteredMs = timestampMs;
        } else if (angleDeg >= ascentEndAngleDeg && timeInPhase >= minPhaseDurationMs) {
          const repDurationMs = timestampMs - this.repStartMs;
          if (repDurationMs < minRepDurationMs) {
            this.phase = 'idle';
            this.phaseEnteredMs = timestampMs;
            return {
              phase: 'idle',
              repProgress: this.computeProgress(angleDeg),
              incompleteReason: 'Movement too fast to verify form.',
            };
          }

          const eccentricMs = Math.max(150, this.bottomEnteredMs - this.repStartMs);
          const concentricMs = Math.max(150, timestampMs - (this.bottomExitedMs || this.bottomEnteredMs));

          this.phase = 'completed';
          this.phaseEnteredMs = timestampMs;
          this.lastCompletedMs = timestampMs;

          return {
            phase: 'completed',
            repProgress: 0,
            completedWindow: {
              repDurationMs,
              eccentricMs,
              concentricMs,
              minAngleDeg: this.minAngleInRep,
              maxAngleDeg: this.maxAngleInRep,
              timestampMs,
            },
          };
        }
        break;
      }

      default:
        break;
    }

    return {
      phase: this.phase,
      repProgress: this.computeProgress(angleDeg),
    };
  }
}
