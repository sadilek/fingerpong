/**
 * Finds good defaults for src/predictor.ts by simulating a player.
 * Run: npm run tune
 *
 * The simulated finger moves between random targets along minimum-jerk curves,
 * with rests in between. On top come the trembling of a hand held in the air,
 * landmark noise, frames that arrive unevenly or not at all, abrupt stops, and a
 * delay that differs from the one the game assumes. Earlier versions left those
 * out, and their best values made the paddle twitch or shoot past the target.
 * Positions are in units of the calibrated range.
 */
import { FrameClock } from '../src/frame-clock.ts';
import { DEFAULT_PARAMS, Predictor, type PredictorParams } from '../src/predictor.ts';

const SECONDS = 90;
/** Way of the paddle on the court, to give results in pixels. */
const PIXELS = 504;
/** Share of the loop delay that lies in front of the frame's arrival. The rest is the display. */
const CAMERA_SHARE = 0.65;
/** Uneven arrival of frames in ms, standard deviation. */
const ARRIVAL_JITTER = 3.5;

interface World {
  name: string;
  fps: number;
  /** What the game assumes, in ms. */
  delay: number;
  realDelay: number;
  /** The finger stops at full speed instead of slowing down. */
  abrupt: boolean;
  /** Landmark noise, standard deviation. In good light about 0.0012, a real camera has more. */
  noise: number;
  /** Amplitude of the trembling. */
  tremor: number;
}

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal, near enough. */
const gauss = (r: () => number) => (r() + r() + r() + r() - 2) * 1.73;

/** Millisecond by millisecond: where the player wants to be, and how far the hand trembles. */
function makeTrack(seed: number, abrupt: boolean) {
  const r = rng(seed);
  const intended = new Float64Array(SECONDS * 1000);
  const rest = new Uint8Array(intended.length);
  const moves: { target: number; way: number; end: number; until: number }[] = [];
  let t = 0;
  let from = 0.5;
  while (t < intended.length) {
    const restMs = 250 + r() * 800;
    if (moves.length) moves.at(-1)!.until = t + restMs;
    for (let i = 0; i < restMs && t < intended.length; i++, t++) {
      intended[t] = from;
      rest[t] = i > 350 ? 1 : 0;
    }
    const to = 0.08 + 0.84 * r();
    // From leisurely to a flick. A third of the movements brake late.
    const moveMs = 130 + Math.abs(to - from) * 250 + r() * 300;
    const skew = r() < 0.35 ? 1.35 + r() * 0.5 : 1;
    for (let i = 0; i < moveMs && t < intended.length; i++, t++) {
      const s = (i / moveMs) ** skew;
      const share = abrupt ? (s < 0.3 ? s ** 2 / 0.6 : s - 0.15) / 0.85 : s ** 3 * (10 - 15 * s + 6 * s ** 2);
      intended[t] = from + (to - from) * share;
    }
    if (t < intended.length) moves.push({ target: to, way: to - from, end: t, until: t });
    from = to;
  }
  const waves = [3.5, 6, 8.5, 10.5].map((hz) => ({ hz, phase: r() * 6 }));
  const trembling = intended.map((_, i) => {
    let sum = 0;
    for (const w of waves) {
      w.phase += (2 * Math.PI * w.hz * (1 + 0.3 * Math.sin(i / 1700 + w.hz))) / 1000;
      sum += Math.sin(w.phase) * (0.6 + 0.4 * Math.sin(i / 900 + w.hz * 2));
    }
    return sum / 1.1;
  });
  return { intended, trembling, rest, moves };
}

const tracks = new Map<string, ReturnType<typeof makeTrack>>();

