/** All texts of the game. index.html refers to them with `data-text` and `data-label`. */

const de = {
  court: 'Pong-Spielfeld. Links spielt der Computer, rechts du.',
  space: 'Leertaste',
  on: 'an',
  off: 'aus',

  subtitle: 'Pong, gespielt mit dem Zeigefinger in der Luft.',
  openCamera: 'Kamera einschalten',
  privacy:
    'Die Kamera sieht, wo dein Finger ist. Die Bilder bleiben auf deinem Gerät, sie werden weder gespeichert noch übertragen.',

  loadingTitle: 'Moment',
  loading: 'Kamera und Fingererkennung starten. Beim ersten Mal lädt das etwa 10 MB.',

  topTitle: 'Zeig nach oben',
  top: 'Halte den Zeigefinger still dahin, wo der Schläger ganz oben sein soll.',
  bottomTitle: 'Jetzt nach unten',
  bottom: 'Halte den Zeigefinger dahin, wo der Schläger ganz unten sein soll.',
  noHand: 'Ich sehe noch keine Hand. Sie sollte ganz im Bild und gut beleuchtet sein.',
  tooDark: (fps: number) => `Die Kamera liefert nur ${fps} Bilder pro Sekunde. Mehr Licht hilft meistens.`,
  fingerFound: (fps: number) => `Finger erkannt, ${fps} Bilder pro Sekunde.`,
  camera: 'Kamera',

  readyTitle: 'Bereit',
  ready: 'Dein Schläger ist rechts. Er folgt schon deinem Finger, probier ihn aus. Wer zuerst elf Punkte hat, gewinnt.',
  start: 'Start',
  pauseTitle: 'Pause',
  resume: 'Weiter',
  won: 'Gewonnen',
  lost: 'Verloren',
  score: (player: number, cpu: number) => `${player} zu ${cpu}`,
  again: 'Noch einmal',
  recalibrate: 'Neu kalibrieren',
  measure: 'Verzögerung messen',
  cameraImage: 'Kamerabild',
  sound: 'Ton',

  measureHow:
    'Der Bildschirm blinkt gut vier Sekunden lang weiß. Die Kamera sieht, wie dein Gesicht dabei heller wird. So lässt sich messen, wie weit der Schläger deinem Finger vorausrechnen muss.',
  measureTip: 'Schau zum Bildschirm und halte still. In einem dunkleren Raum klappt es besser.',
  measureStart: 'Los',
  back: 'Zurück',
  measured: (ms: number) =>
    `Vom Finger bis zum Bildschirm dauert es etwa ${ms} ms. Der Schläger rechnet jetzt entsprechend voraus.`,
  notMeasured:
    'Das Blinken war im Kamerabild nicht zu erkennen. In einem dunkleren Raum oder näher am Bildschirm klappt es eher. Bis dahin rechnet das Spiel mit einem Schätzwert.',

  fingerLostTitle: 'Finger verloren',
  fingerLost: 'Zeig ihn wieder der Kamera, dann geht es weiter.',

  errorTitle: 'Das hat nicht geklappt',
  notAllowed:
    'Der Browser darf die Kamera nicht benutzen. Erlaube sie in der Adressleiste oder in den Systemeinstellungen und versuche es noch einmal.',
  noCamera: 'Keine Kamera gefunden. Schließ eine an und versuche es noch einmal.',
  cameraBusy: 'Die Kamera lässt sich nicht öffnen. Vielleicht benutzt sie gerade ein anderes Programm.',
  needsHttps: 'Dieser Browser gibt hier keine Kamera frei. Die Seite muss über https laufen.',
  cameraFailed: (reason: string) => `Die Kamera lässt sich nicht starten (${reason}).`,
  cameraGone: 'Die Kamera ist nicht mehr verbunden.',
  trackingNotLoaded: (reason: string) =>
    `Die Fingererkennung lässt sich nicht laden (${reason}). Lade die Seite neu.`,
  trackingFailed: (reason: string) => `Die Fingererkennung ist ausgefallen (${reason}). Lade die Seite neu.`,
  workerFailed: 'Worker konnte nicht geladen werden',
};

