// The vascular study's page: the stack in the shell's 3D viewer; Processing runs an extraction algorithm in the page's
// Python and opens the vessel model it draws over the stack or beside it, to correct. Its UI parts (req/shell/study/parts)
// draw the model (model-view-layer/), its tasks while it makes ground truth (ground-truth-tasks/) and what the model adds up to
// (summary-box/); this module runs the algorithm and keeps the study's steps, which the parts share.
import * as MV from "./model-view-layer/model_view.js";
import * as tasks from "./ground-truth-tasks/tasks.js";
import * as summary from "./summary-box/summary_view.js";
import { oldEdits } from "./ground-truth-tasks/old_edits.js";
import * as channelDisplay from "./channel-display/channel_order.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/controls.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/box.js";

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "channel-display": channelDisplay, "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };
// the panels and stylesheet of the page itself, files beside it
export const style = "vascular.css";


export function mount(shell) {
  // whether the study makes ground truth now (edit mode); the mode changes in place, which the tasks' tagging tells
  // (req/shell/analysis/modes)
  const V = shell.viewer.three, truth = () => shell.makesTruth;
  let algorithms = [], ran = null, running = null, zStep = null;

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

  // act: a GT action from a page test; base: a document taken as the log's base
  window.vascular = { tasks: tasks.inspect, model: MV.inspect, summary: summary.inspect, act: (a) => shell.gt.act(a), base: (doc) => shell.gt.base(doc, { note: "a test" }) };

  shell.algorithm.ready.then((list) => { algorithms = list; });

  return {
    shared: { steps },
    opening() { ran = null; MV.stackOpened(); },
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
    starting,
    error() { if (running) { running = null; shell.busy(false); } },
    async settled() { if (running) await shell.until("result:run"); },
  };
}
