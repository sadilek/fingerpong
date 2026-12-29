/**
 * Measures the delay of the loop "draw, display, light, camera, frame arrives".
 * The screen flashes, the player's face gets brighter, and the camera sees it.
 * That loop is the same one a finger movement goes through, minus the detection.
 */

export interface LumaSample {
  /** Arrival time of the frame in ms. */
  at: number;
  /** Mean brightness of the frame. */
  luma: number;
}

/** The moment at which the screen was drawn white or black. */
export interface FlashEdge {
  at: number;
  white: boolean;
}

export interface LatencyResult {
  delay: number;
  /** Correlation between flashes and brightness, 0 to 1. */
  confidence: number;
}

export const FLASH_COUNT = 6;
/** Below this correlation the room is too bright or the screen too far away. */
export const MIN_CONFIDENCE = 0.6;
const MAX_DELAY = 300;

/**
 * Durations of the white and black phases in ms. Irregular, so that a shift by
 * one full period cannot look like a match. Stays below two flashes a second,
 * under the limit of three that WCAG sets for photosensitive people.
 */
export function flashSchedule(random: () => number = Math.random): number[] {
  const phases: number[] = [];
  for (let i = 0; i < FLASH_COUNT * 2; i++) phases.push(280 + random() * 170);
  return phases;
}

export function estimateDelay(edges: FlashEdge[], samples: LumaSample[]): LatencyResult | null {
  if (edges.length < 4 || samples.length < 30) return null;
  const luma = detrend(samples.map((s) => s.luma), samples);

  let best: LatencyResult | null = null;
  for (let delay = 0; delay <= MAX_DELAY; delay += 1) {
    const model = detrend(samples.map((s) => whiteShare(edges, s.at - delay)), samples);
    const confidence = correlate(model, luma);
    if (!best || confidence > best.confidence) best = { delay, confidence };
  }
  return best && best.confidence >= MIN_CONFIDENCE ? best : null;
}

/** Share of white light during an exposure of about 16 ms centred on `t`. */
function whiteShare(edges: FlashEdge[], t: number): number {
  let sum = 0;
  for (let k = -3; k <= 3; k++) {
    let white = false;
    for (const e of edges) {
      if (e.at > t + (k * 16) / 6) break;
      white = e.white;
    }
    sum += white ? 1 : 0;
  }
  return sum / 7;
}

/** Subtracts the moving average over ±400 ms, which removes auto exposure and movement. */
function detrend(values: number[], samples: LumaSample[]): number[] {
  return values.map((v, i) => {
    let sum = 0;
    let n = 0;
    for (let j = 0; j < values.length; j++) {
      if (Math.abs(samples[j].at - samples[i].at) <= 400) {
        sum += values[j];
        n++;
      }
    }
    return v - sum / n;
  });
}

function correlate(a: number[], b: number[]): number {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
