// How a file's contents are told unchanged (req/shell/drive/save-check): by a sum the store says of them, its SHA-256 or one of
// the store's own kind. A listing's entry says its check where the store gives another than a SHA-256, written as its kind and the
// sum; the page works out the same kind of its own bytes, and no caller asks which it was. An image's SHA-256, by which its
// models and marks know it, is another thing, and stays sha.
"use strict";
import { quickXor } from "./quick_xor.js";

const QUICK = "quickxor:", BLOCKS = "blocks:", BLOCK = 4 * 1024 * 1024;
/** @param {ArrayBuffer} b */
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
/** @param {BufferSource} b */
const digest = (b) => crypto.subtle.digest("SHA-256", b);

// the check of a sum of 4 MB blocks: the SHA-256 of their SHA-256s, one after another
/** @param {string | null | undefined} sum @returns {string | null} */
export const blocksCheck = (sum) => (sum ? BLOCKS + sum : null);
// the check of a QuickXorHash
/** @param {string | null | undefined} sum @returns {string | null} */
export const quickCheck = (sum) => (sum ? QUICK + sum : null);
// the check an entry of the store says of its contents, null where it says none
/** @param {{ sha?: string | null, check?: string | null }} entry @returns {string | null} */
export const checkOf = (entry) => entry.check ?? entry.sha ?? null;
// the check of these bytes, of the same kind as another
/** @param {string} like @param {Uint8Array<ArrayBuffer>} bytes @returns {Promise<string>} */
export async function checkLike(like, bytes) {
  if (like.startsWith(QUICK)) return QUICK + quickXor(bytes);
  if (!like.startsWith(BLOCKS)) return hex(await digest(bytes));
  /** @type {Promise<ArrayBuffer>[]} */
  const sums = [];
  for (let at = 0; at < bytes.length; at += BLOCK) sums.push(digest(bytes.subarray(at, at + BLOCK)));
  const all = await Promise.all(sums), joined = new Uint8Array(32 * all.length);
  all.forEach((s, k) => joined.set(new Uint8Array(s), 32 * k));
  return BLOCKS + hex(await digest(joined));
}
