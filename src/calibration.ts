/** Fingertip position in units of the camera image height, so x and y are comparable. */
export interface Point {
  x: number;
  y: number;
}

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Shortest usable way between the two end positions, in image heights. */
export const MIN_RANGE = 0.12;

/**
 * Detects that the finger is held still: every point of the last `duration` ms
 * lies within `radius` of their mean.
 */
export class HoldDetector {
  readonly radius: number;
  readonly duration: number;
  private points: (Point & { at: number })[] = [];

  constructor(radius = 0.025, duration = 1200) {
    this.radius = radius;
    this.duration = duration;
  }

  reset(): void {
    this.points = [];
  }

  /** @returns progress from 0 to 1, and the held position once it reaches 1 */
  push(p: Point | null, at: number): { progress: number; held: Point | null } {
    if (!p) {
      this.reset();
      return { progress: 0, held: null };
    }
    this.points.push({ ...p, at });
    let mean = this.mean();
    // Drop the oldest points until the rest fits into the circle.
    while (this.points.some((q) => distance(q, mean) > this.radius)) {
      this.points.shift();
      mean = this.mean();
    }
    const progress = Math.min(1, (at - this.points[0].at) / this.duration);
    if (progress < 1) return { progress, held: null };
    this.reset();
    return { progress, held: mean };
  }

  private mean(): Point {
    const n = this.points.length;
    let x = 0;
    let y = 0;
    for (const p of this.points) {
      x += p.x / n;
      y += p.y / n;
    }
    return { x, y };
  }
}

export interface Calibration {
  top: Point;
  bottom: Point;
}

/**
 * Where the finger is on the line from top to bottom: 0 at the top position,
 * 1 at the bottom one. Not clamped. The line may be slanted or even horizontal.
 */
export function project({ top, bottom }: Calibration, p: Point): number {
  const dx = bottom.x - top.x;
  const dy = bottom.y - top.y;
  return ((p.x - top.x) * dx + (p.y - top.y) * dy) / (dx * dx + dy * dy);
}

/** Share of the range at each end where the paddle already touches the wall. */
const END_MARGIN = 0.04;

/** Projected position to paddle position, 0 (top) to 1 (bottom). */
export const toPaddle = (t: number): number =>
  Math.min(1, Math.max(0, (t - END_MARGIN) / (1 - 2 * END_MARGIN)));
