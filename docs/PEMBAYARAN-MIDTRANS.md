# Setup Pembayaran — Midtrans

## Vivastic Sessions

Harga rupiah selalu berasal dari `/api/pricing`. Nama di katalog dipetakan ke nama
akun, pesanan dan tagihan berikut. ID paket tidak berubah.

| Katalog | Akun / ID | Jalur |
| --- | --- | --- |
| Sleeve Plan | Free / `gratis` | Studi kasus publik dan pendaftaran gratis |
| Tracklist Plan | Standar / `standar` | Midtrans, bulanan atau tahunan |
| Master Plan | Profesional / `profesional` | Midtrans, bulanan atau tahunan |
| Studio Plan | Enterprise / `enterprise` | Penawaran tertulis, lisensi, SLA dan satu demo web bermerek |

Di halaman harga, nilai tahunan adalah total tagihan untuk dua belas bulan.
Sebelum mengarahkan pengunjung ke Snap, periksa kecocokan paket, periode
dan jumlah dengan ringkasan yang dikonfirmasi. Pesanan yang sudah lunas
dibuka di halaman pesanan. Pengujian lokal memakai respons simulasi.

Studio Plan dibayar lewat penawaran dari panel admin, halaman **Studio Plan**. Klien
membuka tautan di emailnya, menyetujui, lalu membayar di Midtrans. Untuk transfer bank,
tekan **Tandai lunas** setelah uangnya masuk. Harga per repositori dan nomor WhatsApp
disimpan di database, bukan di repo ini. Dana transfer dikembalikan lewat tombol
**Kembalikan dana**, sedangkan pesanan Midtrans dikembalikan dari dashboard Midtrans.

Formulir `/pricing#international` hanya merangkai permintaan invoice di browser.
Klien meninjau lalu mengirimkannya sendiri melalui email. Stripe Link dan
Bitcoin adalah preferensi untuk dibicarakan, bukan kanal pembayaran aktif.
Draf tidak membuat pesanan, mengaktifkan akses, atau meminta rincian kartu
atau dompet. Konfirmasikan mata uang, biaya dan metode yang tersedia secara tertulis.

## Yang Perlu Anda Lakukan

### 1. Daftar Midtrans

```
https://dashboard.midtrans.com/register
```

Butuh: KTP, NPWP (kalau ada), rekening bank atas nama sendiri/bisnis.

### 2. Ambil Dua Kredensial

Buka **Settings → Access Keys**:

```
MIDTRANS_SERVER_KEY  → mulai "SB-Mid-server-" (sandbox)
                        atau "Mid-server-" (production)
MIDTRANS_CLIENT_KEY  → pasangannya, untuk halaman checkout
```

**ServerKey itu penting.** Ia dipakai dua hal: memanggil API, DAN
memverifikasi tanda tangan webhook. Kalau bocor, orang bisa memalsukan
pembayaran.

### 3. Isi ke `service.env`

Berkas: `~/.portfolio-token/service.env`

```
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxxxxxxxxxx
MIDTRANS_CLIENT_KEY=SB-Mid-client-xxxxxxxxxxxx
MIDTRANS_PRODUCTION=false

CHECKOUT_SUKSES_URL=https://portfolio-victer.pages.dev/pesanan
CHECKOUT_BATAL_URL=https://portfolio-victer.pages.dev/pricing
```

### 4. Daftarkan Webhook di Dashboard Midtrans

**Settings → Payment → Payment Notification URL**

> **Catatan menu:** dokumentasi lama Midtrans menyebut *Settings → Configuration*.
> Dashboard sekarang tidak punya menu "Configuration" — yang ada adalah
> **Settings → Payment**. Kalau mencari "Configuration" di sidebar, tidak akan
> ketemu; menunya bernama **Payment** (item di bawah *Email Notification*).

```
URL: https://portfolio-victer.pages.dev/api/midtrans/webhook
```

