/**
 * Halaman proyek: gerbang token dan permintaan akses.
 *
 * Token ditukar dengan sesi di cookie. Kalau pemilik token memakai verifikasi
 * dua langkah, sesi baru dibuat setelah kodenya benar. Tokennya hanya dipegang
 * di memori selama langkah itu dan tidak pernah disimpan di peramban.
 *
 * Isi terkunci tidak ada di halaman ini sampai server mengirimkannya.
 */

import {
  createSession, destroySession, fetchDownloads, fetchLockedContent, fetchPdf, requestAccess, trackEvent, verifySecondStep,
} from './api.js';
import { initControls } from './controls.js';
import { canAnimate } from './editions.js';
import { projects } from './data/projects.js';

/**
 * Petakan kode akses acak → slug internal.
 *
 * URL publik memakai kode acak (mis. /s/e7kz4swubfvg/) supaya nama proyek
 * tidak bocor ke tautan, riwayat peramban, atau log server — pola yang dipakai
 * Notion, Figma, dan Linear. Slug internal tetap dipakai untuk API karena
 * backend menyimpan data dengan kunci itu.
 *
 * Setiap proyek boleh punya BEBERAPA kode (`access_codes`): kode utama yang
 * dipakai sekarang, plus alias lama yang tetap bekerja. Jadi kode bisa
 * dirotasi kapan saja tanpa memutus tautan yang sudah dibagikan.
 */
const CODE_TO_SLUG = Object.fromEntries(
  projects.flatMap((p) => (p.access_codes ?? []).map((c) => [c, p.slug])),
);

/** Kode akses dari URL: /s/<code>/ → '<code>'. */
function currentCode() {
  const parts = window.location.pathname.split('/').filter(Boolean);
  const i = parts.indexOf('s');
  return i >= 0 && parts[i + 1] ? parts[i + 1] : '';
}

/** Slug internal untuk API. Fallback ke proyek pertama kalau kode tak dikenal. */
function currentProject() {
  const code = currentCode();
  return CODE_TO_SLUG[code] ?? projects.find((p) => p.gated)?.slug ?? 'mina';
}

const PROJECT = currentProject();
const ACCESS_CODE = currentCode();

const $ = (sel) => document.querySelector(sel);

const gate = $('#lockedGate');
const contentHost = $('#lockedContent');
const form = $('#tokenForm');
const input = $('#tokenInput');
const submit = $('#tokenSubmit');
const tokenStep = $('#tokenStep');
const codeStep = $('#codeStep');
const codeInput = $('#codeInput');
const changeToken = $('#changeToken');
const status = $('#gateStatus');
const requestSection = $('#request');
const requestForm = $('#requestForm');
const requestStatus = $('#requestStatus');

/** Tulis status di bawah form token. */
function setStatus(message, kind = '') {
  status.textContent = message ?? '';
  status.className = 'gate-status' + (kind ? ` is-${kind}` : '');
}

/**
 * Status verifikasi Turnstile untuk form token.
 * false = tombol Buka terkunci (keadaan awal saat Turnstile aktif).
 */
let gateVerified = false;

/** Kunci tombol selama permintaan berjalan; hormati status verifikasi. */
function setBusy(busy) {
  submit.disabled = busy || !gateVerified;
  submit.textContent = busy ? 'Memeriksa…' : 'Buka';
}

// Tombol Buka terkunci sejak awal — verifikasi keamanan diperiksa lebih dulu.
// Teks tombol tetap "Buka" (bukan label status); keadaan terkunci ditandai
// gaya disabled yang jelas (lihat .gate-form .btn:disabled di project.css).
// Diaktifkan kembali setelah verifikasi berhasil, atau langsung kalau
// Turnstile memang nonaktif (lihat renderGateTurnstile).
submit.disabled = true;

/** Tambahkan watermark dinamis ke konten. */
function addWatermark(container, text) {
  const wm = document.createElement('div');
  wm.className = 'dynamic-watermark';
  wm.textContent = text;
  wm.setAttribute('aria-hidden', 'true');
  container.append(wm);
}

