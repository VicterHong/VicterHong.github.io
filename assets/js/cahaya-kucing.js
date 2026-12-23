// MINA: kucing oren yang seluruh badannya titik cahaya. Badan utuhnya tetap dilukis,
// tetapi tidak pernah ditampilkan. Setiap titik mengambil warna dari lukisan itu,
// jadi mata, senyum, loreng, dan bandulnya ikut hidup.
const STRIDE = 16;
const START = 40;
const WHISKER = 4;

export function readCat(buffer) {
  const [count, indices, furry] = new Uint32Array(buffer, 0, 3);
  const [lowX, lowY, lowZ, spanX, spanY, spanZ] = new Float32Array(buffer, 16, 6);
  return {
    count, indices, furry, low: [lowX, lowY, lowZ], span: [spanX, spanY, spanZ],
    vertices: new Uint8Array(buffer, START, count * STRIDE),
    index: new Uint16Array(buffer, START + count * STRIDE, indices),
  };
}

// Wajah mendapat titik paling rapat. Sisi yang tidak pernah menghadap pengunjung paling jarang.
function density([x, y, z, nx, , nz], kind) {
  if (kind === WHISKER) return 11;
  if (kind === 3 || kind === 1) return 9;
  const seen = Math.max(...[-.1, -.5, -.9, -1.3].map(yaw => nz * Math.cos(yaw) - nx * Math.sin(yaw))) > -.12 ? 1 : .1;
  if (kind === 2) return 1.7 * seen;
  const head = y * .862 + z * .507 > .3;
  if (!head || z < .55) return (head ? 1.35 : 1) * seen;
  const eye = Math.min(Math.hypot(x + .316, y - .371), Math.hypot(x - .131, y - .371));
  if (eye < .118) return 7;
  return Math.hypot(x + .092, (y - .2) * 1.1) < .15 ? 5 : 1.9;
}

// Isi satu titik: letak, panjang bulu, arah berikut terangnya, dan warna bulu. Nilai 2 menandai kumis.
export function scatterCat({ vertices, index, low, span }, total) {
  const view = new DataView(vertices.buffer, vertices.byteOffset);
  const corner = at => {
    const base = at * STRIDE;
    let x = view.getInt8(base + 12) / 127, y = view.getInt8(base + 13) / 127;
    const z = 1 - Math.abs(x) - Math.abs(y);
    const fold = Math.max(-z, 0);
    x -= Math.sign(x) * fold;
    y -= Math.sign(y) * fold;
    return [0, 1, 2].map(k => low[k] + view.getUint16(base + k * 2, true) / 65535 * span[k])
      .concat(x, y, z, view.getUint8(base + 6) / 2550, view.getUint8(base + 14) / 255);
  };
  const faces = [];
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [corner(index[i]), corner(index[i + 1]), corner(index[i + 2])];
    const kind = view.getUint8(index[i] * STRIDE + 7);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    const crowd = density(a.map((value, k) => (value + b[k] + c[k]) / 3), kind);
    sum += area * crowd;
    // Bagian yang titiknya rapat diredupkan, jadi wajah dan badan sama terang.
    faces.push([sum, a, b, c, kind, kind === WHISKER ? .16 : Math.min(1.1, 1.12 / crowd ** .72)]);
  }
  const rows = new Float32Array(total * 8);
  let cursor = 0;
  for (let i = 0; i < total; i++) {
    const pick = (i + Math.random()) / total * sum;
    while (faces[cursor][0] < pick) cursor++;
    const [, a, b, c, kind, power] = faces[cursor];
    let u = Math.random(), v = Math.random();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const mix = k => a[k] * (1 - u - v) + b[k] * u + c[k] * v;
    // Titik disimpan acak supaya potongan pertamanya tetap mewakili seluruh badan.
    // Panjang arah menyimpan terang titiknya, sebab shader hanya memakai arahnya.
    const facing = [mix(3), mix(4), mix(5)];
    const unit = power / (Math.hypot(...facing) || 1);
    rows.set([mix(0), mix(1), mix(2), mix(6), ...facing.map(value => value * unit), kind === WHISKER ? 2 : mix(7)], i * 8157 % total * 8);
  }
  return rows;
}

