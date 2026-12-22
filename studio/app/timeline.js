export const headerInset = 80;
export const filmViewport = { rootMargin: '-' + headerInset + 'px 0px 0px' };

export const chapters = [
  { start: 0, target: 0, title: 'Awal' },
  { start: .15, target: .19, title: 'Desain' },
  { start: .35, target: .45, title: 'Bahan' },
  { start: .55, target: .67, title: 'Bagian' },
  { start: .75, target: .805, title: 'Warna' },
  { start: .9, target: .97, title: 'Harga' },
];

export const chapterAt = progress => chapters.findLastIndex(chapter => progress >= chapter.start);

export function ramp(progress, start, end) {
  const ratio = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return ratio * ratio * (3 - 2 * ratio);
}

export function pose(progress) {
  const orbit = ramp(progress, .15, .35);
  const macro = ramp(progress, .35, .44) - ramp(progress, .5, .59);
  const open = ramp(progress, .55, .645) - ramp(progress, .75, .791);
  const release = ramp(progress, .75, .796);
  const end = ramp(progress, .9, .967);
  const finish = ramp(progress, .806, .833) + ramp(progress, .858, .884);
  return {
    orbit, macro, open, finish,
    yaw: -.78 + orbit * Math.PI * 2 - .43 * macro + .37 * open - .19 * (release - end),
    pitch: .19 + .14 * Math.sin(Math.PI * orbit) - .23 * macro + .06 * open,
    roll: -.23 + .28 * Math.sin(Math.PI * orbit) + .31 * macro + .24 * open + .14 * (release - end),
    pan: Math.sin(orbit * Math.PI * 2) * .18,
    zoom: 1 + .075 * ramp(progress, 0, .15) + 1.18 * macro - .285 * open - .075 * end,
  };
}

export function spring(value, frequency, damping) {
  let velocity = 0;
  const friction = damping * frequency;
  const speed = frequency * Math.sqrt(1 - damping ** 2);
  return (goal, delta) => {
    const displacement = value - goal;
    const decay = Math.exp(-friction * delta);
    const cosine = Math.cos(speed * delta);
    const sine = Math.sin(speed * delta) / speed;
    value = goal + decay * (displacement * cosine + (velocity + friction * displacement) * sine);
    velocity = decay * (velocity * cosine - (friction * velocity + frequency ** 2 * displacement) * sine);
    return value;
  };
}

export function springCurve() {
  const sample = spring(0, 13, .66);
  return 'linear(0,' + Array.from({ length: 48 }, () => sample(1, 1 / 48).toFixed(4)).join(',') + ',1)';
}
