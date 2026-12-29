import { expect, test } from 'vitest';
import { FrameClock } from '../src/frame-clock.ts';

const FRAME = 1000 / 60;

test('frames that arrive unevenly get even times', () => {
  const clock = new FrameClock();
  const times: number[] = [];
  for (let i = 0; i < 400; i++) {
    const jitter = 5 * Math.sin(i * 2.4);
    times.push(clock.time(i * FRAME, 5000 + i * FRAME + 30 + jitter));
  }
  const settled = times.slice(120);
  settled.forEach((t, i) => i && expect(Math.abs(t - settled[i - 1] - FRAME)).toBeLessThan(0.2));
  // On average they still are the arrival times, so a measured delay stays valid.
  expect(Math.abs(settled[0] - (5000 + 120 * FRAME + 30))).toBeLessThan(0.5);
});

test('starts over when the camera starts a new clock', () => {
  const clock = new FrameClock();
  for (let i = 0; i < 100; i++) clock.time(90_000 + i * FRAME, 1000 + i * FRAME);
  expect(clock.time(0, 3000)).toBeCloseTo(3000);
  expect(clock.time(FRAME, 3000 + FRAME)).toBeCloseTo(3000 + FRAME);
});

test('uses the arrival time when the camera gives no usable timestamps', () => {
  const clock = new FrameClock();
  expect(clock.time(undefined, 1000)).toBe(1000);
  expect(clock.time(NaN, 1016)).toBe(1016);
  for (const arrived of [2000, 2017, 2033]) expect(clock.time(0, arrived)).toBe(arrived);
});
