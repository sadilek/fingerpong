# Fingerpong

Pong in the browser. You move the paddle with your index finger in the air, and your webcam sees it.

**Play it: https://sadilek.github.io/fingerpong/**

![Your finger in the webcam picture moves up and down, and your paddle in the game moves with it.](docs/how-it-works.svg)

On a phone, play its sibling [Inertiapong](https://github.com/sadilek/inertiapong). There you move the paddle by tilting the phone or by sliding it sideways.

## Video

[![Screen recording: calibrating the finger, then a rally against the computer. The paddle follows the finger in the camera image.](docs/fingerpong.gif)](https://sadilek.github.io/fingerpong/fingerpong.mp4)

Click it for the version with sound. The game and the finger tracking are real, only the hand in front of the camera is computer-generated. The camera image is larger here than in the game.

## How to play

1. Turn on the camera.
2. Hold your index finger still where the paddle should be at the very top, then where it should be at the very bottom.
3. Press the space bar. You play against the computer, and the first to eleven points wins.

| Key | |
| --- | --- |
| Space | Start and pause |
| R | Recalibrate |
| L | Measure the delay between finger and screen, so that the paddle can make up for part of it |
| K | Show the camera image during the game |
| M | Sound on and off |

You need a computer with a webcam and a current browser. The paddle reacts faster with good light and a camera that delivers 60 frames per second, but 30 are enough. The game speaks German and English and picks the language your browser prefers.

## Privacy

The camera images stay on your device. The hand tracking runs in the browser, and the game also blocks the usage metrics that MediaPipe would otherwise send to Google.

## Development

```sh
npm install
npm run dev
```

`npm test` runs the tests, `npm run build` builds to `dist/`. Every push to `main` publishes the page.

The camera frames go to a web worker, where MediaPipe finds the fingertip. The page maps it to the calibrated range, smooths it, looks slightly ahead to make up for part of the delay, and draws the game.

## Credits

- [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) by Google, Apache License 2.0. The model is in `src/assets/`.
- The font [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P), SIL Open Font License 1.1.

The build contains the license texts in `licenses/`.
