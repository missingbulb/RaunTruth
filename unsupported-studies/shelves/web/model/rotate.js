// A picture, RGBA as ImageData holds it ({width, height, data}), turned in quarter turns.

/** @typedef {{ readonly width: number, readonly height: number, readonly data: Uint8ClampedArray<ArrayBuffer> }} Picture */

// k quarter turns clockwise
/**
 * @param {Picture} im
 * @param {number} k
 * @returns {Picture}
 */
export function rotate(im, k) {
  k = ((k % 4) + 4) % 4;
  if (!k) return im;
  const { width: w, height: h, data } = im, W = k === 2 ? w : h, H = k === 2 ? h : w, out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = k === 1 ? h - 1 - y : k === 2 ? w - 1 - x : y, Y = k === 1 ? x : k === 2 ? h - 1 - y : w - 1 - x, s = (y * w + x) * 4, d = (Y * W + X) * 4;
    out[d] = data[s]; out[d + 1] = data[s + 1]; out[d + 2] = data[s + 2]; out[d + 3] = data[s + 3];
  }
  return { width: W, height: H, data: out };
}
