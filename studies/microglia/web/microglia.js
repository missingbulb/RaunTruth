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

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };
// the study's own view state, the walk's (model/walk.js): whether it has begun, the steps gone through, newest last, how
// many times the tagger moved it and whether that move frames its area; and the outline tool on (grow, brush, erase or
// none) and the brush's radius in image pixels
export const viewState = { started: false, back: Object.freeze([]), moved: 0, frame: false, tool: null, brush: 2 };

// an array the finder's answer carries, out of the bytes it came with ({$bytes: [offset, length], dtype, shape} in meta)
const KINDS = { uint8: Uint8Array, uint16: Uint16Array };
const arrayOf = (bytes, a) => {
  if (!a?.$bytes || !bytes || !KINDS[a.dtype]) return null;
  const [o, n] = a.$bytes;
  return new KINDS[a.dtype](new Uint8Array(bytes).slice(o, o + n).buffer);
};

export function mount(shell) {
  const st = shell.state, w = shell.watched, AREAS = shell.tasks.areas;
  // what the last run found beside its cells, for the summary (summary-box): the image's CD68 puncta and Iba1
  // foreground, and each cell's measured shape by id; none until a run on the image open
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
  const field = w.memo((n, image) => fieldOf(AREAS, n, image));
  const walked = () => { const s = w.get(); return walk(s.model, field(s.ui.areas, s.page.image)); };
  window.microglia = { model: () => shell.gt.model(), document: () => shell.gt.document(), walk: () => walked().map(({ key, a, t, done }) => ({ key, a, t, done })),
    current: () => { const s = w.get(); return { cur: s.study.started ? s.ui.task : undefined, area: s.ui.area, sel: s.ui.selected }; } };

  return {
    // the summary's share of the last run: its maps, its cells' shapes, and a word whenever they change
    shared: { found: () => found, onFound: (f) => found.listeners.add(f) },
    opening() { w.set({ ...restart, area: null, selected: null }); },
    // the shell's Run algorithm (req/shell/processing/runner)
    starting() { shell.busy(true, "Finding cells…"); },
    result(action, meta, bytes) {
      if (action === "measure") {
        for (const c of meta?.cells ?? []) found.shapes.set(c.id, c.shape);
        return said();
      }
      if (action !== "run") return;
      shell.busy(false);
      shell.status("Done.");
      const cd68 = arrayOf(bytes, meta?.cd68), iba1 = arrayOf(bytes, meta?.iba1);
      found.maps = cd68 && iba1 ? { cd68, iba1, W: meta.cd68.shape[1], H: meta.cd68.shape[0], um: meta.um } : null;
      found.shapes = new Map((meta?.cells ?? []).filter((c) => c.shape).map((c) => [c.id, { ...c.shape, of: c.mask }]));
      said();
      shell.gt.ran({ algorithm: { key: shell.algorithm.key, params: {} }, output: { image: imageOf(st), cells: (meta?.cells ?? []).map(({ shape: _, ...c }) => c) } });
    },
    error() { shell.busy(false); },
  };
}
