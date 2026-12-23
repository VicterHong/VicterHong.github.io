import { linkProgram } from './link-program.js';
import { buildMonogram } from './glass.js';
import { createCat, posture, readCat, scatterCat } from './cahaya-kucing.js';
import { sceneAt, smooth, unit } from './cahaya-alur.js';

const COUNT = 32768;
const DISTANCE = 10;
// Titik tambahan khusus kucing, supaya wajahnya terbaca jelas.
const EXTRA = { wide: 131072, narrow: 57344 };
// Jarak geser tiap bagian AURA X1 saat dibuka, diukur dari model demonya.
const opened = [[0, .62, 0], [.331, .104, 0], [-.556, -.057, 0], [-1.354, -.205, .06],
  [-.331, .104, 0], [.556, -.057, 0], [1.354, -.205, .06], [0, 0, 0]].flat();

const hash = `
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
`;

const pointVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 fromPlace;
layout(location=1) in vec4 fromFace;
layout(location=2) in vec4 toPlace;
layout(location=3) in vec4 toFace;
uniform mat4 fromPose, toPose;
uniform vec3 fromShift[8], toShift[8];
uniform vec3 fromTint, toTint;
uniform vec2 field, cat, gain;
uniform vec4 lens, life, touch;
uniform float stage, time, grain, drift, reveal;
uniform sampler2D paint, wall;
uniform int style;
uniform bool dust;
out vec3 tone;
out float blur;
${hash}
${posture}
vec2 turn(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
vec3 strand(float lane, float u) {
  float a = u * 5.4 + lane * 2.3;
  return vec3(
    4.7 * sin(a * .63 + lane * 1.1) + .8 * sin(a * 1.7 + lane),
    1.75 * sin(a * .91 + lane * 1.9 + .6) + .45 * cos(a * 2.2),
    2.7 * cos(a * .74 + lane * .8)
  );
}
// Gelombang dari satu suara di tengah, menjalar ke seluruh hamparan.
float swell(vec2 p) {
  float r = length(p - vec2(0., -.6));
  float voice = sin(p.x * 3.4 - time * 1.9) * (.55 + .45 * sin(p.x * 1.1 + time * .8)) * exp(-p.x * p.x * .06);
  return .3 * sin(p.x * .66 + p.y * .46 + time * .55) + .16 * sin(p.y * 1.3 - time * .42 + p.x * .3)
    + .74 * voice * exp(-abs(p.y + .6) * .62) + .15 * sin(r * 3.6 - time * 2.1) * exp(-r * .3);
}
// Hasil: terang, hangat, dan apakah titiknya milik kucing. Warna kucing keluar lewat own.
vec3 settle(vec4 place, vec4 face, mat4 pose, vec3 shift[8], float wave, float live, out vec3 spot, out vec3 own) {
  int part = int(place.w + .5);
  vec3 p = place.xyz;
  vec3 n = face.xyz;
  float warm = face.w, glow = face.w * gain.x;
  own = vec3(0.);
  if (live > .5) {
    // Titik berdiri di ujung bulu yang panjangnya berbeda-beda. Beberapa melayang sedikit lebih jauh.
    float id = float(gl_VertexID), loose = hash(id * 1.9 + 4.2), shine = length(n);
    n /= max(shine, 1e-3);
    posture(p, n, life, time);
    p += n * (place.w * loose + .05 * step(.965, loose) * (.5 + .5 * sin(time * .8 + id)));
    p += .0025 * sin(vec3(1.3, 1.7, 1.1) * time + id);
    spot = (pose * vec4(p, 1.)).xyz;
    n = normalize(mat3(pose) * n);
    vec2 at = spot.xy * lens.xy * DISTANCE / (DISTANCE - spot.z) * .5 + .5;
    vec4 seen = textureLod(paint, at, 0.);
    // Titik di balik kepala atau badan tidak ikut menyala.
    float cover = (1. - smoothstep(.06, .16, (.5 - textureLod(wall, at, 0.).r) / .06 - spot.z));
    // Titik bulu di luar tepi badan memakai warna bulunya sendiri.
    vec3 fur = mix(vec3(.93, .47, .13), vec3(.98, .93, .84), min(face.w, 1.)) * (.6 + .4 * max(n.y, 0.));
    vec3 hue = face.w > 1.5 ? vec3(.74, .71, .66) : mix(seen.rgb, fur, seen.a);
    hue *= hue * (.35 + .65 * hue);
    // Bulu krem dinaikkan supaya seimbang dengan oren yang jenuh.
    hue *= 1. + .8 * smoothstep(.25, .7, min(hue.g, hue.b * 1.3) / max(hue.r, .02));
    // Volume: sisi yang menghadap lampu hangat dan terang, sisi teduh dingin, tepinya menyala.
    float key = smoothstep(-.25, .95, dot(n, normalize(vec3(.55, .62, .56))));
    float rim = pow(1. - abs(n.z), 2.4) * smoothstep(-.3, .6, n.x * .8 + n.y);
    own = hue * mix(vec3(.30, .34, .50), vec3(1.30, 1.16, 1.), key) + rim * vec3(1., .62, .30) * .42;
    own *= mix(.62, 1.1, smoothstep(-1.6, 1.7, spot.z));
    return vec3(shine * cover * smoothstep(-.18, .22, face.w > 1.5 ? 1. : n.z), 0., 1.);
  }
  p += shift[part];
  float lift = swell(p.xz) * wave;
  p.y += lift;
  spot = (pose * vec4(p, 1.)).xyz;
  n = normalize(mat3(pose) * n);
  float front = smoothstep(-.1, .3, n.z);
  float lit = pow(max(dot(n, normalize(vec3(.5, .6, .62))), 0.), 1.2);
  float rim = pow(1. - abs(n.z), 2.4);
  float power = front * (.12 + .95 * lit + .55 * rim) + .03;
  if (glow > 0.) power = glow;
  float crest = smoothstep(-.3, .72, lift);
  float edge = (1. - smoothstep(5., 8., abs(place.x))) * smoothstep(-7.5, -3., place.z) * (1. - smoothstep(2.4, 4., place.z));
  power = mix(power, (.16 + 1.9 * crest * crest) * edge, wave);
  warm = mix(warm, .85 * crest, wave);
  return vec3(power, warm, 0.);
}
void main() {
  float id = float(gl_VertexID);
  float r = hash(id + .5), q = hash(id * 1.37 + 7.1), s = hash(id * 2.11 + 3.3);
  vec3 ivory = vec3(1., .955, .87);
  if (dust) {
    // Debu tiga lapis. Lapisan dekat bergeser lebih jauh saat digulir.
    float depth = mix(-5., 6.4, r * r);
    vec3 p = vec3((q - .5) * 19., 0., depth);
    float span = 13.;
    p.y = mod((s * span) + time * .05 * (.4 + r) + drift * (.55 + .16 * depth), span) - span * .5;
    p.x += .3 * sin(time * .13 + s * 30.);
    float near = DISTANCE / (DISTANCE - p.z);
    gl_Position = vec4(p.xy * lens.xy * near, 0., 1.);
    float size = grain * near * near * (.7 + 1.3 * q);
    gl_PointSize = size;
    blur = smoothstep(4., 14., size);
    tone = mix(ivory, toTint, .3) * (.1 + .34 * s) * (.55 + .45 * sin(time * .7 + q * 40.)) * mix(1., .2, blur) * gain.y;
    return;
  }
  vec3 a, b, ownA, ownB;
  vec3 left, right = settle(toPlace, toFace, toPose, toShift, field.y, cat.y, b, ownB);
  if (style == 5) { // Titik tambahan tidak berpindah bentuk, jadi cukup dihitung sekali.
    left = right;
    a = b;
    ownA = ownB;
  } else left = settle(fromPlace, fromFace, fromPose, fromShift, field.x, cat.x, a, ownA);
  float lane = floor(r * 5.);
  float height = clamp((b.y - toPose[3].y + 2.) / 4., 0., 1.);
  float power, heat, travel, arrive = 0.;
  vec3 p;
  vec3 tint = mix(fromTint, toTint, smoothstep(.25, .6, stage));
  vec3 cloud = vec3((q - .5) * 17., (s - .5) * 10., (r - .5) * 9.) + .4 * sin(vec3(s, r, q) * 40. + time * .3);
  vec3 way = normalize(vec3(q - .5, s - .45, r - .4) + .35 * normalize(a + vec3(0., .01, .5)));
  if (style == 5) {
    // Titik tambahan kucing: datang dari dekat saat badannya mulai terbentuk, dari kaki ke telinga.
    float begin = .72 * height + .2 * q;
    arrive = smoothstep(begin, begin + .1, reveal * 1.04);
    p = b + (way * (.25 + .9 * r) + vec3(0., .5, 0.)) * (1. - arrive);
    travel = 1. - arrive;
    heat = travel;
    power = right.x * arrive * arrive;
  } else if (style == 0) {
    float begin = .34 + .36 * (.8 * height + .2 * q);
    float leave = smoothstep(.02 + .16 * s, .24 + .16 * s, stage);
    arrive = smoothstep(begin, begin + .19, stage);
    float along = pow(s, 1.4) * 1.05 - .5 + stage * 1.15 + time * .012;
    vec3 line = strand(lane, along);
    vec3 scatter = vec3(q - .5, hash(id + 9.) - .5, hash(id + 21.) - .5);
    line += scatter * mix(.05, .5, pow(hash(id + 33.), 14.));
    p = mix(mix(a, line, leave), b, arrive);
    travel = leave * (1. - arrive);
    heat = max(travel, (1. - smoothstep(.03, .2, stage - begin - .13)) * arrive);
    float ribbon = .1 + .3 * pow(1. - s, 2.);
    power = mix(mix(left.x, ribbon, leave), right.x, arrive) + .25 * heat * arrive;
  } else if (style == 1) {
    float away = 1. - pow(1. - clamp(stage * 1.25 - .12 * (1. - a.y * .25), 0., 1.), 2.6);
    vec3 far = a + way * away * (1.6 + 3.4 * r) + vec3(0., 0., away * 7.6 * pow(q, 2.2));
    far += .3 * away * sin(far.yzx * 1.4 + time * .5 + 6. * r);
    float begin = .36 + .36 * (.6 * height + .4 * hash(floor(toPlace.x * 1.15 + 9.) + 7. * floor(toPlace.z * 1.15 + 9.)));
    arrive = smoothstep(begin, begin + .24, stage + .03 * s);
    p = mix(far, b, arrive);
    travel = away * (1. - arrive);
    heat = max(travel * .75, (1. - smoothstep(.02, .16, stage - begin - .2)) * arrive * .8);
    power = mix(mix(left.x, .42, away), right.x, arrive);
  } else if (style == 2) {
    float begin = .3 * (1. - clamp((fromPlace.y + 1.7) / 3.4, 0., 1.)) + .12 * q;
    float drop = clamp((stage - begin) / .42, 0., 1.);
    arrive = smoothstep(begin + .12, .97, stage);
    p = mix(a, b, arrive);
    p.y = mix(a.y, b.y, drop * drop) + .7 * sin(3.1416 * smoothstep(begin + .34, 1., stage)) * (.2 + r) * (1. - arrive);
    travel = smoothstep(0., .1, drop) * (1. - arrive);
    heat = travel * .8;
    power = mix(left.x, right.x, arrive) + .1 * travel;
  } else if (style == 3) {
    float away = 1. - pow(1. - clamp(stage * 1.12 - .1 * q, 0., 1.), 2.8);
    vec3 far = a + way * away * (1.4 + 4. * r) + vec3(0., 0., away * 7.8 * pow(q, 2.));
    p = mix(far, cloud, smoothstep(.45, 1., stage));
    travel = away;
    heat = away * .6;
    power = mix(left.x, .14, away) * mix(1., .55, smoothstep(.7, 1., stage));
  } else {
    float begin = .05 + .5 * (.55 * length(b.xy - toPose[3].xy) + .45 * q);
    arrive = smoothstep(begin, begin + .42, stage);
    vec3 orbit = cloud;
    orbit.xy = turn(cloud.xy, 1.5 * smoothstep(0., begin + .42, stage));
    p = mix(orbit, b, arrive);
    travel = 1. - arrive;
    heat = max(.6 * travel, (1. - smoothstep(.03, .3, stage - begin - .3)) * arrive * .8);
    power = mix(.077 + .2 * smoothstep(0., .25, stage), right.x, arrive);
  }
  float swap = smoothstep(.45, .55, stage);
  heat = clamp(max(heat, mix(left.y, right.y, swap)), 0., 1.);
  float settled = mix(left.z, right.z, swap) * (1. - travel);
  // Kursor atau jari menyibak titik di dekatnya.
  vec2 gap = p.xy - touch.xy;
  p.xy += normalize(gap + 1e-4) * touch.z * exp(-dot(gap, gap) * 2.6) * (.4 + .6 * q);
  float near = DISTANCE / max(.9, DISTANCE - p.z);
  gl_Position = vec4(p.xy * lens.xy * near, 0., 1.);
  float spark = step(.985, hash(id + 71.));
  float size = grain * near * (.74 + .46 * q + 1.4 * spark) * mix(1., near, .5 * travel);
  size *= mix(1., .8, settled);
  gl_PointSize = size;
  blur = smoothstep(5., 17., size);
  float shimmer = .82 + .18 * sin(time * (1.1 + 2. * r) + q * 50.);
  shimmer += spark * 2.4 * pow(.5 + .5 * sin(time * (.6 + r) + s * 40.), 12.);
  // Kucing memakai warnanya sendiri. Bentuk lain memakai warna adegan.
  vec3 hue = mix(mix(ivory, tint * 1.12, heat), mix(ownA, ownB, swap) * 1.5, settled);
  tone = hue * power * shimmer * mix(1., .07, blur) * lens.z;
}`.replaceAll('DISTANCE', DISTANCE.toFixed(1));

const pointFragment = `#version 300 es
precision mediump float;
in vec3 tone;
in float blur;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  if (d > 1.) discard;
  float core = 1. - d;
  float disc = (1. - smoothstep(.82, 1., d)) * (.7 + .5 * d * d);
  color = vec4(tone * mix(core * core * 2.1, disc, blur), 1.);
}`;

const screenVertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

const blurFragment = `#version 300 es
precision mediump float;
uniform sampler2D source;
uniform vec2 reach;
in vec2 uv;
out vec4 color;
void main() {
  vec3 sum = texture(source, uv).rgb * .1964;
  sum += (texture(source, uv + reach * 1.411).rgb + texture(source, uv - reach * 1.411).rgb) * .2969;
  sum += (texture(source, uv + reach * 3.294).rgb + texture(source, uv - reach * 3.294).rgb) * .0945;
  sum += (texture(source, uv + reach * 5.176).rgb + texture(source, uv - reach * 5.176).rgb) * .0104;
  color = vec4(sum, 1.);
}`;

const finishFragment = `#version 300 es
precision highp float;
uniform sampler2D points, close, wide, solid;
uniform vec3 toTint;
uniform vec2 pool;
uniform vec3 ground;
uniform float time, aspect, veil;
in vec2 uv;
out vec4 color;
${hash}
float soft(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f));
}
void main() {
  vec3 light = texture(points, uv).rgb + (texture(close, uv).rgb * .85 + texture(wide, uv).rgb * .8) * (1. - .56 * ground.z);
  // Puncak cahaya diratakan tanpa menggeser warnanya, jadi oren tidak berubah kuning.
  float peak = max(max(light.r, light.g), max(light.b, 1e-4));
  light = mix(1. - exp(-light * 1.12), light / peak * (1. - exp(-peak * 1.12)), .72);
  // Cahaya jatuh miring dari kanan atas, seperti lewat celah atap.
  vec2 ray = (uv - vec2(.86, 1.34)) * vec2(aspect, 1.);
  float turn = atan(ray.x, -ray.y);
  float beam = soft(turn * 8. + time * .035 + 4.) * .62 + soft(turn * 21. - time * .05) * .38;
  beam = smoothstep(.28, .95, beam) * exp(-abs(turn + .5) * 1.25);
  beam *= smoothstep(-.12, .45, uv.y) * exp(-length(ray) * .34) * 1.5;
  vec2 around = (uv - pool) * vec2(aspect, 1.);
  float haze = exp(-dot(around, around) * 3.4);
  vec3 air = vec3(.098, .102, .094);
  vec3 mist = mix(vec3(.60, .66, .70), toTint, .2);
  air += mist * (beam * .27 + haze * .1) * veil;
  // Tepi bawah kembali ke warna halaman supaya sambungannya tidak terlihat.
  air = mix(vec3(.098, .102, .094), air, smoothstep(0., .22, uv.y));
  // Lantai menangkap cahaya di bawah kucing, lalu meredup tepat di bawah badannya.
  vec2 spot = (uv - ground.xy) * vec2(aspect, 4.4);
  float floorLight = dot(spot, spot);
  air += vec3(.285, .222, .155) * exp(-floorLight * 5.5) * ground.z;
  air *= 1. - .82 * ground.z * exp(-floorLight * 34.);
  vec4 body = texture(solid, uv);
  // Lukisan kucing hanya membayang tipis di belakang titiknya, supaya cahaya latar tidak tembus.
  air = mix(air, air * .42 + body.rgb * body.rgb * .07, (1. - body.a) * ground.z);
  vec3 result = air + light * (1. - clamp(air, 0., 1.));
  result += (hash(dot(gl_FragCoord.xy, vec2(.0713, 1.317)) + fract(time)) - .5) / 160.;
  color = vec4(result, 1.);
}`;

function unpack(buffer) {
  const head = new DataView(buffer);
  const low = [0, 4, 8].map(at => head.getFloat32(at, true));
  const span = [12, 16, 20].map(at => head.getFloat32(at, true));
  const place = new Uint32Array(buffer, 24, COUNT);
  const info = new Uint16Array(buffer, 24 + COUNT * 4, COUNT);
  const rows = new Float32Array(COUNT * 8);
  for (let i = 0; i < COUNT; i++) {
    const code = place[i];
    const mark = info[i];
    let x = (mark & 31) / 31 * 2 - 1;
    let y = (mark >> 5 & 31) / 31 * 2 - 1;
    const z = 1 - Math.abs(x) - Math.abs(y);
    const fold = Math.max(-z, 0);
    x -= Math.sign(x) * fold;
    y -= Math.sign(y) * fold;
    rows.set([
      low[0] + (code & 2047) / 2047 * span[0],
      low[1] + (code >>> 11 & 2047) / 2047 * span[1],
      low[2] + (code >>> 22) / 1023 * span[2],
      mark >> 10 & 7, x, y, z, (mark >> 13) / 7,
    ], i * 8);
  }
  return rows;
}

// Rak tiga susun. Satu kotak ditarik keluar, satu tempat sudah kosong.
function buildShelf() {
  const rows = new Float32Array(COUNT * 8);
  const boxes = [];
  for (let level = 0; level < 3; level++) {
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 3; column++) {
        if (level === 2 && row === 0 && column === 2) continue;
        boxes.push([column - 1, level - 1, row - 1]);
      }
    }
  }
  const half = [.42, .33, .42];
  for (let i = 0; i < COUNT; i++) {
    const [column, level, row] = boxes[i % boxes.length];
    const axis = Math.floor(Math.random() * 3);
    const side = Math.random() < .5 ? -1 : 1;
    const point = half.map(size => (Math.random() * 2 - 1) * size);
    const normal = [0, 0, 0];
    point[axis] = side * half[axis];
    normal[axis] = side;
    if (Math.random() < .52) {
      const other = (axis + 1 + Math.floor(Math.random() * 2)) % 3;
      const lean = Math.random() < .5 ? -1 : 1;
      point[other] = lean * half[other];
      normal[axis] = side * .72;
      normal[other] = lean * .72;
    }
    const taken = column === 1 && level === 0 && row === 1;
    rows.set([column * 1.02 + point[0], level * .98 + point[1], row * 1.02 + point[2],
      taken ? 6 : 0, ...normal, taken ? 1 : 0], i * 8);
  }
  return rows;
}

function buildField() {
  const rows = new Float32Array(COUNT * 8);
  const across = 256, along = COUNT / 256;
  for (let i = 0; i < COUNT; i++) {
    const x = (i % across + Math.random()) / across;
    const z = (Math.floor(i / across) + Math.random()) / along;
    rows.set([(x - .5) * 16, 0, z * 11.4 - 7.4, 0, 0, 1, 0, 0], i * 8);
  }
  return rows;
}

// Monogram yang sama dengan bagian Tentang, ditaburi titik menurut luas sisinya.
function buildMark() {
  const source = buildMonogram();
  const faces = [];
  let total = 0;
  for (let i = 0; i < source.length; i += 12) {
    const [ax, ay, az, , bx, by, bz, , cx, cy, cz] = source.subarray(i, i + 12);
    const u = [bx - ax, by - ay, bz - az], v = [cx - ax, cy - ay, cz - az];
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area = Math.hypot(...normal);
    if (area < 1e-7) continue;
    // Arah sisi ditentukan dari depan atau belakang, bukan dari urutan titiknya.
    const flip = Math.abs(normal[2]) > .5 * area && normal[2] * az < 0 ? -1 : 1;
    faces.push([(total += area * (Math.abs(az) > .15 && Math.abs(normal[2]) > .5 * area ? 1 : 3)), i, normal.map(value => value / area * flip)]);
  }
  const rows = new Float32Array(COUNT * 8);
  for (let i = 0; i < COUNT; i++) {
    const pick = Math.random() * total;
    const [, at, normal] = faces.find(face => face[0] >= pick);
    let u = Math.random(), v = Math.random();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const point = [0, 1, 2].map(k => source[at + k] * (1 - u - v) + source[at + 4 + k] * u + source[at + 8 + k] * v);
    rows.set([...point, 0, ...normal, Math.abs(normal[2]) < .5 ? 1 : 0], i * 8);
  }
  return rows;
}

// Titik awal diambil dari ikon yang sedang menyala di layar komputer.
function traceIcon(icon) {
  const plate = document.createElement('canvas');
  plate.width = 400;
  plate.height = 308;
  const paint = plate.getContext('2d', { willReadFrequently: true });
  paint.scale(2, 2);
  for (const path of icon.querySelectorAll('path')) {
    const { fill, stroke, strokeWidth, strokeLinejoin } = getComputedStyle(path);
    const shape = new Path2D(path.getAttribute('d'));
    if (fill !== 'none') {
      paint.fillStyle = fill;
      paint.fill(shape);
    }
    if (stroke !== 'none') {
      paint.strokeStyle = stroke;
      paint.lineWidth = parseFloat(strokeWidth);
      paint.lineJoin = strokeLinejoin;
      paint.stroke(shape);
    }
  }
  const { data } = paint.getImageData(0, 0, 400, 308);
  const lit = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 120 && data[i] > 140) lit.push(i / 4);
  const rows = new Float32Array(COUNT * 8);
  for (let i = 0; i < COUNT; i++) {
    const pixel = lit[Math.floor(Math.random() * lit.length)] ?? 0;
    const x = (pixel % 400 + Math.random()) / 2 - 100;
    const y = (Math.floor(pixel / 400) + Math.random()) / 2 - 77;
    rows.set([x / 100, -(y + .151 * x) / 100, 0, 0, 0, 0, 1, 1], i * 8);
  }
  return rows;
}

function pose(target, { yaw, pitch, scale, x, y }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  target.set([
    cy * scale, sp * sy * scale, -cp * sy * scale, 0,
    0, cp * scale, sp * scale, 0,
    sy * scale, -sp * cy * scale, cp * cy * scale, 0,
    x, y, 0, 1,
  ]);
  return target;
}

// Warna aksen tiap adegan mengikuti sampul proyeknya.
const amber = [1, .72, .4];
const tints = [[1, .4, .12], [1, .4, .12], [.45, .66, 1], [.72, .95, .3], amber, amber, amber];

export async function createLight(canvas, sources, broken) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  async function prepare(vertex, fragment) {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    if (!await linkProgram(gl, program)) throw new Error('Shader titik cahaya gagal disusun');
    const at = {};
    for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(program, i);
      at[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }

  const [particles, haze, finish] = await Promise.all([
    prepare(pointVertex, pointFragment), prepare(screenVertex, blurFragment), prepare(screenVertex, finishFragment),
  ]);
  function upload(rows, buffer = gl.createBuffer()) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, rows, gl.STATIC_DRAW);
    return buffer;
  }
  // Model menyusul lewat jaringan. Sebelum tiba, buffernya berisi titik kosong.
  const loaded = new Set([0, 2, 3, 6]);
  const blank = new Float32Array(COUNT * 8);
  const [cat, headphones] = [upload(blank), upload(blank)];
  const extra = innerWidth > innerHeight ? EXTRA.wide : EXTRA.narrow;
  const crowd = gl.createBuffer();
  let body;
  sources.aura.then(data => {
    upload(unpack(data), headphones);
    loaded.add(4).add(5);
  });
  Promise.all([sources.kucing, sources.bulu.then(image => createImageBitmap(new Blob([image], { type: 'image/webp' })))])
    .then(async ([data, coat]) => {
      const model = readCat(data);
      const made = await createCat(gl, prepare, model, coat);
      if (targets.length) made.resize(canvas.width, canvas.height);
      upload(scatterCat(model, COUNT), cat);
      upload(scatterCat(model, extra), crowd);
      body = made;
      loaded.add(1);
    }).catch(broken);
  const shapes = [gl.createBuffer(), cat, upload(buildShelf()), upload(buildField()), headphones, headphones, upload(buildMark())];

  const deep = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const targets = [];
  function resize(width, height) {
    if (canvas.width === width && canvas.height === height && targets.length) return;
    canvas.width = width;
    canvas.height = height;
    for (const { texture, frame } of targets) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
    }
    targets.length = 0;
    for (const part of [1, 4, 4, 14, 14]) {
      const texture = gl.createTexture();
      const frame = gl.createFramebuffer();
      const size = [Math.max(8, Math.ceil(width / part)), Math.max(8, Math.ceil(height / part))];
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, deep ? gl.RGBA16F : gl.RGBA8, ...size, 0, gl.RGBA, deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      targets.push({ texture, frame, size });
    }
    body?.resize(width, height);
  }

  // Selama badan kucing belum siap, latar terlihat utuh.
  const empty = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, empty);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);

  const poses = [new Float32Array(16), new Float32Array(16)];
  const shifts = [new Float32Array(24), new Float32Array(24)];

  // Letak bentuk mengikuti ruang kosong di sebelah teks. Di layar tegak, ruangnya di atas teks.
  const catScale = (wide, fit) => wide ? 2.08 : 1.86 * fit;
  function arrange(shape, side, { position, time, pointer, wide, room, icon, middle, fit }) {
    const sway = Math.sin(time * .34);
    const x = wide ? room : 0;
    const lift = wide ? -.1 : middle;
    const set = values => pose(poses[side], { yaw: 0, pitch: 0, scale: 1, x: 0, y: 0, ...values });
    shifts[side].fill(0);
    if (shape === 0) return set({ scale: icon });
    if (shape === 1) {
      const scale = catScale(wide, fit);
      const yaw = -.42 + .05 * sway + .12 * pointer[0] - .75 * position;
      return set({ yaw, pitch: .07 + .03 * pointer[1], scale, x: x + .02, y: lift + .05 });
    }
    if (shape === 2) {
      const pull = smooth((position - 1.02) / .46);
      shifts[side].set([.96 * pull, .02 * pull, .1 * pull], 18);
      return set({ yaw: -.66 + .1 * sway + .3 * pointer[0] - .5 * (position - 1.4), pitch: .46 + .1 * pointer[1],
        scale: wide ? 1.04 : .92 * fit, x: -x, y: lift + .05 });
    }
    if (shape === 3) {
      return set({ yaw: .05 * sway + .08 * pointer[0], pitch: .3 + .04 * pointer[1] + .08 * (position - 2.4), y: wide ? -1 : middle - .5 });
    }
    if (shape < 6) {
      const spread = smooth((position - 3.36) / .42);
      for (let i = 0; i < 24; i++) shifts[side][i] = opened[i] * spread;
      return set({ yaw: -.56 + .14 * sway + .3 * pointer[0] + .4 * (position - 3.6), pitch: .12 + .1 * pointer[1],
        scale: (wide ? 1.02 : .94 * fit) * (1 - .32 * spread), x: x * (.94 - .12 * spread), y: lift + (wide ? .12 : 0) });
    }
    return set({ yaw: .34 * Math.sin(time * .42) + .5 * pointer[0], pitch: .08 + .2 * pointer[1],
      scale: wide ? 1.04 : 1.3 * fit, y: wide ? .66 : middle });
  }

  function attach(buffer, slot) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let part = 0; part < 2; part++) {
      gl.enableVertexAttribArray(slot + part);
      gl.vertexAttribPointer(slot + part, 4, gl.FLOAT, false, 32, part * 16);
    }
  }

  function pass(source, target, reach) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.viewport(0, 0, ...target.size);
    gl.bindTexture(gl.TEXTURE_2D, source.texture);
    gl.uniform2f(haze.at.reach, reach[0] / target.size[0], reach[1] / target.size[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let place = .5, floor = .5;
  const life = [0, 0, 0, 0], gaze = [0, 0];
  function draw({ position, intro = 1, time, delta = 16, pointer, touch = [0, 0, 0], blink = 1, share = 1, band = [.09, .66] }) {
    const aspect = canvas.width / canvas.height;
    const wide = aspect > 1;
    const view = wide ? 5.7 : Math.max(4.15 / aspect, 7.2);
    const now = sceneAt(position);
    // Pembukaan selalu dimulai dari ikon di layar, ke bentuk mana pun yang sedang dituju.
    const scene = intro < 1 ? { from: 0, to: now.step < 1 && now.from ? now.from : now.to, style: 0, step: intro } : now;
    const { from, to, style, step } = scene;
    const cover = 1.46 * Math.max(innerWidth, innerHeight * 1.0083) / 2;
    const fit = Math.min(1, view * (band[1] - band[0]) / 4);
    const state = { position, time, pointer, wide, fit, middle: view * (.5 - (band[0] + band[1]) / 2), room: Math.min(2.3, view * aspect * .215),
      icon: cover / canvas.clientHeight * view };
    const [canvasPoints, closeA, closeB, wideA, wideB] = targets;

    // Kepala menoleh ke kursor dan mata mendahuluinya. Tanpa kursor, ia melihat sekeliling sendiri.
    const idle = Math.sin(time * .47) + .5 * Math.sin(time * 1.13);
    const beat = time * .31 % 1;
    const slow = 1 - Math.exp(-delta / 300);
    const goals = [.40 * pointer[0] + .13 * idle, .20 * pointer[1] + .04 * Math.sin(time * .73),
      beat < .09 ? Math.sin(beat / .09 * Math.PI * 3) * (Math.floor(time * .31) % 2 ? 1 : -1) : 0,
      .10 * Math.sin(time * .39) - .07 * pointer[0]];
    goals.forEach((goal, i) => { life[i] += (goal - life[i]) * (i === 2 ? 1 : slow); });
    const look = [.13 * pointer[0] + .05 * Math.sin(time * .9), -.11 * pointer[1] + .025 * Math.sin(time * 1.3)];
    look.forEach((goal, i) => { gaze[i] += (goal - gaze[i]) * (1 - Math.exp(-delta / 90)); });
    // Bentuk yang mengecil menumpuk titiknya, jadi terangnya ikut diturunkan.
    const lens = [2 / (view * aspect), 2 / view, wide ? 1 : fit ** 1.5, 0];
    const reveal = !body ? 0 : to === 1 ? unit((step - .44) / .46) : from === 1 ? 1 - unit(step / .34) : 0;
    const stand = arrange(1, 0, state).slice();
    body?.draw({ pose: stand, lens, life, gaze, blink, time, shown: from === 1 || to === 1 });

    gl.useProgram(particles.program);
    const { at } = particles;
    gl.uniformMatrix4fv(at.fromPose, false, arrange(from, 0, state));
    gl.uniformMatrix4fv(at.toPose, false, arrange(to, 1, state));
    gl.uniform3fv(at.fromShift, shifts[0]);
    gl.uniform3fv(at.toShift, shifts[1]);
    gl.uniform3fv(at.fromTint, tints[from]);
    gl.uniform3fv(at.toTint, tints[to]);
    gl.uniform2f(at.field, from === 3 ? 1 : 0, to === 3 ? 1 : 0);
    gl.uniform2f(at.cat, from === 1 ? 1 : 0, to === 1 ? 1 : 0);
    gl.uniform4fv(at.life, life);
    gl.uniform1f(at.reveal, reveal);
    gl.uniform1i(at.paint, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, body?.image ?? empty);
    gl.uniform1i(at.wall, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, body?.depth ?? empty);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform4fv(at.lens, lens);
    gl.uniform4f(at.touch, touch[0] * view * aspect / 2, touch[1] * view / 2, touch[2], 0);
    gl.uniform1f(at.stage, step);
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.drift, position * 2.2);
    gl.uniform1f(at.grain, canvas.height / view * (wide ? .0192 : .0225) / Math.sqrt(share));
    gl.uniform1i(at.style, style);
    const presence = smooth(intro * 1.5);
    gl.uniform2f(at.gain, from >= 3 || to >= 4 ? 1.05 : from === 0 ? 1.15 : 1.9, presence);
    attach(shapes[from], 0);
    attach(shapes[to], 2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, canvasPoints.frame);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1i(at.dust, 0);
    gl.drawArrays(gl.POINTS, 0, Math.floor(COUNT * share));
    if (reveal > 0) {
      gl.uniform1i(at.style, 5);
      gl.uniformMatrix4fv(at.fromPose, false, stand);
      gl.uniformMatrix4fv(at.toPose, false, stand);
      gl.uniform2f(at.cat, 1, 1);
      gl.uniform2f(at.field, 0, 0);
      attach(crowd, 0);
      attach(crowd, 2);
      gl.drawArrays(gl.POINTS, 0, Math.floor(extra * share));
    }
    gl.uniform1i(at.dust, 1);
    gl.drawArrays(gl.POINTS, 0, wide ? 520 : 260);
    gl.disable(gl.BLEND);

    gl.useProgram(haze.program);
    pass(canvasPoints, closeA, [1, 0]);
    pass(closeA, closeB, [0, 1]);
    pass(closeB, wideA, [1.3, 0]);
    pass(wideA, wideB, [0, 1.3]);

    gl.useProgram(finish.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const [slot, [name, image]] of [['points', canvasPoints.texture], ['close', closeB.texture], ['wide', wideB.texture], ['solid', body?.image ?? empty]].entries()) {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.uniform1i(finish.at[name], slot);
    }
    gl.activeTexture(gl.TEXTURE0);
    const blend = smooth(step);
    gl.uniform3fv(finish.at.toTint, tints[from].map((value, i) => value + (tints[to][i] - value) * blend));
    // Kabut terang pelan-pelan berpindah ke belakang bentuk yang sedang tampil.
    const active = step > .5 ? to : from;
    const aim = !wide || active === 0 || active === 3 || active > 4 ? .5 : active === 2 ? .285 : .715;
    place += (aim - place) * (1 - Math.exp(-delta / 420));
    floor += ((wide ? .5 : 1 - (band[0] + band[1]) / 2) - floor) * .2;
    gl.uniform2f(finish.at.pool, place, floor);
    // Titik lantai diproyeksikan dari telapak kucing.
    gl.uniform3f(finish.at.ground, .5 + (stand[12] - .02) * lens[0] * .5, .5 + (stand[13] - .89 * catScale(wide, fit)) * lens[1] * .5, reveal);
    gl.uniform1f(finish.at.time, time);
    gl.uniform1f(finish.at.aspect, aspect);
    gl.uniform1f(finish.at.veil, presence);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Bentuk yang akan tampil di posisi ini sudah siap digambar atau belum.
  const ready = position => {
    const { from, to, step } = sceneAt(position);
    return loaded.has(step < 1 && from ? from : to);
  };
  return { draw, resize, ready, trace: icon => upload(traceIcon(icon), shapes[0]) };
}
