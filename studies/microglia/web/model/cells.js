// The Microglia Finder's cells as its page reads them: a cell by its id, the cell at a point, the field its areas cut,
// and the GT action each of the tagger's words on a cell or an area is.
import { SOMA, nextAdded } from "./gt_actions.js";

const NONE = Object.freeze([]);
export const cellsOf = (model) => model?.cells ?? NONE;

// a cell's radius, about a soma's where it gives none
export const radius = (c) => c.r ?? SOMA;

export const cell = (model, id) => (id == null || !model ? null : model.cells.find((c) => c.id === id) ?? null);

// the cell nearest a point of the image, within reach of its soma
export function cellAt(model, [x, y], reach) {
  let best = null, near = Infinity;
  for (const c of cellsOf(model)) { const d = Math.hypot(c.x - x, c.y - y); if (d <= radius(c) + reach && d < near) { best = c; near = d; } }
  return best;
}

// The image cut into the shell's areas, n each way (areas: the shell's place, areaAt and box at n), for an image W × H:
// {n, count, areaOf(point), box(a)}, a box in whole pixels, as a pixel is in the area its column and row fall in; null
// while there is no image or no count
export function fieldOf(areas, n, image) {
  if (n == null || !image?.W || !image?.H) return null;
  const { W, H } = image;
  return Object.freeze({ n, count: n * n, W, H, areaOf: (p) => areas.areaAt(p.x / W, p.y / H), box: (a) => areas.box(a, W, H).map(Math.ceil) });
}

// whether (x, y) lies in area a of the field, or on the image where a is null
export function inArea(field, a, x, y) {
  if (!field || x < 0 || y < 0 || x >= field.W || y >= field.H) return false;
  if (a == null) return true;
  const [x0, y0, x1, y1] = field.box(a);
  return x >= x0 && x < x1 && y >= y0 && y < y1;
}

// the image a run and a blank file name, from the shell's state
export const imageOf = (st) => ({ name: st.fileName, sha256: st.sha, width: st.W, height: st.H, um_per_px: st.um || null });

// the tagger's word on a cell: "yes", "no" or null to take it back
export const verdict = (id, v) => ({ type: v === "yes" ? "approve" : v === "no" ? "reject" : "undecide", cell: id });
// a cell added at (x, y): the tagger's own, approved as it is added
const r1 = (v) => Math.round(v * 10) / 10;
export const added = (model, x, y) => ({ type: "add", cell: nextAdded(model), to: [r1(x), r1(y)] });
// area a checked for missed cells
export const checked = (field, a) => ({ type: "check-area", area: a, grid: field.n, box: field.box(a), on: true });
