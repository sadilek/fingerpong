import { HandLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import modelAssetPath from './assets/hand_landmarker.task?url';
import { FrameClock } from './frame-clock.ts';
import { epochNow, trackProcessor, type FromWorker, type ToWorker } from './protocol.ts';

// MediaPipe reports usage metrics to Google once a minute. This game promises
// that nothing leaves the device, so requests to other origins fail here. The
// library handles that: it stops reporting after the first failed attempt.
const originalFetch = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, self.location.href);
  if (url.origin !== self.location.origin) return Promise.reject(new TypeError(`Blocked request to ${url.origin}`));
  return originalFetch(input, init);
};

const post = (message: FromWorker) => (self as unknown as { postMessage(m: FromWorker): void }).postMessage(message);

let landmarker: HandLandmarker | null = null;
let paused = false;
let measureLuma = false;
let lastTimestamp = 0;

const lumaCanvas = new OffscreenCanvas(32, 18);
const lumaContext = lumaCanvas.getContext('2d', { willReadFrequently: true });

function meanLuma(frame: VideoFrame | ImageBitmap): number | null {
  if (!lumaContext) return null;
  lumaContext.drawImage(frame, 0, 0, lumaCanvas.width, lumaCanvas.height);
  const { data } = lumaContext.getImageData(0, 0, lumaCanvas.width, lumaCanvas.height);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return sum / (data.length / 4);
}

function process(frame: VideoFrame | ImageBitmap, at: number): void {
  try {
    if (!landmarker || paused) return;
    const width = 'displayWidth' in frame ? frame.displayWidth : frame.width;
    const height = 'displayHeight' in frame ? frame.displayHeight : frame.height;
    const luma = measureLuma ? meanLuma(frame) : null;

    // MediaPipe requires timestamps that rise strictly.
    lastTimestamp = Math.max(lastTimestamp + 1, performance.now());
    const start = performance.now();
    const landmarks = landmarker.detectForVideo(frame, lastTimestamp).landmarks[0];
    const inference = performance.now() - start;

    let hand: Float32Array | null = null;
    if (landmarks) {
      hand = new Float32Array(landmarks.length * 2);
      landmarks.forEach((p, i) => hand!.set([p.x, p.y], i * 2));
    }
    post({ type: 'sample', at, hand, aspect: width / height, inference, luma });
  } catch (error) {
    post({ type: 'error', message: String(error) });
    paused = true;
  } finally {
    frame.close();
  }
}

async function readFrames(readable: ReadableStream<VideoFrame>): Promise<void> {
  const reader = readable.getReader();
  const clock = new FrameClock();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    process(value, clock.time(value.timestamp / 1000, epochNow()));
  }
}

self.addEventListener('message', ({ data }: MessageEvent<ToWorker>) => {
  switch (data.type) {
    case 'stream':
      void readFrames(data.readable);
      break;
    case 'track': {
      const Processor = trackProcessor()!;
      void readFrames(new Processor({ track: data.track, maxBufferSize: 1 }).readable);
      break;
    }
    case 'frame':
      process(data.frame, data.at);
      break;
    case 'pause':
      paused = data.paused;
      break;
    case 'measureLuma':
      measureLuma = data.on;
      break;
  }
});

async function load(): Promise<void> {
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      { baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', numHands: 1 },
    );
  let delegate: 'GPU' | 'CPU' = 'GPU';
  try {
    landmarker = await create('GPU');
  } catch {
    delegate = 'CPU';
    landmarker = await create('CPU');
  }
  // The first run compiles the shaders. Better now than during the first frame.
  const blank = new OffscreenCanvas(64, 64);
  blank.getContext('2d');
  landmarker.detectForVideo(blank, (lastTimestamp = 1));
  post({ type: 'ready', delegate, canProcessTracks: trackProcessor() !== undefined });
}

load().catch((error) => post({ type: 'error', message: String(error) }));
