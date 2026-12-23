#!/usr/bin/env node
/**
 * CLI admin untuk mengelola token akses.
 *
 * Dipakai pemilik portofolio untuk menerbitkan dan mencabut token tanpa
 * membuka HTTP endpoint admin.
 *
 * Contoh:
 *   node src/admin-cli.mjs issue --project mina --to "PT Contoh" --days 30
 *   node src/admin-cli.mjs list
 *   node src/admin-cli.mjs revoke --id tok_abc123 --reason "kontrak selesai"
 *   node src/admin-cli.mjs audit --project mina --limit 20
 *   node src/admin-cli.mjs leads
 */

import { config, validateConfig } from './config.mjs';
import { openDb, getDb } from './db.mjs';
import { getToken, issueToken, listTokens, revokeToken } from './tokens.mjs';
import { listLeads, recentEvents, updateLeadStatus } from './audit.mjs';
import { getFunnel, uniqueVisitors } from './analytics.mjs';
import { sendNotification } from './notify.mjs';
import { slaReport, slaSummary } from './sla.mjs';
import { cariPengguna } from './users.mjs';
import {
  STATUS_PEMBATASAN, cabutPembatasan, keteranganStatus, ringkasanPembatasan,
  segarkanStatusAkun, terapkanPembatasan,
} from './akun-status.mjs';
import { recordEvent } from './audit.mjs';
import { aturUlangPanel, buatUndangan, daftarPasskey, duaLangkahAktif, UMUR_UNDANGAN } from './admin-sesi.mjs';
import { writeFileSync } from 'node:fs';

