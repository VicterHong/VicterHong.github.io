// Membalik lembar kalender seperti kertas: lembar dipotong menjadi beberapa
// pita bersarang, dan tiap pita menambah sedikit putaran pada pita di atasnya.
const PITA = 14;
const halus = t => t * t * (3 - 2 * t);

function buatKertas(lembar) {
  const tinggi = lembar.offsetHeight / PITA;
  const kertas = document.createElement('div');
  kertas.className = 'kertas';
  kertas.setAttribute('aria-hidden', 'true');
  kertas.inert = true;
  let induk = kertas;
  const pita = [];
  for (let i = 0; i < PITA; i++) {
    const ruas = document.createElement('div');
    ruas.className = 'ruas';
    ruas.style.top = i ? tinggi + 'px' : 0;
    ruas.style.height = tinggi + 'px';
    const muka = document.createElement('div');
    muka.className = 'muka';
    const salinan = lembar.cloneNode(true);
    salinan.style.marginTop = -tinggi * i + 'px';
    salinan.style.height = lembar.offsetHeight + 'px';
    const teduh = document.createElement('i');
    muka.append(salinan, teduh);
    const punggung = document.createElement('div');
    punggung.className = 'punggung';
    ruas.append(muka, punggung);
    induk.append(ruas);
    induk = ruas;
    pita.push({ ruas, teduh, punggung });
  }
  return { kertas, pita };
}

function lengkungkan(pita, t) {
  // Ujung bawah terangkat lebih dulu, lalu seluruh lembar ikut terbawa.
  const angkat = halus(Math.max(0, (t - .12) / .88)) * 168;
  const lengkung = Math.sin(Math.min(1, t * 1.12) * Math.PI) * 11;
  let sudut = 0, sebelum = 0;
  for (const [i, { ruas, teduh, punggung }] of pita.entries()) {
    const putar = i ? lengkung * (.35 + i / PITA) : angkat;
    sudut += putar;
    ruas.style.transform = 'rotateX(' + putar.toFixed(2) + 'deg)';
    const miring = Math.sin(Math.min(180, sudut) * Math.PI / 180);
    // Gradien menyambung dari pita di atasnya, jadi lipatannya tidak bergaris.
    teduh.style.background = 'linear-gradient(rgb(27 22 9 / ' + (sebelum * .46).toFixed(3) + '), rgb(27 22 9 / ' + (miring * .46).toFixed(3) + '))';
    sebelum = miring;
    punggung.style.filter = 'brightness(' + (1 - miring * .2).toFixed(3) + ')';
  }
}

/** maju: lembar lama dibuka ke atas. mundur: lembar baru turun menutup yang lama. */
export function balik(wadah, baru, maju) {
  const lama = wadah.querySelector('.lembar');
  const bergerak = maju ? lama : baru;
  if (maju) wadah.prepend(baru);
  else wadah.append(baru);
  const { kertas, pita } = buatKertas(bergerak);
  wadah.append(kertas);
  bergerak.style.visibility = 'hidden';
  const bayangan = document.createElement('i');
  bayangan.className = 'bayangan';
  (maju ? baru : lama).append(bayangan);

  const durasi = 860;
  const mulai = performance.now();
  return new Promise(selesai => {
    function gambar(kini) {
      const p = Math.min(1, (kini - mulai) / durasi);
      const t = maju ? p : 1 - p;
      lengkungkan(pita, t);
      bayangan.style.opacity = ((1 - t) * .34).toFixed(3);
      kertas.style.opacity = t > .74 ? Math.max(0, 1 - (t - .74) / .2).toFixed(3) : 1;
      if (p < 1) return requestAnimationFrame(gambar);
      kertas.remove();
      bayangan.remove();
      lama.remove();
      baru.style.visibility = '';
      selesai();
    }
    requestAnimationFrame(gambar);
  });
}
