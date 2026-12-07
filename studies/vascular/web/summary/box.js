// The vascular study's summary part: what the vessel model adds up to over the tissue the shell's mask outlines, in
// view mode and edit mode alike (summary_view.js).
import * as MV from "../model-layer/model_view.js";
import * as summary from "./summary_view.js";

export function mount(shell) {
  summary.init(shell.viewer.three, shell, () => MV.current());
  return {};
}
