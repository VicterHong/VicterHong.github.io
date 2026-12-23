/** Passkey tiruan untuk tes: kunci P-256 sungguhan, tanpa browser. */
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { buatTotp } from '../src/totp.mjs';

const sha = (b) => createHash('sha256').update(b).digest();
const b64 = (b) => Buffer.from(b).toString('base64url');
const panjang = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };

export const HADIR = 0x01;
export const TERVERIFIKASI = 0x04;

export function passkeyTiruan({ asal, rpId = 'localhost' }) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const id = randomBytes(32);
  let hitung = 0;
  const klien = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const authData = (flags, tambahan = Buffer.alloc(0), rp = rpId) => {
    const n = Buffer.alloc(4);
    n.writeUInt32BE(hitung += 1);
    return Buffer.concat([sha(rp), Buffer.from([flags]), n, tambahan]);
  };
  return {
    id: b64(id),
    daftar(challenge, { flags = HADIR | TERVERIFIKASI, origin = asal } = {}) {
      // Peta COSE: kty 2, alg -7, crv 1, x, y.
      const cose = Buffer.concat([Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]), Buffer.from(x, 'base64url'),
        Buffer.from([0x22, 0x58, 0x20]), Buffer.from(y, 'base64url')]);
      const data = authData(flags | 0x40, Buffer.concat([Buffer.alloc(16), panjang(id.length), id, cose]));
      const teks = (s) => Buffer.concat([Buffer.from([0x60 + s.length]), Buffer.from(s)]);
      const objek = Buffer.concat([Buffer.from([0xa3]), teks('fmt'), teks('none'), teks('attStmt'), Buffer.from([0xa0]), teks('authData'),
        Buffer.from([0x59]), panjang(data.length), data]);
      return { id: b64(id), attestationObject: b64(objek), clientDataJSON: b64(klien('webauthn.create', challenge, origin)) };
    },
    masuk(challenge, { flags = HADIR | TERVERIFIKASI, origin = asal, rp = rpId } = {}) {
      const data = authData(flags, undefined, rp);
      const json = klien('webauthn.get', challenge, origin);
      // Browser mengirim tanda tangan ES256 dalam bentuk DER, seperti bawaan Node.
      const signature = sign('sha256', Buffer.concat([data, sha(json)]), privateKey);
      return { id: b64(id), authenticatorData: b64(data), clientDataJSON: b64(json), signature: b64(signature) };
    },
  };
}

/** Masuk ke panel server uji yang sedang jalan: undangan, passkey, authenticator. Mengembalikan cookie. */
export async function masukPanelUji({ port, env, cwd }) {
  const asal = `http://localhost:${port}`;
  const teks = execFileSync('node', ['src/admin-cli.mjs', 'panel', '--aksi', 'undang'], { cwd, env, encoding: 'utf8' });
  const undangan = /undangan=(\S+)/.exec(teks)[1];
  let cookie = '';
  const kirim = async (jalur, isi) => {
    const r = await fetch(asal + jalur, { method: 'POST', body: JSON.stringify(isi), headers: { 'content-type': 'application/json', origin: asal, ...(cookie && { cookie }) } });
    const baru = r.headers.get('set-cookie');
    if (baru) cookie = baru.split(';')[0];
    const data = await r.json();
    if (!r.ok) throw new Error(`${jalur}: ${r.status} ${JSON.stringify(data)}`);
    return data;
  };
  const kunci = passkeyTiruan({ asal });
  const { challenge } = await kirim('/api/admin/daftar/mulai', { undangan });
  await kirim('/api/admin/daftar/selesai', { undangan, nama: 'Uji', ...kunci.daftar(challenge) });
  const { secret } = await kirim('/api/admin/masuk/pasang-mulai', {});
  await kirim('/api/admin/masuk/pasang', { kode: buatTotp(secret) });
  return cookie;
}