/** Materi yang terbuka lewat akun belum membuka PDF. Gerbangnya tetap tampil untuk meminta token. */
function askForPdf(aktif) {
  for (const el of gate.querySelectorAll('[data-gerbang]')) el.hidden = (el.dataset.gerbang === 'pdf') !== aktif;
}

const buat = (tag, sifat = {}, ...anak) => {
  const el = Object.assign(document.createElement(tag), sifat);
  el.append(...anak);
  return el;
};

/** Daftar PDF terkunci beserta sandinya. Keduanya hanya datang setelah token diterima. */
function pdfSection({ pdf, kodeTerbuka, jaminanSampai }) {
  const daftar = buat('ul', {}, ...pdf.map(({ jenis, judul, ket, sandi, berkas }) => {
    const nilai = buat('output', { textContent: sandi });
    const kabar = buat('p', { className: 'gate-hint' });
    kabar.setAttribute('role', 'status');
    const salin = buat('button', { type: 'button', textContent: 'Salin sandi' });
    salin.setAttribute('aria-label', `Salin sandi PDF ${judul}`);
    salin.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(sandi);
        kabar.textContent = 'Sandi disalin.';
      } catch {
        getSelection().selectAllChildren(nilai);
        kabar.textContent = 'Belum tersalin. Sandinya sudah dipilih, tinggal disalin.';
      }
    });
    const unduh = buat('button', { type: 'button', className: 'ink-fill', textContent: 'Unduh PDF' });
    unduh.setAttribute('aria-label', `Unduh PDF ${judul}`);
    const jaminan = jenis === 'kode' && jaminanSampai ? buat('p', { id: 'pdfJaminan' },
      `Jaminan uang kembali Anda berlaku sampai ${new Date(jaminanSampai).toLocaleDateString('id-ID', { dateStyle: 'long' })}, dan berakhir begitu PDF ini diunduh. `,
      buat('a', { href: '/syarat#pengembalian', textContent: 'Syarat pengembalian' })) : '';
    if (jaminan) unduh.setAttribute('aria-describedby', jaminan.id);
    unduh.addEventListener('click', async () => {
      unduh.disabled = true;
      kabar.textContent = 'Menyiapkan PDF…';
      const hasil = await fetchPdf(PROJECT, jenis);
      unduh.disabled = false;
      if (!hasil.ok) {
        kabar.textContent = failure(hasil, 'PDF belum bisa diunduh. Coba lagi.');
        return;
      }
      const tautan = buat('a', { href: URL.createObjectURL(hasil.blob), download: berkas });
      tautan.click();
      setTimeout(() => URL.revokeObjectURL(tautan.href), 60_000);
      kabar.textContent = `Diunduh sebagai ${berkas}.`;
      if (jaminan) jaminan.remove();
    });
    return buat('li', {},
      buat('div', {}, buat('strong', { textContent: judul }), buat('span', { className: 'gate-hint', textContent: ket })),
      buat('p', { className: 'pdf-sandi' }, buat('span', { textContent: 'Sandi' }), nilai),
      jaminan,
      buat('div', { className: 'pdf-aksi' }, unduh, salin), kabar);
  }));
  const isi = buat('div', { className: 'pdf-terkunci' },
    buat('p', { textContent: 'Berkasnya terkunci. Ketik sandi di bawah saat aplikasi PDF memintanya, dan simpan sandinya. Setelah token berakhir, sandi itu tidak tampil lagi di sini.' }), daftar);
  if (!kodeTerbuka) {
    isi.append(buat('p', { className: 'gate-hint' }, 'PDF seluruh kode sumber terbuka dengan token Master Plan atau Studio Plan. ',
      buat('a', { href: '/pricing?paket=profesional#paket', textContent: 'Lihat Master Plan' })));
  }
  return buat('section', { className: 'locked-content-section' }, buat('h3', { textContent: 'Unduh sebagai PDF' }), isi);
}