Isi di kolom **Payment Notification URL**, lalu klik **Update**.
Tidak perlu mengisi kolom lain (Recurring / Finish Redirect / Unfinish / Error).

**Syarat URL notifikasi (dari Midtrans):**

- Protokol `https://` — bukan `http://`
- Bukan alamat IP mentah
- Port standar (443) — jangan port tidak biasa seperti `:20070`
- Tidak di belakang VPN, tidak butuh password, tidak ter-redirect

Endpoint kita memenuhi semuanya. Cara memastikan sendiri:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  -H 'content-type: application/json' -d '{}' \
  https://portfolio-victer.pages.dev/api/midtrans/webhook
# Harus 401 (endpoint hidup, tanda tangan ditolak) — BUKAN 404.
```

**404 artinya URL-nya salah.** Endpoint yang benar adalah
`/api/midtrans/webhook`, bukan `/api/checkout/midtrans-webhook`.

### 5. Restart Backend

```bash
sudo systemctl restart portfolio-token.service
```

### 6. Verifikasi

```bash
curl -s http://127.0.0.1:8788/api/pembayaran/status | python3 -m json.tool
```

Yang diharapkan: `"aktif": true`.

---

## Cara Kerjanya

```
1. Pembeli klik "Mulai dari sini" di halaman harga
2. → POST /api/checkout
   Server buat Invoice di Midtrans
   (nominal dari backend/src/pricing.mjs — satu sumber)
3. → Pembeli diarahkan ke halaman Midtrans
   (QRIS / VA / GoPay / OVO / DANA / kartu)
4. → Bayar
5. → Midtrans kirim webhook ke /api/midtrans/webhook
6. → Server verifikasi token + jumlah
7. → Terbitkan token akses otomatis
8. → Token dikirim ke email pembeli
```

---

## Harga yang Dikirim ke Midtrans

Angka diambil dari `backend/src/pricing.mjs` — sumber yang **sama** dengan
yang ditampilkan di halaman harga.

| Paket | Periode | Dibayar sekarang | Per bulan | Harga normal |
|---|---|---|---|---|
| Standar | Bulanan | Rp 39.000 | Rp 39.000 | Rp 63.200 |
| Standar | Tahunan | Rp 438.000 | Rp 36.500 | Rp 711.000 |
| Profesional | Bulanan | Rp 99.000 | Rp 99.000 | Rp 200.000 |
| Profesional | Tahunan | Rp 1.110.000 | Rp 92.500 | Rp 2.250.000 |

Harga perkenalan berlaku sejak 2026-12-23. Untuk kembali ke harga normal, hapus
baris `perkenalan` di kedua paket pada `backend/src/pricing.mjs`.

**IDR itu zero-decimal.** Rp 200.000 dikirim sebagai `200000`, bukan
`20000000`. Salah satu nol saja berarti 10x salah tagih.

---

## Keamanan: Tanda Tangan Terikat Isi Transaksi

Midtrans menandatangani setiap webhook dengan:

```
sha512(order_id + status_code + gross_amount + ServerKey)
```

**Ini lebih kuat daripada token statis.** Tanda tangannya terikat pada ISI
transaksi, jadi webhook palsu untuk transaksi BERBEDA tidak bisa dibuat
walaupun penyerang tahu satu signature yang valid. Ia harus tahu ServerKey —
yang tidak pernah keluar dari server.

Sudah diuji: mengubah `order_id` atau `gross_amount` di webhook membuat
tanda tangannya tidak cocok.

### Lapisan tambahan yang tetap ada

**1. Idempotensi** — kunci unik `{order_id}:{status}:{transaction_id}`.
Midtrans mengirim webhook berkali-kali untuk satu transaksi
(pending → settlement), masing-masing membawa informasi berbeda.

**2. Verifikasi jumlah** — `gross_amount` di webhook harus cocok dengan yang
tercatat. Kalau beda, token TIDAK diterbitkan. Ini menangkap kesalahan
KONFIGURASI (nominal yang dikirim berbeda dari yang tercatat).

**3. `capture` belum tentu lunas** — untuk kartu kredit, `capture` berarti
otorisasi berhasil tapi dana belum cair. Token hanya diterbitkan kalau
`fraud_status` = `accept`. Kalau nanti di-deny, pembeli sudah dapat akses
padahal tidak membayar.

## Format Webhook Midtrans

Midtrans mengirim objek transaksi langsung sebagai teratas (bukan dibungkus
`{id, type, data}` seperti Stripe):

```json
{
  "order_id": "pay_xxx",
  "transaction_status": "settlement",
  "status_code": "200",
  "gross_amount": "200000.00",
  "fraud_status": "accept",
  "transaction_id": "trx_xxx",
  "signature_key": "..."
}
```

| `transaction_status` | Aksi |
|---|---|
| `settlement` | Terbitkan token |
| `capture` + fraud `accept` | Terbitkan token |
| `capture` + fraud lain | Tunggu — belum lunas |
| `pending` | Dicatat saja |
| `expire` | Tandai kedaluwarsa |
| `deny` / `cancel` | Tandai gagal |
| `refund` | Tandai dikembalikan |

## Masa Berlaku Token

```
Bulanan : 35 hari  (30 + 5 hari tenggang)
Tahunan : 370 hari (365 + 5)
```

**Kenapa ada tenggang 5 hari:** supaya pembeli tidak langsung kehilangan akses
kalau perpanjangan telat sehari. Perpanjangan otomatis belum dibangun — untuk
sekarang, pembeli membayar lagi dan token baru diterbitkan.

---

## Endpoint

```
GET  /api/checkout/konteks    Siapa yang masuk & apakah perlu step-up 2FA
POST /api/checkout/2fa        Step-up: verifikasi kode, buka jendela sudo
POST /api/checkout            Mulai pembayaran (WAJIB sesi + email akun + sudo)
GET  /api/pesanan/:id         Cek status pembayaran (menyertakan url_pembayaran
                              saat masih pending, untuk tombol "lanjutkan")
