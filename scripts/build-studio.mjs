import { build } from 'vite';
import { copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'studio/assets');

await build({
  root: resolve(root, 'studio/app'),
  base: './',
  configFile: false,
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: output,
    emptyOutDir: true,
    modulePreload: false,
    rolldownOptions: {
      input: resolve(root, 'studio/app/start.js'),
      output: { entryFileNames: 'start.js', chunkFileNames: '[name]-[hash].js' },
    },
  },
});

for (const [source, destination] of [
  ['@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2', 'jakarta.woff2'],
  ['@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2', 'plex.woff2'],
  ['@fontsource-variable/plus-jakarta-sans/LICENSE', 'jakarta-license.txt'],
  ['@fontsource/ibm-plex-sans/LICENSE', 'plex-license.txt'],
]) {
  await copyFile(resolve(root, 'node_modules', source), resolve(output, destination));
}