/** Tampilkan konten terkunci yang datang dari server. `unduhan` adalah jawaban daftar PDF. */
function renderLocked(payload, unduhan) {
  const content = payload?.content ?? {};
  contentHost.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'locked-content-head';
  const h2 = document.createElement('h2');
  h2.textContent = 'Detail arsitektur';
  head.append(h2);

  const tier = payload?.tier ?? 'standard';
  if (payload.issued_to || payload.company) {
    const who = document.createElement('p');
    who.className = 'locked-issued';
    const name = payload.company ? `${payload.company} (${payload.issued_to})` : payload.issued_to;
    who.textContent = `Akses untuk: ${name}`;
    head.append(who);
  }
  contentHost.append(head);
  if (unduhan.ok && unduhan.data.pdf.length) contentHost.append(pdfSection(unduhan.data));

  if (content.note) {
    const note = document.createElement('p');
    note.className = 'locked-content-note';
    note.textContent = content.note;
    contentHost.append(note);
  }

  for (const section of content.sections ?? []) {
    const wrap = document.createElement('section');
    wrap.className = 'locked-content-section';
    const h3 = document.createElement('h3');
    h3.textContent = section.heading ?? '';
    wrap.append(h3);
    const p = document.createElement('p');
    p.textContent = section.body ?? '';
    wrap.append(p);
    contentHost.append(wrap);
  }

  // ── AKSES REPO — HANYA UNTUK PEMEGANG TOKEN ────────────────────────────────
  // Kode sumber proyek ini privat. Blok akses dikirim SERVER sebagai bagian
  // dari konten terkunci, jadi isinya tidak pernah ada di HTML maupun JS
  // halaman sebelum token lolos. Ini yang membuat token punya nilai nyata:
  // bukan sekadar membuka tulisan, tapi membuka jalan ke kode.
  //
  // CATATAN PENTING — kenapa TIDAK ada tautan repo di sini:
  // GitHub menolak akses anonim ke repo privat, jadi tautan apa pun akan
  // mendarat di 404 — bahkan untuk pemegang token. Satu-satunya mekanisme
  // yang benar-benar bekerja adalah undangan collaborator: pemegang token
  // mengirim username GitHub-nya, lalu diundang lewat GitHub.
  //
  // Kalau server tidak mengirim `repoAccess`, blok ini tidak ditampilkan
  // sama sekali — tidak ada kotak kosong atau tombol mati.
  if (content.repoAccess) {
    const a = content.repoAccess;
    const repoBox = document.createElement('div');
    repoBox.className = 'locked-repo';

    const h3 = document.createElement('h3');
    h3.textContent = a.heading || 'Akses kode sumber';

    const body = document.createElement('p');
    body.className = 'locked-repo-body';
    body.textContent = a.body || '';

    repoBox.append(h3, body);

    // Tombol hanya dirender kalau server mengirim `mailto` DAN `label`.
    // Fallback `mailto:` tanpa alamat akan membuka klien email pengguna
    // dengan tujuan kosong — pengalaman rusak yang lebih buruk daripada
    // tidak ada tombol sama sekali. Tanpa keduanya, blok tetap informatif
    // lewat `body` yang menjelaskan caranya.
    if (a.label && a.mailto) {
      const btn = document.createElement('a');
      btn.href = a.mailto;
      btn.textContent = a.label;
      repoBox.append(btn);
    }

    if (a.note) {
      const note = document.createElement('p');
      note.className = 'locked-repo-note';
      note.textContent = a.note;
      repoBox.append(note);
    }

    contentHost.append(repoBox);
  }

  const paket = { professional: 'Master Plan', enterprise: 'Studio Plan' }[tier] ?? 'Tracklist Plan';
  addWatermark(contentHost, `Lisensi: ${payload.company || payload.issued_to || 'Dibatasi'}, ${paket}`);

  // Ganti gerbang dengan isi yang baru diterima. Kalau yang membukanya akun,
  // gerbangnya tetap ada untuk PDF.
  const butuhToken = [401, 403].includes(unduhan.status);
  askForPdf(butuhToken);
  gate.hidden = !butuhToken;
  contentHost.hidden = false;

  const foot = document.createElement('div');
  foot.className = 'locked-content-foot';
  const lockBtn = document.createElement('button');
  lockBtn.type = 'button';
  lockBtn.textContent = 'Tutup sesi';
  lockBtn.addEventListener('click', async () => {
    lockBtn.disabled = true;
    const closed = await destroySession();
    lockBtn.disabled = false;
    if (!closed.ok) {
      lockBtn.textContent = 'Belum tertutup. Coba lagi';
      return;
    }
    contentHost.hidden = true;
    contentHost.innerHTML = '';
    askForPdf(false);
    gate.hidden = false;
    askForToken();
    if (gateWidgetId === null) renderGateTurnstile();
    else resetGateTurnstile();
    setStatus('Sesi proyek ditutup.', 'ok');
    input.focus({ preventScroll: true });
  });
  foot.append(lockBtn);
  contentHost.append(foot);
}

