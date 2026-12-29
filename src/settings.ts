/** Remembered between visits. Storage can be blocked, the game works without it. */
export interface Settings {
  cameraId: string | null;
  showCamera: boolean;
  sound: boolean;
  /** Measured delay in ms per camera. */
  delays: Record<string, number>;
}

const KEY = 'fingerpong';
const DEFAULTS: Settings = { cameraId: null, showCamera: false, sound: true, delays: {} };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private window or blocked storage: the settings last for this visit.
  }
}
