// The Microglia Finder's logic, run in the sandbox (req/shell/study/sandbox/state). The finder (the study's Python)
// proposes cells, each a soma's centre; the tagger's verdicts, the cells they add and the areas they check are GT actions
// in the shell's log (model/gt_actions.js). This makes the run of the finder's answer, says how far the analysis has got,
// draws the cells over the image and the area the walk is in, says what a click, the right-click menu, the outline tools
// (req/microglia/truth/outline-tools) and a curated ground truth shown read-only do. It has no page to touch. The walk
// through the tasks is moved by the tasks' panel, but for what the menu does (model/walk.js).
import * as G from "./model/gt_actions.js";
import { added, cell, cellAt, checked, fieldIn, imageOf, inArea, radius, verdict } from "./model/cells.js";
import { decode, encode, has, within, joined, stroke } from "./model/masks.js";
import { pathLevels, at, REACH_UM } from "./model/grow.js";
import { areaChecked, moveOn, restart, skip, back } from "./model/walk.js";
import * as D from "./model/drawn.js";
/** @import { MgLogic, MgSnapshot, MgView, MenuLine, CellShape, FoundShape, FinderMeta, MetaArray } from "./microglia_shell.js" */
/** @import { Model, Cell, Verdict, OutlineTool } from "./model/gt_actions.js" */
/** @import { Outline } from "./model/masks.js" */

export const truth = G;
// the study's own view state: whether the walk has begun, the steps gone through, newest last, how many times the tagger
// moved it and whether that move frames its area (model/walk.js); the outline tool on (brush, erase or none); and what
// the last run found beside its cells, for the summary: the image's CD68 puncta and Iba1 foreground, and each cell's
// measured shape by id, null until a run on the image open
/** @type {MgView} */
export const viewState = { started: false, back: Object.freeze([]), moved: 0, frame: false, tool: null, found: null };
export const watches = { runtime: ["model", "shown", "why", "action", "blank", "ui.selected", "ui.task", "ui.area", "ui.tagging", "ui.areas", "ui.zoom",
  "study.started", "study.back", "study.moved", "study.tool", "page.image", "page.looks", "page.toggles"] };

// the image's Iba1, by place among the study's channels (its settings file)
const IBA1 = 1;
// [scale] Brush's and Erase's radius, in µm
const BRUSH_UM = 0.7;
// the level a cell added by a click is first outlined at, in robust sigmas over the local background (model/grow.js)
export const ADDED_LEVEL = 3;
// [scale] the pixel size of an image whose file says none, in µm
const UM = 0.338;
// the Ring colour where the study's settings give none
const RING = "#ffd400";

// an array the finder's answer carries, out of the bytes it came with ({$bytes: [offset, length], dtype, shape} in meta)
/** @type {Record<string, Uint8ArrayConstructor | Uint16ArrayConstructor>} */
const KINDS = { uint8: Uint8Array, uint16: Uint16Array };
/** @param {Uint8Array | null} bytes @param {MetaArray | undefined} a */
const arrayOf = (bytes, a) => {
  if (!a?.$bytes || !bytes || !KINDS[a.dtype]) return null;
  const [o, n] = a.$bytes;
  return new KINDS[a.dtype](new Uint8Array(bytes).slice(o, o + n).buffer);
};

