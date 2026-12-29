import './style.css';
import { HoldDetector, MIN_RANGE, distance, project, toPaddle, type Point } from './calibration.ts';
import { explainCameraError, listCameras, openCamera, type Camera } from './camera.ts';
import { Court } from './court.ts';
import { Game, H, PADDLE_H, clampPaddle } from './game.ts';
import { estimateDelay, flashSchedule, type FlashEdge, type LumaSample } from './latency.ts';
import { Predictor } from './predictor.ts';
import { loadSettings, saveSettings } from './settings.ts';
import { Sound } from './sound.ts';
import { Tracker, type Sample } from './tracker.ts';

type State = 'start' | 'loading' | 'calibrate' | 'menu' | 'measure' | 'flash' | 'playing' | 'lost' | 'error';

const INDEX_FINGER = [5, 6, 7, 8];
const FINGERTIP = 8;
/** The game stops when the finger has been out of sight for this long. */
const LOST_AFTER = 700;
/** Typical delay of camera plus display in ms, until the player measures it. */
const GUESSED_DELAY = { fast: 75, slow: 100 };

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const video = $<HTMLVideoElement>('#video');
const overlay = $<HTMLCanvasElement>('#overlay');
const cameraView = $('#camera');
const flash = $('#flash');

const settings = loadSettings();
const sound = new Sound();
sound.enabled = settings.sound;
const court = new Court($<HTMLCanvasElement>('#court'));
const tracker = new Tracker();
const predictor = new Predictor();
const hold = new HoldDetector();

let state: State = 'start';
let game = new Game();
let camera: Camera | null = null;
let top: Point | null = null;
let bottom: Point | null = null;
let holdProgress = 0;
let lastSample: Sample | null = null;
let handSeenAt = -Infinity;
let handBackSince = -Infinity;
/** Smoothed time between camera frames and per detection, in ms. */
let frameInterval = 33;
let inference = 8;
let measurement: { phases: number[]; nextAt: number; edges: FlashEdge[]; samples: LumaSample[] } | null = null;

// ---------------------------------------------------------------- screens

function setState(next: State): void {
  state = next;
  document.body.dataset.state = next;
  flash.hidden = next !== 'flash';
  placeCamera();
}

/** Large while calibrating, small beside the court if the player wants it. */
function placeCamera(): void {
  const calibrating = state === 'calibrate';
  const parent = calibrating ? $('.camera-slot') : $('main');
  if (cameraView.parentElement !== parent) parent.append(cameraView);
  const visible = calibrating || (settings.showCamera && ['menu', 'playing', 'lost'].includes(state));
  cameraView.hidden = !visible;
  // Moving a video in the document or hiding it can pause it.
  if (visible && camera) void video.play().catch(() => {});
}

function showMenu(title: string, text: string, play: string): void {
  $('#menu-title').textContent = title;
  $('#menu-text').textContent = text;
  $('#play-label').textContent = play;
  setState('menu');
}

function showReady(text = 'Dein Schläger ist rechts. Er folgt schon deinem Finger, probier ihn aus. Wer zuerst elf Punkte hat, gewinnt.'): void {
  if (game.winner) showGameOver();
  else if (gameStarted()) showMenu('Pause', text, 'Weiter');
  else showMenu('Bereit', text, 'Start');
}

function showGameOver(): void {
  const { player, cpu } = game.score;
  showMenu(game.winner === 'player' ? 'Gewonnen' : 'Verloren', `${player} zu ${cpu}`, 'Noch einmal');
}

const gameStarted = () => game.score.player + game.score.cpu + game.hits > 0 || game.ball.vx !== 0;

function showError(message: string): void {
  $('#error-text').textContent = message;
  setState('error');
}

function updateToggles(): void {
  for (const [key, on] of [['k', settings.showCamera], ['m', settings.sound]] as const) {
    const button = $(`[data-key="${key}"]`);
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('span')!.textContent = on ? 'an' : 'aus';
  }
}

// ---------------------------------------------------------------- camera

async function start(cameraId = settings.cameraId): Promise<void> {
  sound.unlock();
  setState('loading');
  camera?.track.stop();
  camera = null;
  let opened: Camera;
  try {
    opened = await openCamera(cameraId);
  } catch (error) {
    showError(explainCameraError(error));
    return;
  }
  try {
    await tracker.ready;
  } catch (error) {
    opened.track.stop();
    showError(`Die Fingererkennung lässt sich nicht laden (${error instanceof Error ? error.message : error}). Lade die Seite neu.`);
    return;
  }
  camera = opened;
  opened.track.addEventListener('ended', () => {
    if (camera === opened) showError('Die Kamera ist nicht mehr verbunden.');
  });
  video.srcObject = opened.stream;
  await video.play().catch(() => {});
  tracker.start(opened.track, video);
  settings.cameraId = opened.deviceId || null;
  saveSettings(settings);
  await fillCameraSelect(opened.deviceId);
  calibrate();
}

