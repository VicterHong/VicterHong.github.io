/** Tombol Simpan di kartu proyek. Hanya tampil untuk yang sudah masuk. */
const tombol = [...document.querySelectorAll('[data-simpan]')];
const pesan = document.createElement('p');
pesan.setAttribute('role', 'status');
let tersimpan = null;   // null berarti statusnya belum diketahui

function gambar() {
  for (const el of tombol) {
    const ada = tersimpan?.has(el.dataset.simpan) ?? false;
    el.textContent = ada ? 'Tersimpan' : 'Simpan';
    el.setAttribute('aria-pressed', String(ada));
  }
}

async function minta(isi) {
  const res = await fetch('/api/klien/tersimpan', {
    method: isi ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    ...(isi && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) }),
  });
  if (res.status === 401) return false;
  const data = await res.json();
  if (!res.ok) throw new Error(String(res.status));
  tersimpan = new Set(data.tersimpan.map((p) => p.slug));
  gambar();
  return true;
}

for (const el of tombol) {
  el.addEventListener('click', async () => {
    const slug = el.dataset.simpan;
    el.disabled = true;
    pesan.textContent = '';
    try {
      const masuk = await minta({ slug, simpan: !(tersimpan?.has(slug) ?? false) });
      if (!masuk) location.href = '/sign-in?lanjut=' + encodeURIComponent('/home' + (slug === 'aura' ? '#aura' : `#case-${slug}`));
    } catch {
      el.closest('.project-links').append(pesan);
      pesan.textContent = 'Belum bisa disimpan. Periksa koneksi Anda, lalu coba lagi.';
    } finally {
      el.disabled = false;
    }
  });
}

/** Tombolnya baru ditampilkan setelah pengunjung dipastikan sudah masuk. */
function siap() {
  tombol.forEach((el) => { el.hidden = false; });
  // Status awal diminta saat kartu pertama hampir terlihat, bukan saat halaman dibuka.
  const pantau = new IntersectionObserver((entri) => {
    if (!entri.some((e) => e.isIntersecting)) return;
    pantau.disconnect();
    minta().catch(() => {});
  }, { rootMargin: '600px' });
  tombol.forEach((el) => pantau.observe(el));
}

if ('masuk' in document.documentElement.dataset) siap();
else document.addEventListener('vivastic:masuk', siap, { once: true });
