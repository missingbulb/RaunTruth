// The BBB Leakage study's logic, run in the sandbox (req/shell/study/sandbox/state). The algorithm (the study's Python)
// reconstructs the stack's vascular compartment in 3D and measures IgG inside and outside it; its fragments, the 3D
// connected parts of the CD31 mask, are what the tagger judges. The tagger's verdicts, the vessels they add and the areas
// they check are GT actions in the shell's log (model/gt_actions.js). This draws the run's maps, each fragment and vessel
// and the walk's area over the image, adds a vessel where the tagger clicks, and says what the right-click menu and a
// curated ground truth shown read-only do. It has no page to touch. The walk through the tasks is moved by the tasks'
// panel, but for what the menu does (model/walk.js).
import * as G from "./model/gt_actions.js";
import { added, areasCut, checked, fieldOf, inArea, item, itemAt, verdict } from "./model/fragments.js";
import { mapsOf, masksOf } from "./model/maps.js";
import { itemsDrawn, ringDrawn, truthDrawn } from "./model/drawn.js";
import { areaChecked, moveOn } from "./model/walk.js";
/** @import { BbbLogic, BbbSnapshot, BbbView } from "./bbb_shell.js" */
/** @import { MenuLine } from "./bbb_shell.js" */
/** @import { Doc, DocFragment, Item, Metrics, Model, Verdict } from "./model/gt_actions.js" */
/** @import { Field } from "./model/fragments.js" */
/** @import { MapsMeta, Masks } from "./model/maps.js" */
/** @typedef {MapsMeta & { fragments?: (DocFragment & { id: string, strength?: number, small?: boolean })[], metrics?: Metrics }} AnswerMeta */

export const truth = G;
// the walk's own view state (model/walk.js): whether it has begun, the steps gone through, newest last, how many times
// the tagger moved it and whether that move frames its area
/** @type {BbbView} */
export const viewState = { started: false, back: [], moved: 0, frame: false };
export const watches = { runtime: ["model", "shown", "blank", "why", "action", "ui.selected", "ui.task", "ui.area", "ui.tagging", "ui.areas", "ui.zoom",
  "study.started", "study.back", "study.moved", "study.frame", "page.image", "page.looks", "page.toggles"] };
// it draws over the flat image alone
export const on3d = false;