async function fillCameraSelect(current: string): Promise<void> {
  const cameras = await listCameras();
  $<HTMLSelectElement>('#camera-select').replaceChildren(
    ...cameras.map(({ id, label }) => new Option(label, id, false, id === current)),
  );
  $('#camera-choice').hidden = cameras.length < 2;
}

const delay = (): number =>
  settings.delays[settings.cameraId ?? ''] ?? (frameInterval < 25 ? GUESSED_DELAY.fast : GUESSED_DELAY.slow);

// ---------------------------------------------------------------- calibration

function calibrate(): void {
  top = bottom = null;
  holdProgress = 0;
  hold.reset();
  showCalibrationStep();
  setState('calibrate');
}

function showCalibrationStep(): void {
  $('#calibrate-title').textContent = top ? 'Jetzt nach unten' : 'Zeig nach oben';
  $('#calibrate-text').textContent = top
    ? 'Halte den Zeigefinger dahin, wo der Schläger ganz unten sein soll.'
    : 'Halte den Zeigefinger still dahin, wo der Schläger ganz oben sein soll.';
}

function updateCalibration(tip: Point | null, at: number): void {
  const tooClose = tip && top && distance(tip, top) < MIN_RANGE;
  const { progress, held } = hold.push(tooClose ? null : tip, at);
  holdProgress = progress;

  const fps = Math.round(1000 / frameInterval);
  $('#calibrate-hint').textContent = !tip
    ? 'Ich sehe noch keine Hand. Sie sollte ganz im Bild und gut beleuchtet sein.'
    : fps < 22
      ? `Die Kamera liefert nur ${fps} Bilder pro Sekunde. Mehr Licht hilft meistens.`
      : `Finger erkannt, ${fps} Bilder pro Sekunde.`;

  if (!held) return;
  sound.play('paddle');
  holdProgress = 0;
  if (!top) {
    top = held;
    showCalibrationStep();
  } else {
    bottom = held;
    predictor.reset();
    showReady();
  }
}

// ---------------------------------------------------------------- tracking

tracker.onSample = (sample) => {
  if (lastSample) {
    const interval = sample.at - lastSample.at;
    if (interval < 250) frameInterval += 0.05 * (interval - frameInterval);
  }
  inference += 0.05 * (sample.inference - inference);
  lastSample = sample;

  const { hand, at, aspect } = sample;
  const tip = hand && { x: hand[FINGERTIP * 2] * aspect, y: hand[FINGERTIP * 2 + 1] };
  if (tip) {
    if (at - handSeenAt > 300) handBackSince = at;
    handSeenAt = at;
    if (top && bottom) predictor.push(project({ top, bottom }, tip), at);
  }
  if (state === 'calibrate') updateCalibration(tip, at);
  if (state === 'flash' && sample.luma !== null) measurement?.samples.push({ at, luma: sample.luma });
  if (!cameraView.hidden) drawOverlay(sample);
};

tracker.onError = (message) => {
  if (state !== 'start') showError(`Die Fingererkennung ist ausgefallen (${message}). Lade die Seite neu.`);
};

function drawOverlay({ hand, aspect }: Sample): void {
  const height = 360;
  const width = Math.round(height * aspect);
  if (overlay.width !== width || overlay.height !== height) {
    overlay.width = width;
    overlay.height = height;
    cameraView.style.setProperty('--aspect', String(aspect));
  }
  const c = overlay.getContext('2d')!;
  c.clearRect(0, 0, width, height);

  const tip = hand && { x: hand[FINGERTIP * 2] * width, y: hand[FINGERTIP * 2 + 1] * height };
  const size = 36;
  const shape = new Path2D();
  // The calibrated end positions as short bars.
  for (const p of [top, bottom]) {
    if (!p) continue;
    shape.moveTo(p.x * height - 30, p.y * height);
    shape.lineTo(p.x * height + 30, p.y * height);
  }
  if (hand && tip) {
    INDEX_FINGER.forEach((i, n) => shape[n ? 'lineTo' : 'moveTo'](hand[i * 2] * width, hand[i * 2 + 1] * height));
    shape.rect(tip.x - size / 2, tip.y - size / 2, size, size);
  }
  // White on a black outline stays visible in front of any background.
  for (const [colour, lineWidth] of [['#000', 9], ['#fff', 4]] as const) {
    c.strokeStyle = colour;
    c.lineWidth = lineWidth;
    c.stroke(shape);
  }
  // The box around the fingertip fills up while the finger is held still.
  if (!tip || state !== 'calibrate') return;
  const filled = size * holdProgress;
  c.fillStyle = '#fff';
  c.fillRect(tip.x - size / 2, tip.y + size / 2 - filled, size, filled);
}

