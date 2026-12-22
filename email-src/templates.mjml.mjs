/**
 * Sumber semua email VIVASTIC.
 *
 *   node scripts/build-email.mjs   mengompilasi ke backend/src/email/html.mjs
 *
 * Setiap email disusun dari blok yang sama. Satu blok menghasilkan MJML dan
 * versi teksnya sekaligus, jadi keduanya tidak bisa berbeda isi. {{variabel}}
 * diisi saat email dikirim (lihat backend/src/email/templates.mjs).
 *
 * Blok harus menjadi anak langsung <mj-column>. MJML tidak mengompilasi isi
 * <mj-table> dan <mj-raw>: tombol yang ditaruh di sana sampai ke pembaca
 * sebagai teks tanpa tautan. build-email.mjs menolak hasil seperti itu.
 */

const KERTAS = '#f3f0e9';
const TINTA = '#211f1a';
const SAMAR = '#5f5b53';
const GARIS = '#cfcabd';
const MERAH = '#a43717';
const SERIF = "'Instrument Serif', Georgia, 'Times New Roman', serif";
const SANS = "'Instrument Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const BANTUAN = 'vivastic.id@gmail.com';

const polos = (html) => html.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '');

const p = (html) => ({ mjml: `<mj-text>${html}</mj-text>`, teks: polos(html) });
const subjudul = (teks) => ({
  mjml: `<mj-text font-family="${SERIF}" font-size="28px" line-height="1.15" letter-spacing="-0.3px" padding="0 0 12px">${teks}</mj-text>`, teks,
});
const kecil = (html) => ({
  mjml: `<mj-text font-size="14px" line-height="1.55" color="${SAMAR}">${html}</mj-text>`, teks: polos(html),
});
const tombol = (label, href) => ({
  mjml: `<mj-button href="${href}">${label}</mj-button>`, teks: `${label}:\n${href}`,
});
const kode = () => ({
  mjml: `<mj-text padding="10px 0 26px" font-family="Menlo, Consolas, 'Courier New', monospace" font-size="38px" line-height="1.2" letter-spacing="8px" color="${TINTA}">{{kode}}</mj-text>`,
  teks: 'Kode: {{kode}}',
});
const rincian = (baris) => ({
  mjml: `<mj-table padding="6px 0 24px" font-size="15px" line-height="1.45" color="${TINTA}">
          ${baris.map(([label, nilai]) => `<tr>
            <td style="padding:11px 16px 11px 0;border-top:1px solid ${GARIS};color:${SAMAR};vertical-align:top;width:38%">${label}</td>
            <td style="padding:11px 0;border-top:1px solid ${GARIS};vertical-align:top;word-break:break-word">${nilai}</td>
          </tr>`).join('\n          ')}
        </mj-table>`,
  teks: baris.map(([label, nilai]) => `${label}: ${polos(nilai)}`).join('\n'),
});

const tombolGaris = (label, href) => ({
  ...tombol(label, href),
  mjml: `<mj-button href="${href}" background-color="${KERTAS}" color="${TINTA}" border="2px solid ${TINTA}" inner-padding="14px 26px">${label}</mj-button>`,
});

/**
 * `poster` menaruh satu gambar selebar email di antara dua bagian teks:
 * { gambar, alt, blok }. `berhenti` menambah tautan pengaturan untuk email promosi.
 */
