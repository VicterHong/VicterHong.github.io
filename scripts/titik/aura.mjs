// Ambil contoh permukaan dari model AURA X1 yang dipakai demo, lalu simpan titik mentahnya.
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [output, scratch] = process.argv.slice(2).map(path => resolve(path));
const names = ['metal', 'leather', 'trim', 'fabric', 'dark', 'speaker', 'plate'];
const bundle = join(scratch, 'aura-model.mjs');
await build({
  stdin: {
    contents: "export { buildHeadphones } from './studio/app/headphones.js'; export { Vector3, Matrix3 } from 'three';",
    resolveDir: root,
  },
  bundle: true, format: 'esm', platform: 'node', outfile: bundle,
  plugins: [{
    name: 'bahan-kosong',
    setup(tool) {
      tool.onLoad({ filter: /app[\\/]materials\.js$/ }, () => ({
        contents: 'export const createSurfaces = () => ({ ' + names.map(name => name + ": { name: '" + name + "' }").join(', ')
          + ', setFinish() {}, dispose() {} });',
      }));
    },
  }],
});

const { buildHeadphones, Vector3, Matrix3 } = await import(pathToFileURL(bundle));
let seed = 41;
function random() {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

// Garis emas tipis dan bagian dalam mendapat jatah titik sendiri.
const density = { metal: 1, leather: .9, trim: 5, fabric: .95, dark: .5, speaker: .55, plate: 1.15 };
const model = buildHeadphones();
const [band, left, right] = model.product.children;
const groups = [band, ...left.children.slice(0, 3), ...right.children.slice(0, 3)];
const partOf = mesh => {
  for (let node = mesh; node; node = node.parent) {
    const index = groups.indexOf(node);
    if (index >= 0) return index;
  }
};

const meshes = [];
model.product.traverse(mesh => { if (mesh.isMesh) meshes.push(mesh); });
const corner = [new Vector3(), new Vector3(), new Vector3()];
const slope = [new Vector3(), new Vector3(), new Vector3()];

function face(mesh, start, turn) {
  const { index } = mesh.geometry;
  for (let k = 0; k < 3; k++) {
    const vertex = index ? index.getX(start + k) : start + k;
    corner[k].fromBufferAttribute(mesh.geometry.getAttribute('position'), vertex).applyMatrix4(mesh.matrixWorld);
    slope[k].fromBufferAttribute(mesh.geometry.getAttribute('normal'), vertex).applyMatrix3(turn).normalize();
  }
}

// Pilih titik sekali di pose tertutup. Pose terbuka memakai titik yang sama.
function choose(budget) {
  const picks = [];
  for (const mesh of meshes) {
    const turn = new Matrix3().getNormalMatrix(mesh.matrixWorld);
    const total = (mesh.geometry.index ?? mesh.geometry.getAttribute('position')).count;
    for (let start = 0; start < total; start += 3) {
      face(mesh, start, turn);
      const area = corner[1].clone().sub(corner[0]).cross(corner[2].clone().sub(corner[0])).length() / 2;
      const want = area * budget * density[mesh.material.name];
      const count = Math.floor(want) + (random() < want % 1 ? 1 : 0);
      for (let n = 0; n < count; n++) {
        const u = random(), v = random();
        picks.push([mesh, start, ...(u + v > 1 ? [1 - u, 1 - v] : [u, v])]);
      }
    }
  }
  return picks;
}

function sample(spread, picks) {
  model.update(spread, 0);
  model.product.updateMatrixWorld(true);
  const turns = new Map(meshes.map(mesh => [mesh, new Matrix3().getNormalMatrix(mesh.matrixWorld)]));
  const rows = [];
  for (const [mesh, start, u, v] of picks) {
    face(mesh, start, turns.get(mesh));
    const mix = list => list[0].clone().multiplyScalar(1 - u - v).addScaledVector(list[1], u).addScaledVector(list[2], v);
    rows.push(...mix(corner), ...mix(slope).normalize(), partOf(mesh), names.indexOf(mesh.material.name));
  }
  return rows;
}

model.product.updateMatrixWorld(true);
const picks = choose(2300);
const closed = sample(0, picks);
const open = sample(1, picks);
const offsets = groups.map((_, part) => {
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < closed.length; i += 8) {
    if (closed[i + 6] !== part) continue;
    count++;
    for (let k = 0; k < 3; k++) sum[k] += open[i + k] - closed[i + k];
  }
  return sum.map(value => +(value / count).toFixed(3));
});
writeFileSync(output, Float32Array.from(closed));
console.log(closed.length / 8, 'titik mentah');
console.log('Geser tiap bagian saat dibuka:', JSON.stringify(offsets));
model.dispose();
