// TestStudy's ground-truth controls: its tasks, checking the count and its marks, each mark an item of the second
// (req/shell/ground-truth/selection), the open one the tagger's choice, else the first not done, open once there is a
// count and the tagger tags; the count's tick; the tiles, where the study file cuts images into them; and the count with no
// mark, before any run.
import { final, document as docOf } from "../model/gt_actions.js";
import { openTask, selectedMark, progress } from "../model/marks.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html";

export function mount(shell, { THRESHOLD }) {
  const $ = shell.$, w = shell.watched, model = () => w.get().model;
  const submit = () => {
    shell.submitTruth({ count: model() ? 1 : 0, items: [], empty: "Count first." });
  };
  const go = ({ task: key, item }) => w.set({ task: key, selected: key === "marks" ? item ?? model()?.marks[0]?.id ?? null : null });
  shell.tasks.list([{ key: "check", name: "Count checked", title: "Whether the count is right" },
    { key: "marks", name: "Marks", title: "Each mark where it belongs" }], {
    submit, pick: (key) => { if (model()) go({ task: key }); },
    tagging: () => w.set({ task: null, selected: null }),
    untick: (key) => { if (key === "check") shell.gt.act({ type: "check", on: false }); },
    itemsOf: (id) => { const m = model(); return m?.marks.some((k) => k.id === id) ? [{ task: "marks", item: id, done: final(m) }] : []; },
    go,
    current: () => {
      const s = w.get(), key = s.ui.tagging ? openTask(s.model, s.ui.task) : null;
      return key ? { task: key, item: key === "marks" ? selectedMark(s.model, s.ui.task, s.ui.selected)?.id ?? null : null } : null;
    },
  });
  w.watch("counts", (s) => progress(s.model), ({ has, done, marks }, was) => {
    // the count checked, the tagger's choice of task is over, as a verdict moves the walk on
    if (done && !was?.done) w.set({ task: null });
    shell.tasks.count("check", done ? 1 : 0, 1);
    shell.tasks.count("marks", marks, null, done);
    shell.tasks.ready(has, has ? (done ? "done" : "todo") : undefined);
    $("#fx-check").hidden = $("#fx-marks-tools").hidden = !has;
    $("#fx-done").checked = done;
  }, { same: w.shallow });
  w.watch("open", (s) => ({ key: openTask(s.model, s.ui.task), tagging: s.ui.tagging }), ({ key }) => {
    const body = shell.tasks.open(key)?.querySelector(".task-body");
    if (body) body.append($("#fx-check"), $("#fx-marks-tools"));
  }, { same: w.shallow });
  // the tiles the study file cuts an image into, where it cuts it (req/shell/ground-truth/area-map,
  // req/shell/analysis/area-key): their map while tagging, a tile picked framed, which key T leaves for the whole image;
  // a tile begun once picked, done once the count is checked with it open
  let tile = null;
  const begun = new Set(), done = new Set(), AREAS = shell.tasks.areas;
  const tiles = (s) => ({ on: !!s.ui.tagging && !!s.page.image && (s.ui.areas ?? 0) > 1, n: s.ui.areas, W: s.page.image?.W, H: s.page.image?.H });
  const drawTiles = ({ on, n, W, H }) => {
    if (!on) {
      if (tile != null) { tile = null; shell.area.current(null); }
      return shell.viewer.areaMap(null);
    }
    const said = (a) => (done.has(a) ? "done" : begun.has(a) ? "begun" : "not started");
    shell.viewer.areaMap({ n, now: tile, state: (a) => ({ mark: done.has(a) ? "done" : begun.has(a) ? "part" : "", title: `Tile ${a + 1}: ${said(a)}` }),
      pick(a) {
        tile = a; begun.add(a);
        const box = AREAS.box(a, W, H);
        shell.area.current((framed) => (framed ? shell.viewer.frame(box, 0.6) : shell.viewer.fit()));
        shell.viewer.frame(box, 0.6);
        drawTiles(tiles(w.get()));
      } });
  };
  w.watch("tiles", tiles, drawTiles, { same: w.shallow });
  w.watch("tile-done", (s) => final(s.model), (checked) => { if (checked && tile != null) { done.add(tile); drawTiles(tiles(w.get())); } });
  $("#fx-done").onchange = async () => { if (!await shell.gt.act({ type: "check", on: $("#fx-done").checked })) $("#fx-done").checked = final(model()); };
  return {
    // the count with no mark, before any run
    blank: () => docOf({ threshold: THRESHOLD, count: 0, marks: [], checked: false }),
  };
}
