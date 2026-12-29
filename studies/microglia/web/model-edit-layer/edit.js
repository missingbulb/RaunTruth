// The Microglia Finder's model edit layer (req/shell/study/parts): while annotating, a cell the finder missed added where
// the tagger clicks in the walk's area, outlined by the brightest paths from there (model/grow.js); and with an outline
// tool on (req/microglia/truth/outline-tools), the walk's cell's outline changed by it, each change one GT action: Brush,
// a stroke painting pixels in; Erase, a stroke taking them out, the cell keeping only what stays joined to its soma, so a
// stroke across a process cuts it off. No tool paints over another cell's pixels.
import { added, cell, cellAt, fieldOf, inArea } from "../model/cells.js";
import { decode, encode, has, within, joined, stroke } from "../model/masks.js";
import { pathLevels, at, REACH_UM } from "../model/grow.js";
/** @import { Box, PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { Model, Cell } from "../model/gt_actions.js" */
/** @import { Outline } from "../model/masks.js" */
/** @import { MgPartShell, Tool } from "../microglia.js" */
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

// the image's Iba1, by place among the study's channels (its settings file)
const IBA1 = 1;
// [scale] Brush's and Erase's radius, in µm
const BRUSH_UM = 0.7;
// the level a cell added by a click is first outlined at, in robust sigmas over the local background (model/grow.js)
export const ADDED_LEVEL = 3;

/** @param {MgPartShell} shell @returns {PartHooks["model-edit-layer"]} */
export function mount(shell) {
  const { $ } = shell, st = shell.state, w = shell.watched;
  const tagging = () => shell.makesTruth && shell.tasks.tagging();
  const field = w.memo(/** @param {number | null} n @param {import("../../../../web/study/study_contract.js").PageImage | null} image */ (n, image) => fieldOf(shell.tasks.areas, n, image));
  const um = () => st.um || 0.338;
  const iba1 = () => (st.img && st.img.n > IBA1 ? st.img.planes.subarray(IBA1 * st.W * st.H, (IBA1 + 1) * st.W * st.H) : null);
  // the cell a tool works on: the walk's, while annotating with a tool on
  const target = () => { const s = w.get(); return tagging() && s.study.tool ? cell(s.model, s.ui.selected) : null; };
  // whether another cell than id holds image pixel (x, y)
  /** @param {Model | null} m @param {string | null} id @returns {(x: number, y: number) => boolean} */
  const takenBy = (m, id) => {
    const others = (m?.cells ?? []).filter((c) => c.id !== id && c.mask && c.verdict !== "no").map((c) => decode(c.mask));
    return (x, y) => others.some((o) => has(o, x, y));
  };
  /** @param {Cell} c @returns {[x: number, y: number]} */
  const centre = (c) => c.nucleus ? [c.nucleus[0] + 0.5, c.nucleus[1] + 0.5] : [c.x, c.y];
  // a tool's outline kept: the part joined to the nucleus (else to the soma's centre, else all of it, for an outline
  // that holds neither)
  /** @param {Cell} c @param {Outline} o @param {Tool} tool */
  const commit = (c, o, tool) => {
    const seed = /** @type {([x: number, y: number] | undefined)[]} */ ([c.nucleus, [Math.floor(c.x), Math.floor(c.y)]]).find((p) => p && has(o, p[0], p[1]));
    const mask = encode(seed ? joined(o, ...seed) : o);
    if (mask) shell.gt.act({ type: "outline", cell: c.id, mask, tool });
  };

  // the outline being painted, shown as the model's preview until it is let go (req/shell/study/drag-preview)
  /** @param {Cell} c @param {Outline | null} o */
  const show = (c, o) => {
    const m = /** @type {Model} */ (w.get().model);
    w.set({ preview: o ? { ...m, cells: m.cells.map((x) => (x.id === c.id ? { ...x, mask: encode(o) } : x)) } : null });
  };

  /** @param {PointerEvent} e @param {Cell} c @param {Tool} tool */
  function paint(e, c, tool) {
    const s = w.get(), r = Math.max(0.5, BRUSH_UM / um()), reach = REACH_UM / um(), [cx, cy] = centre(c);
    /** @type {Box} */
    const box = [Math.max(0, Math.floor(cx - reach)), Math.max(0, Math.floor(cy - reach)), Math.min(st.W, Math.ceil(cx + reach)), Math.min(st.H, Math.ceil(cy + reach))];
    const o = within(c.mask ? decode(c.mask) : null, box), points = [shell.viewer.toImage(e)], taken = takenBy(s.model, c.id), v = tool === "brush" ? 1 : 0;
    stroke(o, points, r, v, taken); show(c, o);
    shell.drag(/** @type {HTMLElement} */ ($("#scroller")), e, {
      move: (ev) => { const p = shell.viewer.toImage(ev); stroke(o, [/** @type {[x: number, y: number]} */ (points.at(-1)), p], r, v, taken); points.push(p); show(c, o); },
      drop: () => { show(c, null); commit(c, o, tool); },
      cancel: () => show(c, null),
    });
  }

  // a press with a tool on is the tool's; without one, a click, not a drag, on no cell adds one there
  /** @type {{x: number, y: number, id: number} | null} */
  let press = null;
  /** @type {HTMLElement} */ ($("#scroller")).addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const c = target();
    if (c) {
      e.preventDefault();
      paint(e, c, /** @type {Tool} */ (w.get().study.tool));
      return;
    }
    press = tagging() && !cellAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / st.zoom)) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  }, { signal: shell.signal });
  /** @type {HTMLElement} */ ($("#scroller")).addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || !tagging()) return;
    const [x, y] = shell.viewer.toImage(e), s = w.get();
    if (!s.model || !inArea(field(s.ui.areas, s.page.image), s.ui.area, x, y)) return;
    // the cell added is outlined by the brightest paths from where it was clicked, where the image is there to read
    const plane = iba1(), a = added(s.model, x, y);
    if (plane) {
      const map = pathLevels(plane, st.W, st.H, [x, y], um()), o = joined(at(map, ADDED_LEVEL, takenBy(s.model, null)), Math.floor(x), Math.floor(y)), mask = encode(o);
      if (mask) a.mask = mask;
    }
    shell.gt.act(a);
  }, { signal: shell.signal });

  // the brush drawn under the pointer while a tool is on
  /** @type {SVGCircleElement | null} */
  let cursor = null;
  /** @type {HTMLElement} */ ($("#scroller")).addEventListener("pointermove", (e) => {
    const s = w.get(), on = !!target();
    if (!on) { if (cursor) { cursor.remove(); cursor = null; } return; }
    const [x, y] = shell.viewer.toImage(e);
    // redrawn whole: the brush is the layer's one mark, put back where it is gone
    if (!cursor?.isConnected) { cursor = shell.svg("circle", { class: "mg-brush" }); shell.viewer.layer("mg-cursor", "tools").replaceChildren(cursor); }
    cursor.setAttribute("cx", String(x)); cursor.setAttribute("cy", String(y)); cursor.setAttribute("r", String(Math.max(0.5, BRUSH_UM / um())));
    cursor.classList.toggle("erase", s.study.tool === "erase");
  }, { signal: shell.signal });

  return {
    // while a tool is on the walk's cell, a press is the tool's: the view neither pans nor picks on it
    capturesPointer: () => !!target(),
  };
}
