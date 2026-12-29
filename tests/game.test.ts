import { expect, test } from 'vitest';
import { BALL, Game, H, MAX_SPEED, START_SPEED, W, WIN_SCORE, type GameEvent } from '../src/game.ts';

/** Repeatable random numbers. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const play = (game: Game, seconds: number, paddle: (g: Game) => number, dt = 1 / 60) => {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds && !game.winner; t += dt) events.push(...game.step(dt, paddle(game)));
  return events;
};
const follow = (g: Game) => g.ball.y;
const absent = (g: Game) => (g.ball.y < H / 2 ? H : 0);

test('the ball never leaves the court through a wall', () => {
  const game = new Game(seeded(3));
  for (let i = 0; i < 20000 && !game.winner; i++) {
    game.step(1 / 60, game.ball.y);
    expect(game.ball.y).toBeGreaterThanOrEqual(BALL / 2 - 1e-6);
    expect(game.ball.y).toBeLessThanOrEqual(H - BALL / 2 + 1e-6);
  }
});

test('whoever reaches eleven points wins and the game stops', () => {
  const lost = new Game(seeded(1));
  const events = play(lost, 300, absent);
  expect(lost.winner).toBe('cpu');
  expect(lost.score).toEqual({ player: 0, cpu: WIN_SCORE });
  expect(events.filter((e) => e === 'over')).toHaveLength(1);
  expect(lost.step(1, 0)).toEqual([]);

  const won = new Game(seeded(1));
  play(won, 1200, follow);
  expect(won.winner).toBe('player');
});

test('the ball gets faster within a rally and starts slow again afterwards', () => {
  const game = new Game(seeded(5));
  let fastest = 0;
  while (game.score.player === 0) {
    game.step(1 / 60, game.ball.y);
    fastest = Math.max(fastest, Math.hypot(game.ball.vx, game.ball.vy));
  }
  expect(fastest).toBeGreaterThan(START_SPEED * 1.2);
  expect(fastest).toBeLessThanOrEqual(MAX_SPEED + 1e-6);
  while (game.ball.vx === 0) game.step(1 / 60, H / 2);
  expect(Math.hypot(game.ball.vx, game.ball.vy)).toBeCloseTo(START_SPEED);
});

test('slow frames do not let the ball pass through the paddle', () => {
  const game = new Game(seeded(5));
  play(game, 60, follow, 0.1);
  expect(game.score.cpu).toBe(0);
});

test('holding the ball freezes play but not the paddle', () => {
  const game = new Game(seeded(5));
  while (game.ball.vx === 0) game.step(1 / 60, H / 2);
  const x = game.ball.x;
  game.holdBall(0.5);
  game.step(0.3, 100);
  expect(game.ball.x).toBe(x);
  expect(game.paddle.player).toBe(100);
  game.step(0.3, 100);
  game.step(0.1, 100);
  expect(game.ball.x).not.toBe(x);
  expect(game.ball.x).toBeLessThan(W);
});
