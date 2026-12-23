# Cloudflare

| Bagian | Nama | Dipasang dengan |
| --- | --- | --- |
| Situs | Pages `portfolio-victer` | `npm run deploy:aman` |
| Proxy API, avatar dan galeri | Worker `portfolio-victer` (`workers/site.ts`) | `npm run deploy:worker` |
| Penyimpanan | R2 `portfolio-assets` | `backend/src/media.mjs`, `backend/scripts/backup-offsite.mjs` |
| Jalur ke backend | Quick tunnel dari `portfolio-tunnel.service` | `backend/scripts/tunnel.sh` |

Kredensial ada di `~/.portfolio-token/service.env`: `CLOUDFLARE_API_TOKEN` dan
`CLOUDFLARE_ACCOUNT_ID`. Jangan menulis nilainya di dokumen atau perintah.

## Isi bucket

| Folder | Isi | Terbuka lewat situs |
| --- | --- | --- |
| `spotlight/` | Gambar galeri | Ya, `/media/spotlight/` |
| `avatar/` | Foto profil | Hanya lewat `/api/auth/avatar/:berkas` |
| `backups/` | Cadangan database terenkripsi, disimpan 30 hari | Tidak |
| `config/` | Alamat backend | Tidak |

Worker memakai daftar izin. Folder baru tertutup sampai ditambahkan di
`workers/site.ts`. Jangan menyalakan alamat publik `r2.dev` untuk bucket ini.

## Alur permintaan API

Peramban memanggil `/api/...` di alamat situs. `functions/[[path]].js` menyalin
alamat pengunjung dan lokasi dari Cloudflare, lalu meneruskannya ke Worker. Worker
menambahkan `X-Edge-Key` dan meneruskannya ke tunnel. Backend hanya mempercayai
alamat dan lokasi itu kalau kuncinya cocok.

Lihat [panduan rilis](PRODUCTION.md) dan [operasional](OPERASIONAL.md).
