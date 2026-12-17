// A book's text as the page draws it over the book on the photo (req/shelves/books/text): which lines, where, how big and
// at what angle, and the backing it sits on, picked against the photo's own colours. Plain data in, data out.

/** @import { Fields, Point } from "../model/gt_actions.js" */
/** @typedef {{ readonly back: string, readonly ink: string }} Backing */

/** @type {readonly (keyof Fields)[]} */
const ORDER = ["title", "author", "publisher", "volume", "library"];
// a line's height and a letter's mean width, in font sizes
const LINE = 1.25, CHAR = 0.6;
// the share of the book's box the block may fill across it and along it
const ACROSS = 0.8, ALONG = 0.9;
// a line after the title is drawn only while every line stays at least this share of the book's length high
const LEGIBLE = 1 / 40;

// the book's text, a line a field: the title first, then each other field read, none empty
/**
 * @param {{ readonly fields?: Fields, readonly text?: string }} b
 * @returns {string[]}
 */
export function lines(b) {
  if (!b.fields) return b.text ? [b.text] : [];
  return /** @type {string[]} */ (ORDER.map((k) => /** @type {Fields} */ (b.fields)[k]).filter(Boolean));
}

// where the block goes: at, the middle of the book; angle, degrees clockwise, the way its text runs on the photo as
// the reader read it (turn quarter turns clockwise made it read across), never upside down; size, the font's; lines,
// those that fit; step, from one line to the next; width and height, the block's, in the photo's pixels
/**
 * @param {readonly Point[]} corners
 * @param {number | undefined} turn
 * @param {readonly string[]} texts
 * @returns {{ at: Point, angle: number, size: number, lines: string[], step: number, width: number, height: number }}
 */
export function placement(corners, turn, texts) {
  const [a, b, c, d] = corners;
  const u = [(b[0] - a[0] + c[0] - d[0]) / 2, (b[1] - a[1] + c[1] - d[1]) / 2];
  const v = [(d[0] - a[0] + c[0] - b[0]) / 2, (d[1] - a[1] + c[1] - b[1]) / 2];
  const k = (((turn || 0) % 4) + 4) % 4, run = [u, [-v[0], -v[1]], [-u[0], -u[1]], v][k];
  let angle = (Math.atan2(run[1], run[0]) * 180) / Math.PI;
  if (angle > 90) angle -= 180; else if (angle < -90) angle += 180;
  angle = Math.round(angle * 10) / 10 || 0;
  const along = Math.hypot(...run), across = Math.hypot(...(k % 2 ? u : v));
  /** @type {Point} */
  const at = [corners.reduce((s, p) => s + p[0], 0) / 4, corners.reduce((s, p) => s + p[1], 0) / 4];
  /** @type {(n: number) => number} */
  const sizeFor = (n) => Math.min((across * ACROSS) / (LINE * n), (along * ALONG) / (CHAR * Math.max(1, ...texts.slice(0, n).map((t) => t.length))));
  let n = Math.min(1, texts.length);
  while (n < texts.length && sizeFor(n + 1) >= along * LEGIBLE) n++;
  const size = n ? sizeFor(n) : 0, pad = size * 0.3, shown = texts.slice(0, n);
  const width = Math.min(along, CHAR * size * Math.max(0, ...shown.map((t) => t.length)) + pad), height = Math.min(across, LINE * size * n + pad);
  return { at, angle, size, lines: shown, step: LINE * size, width, height };
}

// the backings the text may sit on, each dark under light ink, so the text reads on it whatever the photo
/** @type {readonly Backing[]} */
export const BACKINGS = [{ back: "#0d2b5c", ink: "#fff" }, { back: "#00433d", ink: "#fff" }, { back: "#5c1a0d", ink: "#fff" }];
// two colours read apart when the cosine of the angle between them, as RGB, is under this
const APART = 0.9;
// a backing is taken while fewer than this share of the photo's lit pixels carry its hue
const MARGIN = 0.05;
// a pixel darker than this, at its brightest channel, carries no hue to speak of
const DARK = 24;
/** @type {(h: string) => number[]} */
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** @type {(p: readonly number[], q: readonly number[]) => number} */
const cos = (p, q) => (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (Math.hypot(...p) * Math.hypot(...q) || 1);

// the backing for a photo, given as RGBA bytes: the first whose hue too few of its pixels carry, else the one fewest do
/**
 * @param {Uint8ClampedArray} data
 * @returns {Backing}
 */
export function backing(data) {
  const hues = BACKINGS.map((b) => rgb(b.back)), carry = hues.map(() => 0);
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) {
    const p = [data[i], data[i + 1], data[i + 2]];
    if (Math.max(...p) < DARK) continue;
    lit++;
    hues.forEach((h, j) => { if (cos(p, h) >= APART) carry[j]++; });
  }
  const j = carry.findIndex((n) => n < MARGIN * Math.max(lit, 1));
  return BACKINGS[j >= 0 ? j : carry.indexOf(Math.min(...carry))];
}