/** @param {MgLogic} shell */
export function mount(shell) {
  const w = shell.watched, { svg, areas } = shell;
  const ringColour = shell.manifest.groundTruth?.ring ?? RING;
  const fieldFor = w.memo(/** @param {number | null} n @param {MgSnapshot["page"]["image"]} image */ (n, image) => fieldIn(areas, n, image));
  const field = (/** @type {MgSnapshot} */ s) => fieldFor(s.ui.areas, s.page.image);
  const umOf = (/** @type {MgSnapshot} */ s) => s.page.image?.um || UM;
  const reachOf = (/** @type {MgSnapshot} */ s) => Math.max(4, 6 / s.ui.zoom);

  // another image, run or model taken starts the walk again; a cell gone is no longer selected
  shell.gt.on((m, why) => {
    if (why === "open") w.set({ ...restart, area: null, selected: null, tool: null, found: null });
    else if (why === "load" || why === "run") w.set({ ...restart, selected: null, tool: null });
    else if (why === "clear") w.set({ ...restart, selected: null, tool: null, found: null });
    else if (!cell(m, w.get().ui.selected)) w.set({ selected: null });
  });
  // the study's steps (req/shell/steps): its run done while a finder's cells are on the image, its review once the model is final
  w.watch("steps", (s) => (s.model ? { ran: !s.blank, final: G.final(s.model) } : null), (now) => {
    if (now) for (const p of shell.manifest.phases) shell.step(p.key, p.action ? now.ran : now.final);
  }, { same: w.shallow });

  // ---------- over the image ----------
  const outlines = shell.layer("outlines", "model"), cells = shell.layer("cells", "model"), chosen = shell.layer("chosen", "model"),
    frame = shell.layer("area", "tools"), curated = shell.layer("truth", "model");
  w.watch("cells", (s) => ({ m: s.shown, tagging: s.ui.tagging, toggles: s.page.toggles, looks: s.page.looks }),
    ({ m, ...shown }) => cells.items(D.cellItems(m?.cells ?? [], shown, svg)), { same: w.shallow });
  // every outline but the chosen cell's, which is drawn apart; sent again only where one of them changed
  let drawnMask = /** @type {unknown[]} */ ([]);
  w.watch("outlines", (s) => ({ m: s.shown, tagging: s.ui.tagging, toggles: s.page.toggles, looks: s.page.looks, sel: s.ui.selected, image: s.page.image }),
    ({ m, sel, image, ...shown }) => {
      const list = (image && m ? m.cells : []).flatMap((c) => {
        const look = c.id !== sel && c.mask && D.visible(c, shown) ? D.outlineLook(c, shown) : null;
        return look && c.mask ? [{ mask: c.mask, ...look }] : [];
      });
      const key = [image?.W, image?.H, ...list.flatMap((o) => [o.mask, o.colour, o.alpha])];
      if (key.length === drawnMask.length && key.every((x, k) => x === drawnMask[k])) return;
      drawnMask = key;
      outlines.mask(image ? D.outlinesMask(list, image.W, image.H) : null);
    }, { same: w.shallow });
  // the walk's cell, or the one picked: its outline in the Ring colour over its own, else a ring
  w.watch("chosen", (s) => ({ m: s.shown, sel: s.ui.selected, tagging: s.ui.tagging, toggles: s.page.toggles, looks: s.page.looks, zoom: s.ui.zoom }),
    ({ m, sel, zoom, ...shown }) => {
      const c = cell(m, sel);
      if (!c) return chosen.svg("");
      if (!c.mask) {
        const { colour, width } = shown.tagging ? { colour: ringColour, width: 2 } : shown.looks.selection;
        return chosen.svg(svg("circle", { cx: c.x, cy: c.y, r: radius(c) + 4 / zoom, fill: "none", stroke: colour, "stroke-width": width, "vector-effect": "non-scaling-stroke", "pointer-events": "none" }));
      }
      const look = D.visible(c, shown) ? D.outlineLook(c, shown) : null;
      chosen.svg((look ? D.outlinePaths(c.mask, look.colour, look.alpha, 0.12, svg) : "") + D.outlinePaths(c.mask, ringColour, 1, 0.18, svg));
    }, { same: w.shallow });
  // the area the walk is in (req/microglia/truth/tasks)
  w.watch("area", (s) => {
    const f = field(s), on = !!s.model && !s.blank && s.ui.tagging && s.ui.area != null && !!f && s.page.toggles["show-gt-frame"] !== false;
    return { box: on ? f.box(/** @type {number} */ (s.ui.area)).join() : "" };
  }, ({ box }) => {
    if (!box) return frame.svg("");
    const [x, y, x1, y1] = box.split(",").map(Number);
    frame.svg(svg("rect", { x, y, width: x1 - x, height: y1 - y, fill: "none", stroke: ringColour, "stroke-width": 2, "stroke-dasharray": "6 4", "vector-effect": "non-scaling-stroke", "pointer-events": "none" }));
  }, { same: w.shallow });

  // a curated ground truth's final results (req/shell/ground-truth/view): each cell it holds, ringed and numbered
  shell.answers("truth.show", (/** @type {{ doc: import("./model/gt_actions.js").Doc }} */ { doc }) => {
    const m = G.load(doc), { looks } = w.get().page, colour = /** @type {string} */ (looks.cells.colour);
    curated.svg(m.cells.map((c, k) => (c.mask ? D.outlinePaths(c.mask, colour, 1, 0.12, svg)
      : svg("circle", { cx: c.x, cy: c.y, r: radius(c), fill: "none", stroke: colour, "stroke-width": 1.5, "vector-effect": "non-scaling-stroke" }))
      + D.centre(c, looks, svg) + D.number(c, k + 1, colour, svg)).join(""));
    const n = m.cells.filter((c) => G.isAdded(c.id)).length;
    return { says: `${m.cells.length} cell${m.cells.length === 1 ? "" : "s"} (${n} added by hand)` };
  });
  shell.answers("truth.drop", () => curated.svg(""));
  w.watch("curated", (s) => s.page.image, () => curated.svg(""));

  // out of annotating, what a click picks, and a second click lets go; annotating, the tasks pick it
  // (req/shell/ground-truth/selection)
  shell.answers("picked", (/** @type {{ id: string | null, open: boolean }} */ { id, open }) => {
    if (open) return;
    const to = D.cellOfElement(id);
    w.set({ selected: to && w.get().ui.selected !== to ? to : null });
  });

  // ---------- the outline tools and a click that adds a cell ----------
  // the cell a tool works on: the walk's, while annotating with a tool on
  const target = (/** @type {MgSnapshot} */ s) => (s.ui.tagging && s.study.tool ? cell(s.model, s.ui.selected) : null);
  // whether another cell than id holds image pixel (x, y)
  /** @param {Model | null} m @param {string | null} id @returns {(x: number, y: number) => boolean} */
  const takenBy = (m, id) => {
    const others = (m?.cells ?? []).filter((c) => c.id !== id && c.mask && c.verdict !== "no").map((c) => decode(c.mask));
    return (x, y) => others.some((o) => has(o, x, y));
  };
  /** @param {Cell} c @param {Outline | null} o @returns {Model} */
  const painted = (c, o) => {
    const m = /** @type {Model} */ (w.get().model);
    return { ...m, cells: m.cells.map((x) => (x.id === c.id ? { ...x, mask: o ? encode(o) : x.mask } : x)) };
  };
  // Brush, a stroke painting pixels in; Erase, a stroke taking them out, the cell keeping only what stays joined to its
  // soma, so a stroke across a process cuts it off. No tool paints over another cell's pixels.
  const paint = shell.gesture("paint", (start) => {
    const s = w.get(), c = target(s);
    if (!c || !s.page.image) return null;
    const tool = /** @type {OutlineTool} */ (s.study.tool), v = tool === "brush" ? 1 : 0, um = umOf(s), r = Math.max(0.5, BRUSH_UM / um), reach = REACH_UM / um;
    const [cx, cy] = D.centreOf(c), { W, H } = s.page.image;
    const o = within(c.mask ? decode(c.mask) : null, [Math.max(0, Math.floor(cx - reach)), Math.max(0, Math.floor(cy - reach)), Math.min(W, Math.ceil(cx + reach)), Math.min(H, Math.ceil(cy + reach))]);
    const taken = takenBy(s.model, c.id);
    let last = /** @type {[number, number]} */ ([start.from.x, start.from.y]);
    /** @param {readonly { x: number, y: number }[]} path */
    const along = (path) => {
      stroke(o, [last, ...path.map((p) => /** @type {[number, number]} */ ([p.x, p.y]))], r, v, taken);
      const end = path.at(-1);
      if (end) last = [end.x, end.y];
    };
    return {
      move(now) { along(now.path); return painted(c, o); },
      // the outline kept: the part joined to the nucleus (else to the soma's centre, else all of it, for an outline that
      // holds neither)
      end(now) {
        along(now.path);
        const seed = /** @type {([x: number, y: number] | undefined)[]} */ ([c.nucleus, [Math.floor(c.x), Math.floor(c.y)]]).find((p) => p && has(o, p[0], p[1]));
        const mask = encode(seed ? joined(o, ...seed) : o);
        return mask ? { type: "outline", cell: c.id, mask, tool } : null;
      },
    };
  });
  // a click, not a drag, on no cell in the walk's area adds one there, outlined by the brightest paths from there where
  // the image is there to read
  const add = shell.gesture("add", () => ({
    async end(now) {
      const s = w.get(), { x, y } = now.at, m = s.model;
      if (!m || !s.ui.tagging || cellAt(m, [x, y], reachOf(s)) || !inArea(field(s), s.ui.area, x, y)) return null;
      const a = added(m, x, y), plane = (shell.stack.now?.C ?? 0) > IBA1 ? await shell.stack.voxels(IBA1) : null, image = s.page.image;
      if (plane && image) {
        const { W, H } = image, map = pathLevels(plane, W, H, [x, y], umOf(s)), mask = encode(joined(at(map, ADDED_LEVEL, takenBy(m, null)), Math.floor(x), Math.floor(y)));
        if (mask) a.mask = mask;
      }
      return a;
    },
  }));
  w.watch("tools", (s) => {
    const c = target(s);
    return { tagging: s.ui.tagging, tool: c ? s.study.tool : null, um: umOf(s), looks: s.page.looks };
  }, ({ tagging, tool, um, looks }) => {
    paint.takes(tool ? { on: "image", shape: "stroke", cursor: { radius: Math.max(0.5, BRUSH_UM / um), colour: /** @type {string} */ (looks[tool].colour), dashed: tool === "erase" } } : null);
    add.takes(tagging && !tool ? { on: "bare", shape: "click" } : null);
  }, { same: w.shallow });

  // ---------- the right-click menu (req/shell/image/menu) ----------
  // While annotating: adding a cell at the point, removing the added one under it, the verdicts on the finder's cell under
  // it and its area's check, each the GT action its task control makes; the walk stays where it is, unless the verdict or
  // the check is on the walk's own step.
  const moveOnFrom = (/** @type {string} */ key) => { const s = w.get(); if (s.ui.task === key) w.set(moveOn(s.model, field(s), s.ui, s.study)); };
  /** @param {Model} m @param {Cell} c @returns {MenuLine[]} */
  function verdicts(m, c) {
    const say = (/** @type {Verdict | null} */ v) => async () => { await shell.gt.act(verdict(c.id, v)); if (v) moveOnFrom("c:" + c.id); };
    const n = `#${m.cells.findIndex((x) => x.id === c.id) + 1}`;
    if (G.isAdded(c.id)) return [{ label: `Remove added cell ${n}`, run: say("no") }];
    return [...(c.verdict === "yes" ? [] : [{ label: `Approve ${n}`, run: say("yes") }]),
      ...(c.verdict === "no" ? [] : [{ label: `Reject ${n}`, run: say("no") }]),
      ...(c.verdict ? [{ label: `Undecide ${n}`, run: say(null) }] : [])];
  }
  // a sideways scroll over the image is Skip, or back the other way (req/shell/study/sandbox/gestures)
  shell.answers("swiped", (/** @type {{ dir: number }} */ { dir }) => {
    const s = w.get();
    if (!s.ui.tagging || s.blank) return;
    const patch = (dir > 0 ? skip : back)(s.model, field(s), s.ui, s.study);
    if (patch) w.set(patch);
  });

  shell.menu(({ at: { x, y } }) => {
    const s = w.get(), m = s.model, im = s.page.image;
    if (!im || !s.ui.tagging || x < 0 || y < 0 || x > im.W || y > im.H) return [];
    const f = field(s), c = cellAt(m, [x, y], reachOf(s)), a = f?.areaOf({ x, y });
    return [...(c ? verdicts(/** @type {Model} */ (m), c) : [{ label: "Add a cell here", run: async () => { const now = w.get().model; if (now) await shell.gt.act(added(now, x, y)); } }]),
      ...(m && f && !areaChecked(m, f, /** @type {number} */ (a)) ? [{ label: "No missed microglia here", run: async () => { await shell.gt.act(checked(f, /** @type {number} */ (a))); moveOnFrom("a:" + a); } }] : [])];
  });

  const image = () => { const { image } = w.get().page; return image && imageOf(image); };
  return {
    // the image alone, with no cell, before any run
    blank() { const im = image(); return im && G.blank(im); },
    // the shell's Run algorithm (req/shell/processing/runner)
    starting() { shell.busy(true, "Finding cells…"); return {}; },
    /** @param {string} action @param {FinderMeta | null} meta @param {Uint8Array | null} bytes */
    result(action, meta, bytes) {
      if (action === "measure") {
        const found = w.get().study.found;
        if (found) w.set({ found: { ...found, shapes: { ...found.shapes, ...Object.fromEntries((meta?.cells ?? []).map((c) => [c.id, /** @type {FoundShape} */ (c.shape)])) } } });
        return undefined;
      }
      shell.busy(false);
      shell.status("Done.");
      const cd68 = arrayOf(bytes, meta?.cd68), iba1 = arrayOf(bytes, meta?.iba1);
      w.set({ found: {
        maps: cd68 && iba1 && meta?.cd68 ? { cd68, iba1, W: meta.cd68.shape[1], H: meta.cd68.shape[0], um: /** @type {number} */ (meta.um) } : null,
        shapes: Object.fromEntries((meta?.cells ?? []).filter((c) => c.shape).map((c) => [c.id, { .../** @type {CellShape} */ (c.shape), of: c.mask }])),
      } });
      // the run's output, {model, hints} (microglia_finder.py's model): its cells without the finder's strength, no hint
      const im = image(), found = (meta?.cells ?? []).map(({ shape: _s, strength: _t, ...c }) => c);
      return im && { params: {}, output: { model: { format: G.FORMAT, image: im, cells: found }, hints: {} } };
    },
  };
}
