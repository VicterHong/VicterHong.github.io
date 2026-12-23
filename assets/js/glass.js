import { linkProgram } from './link-program.js';

export function buildMonogram() {
  const pieces = [
    [[62, 87], [91, 87], [101, 104], [71, 102]],
    [[76, 110], [104, 110], [113, 123], [100, 149]],
    [[124, 140], [137, 118], [147, 148], [127, 181], [120, 181], [105, 158], [118, 131]],
    [[144, 107], [152, 94], [195, 71], [153, 139]],
  ];
  const vertices = [];
  const normal = ([firstX, firstY], [lastX, lastY]) => {
    const length = Math.hypot(lastX - firstX, lastY - firstY);
    return [(firstY - lastY) / length, (lastX - firstX) / length];
  };
  for (const [part, points] of pieces.entries()) {
    const count = points.length;
    const offsets = points.map((point, index) => {
      const prev = normal(points[(index + count - 1) % count], point);
      const next = normal(point, points[(index + 1) % count]);
      const scale = 1 + prev[0] * next[0] + prev[1] * next[1];
      return [(prev[0] + next[0]) / scale, (prev[1] + next[1]) / scale];
    });
    const ring = (inset, depth) => points.map(([left, top], index) => [
      (left + inset * offsets[index][0] - 128) / 57,
      (126 - top - inset * offsets[index][1]) / 57,
      depth, part,
    ]);
    const layers = [
      ring(1.6, -.22), ring(0, -.19), ring(0, -.092),
      ring(.7, -.079), ring(.7, .079), ring(0, .092),
      ring(0, .19), ring(1.6, .22),
    ];
    for (const cap of [layers[0], layers.at(-1)]) {
      for (let index = 1; index < count - 1; index++) {
        vertices.push(...cap[0], ...cap[index], ...cap[index + 1]);
      }
    }
    for (let layer = 1; layer < layers.length; layer++) {
      const near = layers[layer];
      const far = layers[layer - 1];
      for (let index = 0; index < count; index++) {
        const next = (index + 1) % count;
        vertices.push(...near[index], ...far[index], ...near[next], ...near[next], ...far[index], ...far[next]);
      }
    }
  }
  return new Float32Array(vertices);
}

const vertexSource = `#version 300 es
layout(location=0) in vec4 position;
uniform float spread;
uniform vec2 angles;
uniform bool mark;
out vec2 uv;
out vec3 local;
out vec3 world;
flat out int face;

const vec2 corners[6] = vec2[6](
  vec2(-1., -1.), vec2(1., -1.), vec2(-1., 1.),
  vec2(-1., 1.), vec2(1., -1.), vec2(1., 1.)
);

mat2 rotate(float angle) {
  return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
}

void main() {
  face = gl_VertexID / 6;
  vec2 corner = corners[gl_VertexID % 6];
  float side = face % 2 == 0 ? 1. : -1.;
  vec3 point = vec3(corner.x * side, corner.y, side);
  if (face >= 2) point = point.zyx;
  if (face >= 4) point = point.yxz;
  point.z *= .09;
  if (mark) {
    point = position.xyz;
    float piece = position.w;
    vec2 offset = piece < .5 ? vec2(-.74, .94) : piece < 1.5 ? vec2(-.94, -.38)
                : piece < 2.5 ? vec2(.06, -1.) : vec2(.8, .74);
    point.xy += spread * offset;
  }
  local = point;
  point.z *= smoothstep(0., .35, abs(cos(angles.x)));
  point.xz = rotate(angles.x) * point.xz;
  point.yz = rotate(angles.y) * point.yz;
  world = point;
  uv = corner * vec2(.5, -.5) + .5;
  gl_Position = vec4(point.xy * (mark ? 3.49 : 3.65), -point.z, 5. - point.z);
}`;

