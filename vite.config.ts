import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Only the built page gets the policy, the dev server needs inline scripts.
 * It covers the page itself. The worker blocks foreign requests on its own,
 * because a worker does not inherit a policy set in a meta tag.
 */
const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'",
      },
      injectTo: 'head-prepend',
    },
  ],
});

/** The licences of MediaPipe and the font require their texts to be passed on. */
const licenses = (): Plugin => ({
  name: 'licenses',
  apply: 'build',
  generateBundle() {
    for (const [fileName, path] of [
      ['licenses/mediapipe-license.txt', '@mediapipe/tasks-vision/LICENSE'],
      ['licenses/mediapipe-notice.txt', '@mediapipe/tasks-vision/NOTICE'],
      ['licenses/press-start-2p.txt', '@fontsource/press-start-2p/LICENSE'],
    ])
      this.emitFile({ type: 'asset', fileName, source: readFileSync(`node_modules/${path}`) });
  },
});

export default defineConfig({
  // Relative paths, so the build also works in a subfolder such as GitHub Pages.
  base: './',
  plugins: [contentSecurityPolicy(), licenses()],
  worker: { format: 'es' },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
