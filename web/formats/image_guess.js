// What a study's images, as ImageJ saved them, let a study's settings be guessed from (req/setup/guess): what the first bytes of
// each say of its channels, its slices and its scale, and what they say together.
"use strict";
import { readHead, seriesIn } from "./tiff_file.js";
import { headerUnits } from "./length_units.js";
import { lutColour, MOST } from "./image_open.js";
/** @import { FileChannel } from "./channels.js" */

/**
 * What one image says: its channels, as many slices, the µm its pixels are wide and its slices apart, null where it does not say,
 * and the name its microscope gave it
 * @typedef {{ channels: FileChannel[], slices: number, um: number | null, spacing: number | null, series: string }} HeadFacts
 */
/**
 * What the images say together. channels: those of most images; spacing: the z-step the stacks state most, STEP where none states one, null with no stack; words: those most images'
 * names share; stacks: how many images are stacks; sizes: the pixel sizes, the commonest
 * first, um null for the images that give none, each with its images
 * @typedef {{
 *   channels: FileChannel[], spacing: number | null, words: string[], stacks: number,
 *   sizes: { um: number | null, ids: string[] }[],
 * }} Guess
 */

// the bytes of an image's start that hold all this in an ImageJ TIFF, whose header and labels come before its pixels
export const HEAD = 65536;
// the µm between slices guessed where no file says: what the 3D view takes too
const STEP = 1;

// null for a file ImageJ did not save, or whose header is not at its start
/**
 * @param {ArrayBuffer} start
 * @returns {HeadFacts | null}
 */
export function headFacts(start) {
  const head = readHead(new Uint8Array(start));
  if (!head) return null;
  const { ij, meta, tags, names } = head, units = headerUnits(ij), x = tags[282]?.[0], rgb = /** @type {number} */ (tags[277]?.[0]) >= 3;
  const C = rgb ? 3 : Math.min(MOST, +ij.channels || 1), T = +ij.frames || 1, luts = meta.luts || [];
  const step = Math.abs(Number(ij.spacing)) || null;
  return {
    channels: Array.from({ length: C }, (_, k) => {
      const name = names[k], colour = luts[k] ? lutColour(luts[k]) : null;
      return { ...(name ? { name } : {}), ...(colour ? { colour } : {}) };
    }),
    slices: +ij.slices || Math.max(1, Math.floor((+ij.images || 1) / (C * T))),
    um: units.across && x && x[0] ? (x[1] / x[0]) * units.across : null,
    spacing: units.deep && step ? step * units.deep : null,
    series: seriesIn(meta.labels) || "",
  };
}

// a size to the four digits a file's fractions hold, so that one scale written two ways is one size
const rounded = (/** @type {number} */ um) => Number(um.toPrecision(4));

// each value given with how many times, the commonest first
/** @template T @param {T[]} values @returns {[T, number][]} */
function counted(values) {
  const /** @type {Map<T, number>} */ n = new Map();
  for (const v of values) n.set(v, (n.get(v) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
}

/**
 * @param {(HeadFacts & { id: string })[]} images
 * @returns {Guess}
 */
export function guessFrom(images) {
  const stacks = images.filter((i) => i.slices > 1), count = counted(images.map((i) => i.channels.length))[0]?.[0] ?? 0;
  const like = images.filter((i) => i.channels.length === count);
  // what more than half of the images of so many channels say of a channel
  const agreed = (/** @type {number} */ k, /** @type {"name" | "colour"} */ key) => {
    const [value, n] = counted(like.map((i) => i.channels[k][key]))[0];
    return value && n > like.length / 2 ? { [key]: value } : {};
  };
  const steps = counted(stacks.flatMap((i) => (i.spacing ? [rounded(i.spacing)] : [])));
  const words = counted(images.flatMap((i) => [...new Set(i.series.split(/[\s_,;]+/).filter((w) => w.length > 1))]));
  const /** @type {Map<number | null, string[]>} */ sizes = new Map();
  for (const i of images) { const um = i.um && rounded(i.um); sizes.set(um, [...(sizes.get(um) || []), i.id]); }
  return {
    channels: Array.from({ length: count }, (_, k) => ({ ...agreed(k, "name"), ...agreed(k, "colour") })),
    spacing: stacks.length ? steps[0]?.[0] ?? STEP : null,
    words: words.filter(([, n]) => n > images.length / 2).map(([w]) => w),
    stacks: stacks.length,
    sizes: [...sizes].map(([um, ids]) => ({ um, ids })).sort((a, b) => b.ids.length - a.ids.length),
  };
}