POST /api/midtrans/webhook    Terima webhook dari Midtrans
GET  /api/pembayaran/status   Apakah pembayaran sudah aktif?
```

── CATATAN HOST MIDTRANS ────────────────────────────────────────────────────

Snap dan API v2 memakai HOST BERBEDA, dan tertukar berarti 404 HTML (bukan
JSON) sehingga pemeriksaan status selalu gagal:

```
Snap    (buat transaksi)   app.midtrans.com        / app.sandbox.midtrans.com
API v2  (status, cancel)   api.midtrans.com        / api.sandbox.midtrans.com
```

── CATATAN IDEMPOTENSI ──────────────────────────────────────────────────────

Kunci idempotensi dari browser menjadi `order_id` Midtrans DAN
`payments.idempotency_key` (UNIK). Percobaan ulang dengan kunci yang sama
mengembalikan `payment_url` yang TERSIMPAN — bukan membuat transaksi Snap
baru. Ini perlu karena API status v2 tidak mengenal transaksi Snap yang belum
dibuka pembeli ("Transaction doesn't exist"), jadi URL-nya tidak bisa diambil
kembali dari Midtrans.

---

## Berkas Terkait

```
backend/src/midtrans.mjs     Klien API Midtrans (Snap + API v2, terjemahan error)
assets/js/pricing.js         Tombol paket → dialog email → POST /api/checkout
assets/js/pesanan.js         Halaman /pesanan — baca status dari /api/pesanan/:id
pesanan.html                 Halaman status setelah pembayaran
backend/src/checkout.mjs   Logika bisnis (harga, token, idempotensi)
backend/src/config.mjs     Konfigurasi + validasi
backend/src/db.mjs         Tabel payments + payment_events
backend/src/routes.mjs     4 rute di atas
```

**Pemisahan tanggung jawab:** `midtrans.mjs` tidak tahu apa itu "paket
Profesional", dan `checkout.mjs` tidak tahu cara memanggil API Midtrans. Kalau
penyedia diganti lagi, hanya `midtrans.mjs` yang berubah.

---

## Alur checkout (sudah jalan)

```
/pricing                Tombol paket → dialog (assets/js/pricing.js)
   ↓ GET  /api/checkout/konteks   siapa yang masuk? perlu 2FA?
   │
   ├─ belum masuk  → /sign-in?lanjut=/pricing?paket=…  (pembelian TIDAK anonim)
   ├─ perlu 2FA    → POST /api/checkout/2fa  (step-up, buka jendela sudo 30 menit)
   └─ siap         → POST /api/checkout
   ↓ server membuat transaksi Snap → { url }
