/**
 * Turns noisy, delayed 1D positions into a calm paddle position for "now".
 *
 * 1. A One Euro filter (Casiez et al. 2012) smooths the position: a low-pass
 *    whose cutoff rises with speed, so a fast finger does not lag.
 * 2. The way the finger has gone since the measurement is added, but only for
 *    real movements. Trembling also has a velocity, and extrapolating it would
 *    make it several times larger. As soon as the finger brakes, the estimate
 *    ends where it would come to a stop. Otherwise the paddle would shoot past
 *    the target after every fast movement and bounce back.
 * 3. The result glides to new values instead of jumping with every camera frame.
 * 4. A small dead band keeps the paddle still while the finger only trembles.
 */

export interface PredictorParams {
  /** Cutoff at rest in Hz. Lower is steadier but slower. */
  minCutoff: number;
  /** How much the cutoff rises per unit of speed. */
  beta: number;
  /** Cutoff in Hz for the velocity estimate, applied twice. */
  velocityCutoff: number;
  /** Cutoff in Hz for the acceleration estimate, which is made from the velocity. */
  accelerationCutoff: number;
  /**
   * Share of the delay that gets extrapolated, 0 to 1. The time since the last
   * measurement always counts in full, or the paddle would stutter at 30 fps.
   */
  gain: number;
  /** Braking counts this many times, because its estimate comes late. */
  brakeGain: number;
  /** The way added for the delay never gets longer than this. */
  maxLead: number;
  /** The way added for the time since the last measurement never gets longer than this. */
  maxStep: number;
  /** Speed (units per second) at which half of the extrapolation is applied. */
  quietSpeed: number;
  /** Time constant in s with which the shown position glides to its target. */
  ease: number;
  /** The shown position stays while the target is within this distance. */
  deadBand: number;
}

/** Found with scripts/tune-predictor.ts. Units: 1 = the calibrated range. */
export const DEFAULT_PARAMS: PredictorParams = {
  minCutoff: 1,
  beta: 40,
  velocityCutoff: 12,
  accelerationCutoff: 12,
  gain: 0.5,
  brakeGain: 3,
  maxLead: 0.04,
  maxStep: 0.06,
  quietSpeed: 0.4,
  ease: 0.025,
  deadBand: 0.008,
};

/** The paddle moves on for this long when no new measurement arrives. */
const MAX_SINCE_MS = 50;

const alpha = (cutoff: number, dt: number): number => {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
};

/** Leaves small values as they are and approaches `max` for large ones. */
const limit = (value: number, max: number): number => max * Math.tanh(value / max);

export class Predictor {
  readonly params: PredictorParams;
  private x = 0;
  private raw = 0;
  private v1 = 0;
  private v = 0;
  private a = 0;
  private at = -Infinity;

  private eased = 0;
  private shown = 0;
  private shownAt = -Infinity;

  constructor(params: PredictorParams = DEFAULT_PARAMS) {
    this.params = params;
  }

  reset(): void {
    this.at = this.shownAt = -Infinity;
    this.v = this.v1 = this.a = 0;
  }

  /** @param at time of the measurement in ms */
  push(value: number, at: number): void {
    const dt = (at - this.at) / 1000;
    if (dt <= 0) return;
    if (dt > 0.25) {
      // First measurement, or the finger was gone: start over from here.
      this.x = this.raw = value;
      this.v = this.v1 = this.a = 0;
      this.at = at;
      return;
    }
    const { minCutoff, beta, velocityCutoff, accelerationCutoff, quietSpeed } = this.params;
    const share = alpha(velocityCutoff, dt);
    const oldV = this.v;
    this.v1 += share * ((value - this.raw) / dt - this.v1);
    this.v += share * (this.v1 - this.v);
    this.a += alpha(accelerationCutoff, dt) * ((this.v - oldV) / dt - this.a);
    const speed = Math.max(0, Math.abs(this.v) - quietSpeed / 2);
    this.x += alpha(minCutoff + beta * speed, dt) * (value - this.x);
    this.raw = value;
    this.at = at;
  }

  /**
   * The position to draw. Call it once per displayed frame.
   * @param now current time in ms, same clock as `push`
   * @param delay ms that pass outside our view: camera and display
   */
  show(now: number, delay: number): number {
    if (this.at === -Infinity) return this.x;
    const { ease, deadBand } = this.params;
    const target = this.extrapolate(now, delay);
    if (this.shownAt === -Infinity) {
      this.eased = this.shown = target;
    } else {
      const dt = Math.max(0, now - this.shownAt) / 1000;
      this.eased += (1 - Math.exp(-dt / ease)) * (target - this.eased);
      this.shown = Math.min(this.eased + deadBand, Math.max(this.eased - deadBand, this.shown));
    }
    this.shownAt = now;
    return this.shown;
  }

  private extrapolate(now: number, delay: number): number {
    const { gain, brakeGain, maxLead, maxStep, quietSpeed, ease } = this.params;
    const speed = Math.abs(this.v);
    const since = Math.min(MAX_SINCE_MS, Math.max(0, now - this.at)) / 1000;
    // Gliding lags behind by `ease`, so look that much further ahead.
    const ahead = (gain * delay) / 1000 + ease;
    const way = limit(speed * since, maxStep) + limit(speed * ahead, maxLead);

    // Share of the way that is left if the finger keeps braking as it does now.
    const braking = this.a * this.v < 0 ? brakeGain * Math.abs(this.a) : 0;
    const stop = braking > 0 ? speed / braking : Infinity;
    const time = since + ahead;
    const left = time < stop ? 1 - time / stop / 2 : stop / time / 2;

    const moving = speed ** 2 / (speed ** 2 + quietSpeed ** 2);
    return this.x + Math.sign(this.v) * way * left * moving;
  }
}
