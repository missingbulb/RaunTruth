// TestStudy's ground-truth panel, in a frame of its own (req/shell/study/sandbox/panels): its tasks, checking the count and
// its marks, each mark an item of the second (req/shell/ground-truth/selection), the open one the tagger's choice, else the
// first not done, open once there is a count and the tagger tags; the count's line and its tick; a mark added or deleted; and
// the tiles, where the study file cuts images into them.
import { final } from "../model/gt_actions.js";
import { byId, openTask, selectedMark, progress } from "../model/marks.js";

export const watches = { tasks: ["model", "result", "read", "ui.task", "ui.selected", "ui.tagging", "ui.areas", "study.truth", "page.image"] };

export function mount(shell) {
  const $ = shell.$, w = shell.watched, model = () => w.get().model;
  const go = ({ task: key, item }) => w.set({ task: key, selected: key === "marks" ? item ?? model()?.marks[0]?.id ?? null : null });
  shell.tasks.list([{ key: "check", name: "Count checked", title: "Whether the count is right" },
    { key: "marks", name: "Marks", title: "Each mark where it belongs" }], {
    submit: () => shell.submitTruth({ count: model() ? 1 : 0, items: [], empty: "Count first." }),
    pick: (key) => { if (model()) go({ task: key }); },
    tagging: () => w.set({ task: null, selected: null }),
    untick: (key) => { if (key === "check") shell.gt.act({ type: "check", on: false }); },
    itemsOf: (id) => { const m = model(); return byId(m, id) ? [{ task: "marks", item: id, done: final(m) }] : []; },
    go,
  });
  w.watch("result", ({ result, read, study: { truth } }) => ({ count: result?.count, read: !!read, truth }), ({ count, read, truth }) => {
    const c = truth?.labels?.[0];
    const says = truth ? (c ? `Ground truth: ${c.count} pixels above ${c.threshold}` : "Ground truth: nothing counted")
      : count === undefined || read ? "Nothing counted yet." : `${count} pixels ${shell.algorithm.title} the threshold`;
    shell.put($("#fx-result"), { textContent: says });
  }, { same: w.shallow });
  w.watch("counts", (s) => progress(s.model), ({ has, done, marks }, was) => {
    // the count checked, the tagger's choice of task is over, as a verdict moves the walk on
    if (done && !was?.done) w.set({ task: null });
    shell.tasks.count("check", done ? 1 : 0, 1);
    shell.tasks.count("marks", marks, null, done);
    shell.tasks.ready(has, has ? (done ? "done" : "todo") : undefined);
    $("#fx-done").checked = done;
  }, { same: w.shallow });
  // a model taken up finished opens no task and may still be changed; a task's tools fold with it
  let opened = false;
  w.watch("open", (s) => ({ on: !!s.ui.tagging && !!s.model, key: s.ui.tagging ? openTask(s.model, s.ui.task) : null, mark: selectedMark(s.model, s.ui.task, s.ui.selected)?.id ?? null }), ({ on, key, mark }) => {
    opened ||= !!key;
    shell.tasks.open(key && { task: key, item: key === "marks" ? mark : null });
    $("#fx-check").hidden = $("#fx-marks-tools").hidden = !on || (opened && !key);
  }, { same: w.shallow });
  $("#fx-done").onchange = async () => { if (!await shell.gt.act({ type: "check", on: $("#fx-done").checked })) $("#fx-done").checked = final(model()); };

  w.watch("tools", (s) => ({ has: !!s.model, one: !!selectedMark(s.model, s.ui.task, s.ui.selected) }), ({ has, one }) => {
    $("#fx-del").disabled = !one;
    $("#fx-add").disabled = !has;
  }, { same: w.shallow });
  $("#fx-add").onclick = () => {
    const { model: m, page: { image: { W, H } } } = w.get();
    w.set({ selected: null });
    shell.gt.act({ type: "add-mark", mark: "m" + m.next, to: [Math.round(W / 2), Math.round(H / 2)] });
  };
  $("#fx-del").onclick = () => {
    const s = w.get(), m = selectedMark(s.model, s.ui.task, s.ui.selected);
    if (m) shell.gt.act({ type: "delete-mark", mark: m.id });
  };

  // the tiles the study file cuts an image into, where it cuts it (req/shell/ground-truth/area-map,
  // req/shell/analysis/area-key): their map while tagging, a tile picked framed, which key T leaves for the whole image;
  // a tile begun once picked, done once the count is checked with it open
  let tile = null;
  const begun = new Set(), done = new Set(), AREAS = shell.tasks.areas;
  const tiles = (s) => ({ on: !!s.ui.tagging && !!s.page.image && (s.ui.areas ?? 0) > 1, n: s.ui.areas, W: s.page.image?.W, H: s.page.image?.H });
  const drawTiles = ({ on, n, W, H }) => {
    if (!on) {
      if (tile != null) { tile = null; AREAS.current(null); }
      return AREAS.map(null);
    }
    const said = (a) => (done.has(a) ? "done" : begun.has(a) ? "begun" : "not started");
    AREAS.map({ n, now: tile, state: (a) => ({ mark: done.has(a) ? "done" : begun.has(a) ? "part" : "", title: `Tile ${a + 1}: ${said(a)}` }),
      pick(a) {
        tile = a; begun.add(a);
        AREAS.current(AREAS.box(a, n, W, H), 0.6);
        drawTiles(tiles(w.get()));
      } });
  };
  w.watch("tiles", tiles, drawTiles, { same: w.shallow });
  w.watch("tile-done", (s) => final(s.model), (checked) => { if (checked && tile != null) { done.add(tile); drawTiles(tiles(w.get())); } });
}
