// The vascular study's logic, run in the sandbox (req/shell/study/sandbox/state): an extraction algorithm draws a vessel
// model through a stack, and the user's corrections and answers are its ground truth, kept as GT actions
// (model/gt_actions.js). It makes the run of the algorithm's answer, says how far the analysis has got, draws the model
// over the stack or beside it, in 3D and flat, takes the gestures that correct it and offers its right-click menu, keeps of
// the stack what the model accounts for or what it leaves out, and reads out of its voxels what the tasks' cards ask. It
// has no page to touch. The walk through the tasks is moved by the tasks' panel, but for what is done on the view.
import * as truth from "./model/gt_actions.js";
import { coverage } from "./model/coverage.js";
import { ref, visible, waiting } from "./model/drawing.js";
import { vesselDrags } from "./model/drags.js";
import { flatVessels } from "./model/flat_vessels.js";
import { hitOf } from "./model/picks.js";
import { ioOf, modelIn, onIn, walkOf } from "./model/io.js";
import { truthModel } from "./model/seen.js";
import { ZOOMS, ZOOMS_3D, litWith, paletteOf, shownNow, shownOf } from "./model/shown.js";
import { aboutJunction, deepestAt, depthsIn, depthsKey, pictured, umPerPixel } from "./model/stack_reads.js";
import { vesselGltf } from "./model/vessel_gltf.js";
import { vesselMenu } from "./model/vessel_menu.js";
import { fresh, isOpen, openList, readKey, readsOf, stepItems } from "./model/walk.js";
/** @import { VascularLogic, VascularSnapshot, VascularView } from "./vascular_shell.js" */
/** @import { Graph, ModelFile } from "./model/model.js" */
/** @import { Hand, Stacked } from "./model/shown.js" */
/** @import { Voxels } from "./model/stack_reads.js" */
/** @import { JunctionItem, Reads, VesselItem } from "./model/walk.js" */
/** @import { How } from "./model/vessel_gltf.js" */
/** @import { Model } from "./model/model.js" */

/** @typedef {{ readonly edges: readonly unknown[], readonly score?: { readonly seconds?: number } }} RunMeta */

export { truth };
/** @type {VascularView} */
export const viewState = { walk: fresh(), drawing: null, zUm: 1, reads: null, depths: Object.freeze({}), said: null };
export const watches = { runtime: ["model", "shown", "read", "why", "action", "blank", "ui.hover", "ui.tagging", "ui.areas", "study.walk", "study.drawing", "study.zUm", "study.reads", "study.depths", "study.said",
  "page.image", "page.imageView", "page.flat", "page.framed", "page.modelShown", "page.algorithm", "page.looks", "page.toggles", "page.choices", "page.zoomed", "page.zoomed3d"] };
export const zooms = ZOOMS, zooms3d = ZOOMS_3D, on3d = true;

// how many of a tile's items ahead of the one asked are read out of the stack, so that no card waits for its own
const AHEAD = 8;

