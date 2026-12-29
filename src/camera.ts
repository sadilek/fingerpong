import { t } from './i18n.ts';

export interface Camera {
  stream: MediaStream;
  track: MediaStreamTrack;
  deviceId: string;
}

/**
 * Asks for 60 frames per second at 720p. Many webcams offer 60 only at that
 * size, and the model scales the hand down to 224 pixels anyway.
 */
export async function openCamera(deviceId: string | null): Promise<Camera> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  const video: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 60 },
  };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: deviceId ? { ...video, deviceId: { exact: deviceId } } : video,
    });
  } catch (error) {
    // The remembered camera is unplugged: take any other.
    if (!deviceId || !(error instanceof DOMException) || !['OverconstrainedError', 'NotFoundError'].includes(error.name))
      throw error;
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
  }
  const track = stream.getVideoTracks()[0];
  return { stream, track, deviceId: track.getSettings().deviceId ?? '' };
}

export async function listCameras(): Promise<{ id: string; label: string }[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === 'videoinput')
    .map((d, i) => ({ id: d.deviceId, label: d.label || `${t.camera} ${i + 1}` }));
}

export function explainCameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
      return t.notAllowed;
    case 'NotFoundError':
      return t.noCamera;
    case 'NotReadableError':
    case 'AbortError':
      return t.cameraBusy;
    case 'NotSupportedError':
      return t.needsHttps;
    default:
      return t.cameraFailed(error instanceof Error ? error.message : String(error));
  }
}
