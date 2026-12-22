import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** iPhone screens (points, pixel ratio). iOS only shows a launch image that matches exactly. */
export const SPLASHES = [
  [375, 667, 2], [375, 812, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [414, 896, 2],
  [414, 896, 3], [420, 912, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3],
];

const splashes = (): Plugin => ({
  name: 'splashes',
  transformIndexHtml: (html) =>
    html.replace('<!-- splash -->', SPLASHES.map(([w, h, r]) =>
      `<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="./splash/${w * r}x${h * r}.png" />`,
    ).join('\n    ')),
});

/** Fills in the service worker's file list, so the whole game works offline. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const out = join(import.meta.dirname, 'dist');
    const files = readdirSync(out, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/'))
      .filter((f) => f !== 'sw.js' && !f.startsWith('splash/') && !/overpass-(cyrillic|vietnamese|latin-ext)/.test(f))
      .sort();
    const hash = createHash('sha256');
    for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
    const list = ['./', ...files.filter((f) => f !== 'index.html')];
    const sw = readFileSync(join(import.meta.dirname, 'src/sw.js'), 'utf8')
      .replace('__VERSION__', hash.digest('hex').slice(0, 12))
      .replace('__FILES__', JSON.stringify(list));
    writeFileSync(join(out, 'sw.js'), sw);
  },
});

export default defineConfig({
  // Relative paths, so the build works at any address
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  plugins: [splashes(), offline()],
});
