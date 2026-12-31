// A picture a study draws of an image's pixels (req/shell/study/sandbox/drawings/mask), a byte each: 0 for clear, or the
// place of its look, from 1, among the colours that come with it.
import { refused, WHY } from "./plain_data.js";

/** @typedef {{ w: number, h: number, bytes: Uint8Array, palette: readonly { colour: string, alpha: number }[] }} Mask alpha: how much of the image it covers, 0 to 1 */

// its pixels as a canvas takes them, refused where it is not that image's or a byte has no look
/** @param {Mask} mask @param {{ W: number, H: number }} image @returns {Uint8ClampedArray<ArrayBuffer>} */
export function maskPixels({ w, h, bytes, palette }, { W, H }) {
  const no = () => refused(WHY.MALFORMED);
  if (w !== W || h !== H || bytes.length !== w * h) throw no();
  const looks = new Uint8Array(4 * (palette.length + 1));
  palette.forEach(({ colour, alpha }, k) => {
    if (!/^#[\da-fA-F]{6}$/.test(colour) || !(alpha >= 0 && alpha <= 1)) throw no();
    looks.set([1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)).concat(Math.round(alpha * 255)), 4 * (k + 1));
  });
  const four = new Uint32Array(looks.buffer), pixels = new Uint32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) { const b = bytes[i]; if (b > palette.length) throw no(); pixels[i] = four[b]; }
  return new Uint8ClampedArray(pixels.buffer);
}
