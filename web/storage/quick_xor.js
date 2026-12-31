// QuickXorHash, the sum Microsoft says of a file's contents (req/shell/drive/save-check): each byte put into 160 bits by XOR, 11 bits
// further on than the one before, then the length put over the last 64; said in base64.
// https://learn.microsoft.com/en-us/onedrive/developer/code-snippets/quickxorhash
"use strict";

// after this many bytes one falls on the bits of the first again
const ROUND = 160, STEP = 11, BITS = 160;

/** @param {Uint8Array} bytes @returns {string} */
export function quickXor(bytes) {
  const lanes = new Uint8Array(ROUND), words = new Uint32Array(lanes.buffer), sum = new Uint8Array(BITS / 8);
  const whole = bytes.length - (bytes.length % ROUND);
  if (bytes.byteOffset % 4 === 0) {
    const all = new Uint32Array(bytes.buffer, bytes.byteOffset, whole / 4), wide = words.length;
    for (let at = 0; at < all.length; at += wide) for (let k = 0; k < wide; k++) words[k] ^= all[at + k];
  } else for (let k = 0; k < whole; k++) lanes[k % ROUND] ^= bytes[k];
  for (let k = whole; k < bytes.length; k++) lanes[k - whole] ^= bytes[k];
  for (let k = 0; k < ROUND; k++) {
    const bit = (k * STEP) % BITS, at = bit >> 3, by = bit & 7;
    sum[at] ^= lanes[k] << by;
    sum[(at + 1) % sum.length] ^= lanes[k] >> (8 - by);
  }
  for (let k = 0, left = bytes.length; k < 8; k++, left = Math.floor(left / 256)) sum[sum.length - 8 + k] ^= left & 255;
  return btoa(String.fromCharCode(...sum));
}