function email({ subjek, preheader, variabelWajib, sampul = false, blok, poster, alasan, berhenti = '' }) {
  const badan = blok.map((b) => b.mjml).join('\n        ');
  const judul = `<mj-text padding="0 0 18px" font-family="${SERIF}" font-size="38px" line-height="1.08" letter-spacing="-0.6px">{{judul}}</mj-text>`;
  const isi = sampul
    ? `<mj-section padding="34px 24px 0">
      <mj-column width="100%">${judul}</mj-column>
    </mj-section>
    <mj-section padding="6px 24px 0">
      <mj-column width="42%" vertical-align="top">
        <mj-image src="{{situs}}/assets/img/email-{{sampul}}.jpg" alt="Sampul {{paket}}" width="204px" align="left" padding="0 0 24px" fluid-on-mobile="true" />
      </mj-column>
      <mj-column width="58%" vertical-align="top">
        ${badan}
      </mj-column>
    </mj-section>`
    : `<mj-section padding="34px 24px 0">
      <mj-column width="100%">
        ${judul}
        ${badan}
      </mj-column>
    </mj-section>${poster ? `
    <mj-section padding="20px 0 0">
      <mj-column width="100%">
        <mj-image src="{{situs}}/assets/img/${poster.gambar}" alt="${poster.alt}" width="600px" padding="0" fluid-on-mobile="true" />
      </mj-column>
    </mj-section>
    <mj-section padding="40px 24px 0">
      <mj-column width="100%">
        ${poster.blok.map((b) => b.mjml).join('\n        ')}
      </mj-column>
    </mj-section>` : ''}`;

  return {
    subjek,
    variabelWajib,
    mjml: () => `<mjml lang="id">
  <mj-head>
    <mj-title>{{judul}}</mj-title>
    <mj-preview>${preheader}</mj-preview>
    <mj-raw>
      <meta name="color-scheme" content="light">
      <meta name="supported-color-schemes" content="light">
      <meta name="x-apple-disable-message-reformatting">
    </mj-raw>
    <mj-attributes>
      <mj-all font-family="${SANS}" />
      <mj-text color="${TINTA}" font-size="17px" line-height="1.55" padding="0 0 16px" />
      <mj-button background-color="${TINTA}" color="${KERTAS}" font-size="16px" font-weight="600" border-radius="3px" padding="8px 0 26px" inner-padding="16px 28px" align="left" />
    </mj-attributes>
    <mj-style>
      @font-face { font-family: 'Instrument Serif'; src: url('{{situs}}/assets/fonts/instrument-serif-latin-400-normal.woff2') format('woff2'); }
      @font-face { font-family: 'Instrument Sans'; font-weight: 400 700; src: url('{{situs}}/assets/fonts/instrument-sans-latin-wght-normal.woff2') format('woff2'); }
    </mj-style>
    <mj-style inline="inline">
      .isi a { color: ${MERAH}; }
    </mj-style>
  </mj-head>
  <mj-body background-color="${KERTAS}" width="600px" css-class="isi">
    <mj-section padding="30px 24px 0">
      <mj-column width="100%">
        <mj-table padding="0">
          <tr>
            <td style="width:48px;padding:0"><img src="{{situs}}/assets/img/email-mark.png" width="40" height="40" alt="" style="display:block;border:0" /></td>
            <td style="padding:0;font-family:${SANS};font-size:16px;font-weight:700;letter-spacing:0.5px;color:${TINTA}">VIVASTIC</td>
          </tr>
        </mj-table>
      </mj-column>
    </mj-section>
    ${isi}
    <mj-section padding="16px 24px 44px">
      <mj-column width="100%">
        <mj-divider border-width="1px" border-color="${GARIS}" padding="0 0 20px" />
        <mj-text font-size="14px" color="${SAMAR}" padding="0 0 8px">${alasan}${berhenti && ` <a href="${berhenti}">Berhenti menerima email promosi</a>`}</mj-text>
        <mj-text font-size="14px" color="${SAMAR}" padding="0">Butuh bantuan? Tulis ke <a href="mailto:${BANTUAN}">${BANTUAN}</a> atau buka <a href="{{situs}}/docs">panduan akun</a>.</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`,
    teks: () => ['VIVASTIC', '{{judul}}', ...[...blok, ...(poster?.blok ?? [])].map((b) => b.teks), alasan,
      ...(berhenti ? [`Berhenti menerima email promosi:\n${berhenti}`] : []), `Butuh bantuan? Tulis ke ${BANTUAN}.`]
      .join('\n\n'),
  };
}

const NOMOR = '<span style="font-size:13px">{{nomor_pesanan}}</span>';
const BUKAN_ANDA = 'Bukan Anda? Abaikan email ini, lalu ganti sandi akun Anda.';

