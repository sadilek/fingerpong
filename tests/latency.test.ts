import { expect, test } from 'vitest';
import { estimateDelay, flashSchedule, type FlashEdge, type LumaSample } from '../src/latency.ts';

/** Deterministic noise. */
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
};

function simulate(delay: number, fps: number, options: { swing: number; noise: number }) {
  let i = 0;
  const edges: FlashEdge[] = [];
  let t = 1000;
  for (const phase of flashSchedule(() => noise(i++) + 0.5)) {
    edges.push({ at: t, white: edges.length % 2 === 0 });
    t += phase;
  }
  const samples: LumaSample[] = [];
  for (let at = 400; at < t; at += 1000 / fps) {
    const white = edges.findLast((e) => e.at <= at - delay)?.white ?? false;
    const drift = 6 * Math.sin(at / 1500);
    samples.push({ at, luma: 90 + drift + (white ? options.swing : 0) + options.noise * noise(i++) });
  }
  return { edges, samples };
}

test.each([
  [48, 60],
  [83, 60],
  [140, 30],
])('finds a delay of %i ms at %i fps', (delay, fps) => {
  const { edges, samples } = simulate(delay, fps, { swing: 5, noise: 2 });
  const result = estimateDelay(edges, samples)!;
  expect(Math.abs(result.delay - delay)).toBeLessThan(500 / fps + 3);
});

test('gives no result when the flashes do not reach the camera', () => {
  const { edges, samples } = simulate(80, 60, { swing: 0, noise: 4 });
  expect(estimateDelay(edges, samples)).toBeNull();
});

test('never flashes more than twice a second', () => {
  for (const r of [0, 0.5, 1]) {
    const phases = flashSchedule(() => r);
    expect(phases[0] + phases[1]).toBeGreaterThan(500);
  }
});