/** Token yang menunggu kode verifikasi. Kosong di luar langkah itu. */
let pendingToken = '';

function askForToken() {
  pendingToken = '';
  input.value = codeInput.value = '';
  tokenStep.hidden = false;
  codeStep.hidden = changeToken.hidden = true;
}

function askForCode(token) {
  pendingToken = token;
  codeInput.value = '';
  tokenStep.hidden = true;
  codeStep.hidden = changeToken.hidden = false;
  setStatus('Token diterima. Masukkan kode verifikasi pemilik token.');
  codeInput.focus();
}

/** Jawaban Turnstile hanya sah sekali, jadi setiap percobaan butuh yang baru. */
function resetGateTurnstile() {
  if (gateWidgetId === null || !window.turnstile?.reset) return;
  gateVerified = false;
  setBusy(false);
  window.turnstile.reset(gateWidgetId);
}

const failure = (result, fallback) => result.data?.message
  ?? (result.status === 0 ? 'Tidak bisa menghubungi server. Coba lagi sebentar lagi.' : fallback);

async function openLocked() {
  const result = await fetchLockedContent(PROJECT);
  if (!result.ok) {
    setStatus(failure(result, 'Konten tidak bisa dibuka.'), 'error');
    return false;
  }
  const unduhan = await fetchDownloads(PROJECT);
  askForToken();
  setStatus('');
  renderLocked(result.data, unduhan);
  contentHost.focus({ preventScroll: true });
  contentHost.scrollIntoView({ behavior: canAnimate() ? 'smooth' : 'auto', block: 'start' });
  return true;
}

// ── Kejadian ──────────────────────────────────────────────────────────────────

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) {
    if (!gateVerified) setStatus('Selesaikan verifikasi keamanan dulu.', 'error');
    return;
  }

  const answer = {
    'cf-turnstile-response': gateWidgetId === null ? '' : window.turnstile?.getResponse?.(gateWidgetId) ?? '',
  };

  if (pendingToken) {
    const code = codeInput.value.trim();
    if (!code) {
      setStatus('Isi kode verifikasi dulu.', 'error');
      codeInput.focus();
      return;
    }
    setBusy(true);
    setStatus('Memeriksa kode…');
    const session = await verifySecondStep(pendingToken, PROJECT, code, answer);
    if (!session.ok) {
      setStatus(failure(session, 'Kode tidak dapat digunakan.'), 'error');
      codeInput.select();
    } else if (await openLocked()) trackEvent('token_success', PROJECT);
    setBusy(false);
    resetGateTurnstile();
    return;
  }

  // Alfabet token hanya A sampai Z dan 2 sampai 9, jadi huruf kecil diterima.
  const token = input.value.trim().toUpperCase();
  if (!token) {
    setStatus('Masukkan token akses Anda terlebih dahulu.', 'error');
    input.focus();
    return;
  }
  // Salah ketik ketahuan sebelum permintaan dikirim. Server tetap memeriksa.
  if (!/^VP-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(token)) {
    setStatus('Format token tidak sesuai. Contoh: VP-XXXX-XXXX-XXXX-XXXX.', 'error');
    input.focus();
    return;
  }

  trackEvent('token_attempt', PROJECT);
  setBusy(true);
  setStatus('Memeriksa token…');
  const session = await createSession(token, PROJECT, answer);
  if (session.ok && session.data.perlu_2fa) askForCode(token);
  else if (session.ok && await openLocked()) trackEvent('token_success', PROJECT);
  else {
    if (!session.ok) setStatus(failure(session, 'Token tidak dapat digunakan.'), 'error');
    trackEvent('token_fail', PROJECT);
  }
  setBusy(false);
  resetGateTurnstile();
});

