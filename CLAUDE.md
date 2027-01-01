# Fingerpong

Pong im Browser, gesteuert mit dem Zeigefinger vor der Webcam. TypeScript und Vite, kein Framework. Oberfläche auf Deutsch und Englisch, README, Code und Kommentare auf Englisch.

## Befehle
- `npm run dev` startet den Entwicklungsserver, `npm run build` prüft die Typen und baut nach `dist/`
- `npm test` testet die reine Logik (Spiel, Kalibrierung, Vorhersage, Latenzschätzung)
- `npm run tune` sucht per Simulation gute Werte für `src/predictor.ts`

Veröffentlicht unter https://sadilek.github.io/fingerpong/. Jeder Push auf `main` testet, baut und veröffentlicht (`.github/workflows/pages.yml`). Das Repo gehört dem GitHub-Konto `sadilek`. Im Heimnetz lässt sich der Entwicklungsserver nicht von anderen Rechnern nutzen, weil Browser die Kamera nur über https oder auf localhost freigeben.

## Aufbau
Kamera → `tracker.worker.ts` (MediaPipe Hand Landmarker) → `calibration.ts` (Position auf der Linie oben-unten) → `predictor.ts` (glätten, vorsichtig vorausrechnen) → `game.ts` (Regeln) → `court.ts` (zeichnen). `main.ts` verbindet alles und enthält die Zustände der Oberfläche.

## Entscheidungen
- **Keine Daten nach außen.** MediaPipe sendet von sich aus jede Minute Nutzungsmetriken an `odml.pa.googleapis.com`. Der Worker blockiert deshalb alle fremden Anfragen in `self.fetch`. Eine CSP im Meta-Tag reicht nicht, Worker erben sie nicht. Nach jedem Update von MediaPipe prüfen: eine Minute laufen lassen und auf fremde Anfragen achten.
- **Modell und Wasm liegen im Projekt** und kommen vom eigenen Server, nicht von einem CDN.
- **1280×720 mit 60 Bildern anfordern.** Die Logitech C922 kann 60 fps nur bei dieser Auflösung, die MacBook-Kamera nur 30 fps.
- **Kamerabilder kommen auf drei Wegen zum Worker:** Chrome über `MediaStreamTrackProcessor` auf der Seite, Safari über denselben im Worker, Firefox über `requestVideoFrameCallback`.
- **Zeitpunkte der Kamerabilder:** `frame-clock.ts` nimmt die Abstände aus den Zeitstempeln der Kamera und nur den mittleren Versatz aus der Ankunft. Ankunftszeiten schwanken um einige ms, daraus berechnete Geschwindigkeiten ließen den Schläger zucken.
- **Ruhe geht beim Schläger vor Vorausberechnung.** Version 1 rechnete Handzittern mit hoch und zuckte. Version 2 war ruhig, schoss aber nach schnellen Bewegungen über das Ziel und federte zurück, das hat beim Spielen sofort gestört. Jetzt endet die Vorausberechnung, sobald der Finger bremst, und ihr Weg ist begrenzt (`maxLead`, `maxStep`). Wer daran dreht, muss in `npm run tune` auf „overshoot" und „reversals" achten, nicht nur auf „error".
- **Alle Texte der Oberfläche stehen in `src/i18n.ts`**, immer in beiden Sprachen. `index.html` verweist mit `data-text` darauf. Es gilt die erste Sprache aus `navigator.languages`, die Deutsch oder Englisch ist, sonst Englisch.
- **Fehlt nach einem Update eine Datei, lädt die Seite neu** (`public/renew.js`). Jede Veröffentlichung löscht die Dateien der vorigen Fassung, der Browser darf die alte Startseite aber noch 10 Minuten lang benutzen (`max-age=600` bei GitHub Pages). Ohne das Neuladen bleibt sie leer. Der Name dieser Datei darf sich nie ändern. Fehlt nur die Datei der Fingererkennung, bittet die Fehlermeldung darum, neu zu laden. Genauso macht es Inertiapong.
- Beim Kalibrieren ist das Kamerabild immer zu sehen, im Spiel nur auf Wunsch (Taste K).

## Bilder der README
`docs/how-it-works.svg` ist gezeichnet. `docs/fingerpong.gif` und `public/fingerpong.mp4` zeigen die echte App mit englischer Oberfläche, gefilmt mit einer gerenderten Hand als Kamerabild und einem Skript als Spieler. Das Kamerabild ist dafür per CSS vergrößert, das Aufnahmeskript liegt nicht im Repo. GitHub spielt Videos aus dem Repo nicht ab, weder in der README noch auf der Dateiseite. Deshalb steht in der README das GIF und verlinkt auf die MP4-Datei auf der Spielseite.

## Messwerte (M4 Pro, Chrome, Dezember 2026)
- Erkennung 6 bis 9 ms auf der GPU, 16 ms auf der CPU
- Fingerspitze in Ruhe: Rauschen etwa 0,35 px bei 720p
- Die Erkennung wird ungenau, wenn die Hand sich pro Bild um mehr als etwa ein Siebtel ihrer Länge bewegt, und verliert sie dann. Bei 60 fps geht also doppelt so schnelle Bewegung wie bei 30 fps.
- Schläger im Chrome-Test mit künstlich zitternder Hand, Weg 504 px: Überschießen nach schnellen Bewegungen im Mittel 0,1 px bei 60 fps und 0,9 px bei 30 fps (Version 2: 41 und 52 px). In Ruhe keine Richtungswechsel (Version 1: 14 pro Sekunde).
- Dafür hängt der Schläger im selben Test 33 ms (60 fps) bis 50 ms (30 fps) nach, dazu kommt die Verzögerung von Kamera und Bildschirm.
