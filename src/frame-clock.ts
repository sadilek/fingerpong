/** Number of frames over which the usual arrival delay is averaged. */
const WINDOW = 120;
/** If a frame is off by more than this many ms, the camera's clock was restarted. */
const MAX_SHIFT = 250;

/**
 * Places camera frames on our clock.
 *
 * Frames arrive unevenly, a few ms early or late. Speeds computed from arrival
 * times jump accordingly, and the paddle twitches. The camera's own timestamps
 * are even but have an unknown zero point. So this takes the spacing from the
 * camera and only the average offset from the arrivals.
 */
export class FrameClock {
  private offset = 0;
  private count = 0;
  private last = -Infinity;

  /**
   * @param stamp the camera's timestamp in ms, if there is one
   * @param arrived when the frame arrived in ms, on our clock
   */
  time(stamp: number | null | undefined, arrived: number): number {
    if (stamp == null || !Number.isFinite(stamp)) return arrived;
    const offset = arrived - stamp;
    if (stamp <= this.last || Math.abs(offset - this.offset) > MAX_SHIFT) this.count = 0;
    this.last = stamp;
    this.count = Math.min(WINDOW, this.count + 1);
    this.offset += (offset - this.offset) / this.count;
    return stamp + this.offset;
  }
}
