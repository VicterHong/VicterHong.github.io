// Querying LINK_STATUS immediately can wait on the GPU and block the next
// scroll frame. Leave the still in place until the program is ready.
export async function linkProgram(gl, program) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  gl.linkProgram(program);
  if (parallel) {
    while (!gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      await new Promise(requestAnimationFrame);
    }
  }
  if (!gl.isContextLost() && gl.getProgramParameter(program, gl.LINK_STATUS)) return true;
  gl.deleteProgram(program);
  return false;
}