// Gerak tubuh dipakai bersama oleh lukisan dan titiknya, jadi keduanya selalu berimpit.
export const posture = `
vec2 spin(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
void posture(inout vec3 p, inout vec3 n, vec4 life, float time) {
  float neck = smoothstep(.06, .44, dot(p, vec3(0., .862, .507)));
  float side = p.x > -.09 ? 1. : -1.;
  float ear = smoothstep(.56, .84, p.y) * step(0., side * life.z) * abs(life.z);
  p.xz += ear * vec2(side * .07, -.09);
  float reach = smoothstep(.0, .36, (p.x - .40) * .8 + (p.y + .52) * .6) * (1. - smoothstep(-.6, -.42, p.z));
  p.xy += reach * vec2(.075 * sin(time * 1.3), .03 * sin(time * 2.6 + .6));
  p.z += reach * .06 * sin(time * 1.3 + 1.2);
  vec3 hinge = vec3(-.09, .02, .16);
  vec3 q = p - hinge;
  float tilt = life.w * neck;
  q.xy = spin(q.xy, tilt);
  q.yz = spin(q.yz, life.y * neck);
  q.xz = spin(q.xz, -life.x * neck);
  n.xy = spin(n.xy, tilt);
  n.yz = spin(n.yz, life.y * neck);
  n.xz = spin(n.xz, -life.x * neck);
  p = q + hinge;
  float chest = smoothstep(-.85, -.3, p.y) * (1. - neck);
  p += n * vec3(1., .35, 1.) * chest * .010 * (1. + sin(time * 1.9));
  p.y += .006 * sin(time * 1.9) * neck;
}
`;

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 place;
layout(location=1) in vec2 trait;
layout(location=2) in vec2 coord;
layout(location=3) in vec2 facing;
uniform mat4 pose;
uniform vec3 low, span;
uniform vec4 lens, life;
uniform float time;
out vec3 rest, normal, world;
out vec2 uv;
flat out int kind;
${posture}
void main() {
  vec3 p = low + place * span;
  vec3 n = vec3(facing, 1. - abs(facing.x) - abs(facing.y));
  n.xy -= sign(n.xy) * max(-n.z, 0.);
  n = normalize(n);
  rest = p;
  uv = coord;
  kind = int(trait.y * 255. + .5);
  posture(p, n, life, time);
  normal = mat3(pose) * n;
  world = (pose * vec4(p, 1.)).xyz;
  float w = (10. - world.z) / 10.;
  gl_Position = vec4(world.xy * lens.xy, -world.z * .12 * w, w);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D coat;
uniform vec2 gaze;
uniform float blink;
in vec3 rest, normal, world;
in vec2 uv;
flat in int kind;
out vec4 color;

const vec3 sun = vec3(.53, .62, .58);
const vec3 back = vec3(.42, .55, -.72);
const vec3 sky = vec3(-.72, .18, .67);
const vec2 leftEye = vec2(-.316, .371), rightEye = vec2(.131, .371);

vec3 linear(vec3 c) { return c * c * (c * .305 + .695); }
vec3 grade(vec3 x) {
  x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14);
  return pow(clamp(x, 0., 1.), vec3(1. / 2.2));
}

// Bola mata digambar dari koordinat wajah: iris terang, pupil besar, dua pantulan cahaya.
vec3 eye(vec2 d, vec3 lid, out float gloss) {
  float r = length(d);
  float edge = fwidth(r) * 1.2;
  vec2 q = d - gaze;
  float ring = length(q);
  vec3 iris = mix(vec3(.95, .78, .16), vec3(.24, .56, .14), smoothstep(.72, .92, ring));
  iris *= .86 + .14 * sin(atan(q.y, q.x) * 30.);
  iris *= .7 + .6 * (1. - smoothstep(-.6, .6, q.y));
  vec3 ball = mix(vec3(.95, .92, .85), iris, (1. - smoothstep(.89, .93 + edge, ring)));
  ball = mix(vec3(.004), ball, smoothstep(.69, .74 + edge, ring));
  ball = mix(ball, vec3(.012, .006, .004), smoothstep(.90 - edge, .97, r));
  float spark = (1. - smoothstep(.22, .27, length((d - vec2(.28, .34) - gaze * .2) * vec2(1., .92))));
  spark += (1. - smoothstep(.11, .15, length(d + vec2(.26, .34) - gaze * .2)));
  gloss = spark;
  // Kelopak menutup dari atas dan bawah, bertemu di garis yang melengkung senang.
  float top = mix(.06 - .34 * d.x * d.x, 1.25, blink);
  float under = mix(.05 - .34 * d.x * d.x, -1.25, blink);
  float shut = max(smoothstep(top - edge, top + edge, d.y), (1. - smoothstep(under - edge, under + edge, d.y)));
  float line = (1. - smoothstep(.07, .15, min(abs(d.y - top), abs(d.y - under)))) * (1. - smoothstep(.85, 1.05, r));
  gloss *= 1. - shut;
  return mix(mix(ball, lid, shut), vec3(.012, .006, .004), line * step(blink, .98));
}

