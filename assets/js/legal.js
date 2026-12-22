const contents = document.querySelector('.legal-toc details');
const links = document.querySelectorAll('.legal-toc-list a');
const sections = document.querySelectorAll('.legal-bagian');

// Daftar isi selalu terbuka di samping naskah, dan terlipat di ponsel.
if (contents) {
  const phone = matchMedia('(max-width: 760px)');
  const arrange = () => { contents.open = !phone.matches; };
  arrange();
  phone.addEventListener('change', arrange);
  contents.addEventListener('click', event => {
    if (phone.matches && event.target.closest('a')) contents.open = false;
  });
}

if (links.length && sections.length && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const link of links) {
        const active = link.hash === '#' + entry.target.id;
        link.classList.toggle('aktif', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
  }, { rootMargin: '-10% 0px -70% 0px' });
  sections.forEach(section => observer.observe(section));
}
