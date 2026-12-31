// TestStudy's page: its UI parts, drawn from the shell's watched state (req/shell/study/watched). What it decides, its
// ground truth, its count and its walk, and what it draws over the image, is its logic's (logic.js), and its panels are
// their own (ground-truth-tasks/, summary-box/), all of which run in the sandbox (req/shell/study/sandbox).
import * as modelEditLayer from "./model-edit-layer/edit.js";

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "model-edit-layer": modelEditLayer };
// the study's own view state, beside its logic's: whether the count is done only by a count of this visit
export const viewState = { byRun: false };

export function mount(shell) {
  const w = shell.watched;
  // seeded by a test: the step is done only by a count of this visit, as a study whose first step is its own run in the page
  const byRun = () => w.set({ byRun: localStorage.getItem("teststudy-step-by-run") === "1" });
  byRun(); shell.gt.on(byRun);

  window.teststudy = { model: () => shell.gt.model(), truth: () => w.get().study.truth };
  return {
    // a setting of its own kept on this device, for the shell's Manage storage and Settings (req/shell/storage/manage)
    stored: (key) => (key === "teststudy-show-v1" ? { group: "settings", what: "Show menu of the image view" } : null),
  };
}
