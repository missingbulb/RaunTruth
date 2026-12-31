// TestStudy's logic, run in the sandbox (req/shell/study/sandbox/state): the count and its marks are its ground truth, kept
// as GT actions (model/gt_actions.js); it adds the threshold to a count, makes the run of its answer, and says when the
// count is done and when the walk starts again; it draws the counted pixels and a ring per mark over the image, a
// wider one round the one selected, and says what a click there, a mark dragged, the right-click menu and the curated ground
// truth shown read-only do. It has no page to touch.
import * as gtActions from "./model/gt_actions.js";
import { document as docOf, run } from "./model/gt_actions.js";
import { runOf, THRESHOLD } from "./model/count.js";
import { byId, selectedMark } from "./model/marks.js";

export const truth = gtActions;
// a stack opens in 2D (req/shell/study/viewer-choice)
export const on3d = false;
// the pixels this visit's Count counted ({bytes}), and the curated ground truth's document shown read-only
export const viewState = { counted: null, truth: null };
export const watches = { runtime: ["model", "why", "action", "blank", "ui.selected", "ui.task", "ui.tagging", "study.counted", "study.byRun", "study.truth", "shown", "page.image"] };
const NONE = [];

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
  const pixels = shell.layer("counted", "model"), marks = shell.layer("marks", "model");
  w.watch("counted", (s) => s.study.counted, (counted) => {
    const { image } = w.get().page;
    pixels.mask(counted && image ? { w: image.W, h: image.H, bytes: counted.bytes.map((b) => (b ? 1 : 0)), palette: [{ colour: "#ff00c8", alpha: 0.4 }] } : null);
  });
  // the marks of a model shown read-only too
  w.watch("marks", (s) => s.shown?.marks ?? s.study.truth?.marks ?? NONE, (list) => marks.items(list.map(({ id, x, y }) => ({ id,
    svg: shell.svg("circle", { "data-id": id, cx: x, cy: y, r: 3, fill: "none", stroke: "#ffd400", "stroke-width": 1, "pointer-events": "all" }) }))));

  const ring = shell.layer("selected", "edit");
  w.watch("ring", (s) => selectedMark(s.shown, s.ui.task, s.ui.selected), (m) => ring.items(m ? [{ id: m.id,
    svg: shell.svg("circle", { "data-id": m.id, cx: m.x, cy: m.y, r: 5, fill: "none", stroke: "#ffd400", "stroke-width": 1, "pointer-events": "none" }) }] : []));
  // a mark dragged to a new place, shown there as it moves (req/shell/study/drag-preview)
  shell.gesture("move-mark", ({ id }) => {
    const base = w.get().model, m = byId(base, id), moved = (to) => ({ type: "move-mark", mark: id, to });
    if (!m) return null;
    w.set({ selected: id, task: "marks" });
    return {
      move: ({ at }) => run(base, moved([at.x, at.y])),
      end({ at }) { const to = [Math.round(at.x), Math.round(at.y)]; return to[0] !== m.x || to[1] !== m.y ? moved(to) : null; },
    };
  }).takes({ on: ["marks"] });

  // out of annotating, what a click picks; annotating, the tasks pick it (req/shell/ground-truth/selection)
  shell.answers("picked", ({ id }) => w.set({ selected: id }));
  // the point clicked, said in the status line, an item that never applies there, greyed with why, and the point itself as a note
  shell.menu(({ at }) => {
    const { image } = w.get().page, x = Math.round(at.x), y = Math.round(at.y);
    if (!image || at.x < 0 || at.y < 0 || at.x > image.W || at.y > image.H) return [];
    return [{ label: "Note this point", run: () => shell.status(`Noted ${x}, ${y}`) }, { label: "Forget this point", why: "Nothing is noted here yet" }, { note: `${x}, ${y}` }];
  });
  // the curated ground truth's final result, and no task; let go as the model shown read-only is taken into edit mode
  shell.answers("truth.show", ({ doc }) => {
    w.set({ truth: doc });
    return { says: doc.labels?.[0] ? `${doc.labels[0].count} pixels counted` : "nothing counted" };
  });
  shell.answers("truth.drop", () => w.set({ truth: null }));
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
