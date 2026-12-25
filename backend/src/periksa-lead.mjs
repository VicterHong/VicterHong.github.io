/** Isian formulir permintaan yang harus benar sebelum disimpan. Mengembalikan nama kolom yang salah. */
export function periksaLead(body, { usahaWajib = true } = {}) {
  const isi = (kunci) => String(body[kunci] ?? '').trim();
  const berhuruf = (teks) => teks.length >= 3 && /\p{L}/u.test(teks);
  const salah = [];
  if ((isi('company') || usahaWajib) && !berhuruf(isi('company'))) salah.push('company');
  if (!berhuruf(isi('name')) || /\d/.test(isi('name'))) salah.push('name');
  if (!isi('budget_range')) salah.push('budget_range');
  if (!isi('urgency')) salah.push('urgency');
  if (isi('message').length < 10) salah.push('message');
  return salah;
}
