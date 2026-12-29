import { BALL, CPU_X, H, PADDLE_H, PADDLE_W, PLAYER_X, W, type Game } from './game.ts';

/** Score digits as on the arcade cabinet: 3 x 5 blocks. */
const DIGITS = [
  '111101101101111', '010010010010010', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111',
];
const CELL = 14;
const LINE = 6;

/** Draws the court in 800 x 600 units, scaled to the canvas. */
export class Court {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    // `desynchronized` lets Chrome skip a compositor step where the system supports it.
    this.context = canvas.getContext('2d', { alpha: false, desynchronized: true })!;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  private resize(): void {
    const scale = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(this.canvas.clientWidth * scale);
    this.canvas.height = Math.round(this.canvas.clientHeight * scale);
  }

  draw(game: Game, options: { ball: boolean; score: boolean }): void {
    const c = this.context;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.canvas.width / W, 0, 0, this.canvas.height / (H + 2 * LINE), 0, 0);
    c.translate(0, LINE);
    c.fillStyle = '#fff';
    c.fillRect(0, -LINE, W, LINE);
    c.fillRect(0, H, W, LINE);

    for (let y = 9; y < H; y += 30) c.fillRect(W / 2 - 2, y, 4, 15);

    if (options.score) {
      this.number(game.score.cpu, W / 2 - 80, 'right');
      this.number(game.score.player, W / 2 + 80, 'left');
    }
    this.paddle(CPU_X, game.paddle.cpu);
    this.paddle(PLAYER_X, game.paddle.player);
    if (options.ball) c.fillRect(game.ball.x - BALL / 2, game.ball.y - BALL / 2, BALL, BALL);
  }

  private paddle(x: number, y: number): void {
    this.context.fillRect(x - PADDLE_W / 2, y - PADDLE_H / 2, PADDLE_W, PADDLE_H);
  }

  private number(value: number, x: number, align: 'left' | 'right'): void {
    const digits = String(value);
    const width = digits.length * 4 * CELL - CELL;
    let left = align === 'left' ? x : x - width;
    for (const digit of digits) {
      [...DIGITS[Number(digit)]].forEach((on, i) => {
        // The extra half unit closes the hairlines between neighbouring blocks.
        if (on === '1') this.context.fillRect(left + (i % 3) * CELL, 32 + Math.floor(i / 3) * CELL, CELL + 0.5, CELL + 0.5);
      });
      left += 4 * CELL;
    }
  }
}
