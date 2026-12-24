/** Menyusun satu PDF di utas terpisah, supaya permintaan lain tidak ikut menunggu. */
import { parentPort, workerData } from 'node:worker_threads';
import { susunBukti } from './pdf-bukti.mjs';
import { susunPdf } from './pdf-susun.mjs';

parentPort.postMessage(await (workerData.jenis === 'bukti' ? susunBukti : susunPdf)(workerData));