function evaluate(params: PredictorParams, world: World, seed: number) {
  const { fps, delay, realDelay, abrupt, noise, tremor } = world;
  const key = `${seed} ${abrupt}`;
  if (!tracks.has(key)) tracks.set(key, makeTrack(seed, abrupt));
  const { intended, trembling, rest, moves } = tracks.get(key)!;
  const r = rng(seed + 1);
  const predictor = new Predictor(params);
  const clock = new FrameClock();
  const frame = 1000 / fps;
  const queue: { ready: number; at: number; value: number }[] = [];
  let next = 200;
  let ready = 0;
  let squares = 0, n = 0, twitch = 0, reversals = 0, restSeconds = 0;
  let s1 = NaN, s2 = NaN, w1 = NaN, w2 = NaN;
  let extreme = NaN, direction = 0;
  const beyond = new Float64Array(moves.length);
  let move = -1;

  for (let now = 200; now < intended.length - 1; now += 1000 / 60) {
    for (; next <= now; next += frame) {
      const arrived = next + Math.max(-6, Math.min(12, ARRIVAL_JITTER * gauss(r)));
      // Mean over the exposure, as motion blur would give it.
      const centre = next - realDelay * CAMERA_SHARE;
      let value = noise * gauss(r);
      for (let k = -4; k <= 4; k++) {
        const i = Math.max(0, Math.round(centre + (k / 8) * Math.min(frame, 16)));
        value += (intended[i] + tremor * trembling[i]) / 9;
      }
      if (r() < 0.02) continue; // dropped
      ready = Math.max(ready + 6, arrived + 8 + 2 * r());
      queue.push({ ready, at: clock.time(next, arrived), value });
    }
    while (queue.length && queue[0].ready <= now) {
      const { value, at } = queue.shift()!;
      predictor.push(value, at);
    }
    const shown = Math.min(1, Math.max(0, predictor.show(now, delay)));
    if (now < 1500) continue; // let the filter settle

    const i = Math.min(intended.length - 1, Math.round(now + realDelay * (1 - CAMERA_SHARE)));
    const wanted = intended[i];
    squares += (shown - wanted) ** 2;
    n++;
    if (!Number.isNaN(s2)) twitch += (shown - 2 * s1 + s2 - (wanted - 2 * w1 + w2)) ** 2;
    [s2, s1, w2, w1] = [s1, shown, w1, wanted];

    while (move + 1 < moves.length && moves[move + 1].end - 100 <= i) move++;
    if (move >= 0 && i < moves[move].until) {
      beyond[move] = Math.max(beyond[move], Math.sign(moves[move].way) * (shown - moves[move].target));
    }

    // While the finger rests: how often does the paddle turn round by more than 2 px?
    if (!rest[i]) {
      extreme = NaN;
      direction = 0;
      continue;
    }
    restSeconds += 1 / 60;
    const d = shown - extreme;
    if (Number.isNaN(extreme) || d * direction > 0 || (direction === 0 && d !== 0)) {
      direction = Number.isNaN(d) ? 0 : Math.sign(d);
      extreme = shown;
    } else if (Math.abs(d) > 2 / PIXELS) {
      reversals++;
      direction = Math.sign(d);
      extreme = shown;
    }
  }
  const far = [...beyond].filter((_, k) => Math.abs(moves[k].way) > 0.25);
  return {
    /** Mean way beyond the target after longer movements, in px. */
    overshoot: (PIXELS * far.reduce((a, b) => a + b, 0)) / far.length,
    /** Distance between paddle and intended position in % of the way, root mean square. */
    error: 100 * Math.sqrt(squares / n),
    /** Unwanted change of the paddle's speed from one frame to the next, in px. */
    twitch: PIXELS * Math.sqrt(twitch / n),
    /** Changes of direction per second while the finger rests. */
    reversals: reversals / restSeconds,
  };
}

const usual = { fps: 60, delay: 75, realDelay: 75, abrupt: false, noise: 0.004, tremor: 0.004 };
const slow = { ...usual, fps: 30, delay: 100, realDelay: 100 };
const worlds: World[] = [
  { ...usual, name: '60 fps' },
  { ...usual, name: '60 fps, real delay 45', realDelay: 45 },
  { ...usual, name: '60 fps, real delay 110', realDelay: 110 },
  { ...usual, name: '60 fps, abrupt stops', abrupt: true },
  { ...usual, name: '60 fps, noisy', noise: 0.008, tremor: 0.007 },
  { ...slow, name: '30 fps' },
  { ...slow, name: '30 fps, abrupt stops', abrupt: true },
];

const score = (p: PredictorParams, seed: number) =>
  worlds.reduce((sum, w) => {
    const e = evaluate(p, w, seed);
    return sum + e.error + 0.25 * e.twitch + 0.4 * e.reversals + 0.1 * e.overshoot;
  }, 0);

const random = rng(9);
const pick = (values: number[]) => values[Math.floor(random() * values.length)];
const candidates = Array.from({ length: 8000 }, () => {
  const params: PredictorParams = {
    minCutoff: pick([0.6, 1, 1.5, 2, 3]),
    beta: pick([20, 40]),
    velocityCutoff: pick([10, 12, 15, 20]),
    accelerationCutoff: pick([8, 12, 16, 20, 30]),
    gain: pick([0, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]),
    brakeGain: pick([1, 1.5, 2, 2.5, 3]),
    maxLead: pick([0.02, 0.03, 0.04, 0.06, 0.08, 0.12, 0.2]),
    maxStep: pick([0.04, 0.06, 0.08, 0.12]),
    quietSpeed: pick([0.3, 0.4, 0.5, 0.6]),
    ease: pick([0.01, 0.015, 0.02, 0.025]),
    deadBand: pick([0.005, 0.008]),
  };
  return { params, score: score(params, 7) };
});
// Many settings are about equally good. A different seed avoids picking a lucky one.
const [best] = candidates
  .sort((a, b) => a.score - b.score)
  .slice(0, 30)
  .map(({ params }) => ({ params, score: score(params, 1234) }))
  .sort((a, b) => a.score - b.score);

console.log('best', best.params);
for (const [name, params] of [
  ['no filter, no prediction', { ...DEFAULT_PARAMS, minCutoff: 1e6, gain: 0, ease: 1e-6, deadBand: 0 }],
  ['no prediction', { ...DEFAULT_PARAMS, gain: 0 }],
  ['current defaults', DEFAULT_PARAMS],
  ['best', best.params],
] as const)
  for (const world of worlds) {
    const { error, twitch, reversals, overshoot } = evaluate(params, world, 99);
    console.log(
      `${name.padEnd(25)} ${world.name.padEnd(23)} error ${error.toFixed(1)}%  twitch ${twitch.toFixed(1).padStart(4)} px  ` +
        `reversals at rest ${reversals.toFixed(1).padStart(4)}/s  overshoot ${overshoot.toFixed(0).padStart(3)} px`,
    );
  }
