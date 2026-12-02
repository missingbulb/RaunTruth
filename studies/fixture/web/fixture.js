// The fixture study's page: the shell's two algorithms run at a fixed threshold, the count, and the counted pixels drawn over
// the image; the count and its marks are its ground truth, kept as GT actions (gt_actions.js), and checking the count is right
// its one task. Everything the page draws of that comes from the shell's log, through shell.gt.on.
import { final, document as docOf } from "./gt_actions.js";
// the grey level the count is above: the algorithm's own, never a setting on the page
const THRESHOLD = 128;

export function mount(shell) {
  const $ = shell.$, NS = "http://www.w3.org/2000/svg", RING = "#ffd400";
  let selected = null, mask = null, lastTruthDoc = null;
  const model = () => shell.gt.model();
  // a toggle of the study's own in the toolbar, pressed or not
  const pinsWait = (im) => { $("#fx-pins").disabled = !im; };
  shell.page.watch("image", pinsWait, { signal: shell.signal }); pinsWait(shell.page.get("image"));
  $("#fx-pins").onclick = (e) => e.currentTarget.setAttribute("aria-pressed", e.currentTarget.getAttribute("aria-pressed") !== "true");

  const submit = () => {
    shell.submitTruth({ count: model() ? 1 : 0, items: [], empty: "Count first." });
  };
  // its tasks, checking the count and its marks, each mark an item of the second (req/shell/ground-truth/selection); the
  // open one the tagger's choice, else the first not done, open once there is a count and the tagger tags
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
    if (key !== "marks") selected = null;
    const row = shell.tasks.open(key);
    shown = row ? key : null;
    const body = row?.querySelector(".task-body");
    if (body) body.append($("#fx-check"), $("#fx-marks-tools"));
  };
  const go = ({ task: key, item }) => { opened = key; selected = key === "marks" ? item ?? model()?.marks[0]?.id ?? null : null; render(model(), "act"); };
  shell.tasks.list([{ key: "check", name: "Count checked", title: "Whether the count is right" },
    { key: "marks", name: "Marks", title: "Each mark where it belongs" }], {
    submit, pick: (key) => { if (model()) go({ task: key }); },
    tagging: () => { opened = null; selected = null; task(model()); },
    untick: (key) => { if (key === "check") shell.gt.act({ type: "check", on: false }); },
    itemsOf: (id) => (model()?.marks.some((k) => k.id === id) ? [{ task: "marks", item: id, done: final(model()) }] : []),
    go,
    current: () => (shown ? { task: shown, item: shown === "marks" ? selected : null } : null),
  });

  // the model's layer, its two groups: the counted pixels of this visit's Count, and a ring per mark
  const groups = () => {
    const g = shell.viewer.layer("fx", "model");
    let masks = g.querySelector("#fx-masks"), marks = g.querySelector("#fx-marks");
    if (!masks) { masks = document.createElementNS(NS, "g"); masks.id = "fx-masks"; marks = document.createElementNS(NS, "g"); marks.id = "fx-marks"; g.append(masks, marks); }
    return { masks, marks };
  };
  const ring = (m, r = 3) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", m.x); c.setAttribute("cy", m.y); c.setAttribute("r", r);
    c.setAttribute("fill", "none"); c.setAttribute("stroke", RING); c.setAttribute("stroke-width", 1);
    return c;
  };
  const mark = (m) => { const c = ring(m); c.dataset.mark = m.id; return c; };
  // the edit glyph: a wider ring round the selected mark
  const chosen = (m) => { const c = ring(m, 5); c.dataset.selected = m.id; return c; };
  const drawMarks = (m) => {
    groups().marks.replaceChildren(...(m?.marks ?? []).map(mark));
    shell.viewer.layer("fx-edit", "edit").replaceChildren(...(m?.marks ?? []).filter((k) => k.id === selected).map(chosen));
  };
  const drawMask = () => {
    const { W } = shell.state;
    if (!mask) return groups().masks.replaceChildren();
    let d = "";
    for (let i = 0; i < mask.length; i++) if (mask[i]) d += `M${i % W} ${Math.floor(i / W)}h1v1h-1z`;
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", "rgba(255, 0, 200, 0.4)"); p.id = "fx-mask";
    groups().masks.replaceChildren(p);
  };

  function render(m, why) {
    if (why === "open" || why === "load") { mask = null; selected = null; opened = null; }
    if (m && selected && !m.marks.some((k) => k.id === selected)) selected = null;
    $("#fx-done").checked = !!m?.checked;
    $("#fx-del").disabled = !m || !selected;
    $("#fx-add").disabled = !m;
    task(m);
    drawMask(); drawMarks(m);
    if (!m) {
      $("#fx-result").textContent = $("#fx-sum").textContent = "Nothing counted yet."; shell.summary.set(null);
      return;
    }
    $("#fx-result").textContent = $("#fx-sum").textContent = `${m.count} pixels ${shell.algorithm.title} the threshold`;
    shell.summary.set({ over: "the whole image", rows: [
      { measurement: "Pixels above the threshold", unit: "pixels", value: m.count },
      { measurement: "Threshold", unit: "grey level", value: m.threshold }] });
    shell.step("count", !shell.gt.blank());
  }
  shell.gt.on(render, shell.signal);

  $("#fx-done").onchange = () => { if (!shell.gt.act({ type: "check", on: $("#fx-done").checked })) render(model(), "act"); };
  $("#fx-add").onclick = () => {
    const { W, H } = shell.state, m = model();
    selected = null;
    if (!shell.gt.act({ type: "add-mark", mark: "m" + m.next, to: [Math.round(W / 2), Math.round(H / 2)] })) render(model(), "act");
  };
  $("#fx-del").onclick = () => { if (selected && !shell.gt.act({ type: "delete-mark", mark: selected })) render(model(), "act"); };
  // out of annotating, what a click picks; annotating, the tasks pick it (req/shell/ground-truth/selection)
  const select = (id) => { selected = id; render(model(), "act"); };

  // the mark a pointer is over, in the image's pixels
  const markAt = (e) => {
    const [x, y] = shell.viewer.toImage(e), reach = Math.max(4, 6 / shell.state.zoom);
    let best = null, near = reach;
    for (const k of model()?.marks ?? []) { const d = Math.hypot(k.x - x, k.y - y); if (d <= near) { best = k; near = d; } }
    return best;
  };
  $("#scroller").addEventListener("pointerdown", (e) => {
    const m = e.button === 0 && shell.tasks.tagging() ? markAt(e) : null;
    if (!m) return;
    e.preventDefault();
    shell.tasks.picked(m.id);
    shell.drag($("#scroller"), e, {
      move: (ev) => {
        const [x, y] = shell.viewer.toImage(ev);
        for (const c of document.querySelectorAll(`#fx-marks circle[data-mark="${m.id}"], #overlay circle[data-selected="${m.id}"]`)) { c.setAttribute("cx", x); c.setAttribute("cy", y); }
      },
      drop: (ev) => {
        const [x, y] = shell.viewer.toImage(ev), to = [Math.round(x), Math.round(y)];
        if ((to[0] !== m.x || to[1] !== m.y) && shell.gt.act({ type: "move-mark", mark: m.id, to })) return;
        drawMarks(model());
      },
      cancel: () => drawMarks(model()),
    });
  }, { signal: shell.signal });

  window.fixture = { model, truth: () => lastTruthDoc };
  return {
    // the count with no mark, before any run
    blank: () => docOf({ threshold: THRESHOLD, count: 0, marks: [], checked: false }),
    pickAt: (e) => markAt(e)?.id ?? null,
    // on the image, one item: the point clicked, said in the status line
    menuAt(e) {
      const [x, y] = shell.viewer.toImage(e), { W, H } = shell.state;
      if (x < 0 || y < 0 || x > W || y > H) return [];
      return [{ label: "Note this point", run: () => shell.status(`Noted ${Math.round(x)}, ${Math.round(y)}`) }];
    },
    pick: (id) => select(id),
    // the shell's Run algorithm (req/shell/processing/runner): the count's threshold with the call
    starting() { shell.busy(true, "Counting…"); return { threshold: THRESHOLD }; },
    // the curated ground truth's final result: the count, and no task
    showTruth(doc) {
      lastTruthDoc = doc;
      const c = doc.labels?.[0];
      $("#fx-result").textContent = c ? `Ground truth: ${c.count} pixels above ${c.threshold}` : "Ground truth: nothing counted";
      return c ? `${c.count} pixels counted` : "nothing counted";
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { lastTruthDoc = null; $("#fx-result").textContent = "Nothing counted yet."; },
    result(action, meta, bytes) {
      shell.busy(false);
      const { W, H } = shell.state, sum = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let i = 0; i < bytes.length; i++) if (bytes[i]) {
        const x = i % W, y = Math.floor(i / W), q = (x >= W / 2 ? 1 : 0) + (y >= H / 2 ? 2 : 0);
        sum[q][0] += x; sum[q][1] += y; sum[q][2]++;
      }
      const spots = sum.filter((s) => s[2]).map((s) => [Math.round(s[0] / s[2]), Math.round(s[1] / s[2])]);
      mask = bytes;
      shell.status("Counted.");
      shell.gt.ran({ algorithm: { key: shell.algorithm.key, params: { threshold: THRESHOLD } },
        output: { threshold: THRESHOLD, count: meta.count, spots } });
      // an old store of this study's own, for the tests of shell.gt.legacy
      const key = `fx-legacy:${shell.state.fileName}`;
      let old = null;
      try { old = JSON.parse(localStorage.getItem(key)); } catch { /* no old store */ }
      if (old?.actions) shell.gt.legacy({ actions: old.actions, from: "marks kept in this browser before Edit History", forget: () => localStorage.removeItem(key) });
      else if (old?.model) shell.gt.legacy({ model: old.model, count: old.edits, from: "marks kept in this browser before Edit History", forget: () => localStorage.removeItem(key) });
    },
  };
}
