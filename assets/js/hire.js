/* Halaman ini juga dipakai sebagai CV cetak. Susunannya ada di hire.css. */
const cetak = document.getElementById('hireCetak');
cetak.addEventListener('click', () => print());
cetak.hidden = false;
