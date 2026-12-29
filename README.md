# Fingerpong

Pong im Browser. Den Schläger bewegst du mit dem Zeigefinger in der Luft, die Webcam sieht zu.

**Spielen: https://sadilek.github.io/fingerpong/**

Du brauchst eine Webcam und einen aktuellen Browser auf einem Rechner. Eine Kamera mit 60 Bildern pro Sekunde und gutes Licht machen den Schläger schneller, 30 Bilder reichen aber.

Die Kamerabilder bleiben auf dem Gerät. Die Handerkennung läuft im Browser, und das Spiel blockiert auch die Nutzungsmetriken, die MediaPipe sonst an Google schickt.

## Entwickeln

```sh
npm install
npm run dev
```

`npm test` führt die Tests aus, `npm run build` baut nach `dist/`. Jeder Push auf `main` veröffentlicht die Seite neu.

## Verwendet

- [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) von Google, Apache License 2.0. Das Modell liegt in `src/assets/`.
- Schrift [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P), SIL Open Font License 1.1.

Die Lizenztexte liegen im Build unter `licenses/`.