export const TEMPLATE = {
  reset_sandi: email({
    subjek: 'Ganti sandi akun VIVASTIC Anda',
    preheader: 'Tautan ini berlaku {{berlaku_menit}} menit dan hanya bisa dipakai sekali.',
    variabelWajib: ['tautan', 'berlaku_menit'],
    blok: [
      p('{{sapaan}}'),
      p('Buat sandi baru lewat tombol ini. Tautannya berlaku {{berlaku_menit}} menit dan hanya bisa dipakai sekali.'),
      tombol('Buat sandi baru', '{{tautan}}'),
      kecil('Tombol tidak terbuka? Salin alamat ini ke peramban:<br><span style="word-break:break-all">{{tautan}}</span>'),
      kecil('Tidak meminta ini? Abaikan emailnya. Sandi Anda tidak berubah.'),
    ],
    alasan: 'Email ini dikirim karena ada permintaan ganti sandi untuk akun Anda.',
  }),

  kode_hapus_akun: email({
    subjek: 'Kode konfirmasi penghapusan akun VIVASTIC',
    preheader: 'Kode berlaku {{berlaku_menit}} menit. Abaikan kalau Anda tidak memintanya.',
    variabelWajib: ['kode', 'berlaku_menit', 'sisa_hari'],
    blok: [
      p('{{sapaan}}'),
      p('Masukkan kode ini untuk melanjutkan penghapusan akun. Kode berlaku {{berlaku_menit}} menit.'),
      kode(),
      p('Akun tidak langsung dihapus. Setelah dikonfirmasi, akun dinonaktifkan dan masih bisa dipulihkan selama {{sisa_hari}} hari. Setelah itu seluruh datanya dihapus permanen.'),
      kecil('Jangan bagikan kode ini. Kami tidak pernah memintanya.'),
      kecil(`${BUKAN_ANDA} <a href="{{situs}}/keamanan">Periksa keamanan akun</a>`),
    ],
    alasan: 'Email ini dikirim karena ada permintaan penghapusan dari akun Anda.',
  }),

  kode_batal_hapus: email({
    subjek: 'Kode pembatalan penghapusan akun VIVASTIC',
    preheader: 'Masukkan kode ini untuk memulihkan akun Anda.',
    variabelWajib: ['kode', 'berlaku_menit', 'info_sisa'],
    blok: [
      p('{{sapaan}}'),
      p('Masukkan kode ini untuk membatalkan penghapusan dan memulihkan akun. Kode berlaku {{berlaku_menit}} menit.'),
      kode(),
      kecil('{{info_sisa}}Kalau Anda memang ingin menghapus akun, abaikan email ini.'),
      kecil('Jangan bagikan kode ini. Kami tidak pernah memintanya.'),
    ],
    alasan: 'Email ini dikirim karena ada permintaan pemulihan untuk akun Anda.',
  }),

  selamat_datang: email({
    subjek: 'Selamat datang di VIVASTIC',
    preheader: 'Akun Anda sudah bisa dipakai.',
    variabelWajib: ['email', 'tanggal'],
    blok: [
      p('{{sapaan}}'),
      p('Akun Anda sudah bisa dipakai. Buka Proyek Saya untuk melihat metrik proyek pertama Anda.'),
      tombol('Buka Proyek Saya', '{{situs}}/klien'),
      rincian([['Email akun', '{{email}}'], ['Terdaftar', '{{tanggal}}']]),
      kecil('<a href="{{situs}}/keamanan">Nyalakan verifikasi dua langkah</a> supaya akun tetap aman walau sandinya bocor.'),
    ],
    alasan: 'Email ini dikirim karena alamat Anda dipakai untuk mendaftar.',
  }),

  masuk_perangkat_baru: email({
    subjek: 'Masuk baru ke akun VIVASTIC Anda',
    preheader: '{{perangkat}}, {{lokasi}}',
    variabelWajib: ['perangkat', 'lokasi', 'waktu', 'ip'],
    blok: [
      p('{{sapaan}}'),
      p('Akun Anda baru saja dibuka dari perangkat yang belum pernah dipakai.'),
      rincian([['Waktu', '{{waktu}}'], ['Perangkat', '{{perangkat}}'], ['Lokasi', '{{lokasi}}'], ['Alamat IP', '{{ip}}']]),
      p('Kalau ini Anda, tidak ada yang perlu dilakukan. Kalau bukan, ganti sandi dan cabut sesi itu sekarang.'),
      tombol('Amankan akun', '{{situs}}/keamanan'),
    ],
    alasan: 'Pemberitahuan keamanan selalu dikirim untuk perangkat baru.',
  }),

  struk_pembayaran: email({
    subjek: 'Pembayaran {{paket}} diterima',
    preheader: '{{jumlah}} untuk {{periode}}. Akses Anda sudah aktif.',
    variabelWajib: ['paket', 'periode', 'jumlah', 'status', 'waktu', 'email', 'nomor_pesanan', 'sampul'],
    sampul: true,
    blok: [
      p('{{sapaan}}'),
      p('Pembayaran Anda sudah kami terima dan {{paket}} sudah aktif di akun ini.'),
      tombol('Buka Proyek Saya', '{{situs}}/klien'),
      rincian([
        ['Paket', '{{paket}}, {{periode}}'], ['Total', '{{jumlah}}'], ['Status', '{{status}}'],
        ['Tanggal', '{{waktu}}'], ['Akun', '{{email}}'], ['Pesanan', NOMOR],
      ]),
      kecil('Simpan email ini sebagai bukti pembayaran. <a href="{{situs}}/pesanan?order_id={{nomor_pesanan}}">Lihat pesanan</a>'),
    ],
    alasan: 'Email ini dikirim karena ada pembayaran untuk akun Anda.',
  }),

  akun_dinonaktifkan: email({
    subjek: 'Akun VIVASTIC Anda dinonaktifkan sementara',
    preheader: 'Masih bisa dipulihkan dalam {{sisa_hari}} hari.',
    variabelWajib: ['sisa_hari'],
    blok: [
      p('{{sapaan}}'),
      p('Permintaan penghapusan akun sudah kami terima. Akun dinonaktifkan dan masih bisa dipulihkan selama {{sisa_hari}} hari. Setelah itu seluruh datanya dihapus permanen.'),
      p('Berubah pikiran? Masuk dengan email dan sandi yang sama, lalu ikuti langkah pemulihan.'),
      tombol('Pulihkan akun', '{{situs}}/sign-in'),
    ],
    alasan: 'Email ini dikirim karena penghapusan akun sudah dikonfirmasi.',
  }),

  kode_masuk: email({
    subjek: 'Kode masuk VIVASTIC',
    preheader: 'Kode berlaku {{berlaku_menit}} menit.',
    variabelWajib: ['kode', 'berlaku_menit', 'info_lokasi'],
    blok: [
      p('{{sapaan}}'),
      p('Masukkan kode ini untuk menyelesaikan proses masuk. Kode berlaku {{berlaku_menit}} menit.'),
      kode(),
      kecil('{{info_lokasi}}Jangan bagikan kode ini. Kami tidak pernah memintanya.'),
      kecil(BUKAN_ANDA),
    ],
    alasan: 'Email ini dikirim karena ada percobaan masuk ke akun Anda.',
  }),

  langganan_akan_berakhir: email({
    subjek: '{{paket}} Anda berakhir dalam {{sisa_hari}} hari',
    preheader: 'Akses berakhir {{tanggal_berakhir}}. Tidak ada penagihan otomatis.',
    variabelWajib: ['paket', 'sisa_hari', 'tanggal_berakhir', 'jumlah', 'tautan_perpanjang', 'sampul'],
    sampul: true,
    blok: [
      p('{{sapaan}}'),
      p('Akses {{paket}} Anda berakhir dalam {{sisa_hari}} hari. Kalau diperpanjang sekarang, masa barunya disambung dari tanggal berakhir.'),
      tombol('Perpanjang akses', '{{tautan_perpanjang}}'),
      rincian([['Berakhir', '{{tanggal_berakhir}}'], ['Perpanjangan', '{{jumlah}}']]),
      kecil('Tidak ingin memperpanjang? Tidak perlu melakukan apa pun. Kami tidak menagih otomatis.'),
    ],
    alasan: 'Email ini dikirim sekali sebelum langganan Anda berakhir.',
  }),

  langganan_berakhir: email({
    subjek: '{{paket}} Anda sudah berakhir',
    preheader: 'Akun dan riwayat Anda tetap tersimpan.',
    variabelWajib: ['paket', 'tanggal_berakhir', 'tautan_perpanjang', 'sampul'],
    sampul: true,
    blok: [
      p('{{sapaan}}'),
      p('Akses {{paket}} Anda berakhir pada {{tanggal_berakhir}}. Akun dan riwayat Anda tetap tersimpan, dan paketnya bisa diaktifkan lagi kapan saja.'),
      tombol('Aktifkan lagi', '{{tautan_perpanjang}}'),
    ],
    alasan: 'Email ini dikirim karena langganan Anda sudah berakhir.',
  }),

  langganan_diperpanjang: email({
    subjek: '{{paket}} Anda aktif sampai {{tanggal_berakhir}}',
    preheader: 'Akses Anda berlanjut tanpa jeda.',
    variabelWajib: ['paket', 'tanggal_berakhir', 'nomor_pesanan', 'sampul'],
    sampul: true,
    blok: [
      p('{{sapaan}}'),
      p('Perpanjangan Anda sudah kami terima. Token dan pengaturan yang ada tetap berlaku.'),
      rincian([['Paket', '{{paket}}'], ['Aktif sampai', '{{tanggal_berakhir}}'], ['Pesanan', NOMOR]]),
      tombol('Lihat pesanan', '{{situs}}/pesanan?order_id={{nomor_pesanan}}'),
    ],
    alasan: 'Email ini dikirim karena langganan Anda diperpanjang.',
  }),

  pembayaran_gagal: email({
    subjek: 'Pembayaran {{paket}} gagal',
    preheader: 'Pesanan ini belum dibayar. Anda bisa mencoba lagi.',
    variabelWajib: ['paket', 'jumlah', 'alasan', 'tautan_bayar'],
    blok: [
      p('{{sapaan}}'),
      p('Pembayaran {{paket}} belum berhasil. Coba lagi dengan metode lain. Akses yang masih berjalan tidak terpengaruh.'),
      rincian([['Jumlah', '{{jumlah}}'], ['Alasan', '{{alasan}}']]),
      tombol('Bayar lagi', '{{tautan_bayar}}'),
      kecil('Saldo sudah terpotong? Kirim bukti pembayaran ke alamat bantuan di bawah sebelum mencoba lagi.'),
    ],
    alasan: 'Email ini dikirim karena ada pembayaran yang belum berhasil.',
  }),

  salam_akhir_tahun: email({
    subjek: 'Selamat berlibur dari VIVASTIC',
    preheader: 'Terima kasih sudah mampir tahun ini.',
    variabelWajib: [],
    blok: [
      p('{{sapaan}}'),
      p('Terima kasih sudah mampir ke VIVASTIC tahun ini. Semoga liburan Anda tenang, dan pekerjaan yang menunggu di bulan Januari terasa lebih ringan.'),
      p('Salam hangat,<br>Kael Anderson'),
    ],
    poster: {
      gambar: 'email-akhir-tahun.jpg',
      alt: 'Pohon dari tumpukan piringan hitam dengan monogram VIVASTIC di puncaknya. Sampul MINA, Spareparts, WhatsApp dan AURA bersandar di kakinya sebagai kado.',
      blok: [
        subjudul('Ada pekerjaan yang ingin dirapikan tahun depan?'),
        p('Ceritakan proses yang paling menyita waktu tim Anda. Saya tinjau kebutuhannya dulu, lalu kirim penawaran.'),
        tombolGaris('Ceritakan kebutuhan Anda', '{{situs}}/home#89fk39'),
      ],
    },
    alasan: 'Anda menerima email ini karena mengizinkan email promosi di pengaturan akun.',
    berhenti: '{{situs}}/keamanan#panelNotif',
  }),

  token_akan_kedaluwarsa: email({
    subjek: 'Token akses Anda kedaluwarsa dalam {{sisa_hari}} hari',
    preheader: 'Token {{label_token}} berakhir {{tanggal_kedaluwarsa}}.',
    variabelWajib: ['label_token', 'sisa_hari', 'tanggal_kedaluwarsa'],
    blok: [
      p('{{sapaan}}'),
      p('Token {{label_token}} berhenti bekerja dalam {{sisa_hari}} hari, pada {{tanggal_kedaluwarsa}}. Minta token baru sebelum tanggal itu kalau masih dibutuhkan.'),
      tombol('Buka Proyek Saya', '{{situs}}/klien'),
    ],
    alasan: 'Email ini dikirim karena ada token yang hampir kedaluwarsa.',
  }),
};