changeToken.addEventListener('click', () => {
  askForToken();
  setStatus('');
  input.focus();
});

$('#requestAccessBtn').addEventListener('click', () => {
  requestSection.hidden = false;
  requestSection.scrollIntoView({ behavior: canAnimate() ? 'smooth' : 'auto', block: 'start' });
  $('#reqCompany').focus({ preventScroll: true });

  // Catat waktu form mulai terlihat. Dipakai backend untuk menilai apakah
  // pengisian terlalu cepat (ciri bot) — lihat backend/src/spam-guard.mjs.
  const startedAt = $('#reqStartedAt');
  if (startedAt) startedAt.value = String(Date.now());

  // Render widget Turnstile saat form pertama dibuka (lazy). Tombol Kirim
  // terkunci sampai verifikasi berhasil. Kalau site key tidak tersedia,
  // slot tetap tersembunyi dan form jalan tanpa Turnstile.
  renderRequestTurnstile();

  // Track: contact sales clicked
  trackEvent('contact_sales', PROJECT);
});

// ── Cloudflare Turnstile ──────────────────────────────────────────────────────
// Dua widget, dua gerbang:
//   1. #gateTurnstile  — form token akses. Tombol "Buka" TERKUNCI sampai
//      verifikasi berhasil. Token ikut dikirim saat membuat sesi; server
//      menolak sesi tanpa verifikasi (lapis kedua — tidak bisa dilewati
//      dengan mematikan JavaScript atau mengirim request langsung).
//   2. #turnstileSlot  — form permintaan akses. Tombol "Kirim permintaan"
//      terkunci sampai verifikasi berhasil.
//
// Site key diambil dari backend (/api/config) — menyalakan/mematikan
// Turnstile cukup lewat service.env, tanpa menyentuh frontend.
// Kalau Turnstile nonaktif, tombol langsung aktif dan form jalan seperti biasa.

let gateWidgetId = null;
let requestWidgetId = null;
let turnstileConfig = null;

/** Ambil konfigurasi Turnstile dari backend (sekali saja). */
async function loadTurnstileConfig() {
  if (turnstileConfig !== null) return turnstileConfig;
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    turnstileConfig = data?.turnstile ?? { enabled: false };
  } catch {
    // Backend tidak terjangkau: anggap Turnstile nonaktif. Form tetap bisa
    // dikirim — server tetap menjalankan penapis lapis lain.
    turnstileConfig = { enabled: false };
  }
  return turnstileConfig;
}

/** Tunggu library Turnstile (dimuat async) siap dipakai. */
function waitForTurnstile(cb, tries = 60) {
  if (window.turnstile?.render) { cb(); return; }
  if (tries <= 0) return;
  setTimeout(() => waitForTurnstile(cb, tries - 1), 250);
}

