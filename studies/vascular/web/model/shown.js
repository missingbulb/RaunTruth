// What a snapshot of the page shows of the vessel model, with no page: which viewer is on show, the walk's item marked on
// it, the points to drag, and all that its drawing follows (vessel_gltf.js, flat_vessels.js).
import { HANDLES_ZOOM, SAMPLES, samples } from './drawing.js';
import * as Mo from './model.js';
import { hitOf } from './picks.js';
import { walkOf } from './io.js';
import { taskMark } from './walk.js';
/** @import { VascularSnapshot } from "../vascular_shell.js" */
/** @import { Model, Place } from "./model.js" */
/** @import { MarkItem, On, RimDrag } from "./walk.js" */
/** @import { How } from "./vessel_gltf.js" */

// The model on show, the curated ground truth shown read-only before the log's; and the same as a drag previews it
/** @param {VascularSnapshot} s */
export const shownNow = (s) => s.read ?? s.shown;

// The stack in 3D as the view shows it: how far apart its slices are, its colouring by depth, whether it is drawn in 3D
/** @typedef {{ readonly solid: boolean, readonly zUm: number, readonly palette: string | null, colourAt(z: number): string | null }} Stacked */
// What a gesture under way draws beside the model's preview: the point dragged, the line drawn, and a rim's dot
/** @typedef {{ moving: number | null, band: readonly [Place, Place] | null, rim: RimDrag | null }} Hand */

// the zooms, in times the whole stack, the drawing in 3D changes at, and those of the flat view, screen pixels to one
export const ZOOMS_3D = Object.freeze([1, 1.5, 2, 3, 4, 6, 8, 12, 16]), ZOOMS = Object.freeze([.25, .5, 1, 2, 4, 8, 16]);
// how many of a screen's pixels the whole stack is about as wide as
const ACROSS = 900;

// the palette a stack coloured by depth is in, by the first of its colours; null for none known
/** @param {readonly (readonly number[])[] | undefined} stops */
export function paletteOf(stops) {
  const near = (/** @type {readonly number[]} */ rgb) => !!stops && rgb.every((v, k) => Math.abs(v - stops[0][k]) < .02);
  return Object.entries(FIRST).find(([, rgb]) => near(rgb))?.[0] ?? null;
}
/** @type {{ readonly [palette: string]: readonly number[] }} */
const FIRST = Object.freeze({ turbo: [.273, .401, .924], viridis: [.267, .004, .329], plasma: [.051, .031, .529], cool: [0, 1, 1] });

// whether the points are handles: annotating, in a tile open or once zoomed in
/** @param {VascularSnapshot} s @param {boolean} flat */
const handles = (s, flat) => { const { area, submit } = walkOf(s); return s.ui.tagging && ((area != null && !submit) || ((flat ? s.page.zoomed : s.page.zoomed3d)?.past ?? 0) >= HANDLES_ZOOM); };

/** @typedef {{ flat: boolean, m: Model, how: How, item: MarkItem | null }} Shown flat: whether the flat viewer is on show */
/** @param {VascularSnapshot} s @param {On} on @param {Stacked} stack @param {Hand} hand @returns {Shown | null} null with no model */
export function shownOf(s, on, stack, hand) {
  const m = shownNow(s), { page, ui } = s, flat = page.flat || !stack.solid;
  if (!m || !page.image) return null;
  const zoom = (flat ? page.zoomed : page.zoomed3d)?.zoom || 1, { item, box } = taskMark(s.result, walkOf(s), ui.tagging, hand.rim, on);
  const inBox = (/** @type {number} */ i) => { const { x, y } = samples(m, i)[SAMPLES >> 1]; return !!box && x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1; };
  const task = ui.tagging ? new Set(item?.segments ?? (box ? m.segments.map((_, i) => i).filter(inBox) : [])) : undefined;
  const over = page.imageView !== 'alone', hovered = flat ? null : hitOf(m, ui.hover, null, stack.zUm), r = hovered && radiusAt(m, hovered);
  return { flat, m, item, how: {
    look: (key) => page.looks[key]?.colour ?? '#ffffff', over, palette: stack.palette, byDepth: stack.colourAt(0) ? (z) => stack.colourAt(z) ?? '#ffffff' : null,
    zUm: stack.zUm, perScreen: flat ? 1 / zoom : page.image.W / ACROSS / zoom, widths: page.toggles['m-widths'] ?? true, editing: ui.tagging, task,
    handles: handles(s, flat), moving: hand.moving, item, said: r ? { id: /** @type {string} */ (ui.hover), label: `⌀ ${(2 * r).toFixed(1)} µm` } : null, area: box, band: hand.band } };
}
/** @param {Model} m @param {import("./drawing.js").Hit} h */
const radiusAt = (m, h) => (h.node != null ? m.nodes.get(h.node)?.r : Mo.curvePoint(m, h.segment, h.t).r) ?? null;

// the elements of the item the walk asks, by name: the one selected first, the others lit beside it
/** @param {Model | null} m @param {MarkItem | null} item @returns {string[]} */
export const itemNames = (m, item) => (!m || !item ? [] : item.segments ? item.segments.flatMap((i) => (m.segments[i] ? [`s${m.segments[i].id}`] : [])) : [`p${item.node}`]);
