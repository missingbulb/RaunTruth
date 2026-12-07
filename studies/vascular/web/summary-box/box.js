// The vascular study's summary box: what the vessel model adds up to over the tissue the shell's mask outlines, in
// view mode and edit mode alike (summary_view.js).
import * as MV from "../model-view-layer/model_view.js";
import * as summary from "./summary_view.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";

export function mount(shell) {
  summary.init(shell.viewer.three, shell, () => MV.current());
  return {};
}
