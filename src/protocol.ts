/** Messages between the page and the tracking worker. */

export type ToWorker =
  | { type: 'stream'; readable: ReadableStream<VideoFrame> }
  | { type: 'track'; track: MediaStreamTrack }
  | { type: 'frame'; frame: VideoFrame | ImageBitmap; at: number }
  /** Frames keep arriving while paused, but the worker drops them. */
  | { type: 'pause'; paused: boolean }
  | { type: 'measureLuma'; on: boolean };

export type FromWorker =
  | { type: 'ready'; delegate: 'GPU' | 'CPU'; canProcessTracks: boolean }
  | { type: 'error'; message: string }
  | SampleMessage;

export interface SampleMessage {
  type: 'sample';
  /** When the frame arrived, evened out, in ms since the epoch: worker and page have different clocks. */
  at: number;
  /** 21 landmarks as x, y pairs from 0 to 1, or null if there is no hand. */
  hand: Float32Array | null;
  /** Image width divided by height. */
  aspect: number;
  /** Time the model took, in ms. */
  inference: number;
  /** Mean brightness, only while measuring the delay. */
  luma: number | null;
}

/** Not yet in TypeScript's DOM library. */
export interface TrackProcessorConstructor {
  new (init: { track: MediaStreamTrack; maxBufferSize?: number }): { readable: ReadableStream<VideoFrame> };
}

export const trackProcessor = (): TrackProcessorConstructor | undefined =>
  (globalThis as { MediaStreamTrackProcessor?: TrackProcessorConstructor }).MediaStreamTrackProcessor;

export const epochNow = (): number => performance.timeOrigin + performance.now();
