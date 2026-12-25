import { linkProgram } from './link-program.js';

// Reproject the Cycles still using its linear depth pass. The desk plane
// stays fixed; keys in front and the back of the case move independently.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1. - p.y);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D art;
uniform sampler2D depth;
uniform vec2 shift;
uniform vec4 ripple;
in vec2 uv;
out vec4 color;
void main() {
  // A damped lens follows the pointer. Pin the lit face of the CRT so
  // its live phosphor layer never slides across the edges of the bezel.
  vec2 d = (uv - ripple.xy) * vec2(1., .9);
  float r = length(d);
  vec2 local = abs(vec2(uv.x - .454, uv.y - .444 - .168*(uv.x - .454)));
  float rim = smoothstep(-.012, .042, max(local.x - .161, local.y - .153));
  float wave = cos(53.*r - ripple.w) * (1. - smoothstep(.015, .24, r));
  vec2 refracted = uv + d * wave * ripple.z * .22 * rim;
  vec2 source = refracted;
  for (int i = 0; i < 2; ++i) {
    source = refracted - shift * (texture(depth, source).r - .612);
  }
  color = texture(art, source);
}`;

export async function createDesk(canvas, picture, screen, slot) {
  const depth = new Image();
  depth.src = '/assets/img/workstation-depth.png';
  await Promise.all([picture.decode(), depth.decode()]);
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = gl.createProgram();
  function attach(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  if (!await linkProgram(gl, program)) return;
  gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  for (const [unit, image] of [picture, depth].entries()) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(gl.getUniformLocation(program, unit ? 'depth' : 'art'), unit);
  }
  const shift = gl.getUniformLocation(program, 'shift');
  const ripple = gl.getUniformLocation(program, 'ripple');
  return (x, y, lens, time) => {
    const w = picture.clientWidth;
    const width = Math.min(picture.naturalWidth, Math.round(w * Math.min(devicePixelRatio, 1.5)));
    if (!width || gl.isContextLost()) return;
    if (canvas.width !== width) {
      canvas.width = width;
      canvas.height = Math.round(width * .9);
      gl.viewport(0, 0, width, canvas.height);
    }
    const u = x * .036, v = y * .026;
    gl.uniform2f(shift, u, v);
    gl.uniform4f(ripple, lens.x, lens.y, lens.amplitude, time * .013);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Z at the CRT corners is .528, .377, .610 (top left, right, bottom left).
    // Apply the same affine displacement to the live SVG and its caption.
    const dx = -.151 / .340267, dy = .082 / .317911;
    screen.style.transform = 'matrix(' + [
      1 + u * dx, .151 + v * dx * .9, u * dy / .9, 1 + v * dy,
      -.084 * u * w, -.084 * v * w * .9,
    ].join(',') + ')';
    // Celah disket ada di kedalaman .486.
    slot.style.translate = -.126 * u * w + 'px ' + -.126 * v * w * .9 + 'px';
  };
}
