import {
  CanvasTexture, Color, DataTexture, EquirectangularReflectionMapping, FloatType,
  MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, RGBAFormat, SRGBColorSpace,
} from 'three';

export const finishes = [
  { name: 'Titanium', metal: '#bdbdb9', fabric: '#474643', leather: '#2e2e2d', trim: '#f1c78d' },
  { name: 'Grafit', metal: '#393b3e', fabric: '#252628', leather: '#141517', trim: '#bebcc0' },
  { name: 'Sampanye', metal: '#e7c69e', fabric: '#e0ceba', leather: '#b49d84', trim: '#ffe1a9' },
];

// Demo milik pelanggan Studio Plan memakai warna mereknya sebagai pilihan ketiga.
const warna = document.getElementById('aura')?.dataset.warna;
if (warna) finishes[2] = { name: 'Warna merek', metal: warna, fabric: '#39393a', leather: '#232324', trim: '#f1e4cf' };

const colors = finishes.map(finish => Object.fromEntries(
  ['metal', 'fabric', 'leather', 'trim'].map(key => [key, new Color(finish[key])]),
));

function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  draw(context, size);
  const map = new CanvasTexture(canvas);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function weave(context, size) {
  context.fillStyle = '#676767';
  context.fillRect(0, 0, size, size);
  for (let row = 0; row < size; row += 4) {
    for (let column = 0; column < size; column += 4) {
      const offset = column + (row % 8 ? 2 : 0);
      context.fillStyle = '#303030';
      context.fillRect(offset, row, 3, 3);
      context.fillStyle = '#ededed';
      context.fillRect(offset, row, 2, 1);
    }
  }
}

function face(context, size) {
  context.translate(size / 2, size / 2);
  context.fillStyle = '#fbfbfb';
  context.fillRect(-size / 2, -size / 2, size, size);
  const polish = context.createConicGradient(.75, 0, 0);
  for (let facet = 0; facet <= 8; facet++) {
    polish.addColorStop(facet / 8, facet % 2 ? '#cbcbca' : '#fafafa');
  }
  context.fillStyle = polish;
  context.fillRect(-size / 2, -size / 2, size, size);
  for (let radius = 8; radius < size / 2; radius += 5.8) {
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.strokeStyle = 'rgba(0,0,0,.27)';
    context.lineWidth = 1.4;
    context.stroke();
  }
  context.fillStyle = '#1d1d1c';
  for (let count = 0; count < 120; count++) {
    context.rotate(Math.PI / 60);
    if (count % 5) continue;
    context.fillRect(-1.6, 466, 3.2, 14);
  }
  context.scale(1.15, 1);
  context.textAlign = 'center';
  const merek = document.getElementById('aura')?.dataset.model?.replace(/ X1$/, '') ?? 'AURA';
  if (merek === 'AURA') context.fill(new Path2D('M-126 56L-38 -98H1L-88 56ZM-60 56L20 -84L102 56H62L20 -17L-20 56Z'));
  else {
    context.font = "800 190px 'Plus Jakarta Sans', sans-serif";
    context.fillText(Array.from(merek)[0].toUpperCase(), 0, 58);
  }
  context.font = '600 26px sans-serif';
  context.fillText(`${Array.from(merek.toUpperCase()).join('  ')}     X  1`, -8, 126);
}

function grille(context, size) {
  context.fillStyle = '#bca582';
  context.fillRect(0, 0, size, size);
  context.fillStyle = '#131210';
  for (let row = 0; row < size; row += 8) {
    for (let column = 0; column < size; column += 8) {
      context.beginPath();
      context.arc(column + (row % 16 ? 4 : 0), row, 3.2, 0, Math.PI * 2);
      context.fill();
    }
  }
}

export function studioEnvironment() {
  const width = 512;
  const height = width / 2;
  const buffer = new Float32Array(width * height * 4);
  const panels = [
    [.06, .54, .016, .29, 3.2], [.24, .66, .12, .22, 2.4],
    [.39, .48, .009, .31, 5], [.52, .8, .28, .055, 4],
    [.64, .49, .038, .35, 3.2], [.84, .58, .075, .23, 2.7],
    [.93, .55, .008, .25, 6], [.75, .25, .24, .032, .65],
  ];
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const horizontal = column / width;
      const vertical = row / height;
      let light = .035 + .13 * vertical;
      for (const [center, level, breadth, rise, power] of panels) {
        const distance = Math.max(Math.abs(horizontal - center) / breadth, Math.abs(vertical - level) / rise);
        light += power * Math.max(0, Math.min(1, (1 - distance) * 14));
      }
      const offset = (row * width + column) * 4;
      buffer[offset] = light * 1.015;
      buffer[offset + 1] = light;
      buffer[offset + 2] = light * .97;
      buffer[offset + 3] = 1;
    }
  }
  const map = new DataTexture(buffer, width, height, RGBAFormat, FloatType);
  map.mapping = EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}

export function createSurfaces() {
  const knit = texture(256, weave);
  knit.repeat.set(4, 1);
  const engraving = texture(1024, face);
  const mesh = texture(512, grille);
  engraving.colorSpace = mesh.colorSpace = SRGBColorSpace;
  const metal = new MeshPhysicalMaterial({ metalness: .88, roughness: .29, clearcoat: .28, clearcoatRoughness: .26 });
  const plate = metal.clone();
  plate.roughness = .34;
  plate.map = engraving;
  plate.bumpMap = engraving;
  plate.bumpScale = .014;
  const trim = new MeshPhysicalMaterial({ metalness: .97, roughness: .19, clearcoat: .42 });
  const fabric = new MeshStandardMaterial({ roughness: .82, bumpMap: knit, bumpScale: .12 });
  const leather = new MeshPhysicalMaterial({ roughness: .6, clearcoat: .12, clearcoatRoughness: .6, bumpMap: knit, bumpScale: .023 });
  const dark = new MeshStandardMaterial({ color: '#121211', metalness: .38, roughness: .46 });
  const speaker = new MeshStandardMaterial({ map: mesh, metalness: .46, roughness: .42, bumpMap: mesh, bumpScale: .03 });
  const materials = { metal, plate, trim, fabric, leather, dark, speaker };
  const tinted = { metal, trim, fabric, leather };
  let previous;
  function setFinish(value) {
    if (previous === value) return;
    previous = value;
    const start = Math.floor(value);
    const end = Math.min(start + 1, colors.length - 1);
    for (const [name, surface] of Object.entries(tinted)) {
      surface.color.lerpColors(colors[start][name], colors[end][name], value - start);
    }
    plate.color.copy(metal.color);
  }
  setFinish(0);
  return {
    ...materials,
    setFinish,
    dispose() {
      for (const surface of [...Object.values(materials), knit, engraving, mesh]) surface.dispose();
    },
  };
}
