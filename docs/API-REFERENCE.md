# Rujukan API Vivastic

Alamat dasar publik: `https://portfolio-victer.pages.dev/api/...`. Halaman situs
memakai jalur relatif `/api/...` (lihat [klien web](../assets/js/api.js)). Pages
meneruskannya ke Worker, dan Worker ke backend. Jangan memakai alamat tunnel:
alamatnya berganti setiap restart. Di host layanan, alamat lokalnya
`http://127.0.0.1:8788`.

Kirim JSON dengan `Content-Type: application/json`. Token
proyek bukan kunci admin. Header `X-Admin-Key` hanya untuk proses tepercaya
di server, bukan kode frontend. Simpan token, kode verifikasi dan cookie di
luar URL, log dan cuplikan masalah.

## Akun dan akses klien

Daftar ini mengikuti [router utama](../backend/src/routes.mjs),
[rute akun](../backend/src/auth-routes.mjs) dan [rute klien](../backend/src/klien-routes.mjs).
Semua jalur tabel relatif terhadap `/api`. Ketersediaan penyedia tergantung konfigurasi.

| Tujuan | Metode dan jalur |
| --- | --- |
| Daftar, masuk dan faktor kedua | POST `/auth/daftar`, `/auth/masuk`, `/auth/2fa` |
| Lupa sandi | POST `/auth/lupa-sandi`, GET `/auth/reset-sandi/konteks`, POST `/auth/reset-sandi` |
| Google, Microsoft, GitHub dan LinkedIn | GET `/auth/:provider`, kembali ke `/auth/:provider/callback` |
| SSO organisasi | GET `/auth/sso` dan `/auth/sso/callback` |
| Passkey | POST `/auth/passkey/{registrasi,masuk}/{mulai,selesai}` |
| Data akun | GET atau POST `/auth/profil`. GET `/auth/identitas`, `/auth/pembelian`, `/auth/sesi` |
| Cabut sesi | POST `/auth/sesi/cabut` atau `/auth/sesi/cabut-semua` |
| Koleksi pribadi | GET `/klien/ringkasan`, `/klien/proyek`, `/klien/proyek/:slug/metrik`, `/klien/proyek/:slug/berkas?jalur=`, `/klien/proyek/:slug/cari?kata=` |
| Token dan favorit | GET atau POST `/klien/token` dan `/klien/star` |
| Paket dan konteks | GET `/pricing`, `/pembayaran/status`, `/checkout/konteks` |
| Pembayaran | POST `/checkout/2fa` saat diminta, POST `/checkout`, GET `/pesanan/:id` |
| Notifikasi penyedia | POST `/midtrans/webhook`, dari Midtrans ke server |

