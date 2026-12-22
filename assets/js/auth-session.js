import { initControls } from './controls.js';
import { canAnimate, reduced } from './editions.js';
import { planName } from './billing.js';

initControls();

// Only display known catalogue selections. Prices are fetched again at checkout.
const next = new URLSearchParams(location.search).get('lanjut');
if (next?.startsWith('/pricing?')) {
  const params = new URL(next, location.origin).searchParams;
  const tier = params.get('paket');
  const period = params.get('periode');
  if (['standar', 'profesional'].includes(tier) && ['bulanan', 'tahunan'].includes(period)) {
    const selection = '/pricing?paket=' + tier + '&periode=' + period;
    const card = document.querySelector('.auth-card');
    card.dataset.edition = tier;
    const subtitle = card.querySelector('#authSub');
    if (subtitle) {
      subtitle.textContent = document.getElementById('btnDaftar')
        ? 'Buat akun untuk melanjutkan pesanan Anda.'
        : 'Setelah masuk, periksa pesanan sebelum membayar.';
      const print = document.createElement('div');
      print.className = 'auth-order';
      print.innerHTML = '<span class="pocket-sleeve" aria-hidden="true"></span><span><strong></strong></span>';
      print.querySelector('strong').textContent = planName(tier);
      print.lastElementChild.append(period === 'tahunan' ? 'Tagihan tahunan' : 'Tagihan bulanan');
      subtitle.after(print);
    }
    for (const link of card.querySelectorAll('a[href="/sign-in"].auth-kembali, a[href="/sign-in"].auth-submit:not([id])')) {
      link.href = '/sign-in?lanjut=' + encodeURIComponent(selection);
    }
  }
}

// The illustration uses pointer coordinates and focus only. The password and
// its length never leave the form. CSS handles the privacy and submit poses.
const stage = document.querySelector('.auth-bg');
if (stage) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const sleeve = stage.querySelector('.press-sleeve');
  const disc = stage.querySelector('.press-disc');
  const imprint = disc.querySelector('span');
  const cues = [...document.querySelectorAll('.auth-sso-btn, #btnSso, #btnPasskey, .auth-foot-aksi a')];
  const busy = () => document.querySelector('.auth-card [aria-busy=true]');
  const clearCue = () => {
    if (busy()) return;
    delete stage.dataset.cue;
    stage.style.removeProperty('--cue-angle');
    imprint.textContent = 'Vivastic';
  };
  for (const [index, control] of cues.entries()) {
    const cue = event => {
      const pending = busy();
      if ((pending && pending !== control) || !canAnimate() || control.disabled || event.pointerType === 'touch' && event.type === 'pointerenter') return;
      if (event.type === 'focus' && !control.matches(':focus-visible')) return;
      stage.dataset.cue = control.id || 'switch';
      stage.style.setProperty('--cue-angle', 45 + index * 32 + 'deg');
      if (control.matches('.auth-sso-btn')) imprint.textContent = control.querySelector('span').textContent.trim();
      else imprint.textContent = control.id === 'btnSso' ? 'SSO' : control.id === 'btnPasskey' ? 'Passkey' : 'Vivastic';
    };
    for (const type of ['pointerenter', 'pointerdown', 'focus', 'click']) control.addEventListener(type, cue);
    for (const type of ['pointerleave', 'pointercancel', 'blur', 'auth-idle']) control.addEventListener(type, clearCue);
  }

  // Flip only the print when changing sides. The form is never snapshotted.
  const source = document.referrer && new URL(document.referrer);
  if (canAnimate() && source.origin === location.origin &&
      /^\/sign-(in|up)(\.html)?$/.test(source.pathname) && location.pathname !== source.pathname) {
    sleeve.animate([
      { transform: 'perspective(900px) rotateY(-82deg) translateX(-12%)', opacity: .4 },
      { transform: 'perspective(900px) rotateY(5deg)', opacity: 1, offset: .67 },
      { transform: 'perspective(900px) rotateY(0)' },
    ], { duration: 850, easing: 'cubic-bezier(.2,.65,.12,1)' });
  }
  let frame = 0;
  let x, y;
  const draw = () => {
    frame = 0;
    if (!canAnimate() || !fine.matches) return;
    const rect = sleeve.getBoundingClientRect();
    const dx = Math.tanh((x - rect.left - rect.width * .5) / rect.width);
    const dy = Math.tanh((y - rect.top - rect.height * .65) / rect.height);
    stage.style.setProperty('--look', dx * 72 + '%');
    stage.style.setProperty('--lift', dy * 9 + '%');
    stage.style.setProperty('--pitch', 5 - dy * 6 + 'deg');
    stage.style.setProperty('--turn', -9 + dx * 6 + 'deg');
  };
  function follow(event) {
    if (event.pointerType !== 'mouse' || !canAnimate() || !fine.matches) return;
    x = event.clientX;
    y = event.clientY;
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function reset() {
    clearCue();
    cancelAnimationFrame(frame);
    frame = 0;
    for (const key of ['--look', '--lift', '--pitch', '--turn']) stage.style.removeProperty(key);
    document.querySelector('.auth-card')?.classList.toggle('still', !!navigator.connection?.saveData);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  document.addEventListener('pointermove', follow, { passive: true });
  document.addEventListener('pointerleave', reset);
  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
  fine.addEventListener('change', reset);
  reduced.addEventListener('change', reset);
  navigator.connection?.addEventListener?.('change', reset);
}
