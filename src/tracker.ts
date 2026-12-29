import { FrameClock } from './frame-clock.ts';
import { t } from './i18n.ts';
import { epochNow, trackProcessor, type FromWorker, type SampleMessage, type ToWorker } from './protocol.ts';

/** A tracked frame, with `at` on the page's performance.now() clock. */
export type Sample = Omit<SampleMessage, 'type'>;

/** Runs hand tracking in a worker, so that it cannot delay the game's drawing. */
export class Tracker {
  onSample: (sample: Sample) => void = () => {};
  onError: (message: string) => void = () => {};
  readonly ready: Promise<{ delegate: 'GPU' | 'CPU' }>;

  private readonly worker = new Worker(new URL('./tracker.worker.ts', import.meta.url), { type: 'module' });
  private canProcessTracks = false;
  private stopSource: () => void = () => {};
  private busy = false;

  constructor() {
    this.ready = new Promise((resolve, reject) => {
      this.worker.addEventListener('error', (e) => {
        const message = e.message || t.workerFailed;
        reject(new Error(message));
        this.onError(message);
      });
      this.worker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'ready') {
          this.canProcessTracks = data.canProcessTracks;
          resolve({ delegate: data.delegate });
        } else if (data.type === 'error') {
          reject(new Error(data.message));
          this.onError(data.message);
        } else {
          this.busy = false;
          this.onSample({ ...data, at: data.at - performance.timeOrigin });
        }
      });
    });
    // Whoever starts tracking awaits `ready` again; this only avoids an unhandled rejection.
    this.ready.catch(() => {});
  }

  /** Call after `ready`. Replaces the previous camera, if any. */
  start(track: MediaStreamTrack, video: HTMLVideoElement): void {
    this.stop();
    const Processor = trackProcessor();
    if (Processor) {
      // Chrome: frames flow to the worker without waiting for the page.
      const { readable } = new Processor({ track, maxBufferSize: 1 });
      this.send({ type: 'stream', readable }, [readable]);
      return;
    }
    if (this.canProcessTracks) {
      // Safari: the same, but the worker has to create the processor itself.
      const clone = track.clone();
      try {
        this.send({ type: 'track', track: clone }, [clone as unknown as Transferable]);
        this.stopSource = () => clone.stop();
        return;
      } catch {
        clone.stop();
      }
    }
    this.startFromVideo(video);
  }

  /** Firefox and older browsers: take frames from the video element. */
  private startFromVideo(video: HTMLVideoElement): void {
    let running = true;
    this.busy = false;
    const clock = new FrameClock();
    const next = async (_: number, { mediaTime }: VideoFrameCallbackMetadata) => {
      if (!running) return;
      const at = clock.time(mediaTime * 1000, epochNow());
      video.requestVideoFrameCallback(next);
      if (this.busy || document.hidden) return;
      this.busy = true;
      try {
        const frame = await createImageBitmap(video);
        this.send({ type: 'frame', frame, at }, [frame]);
      } catch {
        this.busy = false;
      }
    };
    video.requestVideoFrameCallback(next);
    this.stopSource = () => {
      running = false;
    };
  }

  /** Streams end on their own when their track is stopped. */
  stop(): void {
    this.stopSource();
    this.stopSource = () => {};
  }

  pause(paused: boolean): void {
    this.busy = false;
    this.send({ type: 'pause', paused });
  }

  measureLuma(on: boolean): void {
    this.send({ type: 'measureLuma', on });
  }

  private send(message: ToWorker, transfer: Transferable[] = []): void {
    this.worker.postMessage(message, transfer);
  }
}
