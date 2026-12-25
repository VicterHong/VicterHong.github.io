// Simpan model AURA X1 dari demo sebagai GLB dengan cangkang terbuka. Dipakai panggung.py.
// CHROME=/jalur/chrome node scripts/render/aura_model.mjs FOLDER
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { outputFiles } = await build({
  stdin: {
    contents: `
      import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
      import { buildHeadphones } from './studio/app/headphones.js';
      const model = buildHeadphones();
      model.update(.62, 0);
      new GLTFExporter().parse(model.product, body => fetch('/', { method: 'POST', body }), console.error, { binary: true });`,
    resolveDir: root,
  },
  bundle: true, format: 'esm', write: false,
});

// Teksturnya digambar di canvas, jadi ekspornya berjalan di peramban lalu dikirim balik ke sini.
const server = createServer(async (request, response) => {
  if (request.method === 'POST') {
    writeFileSync(join(resolve(process.argv[2]), 'aura.glb'), await buffer(request));
    response.end();
    chrome.kill();
    server.close();
  } else if (request.url === '/model.js') {
    response.setHeader('content-type', 'text/javascript');
    response.end(outputFiles[0].contents);
  } else {
    response.setHeader('content-type', 'text/html');
    response.end('<!DOCTYPE html><meta charset="utf-8"><script type="module" src="/model.js"></script>');
  }
});
await new Promise(ready => server.listen(0, '127.0.0.1', ready));
const chrome = spawn(process.env.CHROME, ['--headless', '--no-sandbox', `http://127.0.0.1:${server.address().port}`], { stdio: 'ignore' });
