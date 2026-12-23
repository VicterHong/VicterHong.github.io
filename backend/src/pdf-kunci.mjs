/**
 * Penguncian PDF: AES-256 revisi 6, sesuai ISO 32000-2.
 *
 * pdfkit hanya bisa menulis revisi 5. Revisi itu sudah ditarik karena sandinya
 * cukup di-hash satu kali, jadi jauh lebih cepat ditebak. Yang diganti di sini
 * hanya cara sandi menjadi kunci. Penyandian isi tetap dipanggil pdfkit untuk
 * setiap objek, termasuk judul dan daftar isinya.
 */
import { createCipheriv, createHash, randomBytes } from 'node:crypto';

const hash = (jenis, data) => createHash(jenis).update(data).digest();

function aes(jenis, kunci, iv, data, bantalan = false) {
  const c = createCipheriv(jenis, kunci, iv).setAutoPadding(bantalan);
  return Buffer.concat([c.update(data), c.final()]);
}

/** Algoritma 2.B: paling sedikit 64 putaran, dan jumlahnya bergantung pada hasil putaran terakhir. */
export function hashSandi(sandi, garam, u = Buffer.alloc(0)) {
  let k = hash('sha256', Buffer.concat([sandi, garam, u]));
  let e = Buffer.alloc(1);
  for (let i = 0; i < 64 || e.at(-1) > i - 32; i += 1) {
    const ulang = Buffer.concat(Array(64).fill(Buffer.concat([sandi, k, u])));
    e = aes('aes-128-cbc', k.subarray(0, 16), k.subarray(16, 32), ulang);
    k = hash(['sha256', 'sha384', 'sha512'][e.subarray(0, 16).reduce((a, b) => a + b, 0) % 3], e);
  }
  return k.subarray(0, 32);
}

const NOL = Buffer.alloc(16);

/** Isi U dan UE, atau O dan OE kalau `u` diisi. */
function entri(sandi, kunci, u) {
  const periksa = randomBytes(8);
  const garam = randomBytes(8);
  return [
    Buffer.concat([hashSandi(sandi, periksa, u), periksa, garam]),
    aes('aes-256-cbc', hashSandi(sandi, garam, u), NOL, kunci),
  ];
}

/** Bit izin. Pembaca layar selalu boleh; mencetak dan menyalin hanya kalau diizinkan. */
const nilaiIzin = ({ salin, cetak }) => (0xfffff0c0 | 0x200 | (salin ? 0x10 : 0) | (cetak ? 0x804 : 0)) | 0;

/**
 * Mengunci dokumen pdfkit yang belum punya halaman. Sandi pemiliknya acak dan
 * tidak disimpan, jadi izinnya tidak bisa diubah dengan sandi pembaca.
 */
export function kunciDokumen(doc, sandi, izin) {
  const kunci = randomBytes(32);
  const p = nilaiIzin(izin);
  const [U, UE] = entri(Buffer.from(sandi, 'utf8'), kunci);
  const [O, OE] = entri(randomBytes(32), kunci, U);
  const perms = Buffer.concat([Buffer.alloc(4), Buffer.from('ffffffff', 'hex'), Buffer.from('Tadb'), randomBytes(4)]);
  perms.writeInt32LE(p);
  const dictionary = doc.ref({
    Filter: 'Standard', V: 5, R: 6, Length: 256,
    CF: { StdCF: { AuthEvent: 'DocOpen', CFM: 'AESV3', Length: 32 } }, StmF: 'StdCF', StrF: 'StdCF',
    U, UE, O, OE, P: p, Perms: aes('aes-256-ecb', kunci, null, perms),
  });
  doc._root.data.Extensions = { ADBE: { BaseVersion: '1.7', ExtensionLevel: 8 } };
  doc._security = {
    dictionary,
    end: () => dictionary.end(),
    getEncryptFn: () => (isi) => {
      const iv = randomBytes(16);
      return Buffer.concat([iv, aes('aes-256-cbc', kunci, iv, isi, true)]);
    },
  };
}
