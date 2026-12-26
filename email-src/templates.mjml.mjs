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

const KERTAS = '#eceff1';
const TINTA = '#14181b';
const SAMAR = '#566067';
const GARIS = '#c9d0d4';
const MERAH = '#b93208';
const JUDUL = "'Bricolage Grotesque', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SANS = "'Instrument Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";
/** Warna kepala email keamanan. `dasar` sama dengan PALETTE di scripts/render/tiles.py. */
const MUKA = {
  kode: { dasar: '#1d3f9f', tinta: '#f9fafb' },
  masuk: { dasar: '#a8371a', tinta: '#f9fafb' },
  hapus: { dasar: '#1f4a3c', tinta: '#f9fafb' },
  pulih: { dasar: '#e0a02c', tinta: '#14181b' },
};
const BANTUAN = 'vivastic.id@gmail.com';

/** Versi teks. Tautan di dalam kalimat ditulis bersama alamatnya. */
const polos = (html) => html.replace(/<br\s*\/?>/g, '\n')
  .replace(/<a href="(?:mailto:)?([^"]+)">([^<]*)<\/a>/g, (_, alamat, label) => (alamat === label ? label : `${label} (${alamat})`))
  .replace(/<[^>]+>/g, '');

const p = (html) => ({ mjml: `<mj-text>${html}</mj-text>`, teks: polos(html) });
const subjudul = (teks) => ({
  mjml: `<mj-text font-family="${JUDUL}" font-weight="600" font-size="23px" line-height="1.2" letter-spacing="-0.6px" padding="0 0 12px">${teks}</mj-text>`, teks,
});
const kecil = (html) => ({
  mjml: `<mj-text font-size="14px" line-height="1.55" color="${SAMAR}">${html}</mj-text>`, teks: polos(html),
});
const tombol = (label, href) => ({
  mjml: `<mj-button href="${href}">${label}</mj-button>`, teks: `${label}:\n${href}`,
});
/**
 * Email tidak bisa menjalankan tombol salin. Yang bisa dilakukan: angkanya
 * berdiri sendiri tanpa spasi, jadi satu tekan lama memilih seluruh kode dan
 * aplikasi email bisa mengenalinya untuk menawarkan salin.
 */
