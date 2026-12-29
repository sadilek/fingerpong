import { expect, test } from 'vitest';
import { Predictor } from '../src/predictor.ts';

const FRAME = 1000 / 60;

/** Feeds a camera and a 60 Hz display, and returns what was shown in every frame. */
const run = (position: (t: number) => number, until: number, fps = 60) => {
  const p = new Predictor();
  const shown: number[] = [];
  let next = 0;
  let now = 0;
  for (; now <= until; now += FRAME) {
    for (; next <= now; next += 1000 / fps) p.push(position(next), next);
    shown.push(p.show(now, 80));
  }
  return { p, shown, last: next - 1000 / fps, now: now - FRAME };
};

test('a resting finger is shown where it is', () => {
  expect(run(() => 0.4, 1000).shown.at(-1)).toBeCloseTo(0.4);
});

test('the paddle stands still while the finger only trembles', () => {
  const { shown } = run((t) => 0.4 + 0.004 * Math.sin((2 * Math.PI * 9 * t) / 1000), 3000);
  const settled = shown.slice(60);
  // One pixel on the court is 0.002.
  expect(Math.max(...settled) - Math.min(...settled)).toBeLessThan(0.002);
});

test.each([60, 30])('a steady movement is shown evenly at %i camera frames per second', (fps) => {
  const speed = 1.2;
  const { shown } = run((t) => (speed * t) / 1000, 800, fps);
  const steps = shown.slice(24).map((s, i, all) => (i ? s - all[i - 1] : NaN)).slice(1);
  const expected = (speed * FRAME) / 1000;
  for (const step of steps) expect(Math.abs(step - expected)).toBeLessThan(0.2 * expected);
});

/** Moves from 0.2 to 0.8 and stops. `shape` maps the share of the time to the share of the way. */
const stopping = (duration: number, shape: (s: number) => number) => (t: number) =>
  0.2 + 0.6 * shape(Math.min(1, Math.max(0, (t - 500) / duration)));

test.each([
  ['a fast movement', 200, 60, (s: number) => s ** 3 * (10 - 15 * s + 6 * s * s)],
  ['a fast movement at 30 fps', 200, 30, (s: number) => s ** 3 * (10 - 15 * s + 6 * s * s)],
  ['an abrupt stop', 300, 60, (s: number) => s],
])('the paddle does not shoot past the target after %s', (_, duration, fps, shape) => {
  const { shown } = run(stopping(duration, shape), 1500, fps);
  // 0.03 is 15 px on the court, a sixth of the paddle.
  expect(Math.max(...shown)).toBeLessThan(0.83);
  expect(shown.at(-1)).toBeGreaterThan(0.78);
});

test('a steady movement is shown no later than measured, but not ahead of the finger', () => {
  const speed = 1.2;
  const { shown, last, now } = run((t) => (speed * t) / 1000, 600);
  const measured = (speed * last) / 1000;
  const actual = (speed * (now + 80)) / 1000;
  expect(shown.at(-1)).toBeGreaterThan(measured);
  expect(shown.at(-1)).toBeLessThan(actual);
});

test('the paddle does not run away when measurements stop', () => {
  const { p, last } = run((t) => t / 1000, 600);
  const soon = p.show(last + 600, 80);
  expect(p.show(last + 5000, 80)).toBeCloseTo(soon);
  expect(soon - last / 1000).toBeLessThan(0.18);
});

test('after a gap it glides to the new position', () => {
  const { p, last } = run((t) => t / 1000, 600);
  const before = p.show(last + 790, 80);
  p.push(0.1, last + 800);
  const first = p.show(last + 800 + FRAME, 80);
  expect(first).toBeLessThan(before);
  expect(first).toBeGreaterThan(0.1);
  for (let i = 2; i < 20; i++) p.show(last + 800 + i * FRAME, 80);
  expect(Math.abs(p.show(last + 1200, 80) - 0.1)).toBeLessThan(0.01);
});
