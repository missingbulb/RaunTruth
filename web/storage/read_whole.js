// A download read to its last byte, told as it comes in: onChunk(buffer, got, total) as each piece arrives, the bytes so far at the
// start of buffer; total: how many are to come, null where the store does not say.
"use strict";
/** @import { CallEnd, OnChunk } from "./store_contract.js" */

/** @param {Response} r @param {string} name @param {number | null} total @param {{ end: CallEnd, onChunk?: OnChunk }} told @returns {Promise<ArrayBuffer>} */
export async function readWhole(r, name, total, { end, onChunk }) {
  if (!r.body) return r.arrayBuffer();
  let buf = new ArrayBuffer(total || 1 << 20), got = 0;
  for (const reader = r.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > buf.byteLength) {
      const more = new ArrayBuffer(Math.max(2 * buf.byteLength, got + value.length));
      new Uint8Array(more).set(new Uint8Array(buf, 0, got)); buf = more;
    }
    new Uint8Array(buf, got).set(value); got += value.length;
    if (total) end.says?.(`${name} · ${Math.min(100, Math.floor((100 * got) / total))}%`);
    onChunk?.(buf, got, total);
  }
  return got === buf.byteLength ? buf : buf.slice(0, got);
}