const en: typeof de = {
  court: 'Pong court. The computer plays on the left, you play on the right.',
  space: 'Space',
  on: 'on',
  off: 'off',

  subtitle: 'Pong, played with your index finger in the air.',
  openCamera: 'Turn on camera',
  privacy: 'The camera sees where your finger is. The images stay on your device. They are neither stored nor sent.',

  loadingTitle: 'One moment',
  loading: 'Starting the camera and the finger tracking. The first time, this loads about 10 MB.',

  topTitle: 'Point to the top',
  top: 'Hold your index finger still where the paddle should be at the very top.',
  bottomTitle: 'Now the bottom',
  bottom: 'Hold your index finger where the paddle should be at the very bottom.',
  noHand: "I can't see a hand yet. It should be fully in the picture and well lit.",
  tooDark: (fps) => `The camera only delivers ${fps} frames per second. More light usually helps.`,
  fingerFound: (fps) => `Finger found, ${fps} frames per second.`,
  camera: 'Camera',

  readyTitle: 'Ready',
  ready: 'Your paddle is on the right. It already follows your finger, so try it out. The first to eleven points wins.',
  start: 'Start',
  pauseTitle: 'Paused',
  resume: 'Resume',
  won: 'You won',
  lost: 'You lost',
  score: (player, cpu) => `${player} to ${cpu}`,
  again: 'Play again',
  recalibrate: 'Recalibrate',
  measure: 'Measure delay',
  cameraImage: 'Camera image',
  sound: 'Sound',

  measureHow:
    'The screen flashes white for a good four seconds. The camera sees your face getting brighter. This tells how far the paddle has to look ahead of your finger.',
  measureTip: 'Look at the screen and keep still. It works better in a darker room.',
  measureStart: 'Go',
  back: 'Back',
  measured: (ms) => `It takes about ${ms} ms from your finger to the screen. The paddle now looks ahead accordingly.`,
  notMeasured:
    'The flashes did not show up in the camera image. A darker room or sitting closer to the screen helps. Until then, the game uses an estimate.',

  fingerLostTitle: 'Finger lost',
  fingerLost: 'Show it to the camera again and the game goes on.',

  errorTitle: "That didn't work",
  notAllowed:
    'The browser is not allowed to use the camera. Allow it in the address bar or in your system settings and try again.',
  noCamera: 'No camera found. Connect one and try again.',
  cameraBusy: 'The camera cannot be opened. Another program may be using it.',
  needsHttps: 'This browser does not allow the camera here. The page has to be served over https.',
  cameraFailed: (reason) => `The camera cannot be started (${reason}).`,
  cameraGone: 'The camera is no longer connected.',
  trackingNotLoaded: (reason) => `The finger tracking cannot be loaded (${reason}). Reload the page.`,
  trackingFailed: (reason) => `The finger tracking has failed (${reason}). Reload the page.`,
  workerFailed: 'Worker could not be loaded',
};

export const TEXTS = { de, en };
export type Language = keyof typeof TEXTS;

/** The first language of the list that the game speaks, otherwise English. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const language = tag.toLowerCase().split('-')[0];
    if (language in TEXTS) return language as Language;
  }
  return 'en';
}

export const language = pickLanguage(navigator.languages);
export const t = TEXTS[language];

/** Fills in the texts of the page. */
export function translatePage(): void {
  document.documentElement.lang = language;
  const text = (key: string | undefined) => t[key as keyof typeof t] as string;
  for (const element of document.querySelectorAll<HTMLElement>('[data-text]')) element.textContent = text(element.dataset.text);
  for (const element of document.querySelectorAll<HTMLElement>('[data-label]')) element.ariaLabel = text(element.dataset.label);
}