// ---------------------------------------------------------------- measuring the delay

function startMeasurement(): void {
  measurement = { phases: flashSchedule(), nextAt: performance.now() + 600, edges: [], samples: [] };
  flash.classList.remove('white');
  tracker.measureLuma(true);
  setState('flash');
}

function endMeasurement(): void {
  tracker.measureLuma(false);
  flash.classList.remove('white');
  measurement = null;
}

function updateMeasurement(now: number): void {
  if (!measurement || now < measurement.nextAt) return;
  const { phases, edges, samples } = measurement;
  const phase = phases.shift();
  if (phase !== undefined) {
    const white = edges.length % 2 === 0;
    flash.classList.toggle('white', white);
    edges.push({ at: now, white });
    measurement.nextAt = now + phase;
    return;
  }
  const result = estimateDelay(edges, samples);
  endMeasurement();
  if (result) {
    settings.delays[settings.cameraId ?? ''] = result.delay;
    saveSettings(settings);
    showReady(`Vom Finger bis zum Bildschirm dauert es etwa ${Math.round(result.delay + inference)} ms. Der Schläger rechnet jetzt entsprechend voraus.`);
  } else {
    showReady('Das Blinken war im Kamerabild nicht zu erkennen. In einem dunkleren Raum oder näher am Bildschirm klappt es eher. Bis dahin rechnet das Spiel mit einem Schätzwert.');
  }
}

// ---------------------------------------------------------------- game loop

let lastFrame = performance.now();

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  if (state === 'flash') {
    updateMeasurement(now);
    return;
  }
  const t = toPaddle(top && bottom ? predictor.show(now, delay()) : 0.5);
  const paddle = PADDLE_H / 2 + t * (H - PADDLE_H);

  if (state === 'playing') {
    for (const event of game.step(dt, paddle)) {
      sound.play(event);
      if (event === 'over') showGameOver();
    }
    if (state === 'playing' && now - handSeenAt > LOST_AFTER) setState('lost');
  } else {
    game.paddle.player = clampPaddle(paddle);
    if (state === 'lost' && now - handSeenAt < 100 && now - handBackSince > 300) resume();
  }
  court.draw(game, { ball: game.serveIn <= 0 && !game.winner, score: gameStarted() || state === 'playing' });
}

function resume(): void {
  if (game.winner) game = new Game();
  game.holdBall(0.8);
  setState('playing');
}

function pause(): void {
  if (state === 'playing' || state === 'lost') showReady('');
}

// ---------------------------------------------------------------- input

function press(key: string): boolean {
  switch (key) {
    case ' ':
      if (state === 'menu') resume();
      else if (state === 'measure') startMeasurement();
      else if (state === 'playing' || state === 'lost') pause();
      else return false;
      return true;
    case 'escape':
      if (state === 'flash') endMeasurement();
      if (state === 'flash' || state === 'measure') showReady('');
      else if (state === 'playing' || state === 'lost') pause();
      else return false;
      return true;
    case 'p':
      pause();
      return true;
    case 'r':
      if (!['menu', 'playing', 'lost', 'calibrate'].includes(state)) return false;
      calibrate();
      return true;
    case 'l':
      if (state !== 'menu') return false;
      setState('measure');
      return true;
    case 'k':
      settings.showCamera = !settings.showCamera;
      break;
    case 'm':
      settings.sound = sound.enabled = !settings.sound;
      break;
    default:
      return false;
  }
  saveSettings(settings);
  updateToggles();
  placeCamera();
  return true;
}

document.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const target = e.target as HTMLElement;
  // A focused button or list handles its own keys.
  if (target.closest('select') || (target.closest('button') && (e.key === ' ' || e.key === 'Enter'))) return;
  if (press(e.key.toLowerCase())) e.preventDefault();
});

document.addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest('button');
  // After a mouse click the space bar should start the game, not press the button again.
  if (button && e.detail > 0) button.blur();
  if (button?.dataset.key) press(button.dataset.key);
});
$('#open-camera').addEventListener('click', () => void start());
$('#retry').addEventListener('click', () => void start());
$('#play').addEventListener('click', () => press(' '));
$('#measure-start').addEventListener('click', () => press(' '));
$('#court').addEventListener('click', pause);
$<HTMLSelectElement>('#camera-select').addEventListener('change', (e) => {
  void start((e.target as HTMLSelectElement).value);
});

document.addEventListener('visibilitychange', () => {
  tracker.pause(document.hidden);
  if (!document.hidden) return;
  pause();
  if (state === 'flash') press('escape');
});

updateToggles();
requestAnimationFrame(frame);
