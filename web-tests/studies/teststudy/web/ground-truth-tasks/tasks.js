// TestStudy's ground-truth controls: its tasks, checking the count and its marks, each mark an item of the second
// (req/shell/ground-truth/selection), the open one the tagger's choice, else the first not done, open once there is a
// count and the tagger tags; the count's tick; and the count with no mark, before any run.
import { final, document as docOf } from "../model/gt_actions.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html";

export function mount(shell, fx) {
  const $ = shell.$;
  const submit = () => {
    shell.submitTruth({ count: fx.model() ? 1 : 0, items: [], empty: "Count first." });
  };
  let opened = null, shown = null, wasDone = false;
  const firstNotDone = (m) => (m && !final(m) ? "check" : null);
  const task = (m) => {
    const done = !!m && final(m);
    // the count checked, the tagger's choice of task is over, as a verdict moves the walk on
    if (done && !wasDone) opened = null;
    wasDone = done;
    shell.tasks.count("check", done ? 1 : 0, 1);
    shell.tasks.count("marks", m ? m.marks.length : null, null, done);
    shell.tasks.ready(!!m, m ? (done ? "done" : "todo") : undefined);
    $("#fx-check").hidden = $("#fx-marks-tools").hidden = !m;
    const key = m ? opened ?? firstNotDone(m) : null;
    if (key !== "marks") fx.selected = null;
    const row = shell.tasks.open(key);
    shown = row ? key : null;
    const body = row?.querySelector(".task-body");
    if (body) body.append($("#fx-check"), $("#fx-marks-tools"));
  };
  const go = ({ task: key, item }) => { opened = key; fx.selected = key === "marks" ? item ?? fx.model()?.marks[0]?.id ?? null : null; fx.redraw(); };
  shell.tasks.list([{ key: "check", name: "Count checked", title: "Whether the count is right" },
    { key: "marks", name: "Marks", title: "Each mark where it belongs" }], {
    submit, pick: (key) => { if (fx.model()) go({ task: key }); },
    tagging: () => { opened = null; fx.selected = null; task(fx.model()); },
    untick: (key) => { if (key === "check") shell.gt.act({ type: "check", on: false }); },
    itemsOf: (id) => (fx.model()?.marks.some((k) => k.id === id) ? [{ task: "marks", item: id, done: final(fx.model()) }] : []),
    go,
    current: () => (shown ? { task: shown, item: shown === "marks" ? fx.selected : null } : null),
  });
  // the walk settles what is selected before the layers draw it
  fx.draws.unshift((m, why) => {
    if (why === "open" || why === "load") opened = null;
    $("#fx-done").checked = !!m?.checked;
    task(m);
  });
  $("#fx-done").onchange = () => { if (!shell.gt.act({ type: "check", on: $("#fx-done").checked })) fx.redraw(); };
  return {
    // the count with no mark, before any run
    blank: () => docOf({ threshold: fx.THRESHOLD, count: 0, marks: [], checked: false }),
  };
}
