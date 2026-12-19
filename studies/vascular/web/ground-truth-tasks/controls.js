// The vascular study's ground-truth controls: its tasks in the left bar while it makes ground truth (tasks.js), the
// pictures their cards show (item_pictures.js), the corrected model sent as ground truth, and the stack with no vessel.
import { modelOf, truthOf } from "../model/seen.js";
import { onOf, openList } from "../model/walk.js";
import * as pictures from "./item_pictures.js";
import { tasksBox } from "./tasks.js";
/** @import { VascularPart } from "../vascular.js" */
/** @import { Graph } from "../model/model.js" */
/** @import { PageImage, TruthCheck } from "../../../../web/study/study_contract.js" */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";

/** @param {VascularPart} shell */
export function mount(shell) {
  const w = shell.watched;
  pictures.init(shell.viewer.three, (key) => shell.look(key).colour ?? '');
  function submit() {
    const m = modelOf(w.get()), gt = truthOf(m, shell.gt.count());
    if (!gt) return;
    shell.submitTruth({ count: gt.edits, items: shell.makesTruth ? /** @type {TruthCheck[]} */ (openList(m, onOf(shell))) : gt.items,
      empty: "Correct the model first: approve or decline a vessel, judge a junction, do an area or draw a missed vessel." });
  }
  const inspect = tasksBox(shell, submit);
  window.vascular = { ...window.vascular, tasks: inspect };
  return {
    // the stack with no vessel, before any run; none where the stack does not record its µm per pixel
    /** @returns {Graph | null} */
    blank() {
      const im = shell.page.get("image");
      if (!(/** @type {number} */ (im?.um) > 0)) return null;
      return { image: { name: /** @type {PageImage} */ (im).name, size: [/** @type {PageImage} */ (im).W, /** @type {PageImage} */ (im).H, /** @type {PageImage} */ (im).Z], um_per_px: /** @type {number} */ (/** @type {PageImage} */ (im).um), ...(/** @type {PageImage} */ (im).spacing != null && { z_step_um: /** @type {PageImage} */ (im).spacing }) }, nodes: [], links: [] };
    },
  };
}