/** @param {VascularLogic} shell */
export function mount(shell) {
  const w = shell.watched, { areas, stack } = shell, io = ioOf(shell);
  /** @type {Voxels | null} */
  let voxels = null;
  let read = /** @type {Reads | null} */ (null);
  const on = (s = w.get()) => onIn(areas, s.ui.areas, stack.now?.spacing.z ?? 1, read);
  const deepest = (/** @type {number} */ x, /** @type {number} */ y) => (voxels ? deepestAt(voxels, x, y) : 0);

  // ---------- the model over the stack, or beside it ----------
  /** @type {Hand} */
  const hand = { moving: null, band: null, loose: false, onto: null, rim: null };
  const stacked = /** @returns {Stacked} */ () => ({ solid: !!stack.now?.volume, zUm: stack.now?.spacing.z ?? 1, palette: paletteOf(stack.depth?.stops), colourAt: stack.colourAt });
  const shown = (s = w.get()) => shownOf(s, on(s), stacked(), hand);
  const solid = vesselGltf(shell), flat = flatVessels(shell);
  // the widths a layer of their own, and flat alone: with the lines they would be more than one drawing may hold
  /** @typedef {'frame' | 'widths' | 'vessels' | 'points' | 'item'} Part */
  const KINDS = /** @type {const} */ ({ frame: "tools", widths: "model", vessels: "model", points: "edit", item: "edit" });
  // each drawn in the viewer on show alone, and brought up to date in the other as it comes on show
  const parts = /** @type {Part[]} */ (Object.keys(KINDS)).map((name) => {
    const items = name === "widths" || name === "vessels" ? flat[name] : null, in2d = items && shell.layer(name, KINDS[name]), own = name === "widths" ? null : { in3d: stack.layer(name, KINDS[name]), drawn: solid[name] };
    // over: the stack what was sent lies over
    let over = /** @type {number | null} */ (null);
    return (/** @type {Model | null} */ m, /** @type {How | null} */ how, /** @type {boolean} */ isFlat) => {
      const image = stack.now?.image ?? null;
      if (!m || !how) { in2d?.items([]); if (over !== null && over === image) own?.in3d.whole(null); over = null; return; }
      if (isFlat) return items && in2d?.items(items(m, how));
      if (!own) return;
      if (over !== image) { const file = own.drawn.whole(m, how); if (file) { own.in3d.whole(file); over = image; } return; }
      const { file, gone } = own.drawn.patch(m, how);
      own.in3d.patch(file, gone);
    };
  });
  function draw() {
    const now = shown();
    for (const part of parts) part(now?.m ?? null, now?.how ?? null, now?.flat ?? false);
    light();
    drags.takes({ handles: !!now?.how.handles, tracing: !!w.get().study.drawing, deaf: !now || now.flat });
  }
  const drags = vesselDrags(shell.gesture, { io, on, umOf: (m) => umPerPixel(m, stack.now), hand, draw, near: stack.near, deepest, watched: w });
  vesselMenu(shell, { io, on, shown, deepest });
  w.watch("drawn", (s) => ({ shown: s.shown, read: s.read, model: s.model, walk: walkOf(s), drawing: s.study.drawing, reads: s.study.reads, ...s.ui, ...s.page }), draw, { same: w.shallow });
  // lit: what letting go of a drag would join, else the whole of a vessel waiting for a verdict where the pointer is on it
  let lit = "";
  function light() {
    const { ui } = w.get(), names = hand.onto !== null ? [hand.onto] : ui.hover === null ? [] : litWith(shown(), ui.hover, ui.tagging), now = names.join();
    if (now !== lit) { lit = now; stack.light(names); }
  }
  // a model of another stack's depth, said on the view
  const MISMATCH = (/** @type {VascularSnapshot} */ s) => { const m = shownNow(s), Z = s.page.image?.Z; return m && Z && m.slices !== Z && s.page.modelShown !== false && !s.page.flat ? `model has ${m.slices} slices, stack has ${Z}` : null; };
  w.watch("mismatch", (s) => ({ text: MISMATCH(s), colour: s.page.looks.warning?.colour ?? "#e8b04a" }), ({ text, colour }) => stack.note(text, colour), { same: w.shallow });
  shell.answers("picked", () => undefined);

  // ---------- the review: what the model accounts for, or what it leaves out ----------
  const review = () => {
    const s = w.get(), m = modelIn(s), { "review-mode": side = "all", reach = 50 } = s.page.choices, volume = stack.now?.volume;
    if (!stack.now) return;
    if (!m || side === "all" || !volume) return stack.show(null);
    stack.show(coverage(m, volume, { zStepUm: stack.now.spacing.z, reachOfWidth: Number(reach) / 100, which: visible }), side === "detected" ? "inside" : "outside");
  };
  w.watch("review", (s) => ({ on: s.page.choices["review-mode"] ?? "all", ...((s.page.choices["review-mode"] ?? "all") === "all" ? {} : { m: modelIn(s), reach: s.page.choices.reach }) }), review, { same: w.shallow });

  // ---------- the stack ----------
  async function reading() {
    const now = stack.now, data = await stack.voxels(0);
    if (!now || !data || stack.now?.image !== now.image) return;
    voxels = { W: now.W, H: now.H, Z: now.Z, data };
    read = readsOf({ X: now.W, Y: now.H, Z: now.Z, data });
    asked();
  }
  // read once a person annotates: the widths and the depths the cards of the open tile ask, some of them ahead
  function asked() {
    const s = w.get(), m = modelIn(s), walk = walkOf(s);
    if (!voxels || !read || !m || !s.page.image) return;
    const reads = /** @type {{ [point: string]: number | null }} */ ({}), depths = /** @type {{ [junction: string]: VascularView["depths"][string] }} */ ({}), had = s.study;
    if (isOpen(m, walk, s.ui.tagging)) {
      const o = on(s), a = /** @type {number} */ (walk.area);
      const near = (/** @type {"vessels" | "junctions"} */ step) => { const list = stepItems(m, a, step, o), at = list.findIndex((x) => x.key === walk.key); return [...(at < 0 ? [] : [list[at]]), ...list.filter((x) => !x.answered).slice(0, AHEAD)]; };
      for (const v of /** @type {VesselItem[]} */ (near("vessels"))) for (const id of v.points) reads[readKey(m, v, id)] = read(m, v, id) ?? null;
      for (const j of /** @type {JunctionItem[]} */ (near("junctions"))) { const key = depthsKey(j); depths[key] = had.depths?.[key] ?? depthsIn(voxels, pictured(m, aboutJunction(j), s.page.image)); }
    }
    const same = (/** @type {object | null} */ now, /** @type {object} */ next) => !!now && w.shallow(now, next);
    const patch = { ...(same(had.reads, reads) ? {} : { reads: Object.freeze(reads) }), ...(same(had.depths, depths) ? {} : { depths: Object.freeze(depths) }) };
    if (Object.keys(patch).length) w.set(patch);
  }
  w.watch("asked", (s) => ({ m: modelIn(s), walk: walkOf(s), tagging: s.ui.tagging, areas: s.ui.areas, zUm: s.study.zUm }), ({ tagging }) => { if (tagging && !voxels) shell.work.during(reading()); else asked(); }, { same: w.shallow });
  stack.watch((what) => {
    if (what === "image") { voxels = null; read = null; if (w.get().ui.tagging) shell.work.during(reading()); }
    if (what !== "depth" && stack.now) w.set({ zUm: stack.now.spacing.z });
    if (what !== "depth") review();
    draw();
  });

  // ---------- the verdict on the vessel under the pointer, by its keys ----------
  w.watch("said", (s) => s.study.said, (said) => {
    const s = w.get(), m = modelIn(s), h = m && said && s.ui.tagging && !s.page.flat && s.page.modelShown !== false ? hitOf(m, s.ui.hover) : null;
    if (m && h && waiting(m, h)) io.act({ type: "review", segment: /** @type {import("./model/gt_actions.js").SegmentId} */ (ref(m, h).segment), verdict: /** @type {{ verdict: "accepted" | "rejected" }} */ (said).verdict });
  });

  // ---------- the study's steps, and what its line says ----------
  // the algorithm that drew the model, where a run did
  let ran = /** @type {string | null} */ (null), running = /** @type {string | null} */ (null);
  w.watch("steps", (s) => {
    const m = modelIn(s), open = s.ui.tagging && m ? openList(m, on(s)) : [];
    return { found: !!m && !s.blank && (ran === null || ran === s.page.algorithm?.key), reviewed: !!m && (!s.ui.tagging || !!open?.every((t) => t.ok)) };
  }, ({ found, reviewed }) => { shell.step("find", found); shell.step("review", reviewed); }, { same: w.shallow });
  w.watch("opened", (s) => s.page.image, (image, _was, s) => { if (image) shell.status(s.ui.tagging ? "Stack loaded. Press Run algorithm to draw its vessel model." : "Stack loaded. Press Start to draw its vessel model."); });
  shell.gt.on((m, why) => {
    const { study } = w.get();
    if (!m || why === "open") ran = null;
    // another stack opens with nothing of the last, its walk begun by the tasks' panel
    if (why === "open") return w.set({ drawing: null, reads: null, depths: Object.freeze({}) });
    // a model handed over by anything but an edit leaves the line being drawn without its start; none, without the line
    if (study.drawing && (!m || why !== "act")) w.set({ drawing: m ? Object.freeze({ from: null }) : null });
    if (m && (why === "run" || why === "load") && stack.now && m.slices !== stack.now.Z) shell.status(`Model has ${m.slices} slices, stack has ${stack.now.Z}: wrong stack?`);
  });
  shell.answers("truth.show", (/** @type {{ doc: ModelFile }} */ { doc }) => { const { m } = truthModel(doc); return { says: m ? `${m.segments.length} vessel segments` : "a vessel model that could not be read" }; });
  shell.answers("truth.drop", () => undefined);

  // ---------- the shell's Run algorithm (req/shell/processing/runner) ----------
  let zStep = /** @type {number | null} */ (null);
  return {
    // the stack with no vessel, before any run; none where the stack does not record its µm per pixel
    /** @returns {Graph | null} */
    blank() {
      const { image } = w.get().page;
      if (!image || !(Number(image.um) > 0)) return null;
      return { image: { name: image.name, size: [image.W, image.H, image.Z], um_per_px: /** @type {number} */ (image.um), ...(image.spacing != null && { z_step_um: image.spacing }) }, nodes: [], links: [] };
    },
    /** @param {string} _action @param {{ title?: string }} [algorithm] */
    starting(_action, algorithm) {
      const spacing = stack.now?.spacing;
      zStep = spacing?.stated ? spacing.z : null;
      running = w.get().page.algorithm?.key ?? null;
      shell.busy(true, `Drawing the vessel model with ${algorithm?.title ?? "the algorithm"}…`);
      return { source: w.get().page.image?.name ?? "", z_step: zStep };
    },
    /** @param {string} action @param {RunMeta} meta */
    result(action, meta) {
      if (action !== "run") return null;
      ran = running;
      shell.busy(false);
      shell.status(`${meta.edges.length} vessels drawn in ${meta.score?.seconds ?? "?"} s`);
      return { params: { z_step: zStep }, output: meta };
    },
  };
}
