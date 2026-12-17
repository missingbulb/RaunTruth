// The BBB Leakage study's page module: its lifecycle. The algorithm (the study's Python) reconstructs the stack's
// vascular compartment in 3D and measures IgG inside and outside it; its fragments, the 3D connected parts of the CD31
// mask, are what the tagger judges. The tagger's verdicts, the vessels they add and the areas they check are
// GT actions in the shell's log (model/gt_actions.js), and where the walk stands is the shell's view state
// (model/walk.js), which the parts draw from (req/shell/study/watched).
import * as G from "./model/gt_actions.js";
import { item, fieldOf, imageOf } from "./model/fragments.js";
import { mapsOf } from "./model/maps.js";
import { walk, restart } from "./model/walk.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/summary.js";
/** @import { StudyShell, PartShell, StudyHooks, StudyParts, Snapshot, PageImage } from "../../../web/study/study_contract.js" */
/** @import { Model, Action, Doc, DocFragment, Metrics } from "./model/gt_actions.js" */
/** @import { WalkView } from "./model/walk.js" */
/** @import { Maps, MapsMeta } from "./model/maps.js" */
/**
 * @typedef {{started: boolean, back: WalkView["back"], moved: number, frame: boolean}} BbbView
 * @typedef {{selected: string, hover: unknown, task: string, area: number}} BbbKeys
 * @typedef {StudyShell<BbbView, Model, Action, Doc, BbbKeys, string>} BbbShell
 * @typedef {PartShell<BbbView, Model, Action, Doc, BbbKeys, string>} BbbPartShell
 * @typedef {Snapshot<BbbView, Model, Action, BbbKeys>} BbbSnapshot
 * @typedef {MapsMeta & {fragments?: (DocFragment & {id: string, strength?: number, small?: boolean})[], metrics?: Metrics}} AnswerMeta
 * @typedef {{maps: Maps | null, listeners: Set<() => void>}} Found
 * @typedef {{found: () => Found, onFound: (f: () => void) => void}} BbbShared
 */

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
/** @satisfies {StudyParts<BbbPartShell, BbbShared, string, Doc>} */
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };
// the study's own view state, the walk's (model/walk.js): whether it has begun, the steps gone through, newest last, how
// many times the tagger moved it and whether that move frames its area
/** @type {BbbView} */
export const viewState = { started: false, back: Object.freeze([]), moved: 0, frame: false };

/** @param {BbbShell} shell @returns {StudyHooks<BbbShared>} */
export function mount(shell) {
  const st = shell.state, w = shell.watched, AREAS = shell.tasks.areas;
  // what the last run found beside its fragments, for the image: its four maps; none until a run on the stack open
  /** @type {Found} */
  const found = { maps: null, listeners: new Set() };
  const said = () => { for (const f of found.listeners) f(); };
  // another stack, run or model taken starts the walk again; an item gone is no longer selected
  shell.gt.on((m, why) => {
    if (why === "open" || why === "load" || why === "run" || why === "clear") w.set({ ...restart, selected: null });
    if (why === "open" || why === "clear") { found.maps = null; said(); }
    else if (!item(m, w.get().ui.selected)) w.set({ selected: null });
  }, shell.signal);
  // the study's steps (req/shell/steps): its run done while an algorithm's fragments are on the stack, its review once the model is final
  w.watch("steps", (s) => (s.model ? { ran: !shell.gt.blank(), final: G.final(s.model) } : null), (now) => {
    if (now) for (const p of shell.study?.phases ?? []) shell.step(p.key, p.action ? now.ran : now.final);
  }, { same: w.shallow });

  // for the study's page tests, which drive it from outside
  const field = w.memo(/** @param {number | null} n @param {PageImage | null} image */ (n, image) => fieldOf(AREAS, n, image));
  const walked = () => { const s = w.get(); return walk(s.model, field(s.ui.areas, s.page.image)); };
  window.bbb = { model: () => shell.gt.model(), document: () => shell.gt.document(), walk: () => walked().map(({ key, a, t, done }) => ({ key, a, t, done })),
    current: () => { const s = w.get(); return { cur: s.study.started ? s.ui.task : undefined, area: s.ui.area, sel: s.ui.selected }; } };

  return {
    // the image layer's share of the last run: its maps, and a word whenever they change
    shared: { found: () => found, onFound: (f) => found.listeners.add(f) },
    opening() { w.set({ ...restart, area: null, selected: null }); },
    // the shell's Run algorithm (req/shell/processing/runner), with the study's z-step where its study file sets one
    starting() {
      shell.busy(true, "Finding the vessels…");
      const z = shell.study?.spacing?.um;
      return z ? { z_step: z } : {};
    },
    result(action, json, bytes) {
      if (action !== "run") return;
      const meta = /** @type {AnswerMeta | null} */ (json);
      shell.busy(false);
      shell.status("Done.");
      found.maps = mapsOf(meta, bytes);
      said();
      // the run's output, {model, hints} (bbb.py's model): every fragment a vessel as the algorithm answers, a small one's hint beside
      const pieces = meta?.fragments ?? [], image = imageOf(st);
      const fragments = pieces.map(({ strength: _s, small: _m, ...f }) => ({ ...f, vessel: true }));
      const hints = Object.fromEntries(pieces.filter((f) => f.small).map((f) => [f.id, { reason: "small" }]));
      shell.gt.ran({ algorithm: { key: shell.algorithm.key, params: {} }, output: { model: { format: G.FORMAT, image, um: image.um_per_px, fragments, added: [], metrics: meta?.metrics ?? null }, hints } });
    },
    error() { shell.busy(false); },
  };
}
