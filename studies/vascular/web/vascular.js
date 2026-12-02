// The vascular study's page: the stack in the shell's 3D viewer; Processing runs an extraction algorithm in the page's
// Python and opens the vessel model it draws over the stack or beside it, to correct (model_view.js); while the study
// makes ground truth its tasks are in the left bar (tasks.js). The corrected model is sent as ground truth.
import * as MV from "./model-layer/model_view.js";
import * as Mo from "./model/model.js";
import * as pictures from "./gt-controls/item_pictures.js";
import * as tasks from "./gt-controls/tasks.js";
import * as summary from "./summary/summary_view.js";
import { order } from "./image/channel_order.js";
import { oldEdits } from "./gt-controls/old_edits.js";

export function mount(shell) {
  // whether the study makes ground truth now (edit mode); the mode changes in place, which the tasks' tagging tells
  // (req/shell/analysis/modes)
  const { $ } = shell, V = shell.viewer.three, truth = () => shell.makesTruth;
  let algorithms = [], ran = null, running = null, zStep = null;
  // the view on show is the shell's, its imageView and flat (req/shell/image/views-2d)
  const views = { ...shell.views, now: () => ({ content: shell.page.get("imageView"), flat: !!shell.page.get("flat") }) };
  MV.init(V, shell.signal, truth, shell.actions, shell.gt, (t, err) => shell.status(t, err), () => shell.page.get("modelShown"), shell.popup, views);
  shell.page.watch("modelShown", MV.markingsChanged, { signal: shell.signal });
  for (const key of ["imageView", "flat"]) shell.page.watch(key, MV.viewChanged, { signal: shell.signal });
  shell.signal.addEventListener("abort", () => MV.leave());
  pictures.init(V);
  // the summary and its mask show the model on the image, in view mode and edit mode alike
  summary.init(V, shell, () => MV.current());
  tasks.init(V, shell.tasks, () => { steps(); summary.changed(); }, submit, shell.actions, (map) => shell.viewer.areaMap(map), shell.area);

  // ---------- the shell's Run algorithm (req/shell/processing/runner): the stack's file and its z-step with the call ----------
  function starting() {
    const a = chosen();
    running = a?.key ?? null; zStep = V.S.zsFrom ? V.S.zs : null;
    shell.busy(true, `Drawing the vessel model with ${a?.title ?? "the algorithm"}…`);
    return { source: shell.state.fileName, z_step: zStep };
  }
  const chosen = () => algorithms.find((a) => a.key === shell.algorithm.key);
  shell.algorithm.on(() => steps());

  // ---------- the study's steps ----------
  function steps() {
    const m = MV.current();
    shell.step("find", !!m && !shell.gt.blank() && (!ran || ran === shell.algorithm.key));
    const open = truth() && tasks.open();
    shell.step("review", !!m && (!truth() || (!!open && open.every((t) => t.ok))));
  }
  MV.onChange((m) => { shell.tasks.ready(!!m); summary.changed(); if (!m) ran = null; steps(); });

  function submit() {
    const gt = MV.truth();
    if (!gt) return;
    shell.submitTruth({ count: gt.edits, items: truth() ? tasks.open() : gt.items,
      empty: "Correct the model first: approve or decline a vessel, judge a junction, do an area or draw a missed vessel." });
  }
  // a stack already open when the study comes in (a switch from another study)
  if (shell.page.get("image")) MV.stackOpened();
  // act: a GT action from a page test; base: a document taken as the log's base
  window.vascular = { tasks: tasks.inspect, model: MV.inspect, summary: summary.inspect, act: (a) => shell.gt.act(a), base: (doc) => shell.gt.base(doc, { note: "a test" }) };

  shell.algorithm.ready.then((list) => { algorithms = list; });

  return {
    order,
    opening() { ran = null; MV.stackOpened(); },
    // the stack with no vessel, before any run; none where the stack does not record its µm per pixel
    blank() {
      const im = shell.page.get("image");
      if (!(im?.um > 0)) return null;
      return { format: Mo.FORMAT, status: "draft", source: im.name, slices: im.Z, size_px: [im.W, im.H], um_per_px: im.um,
        z_step_um: im.spacing ?? null, nodes: [], edges: [], reviewed_regions: [], dense_regions: [], excluded_regions: [] };
    },
    opened() { shell.status(truth() ? "Stack loaded. Press Run algorithm to draw its vessel model." : "Stack loaded. Press Start to draw its vessel model."); },
    result(action, meta) {
      if (action !== "run") return;
      shell.busy(false);
      ran = running; running = null;
      shell.status(`The vessel model is drawn: ${meta.edges.length} vessels, in ${meta.score?.seconds ?? "?"} s.`);
      shell.gt.ran({ algorithm: { key: ran, params: { z_step: zStep } }, output: meta });
      shell.gt.legacy(oldEdits(meta));
      steps();
    },
    // a curated ground truth's final results (req/shell/ground-truth/view): the corrected model drawn as a model is,
    // with none of the tasks' marks
    showTruth(doc) {
      MV.drawn(JSON.stringify(doc), "curated ground truth");
      const m = MV.current();
      steps();
      return m ? `${m.segments.length} vessel segments` : "a vessel model that could not be read";
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { MV.stackOpened(); steps(); },
    starting,
    error() { if (running) { running = null; shell.busy(false); } },
    async settled() { if (running) await shell.until("result:run"); },
  };
}
