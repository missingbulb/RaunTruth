// The Microglia Finder's page module: its lifecycle. The finder (the study's Python) proposes cells, each a soma's centre;
// the tagger's verdicts, the cells they add and the areas they check are GT actions in the shell's log
// (model/gt_actions.js), and where the walk stands is the shell's view state (model/walk.js), which the parts draw
// from (req/shell/study/watched).
import * as G from "./model/gt_actions.js";
import { cell, fieldOf, imageOf } from "./model/cells.js";
import { walk, restart } from "./model/walk.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/summary.js";
/** @import { StudyShell, PartShell, StudyHooks, StudyParts, Snapshot, PageImage } from "../../../web/study/study_contract.js" */
/** @import { Model, Action, Doc } from "./model/gt_actions.js" */
/** @import { WalkView } from "./model/walk.js" */
/**
 * @typedef {"brush" | "erase"} Tool
 * @typedef {{started: boolean, back: WalkView["back"], moved: number, frame: boolean, tool: Tool | null}} MgView
 * @typedef {{selected: string, hover: unknown, task: string, area: number}} MgKeys
 * @typedef {StudyShell<MgView, Model, Action, Doc, MgKeys, string>} MgShell
 * @typedef {PartShell<MgView, Model, Action, Doc, MgKeys, string>} MgPartShell
 * @typedef {Snapshot<MgView, Model, Action, MgKeys>} MgSnapshot
 * @typedef {{$bytes: number[], dtype: string, shape: number[]}} MetaArray
 * @typedef {{box: number[], runs: number[]}} MetaMask
 * @typedef {{area?: number | null, soma_area?: number | null, primary?: number | null, tips?: number | null, junctions?: number | null, length?: number | null, sholl_max?: number | null, shell_max?: number | null, solidity?: number | null}} CellShape
 * @typedef {{id: string, x: number, y: number, r?: number, strength?: number, nucleus?: number[], mask?: MetaMask, shape?: CellShape}} MetaCell
 * @typedef {{cells?: MetaCell[], cd68?: MetaArray, iba1?: MetaArray, um?: number}} FinderMeta
 * @typedef {FinderMeta & {cd68: MetaArray, iba1: MetaArray, um: number}} MapsMeta
 * @typedef {CellShape & {of?: MetaMask}} FoundShape
 * @typedef {{cd68: Uint8Array | Uint16Array, iba1: Uint8Array | Uint16Array, W: number, H: number, um: number}} FoundMaps
 * @typedef {{maps: FoundMaps | null, shapes: Map<string, FoundShape | undefined>, listeners: Set<() => void>}} Found
 * @typedef {{found: () => Found, onFound: (f: () => void) => void}} MgShared
 */

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
/** @satisfies {StudyParts<MgPartShell, MgShared, string, Doc>} */
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };
// the study's own view state, the walk's (model/walk.js): whether it has begun, the steps gone through, newest last, how
// many times the tagger moved it and whether that move frames its area; and the outline tool on (brush, erase or
// none)
/** @type {MgView} */
export const viewState = { started: false, back: Object.freeze([]), moved: 0, frame: false, tool: null };

// an array the finder's answer carries, out of the bytes it came with ({$bytes: [offset, length], dtype, shape} in meta)
/** @type {Record<string, Uint8ArrayConstructor | Uint16ArrayConstructor>} */
const KINDS = { uint8: Uint8Array, uint16: Uint16Array };
/** @param {Uint8Array | null} bytes @param {MetaArray | undefined} a */
const arrayOf = (bytes, a) => {
  if (!a?.$bytes || !bytes || !KINDS[a.dtype]) return null;
  const [o, n] = a.$bytes;
  return new KINDS[a.dtype](new Uint8Array(bytes).slice(o, o + n).buffer);
};

/** @param {MgShell} shell @returns {StudyHooks<MgShared>} */
export function mount(shell) {
  const st = shell.state, w = shell.watched, AREAS = shell.tasks.areas;
  // what the last run found beside its cells, for the summary (summary-box): the image's CD68 puncta and Iba1
  // foreground, and each cell's measured shape by id; none until a run on the image open
  /** @type {Found} */
  const found = { maps: null, shapes: new Map(), listeners: new Set() };
  const said = () => { for (const f of found.listeners) f(); };
  // another image, run or model taken starts the walk again; a cell gone is no longer selected
  shell.gt.on((m, why) => {
    if (why === "open" || why === "load" || why === "run" || why === "clear") w.set({ ...restart, selected: null, tool: null });
    if (why === "open" || why === "clear") { found.maps = null; found.shapes = new Map(); said(); }
    else if (!cell(m, w.get().ui.selected)) w.set({ selected: null });
  }, shell.signal);
  // the study's steps (req/shell/steps): its run done while a finder's cells are on the image, its review once the model is final
  w.watch("steps", (s) => (s.model ? { ran: !shell.gt.blank(), final: G.final(s.model) } : null), (now) => {
    if (now) for (const p of shell.study?.phases ?? []) shell.step(p.key, p.action ? now.ran : now.final);
  }, { same: w.shallow });

  // for the study's page tests, which drive it from outside
  const field = w.memo(/** @param {number | null} n @param {PageImage | null} image */ (n, image) => fieldOf(AREAS, n, image));
  const walked = () => { const s = w.get(); return walk(s.model, field(s.ui.areas, s.page.image)); };
  window.microglia = { model: () => shell.gt.model(), document: () => shell.gt.document(), walk: () => walked().map(({ key, a, t, done }) => ({ key, a, t, done })),
    current: () => { const s = w.get(); return { cur: s.study.started ? s.ui.task : undefined, area: s.ui.area, sel: s.ui.selected }; } };

  return {
    // the summary's share of the last run: its maps, its cells' shapes, and a word whenever they change
    shared: { found: () => found, onFound: (f) => found.listeners.add(f) },
    opening() { w.set({ ...restart, area: null, selected: null }); },
    // the shell's Run algorithm (req/shell/processing/runner)
    starting() { shell.busy(true, "Finding cells…"); },
    /** @param {string} action @param {FinderMeta | null} meta @param {Uint8Array | null} bytes */
    result(action, meta, bytes) {
      if (action === "measure") {
        for (const c of meta?.cells ?? []) found.shapes.set(c.id, c.shape);
        return said();
      }
      if (action !== "run") return;
      shell.busy(false);
      shell.status("Done.");
      const cd68 = arrayOf(bytes, meta?.cd68), iba1 = arrayOf(bytes, meta?.iba1);
      found.maps = cd68 && iba1 ? { cd68, iba1, W: /** @type {MapsMeta} */ (meta).cd68.shape[1], H: /** @type {MapsMeta} */ (meta).cd68.shape[0], um: /** @type {MapsMeta} */ (meta).um } : null;
      found.shapes = new Map((meta?.cells ?? []).filter((c) => c.shape).map((c) => [c.id, { ...c.shape, of: c.mask }]));
      said();
      // the run's output, {model, hints} (microglia_finder.py's model): its cells without the finder's strength, no hint
      const cells = (meta?.cells ?? []).map(({ shape: _s, strength: _t, ...c }) => c);
      shell.gt.ran({ algorithm: { key: shell.algorithm.key, params: {} }, output: { model: { format: G.FORMAT, image: imageOf(st), cells }, hints: {} } });
    },
    error() { shell.busy(false); },
  };
}
