// src/core/jobQueue.js
// ADAPTOR UNTUK SISTEM SARAF BULLMQ v1.2

import { add } from './queue.js';

/**
 * Fungsi adaptor untuk menjaga kompatibilitas dengan arsitektur lama.
 * Semua panggilan ke 'addJob' sekarang akan dialihkan ke sistem antrean BullMQ yang superior.
 * @param {string} type - Nama/jenis pekerjaan (misal: 'generate_new_feature').
 * @param {object} data - Payload atau data yang dibutuhkan oleh pekerjaan.
 * @param {object} options - Opsi lanjutan untuk BullMQ (misal: delay, priority).
 */
export function addJob(type, data, options) {
  add(type, data, options);
}
