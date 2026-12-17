// The NoR Finder's channel display (req/shell/study/parts): the lab's TIFFs painted while they download (peek.js), and the
// file's channels in the study's order.
import "./peek.js";
/** @import { OpenedImage, Painter } from "../../../../web/study/study_contract.js" */

// the file's channels in the study's order, Nav, Caspr, DAPI (data/README.md): Caspr the one the file displays
// green, DAPI the other with the larger blobs, Nav the rest; none for a file not shaped so
/** @param {OpenedImage} im @returns {number[]} */
export function order(im) {
  if (im.channels.length !== 3) return [];
  const green = im.channels.map((c) => { const v = [1, 3, 5].map((i) => parseInt((c.colour || "#000000").slice(i, i + 2), 16)); return v.indexOf(Math.max(...v)) === 1 && Math.max(...v) > 0; });
  if (green.filter(Boolean).length !== 1) return [];
  const caspr = green.indexOf(true), others = [0, 1, 2].filter((k) => k !== caspr);
  const n = Math.ceil(im.H / 3), /** @type {(k: number) => number} */ area = (k) => NorPeek.blobArea(Float32Array.from(im.raw[k][0].subarray(0, im.W * n)), im.W, n);
  const [a, b] = others.map(area), dapi = a >= b ? others[0] : others[1], nav = a >= b ? others[1] : others[0];
  return [nav, caspr, dapi];
}

/** @returns {{ painter: Painter, order: typeof order }} */
export function mount() {
  return { painter: (canvas, shown, onSize) => NorPeek.painter(canvas, shown, onSize), order };
}
