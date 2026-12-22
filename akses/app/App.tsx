import { useState } from 'react';
import {
  RELEASE,
  copySummary,
  discount,
  money,
  perMonth,
  useCopyTimer,
  usePenawaran,
  type Penawaran,
  type PlanId,
} from './data';

const PLANS: PlanId[] = ['year', 'lifetime'];

/**
 * Daftar harga akses 3D. Kepala halaman, navigasi dan footer ada di
 * akses/index.html supaya sama dengan halaman lain dan tetap terbaca tanpa
 * JavaScript. Harga serta ketentuan hanya berasal dari akses/data/penawaran.json.
 */
export default function App() {
  const { state, reload } = usePenawaran();

  if (state.phase === 'loading') {
    return <p className="passes-plain" role="status">Memuat harga.</p>;
  }
  if (state.phase === 'error') {
    return (
      <div className="passes-plain" role="alert">
        <h2>Harga belum bisa dimuat</h2>
        <p>Periksa koneksi Anda, lalu coba lagi.</p>
        <button type="button" onClick={reload}>Coba lagi</button>
      </div>
    );
  }
  return (
    <>
      <Order data={state.data} />
      <Policy data={state.data} />
    </>
  );
}

function Order({ data }: { data: Penawaran }) {
  const [selected, setSelected] = useState<PlanId>('lifetime');
  const [copied, setCopied] = useState(false);
  const timer = useCopyTimer();
  const chosen = data.plans[selected];

  return (
    <section className="passes-order" aria-labelledby="paket">
      <fieldset>
        <legend id="paket">Pilih masa akses</legend>
        {PLANS.map((id) => {
          const plan = data.plans[id];
          const monthly = perMonth(plan);
          return (
            <label key={id} className="pass">
              <input type="radio" name="paket" value={id} checked={selected === id} onChange={() => setSelected(id)} />
              <span className="pass-name">{plan.name}</span>
              <span className="pass-price">{money(plan.idr)}</span>
              <span className="pass-note">
                {plan.tagline}
                {monthly ? ` Setara ${money(monthly)} per bulan.` : ''}
              </span>
              {discount(plan) > 0 && (
                <span className="pass-before">
                  <span className="sr-only">Harga awal </span>
                  <s>{money(plan.anchorIdr)}</s>
                </span>
              )}
            </label>
          );
        })}
      </fieldset>

      <div className="pass-slip">
        <p className="pass-state">Belum dibuka</p>
        <h2>{chosen.name}</h2>
        <ul>
          {chosen.points.map((point) => <li key={point}>{point}</li>)}
        </ul>
        <dl>
          <div><dt>Harga</dt><dd>{money(chosen.idr)}</dd></div>
          <div><dt>Biaya QRIS</dt><dd>Ditanggung VIVASTIC</dd></div>
          <div className="pass-total"><dt>Total</dt><dd>{money(chosen.idr)}</dd></div>
        </dl>
        {/* Alasan ditulis sebelum tombol, supaya tombol mati tidak terasa rusak. */}
        <p>{RELEASE.closedReason}</p>
        <button className="ink-fill" type="button" disabled>{RELEASE.closedCta}</button>
        <button type="button" onClick={() => copySummary(data, selected, setCopied, timer)}>
          Salin rincian harga
        </button>
        <span className="sr-only" role="status">{copied ? 'Rincian harga disalin.' : ''}</span>
        {copied && <span className="pass-copied" aria-hidden="true">Tersalin</span>}
      </div>
    </section>
  );
}

function Policy({ data }: { data: Penawaran }) {
  return (
    <section className="passes-policy" aria-labelledby="ketentuan">
      <h2 id="ketentuan">Ketentuan pembelian</h2>
      <div>
        <dl>
          {data.policy.lines.map((line) => (
            <div key={line.title}><dt>{line.title}</dt><dd>{line.body}</dd></div>
          ))}
        </dl>
        <p>
          Harga dalam rupiah. Baca juga <a href="/syarat#layanan">ketentuan layanan</a>.
          Untuk pesanan yang sudah ada, <a href="/pesanan">periksa nomor pesanan</a>.
        </p>
      </div>
    </section>
  );
}
