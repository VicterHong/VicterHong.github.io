import { studioBrand } from '../../assets/js/studio-brand.js';
import { filmViewport, headerInset, springCurve } from './timeline.js';

const film = document.getElementById('aura');
const loader = film.querySelector('.film-loading');
const mode = film.querySelector('.film-mode');
const meter = loader.querySelector('progress');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const connection = navigator.connection;
const params = new URLSearchParams(location.search);
const kode = params.get('demo');
// Demo yang sudah berakhir atau gagal dimuat tetap tampil sebagai AURA.
const milik = /^[\w-]{16}$/.test(kode ?? '')
  ? await fetch('/api/studio/demo/' + kode, { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null), () => null) : null;
if (milik || params.get('session') === 'studio') {
  const brand = milik ? milik.merek || 'AURA' : studioBrand() || 'AURA';
  if (milik?.warna) {
    film.dataset.warna = milik.warna;
    film.style.setProperty('--merek', milik.warna);
  }
  const model = brand + ' X1';
  const title = film.querySelector('.film-title');
  title.querySelector('b').textContent = brand;
  title.setAttribute('aria-label', model);
  const size = Math.min(19.8, 93 / (brand.length * .93 + 1.65));
  title.style.fontSize = 'min(' + size + 'vw, 34vh)';
  film.dataset.model = model;
  film.setAttribute('aria-label', 'Demo Studio: ' + model);
  film.querySelector('.film-poster').alt = 'Headphone konsep ' + model;
  loader.querySelector('span').textContent = 'Menyiapkan ' + model;
  const back = film.querySelector('.film-skip');
  film.dataset.kembali = milik ? '/studio-plan' : '/pricing#studio-demo';
  back.textContent = 'Kembali ke Studio';
  back.href = film.dataset.kembali;
}
let paused = false;
let failed = false;
let cancel;

document.body.style.setProperty('--motion-spring', springCurve());

function available() {
  const context = document.createElement('canvas').getContext('webgl2');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!context;
}

function setLayout(active) {
  const previous = film.getBoundingClientRect();
  const top = window.scrollY;
  film.classList.toggle('is-active', active);
  if (!previous.height) return;
  if (previous.bottom <= headerInset) {
    window.scrollTo({ top: top + film.offsetHeight - previous.height, behavior: 'instant' });
  } else if (!active && previous.top < 0) {
    window.scrollTo({ top: top + previous.top, behavior: 'instant' });
  }
}

function initialize() {
  const controller = new AbortController();
  const { signal } = controller;
  let dispose;
  let loading = false;
  let visible = false;
  let expiry;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    prepare();
  }, filmViewport);
  function stopWaiting() {
    observer.disconnect();
    clearTimeout(expiry);
    document.removeEventListener('visibilitychange', prepare);
  }
  function report(amount) {
    if (signal.aborted) return;
    meter.value = amount;
    if (amount === 100) {
      stopWaiting();
      film.classList.add('is-ready');
      loader.hidden = true;
    }
  }
  function fallback() {
    if (signal.aborted) return;
    failed = true;
    queueMicrotask(sync);
  }
  function prepare() {
    clearTimeout(expiry);
    if (signal.aborted || !visible || document.hidden) return;
    expiry = setTimeout(fallback, 24000);
    if (loading) return;
    loading = true;
    if (!available()) return fallback();
    loader.hidden = false;
    report(5);
    import('./Experience.jsx').then(({ mount }) => {
      if (signal.aborted) return;
      report(60);
      dispose = mount(film, report, fallback);
    }).catch(fallback);
  }
  cancel = () => {
    controller.abort();
    stopWaiting();
    dispose?.();
    film.classList.remove('is-ready');
    film.removeAttribute('data-chapter');
    film.style.removeProperty('--tone');
    film.style.removeProperty('--intro');
    film.style.removeProperty('--lines');
    loader.hidden = true;
    setLayout(false);
    cancel = undefined;
  };
  setLayout(true);
  document.addEventListener('visibilitychange', prepare);
  observer.observe(film);
}

function sync() {
  const allowed = location.hash === '#aura' && !reduced.matches && !connection?.saveData && !failed &&
    !!window.WebGL2RenderingContext && !!window.IntersectionObserver;
  mode.hidden = !allowed;
  mode.textContent = paused ? 'Aktifkan 3D' : 'Mode statis';
  if (!allowed || paused) {
    cancel?.();
    return;
  }
  if (cancel) return;
  initialize();
}

mode.addEventListener('click', () => {
  paused = !paused;
  sync();
  mode.focus({ preventScroll: true });
});
reduced.addEventListener('change', sync);
window.addEventListener('hashchange', sync);
connection?.addEventListener?.('change', sync);
sync();
