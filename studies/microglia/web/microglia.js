// The Microglia Finder's page module: its lifecycle and what its parts share. The finder (the study's Python) proposes
// cells, each a soma's centre; the tagger's verdicts, the cells they add and the areas they check are GT actions in the
// shell's log (ground-truth-tasks/gt_actions.js), which the parts draw after each change, in the parts' order.
import * as G from "./ground-truth-tasks/gt_actions.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/summary.js";

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };

export function mount(shell) {
  const st = shell.state, AREAS = shell.tasks.areas;
  const mg = {
    G, draws: [],
    model: () => shell.gt.model(),
    // the walk: the step the tagger is on (undefined before it starts, null at Save), those before it, newest last, and
    // the area, the cell on show and the way the last move went
    cur: undefined, back: [], area: null, sel: null, dir: 0,
  };
  mg.redraw = (m = mg.model(), why = "act") => { for (const draw of mg.draws) draw(m, why); };
  mg.tagging = () => shell.makesTruth && shell.tasks.tagging();
  mg.cell = (id, m = mg.model()) => m?.cells.find((c) => c.id === id) ?? null;
  mg.radius = (c) => c.r ?? G.SOMA;
  mg.imageInfo = () => ({ name: st.fileName, sha256: st.sha, width: st.W, height: st.H, um_per_px: st.um || null });
  // the image's areas, the shell's, which the walk takes one after another (req/shell/ground-truth/areas)
  mg.areaCount = () => AREAS.count() ** 2;
  mg.areaOf = (c) => AREAS.areaAt(c.x / st.W, c.y / st.H);
  // an area's box in whole pixels: a pixel is in the area its column and row fall in
  mg.areaPixels = (a) => AREAS.box(a, st.W, st.H).map(Math.ceil);
  mg.areaChecked = (a, m = mg.model()) => !!m && G.covered(m.checked, mg.areaPixels(a));
  // the cell nearest a pointer, within reach of its soma
  mg.cellAt = (e, m = mg.model()) => {
    const [x, y] = shell.viewer.toImage(e), reach = Math.max(4, 6 / st.zoom);
    let best = null, near = Infinity;
    for (const c of m?.cells ?? []) { const d = Math.hypot(c.x - x, c.y - y); if (d <= mg.radius(c) + reach && d < near) { best = c; near = d; } }
    return best;
  };
  // the study's steps (req/shell/steps): its run done while a finder's cells are on the image, its review once the model is final
  const steps = (m) => {
    for (const p of shell.study?.phases ?? []) shell.step(p.key, p.action ? !!m && !shell.gt.blank() : !!m && G.final(m));
  };
  // the log's first entry where no finder has run: the image alone
  mg.rooted = () => {
    if (shell.gt.model()) return true;
    shell.gt.base(G.blank(mg.imageInfo()), { note: "the image alone, before the finder ran", blank: true });
    return !!shell.gt.model();
  };
  shell.gt.on((m, why) => {
    if (why === "open" || why === "load" || why === "run" || why === "clear") { mg.cur = undefined; mg.back = []; mg.sel = null; }
    if (mg.sel && !mg.cell(mg.sel, m)) mg.sel = null;
    mg.redraw(m, why);
    steps(m);
  }, shell.signal);

  // for the study's page tests, which drive it from outside
  window.microglia = { model: mg.model, document: () => shell.gt.document(), walk: () => mg.walk?.() ?? [], current: () => ({ cur: mg.cur, area: mg.area, sel: mg.sel }) };

  return {
    shared: mg,
    opening() { mg.cur = undefined; mg.back = []; mg.area = null; mg.sel = null; mg.redraw(null, "open"); },
    opened() { mg.redraw(mg.model(), "open"); },
    // the shell's Run algorithm (req/shell/processing/runner)
    starting() { shell.busy(true, "Finding cells…"); },
    result(action, meta) {
      if (action !== "run") return;
      shell.busy(false);
      shell.status("Done.");
      shell.gt.ran({ algorithm: { key: shell.algorithm.key, params: {} }, output: { image: mg.imageInfo(), cells: meta?.cells ?? [] } });
    },
    error() { shell.busy(false); },
  };
}
