// TestStudy's page: the shell's two algorithms run at a fixed threshold, and the count; the count and its marks
// are its ground truth, kept as GT actions (model/gt_actions.js). Its UI parts draw the rest from the shell's watched
// state (req/shell/study/watched); this module runs the count and keeps what the run made that the log does not.
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as toolbarControls from "./toolbar-controls/pins.js";
import * as summaryBox from "./summary-box/summary.js";
import { byId } from "./model/marks.js";

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "toolbar-controls": toolbarControls, "summary-box": summaryBox };
// the panels and stylesheet of the page itself, files beside it
export const panels = "teststudy.html";
// the study's own view state: the pixels this visit's Count counted ({bytes}), and the curated ground truth's
// document shown read-only
export const viewState = { counted: null, truth: null };

// the grey level the count is above: the algorithm's own, never a setting on the page
const THRESHOLD = 128;

export function mount(shell) {
  const w = shell.watched;
  // another image, or another model taken, starts the walk again; a mark gone is no longer selected
  shell.gt.on((m, why) => {
    if (why === "open" || why === "load") w.set({ counted: null, selected: null, task: null });
    else if (m && !byId(m, w.get().ui.selected)) w.set({ selected: null });
  }, shell.signal);
  // seeded by a test: the step is done only by a count of this visit, as a study whose first step is its own run in the page
  const byRun = localStorage.getItem("teststudy-step-by-run") === "1";
  w.watch("count-step", (s) => ({ done: s.model ? (byRun ? !!s.study.counted : !shell.gt.blank()) : null, image: s.page.image }), ({ done }) => {
    if (done !== null) shell.step("count", done);
  }, { same: w.shallow });

  window.teststudy = { model: () => shell.gt.model(), truth: () => w.get().study.truth };
  return {
    shared: { THRESHOLD },
    // the shell's Run algorithm (req/shell/processing/runner): the count's threshold with the call
    starting() { shell.busy(true, "Counting…"); return { threshold: THRESHOLD }; },
    result(action, meta, bytes) {
      shell.busy(false);
      const { W, H } = shell.state, sum = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let i = 0; i < bytes.length; i++) if (bytes[i]) {
        const x = i % W, y = Math.floor(i / W), q = (x >= W / 2 ? 1 : 0) + (y >= H / 2 ? 2 : 0);
        sum[q][0] += x; sum[q][1] += y; sum[q][2]++;
      }
      const spots = sum.filter((s) => s[2]).map((s) => [Math.round(s[0] / s[2]), Math.round(s[1] / s[2])]);
      w.set({ counted: Object.freeze({ bytes }) });
      shell.status("Counted.");
      shell.gt.ran({ algorithm: { key: shell.algorithm.key, params: { threshold: THRESHOLD } },
        output: { threshold: THRESHOLD, count: meta.count, spots } });
      // an old store of this study's own, for the tests of shell.gt.legacy
      const key = `fx-legacy:${shell.state.fileName}`;
      let old = null;
      try { old = JSON.parse(localStorage.getItem(key)); } catch { /* no old store */ }
      if (old?.actions) shell.gt.legacy({ actions: old.actions, from: "marks kept in this browser before Edit History", forget: () => localStorage.removeItem(key) });
      else if (old?.model) shell.gt.legacy({ model: old.model, count: old.edits, from: "marks kept in this browser before Edit History", forget: () => localStorage.removeItem(key) });
    },
  };
}