const kode = (tinta) => ({
  mjml: `<mj-text padding="6px 0 10px" font-size="64px" font-weight="700" line-height="1.05" letter-spacing="1px" color="${tinta}">{{kode}}</mj-text>`,
  teks: 'Kode verifikasi: {{kode}}\nBerlaku {{berlaku_menit}} menit.',
});
/** Judul pendek tebal dengan penjelasannya. */
const bagian = (judul, html) => p(`<strong>${judul}</strong><br>${html}`);
const rincian = (baris) => ({
  mjml: `<mj-table padding="6px 0 24px" font-size="15px" line-height="1.45" color="${TINTA}">
          ${baris.map(([label, nilai]) => `<tr>
            <td style="padding:11px 16px 11px 0;border-top:1px solid ${GARIS};color:${SAMAR};vertical-align:top;width:38%">${label}</td>
            <td style="padding:11px 0;border-top:1px solid ${GARIS};vertical-align:top;word-break:break-word;font-weight:600">${nilai}</td>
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
 * `muka` memberi email keamanan kepala berwarna: judul dan kode dulu, lalu pita
 * ubin bergerak sebagai penutupnya. `berkode` menaruh kode di sana.
 */
function email({ subjek, preheader, variabelWajib, sampul = false, muka = '', berkode = false, blok, poster, alasan, berhenti = '' }) {
  const badan = blok.map((b) => b.mjml).join('\n        ');
  const judul = `<mj-text padding="0 0 18px" font-family="${JUDUL}" font-weight="600" font-size="31px" line-height="1.1" letter-spacing="-1px">{{judul}}</mj-text>`;
  const ruang = MUKA[muka];
  const angka = berkode && kode(ruang.tinta);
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
        ${ruang ? '' : judul}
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
      <meta name="format-detection" content="telephone=no">
    </mj-raw>
    <mj-attributes>
      <mj-all font-family="${SANS}" />
      <mj-text color="${TINTA}" font-size="17px" line-height="1.55" padding="0 0 16px" />
      <mj-button background-color="${TINTA}" color="${KERTAS}" font-size="16px" font-weight="600" border-radius="3px" padding="8px 0 26px" inner-padding="16px 28px" align="left" />
    </mj-attributes>
    <mj-style>
      @font-face { font-family: 'Bricolage Grotesque'; font-weight: 600; src: url('{{situs}}/assets/fonts/bricolage-grotesque-latin-600-normal.woff2') format('woff2'); }
      @font-face { font-family: 'Instrument Sans'; font-weight: 400 700; src: url('{{situs}}/assets/fonts/instrument-sans-latin-wght-normal.woff2') format('woff2'); }
    </mj-style>
    <mj-style inline="inline">
      .isi a { color: ${MERAH}; }
    </mj-style>
  </mj-head>
  <mj-body background-color="${KERTAS}" width="600px" css-class="isi">
    <mj-section padding="30px 24px 0"${ruang ? ` background-color="${ruang.dasar}"` : ''}>
      <mj-column width="100%">
        <mj-table padding="0">
          <tr>
            <td style="width:48px;padding:0"><img src="{{situs}}/assets/img/email-mark.png" width="40" height="40" alt="" style="display:block;border:0" /></td>
            <td style="padding:0;font-family:${SANS};font-size:16px;font-weight:700;letter-spacing:0.5px;color:${ruang?.tinta ?? TINTA}">VIVASTIC</td>
          </tr>
        </mj-table>
      </mj-column>
    </mj-section>${ruang ? `
    <mj-section padding="38px 24px 0" background-color="${ruang.dasar}">
      <mj-column width="100%">
        <mj-text padding="0 0 10px" font-family="${JUDUL}" font-weight="600" font-size="36px" line-height="1.06" letter-spacing="-1.2px" color="${ruang.tinta}">{{judul}}</mj-text>${angka ? `
        ${angka.mjml}
        <mj-text padding="0" font-size="16px" color="${ruang.tinta}">Berlaku {{berlaku_menit}} menit.</mj-text>` : ''}
      </mj-column>
    </mj-section>
    <mj-section padding="34px 0 0" background-color="${ruang.dasar}">
      <mj-column width="100%">
        <mj-image src="{{situs}}/assets/img/email-ubin-${muka}.gif" alt="" width="600px" padding="0" fluid-on-mobile="true" />
      </mj-column>
    </mj-section>` : ''}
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
    teks: () => ['VIVASTIC', '{{judul}}', ...[...(angka ? [angka] : []), ...blok, ...(poster?.blok ?? [])].map((b) => b.teks), alasan,
      ...(berhenti ? [`Berhenti menerima email promosi:\n${berhenti}`] : []), `Butuh bantuan? Tulis ke ${BANTUAN} atau buka panduan akun ({{situs}}/docs).`]
      .join('\n\n'),
  };
}

const NOMOR = '<span style="font-size:13px">{{nomor_pesanan}}</span>';
const RAHASIA = 'Jangan bagikan kode ini. Kami tidak pernah memintanya lewat email, telepon atau pesan.';
const merah = (html) => `<span style="color:${MERAH}">${html}</span>`;

export const TEMPLATE = {
  reset_sandi: email({
    subjek: 'Ganti sandi akun VIVASTIC Anda',
    preheader: 'Tautan ini berlaku {{berlaku_menit}} menit dan hanya bisa dipakai sekali.',
    variabelWajib: ['tautan', 'berlaku_menit'],
    blok: [
      p('{{sapaan}}'),
      p('Buat sandi baru lewat tombol ini. Tautannya berlaku {{berlaku_menit}} menit dan hanya bisa dipakai sekali.'),
      tombol('Buat sandi baru', '{{tautan}}'),
      kecil('Tombol tidak terbuka? Salin alamat ini ke browser:<br><span style="word-break:break-all">{{tautan}}</span>'),
      kecil('Tidak meminta ini? Abaikan emailnya. Sandi Anda tidak berubah.'),
    ],
    alasan: 'Email ini dikirim karena ada permintaan ganti sandi untuk akun Anda.',
  }),

  kode_hapus_akun: email({
    subjek: '{{kode}} adalah kode penghapusan akun VIVASTIC',
    preheader: 'Berlaku {{berlaku_menit}} menit. Abaikan kalau Anda tidak memintanya.',
    variabelWajib: ['kode', 'berlaku_menit', 'sisa_hari', 'info_asal'],
    muka: 'hapus',
    berkode: true,
    blok: [
      p('{{sapaan}}'),
      p('Masukkan kode verifikasi di atas untuk melanjutkan penghapusan akun.'),
      p(RAHASIA),
      p('Akun tidak langsung dihapus. Setelah dikonfirmasi, akun dinonaktifkan dan masih bisa dipulihkan selama {{sisa_hari}} hari. Setelah itu data pribadi Anda dihapus permanen. Catatan pembayaran tetap disimpan sesuai kewajiban pembukuan.'),
      bagian('Tidak meminta ini?', '{{info_asal}} Kode ini hanya bisa diminta dari akun yang sedang masuk. <a href="{{situs}}/keamanan#panelSesi">Cabut sesi yang tidak Anda kenali</a>, lalu <a href="{{situs}}/lupa-sandi">ganti sandi</a>.'),
    ],
    alasan: 'Email ini dikirim karena ada permintaan penghapusan dari akun Anda.',
  }),

  kode_batal_hapus: email({
    subjek: '{{kode}} adalah kode pemulihan akun VIVASTIC',
    preheader: 'Berlaku {{berlaku_menit}} menit. Masukkan untuk membatalkan penghapusan akun.',
    variabelWajib: ['kode', 'berlaku_menit', 'info_sisa', 'info_asal'],
    muka: 'pulih',
    berkode: true,
    blok: [
      p('{{sapaan}}'),
      p('Masukkan kode verifikasi di atas untuk membatalkan penghapusan dan memulihkan akun.'),
      p(RAHASIA),
      bagian('Tidak meminta ini?', '{{info_asal}} Abaikan email ini kalau Anda memang ingin akunnya dihapus. {{info_sisa}}'),
    ],
    alasan: 'Email ini dikirim karena ada permintaan pemulihan untuk akun Anda.',
  }),

  selamat_datang: email({
    subjek: 'Selamat datang di VIVASTIC',
    preheader: 'Akun Anda sudah bisa dipakai.',
    variabelWajib: ['email', 'tanggal'],
    blok: [
      p('{{sapaan}}'),
      p('Akun Anda sudah bisa dipakai. Buka Proyek saya dan pilih satu proyek untuk membaca hasil uji dan alur sistemnya.'),
      tombol('Buka Proyek saya', '{{situs}}/klien'),
      rincian([['Email akun', '{{email}}'], ['Terdaftar', '{{tanggal}}']]),
      kecil('<a href="{{situs}}/keamanan">Nyalakan verifikasi dua langkah</a> supaya akun tetap aman walau sandinya bocor.'),
    ],
    alasan: 'Email ini dikirim karena alamat Anda dipakai untuk mendaftar.',
  }),

  masuk_perangkat_baru: email({
    subjek: 'Peringatan keamanan: ada yang masuk ke akun Anda',
    preheader: '{{perangkat}}, {{lokasi}}. Periksa kalau ini bukan Anda.',
    variabelWajib: ['email', 'perangkat', 'lokasi', 'waktu', 'ip'],
    muka: 'masuk',
    blok: [
      p('{{sapaan}}'),
      p('Akun {{email}} baru saja dibuka dari browser yang belum kami kenali.'),
      rincian([['Waktu', '{{waktu}}'], ['Perkiraan lokasi', '{{lokasi}}'], ['Perangkat', '{{perangkat}}'], ['Alamat IP', '{{ip}}']]),
      bagian('Kalau ini Anda', 'Tidak ada yang perlu dilakukan. Email ini juga terkirim setelah Anda mengganti sandi, mencabut sesi, menghapus cookie atau memakai mode penyamaran.'),
      bagian('Kalau ini bukan Anda', 'Cabut sesinya sekarang, lalu <a href="{{situs}}/lupa-sandi">ganti sandi</a>. Kalau Anda biasa masuk lewat Google, Microsoft, GitHub atau LinkedIn, amankan juga akun itu.'),
      tombol('Amankan akun', '{{situs}}/keamanan#panelSesi'),
      kecil('Kami tidak pernah meminta sandi atau kode verifikasi lewat email, telepon atau pesan.'),
    ],
    alasan: 'Email ini dikirim karena akun Anda dibuka dari browser baru.',
  }),

  kode_ganti_email: email({
    subjek: '{{kode}} adalah kode ganti email VIVASTIC',
    preheader: 'Berlaku {{berlaku_menit}} menit. Jangan bagikan ke siapa pun.',
    variabelWajib: ['kode', 'berlaku_menit', 'keterangan', 'info_asal'],
    muka: 'kode',
    berkode: true,
    blok: [
      p('{{sapaan}}'),
      p('{{keterangan}}'),
      p(RAHASIA),
      bagian('Tidak meminta ini?', '{{info_asal}} Abaikan email ini, dan tidak ada yang berubah. Kalau Anda punya akun VIVASTIC, <a href="{{situs}}/keamanan#panelSesi">periksa perangkat yang masuk</a>.'),
    ],
    alasan: 'Email ini dikirim karena ada permintaan mengganti email sebuah akun VIVASTIC.',
  }),

  kabar_akun: email({
    subjek: '{{judul}}',
    preheader: '{{keterangan}}',
    variabelWajib: ['keterangan', 'waktu', 'lokasi', 'ip'],
    muka: 'masuk',
    blok: [
      p('{{sapaan}}'),
      p('{{keterangan}}'),
      rincian([['Waktu', '{{waktu}}'], ['Perkiraan lokasi', '{{lokasi}}'], ['Alamat IP', '{{ip}}']]),
      bagian('Kalau ini Anda', 'Tidak ada yang perlu dilakukan.'),
      bagian('Kalau ini bukan Anda', '<a href="{{situs}}/keamanan#panelSesi">Cabut perangkat yang tidak Anda kenali</a>, lalu tulis ke <a href="mailto:' + BANTUAN + '">' + BANTUAN + '</a> supaya kami bantu mengamankan akunnya.'),
      kecil('Kami tidak pernah meminta sandi atau kode verifikasi lewat email, telepon atau pesan.'),
    ],
    alasan: 'Email ini dikirim karena ada perubahan keamanan di akun Anda.',
  }),

  struk_pembayaran: email({
    subjek: 'Pembayaran {{paket}} diterima',
    preheader: '{{jumlah}} untuk {{periode}}. Akses Anda sudah aktif.',
    variabelWajib: ['paket', 'periode', 'jumlah', 'status', 'waktu', 'email', 'nomor_pesanan', 'sampul'],
    sampul: true,
    blok: [
      p('{{sapaan}}'),
      p('Pembayaran Anda sudah kami terima dan {{paket}} sudah aktif di akun ini.'),
      tombol('Buka Proyek saya', '{{situs}}/klien'),
      rincian([
        ['Paket', '{{paket}}, {{periode}}'], ['Total', merah('{{jumlah}}')], ['Status', '{{status}}'],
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
      p('Permintaan penghapusan akun sudah kami terima. Akun dinonaktifkan dan masih bisa dipulihkan selama {{sisa_hari}} hari. Setelah itu data pribadi Anda dihapus permanen. Catatan pembayaran tetap disimpan sesuai kewajiban pembukuan.'),
      p('Berubah pikiran? Buka halaman pemulihan dan masukkan email ini. Kami kirim kodenya ke sini.'),
      tombol('Pulihkan akun', '{{situs}}/sign-in#pulih'),
    ],
    alasan: 'Email ini dikirim karena penghapusan akun sudah dikonfirmasi.',
  }),

  kode_masuk: email({
    subjek: '{{kode}} adalah kode masuk VIVASTIC Anda',
    preheader: 'Berlaku {{berlaku_menit}} menit. Jangan bagikan ke siapa pun.',
    variabelWajib: ['kode', 'berlaku_menit', 'info_asal'],
    muka: 'kode',
    berkode: true,
    blok: [
      p('{{sapaan}}'),
      p('Masukkan kode verifikasi di atas untuk menyelesaikan proses masuk.'),
      p(RAHASIA),
      bagian('Tidak meminta ini?', '{{info_asal}} Abaikan email ini, lalu <a href="{{situs}}/lupa-sandi">ganti sandi</a> karena ada yang mengetahuinya.'),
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
      p(`Akses {{paket}} Anda berakhir dalam <strong>${merah('{{sisa_hari}} hari')}</strong>. Kalau diperpanjang sekarang, masa barunya disambung dari tanggal berakhir.`),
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
    alasan: 'Anda menerima email ini karena mengizinkan email promosi dari VIVASTIC.',
    berhenti: '{{situs}}/keamanan#panelNotif',
  }),

  perubahan_syarat: email({
    subjek: 'Syarat VIVASTIC berubah mulai {{berlaku}}',
    preheader: 'Tidak ada yang perlu Anda lakukan. Sleeve Plan tetap gratis.',
    variabelWajib: ['berlaku'],
    blok: [
      p('{{sapaan}}'),
      p('Syarat dan ketentuan serta kebijakan privasi VIVASTIC sudah diperbarui. Untuk akun Anda, syarat barunya berlaku mulai <strong>{{berlaku}}</strong>, atau sejak Anda membeli paket kalau itu lebih dulu. Tidak ada yang perlu Anda lakukan, dan Sleeve Plan tetap gratis.'),
      subjudul('Yang berubah'),
      bagian('Jaminan uang kembali', 'Pembelian pertama tetap bisa dikembalikan penuh dalam 7 hari. Jaminan itu kini berakhir lebih awal kalau PDF seluruh kode sumber diunduh, atau saat undangan repositori Studio Plan dikirim.'),
      bagian('PDF terkunci', 'PDF yang Anda unduh boleh disimpan untuk dibaca sendiri. Email dan nomor token Anda tercetak di dalamnya, jadi berkas dan sandinya tidak boleh dibagikan.'),
      bagian('Nama dan isi paket', 'Standar menjadi Tracklist Plan, Profesional menjadi Master Plan, dan Enterprise menjadi Studio Plan. Hak memakai ulang kode di Studio Plan kini hanya untuk proyek yang tertulis di penawaran.'),
      bagian('Pembayaran', 'Paket dibayar di muka dan tidak ditagih otomatis. Kalau tidak diperpanjang, aksesnya berhenti sendiri.'),
      bagian('Privasi', 'Kebijakan privasi yang baru berlaku sejak 23 Desember 2026. Catatan akses disimpan sampai 365 hari, sebelumnya 90 hari. Perkiraan lokasi dari alamat IP dipakai untuk menampilkan sesi aktif dan menjelaskan asal permintaan di email keamanan.'),
      tombol('Baca syarat lengkap', '{{situs}}/syarat'),
      p('Versi lengkap kebijakan privasi ada di <a href="{{situs}}/privasi">halaman privasi</a>. Kalau Anda tidak setuju, akun bisa <a href="{{situs}}/keamanan#panelMasuk">dihapus di pengaturan</a> sebelum tanggal itu. Kalau ada yang kurang jelas, tulis ke <a href="mailto:' + BANTUAN + '">' + BANTUAN + '</a>.'),
      p('Salam,<br>Kael Anderson'),
    ],
    alasan: 'Email ini dikirim ke semua pemilik akun karena memengaruhi hak Anda. Ini bukan email promosi.',
  }),

  akses_disetujui: email({
    subjek: 'Akses {{proyek}} Anda disetujui',
    preheader: 'Token Anda berlaku sampai {{berlaku_sampai}}.',
    variabelWajib: ['pesan', 'token', 'proyek', 'paket', 'berlaku_sampai', 'tautan', 'batas_perangkat'],
    blok: [
      p('{{sapaan}}'),
      p('{{pesan}}'),
      rincian([['Token', '{{token}}'], ['Membuka', '{{proyek}}'], ['Paket', '{{paket}}'], ['Berlaku sampai', '{{berlaku_sampai}}']]),
      tombol('Buka halaman proyek', '{{tautan}}'),
      kecil('Salin token di atas, lalu tempelkan di halaman proyek. Token ini hanya untuk Anda dan bisa dipakai di {{batas_perangkat}} perangkat.'),
    ],
    alasan: 'Email ini dikirim karena permintaan akses Anda disetujui.',
  }),

  penawaran_studio: email({
    subjek: 'Penawaran Studio Plan {{nomor}}',
    preheader: '{{total}} untuk 12 bulan. Berlaku sampai {{berlaku_sampai}}.',
    variabelWajib: ['pesan', 'nomor', 'lisensi', 'total', 'berlaku_sampai', 'tautan', 'paket', 'sampul'],
    sampul: true,
    blok: [
      p('{{sapaan}}'),
      p('{{pesan}}'),
      tombol('Lihat penawaran', '{{tautan}}'),
      rincian([['Nomor', '{{nomor}}'], ['Lisensi', '{{lisensi}}'], ['Total', merah('{{total}}')], ['Paket', '{{paket}}, 12 bulan'], ['Berlaku sampai', '{{berlaku_sampai}}']]),
      kecil('Rincian biaya dan pembayarannya ada di halaman penawaran. Kalau ada yang perlu diubah, tulis ke <a href="mailto:' + BANTUAN + '">' + BANTUAN + '</a> sebelum membayar.'),
    ],
    alasan: 'Email ini dikirim karena Anda meminta penawaran Studio Plan.',
  }),

  permintaan_ditolak: email({
    subjek: 'Jawaban untuk permintaan {{perihal}} Anda',
    preheader: 'Permintaan ini belum bisa kami setujui.',
    variabelWajib: ['pesan', 'perihal'],
    blok: [
      p('{{sapaan}}'),
      p('{{pesan}}'),
      p('Salam,<br>Kael Anderson'),
      tombolGaris('Lihat paket yang tersedia', '{{situs}}/pricing'),
    ],
    alasan: 'Email ini dikirim sebagai jawaban atas formulir yang Anda kirim.',
  }),

  token_akan_kedaluwarsa: email({
    subjek: 'Token akses Anda kedaluwarsa dalam {{sisa_hari}} hari',
    preheader: 'Token {{label_token}} berakhir {{tanggal_kedaluwarsa}}.',
    variabelWajib: ['label_token', 'sisa_hari', 'tanggal_kedaluwarsa'],
    blok: [
      p('{{sapaan}}'),
      p('Token {{label_token}} berhenti bekerja dalam {{sisa_hari}} hari, pada {{tanggal_kedaluwarsa}}. Minta token baru sebelum tanggal itu kalau masih dibutuhkan.'),
      tombol('Buka Proyek saya', '{{situs}}/klien'),
    ],
    alasan: 'Email ini dikirim karena ada token yang hampir kedaluwarsa.',
  }),
};