void main() {
  vec3 n = normalize(normal);
  vec3 view = normalize(vec3(0., 0., 10.) - world);
  float key = clamp(dot(n, sun) * .72 + .28, 0., 1.);
  float fill = clamp(dot(n, sky) * .6 + .4, 0., 1.);
  float rim = pow(1. - max(dot(n, view), 0.), 2.6) * clamp(dot(n, back) * .8 + .55, 0., 1.);
  // Dagu meneduhi dada, badan meneduhi lantai.
  float head = smoothstep(.2, .42, dot(rest, vec3(0., .862, .507)));
  float shade = 1. - .62 * (1. - head) * (1. - smoothstep(0., .62, length((rest - vec3(-.09, -.04, .50)) * vec3(.8, 1.5, 1.))));
  shade *= mix(.5, 1., smoothstep(-.95, -.55, rest.y));
  vec3 warm = vec3(1.02, .93, .80) * 2.2 * key * shade;
  vec3 cool = vec3(.50, .60, .74) * .5 * fill * mix(.6, 1., shade);
  vec3 glow = vec3(1., .84, .62) * 2.7 * rim;
  vec3 tone;
  if (kind == 2) {
    tone = vec3(.035, .040, .042) * (warm + cool) + vec3(.7) * pow(max(dot(reflect(-sun, n), view), 0.), 22.) * .3 + glow * .08;
  } else if (kind == 3) {
    vec2 v = uv * 2. - 1.;
    float face = step(.02, uv.x) * step(.5, n.z);
    float left = abs(dot(v - vec2(-.02, -.46), normalize(vec2(.95, .40))));
    float right = abs(dot(v - vec2(.02, -.46), normalize(vec2(-.95, .40))));
    float mark = (1. - smoothstep(.12, .17, v.x < 0. ? left : right)) * step(-.52, v.y) * step(v.y, .5);
    tone = mix(vec3(1., .62, .20) * (.45 + .7 * key), vec3(.012, .007, .004), mark * face);
  } else if (kind == 4) {
    tone = vec3(.95, .90, .80);
  } else {
    vec2 near = rest.x > -.0925 ? rightEye : leftEye;
    vec2 d = (rest.xy - near) / vec2(.1097, .1045);
    if (rest.z > .6 && dot(d, d) < 1.) {
      float gloss;
      vec3 ball = eye(d, vec3(.62, .235, .025), gloss);
      tone = ball * (.8 + .5 * key) + gloss * 2.4;
    } else {
      vec3 base = linear(texture(coat, uv).rgb);
      // Hidung dan mulut digelapkan supaya senyumnya terbaca di atas moncong yang terang.
      float bare = smoothstep(.05, .16, base.r - base.g) * smoothstep(.75, 1., base.b / max(base.g, .001));
      base *= 1. - .93 * bare * (1. - smoothstep(.16, .19, length(rest.xy - vec2(-.092, .2)))) * step(.6, rest.z);
      tone = base * (warm + cool + .08) + base * glow * .8 + glow * .1;
    }
  }
  // Alfa menyimpan bagian latar yang masih terlihat. Di badan kucing nilainya nol.
  color = vec4(grade(tone * .82), 0.);
}`;

export async function createCat(gl, prepare, cat, coat) {
  const { program, at } = await prepare(vertex, fragment);
  const shape = gl.createVertexArray();
  gl.bindVertexArray(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, cat.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cat.index, gl.STATIC_DRAW);
  for (const [slot, size, type, offset] of [[0, 3, gl.UNSIGNED_SHORT, 0], [1, 2, gl.UNSIGNED_BYTE, 6],
    [2, 2, gl.UNSIGNED_SHORT, 8], [3, 2, gl.BYTE, 12]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, type, true, STRIDE, offset);
  }
  gl.bindVertexArray(null);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, coat);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const frame = gl.createFramebuffer();
  const depth = gl.createTexture();
  const image = gl.createTexture();
  let size, empty;
  function resize(width, height) {
    size = [width, height];
    empty = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    for (const [target, inner, format, type, filter, point] of [
      [image, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, gl.COLOR_ATTACHMENT0],
      [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST, gl.DEPTH_ATTACHMENT],
    ]) {
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, inner, width, height, 0, format, type, null);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, target, 0);
    }
  }

  function draw({ pose, lens, life, gaze, blink, time, shown }) {
    // Di adegan lain kucing tidak terlihat. Cukup dikosongkan sekali.
    if (!shown && empty) return;
    empty = !shown;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, ...size);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!shown) return;
    gl.useProgram(program);
    gl.bindVertexArray(shape);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(at.coat, 0);
    gl.uniformMatrix4fv(at.pose, false, pose);
    gl.uniform3fv(at.low, cat.low);
    gl.uniform3fv(at.span, cat.span);
    gl.uniform4fv(at.lens, lens);
    gl.uniform4fv(at.life, life);
    gl.uniform2fv(at.gaze, gaze);
    gl.uniform1f(at.blink, blink);
    gl.uniform1f(at.time, time);
    gl.enable(gl.DEPTH_TEST);
    gl.drawElements(gl.TRIANGLES, cat.indices, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
  }
  return { draw, resize, image, depth };
}
