// The vascular study's ground-truth controls: its tasks in the left bar while it makes ground truth (tasks.js), the
// pictures their cards show (item_pictures.js), the corrected model sent as ground truth, and the stack with no vessel.
import * as MV from "../model-view-layer/model_view.js";
import * as Mo from "../model/model.js";
import * as pictures from "./item_pictures.js";
import * as tasks from "./tasks.js";
import * as summary from "../summary-box/summary_view.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";

export function mount(shell, v) {
  const V = shell.viewer.three, truth = () => shell.makesTruth;
  pictures.init(V);
  function submit() {
    const gt = MV.truth();
    if (!gt) return;
    shell.submitTruth({ count: gt.edits, items: truth() ? tasks.open() : gt.items,
      empty: "Correct the model first: approve or decline a vessel, judge a junction, do an area or draw a missed vessel." });
  }
  tasks.init(V, shell.tasks, () => { v.steps(); summary.changed(); }, submit, shell.actions, (map) => shell.viewer.areaMap(map), shell.area);
  return {
    // the stack with no vessel, before any run; none where the stack does not record its µm per pixel
    blank() {
      const im = shell.page.get("image");
      if (!(im?.um > 0)) return null;
      return { format: Mo.FORMAT, status: "draft", source: im.name, slices: im.Z, size_px: [im.W, im.H], um_per_px: im.um,
        z_step_um: im.spacing ?? null, nodes: [], edges: [], reviewed_regions: [], dense_regions: [], excluded_regions: [] };
    },
  };
}