/** Urai argumen sederhana: --key value atau --flag. */
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        out[key] = next;
        i += 1;
      } else {
        out[key] = true;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

const fmt = (ms) => (ms ? new Date(Number(ms)).toISOString().replace('T', ' ').slice(0, 19) : '—');

function usage() {
  console.log(`Layanan token portofolio — CLI admin

Perintah:
  issue     --project <slug> [--tier standard|enterprise] [--scopes <slug1,slug2>]
            [--to <nama>] [--company <nama>] [--label <teks>] [--days <n>]
            [--max-ips <n>] [--max-devices <n>] [--notes <teks>]
  list      [--project <slug>] [--status active|revoked|suspended] [--tier <tier>] [--limit <n>]
  show      --id <token_id>
  revoke    --id <token_id> [--reason <teks>]
  audit     [--project <slug>] [--token <token_id>] [--limit <n>]
  langganan --aksi lihat    --email <email>
  langganan --aksi aktifkan --email <email> --paket <standar|profesional|enterprise>
                            [--periode bulanan|tahunan]
            (dipakai kalau aktivasi otomatis gagal: email belum terdaftar,
             atau paket tidak dikenal saat pembayaran masuk)
  leads     [--status new|contacted|review] [--limit <n>]
  review    [--limit <n>]            lead yang ditandai mencurigakan (status review)
  mark      --id <lead_id> --status <new|contacted|review|spam>  ubah status lead
  funnel    [--project <slug>] [--days <n>]
  visitors  [--project <slug>] [--days <n>]
  sla       [--days <n>]     Laporan SLA (uptime, latency, error rate)
  export    --format json|csv [--project <slug>] [--token <id>] [--limit <n>] [--out <file>]
  notify-test  Kirim notifikasi tes ke webhook (cek konfigurasi)
  akun      --aksi lihat     --email <email>
  akun      --aksi batasi    --email <email> --alasan <teks> [--hari <n>]
  akun      --aksi tangguhkan --email <email> --alasan <teks> --hari <n>
  akun      --aksi blokir    --email <email> --alasan <teks>
  akun      --aksi pulihkan  --email <email>
            (tangguhkan dan blokir langsung memutus semua sesi akun itu;
             batasi tetap mengizinkan masuk untuk menyelesaikan masalahnya)
  promosi   --kampanye <nama> [--kirim]
            (tanpa --kirim hanya menghitung penerima; yang dikirimi hanya akun
             yang mengizinkan email promosi, satu kali per kampanye)

Contoh:
  node src/admin-cli.mjs issue --project mina --to "PT Contoh" --days 30
  node src/admin-cli.mjs issue --project mina --tier enterprise --scopes mina,spareparts --company "PT Besar" --days 90
  node src/admin-cli.mjs list --project mina
  node src/admin-cli.mjs panel --aksi undang        # daftarkan passkey panel admin
  node src/admin-cli.mjs revoke --id tok_1a2b3c4d --reason "kontrak selesai"
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];

  if (!cmd || cmd === 'help' || args.help) {
    usage();
    return 0;
  }

  const problems = validateConfig();
  if (problems.length) {
    console.error('Konfigurasi belum lengkap:');
    for (const p of problems) console.error('  -', p);
    return 1;
  }

  openDb(config.dbPath);

  switch (cmd) {
    case 'issue': {
      const project = String(args.project ?? '').trim();
      if (!project) { console.error('--project wajib diisi'); return 1; }

      // Parse scopes
      let scopes = null;
      if (args.scopes) {
        scopes = String(args.scopes).split(',').map(s => s.trim()).filter(Boolean);
      }

      const result = issueToken({
        secret: config.secret,
        projectSlug: project,
        tier: String(args.tier ?? 'standard').toLowerCase(),
        scopes,
        label: String(args.label ?? ''),
        issuedTo: String(args.to ?? ''),
        company: String(args.company ?? ''),
        issuedBy: 'cli',
        expiresInDays: args.days ? Number(args.days) : null,
        maxIps: args['max-ips'] ? Number(args['max-ips']) : config.maxDistinctIps,
        maxDevices: args['max-devices'] ? Number(args['max-devices']) : config.maxDevices,
        notes: String(args.notes ?? ''),
        prefix: config.tokenPrefix,
        segments: config.tokenSegments,
        segmentLength: config.tokenSegmentLength,
      });
      console.log('');
      console.log('  Token diterbitkan.');
      console.log('');
      console.log('  ID           :', result.id);
      console.log('  Proyek       :', result.project_slug);
      console.log('  Tier         :', result.tier);
      console.log('  Scope        :', result.scopes.join(', '));
      console.log('  Berlaku      :', result.expires_at ? `sampai ${fmt(result.expires_at)}` : 'tanpa kedaluwarsa');
      console.log('  Maks IP      :', result.max_ips);
      console.log('  Maks Device  :', result.max_devices);
      console.log('');
      console.log('  TOKEN (tampil sekali — simpan sekarang):');
      console.log('');
      console.log('   ', result.token);
      console.log('');
      return 0;
    }

    case 'list': {
      const rows = listTokens({
        projectSlug: args.project ?? null,
        status: args.status ?? null,
        tier: args.tier ?? null,
        limit: args.limit ? Number(args.limit) : 100,
      });
      if (!rows.length) { console.log('(belum ada token)'); return 0; }
      console.log('');
      console.log('  ID                PROYEK        TIER        STATUS      DIBERIKAN KE            KEDALUWARSA');
      console.log('  ' + '─'.repeat(100));
      for (const r of rows) {
        console.log(
          '  ' + String(r.id).padEnd(17) +
          String(r.project_slug).padEnd(14) +
          String(r.tier).padEnd(12) +
          String(r.status).padEnd(12) +
          String(r.issued_to || '—').slice(0, 22).padEnd(24) +
          fmt(r.expires_at)
        );
      }
      console.log('');
      console.log('  Total:', rows.length);
      console.log('');
      return 0;
    }

    case 'show': {
      const row = getToken(String(args.id ?? ''));
      if (!row) { console.error('token tidak ditemukan'); return 1; }
      const { token_hash: _h, ...safe } = row;
      console.log(JSON.stringify(safe, null, 2));
      return 0;
    }

    case 'revoke': {
      const id = String(args.id ?? '');
      if (!id) { console.error('--id wajib diisi'); return 1; }
      const result = revokeToken(id, String(args.reason ?? 'manual'), { automatic: false });
      console.log(result.revoked ? '  Token dicabut.' : '  Token sudah dicabut sebelumnya (atau tidak ada).');
      return 0;
    }

    case 'audit': {
      const events = recentEvents({
        limit: args.limit ? Number(args.limit) : 50,
        tokenId: args.token ?? null,
        projectSlug: args.project ?? null,
      });
      if (!events.length) { console.log('(belum ada peristiwa)'); return 0; }
      console.log('');
      console.log('  WAKTU                PROYEK        AKSI           HASIL              IP');
      console.log('  ' + '─'.repeat(94));
      for (const e of events) {
        console.log(
          '  ' + fmt(e.at).padEnd(21) +
          String(e.project_slug || '—').padEnd(14) +
          String(e.action).padEnd(15) +
          String(e.outcome).padEnd(19) +
          String(e.ip || '—')
        );
      }
      console.log('');
      return 0;
    }

    case 'leads': {
      const leads = listLeads({ limit: args.limit ? Number(args.limit) : 50, status: args.status ?? null });
      if (!leads.length) { console.log('(belum ada permintaan)'); return 0; }
      console.log('');
      for (const l of leads) {
        console.log('  ──', fmt(l.created_at), '·', l.status);
        console.log('     Perusahaan  :', l.company || '—');
        console.log('     Nama        :', l.name || '—');
        console.log('     Email       :', l.email);
        console.log('     Role        :', l.role || '—');
        console.log('     Proyek      :', l.project_slug || '—');
        console.log('     Budget      :', l.budget_range || '—');
        console.log('     Urgensi     :', l.urgency || '—');
        if (l.message) console.log('     Pesan       :', l.message.slice(0, 200));
        console.log('');
      }
      console.log('  Total:', leads.length);
      console.log('');
      return 0;
    }

    case 'review': {
      // Lead yang ditandai mencurigakan oleh spam-guard. Ditinjau manual:
      // kalau ternyata sah → mark --status new; kalau spam → mark --status spam.
      const leads = listLeads({ limit: args.limit ? Number(args.limit) : 50, status: 'review' });
      if (!leads.length) { console.log('(tidak ada lead mencurigakan)'); return 0; }
      console.log('');
      console.log('  Lead berikut ditandai sistem sebagai mencurigakan.');
      console.log('  Tinjau isinya, lalu: mark --id <id> --status new   (sah)');
      console.log('                   atau mark --id <id> --status spam  (spam)');
      console.log('');
      for (const l of leads) {
        console.log('  ──', fmt(l.created_at), '· id', l.id);
        console.log('     Perusahaan  :', l.company || '—');
        console.log('     Nama        :', l.name || '—');
        console.log('     Email       :', l.email);
        console.log('     IP          :', l.ip || '—');
        console.log('     Proyek      :', l.project_slug || '—');
        if (l.message) console.log('     Pesan       :', l.message.slice(0, 200));
        console.log('');
      }
      console.log('  Total menunggu tinjauan:', leads.length);
      console.log('');
      return 0;
    }

    case 'mark': {
      const id = args.id ? Number(args.id) : 0;
      const status = String(args.status ?? '');
      if (!id || !status) {
        console.error('Pakai: mark --id <lead_id> --status <new|contacted|review|spam>');
        return 2;
      }
      const r = updateLeadStatus(id, status);
      if (!r.ok) { console.error('Gagal:', r.error); return 1; }
      if (r.changes === 0) { console.error(`Lead id ${id} tidak ditemukan.`); return 1; }
      console.log(`✓ Lead ${id} → status "${status}"`);
      return 0;
    }

    case 'funnel': {
      const days = args.days ? Number(args.days) : 30;
      const windowMs = days * 24 * 60 * 60 * 1000;
      const funnel = getFunnel({ projectSlug: args.project ?? null, windowMs });
      const visitors = uniqueVisitors({ projectSlug: args.project ?? null, windowMs });

      console.log('');
      console.log('  FUNNEL ANALYTICS');
      console.log('  Proyek :', args.project ?? 'semua');
      console.log('  Periode:', days, 'hari');
      console.log('  Visitor:', visitors, 'unik');
      console.log('');
      console.log('  Step                Count');
      console.log('  ' + '─'.repeat(30));
      for (const [step, count] of Object.entries(funnel)) {
        if (step === 'conversion_rate') continue;
        console.log('  ' + String(step).padEnd(20) + String(count).padStart(6));
      }
      console.log('');
      console.log('  Conversion Rates');
      console.log('  ' + '─'.repeat(30));
      for (const [rate, value] of Object.entries(funnel.conversion_rate)) {
        console.log('  ' + String(rate).padEnd(20) + String(value).padStart(6) + '%');
      }
      console.log('');
      return 0;
    }

    case 'visitors': {
      const days = args.days ? Number(args.days) : 30;
      const windowMs = days * 24 * 60 * 60 * 1000;
      const visitors = uniqueVisitors({ projectSlug: args.project ?? null, windowMs });
      console.log('');
      console.log('  Unique visitors:', visitors);
      console.log('  Proyek         :', args.project ?? 'semua');
      console.log('  Periode        :', days, 'hari');
      console.log('');
      return 0;
    }

    case 'sla': {
      const days = args.days ? Number(args.days) : 0;
      console.log('');
      console.log('  LAPORAN SLA — Layanan Token Portofolio');
      console.log('  ' + '─'.repeat(46));
      const reports = days > 0
        ? { [`${days} hari`]: slaReport({ windowMs: days * 86_400_000 }) }
        : slaSummary();
      for (const [label, r] of Object.entries(reports)) {
        console.log(`\n  ${label.toUpperCase()} (${r.window_hours} jam)`);
        console.log(`    Total request : ${r.total_requests.toLocaleString('id-ID')}`);
        console.log(`    Uptime        : ${r.uptime_percent}%  (target ${r.sla_target_percent}%)`);
        console.log(`    Latency rata² : ${r.avg_latency_ms} ms`);
        console.log(`    Latency p95   : ${r.p95_latency_ms} ms`);
        console.log(`    Error         : ${r.error_count} (${r.error_rate_percent}%)`);
        console.log(`    Status SLA    : ${r.meets_sla ? '✅ TERPENUHI' : '❌ DI BAWAH TARGET'}`);
      }
      console.log('');
      return 0;
    }

    case 'export': {
      const format = String(args.format ?? 'json').toLowerCase();
      const limit = args.limit ? Number(args.limit) : 5000;
      const events = recentEvents({
        limit,
        tokenId: args.token ?? null,
        projectSlug: args.project ?? null,
      });

      let output;
      if (format === 'csv') {
        const header = 'id,token_id,project_slug,action,outcome,ip,country,detail,at\n';
        output = header + events.map((e) => [
          e.id, e.token_id ?? '', e.project_slug, e.action, e.outcome,
          e.ip, e.country,
          `"${String(e.detail ?? '').replace(/"/g, '""')}"`,
          new Date(Number(e.at)).toISOString(),
        ].join(',')).join('\n');
      } else {
        output = JSON.stringify({
          exported_at: new Date().toISOString(),
          count: events.length,
          events,
        }, null, 2);
      }

      if (args.out) {
        writeFileSync(String(args.out), output, 'utf8');
        console.log(`  ✅ ${events.length} event diekspor ke ${args.out}`);
      } else {
        console.log(output);
      }
      return 0;
    }

    case 'langganan': {
      // ── PERINTAH: kelola langganan pengguna ───────────────────────────────
      //
      // ── KENAPA PERINTAH INI ADA ────────────────────────────────────────────
      // Aktivasi langganan berjalan otomatis dari webhook Midtrans. Tapi ada
      // dua kasus di mana aktivasi otomatis GAGAL, dan keduanya bukan
      // kesalahan teknis:
      //
      //   1. Pembeli membayar dengan email yang belum didaftarkan
      //   2. Paketnya tidak dikenal (mis. diketik manual di dashboard Midtrans)
      //
      // Dalam kedua kasus itu, uangnya sudah masuk tapi aksesnya tidak bisa
      // dibuat otomatis. Tanpa perintah ini, satu-satunya jalan adalah
      // mengedit database langsung — dan itu rawan salah.
      const aksi = String(args.aksi ?? 'lihat');

      if (aksi === 'lihat') {
        const email = String(args.email ?? '').trim();
        if (!email) {
          console.error('  Butuh --email <email>');
          return 1;
        }
        const pengguna = getDb().prepare('SELECT id, email, nama FROM users WHERE lower(email) = ?')
          .get(String(email).trim().toLowerCase());

        if (!pengguna) {
          console.log(`  Tidak ada akun dengan email "${email}".`);
          return 1;
        }

        const baris = getDb().prepare(`
          SELECT paket, periode, mulai_at, selesai_at, status, payment_id
          FROM langganan WHERE user_id = ? ORDER BY dibuat_at DESC
        `).all(pengguna.id);

        console.log(`\n  Langganan ${pengguna.email} (${pengguna.nama}):`);
        if (!baris.length) {
          console.log('    (belum ada langganan)');
        }
        for (const b of baris) {
          const selesai = b.selesai_at ? new Date(b.selesai_at).toISOString().slice(0, 10) : '—';
          console.log(`    ${b.paket.padEnd(13)} ${b.periode.padEnd(9)} selesai ${selesai}  [${b.status}]`);
        }
        console.log('');
        return 0;
      }

      if (aksi === 'aktifkan') {
        const email = String(args.email ?? '').trim();
        const paket = String(args.paket ?? '').trim();
        const periode = String(args.periode ?? 'bulanan');

        if (!email || !paket) {
          console.error('  Butuh --email <email> --paket <standar|profesional|enterprise> [--periode bulanan|tahunan]');
          return 1;
        }

        const { aktifkanLangganan } = await import('./langganan-aktivasi.mjs');
        const hasil = aktifkanLangganan({
          // Tanpa paymentId: ini aktivasi manual, bukan dari pembayaran.
          // Kalau diberi paymentId palsu, idempotensinya akan salah.
          paymentId: null,
          email,
          paket,
          periode,
        });

        if (hasil.aktif) {
          console.log(`  ✅ ${hasil.pesan}`);
          const selesai = new Date(hasil.langganan.selesai_at).toISOString().slice(0, 10);
          console.log(`     Aktif sampai ${selesai}`);
          return 0;
        }
        console.error(`  ✗ ${hasil.pesan}`);
        return 1;
      }

      console.error('  --aksi harus: lihat | aktifkan');
      return 1;
    }

    // Panel web hanya bisa dibuka dengan passkey dan kode authenticator.
    case 'panel': {
      const aksi = String(args.aksi ?? 'status');
      if (aksi === 'undang') {
        const port = Number(args.port) || 8789;
        console.log(`\n  Buka tautan ini di browser, lewat SSH tunnel. Berlaku ${UMUR_UNDANGAN / 60_000} menit, sekali pakai.\n`);
        console.log(`  http://localhost:${port}/admin#undangan=${buatUndangan()}\n`);
        return 0;
      }
      if (aksi === 'reset') {
        if (!args.yakin) {
          console.error('  Ini menghapus semua passkey, authenticator dan sesi panel. Tambahkan --yakin untuk melanjutkan.');
          return 1;
        }
        aturUlangPanel();
        recordEvent({ action: 'admin_passkey', outcome: 'ok', detail: 'diatur ulang dari terminal' });
        console.log('  Akses panel dikosongkan. Buat undangan baru dengan --aksi undang.');
        return 0;
      }
      const p = daftarPasskey();
      console.log(`  Passkey       : ${p.length ? p.map((x) => x.nama).join(', ') : 'belum ada'}`);
      console.log(`  Authenticator : ${duaLangkahAktif() ? 'aktif' : 'belum dipasang'}`);
      return 0;
    }

    case 'notify-test': {
      const url = config.leadWebhookUrl;
      if (!url) {
        console.log('');
        console.log('  Webhook belum dikonfigurasi.');
        console.log('  Tambahkan LEAD_WEBHOOK_URL ke ~/.portfolio-token/service.env');
        console.log('  Contoh: LEAD_WEBHOOK_URL=https://discord.com/api/webhooks/...');
        console.log('');
        return 1;
      }
      console.log('  Mengirim notifikasi tes ke webhook...');
      const result = await sendNotification({
        title: '✅ Tes notifikasi',
        lines: ['Webhook berfungsi. Lead baru akan muncul di sini.'],
        severity: 'info',
      });
      if (result.sent) {
        console.log('  ✅ Notifikasi terkirim!');
        return 0;
      }
      console.error(`  ❌ Gagal: ${result.reason}`);
      return 1;
    }

    case 'email-test': {
      // ── KENAPA PERINTAH INI ADA ─────────────────────────────────────────────
      // Email adalah satu-satunya bagian sistem yang tidak bisa diperiksa
      // pengembang setelah dikirim. Sebelum mengandalkannya untuk reset sandi
      // atau struk, harus ada cara membuktikan bahwa konfigurasinya benar —
      // tanpa menunggu ada pengguna sungguhan yang kehilangan emailnya.
      //
      // Perintah ini mengirim SATU email nyata ke alamat yang diberikan,
      // memakai jalur kode yang PERSIS SAMA dengan produksi.
      const ke = args.to || args._[1];
      if (!ke) {
        console.log('');
        console.log('  Pakai: admin-cli email-test --to alamat@email.com');
        console.log('  Atau : admin-cli email-test alamat@email.com');
        console.log('  Contoh lain: tambahkan --template kode, masuk atau salam [--nama "Nama"]');
        console.log('');
        console.log('  Perintah ini mengirim email uji NYATA lewat penyedia yang aktif,');
        console.log('  memakai template reset sandi dengan tautan contoh.');
        console.log('');
        return 1;
      }

      const email = await import('./email.mjs');
      const penyedia = email.penyediaAktif();

      console.log('');
      console.log('  ── KONFIGURASI ─────────────────────────────────────────────');
      console.log(`     Penyedia aktif : ${penyedia ?? '❌ TIDAK ADA'}`);
      console.log(`     Pengirim       : ${config.emailFrom || '(default penyedia)'}`);
      console.log(`     Tujuan uji     : ${ke}`);
      console.log('');

      if (!penyedia) {
        console.log('  ❌ Belum ada penyedia email yang siap.');
        console.log('');
        console.log('  Pilih salah satu:');
        console.log('    1. RESEND (bisa tanpa domain sendiri):');
        console.log('       RESEND_API_KEY=re_...        (dari resend.com/api-keys)');
        console.log('');
        console.log('    2. CLOUDFLARE EMAIL (butuh domain sendiri):');
        console.log('       CF_ACCOUNT_ID=...');
        console.log('       CF_API_TOKEN=...             (izin Email Sending)');
        console.log('       EMAIL_FROM=noreply@domain.com');
        console.log('');
        console.log('  Tambahkan ke: ~/.portfolio-token/service.env');
        console.log('  Lalu restart: sudo systemctl restart portfolio-token.service');
        console.log('');
        return 1;
      }

      console.log('  Mengirim email uji...');
      const nama = String(args.nama ?? '');
      const contoh = {
        salam: () => email.kirimSalamAkhirTahun({ ke, nama }),
        kode: () => email.kirimKodeMasuk({ ke, nama, kode: '998877', asal: { kota: 'Contoh', negara: 'ID', ip: '203.0.113.7' } }),
        masuk: () => email.kirimPeringatanMasukBaru({ ke, nama, perangkat: 'Chrome di Android', lokasi: 'Contoh, Indonesia', ip: '203.0.113.7' }),
      }[args.template];
      const hasil = contoh
        ? await contoh()
        : await email.kirimEmailResetSandi({ ke, nama: 'Uji Konfigurasi', token: 'contoh-token-uji-konfigurasi' });

      console.log('');
      if (hasil.ok) {
        console.log(`  ✅ Email terkirim lewat ${hasil.penyedia}`);
        if (hasil.id) console.log(`     ID pesan: ${hasil.id}`);
        console.log('');
        console.log('  Periksa kotak masuk (dan folder spam). Kalau email tidak');
        console.log('  sampai, periksa DNS domain pengirim: SPF dan DKIM harus ada.');
        console.log('');
        return 0;
      }

      console.error(`  ❌ Gagal: ${hasil.error}`);
      console.log('');
      console.log('  Penyebab umum:');
      console.log('    • Resend tanpa domain: tujuan HARUS email yang dipakai');
      console.log('      mendaftar Resend (batasan mode uji)');
      console.log('    • Cloudflare: domain belum di-onboard untuk Email Sending');
      console.log('    • Token kurang izin Email Sending');
      console.log('');
      return 1;
    }

    case 'promosi': {
      const { KAMPANYE, penerimaPromosi, kirimKampanye } = await import('./promosi.mjs');
      const kampanye = String(args.kampanye ?? '');
      if (!KAMPANYE[kampanye]) {
        console.error(`--kampanye harus salah satu dari: ${Object.keys(KAMPANYE).join(', ')}`);
        return 1;
      }
      if (args.kirim !== true) {
        console.log(`  ${penerimaPromosi(kampanye).length} akun akan menerima ${kampanye}. Tambahkan --kirim untuk mengirim.`);
        return 0;
      }
      const r = await kirimKampanye(kampanye);
      console.log(`  ${r.terkirim} terkirim, ${r.dilewati} dilewati, ${r.gagal} gagal`);
      return r.gagal ? 1 : 0;
    }

    case 'akun': {
      const aksi = String(args.aksi ?? '').toLowerCase();
      const email = String(args.email ?? '').trim();
      if (!email) { console.error('--email wajib diisi'); return 1; }

      const pengguna = segarkanStatusAkun(cariPengguna(email));
      if (!pengguna) { console.error(`Akun ${email} tidak ditemukan.`); return 1; }

      const cetak = (akun) => {
        const r = ringkasanPembatasan(akun);
        console.log('');
        console.log('  Akun     :', akun.email);
        console.log('  Status   :', akun.status);
        if (r) {
          console.log('  Rujukan  :', r.rujukan || '—');
          console.log('  Alasan   :', r.alasan || '—');
          console.log('  Berakhir :', r.berakhir_pada ? fmt(r.berakhir_pada) : 'sampai dicabut');
          console.log('  Bisa masuk:', r.bisa_masuk ? 'ya' : 'tidak');
        }
        console.log('');
      };

      if (aksi === 'lihat' || !aksi) { cetak(pengguna); return 0; }

      if (aksi === 'pulihkan') {
        const { diubah } = cabutPembatasan(pengguna.id);
        if (!diubah) { console.error(`Akun ${email} tidak sedang dibatasi (status: ${pengguna.status}).`); return 1; }
        recordEvent({ action: 'akun_pembatasan_dicabut', outcome: 'ok', detail: pengguna.status });
        cetak(cariPengguna(email));
        return 0;
      }

      const STATUS = { batasi: 'dibatasi', tangguhkan: 'ditangguhkan', blokir: 'diblokir' };
      const status = STATUS[aksi];
      if (!status || !STATUS_PEMBATASAN.includes(status)) {
        console.error(`--aksi tidak dikenal: ${aksi}. Pilih lihat, batasi, tangguhkan, blokir, atau pulihkan.`);
        return 1;
      }
      const alasan = String(args.alasan ?? '').trim();
      if (!alasan) {
        // Pemilik akun membaca alasan ini di layar status. Pembatasan tanpa
        // alasan memaksa orang menebak, dan tebakannya berakhir di antrean
        // dukungan.
        console.error('--alasan wajib diisi: kalimat ini ditampilkan ke pemilik akun.');
        return 1;
      }
      const hari = args.hari ? Number(args.hari) : 0;
      if (status === 'ditangguhkan' && !(hari > 0)) {
        console.error('--hari wajib untuk penangguhan. Untuk penghentian permanen pakai --aksi blokir.');
        return 1;
      }
      const sampai = hari > 0 ? Date.now() + hari * 24 * 60 * 60 * 1000 : null;

      const hasil = terapkanPembatasan({ userId: pengguna.id, status, alasan, sampai });
      if (!hasil.diubah) {
        console.error(`Status akun ${email} tidak bisa diubah (status sekarang: ${pengguna.status}).`);
        return 1;
      }
      recordEvent({
        action: 'akun_dibatasi', outcome: status,
        detail: `${hasil.rujukan}${hari > 0 ? ` ${hari}h` : ''}`.slice(0, 120),
      });
      cetak(cariPengguna(email));
      if (!keteranganStatus(status).bisaMasuk) {
        console.log(`  Sesi diputus: ${hasil.sesi_diputus}`);
        console.log('');
      }
      return 0;
    }

    default:
      console.error(`Perintah tidak dikenal: ${cmd}`);
      usage();
      return 1;
  }
}

process.exit(await main());
