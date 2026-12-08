// The fixture study's page: the shell's two algorithms run at a fixed threshold, and the count; the count and its marks
// are its ground truth, kept as GT actions (ground-truth-tasks/gt_actions.js). Its UI parts draw the rest (req/shell/study/parts);
// this module holds what they share: the selection, the counted pixels, and draws, which each part adds its drawing to
// and which run, in the parts' order, after each change of the shell's log.
// the grey level the count is above: the algorithm's own, never a setting on the page
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as toolbarControls from "./toolbar-controls/pins.js";
import * as summaryBox from "./summary-box/summary.js";

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "toolbar-controls": toolbarControls, "summary-box": summaryBox };
// the panels and stylesheet of the page itself, files beside it
export const panels = "fixture.html";

const THRESHOLD = 128;

export function mount(shell) {
  const fx = { THRESHOLD, selected: null, mask: null, truthDoc: null, draws: [], model: () => shell.gt.model() };
  fx.redraw = (m = fx.model(), why = "act") => { for (const draw of fx.draws) draw(m, why); };
  fx.select = (id) => { fx.selected = id; fx.redraw(); };
  shell.gt.on((m, why) => {
    if (why === "open" || why === "load") { fx.mask = null; fx.selected = null; }
    if (m && fx.selected && !m.marks.some((k) => k.id === fx.selected)) fx.selected = null;
    fx.redraw(m, why);
    if (m) shell.step("count", !shell.gt.blank());
  }, shell.signal);

  window.fixture = { model: fx.model, truth: () => fx.truthDoc };
  return {
    shared: fx,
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
      fx.mask = bytes;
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
