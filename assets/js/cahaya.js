import { onScrollFrame } from './scroll-manager.js';
import { canAnimate, reduced } from './editions.js';
import { captionAt, length, reel, restAt, smooth, unit } from './cahaya-alur.js';

// Lama perjalanan dari ikon di layar sampai bentuk pertamanya jadi, dalam milidetik.
const INTRO = 2300;
const order = ['mina', 'spareparts', 'whatsapp-bot', 'aura'];

function initLight(section) {
  const canvas = section.querySelector('canvas');
  const screen = section.querySelector('.cahaya-layar');
  const captions = [...section.querySelectorAll('.cahaya-teks li')];
  const status = section.querySelector('.cahaya-muat');
  const hint = section.querySelector('.cahaya-gulir');
  const ring = section.querySelector('.cahaya-pita ul');
  const covers = [...ring.children];
  const computer = document.querySelector('.computer');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const pointer = [0, 0];
  const aim = [0, 0];
  const touch = [0, 0, 0];
  const press = [0, 0, 0];
  const files = {};
  let light, building;
  let open = false;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let intro = 0;
  let position = 0;
  let goal = 0;
  let quality = 1;
  let slow = 0;
  let size = [0, 0];
  let band = [.09, .66];
  let stale = true;
  let waiting;

  const usable = () => canAnimate() && !!window.WebGL2RenderingContext;
  const project = () => Math.max(0, order.indexOf(computer?.dataset.project));

  function download(name) {
    files[name] ??= fetch(canvas.dataset[name]).then(response => {
      if (!response.ok) throw new Error('Titik gagal dimuat: ' + response.status);
      return response.arrayBuffer();
    });
    return files[name];
  }

  // Dipanggil saat kursor mendekati komputer, supaya klik langsung terasa.
  function build() {
    building ??= (async () => {
      const sources = Object.fromEntries(['kucing', 'bulu', 'aura'].map(name => [name, download(name)]));
      for (const name in sources) sources[name].catch(fail);
      const { createLight } = await import('./cahaya-gl.js');
      const made = await createLight(canvas, sources, fail);
      if (!made) throw new Error('WebGL2 tidak tersedia');
      light = made;
      if (open) begin();
    })().catch(fail);
    return building;
  }

  function fail() {
    light = building = undefined;
    for (const name in files) delete files[name];
    if (open) still();
  }

  function still() {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(waiting);
    status.hidden = true;
    section.classList.remove('is-live', 'is-lit', 'is-end');
    for (const node of [...captions, ...covers, ring, hint]) node.removeAttribute('style');
  }

  function fit() {
    size = [screen.clientWidth, screen.clientHeight];
    const [width, height] = size;
    // Ruang kosong antara menu dan teks tertinggi. Bentuk di layar tegak menempati ruang ini.
    if (height) band = [70 / height, Math.min(...captions.map(caption => caption.offsetTop)) / height];
    if (!light || !width || !height) return;
    const density = Math.min(devicePixelRatio, hover.matches ? 1.75 : 2, Math.sqrt(2.8e6 / (width * height))) * quality;
    light.resize(Math.round(width * density), Math.round(height * density));
  }

  const run = () => section.offsetHeight - screen.offsetHeight;
  function measure() {
    if (open) goal = unit(-section.getBoundingClientRect().top / run()) * length;
  }
  function travelTo(index) {
    window.scrollTo({ top: section.getBoundingClientRect().top + scrollY + restAt(index) / length * run(), behavior: 'instant' });
  }

  // Sampul berjajar di dinding melengkung dan berputar mengikuti guliran.
  function turnReel() {
    const t = (position - reel.start) / (reel.end - reel.start);
    const shown = t > 0 && t < 1;
    ring.parentElement.style.visibility = shown ? 'visible' : 'hidden';
    if (!shown) return;
    const [width, height] = size;
    const wide = width > height;
    const side = wide ? Math.min(width * .31, height * .56) : Math.min(width * .74, (band[1] - band[0]) * height * .8);
    const gap = 25 * Math.PI / 180;
    const radius = side * 1.07 / (2 * Math.tan(gap / 2));
    const centre = -.7 + smooth(t) * (covers.length * .42) + t * (covers.length * .58);
    ring.parentElement.style.perspective = (radius * .92).toFixed(0) + 'px';
    ring.style.transform = 'translate3d(0,' + (height * (wide ? .115 : (band[0] + band[1]) / 2 - .5)).toFixed(1) + 'px,' + (radius * .5).toFixed(1) + 'px) rotateX(' + (3 * pointer[1]).toFixed(2) + 'deg)';
    covers.forEach((cover, index) => {
      const angle = (index - centre) * gap + pointer[0] * .05;
      const away = Math.abs(angle);
      const enter = 1 - smooth((t - .03 * Math.min(4, away * 2)) / .2);
      const leave = smooth((t - .8) / .2);
      cover.style.visibility = away < 1.55 ? '' : 'hidden';
      cover.style.width = cover.style.height = side.toFixed(1) + 'px';
      cover.style.transform = 'translate(-50%,-50%) translateY(' + ((enter - leave * (1 + away * .3)) * height * .95).toFixed(1) + 'px) rotateY('
        + (-angle * 57.2958).toFixed(2) + 'deg) translateZ(' + (-radius).toFixed(1) + 'px) rotateX(' + (-34 * enter + 26 * leave).toFixed(2) + 'deg)';
      cover.style.opacity = (1 - smooth((away - .85) / .6)).toFixed(3);
    });
  }

  function write() {
    const arrival = smooth((intro - .74) / .26);
    captions.forEach((caption, index) => {
      const { opacity, enter, travel } = captionAt(position, index);
      const shown = opacity * arrival;
      caption.style.opacity = shown.toFixed(3);
      // Tetap terbaca oleh pembaca layar dan terjangkau Tab. Hanya sentuhannya yang dimatikan.
      caption.style.pointerEvents = shown > .5 ? 'auto' : 'none';
      caption.style.setProperty('--enter', (enter * arrival).toFixed(4));
      caption.style.setProperty('--travel', travel.toFixed(3));
    });
    section.classList.toggle('is-end', position > length - .8);
    hint.style.opacity = (arrival * (1 - smooth(position / .3))).toFixed(3);
    turnReel();
  }

  // Kedipan pelan: cara kucing menyapa orang yang ia percaya.
  function lids() {
    const t = clock % 5.6;
    const quick = t > 2.4 && t < 2.62 ? Math.abs((t - 2.51) / .11) : 1;
    const gentle = t > 4.2 && t < 5.3 ? unit(Math.abs((t - 4.75) / .55) * 1.6 - .3) : 1;
    return Math.max(.06, Math.min(quick, gentle));
  }

  function render(now) {
    frame = 0;
    if (!open || document.hidden || !light) return;
    const delta = Math.min(64, now - last || 16);
    last = now;
    clock += delta / 1000;
    if (light.ready(position)) {
      clearTimeout(waiting);
      status.hidden = true;
      intro = Math.min(1, intro + delta / INTRO);
    }
    // Mengejar guliran tanpa melompat, jadi usapan cepat tetap memperlihatkan perpindahannya.
    const limit = delta / 1000 * (Math.abs(goal - position) > 1.8 ? 7 : 1.9);
    position += Math.max(-limit, Math.min(limit, (goal - position) * (1 - Math.exp(-delta / 120))));
    const ease = 1 - Math.exp(-delta / 240);
    for (const axis of [0, 1]) {
      pointer[axis] += (aim[axis] - pointer[axis]) * ease;
      touch[axis] = press[axis];
    }
    touch[2] += (press[2] - touch[2]) * ease;
    // Mengganti ukuran kanvas mengosongkannya, jadi lakukan tepat sebelum digambar ulang.
    if (stale) fit();
    stale = false;
    write();
    light.draw({ position, intro: intro * intro * (3 - 2 * intro) * .35 + intro * .65, time: clock, delta, pointer, touch,
      blink: lids(), band, share: quality < .7 ? .6 : 1 });
    section.classList.add('is-lit');
    // Ponsel dalam mode hemat daya sengaja dibatasi 30 gambar per detik. Itu bukan tanda berat.
    slow = delta > (hover.matches ? 26 : 37) ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 30 && quality > .5) {
      quality *= .8;
      slow = 0;
      stale = true;
    }
    frame = requestAnimationFrame(render);
  }

  function wake() {
    if (frame || !open || document.hidden || !light) return;
    last = performance.now();
    frame = requestAnimationFrame(render);
  }

  function begin() {
    light.trace(computer.querySelector('.crt-' + order[project()]));
    fit();
    measure();
    position = goal;
    wake();
  }

  function sync() {
    const entering = location.hash === '#cahaya';
    if (!entering || !usable()) {
      open = false;
      still();
      return;
    }
    if (open) return;
    open = true;
    intro = 0;
    section.classList.add('is-live');
    size = [screen.clientWidth, screen.clientHeight];
    travelTo(project());
    measure();
    position = goal;
    write();
    waiting = setTimeout(() => { status.hidden = false; }, 700);
    if (light) begin();
    else build();
  }

  for (const type of ['pointerenter', 'pointerdown', 'focusin']) {
    computer?.addEventListener(type, () => { if (usable()) build(); }, { passive: true });
  }
  new ResizeObserver(() => { if (open) { stale = true; measure(); wake(); } }).observe(screen);
  onScrollFrame(measure);
  section.addEventListener('pointermove', event => {
    const u = unit(event.clientX / innerWidth) * 2 - 1;
    const v = unit(event.clientY / innerHeight) * 2 - 1;
    press[0] = u;
    press[1] = -v;
    press[2] = event.pointerType === 'mouse' ? .16 : .5;
    if (event.pointerType === 'mouse') {
      aim[0] = u;
      aim[1] = v;
    }
  }, { passive: true });
  for (const type of ['pointerleave', 'pointerup', 'pointercancel']) {
    section.addEventListener(type, event => {
      if (type === 'pointerup' && event.pointerType === 'mouse') return;
      aim[0] = aim[1] = press[2] = 0;
    }, { passive: true });
  }
  // Tab ke tautan membawa halaman ke bentuk yang sedang dibahas.
  captions.forEach((caption, index) => caption.addEventListener('focusin', event => {
    if (open && event.target.matches(':focus-visible')) travelTo(index);
  }));
  // Tautan studi kasus langsung membuka isinya, sama seperti dari meja.
  section.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#case-"]');
    const story = link && document.getElementById(link.hash.slice(1))?.querySelector('details');
    if (story) story.open = true;
  });
  // Esc kembali ke meja, kecuali sedang dipakai untuk menutup menu.
  document.addEventListener('keydown', event => {
    if (!open || event.key !== 'Escape' || document.querySelector('.nav-more[open], .site-nav.is-open')) return;
    section.querySelector('.cahaya-pojok').click();
  }, true);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('hashchange', sync);
  reduced.addEventListener('change', sync);
  navigator.connection?.addEventListener?.('change', () => { if (!usable()) sync(); });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    light = undefined;
    section.classList.remove('is-lit');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    building = undefined;
    if (open) build();
  });
  sync();
}

const section = document.getElementById('cahaya');
if (section && window.ResizeObserver) initLight(section);
