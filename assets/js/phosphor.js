import { canAnimate, reduced } from './editions.js';

// Read the very same paths the unanimated screen uses. Each lit point gets
// a stable horizontal rank, so the particle wave moves across the silhouette.
function sample(group) {
  const tile = document.createElement('canvas');
  tile.width = 200;
  tile.height = 154;
  const brush = tile.getContext('2d', { willReadFrequently: true });
  for (const path of group.querySelectorAll('path')) {
    const shape = new Path2D(path.getAttribute('d'));
    const style = getComputedStyle(path);
    if (style.fill !== 'none') {
      brush.fillStyle = style.fill;
      brush.fill(shape);
    }
    if (style.stroke !== 'none') {
      brush.strokeStyle = style.stroke;
      brush.lineWidth = parseFloat(style.strokeWidth);
      brush.stroke(shape);
    }
  }
  const { data } = brush.getImageData(0, 0, 200, 154);
  const points = [];
  for (let x = 1; x < 200; x += 2) {
    for (let y = 1; y < 154; y += 2) {
      const k = (y * 200 + x) * 4;
      if (data[k] > 100 && data[k + 3] > 80) points.push({ x, y });
    }
  }
  return points;
}

export function createPhosphor(screen) {
  const svg = screen.querySelector('svg');
  const layer = document.createElement('canvas');
  layer.width = 400;
  layer.height = 308;
  const ctx = layer.getContext('2d');
  if (!ctx || !window.Path2D) return () => {};
  ctx.scale(2, 2);
  layer.className = 'phosphor';
  const cache = new Map();
  function points(id) {
    if (!cache.has(id)) cache.set(id, sample(svg.querySelector('.crt-' + id)));
    return cache.get(id);
  }

  let frame;
  function finish() {
    cancelAnimationFrame(frame);
    layer.remove();
    svg.style.removeProperty('opacity');
  }
  reduced.addEventListener('change', finish);
  navigator.connection?.addEventListener?.('change', finish);
  return function display(to, from) {
    finish();
    if (!canAnimate() || document.hidden) return;
    const target = points(to);
    const start = from ? points(from) : target;
    if (!target.length || !start.length) return;
    const count = Math.max(start.length, target.length);
    const duration = from ? 820 : 1020;
    const began = performance.now();
    screen.append(layer);
    svg.style.opacity = '0';
    function paint(now) {
      const time = Math.min(1, (now - began) / duration);
      if (time === 1) return finish();
      ctx.clearRect(0, 0, 200, 154);
      for (let i = 0; i < count; i++) {
        const a = start[Math.floor(i * start.length / count)];
        const b = target[Math.floor(i * target.length / count)];
        const delay = from ? (a.x - 18) / 480 : (130 - b.y) / 220;
        const t = Math.min(1, Math.max(0, (time - delay) / (from ? .53 : .36)));
        if (!from && !t) continue;
        const pulse = Math.sin(t * Math.PI);
        const f = t * t * (3 - 2 * t);
        const x = a.x + (b.x - a.x) * f + (from ? Math.sin(i * 77) * 27 * pulse : 0);
        const y = a.y + (b.y - a.y) * f + (from ? Math.cos(i * 43) * 32 * pulse : 0);
        ctx.fillStyle = pulse > .8 ? '#ffe2a3' : pulse > .38 ? '#ffa149' : '#ff762b';
        const radius = from ? .93 - pulse * .39 : .34 + t * .58;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fill();
      }
      const resolve = Math.max(0, (time - .78) / .22);
      layer.style.opacity = 1 - resolve;
      svg.style.opacity = resolve;
      frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
  };
}
