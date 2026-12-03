// The fixture's ground-truth controls: its one task, checking the count, open once there is one and the tagger tags,
// its tick, and the count with no mark, before any run.
import { final, document as docOf } from "./gt_actions.js";

export function mount(shell, fx) {
  const $ = shell.$;
  const submit = () => {
    shell.submitTruth({ count: fx.model() ? 1 : 0, items: [], empty: "Count first." });
  };
  const task = (m) => {
    const done = !!m && final(m);
    shell.tasks.count("check", done ? 1 : 0, 1);
    shell.tasks.ready(!!m, m ? (done ? "done" : "todo") : undefined);
    $("#fx-check").hidden = $("#fx-marks-tools").hidden = !m;
    const body = shell.tasks.open(m && !done ? "check" : null)?.querySelector(".task-body");
    if (body) body.append($("#fx-check"), $("#fx-marks-tools"));
  };
  const pick = (key) => { if (fx.model()) shell.tasks.open(key).querySelector(".task-body").append($("#fx-check"), $("#fx-marks-tools")); };
  shell.tasks.list([{ key: "check", name: "Count checked", title: "Whether the count is right" }], { submit, pick, tagging: () => task(fx.model()),
    untick: () => { shell.gt.act({ type: "check", on: false }); } });
  fx.draws.push((m) => { $("#fx-done").checked = !!m?.checked; task(m); });
  $("#fx-done").onchange = () => { if (!shell.gt.act({ type: "check", on: $("#fx-done").checked })) fx.redraw(); };
  return {
    // the count with no mark, before any run
    blank: () => docOf({ threshold: fx.THRESHOLD, count: 0, marks: [], checked: false }),
  };
}