Hak baca bergantung pada sesi, paket, kuota dan [status akun](OPERASIONAL.md#status-akun).
Kode proyek pada URL hanya menentukan tujuan. Periksa [alur Midtrans](PEMBAYARAN-MIDTRANS.md)
untuk status pembayaran. Permintaan invoice internasional disiapkan di aplikasi
email pengunjung. Tidak ada endpoint untuk menagih Stripe Link atau Bitcoin.

## 1. Health & Readiness

### `GET /api/health`

Proses hidup: HTTP 200 dan `ok: true`. Memuat waktu aktif, penggunaan memori
dan latensi event loop. Tidak membaca database. Batas 120 permintaan per menit per IP.

### `GET /api/ready`

Pemeriksaan database, disk, direktori konten dan konfigurasi. Periksa `ok`
dan setiap elemen `checks`. HTTP 200 jika siap, 503 bila ada pemeriksaan
yang gagal. Hasil disimpan selama 10 detik. Batas 30 permintaan per menit per IP.

## 2. Konfigurasi Publik

### `GET /api/config`

Nilai yang aman dilihat siapa pun (site key Turnstile, daftar proyek).

```json
{
  "ok": true,
  "turnstile": { "enabled": true, "site_key": "0x4AAAAAA..." },
  "projects": [
    { "slug": "mina", "name": "MINA" },
    { "slug": "spareparts", "name": "Spareparts Inventory System" }
  ]
}
```

---

## 3. Token — Validasi & Sesi

### `POST /api/token/validate`

Kirim `{"project":"mina","token":"VP-XXXX-XXXX-XXXX-XXXX"}` sebagai JSON.
Klien web juga bisa mengirim token lewat `X-Project-Token` dan `project` di badan
permintaan. Hasil sukses berisi `ok`, `project`, `tier`, `scopes`, `label`,
`issued_to`, `company` dan `expires_at`. Validasi tidak membuat sesi.

### `POST /api/token/session` dan `POST /api/token/2fa`

Kirim `project` dan `token` ke `/api/token/session`. Sertakan jawaban
`cf-turnstile-response` atau `turnstile_token` bila verifikasi aktif.
Perangkat dapat menyertakan `device_fp`.

Jika `perlu_2fa: true`, HTTP 200 dengan `ok: true`, `project` dan `pesan`
belum berarti sesi aktif. Kirim ulang `project` dan `token` bersama `code`
serta bukti Turnstile baru bila diperlukan ke `/api/token/2fa`.

Sesi berhasil: cookie `portfolio_proyek` (HttpOnly, Secure, SameSite=Lax). Cookie
ini terpisah dari `portfolio_session` milik akun, jadi membuka proyek dengan token
tidak mengeluarkan pengunjung dari akunnya.
Respons JSON memuat `ok`, `project`, `tier`, `scopes` dan `session_expires`
pada tingkat teratas. Waktu sesi berbeda dari kedaluwarsa token.

### `POST /api/token/logout`

Mengakhiri sesi akun dan sesi proyek lalu menghapus cookie-nya. Kirim
`{"lingkup":"proyek"}` untuk menutup sesi proyek saja.

### `GET /api/project/:slug/locked`

Gunakan sesi dengan hak akses yang sesuai atau token proyek di header.
Respons sukses memuat `ok`, `project`, `tier`, `issued_to`, `company` dan
`content`. Kuota pratinjau akun gratis tidak memberi hak atas materi internal.

### `GET /api/project/:slug/unduhan`

Daftar PDF terkunci dan sandinya. Hanya menerima cookie sesi dari
`POST /api/token/session`; sesi akun dan token di header dijawab 401 atau 403.
Setiap isi `pdf` memuat `jenis`, `judul`, `ket`, `sandi` dan `berkas`.
`jaminanSampai` adalah batas jaminan uang kembali yang berakhir kalau PDF kode
diunduh, atau `null` kalau jaminannya tidak berjalan.

### `GET /api/project/:slug/unduhan/:jenis`

Mengirim `application/pdf` yang dikunci AES-256 (revisi 6). `jenis` adalah
`arsitektur` untuk semua token, dan `kode` untuk token Master atau Studio.
Batasnya 10 unduhan per jam untuk setiap token.

## 4. Turnstile

### `POST /api/verify-turnstile`

Verifikasi token Turnstile di sisi server (secret tidak pernah ke browser).

```json
// Request
{ "token": "0.abc..." }

// 200 OK
{ "ok": true, "verified": true, "ray_id": "..." }
```

Batas: **30 permintaan/menit per IP**.

---

## 5. Sales & Analytics

### `POST /api/contact/sales`

Form permintaan akses. Validasi server-side + penapisan 4 lapis.

```json
// Request
{
  "company": "PT Contoh Jaya",
  "name": "Budi Santoso",
  "email": "budi@contoh.co.id",
  "role": "CTO",
  "project": "mina",
  "budget_range": "Rp 10–25 juta",
  "urgency": "1–2 minggu",
  "message": "Butuh sistem serupa...",
  "honeypot": "",      // harus kosong
  "elapsed_ms": 45000  // waktu isi form
}

// 200 OK (selalu sukses — bot tidak belajar dari respons)
{ "ok": true }
```

Batas: **5 permintaan/menit per IP**. Verdict `block` tidak disimpan.

Dengan `"project": "website"` (halaman `/jasa-website`), `company` boleh kosong
dan respons memuat `diskon`, persen yang tercatat untuk permintaan itu. Paket
dan persennya dibaca dari sesi. Isian `paket` atau `diskon` dari peramban
diabaikan.

### `GET /api/layanan/web`

Potongan jasa website. `diskon` hanya berisi paket yang persennya di atas 0.
`saya` bernilai `null` kalau pengunjung belum masuk.

```json
{ "ok": true,
  "diskon": [{ "paket": "profesional", "nama": "Master Plan", "persen": 10 }],
  "saya": { "nama": "Budi", "email": "budi@contoh.co.id", "paket": "profesional", "nama_paket": "Master Plan", "persen": 10 } }
```

### `POST /api/admin/layanan-web`

Mengatur persennya. Perlu sesi admin dan konfirmasi passkey. Setiap nilai harus
bilangan bulat 0 sampai 50. Paket yang tidak dikirim menjadi 0.

```json
{ "diskon": { "standar": 0, "profesional": 10, "enterprise": 20 } }
```

### `POST /api/analytics/track`

Catat event funnel.

```json
{ "event": "page_view", "project": "mina", "metadata": {} }
```

Event yang diterima: `page_view`, `modal_open`, `token_attempt`,
`token_success`, `token_fail`, `contact_sales`, `lead_submit`,
`session_create`, `content_view`.

Batas: **60 permintaan/menit per IP**.

---

## 6. Vitals (Core Web Vitals)

### `POST /api/vitals`

Metrik performa dari pengunjung nyata.

```json
{ "name": "lcp", "value": 1234, "rating": "good", "path": "/home" }
```

Nama metrik: `lcp`, `inp`, `cls`, `ttfb`, `fcp`.
Batas: **60 permintaan/menit per IP**.

---

## 7. Eksperimen A/B

### `GET /api/experiment/:slug?v=<visitor>`

Dapatkan varian untuk pengunjung (deterministik per visitor).

```json
{ "ok": true, "variant": "control" }
```

404 kalau eksperimen tidak berjalan.

### `POST /api/experiment/convert`

Catat konversi.

```json
{ "slug": "hero-test", "variant": "control", "event": "conversion", "visitor": "abc" }
```

---

## 8. Komentar (Review)

### `GET /api/comments?target=/home&resolved=0`

### `POST /api/comments`

```json
{ "target": "/home", "anchor": "hero-title", "body": "Perbesar judul?", "author": "reviewer" }
```

Batas: **10 permintaan/menit per IP**.

---

## 9. CMS (Publik — published saja)

### `GET /api/cms/collections`

### `GET /api/cms/:collection/items?limit=100`

### `GET /api/cms/:collection/items/:slug`

Draft **tidak pernah** terlihat tanpa kunci admin.

---

## 10. SEO / AEO

### `GET /api/seo/sitemap` — `application/xml`

### `GET /api/seo/robots` — `text/plain`

### `GET /api/seo/llms` — `text/plain` (ringkasan publik llms.txt)

### `GET /api/seo/jsonld` — structured data

---

## 11. Admin — Token

Semua butuh `X-Admin-Key`.

### `POST /api/admin/token/issue`

```json
{
  "project": "mina",
  "scopes": ["mina", "spareparts"],
  "tier": "standard",
  "expires_in_days": 30,
  "issued_to": "Budi Santoso",
  "company": "PT Contoh Jaya",
  "max_ips": 3,
  "max_devices": 3,
  "notes": "Pilot project"
}
```

**Token plaintext hanya muncul di respons ini** — tidak bisa dibaca lagi.
Slug proyek yang tidak dikenal ditolak dengan daftar pilihan.

### `POST /api/admin/token/revoke`

```json
{ "id": "tok_abc123", "reason": "Kontrak selesai" }
```

### `POST /api/admin/token/suspend` / `resume`

### `GET /api/admin/tokens?status=&tier=&project=&limit=`

**Filter didukung** — `status` (active/revoked/suspended), `tier`
(standard/enterprise), `project` (slug), `limit` (maks 500).

### `GET /api/admin/token/:id`

### `GET /api/admin/projects`

### `POST /api/admin/cleanup` — bersihkan sesi kedaluwarsa

---

## 12. Admin — Lead & Audit

### `GET /api/admin/leads?status=&limit=`

### `GET /api/admin/audit?limit=&token=&project=`

### `GET /api/admin/analytics/funnel?days=&project=`

### `GET /api/admin/analytics/events?limit=`

### `GET /api/admin/sla?days=`

### `GET /api/admin/export/audit?format=json|csv&limit=`

---

## 13. Admin — CMS

### `POST /api/admin/cms/collection`

```json
{ "slug": "catatan", "title": "Catatan", "fields": [{"name": "judul", "type": "text"}] }
```

### `POST /api/admin/cms/item`

```json
{ "collection": "catatan", "slug": "rilis-1", "data": {"judul": "..."}, "status": "draft" }
```

Setiap simpanan membuat **versi baru** — riwayat tidak pernah hilang.

### `POST /api/admin/cms/status` — draft → review → published → archived

### `POST /api/admin/cms/delete`

### `GET /api/admin/cms/versions/:collection/:slug`

### `POST /api/admin/cms/rollback` — `{ collection, slug, version }`

---

## 14. Admin — Performa

### `GET /api/admin/performance?days=7`

Ringkasan Core Web Vitals: p50/p75/p95 vs anggaran.

### `GET /api/admin/performance/assets`

Audit ukuran aset terhadap anggaran.

---

## 15. Admin — Kolaborasi (Branch)

### `GET /api/admin/branches`

### `GET /api/admin/branch/:name`

### `POST /api/admin/branch/create` — `{ name, base, message }`

### `POST /api/admin/branch/change` — catat perubahan tanpa menyentuh produksi

### `POST /api/admin/branch/merge` — terapkan ke produksi

### `POST /api/admin/branch/discard`

### `POST /api/admin/comment/resolve` — `{ id, resolved }`

---

## 16. Admin — Eksperimen

### `GET /api/admin/experiments`

### `GET /api/admin/experiment/:slug/results` — hasil + uji signifikansi

### `POST /api/admin/experiment` — `{ slug, name, variants, goal, status }`

---

## 17. Admin — Publish

### `GET /api/admin/preflight`

Pemeriksaan sebelum deploy: berkas wajib, anggaran performa, pemindaian
rahasia.

### `POST /api/admin/publish/verify` — `{ url, marker }`

Verifikasi URL publik benar-benar hidup (bukan asumsi).

### `POST /api/admin/release` — catat rilis

### `GET /api/admin/releases?limit=`

---

## Kode Error Umum

| Kode | Arti |
|------|------|
| `admin_key_salah` | Header `X-Admin-Key` salah/kosong |
| `proyek_tidak_valid` | Slug proyek tidak sesuai format |
| `proyek_tidak_dikenal` | Slug valid tapi tidak ada di daftar proyek |
| `token_diperlukan` | Tidak ada token di header/body |
| `token_tidak_valid` | Token tidak cocok dengan hash mana pun |
| `token_dicabut` | Token sudah dicabut |
| `token_kedaluwarsa` | Token lewat masa berlaku |
| `sesi_tidak_valid` | Cookie sesi kedaluwarsa/tidak cocok |
| `turnstile_gagal` | Verifikasi Turnstile tidak lolos |
| `batas_laju` | Terlalu banyak permintaan (429) |

---

## Batas Laju (Rate Limit)

| Endpoint | Batas |
|----------|-------|
| `/api/health` | 120/menit |
| `/api/ready` | 30/menit |
| `/api/token/validate` | 20/menit |
| `/api/token/session` | 10/menit |
| `/api/token/2fa` | 10/menit |
| `/api/auth/lupa-sandi` | 3 per 15 menit |
| `/api/auth/reset-sandi`, `/api/auth/2fa`, `/api/checkout/2fa` | 10 per 15 menit |
| `/api/contact/sales` | 5/menit |
| `/api/analytics/track` | 60/menit |
| `/api/vitals` | 60/menit |
| `/api/comments` | 10/menit |
| `/api/verify-turnstile` | 30/menit |

Melebihi batas → **429** dengan `{ "ok": false, "error": "batas_laju" }`.

---

## Auto-Revoke (Otomatis)

Token dicabut otomatis tanpa campur tangan admin kalau:

| Kondisi | Ambang |
|---------|--------|
| IP berbeda | > 3 IP / 24 jam |
| Permintaan | > 30 / menit |
| Kegagalan beruntun | ≥ 12 |

Pencabutan dicatat di tabel `revocations` dengan `automatic = 1`.