/** Widget gerbang token: tombol Buka terkunci sampai verifikasi berhasil. */
async function renderGateTurnstile() {
  const slot = $('#gateTurnstile');
  if (!slot || gateWidgetId !== null) return;

  const cfg = await loadTurnstileConfig();
  if (!cfg.enabled || !cfg.site_key) {
    // Turnstile nonaktif — jangan blokir pengunjung.
    gateVerified = true;
    setBusy(false);
    return;
  }

  waitForTurnstile(() => {
    slot.hidden = false;
    try {
      gateWidgetId = window.turnstile.render(slot, {
        sitekey: cfg.site_key,
        theme: document.documentElement.dataset.tema === 'gelap' ? 'dark' : 'light',
        // ── BAHASA & TAMPILAN: SAMA DENGAN HALAMAN AUTH ─────────────────────
        // Widget berbahasa Inggris di halaman berbahasa Indonesia adalah
        // detail yang membuat situs terasa dirakit, bukan dirancang.
        // `appearance: 'always'` membuat widget terlihat sejak awal — pengguna
        // perlu tahu mengapa tombol "Buka" belum bisa diklik.
        language: 'id',
        appearance: 'always',
        action: 'token_gate',
        // Widget sudah menampilkan centang dan tombol ikut aktif. Pesan di
        // bawah form dibiarkan: isinya bisa jadi alasan token ditolak.
        callback: () => {
          gateVerified = true;
          setBusy(false);
        },
        'expired-callback': () => {
          gateVerified = false;
          setBusy(false);
          setStatus('Verifikasi kedaluwarsa. Selesaikan ulang untuk melanjutkan.', 'error');
        },
        'error-callback': () => {
          gateVerified = false;
          setBusy(false);
          setStatus('Verifikasi keamanan bermasalah. Muat ulang halaman.', 'error');
        },
      });
    } catch {
      setStatus('Verifikasi keamanan bermasalah. Muat ulang halaman.', 'error');
    }
  });

  // Kalau library tidak kunjung termuat (adblock/jaringan), beri tahu
  // pengunjung. Tombol tetap terkunci — server memang menolak tanpa
  // verifikasi, jadi membiarkannya terbuka hanya membuang percobaan.
  setTimeout(() => {
    if (gateWidgetId === null && !gateVerified) {
      setStatus('Verifikasi keamanan tidak dapat dimuat. Muat ulang halaman atau matikan pemblokir.', 'error');
    }
  }, 15000);
}

/** Widget form permintaan: tombol Kirim terkunci sampai verifikasi berhasil. */
async function renderRequestTurnstile() {
  const slot = $('#turnstileSlot');
  if (!slot || requestWidgetId !== null) return;

  const cfg = await loadTurnstileConfig();
  if (!cfg.enabled || !cfg.site_key) return; // form jalan tanpa Turnstile

  const button = $('#requestSubmit');
  button.disabled = true; // aktif setelah verifikasi berhasil

  waitForTurnstile(() => {
    slot.hidden = false;
    requestWidgetId = window.turnstile.render(slot, {
      sitekey: cfg.site_key,
      theme: document.documentElement.dataset.tema === 'gelap' ? 'dark' : 'light',
      language: 'id',
      appearance: 'always',
      action: 'lead_form',
      // Kalau token kedaluwarsa (pengunjung lama mengisi), perbarui otomatis
      // supaya tidak perlu muat ulang halaman.
      'refresh-expired': 'auto',
      callback: () => { button.disabled = false; },
      'expired-callback': () => { button.disabled = true; },
      'error-callback': () => { button.disabled = true; },
    });
  });
}

// Widget yang masih terlihat digambar ulang supaya warnanya ikut tema.
document.addEventListener('temaberganti', () => {
  if (gateWidgetId !== null && $('#gateTurnstile')?.offsetParent) {
    window.turnstile.remove(gateWidgetId);
    gateWidgetId = null;
    gateVerified = false;
    setBusy(false);
    renderGateTurnstile();
  }
  if (requestWidgetId !== null && $('#turnstileSlot')?.offsetParent) {
    window.turnstile.remove(requestWidgetId);
    requestWidgetId = null;
    renderRequestTurnstile();
  }
});

// ── Validasi form permintaan ──────────────────────────────────────────────────
// Pesan berbahasa Indonesia yang spesifik, bukan bawaan peramban
// ("Harap isi bidang ini") — form pakai novalidate supaya peramban tidak
// menampilkan balon pesan bawaannya; validasi kita yang berbicara.

/** Aturan validasi per field. Urutan = urutan fokus saat gagal. */

