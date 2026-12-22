function initNavToggle() {
  const toggle = document.querySelector('#navToggle');
  const nav = document.querySelector('#siteNav');
  const scrim = document.querySelector('#navScrim');
  const more = document.querySelector('.nav-more');
  if (!toggle || !nav) return;

  const label = toggle.querySelector('.menu-label');
  const summary = more?.querySelector('summary');
  const current = more?.querySelector('a[aria-current="page"]');
  if (summary && current) summary.setAttribute('aria-label', 'Lainnya, halaman aktif: ' + current.textContent);

  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
    if (label) label.textContent = open ? 'Tutup' : 'Menu';
    scrim?.classList.toggle('is-visible', open);
    if (more) more.open = false;
    if (open) nav.querySelector('a')?.focus({ preventScroll: true });
  };

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  const closeOutside = (event) => {
    if (more?.open && !more.contains(event.target)) more.open = false;
    if (!nav.classList.contains('is-open')) return;
    if (!nav.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
  };
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (more?.open) {
      more.open = false;
      summary.focus();
    } else if (nav.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  window.matchMedia('(max-width: 900px)').addEventListener('change', () => setOpen(false));
}

initNavToggle();