halaman pembayaran Midtrans
   ↓ selesai
/pesanan                Midtrans mengembalikan ke CHECKOUT_SUKSES_URL;
                        halaman membaca status dari GET /api/pesanan/:id
```

### Gerbang korporat di /api/checkout

Tiga pemeriksaan, berurutan, SEMUA di server (klien tidak dipercaya):

| # | Aturan | Jawaban kalau gagal |
|---|---|---|
| 1 | Wajib sesi | `401 belum_masuk` + `saran: masuk` |
| 2 | Email harus akun yang sedang masuk | `403 email_tidak_cocok` + `email_sesi` |
| 3 | Kalau 2FA aktif, sesi harus sudah step-up | `403 perlu_2fa` + `saran: verifikasi_2fa` |

Email & nama diambil dari AKUN, bukan dari body permintaan — body bisa berisi
apa saja. Tanpa aturan (2), pengguna yang masuk sebagai a@perusahaan.com bisa
memulai pembayaran atas nama b@perusahaan.com hanya dengan mengetik emailnya,
dan token aksesnya terbit untuk b.

### Step-up 2FA (pola GitHub sudo mode)

Kolom `sessions.sudo_until` menyimpan batas waktu sampai kapan SESI ini boleh
melakukan aksi sensitif tanpa memasukkan kode lagi. Jendelanya 30 menit
(`SUDO_MS` di `sessions.mjs`).

- **Login yang baru melewati 2FA** langsung membuka jendela sudo — pengguna
  tidak diminta kode dua kali berturut-turut.
- **Sesi token biasa** (atau sesi lama) mulai dengan `sudo_until = 0`; aksi
  sensitif akan meminta kode lebih dulu.
- **Sudo melekat pada SESI, bukan token.** Membuka sudo di laptop tidak
  membuka sudo di ponsel — kalau disimpan di token, satu verifikasi akan
  membuka semua perangkat sekaligus.
- **Endpoint step-up tidak memakai Turnstile.** Ia hanya bisa dipanggil dengan
  cookie sesi sah, dan `verifikasi2fa` sudah membatasi 5 percobaan gagal →
  identitas diblokir sementara. Dialog pembayaran tidak merender widget
  Turnstile, jadi memaksanya berarti step-up SELALU gagal (`token_kosong`) dan
  pembeli ber-2FA tidak akan pernah bisa membayar.

Kunci idempotensi dibuat sekali saat dialog dibuka dan dipakai ulang untuk
setiap percobaan ulang — order_id Midtrans yang sama tidak menghasilkan
transaksi kedua.

---

## Verifikasi 2FA untuk tindakan sensitif

Kalau akun memakai 2FA, DUA tindakan berikut butuh kode authenticator —
tautan/kode email saja TIDAK cukup:

| Tindakan | Endpoint | Tanpa kode 2FA |
|---|---|---|
| Lupa sandi | `POST /api/auth/reset-sandi` | `403 perlu_2fa` |
| Hapus akun | `POST /api/auth/akun/hapus-mulai` **dan** `/akun/hapus` | `403 perlu_2fa` |

**Alasan:** tautan email adalah bukti pertama; kode authenticator adalah bukti
kedua. Tanpa keduanya, siapa pun yang menguasai kotak masuk (email diteruskan,
perangkat dipinjam, inbox diretas) bisa memakai "lupa sandi" untuk mengambil
alih akun — faktor kedua tidak pernah diminta di jalur yang paling sering
dipakai penyerang. Pola yang sama dipakai Microsoft (SSPR) dan GitHub
(sudo mode).

### Urutan yang tidak boleh dibalik — reset sandi

```
1. Token reset diperiksa   (ambilTokenReset — TIDAK mengubah apa pun)
2. Kode 2FA diperiksa      (kalau akun memakainya)
3. BARU sandi diganti      (pakaiTokenReset)
```

Kalau kode diperiksa setelah sandi berubah, penyerang bisa mengganti sandi lalu
meninggalkan halaman — akun tetap terkunci bagi pemiliknya walaupun 2FA-nya
menolak.

### Halaman yang menyesuaikan diri

`GET /api/auth/reset-sandi/konteks?token=…` memberi tahu halaman reset apakah
akun memakai 2FA — kolom kode muncul sejak awal, bukan sebagai penolakan di
akhir. Email dikembalikan **disamarkan** (`b***i@perusahaan.com`): cukup untuk
dikenali pemiliknya, tidak cukup untuk membocorkan alamatnya ke orang yang
melihat layar.

Akun **tanpa** 2FA tidak melihat perubahan apa pun di kedua alur.

---

## Pencocokan, Pengembalian, dan Perpanjangan

**Webhook yang hilang.** `cocokkanPesanan()` berjalan 30 detik setelah backend mulai
dan setiap 10 menit. Setiap pesanan `pending` ditanyakan ke Midtrans. Pesanan
yang sudah dibayar langsung diaktifkan. Pesanan menjadi `kedaluwarsa` hanya kalau
batas 24 jam lewat dan Midtrans tidak mengenal transaksinya. Pembayaran yang datang
sesudah itu tetap diproses.

**Pengembalian dana.** Sebelum menyetujui, buka Pembayaran di panel admin. Kalau di
bawah statusnya tertulis PDF kode sudah diunduh, jaminan 7 hari pesanan itu sudah
berakhir. Pengembaliannya dilakukan di dashboard Midtrans. Status `refund` atau
`chargeback` mencabut token pembelian, mengakhiri langganan, dan mencabut token
yang dibuat dari kuotanya. Kalau pembayaran itu memperpanjang langganan yang masih
berjalan, langganan sebelumnya hidup lagi. Pengembalian sebagian tidak mengubah
akses.

**Ganti paket.** Paket yang lebih tinggi berlaku saat pembayaran diterima. Sisa masa
paket lama diubah menjadi masa paket baru menurut perbandingan `hargaNormal`.
Pembelian paket yang lebih rendah ditolak selama paket yang lebih tinggi berjalan.

**Pengingat.** `pengingat-langganan.mjs` mengirim satu email dalam tujuh hari
terakhir. Tombol perpanjangan terbuka 14 hari sebelum masa berakhir. Tidak ada
penagihan otomatis.

---

## Yang Belum Dibangun

| Item | Keadaan sekarang |
|---|---|
| Penagihan otomatis | Pembeli memperpanjang sendiri dari email pengingat |
| Refund lewat API | Dilakukan di dashboard Midtrans, aksesnya dicabut otomatis |

---

## Pengujian

```bash
node --test backend/test/p0-payment.test.mjs backend/test/pesanan-dan-langganan.test.mjs
```

Mencakup tanda tangan palsu, kiriman ulang bersamaan, jumlah tidak cocok, pesanan
yang webhook-nya hilang, kedaluwarsa, pengembalian dana, dan ganti paket.

Yang paling penting: **jumlah tidak cocok → token tidak diterbitkan**.
