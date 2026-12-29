import { expect, test } from 'vitest';
import { HoldDetector, project, toPaddle } from '../src/calibration.ts';

const tremble = (i: number) => ({ x: 0.5 + 0.004 * Math.sin(i), y: 0.3 + 0.004 * Math.cos(i * 1.7) });

test('a finger held still is accepted after the hold time', () => {
  const hold = new HoldDetector(0.025, 1200);
  let held = null;
  let i = 0;
  for (; !held && i < 200; i++) held = hold.push(tremble(i), i * 16.7).held;
  expect(i * 16.7).toBeGreaterThan(1200);
  expect(i * 16.7).toBeLessThan(1300);
  expect(held!.x).toBeCloseTo(0.5, 2);
  expect(held!.y).toBeCloseTo(0.3, 2);
});

test('a moving finger is never accepted', () => {
  const hold = new HoldDetector(0.025, 1200);
  for (let i = 0; i < 600; i++) expect(hold.push({ x: 0.5, y: 0.5 + 0.2 * Math.sin(i / 30) }, i * 16.7).held).toBeNull();
});

test('losing the hand starts the hold over', () => {
  const hold = new HoldDetector(0.025, 1200);
  for (let i = 0; i < 60; i++) hold.push(tremble(i), i * 16.7);
  expect(hold.push(null, 1010).progress).toBe(0);
  expect(hold.push(tremble(0), 1030).progress).toBe(0);
});

test('the position is measured along the line between the end points, whatever its direction', () => {
  const slanted = { top: { x: 0.8, y: 0.2 }, bottom: { x: 0.6, y: 0.6 } };
  expect(project(slanted, slanted.top)).toBe(0);
  expect(project(slanted, slanted.bottom)).toBeCloseTo(1);
  expect(project(slanted, { x: 0.7, y: 0.4 })).toBeCloseTo(0.5);
  // Sideways movement across the line changes nothing.
  expect(project(slanted, { x: 0.7 + 0.2, y: 0.4 + 0.1 })).toBeCloseTo(0.5);
});

test('the paddle reaches both walls slightly before the end positions', () => {
  expect(toPaddle(0.04)).toBeCloseTo(0);
  expect(toPaddle(0.96)).toBeCloseTo(1);
  expect(toPaddle(-0.5)).toBe(0);
  expect(toPaddle(1.5)).toBe(1);
});
