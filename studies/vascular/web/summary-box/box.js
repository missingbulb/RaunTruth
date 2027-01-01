// The vascular study's summary box: what the vessel model adds up to over the tissue the shell's mask outlines, in
// view mode and edit mode alike (summary_view.js).
import { modelOf } from "../model/seen.js";
import * as summary from "./summary_view.js";
/** @import { VascularPart } from "../vascular.js" */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html", style = "summary.css";

/** @param {VascularPart} shell */
export function mount(shell) {
  summary.init(shell, (s) => (s.result ? modelOf(s) : null));
  window.vascular = { ...window.vascular, summary: summary.inspect };
  return {};
}