/** Nama orang: minimal 3 huruf, harus ada huruf, tidak boleh angka/simbol. */
function validPersonName(v) {
  const s = v.trim();
  if (s.length < 3) return false;
  if (/\d/.test(s)) return false;                    // nama tidak berisi angka
  if (!/[A-Za-zÀ-ÿ]/.test(s)) return false;          // harus ada huruf
  if (!/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' .-]*$/.test(s)) return false; // hanya huruf, spasi, ' . -
  return true;
}

/** Nama perusahaan: minimal 3 karakter, harus ada huruf, boleh angka & simbol legal. */
function validCompanyName(v) {
  const s = v.trim();
  if (s.length < 3) return false;
  if (!/[A-Za-zÀ-ÿ]/.test(s)) return false;          // harus ada huruf
  if (!/^[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9&' .,()\-]*$/.test(s)) return false;
  return true;
}

const FIELD_RULES = [
  { id: 'reqCompany', errId: 'errCompany', name: 'Perusahaan',
    test: validCompanyName,
    message: 'Masukkan nama perusahaan yang valid (minimal 3 karakter, harus ada huruf).' },
  { id: 'reqName', errId: 'errName', name: 'Nama',
    test: validPersonName,
    message: 'Masukkan nama lengkap Anda (minimal 3 karakter, tanpa angka).' },
  { id: 'reqEmail', errId: 'errEmail', name: 'Email',
    test: (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim()),
    message: 'Masukkan alamat email kerja yang valid, misalnya nama@perusahaan.co.id.' },
  { id: 'reqBudget', errId: 'errBudget', name: 'Kisaran anggaran',
    test: (v) => v !== '', message: 'Pilih kisaran anggaran supaya permintaan bisa ditinjau dengan tepat.' },
  { id: 'reqUrgency', errId: 'errUrgency', name: 'Urgensi',
    test: (v) => v !== '', message: 'Pilih urgensi kebutuhan Anda.' },
  { id: 'reqMessage', errId: 'errMessage', name: 'Keperluan',
    test: (v) => v.trim().length >= 10, message: 'Jelaskan keperluan Anda (minimal 10 karakter).' },
];

/** Tampilkan pesan error di bawah field + tandai field. */
function setFieldError(field, errId, message) {
  const err = document.getElementById(errId);
  const wrap = field.closest('.field');
  if (message) {
    if (err) err.textContent = message;
    wrap?.classList.add('is-invalid');
    field.setAttribute('aria-invalid', 'true');
  } else {
    if (err) err.textContent = '';
    wrap?.classList.remove('is-invalid');
    field.removeAttribute('aria-invalid');
  }
}

/** Bersihkan semua error. */
function clearFieldErrors() {
  for (const rule of FIELD_RULES) {
    const field = document.getElementById(rule.id);
    if (field) setFieldError(field, rule.errId, '');
  }
}

/**
 * Validasi seluruh form. Mengembalikan data form kalau valid, atau null
 * (sekaligus menampilkan error di field pertama yang bermasalah).
 */
function validateRequestForm() {
  clearFieldErrors();
  let firstInvalid = null;

  for (const rule of FIELD_RULES) {
    const field = document.getElementById(rule.id);
    if (!field) continue;
    if (!rule.test(field.value)) {
      setFieldError(field, rule.errId, rule.message);
      if (!firstInvalid) firstInvalid = field;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    firstInvalid.scrollIntoView({ behavior: canAnimate() ? 'smooth' : 'auto', block: 'center' });
    return null;
  }
  return Object.fromEntries(new FormData(requestForm).entries());
}

// Error hilang begitu pengunjung memperbaiki field-nya.
for (const rule of FIELD_RULES) {
  const field = document.getElementById(rule.id);
  if (!field) continue;
  const event = field.tagName === 'SELECT' ? 'change' : 'input';
  field.addEventListener(event, () => {
    if (rule.test(field.value)) setFieldError(field, rule.errId, '');
  });
}

$('#requestCancel').addEventListener('click', () => {
  requestSection.hidden = true;
  requestStatus.textContent = '';
  clearFieldErrors();
});

requestForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  // Validasi dulu — pesan spesifik per field, fokus ke yang pertama salah.
  const data = validateRequestForm();
  if (!data) return;

  const email = String(data.email ?? '').trim();

  // Hitung berapa lama form diisi. Backend memakai angka ini untuk menilai
  // apakah pengisian terlalu cepat (ciri bot). Dikirim sebagai elapsed_ms.
  const startedAt = Number($('#reqStartedAt')?.value ?? 0);
  const elapsedMs = startedAt > 0 ? Date.now() - startedAt : null;

  // Token Turnstile (kalau widget aktif). Dikirim sebagai
  // cf-turnstile-response — nama field yang diharapkan Cloudflare.
  const turnstileToken = (requestWidgetId !== null && window.turnstile?.getResponse)
    ? (window.turnstile.getResponse(requestWidgetId) ?? '')
    : '';

  const button = $('#requestSubmit');
  button.disabled = true;
  button.textContent = 'Mengirim…';
  requestStatus.textContent = '';

  const result = await requestAccess({
    company: data.company ?? '',
    name: data.name ?? '',
    email,
    // Field honeypot: manusia tidak melihatnya, jadi selalu kosong.
    // Bot yang membaca HTML akan mengisinya — backend menolak lead seperti itu.
    website: data.website ?? '',
    elapsed_ms: elapsedMs,
    'cf-turnstile-response': turnstileToken,
    role: data.role ?? '',
    project: PROJECT,
    budget_range: data.budget_range ?? '',
    urgency: data.urgency ?? '',
    message: data.message ?? '',
  });

  button.disabled = false;
  button.textContent = 'Kirim permintaan';

  // Token Turnstile sekali pakai — reset supaya percobaan berikutnya
  // mendapat token baru.
  if (requestWidgetId !== null && window.turnstile?.reset) {
    window.turnstile.reset(requestWidgetId);
  }

  if (result.ok) {
    requestForm.reset();
    requestStatus.textContent = 'Permintaan terkirim. Balasan akan dikirim ke email Anda.';
    requestStatus.className = 'request-status is-ok';
    // Track: lead submitted
    trackEvent('lead_submit', PROJECT);
  } else {
    requestStatus.textContent = result.data?.message ?? 'Gagal mengirim permintaan. Coba lagi.';
    requestStatus.className = 'request-status is-error';
  }
});

// ── Saat halaman dibuka ───────────────────────────────────────────────────────

$('#year').textContent = String(new Date().getFullYear());

// Track: page view
trackEvent('page_view', PROJECT);

// Track: modal open (gate visible)
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting && !entry.target.hidden) {
      trackEvent('modal_open', PROJECT);
      observer.disconnect();
    }
  }
});
observer.observe(gate);

// Coba ambil konten dengan session cookie yang mungkin sudah ada
(async () => {
  const result = await fetchLockedContent(PROJECT);
  if (result.ok) renderLocked(result.data, await fetchDownloads(PROJECT));
  // Kalau tidak ada session, tampilkan gate (default state)

  // Gerbang verifikasi untuk form token: tombol Buka terkunci sampai
  // verifikasi berhasil. Kalau token sudah diterima (sesi aktif), widget
  // tidak perlu dirender.
  if (!gate.hidden) renderGateTurnstile();

})();

// Perangkat membuka lapisan yang sedang dijelaskan. Urutan dan isi teks tetap
// lengkap tanpa skrip ini.
initControls();
const device = $('#caseDevice');
const layers = document.querySelectorAll('.case-layers [data-layer]');
if (device && layers.length) {
  const open = (layer) => { device.dataset.active = layer.dataset.layer; };
  const reading = new IntersectionObserver((entries) => {
    const entry = entries.find((item) => item.isIntersecting);
    if (entry) open(entry.target);
  }, { rootMargin: '-38% 0px -46% 0px' });
  for (const layer of layers) {
    reading.observe(layer);
    layer.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') open(layer); });
  }
}
