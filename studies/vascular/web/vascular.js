// The vascular study's page: the stack in the shell's 3D viewer; Processing runs an extraction algorithm in the page's
// Python and opens the vessel model it draws over the stack or beside it, to correct. Its UI parts (req/shell/study/parts)
// draw the model (model-view-layer/), the corrections to it (model-edit-layer/), its tasks while it makes ground truth
// (ground-truth-tasks/) and what the model adds up to (summary-box/), each from the shell's watched state; this module
// runs the algorithm, keeps the study's steps and declares the view state the parts share.
import { modelOf } from "./model/seen.js";
import { final, progress } from "./model/gt_actions.js";
import { fresh, onOf, openList } from "./model/walk.js";
import * as channelDisplay from "./channel-display/channel_order.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/controls.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/box.js";
/** @import { Json, PartShell, Snapshot, StudyAlgorithm, StudyHooks, StudyShell } from "../../../web/study/study_contract.js" */
/** @import { End, Model, ModelFile } from "./model/model.js" */
/** @import { VascularAction } from "./model/gt_actions.js" */
/** @import { Hit } from "./model/drawing.js" */
/** @import { RimDrag, Walk } from "./model/walk.js" */

/**
 * @typedef {{ walk: Walk, truth: ModelFile | null, showWidths: boolean, lit: Hit | null, menuFor: Hit | null, hover2d: number | null,
 *   drawing: Drawing | null,
 *   rubber: { readonly from: [x: number, y: number], readonly to: [x: number, y: number] } | null, moving: number | null,
 *   rimDrag: RimDrag | null }} VascularView
 */
/** @typedef {{ readonly from: End | null, readonly to: [x: number, y: number] | null }} Drawing */
/** @typedef {{ selected: unknown, hover: Hit, task: string, area: number }} VascularKeys */
/** @typedef {Hit | MouseEvent} Thing */
/** @typedef {StudyShell<VascularView, Model, VascularAction, ModelFile, VascularKeys, Thing>} VascularShell */
/** @typedef {PartShell<VascularView, Model, VascularAction, ModelFile, VascularKeys, Thing>} VascularPart */
/** @typedef {Snapshot<VascularView, Model, VascularAction, VascularKeys>} VascularSnapshot */
/** @typedef {{ readonly edges: Json[], readonly score?: { readonly seconds?: number } }} RunMeta */

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "channel-display": channelDisplay, "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };
// the panels and stylesheet of the page itself, files beside it
export const style = "vascular.css";

// The study's own view state (req/shell/study/watched), beside the shell's:
// walk: the ground-truth tasks' walk through the areas (model/walk.js); truth: the curated ground truth's document shown
// read-only, or null; showWidths: whether the model's vessels are drawn as tubes of their widths; lit: the vessel the
// view's menu is open on; menuFor: the vessel a click opens the menu on, in place of what is under the pointer; hover2d:
// the vessel under the pointer on the 2D widths; drawing: a missed vessel being drawn, {from, to}; rubber: the line of a
// right-drag connecting two pieces, {from, to} on screen; moving: the point being dragged; rimDrag: the dot on the
// current vessel's rim being dragged, {id, um}
/** @type {VascularView} */
const VIEW = { walk: fresh(), truth: null, showWidths: true, lit: null, menuFor: null, hover2d: null, drawing: null, rubber: null, moving: null, rimDrag: null };
export const viewState = VIEW;

/**
 * @param {VascularShell} shell
 * @returns {StudyHooks}
 */
export function mount(shell) {
  // whether the study makes ground truth now (edit mode); the mode changes in place, which the tasks' tagging tells
  // (req/shell/analysis/modes)
  const V = shell.viewer.three, w = shell.watched, truth = () => shell.makesTruth;
  let algorithms = /** @type {readonly StudyAlgorithm[]} */ ([]), ran = /** @type {string | null} */ (null), running = /** @type {string | null} */ (null), zStep = /** @type {number | null} */ (null);
  // the edits kept in the browser before the tagger's work was GT actions, which nothing reads now (req/shell/ground-truth/old-stores)
  try { for (const k of Object.keys(localStorage).filter((k) => k.startsWith("mv-model:"))) localStorage.removeItem(k); } catch { /* nothing kept */ }

  // ---------- the shell's Run algorithm (req/shell/processing/runner): the stack's file and its z-step with the call ----------
  function starting() {
    const a = chosen();
    running = a?.key ?? null; zStep = V.S.zsFrom ? V.S.zs : null;
    shell.busy(true, `Drawing the vessel model with ${a?.title ?? "the algorithm"}…`);
    return { source: shell.state.fileName, z_step: zStep };
  }
  const chosen = () => algorithms.find((a) => a.key === shell.algorithm.key);

  // ---------- the study's steps ----------
  function steps(s = w.get()) {
    const m = modelOf(s);
    shell.step("find", !!m && !shell.gt.blank() && (!ran || ran === shell.algorithm.key));
    const open = truth() && openList(m, onOf(shell));
    shell.step("review", !!m && (!truth() || (!!open && open.every((t) => t.ok))));
  }
  shell.algorithm.on(() => steps());
  w.watch("steps", (s) => ({ m: modelOf(s), tagging: s.ui.tagging, areas: s.ui.areas }), (_, __, s) => steps(s), { same: w.shallow });
  // the tasks are ready while there is a model to walk, told again as it changes; none forgets which algorithm drew the last
  w.watch("ready", (s) => modelOf(s), (m) => { shell.tasks.ready(!!m, m ? (final(m) ? "done" : progress(m) > 0 ? "part" : "todo") : undefined); if (!m) ran = null; });
  // the curated ground truth shown read-only gives way to whatever the log hands over next
  shell.gt.on((m, why) => { if (m && why !== "act" && w.get().study.truth) w.set({ truth: null }); }, shell.signal);

  // act: a GT action from a page test; base: a document taken as the log's base; the parts add what they show
  window.vascular = { ...window.vascular, act: (/** @type {VascularAction} */ a) => shell.gt.act(a), base: (/** @type {ModelFile} */ doc) => shell.gt.base(doc, { note: "a test" }) };

  shell.algorithm.ready.then((list) => { algorithms = list; });

  return {
    shared: {},
    // another stack opens with no model, and none of what the view state held of the last but how vessels are drawn
    opening() { const was = w.get().study; ran = null; w.set({ ...VIEW, walk: fresh(was.walk), showWidths: was.showWidths }); },
    opened() { shell.status(truth() ? "Stack loaded. Press Run algorithm to draw its vessel model." : "Stack loaded. Press Start to draw its vessel model."); },
    result(action, meta) {
      if (action !== "run") return;
      shell.busy(false);
      ran = running; running = null;
      shell.status(`The vessel model is drawn: ${/** @type {RunMeta} */ (meta).edges.length} vessels, in ${/** @type {RunMeta} */ (meta).score?.seconds ?? "?"} s.`);
      shell.gt.ran({ algorithm: { key: /** @type {string} */ (ran), params: { z_step: zStep } }, output: meta });
      steps();
      // drawn before the busy veil's lift is heard, so the keyboard falls on the run's model, not the empty one's controls
      w.flush();
    },
    starting,
    error() { if (running) { running = null; shell.busy(false); } },
    async settled() { if (running) await shell.until("result:run"); },
  };
}
