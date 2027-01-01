// What a snapshot of the page shows of the vessel model, with no page: which viewer is on show, the walk's item marked on
// it, the points to drag, and all that its drawing follows (vessel_gltf.js, flat_vessels.js).
import { HANDLES_ZOOM, SAMPLES, samples, visible, waiting } from './drawing.js';
import { vesselOf } from './flat_vessels.js';
import * as Mo from './model.js';
import { hitOf, segmentName } from './picks.js';
import { modelIn, walkOf } from './io.js';
import { umPerPixel } from './stack_reads.js';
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
/** @typedef {{ moving: number | null, band: readonly [Place, Place] | null, loose: boolean, onto: string | null, rim: RimDrag | null }} Hand loose: the line drawn starts where the model has nothing; onto: what letting go would join */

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

// whether the points are handles: annotating, in a tile alone in view or once zoomed in
/** @param {VascularSnapshot} s @param {boolean} flat */
const handles = (s, flat) => { const { area, submit } = walkOf(s); return s.ui.tagging && ((s.page.framed && area != null && !submit) || ((flat ? s.page.zoomed : s.page.zoomed3d)?.past ?? 0) >= HANDLES_ZOOM); };

/** @typedef {{ flat: boolean, m: Model, how: How, item: MarkItem | null }} Shown flat: whether the flat viewer is on show */
/** @param {VascularSnapshot} s @param {On} on @param {Stacked} stack @param {Hand} hand @returns {Shown | null} null with no model */
export function shownOf(s, on, stack, hand) {
  const m = shownNow(s), { page, ui } = s, flat = page.flat || !stack.solid;
  if (!m || !page.image) return null;
  const zoom = (flat ? page.zoomed : page.zoomed3d)?.zoom || 1, { item, box } = taskMark(modelIn(s), walkOf(s), ui.tagging, hand.rim, on);
  const inBox = (/** @type {number} */ i) => { const { x, y } = samples(m, i)[SAMPLES >> 1]; return !!box && x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1; };
  const task = ui.tagging ? new Set(item?.segments ?? (box ? m.segments.map((_, i) => i).filter(inBox) : [])) : undefined;
  const over = page.imageView !== 'alone', told = hand.onto ?? (hand.moving === null ? ui.hover : null), hovered = flat ? null : hitOf(m, told, null, stack.zUm), held = hand.moving === null || Mo.degrees(m, visible).get(hand.moving) === 1 ? null : { node: hand.moving };
  return { flat, m, item, how: {
    look: (key) => page.looks[key]?.colour ?? '#ffffff', over, palette: stack.palette, byDepth: stack.colourAt(0) ? (z) => stack.colourAt(z) ?? '#ffffff' : null,
    zUm: stack.zUm, um: umPerPixel(m, page.image), perScreen: flat ? 1 / zoom : page.image.W / ACROSS / zoom, widths: page.toggles['m-widths'] ?? true, editing: ui.tagging, task,
    handles: handles(s, flat), moving: hand.moving, item, said: held ? widthsBeside(m, `p${hand.moving}`, held) : hovered && widthsBeside(m, /** @type {string} */ (told), hovered),
    pointed: flat && ui.hover !== null ? vesselOf(ui.hover) : null, area: box, within: page.framed ? box : null, band: hand.band, loose: hand.loose, drawingPx: page.looks.drawing?.width ?? 1 } };
}
// the width of what is pointed at, said beside it: a point's, or that of each place along a segment; null where it has none.
// The same for the same thing of the same model, so what it is said of is drawn once.
/** @type {WeakMap<object, How["said"] | null>} */
const besides = new WeakMap();
/** @param {Model} m @param {string} id @param {import("./drawing.js").Hit} h @returns {How["said"] | null} */
function widthsBeside(m, id, h) {
  const of = h.node != null ? Mo.nodesOf(m).get(h.node) : samples(m, h.segment);
  if (!of) return null;
  const had = besides.get(of);
  if (had !== undefined) return had;
  const labels = (Array.isArray(of) ? of : [of]).flatMap((p) => (p.r ? [{ at: p, text: `⌀ ${(2 * p.r).toFixed(1)} µm` }] : [])), said = labels.length ? { id, labels } : null;
  besides.set(of, said);
  return said;
}

// the segments lit with the one pointed at: the rest of a piece waiting for a verdict
/** @param {Shown | null} now @param {string | null} hover @param {boolean} tagging @returns {string[]} */
export function litWith(now, hover, tagging) {
  const h = now && !now.flat && tagging ? hitOf(now.m, hover) : null;
  return now && waiting(now.m, h) ? Mo.piece(now.m, /** @type {number} */ (h?.segment)).map((i) => segmentName(now.m, i)) : [];
}