const fragmentSource = `#version 300 es
precision highp float;
uniform sampler2D plate;
uniform float shine;
uniform bool mark;
in vec2 uv;
in vec3 local;
in vec3 world;
flat in int face;
out vec4 color;

const vec3 gold = vec3(.91, .57, .24);
const vec3 light = vec3(1., .97, .9);

vec3 alloy() {
  vec3 normal = normalize(cross(dFdx(world), dFdy(world)));
  vec3 ray = reflect(normalize(world - vec3(0., 0., 5.)), normal);
  float band = ray.x + .58 * ray.y + .12 * ray.z + .55 * shine;
  float lamp = .5 + .5 * sin(band * 7. + 1.);
  float spec = pow(lamp, 5.) + .4 * pow(.5 + .5 * cos(ray.y * 12.), 8.);
  float streak = smoothstep(.79, .82, lamp) * .22 + .6 * pow(lamp, 36.);
  float noise = fract(52.982 * fract(dot(local.xy, vec2(3.91, 61.23))));
  float depth = abs(local.z);
  vec3 metal = gold * (.34 + .38 * lamp + .07 * noise) + light * (spec * .63 + streak);
  if (depth > .2199) {
    float grain = .5 + .5 * cos((local.x + local.y * .63) * 500.);
    float panel = local.y - local.x * .46 + ray.x * .67 + shine * .74;
    float softbox = .5 + .5 * cos(panel * 4.4 + .64);
    float strip = exp(-abs(panel - .25) * 16.) + .74 * exp(-abs(panel + .84) * 18.);
    float satin = .076 + .11 * softbox + .035 * grain + .043 * noise;
    metal = vec3(satin) + vec3(.98, .97, .93) * (.54 * pow(softbox, 8.) + .42 * strip);
    metal += vec3(.04 * lamp + .04 * local.y);
  } else if (depth < .0791) {
    float trace = pow(.5 + .5 * cos(depth * 260.), 7.);
    metal = gold * (.56 + trace * .37) + light * (.07 + .27 * lamp);
  } else if (depth < .19 && depth > .092) {
    metal *= .22 + .18 * lamp;
    metal += gold * (.3 * pow(.5 + .5 * cos(depth * 260.), 8.) + .41 * spec);
    metal += gold * exp(-abs(depth - .092) * 67.);
  } else {
    metal = light * (.21 + .34 * lamp + spec + streak);
  }
  return metal;
}

void main() {
  if (mark) {
    color = vec4(alloy(), 1.);
    return;
  }
  vec2 edge = min(uv, 1. - uv);
  float rim = min(edge.x, edge.y);
  if (face > 1) {
    float depth = uv.x;
    float reflection = .5 + .5 * sin(uv.y * 16. + shine * 4.);
    float bands = pow(abs(cos(depth * 19.)), 14.);
    float rail = 1. - smoothstep(.015, .09, edge.x);
    vec3 side = gold * (.23 + .42 * reflection + .21 * bands);
    side += light * (rail + .65 * pow(reflection, 8.) + .5 * bands);
    color = vec4(side, 1.);
    return;
  }
  float bevel = 1. - smoothstep(.0, .031, rim);
  vec2 coord = mix(uv, vec2(.5), bevel * .046);
  vec3 surface = texture(plate, coord).rgb;
  float scan = uv.x + .035 * uv.y - shine;
  float flare = exp(-abs(scan) * 85.) + .55 * exp(-abs(scan - .022) * 205.);
  flare += .62 * exp(-abs(scan + .29) * 150.) + .39 * exp(-abs(scan - .43) * 190.);
  float gloss = pow(.5 + .5 * cos(scan * 13.), 5.) * .17;
  float contour = 1. - smoothstep(.001, .004, abs(rim - .014));
  surface += light * (gloss + flare * .71) * .24;
  surface *= 1. - .34 * bevel;
  surface += gold * (.45 * bevel + .59 * contour);
  surface += light * (1. - smoothstep(.001, .005, rim));
  color = vec4(surface, 1.);
}`;

export async function createGlass(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  if (!await linkProgram(gl, program)) return null;

  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const mark = buildMonogram();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mark, gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  const uniforms = {};
  for (const key of ['angles', 'shine', 'spread', 'mark']) {
    uniforms[key] = gl.getUniformLocation(program, key);
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let current;
  return ({ image, yaw, pitch, shine, spread = 0 }) => {
    if (current !== image && image) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      current = image;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.angles, yaw, pitch);
    gl.uniform1f(uniforms.shine, shine);
    gl.uniform1f(uniforms.spread, spread);
    gl.uniform1i(uniforms.mark, !image);
    gl.drawArrays(gl.TRIANGLES, 0, image ? 36 : mark.length / 4);
  };
}
