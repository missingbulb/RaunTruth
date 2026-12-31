// TestStudy's logic, run in the sandbox (req/shell/study/sandbox/state): the count and its marks are its ground truth, kept
// as GT actions (model/gt_actions.js); it adds the threshold to a count, makes the run of its answer, and says when the
// count is done and when the walk starts again. It has no page to touch.
import * as gtActions from "./model/gt_actions.js";
import { document as docOf } from "./model/gt_actions.js";
import { runOf, THRESHOLD } from "./model/count.js";
import { byId } from "./model/marks.js";

export const truth = gtActions;
// the pixels this visit's Count counted ({bytes})
export const viewState = { counted: null };
export const watches = { runtime: ["model", "why", "action", "blank", "ui.selected", "study.counted", "study.byRun", "page.image"] };

export function mount(shell) {
  const w = shell.watched;
  // another image, or another model taken, starts the walk again; a mark gone is no longer selected
  shell.gt.on((m, why) => {
    const { selected } = w.get().ui;
    if (why === "open" || why === "load") w.set({ counted: null, selected: null, task: null });
    else if (m && selected !== null && !byId(m, selected)) w.set({ selected: null });
  });
  w.watch("count-step", (s) => ({ done: s.model ? (s.study.byRun ? !!s.study.counted : !s.blank) : null, image: s.page.image }), ({ done }) => {
    if (done !== null) shell.step("count", done);
  }, { same: w.shallow });
  return {
    // the count with no mark, before any run
    blank: () => docOf({ threshold: THRESHOLD, count: 0, marks: [], checked: false }),
    // the shell's Run algorithm (req/shell/processing/runner): the count's threshold with the call
    starting() { shell.busy(true, "Counting…"); return { threshold: THRESHOLD }; },
    result(action, meta, bytes) {
      shell.busy(false);
      w.set({ counted: { bytes } });
      shell.status("Counted.");
      return runOf(meta, bytes, w.get().page.image);
    },
  };
}