/** @param {BbbLogic} shell */
export function mount(shell) {
  const w = shell.watched, { svg, areas, manifest } = shell;
  // the Ring colour, the item being judged's; none drawn where the study has none set
  const ringColour = manifest.groundTruth?.ring ?? "none";
  const field = (/** @type {BbbSnapshot} */ s) => fieldOf(areasCut(areas, s.ui.areas), s.ui.areas, s.page.image);
  // how near an item's ring a point is on it, in image pixels: six pixels of the screen, four of the image's at least
  const reach = (/** @type {BbbSnapshot} */ s) => Math.max(4, 6 / s.ui.zoom);

  // ---------- the study's steps: its run done while an algorithm's fragments are on the stack, its review once the model is final ----------
  w.watch("steps", (s) => (s.model ? { ran: !s.blank, final: G.final(s.model) } : null), (now) => {
    if (now) for (const p of manifest.phases ?? []) shell.step(p.key, p.action ? now.ran : now.final);
  }, { same: w.shallow });

  // ---------- over the image ----------
  // the last run's maps, each a picture of pixels; none until a run on the stack open
  /** @type {Masks | null} */
  let maps = null;
  const pictures = { outside: shell.layer("maps-outside", "model"), inside: shell.layer("maps-inside", "model"), vessels: shell.layer("maps-vessels", "model") };
  const TOGGLES = { outside: "bbb-show-igg-out", inside: "bbb-show-igg-in", vessels: "bbb-show-vessels" };
  // viewing alone, each while its toggle is on; a map not drawn stays in its place under the others, empty
  function drawMaps() {
    const { ui, page } = w.get(), fits = maps && page.image && maps.outside.w === page.image.W && maps.outside.h === page.image.H;
    for (const [name, layer] of /** @type {[keyof Masks, (typeof pictures)["outside"]][]} */ (Object.entries(pictures))) {
      const mask = fits ? /** @type {Masks} */ (maps)[name] : null;
      layer.mask(mask && (ui.tagging || page.toggles[TOGGLES[name]] === false ? { ...mask, bytes: new Uint8Array(mask.bytes.length) } : mask));
    }
  }
  w.watch("maps", (s) => ({ tagging: s.ui.tagging, toggles: s.page.toggles, image: s.page.image }), drawMaps, { same: w.shallow });

  const items = shell.layer("items", "model"), ring = shell.layer("ring", "model"), curated = shell.layer("truth", "model"), frame = shell.layer("area", "tools");
  w.watch("items", (s) => ({ shown: s.shown, tagging: s.ui.tagging, toggles: s.page.toggles, looks: s.page.looks }),
    ({ shown, ...how }) => items.items(itemsDrawn(svg, shown, how, ringColour)), { same: w.shallow });
  // the walk's item, or the one picked: a ring round it, dashed while annotating where the run gave a hint on it
  w.watch("ring", (s) => {
    const c = item(s.shown, s.ui.selected);
    return { x: c?.x ?? 0, y: c?.y ?? 0, c, zoom: s.ui.zoom, tagging: s.ui.tagging, looks: s.page.looks,
      hinted: !!s.model && s.ui.selected != null && !!G.hintOf(s.model, s.ui.selected) };
  }, ({ c, ...how }) => ring.svg(c ? ringDrawn(svg, c, how, ringColour) : ""), { same: w.shallow });
  // the area the walk is in, framed
  w.watch("area", (s) => {
    const f = field(s), on = s.ui.tagging && !s.blank && !!s.model && s.ui.area != null && s.page.toggles["show-gt-frame"] !== false;
    return { box: on && f ? f.box(/** @type {number} */ (s.ui.area)).join() : "" };
  }, ({ box }) => {
    if (!box) return frame.svg("");
    const [x, y, x1, y1] = box.split(",").map(Number);
    frame.svg(svg("rect", { x, y, width: x1 - x, height: y1 - y, fill: "none", stroke: ringColour, "stroke-width": 2, "stroke-dasharray": "6 4", "vector-effect": "non-scaling-stroke", "pointer-events": "none" }));
  }, { same: w.shallow });
  // a curated ground truth's final results (req/shell/ground-truth/view): each vessel it holds, ringed
  shell.answers("truth.show", (/** @type {{ doc: Doc }} */ { doc }) => {
    const m = G.load(doc), vessels = [...m.fragments.filter((f) => f.verdict === "yes"), ...m.added];
    curated.svg(truthDrawn(svg, vessels, ringColour));
    return { says: `${vessels.length} vessel${vessels.length === 1 ? "" : "s"} (${m.added.length} added by hand)` };
  });
  shell.answers("truth.drop", () => curated.svg(""));
  w.watch("curated", (s) => s.page.image, () => curated.svg(""));

  // ---------- what a click does ----------
  // another image has no maps; an item gone is no longer selected. While annotating, what is selected is the walk's
  shell.gt.on((m, why) => {
    if (why === "open" || why === "clear") { maps = null; drawMaps(); }
    const s = w.get();
    if (!s.ui.tagging && s.ui.selected !== null && (why === "open" || why === "load" || why === "run" || why === "clear" || !item(m, s.ui.selected))) w.set({ selected: null });
  });
  // out of annotating, a click rings an item or lets it go; annotating, the tasks pick it (req/shell/ground-truth/selection)
  shell.answers("picked", (/** @type {{ id: string | null, open: boolean }} */ { id, open }) => w.set({ selected: id && (open || w.get().ui.selected !== id) ? id : null }));
  // req/bbb/truth/add: a click in the walk's area, on no item, adds the vessel the algorithm missed there
  const adds = shell.gesture("add-vessel", () => ({
    end({ at }) {
      const s = w.get();
      if (!s.model || itemAt(s.model, [at.x, at.y], reach(s)) || !inArea(field(s), s.ui.area, at.x, at.y)) return null;
      return added(s.model, at.x, at.y);
    },
  }));
  w.watch("adds", (s) => s.ui.tagging, (tagging) => adds.takes(tagging ? { on: "bare", shape: "click" } : null));

  // ---------- the right-click menu (req/bbb/truth/add, req/shell/image/edits) ----------
  // While annotating: a vessel added at the point, or the added one under it removed, the verdicts on the fragment under it
  // and its area's check, each the GT action its task control makes; the walk stays where it is, unless the verdict or the
  // check is on the walk's own step.
  const moveOnFrom = (/** @type {string} */ key) => { const s = w.get(); if (s.ui.task === key) w.set(moveOn(s.model, field(s), s.ui, s.study)); };
  /** @param {Model} m @param {Item} c @returns {MenuLine[]} */
  function verdictsOn(m, c) {
    const say = (/** @type {Verdict | null} */ v) => async () => { if (await shell.gt.act(verdict(c.id, v)) && v) moveOnFrom("c:" + c.id); };
    const n = `#${G.numberOf(m, c.id)}`;
    if (G.isAdded(c.id)) return [{ label: `Remove added vessel ${n}`, run: say("no") }];
    const v = "verdict" in c ? c.verdict : undefined;
    return [...(v === "yes" ? [] : [{ label: `A vessel: ${n}`, run: say("yes") }]),
      ...(v === "no" ? [] : [{ label: `Not a vessel: ${n}`, run: say("no") }]),
      ...(v ? [{ label: `Undecide ${n}`, run: say(null) }] : [])];
  }
  /** @param {Readonly<Field>} f @param {number} a @returns {MenuLine} */
  const checkOf = (f, a) => ({ label: "No missed vessel here", run: async () => { if (await shell.gt.act(checked(f, a))) moveOnFrom("a:" + a); } });
  shell.menu(({ at: { x, y } }) => {
    const s = w.get(), m = s.model, im = s.page.image, f = field(s);
    if (!im || !s.ui.tagging || x < 0 || y < 0 || x > im.W || y > im.H) return [];
    const c = itemAt(m, [x, y], reach(s)), a = f?.areaOf({ x, y }) ?? 0;
    return [...(c ? verdictsOn(/** @type {Model} */ (m), c) : [{ label: "Add a vessel here", run: () => { const now = w.get().model; if (now) return shell.gt.act(added(now, x, y)); } }]),
      ...(m && f && !areaChecked(m, f, a) ? [checkOf(f, a)] : [])];
  });

  // the stack as a run and a blank model name it, but which file it is, which the page says (req/shell/study/sandbox/algorithm)
  const image = () => { const { image } = w.get().page; return image && { name: image.name, sha256: "", width: image.W, height: image.H, um_per_px: image.um || null }; };
  return {
    // the stack alone, with no fragment
    blank: () => { const im = image(); return im && G.blank(im); },
    // the shell's Run algorithm (req/shell/processing/runner), with the study's z-step where its study file sets one
    starting() {
      shell.busy(true, "Finding the vessels…");
      const z = manifest.spacing?.um;
      return z ? { z_step: z } : {};
    },
    result(/** @type {string} */ action, /** @type {AnswerMeta} */ meta, /** @type {Uint8Array | null} */ bytes) {
      if (action !== "run") return null;
      shell.busy(false);
      shell.status("Done.");
      maps = null;
      const found = mapsOf(meta, bytes);
      if (found) maps = masksOf(found);
      drawMaps();
      // the run's output, {model, hints} (bbb.py's model): every fragment a vessel as the algorithm answers, a small one's hint beside
      const pieces = meta?.fragments ?? [], im = image();
      if (!im) return null;
      const fragments = pieces.map(({ strength: _s, small: _m, ...f }) => ({ ...f, vessel: true }));
      const hints = Object.fromEntries(pieces.filter((f) => f.small).map((f) => [f.id, { reason: "small" }]));
      return { params: {}, output: { model: { format: G.FORMAT, image: im, um: im.um_per_px, fragments, added: [], metrics: meta?.metrics ?? null }, hints } };
    },
  };
}
