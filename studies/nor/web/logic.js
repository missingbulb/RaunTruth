// The NoR Finder's logic, run in the sandbox (req/shell/study/sandbox/state): a finder proposes a list of NoRs, and the
// user's verdicts, lengths and added NoRs are its ground truth, kept as GT actions (model/gt_actions.js). It makes the run of
// the finder's answer, says how far the analysis has got, draws the nodes over the image and the area the walk is in,
// and says what a click there, the right-click menu and a curated ground truth shown read-only do. It has no page to
// touch. The walk through the tasks is moved by the tasks' panel, but for what the menu does (model/walk.js).
import * as N from "./model/gt_actions.js";
import * as C from "./model/nodes.js";
import * as W from "./model/walk.js";
import { markedDrawn, nodesDrawn, ringDrawn } from "./model/drawn.js";
/** @import { NorLogic, NorSnapshot, NorView } from "./nor_shell.js" */
/** @import { MenuLine } from "./nor_shell.js" */
/** @import { Point, TruthDoc } from "./model/gt_actions.js" */
/** @import { FinderAnswer, NodeItem } from "./model/nodes.js" */
/** @import { Grid } from "./model/walk.js" */

export const truth = N;
// what the page shows beyond the log's model: answer, the finder's of the image open, this visit; back, the walk's steps
// before the one it is on, newest last; dir, the way the walk last went; went, how many times it moved
/** @type {NorView} */
export const viewState = { answer: null, back: [], dir: 1, went: 0 };
export const watches = { runtime: ["model", "why", "action", "ui.selected", "ui.task", "ui.area", "ui.tagging", "ui.areas", "study.answer", "study.back", "study.went",
  "page.image", "page.looks", "page.toggles", "page.algorithm", "page.zoomed"] };
// where the selection ring is drawn again, so that its gap stays about as wide on the screen
export const zooms = Array.from({ length: 40 }, (_, k) => 0.02 * 1.25 ** k);

/** @param {NorLogic} shell */
export function mount(shell) {
  const w = shell.watched, { svg, said, areas } = shell;
  const nodes = C.onShow(), runOf = (/** @type {NorSnapshot} */ s) => nodes(s.model, s.study.answer);
  const walked = () => { const s = w.get(), run = runOf(s); return { s, m: s.model, run, ...W.walkOf(s, run, areas) }; };

  // another image has no answer yet; another model's nodes leave none selected, nor does one added and gone. While the
  // study makes ground truth, what is selected is the walk's
  let last = runOf(w.get());
  shell.gt.on((m, why) => {
    const s = w.get();
    if (why === "open") w.set({ answer: null });
    const run = runOf(s), other = run !== last;
    last = run;
    if (!s.ui.tagging && s.ui.selected !== null && (other || !C.nodeOf(m, run, s.ui.selected))) w.set({ selected: null });
  });

  // ---------- the study's steps ----------
  // finding is done once the finder now chosen has run on the image this visit, the review once every node and area is
  w.watch("steps", (s) => {
    const run = runOf(s), { grid, w: steps } = W.walkOf(s, run, areas), ran = !!run && C.ranBy(s.study.answer, s.page.algorithm?.key);
    return { ran, done: ran && W.progress(s.model, run, s.ui.tagging, steps, W.areasChecked(s.model, grid), grid?.count ?? 0).state === "done" };
  }, ({ ran, done }) => { shell.step("find", ran); shell.step("review", done); }, { same: w.shallow });
  w.watch("opened", (s) => s.page.image, (image, _was, s) => { if (image) shell.status(s.ui.tagging ? "Image loaded. Press Find Nodes." : "Image loaded. Press Start."); });

  w.watch("memory", (s) => { const run = runOf(s); return run?.seg ? run : null; },
    (run) => shell.memory(run ? [{ name: "The nodes", what: `${run.meta.cands.length} nodes' outlines`, size: run.seg.byteLength }] : []));

  // ---------- over the image ----------
  // the ring round the selected node: a layer made before the nodes' own, so that the page's mark goes round the ring
  const ring = shell.layer("ring", "model");
  w.watch("ring", (s) => {
    const run = runOf(s), c = C.nodeOf(s.model, run, W.walkOf(s, run, areas).p.sel), zoomed = c && s.page.zoomed;
    return { c, tagging: s.ui.tagging, looks: s.page.looks, zoom: zoomed && (zoomed.past ?? zoomed.zoom) };
  }, ({ c, tagging, looks, zoom }) => ring.svg(c && zoom ? ringDrawn(c, tagging, looks, zoom, svg) : ""), { same: w.shallow });
  const over = shell.layer("nodes", "model"), frame = shell.layer("area", "tools"), curated = shell.layer("truth", "model"), drawn = nodesDrawn(svg, said);
  w.watch("nodes", (s) => ({ m: s.model, tagging: s.ui.tagging, toggles: s.page.toggles, looks: s.page.looks, um: s.page.image?.um ?? null, run: runOf(s) }),
    ({ m, ...shown }) => over.items(drawn(m, shown)), { same: w.shallow });
  // the area the walk is in (req/nor/truth/marks)
  w.watch("area", (s) => {
    const run = runOf(s), { grid, p } = W.walkOf(s, run, areas);
    return { grid, area: s.ui.tagging && run && s.page.toggles["show-gt-frame"] ? p.area : null };
  }, ({ grid, area }) => {
    if (!grid || area == null) return frame.svg("");
    const [x, y, x1, y1] = grid.box(area);
    frame.svg(svg("rect", { x, y, width: x1 - x, height: y1 - y, fill: "none", stroke: "#ffd400", "stroke-width": 2, "stroke-dasharray": "6 4", "vector-effect": "non-scaling-stroke", "pointer-events": "none" }));
  }, { same: w.shallow });
  shell.answers("truth.show", (/** @type {{ doc: TruthDoc }} */ { doc }) => {
    const { nors, says } = C.markedIn(doc);
    curated.svg(markedDrawn(nors, w.get().page.looks, svg, said));
    return { says };
  });
  shell.answers("truth.drop", () => curated.svg(""));
  w.watch("curated", (s) => s.page.image, () => curated.svg(""));

  // out of annotating, what a click picks, and a second click lets go; annotating, the tasks pick it (req/shell/ground-truth/selection)
  shell.answers("picked", (/** @type {{ id: string | null, open: boolean }} */ { id, open }) => w.set({ selected: open || id !== w.get().ui.selected ? id : null }));

  // ---------- the right-click menu (req/nor/truth/menu) ----------
  // In edit mode alone (req/shell/image/edits): a NoR added there, or the added one under the pointer removed, and the
  // verdicts on the node under it and its area's check, each the GT action its card or the area's button makes, the walk
  // moving on as theirs does.
  const moveOn = () => { const { s, w: steps, p } = walked(); w.set(W.moveOn(steps, p, s.study)); };
  // a NoR where the pointer is, with lines as long as the finalists' typical ones: the walk's step
  /** @param {number} x @param {number} y */
  async function addAt(x, y) {
    const { m, run } = walked();
    if (!m) return;
    const id = N.nextAdded(m), /** @type {(v: number) => number} */ r1 = (v) => Math.round(v * 10) / 10, /** @type {Point} */ to = [r1(x), r1(y)];
    if (!await shell.gt.act({ type: "add", cand: id, to, lines: C.typicalLines(C.finalists(m, run)?.passes, ...to) })) return;
    const { s, w: steps, p } = walked();
    if (run) w.set(W.goTo(steps, "c:" + id, {}, p, s.study)); else w.set({ selected: id });
  }
  /** @param {NodeItem | null | undefined} c @returns {MenuLine[]} */
  function verdictsAt(c) {
    if (!c) return [];
    const { m, run } = walked(), v = C.verdictOf(m, c), name = C.nameOf(run, c);
    // a verdict on the walk's own step moves the walk on, as its card does
    /** @param {"approve" | "reject" | null} d */
    const say = (d) => async () => {
      const on = walked().p.cur === "c:" + c.id;
      await shell.gt.act(C.verdictAction(c, d));
      const now = walked(), cc = C.nodeOf(now.m, now.run, c.id);
      if (on && cc && C.verdictOf(now.m, cc)) moveOn();
    };
    return [...(v === "in" ? [] : [{ label: `Approve ${name}`, run: say("approve") }]),
      // an added NoR's thumbs down is its Remove, offered above
      ...(v === "out" || c.added ? [] : [{ label: `Reject ${name}`, run: say("reject") }]),
      ...(v ? [{ label: `Undecide ${name}`, run: say(null) }] : [])];
  }
  /** @param {Readonly<Grid>} grid @param {number} a */
  async function checkArea(grid, a) {
    const on = walked().p.cur === "a:" + a;
    await shell.gt.act({ type: "check-area", area: a, grid: grid.n, box: grid.box(a), on: true });
    if (on) moveOn();
  }
  /** @param {Readonly<Grid>} grid @param {number} x @param {number} y @returns {MenuLine[]} */
  function areaCheckAt(grid, x, y) {
    const { m } = walked(), a = grid.of({ cx: x, cy: y });
    return W.areasChecked(m, grid).has(a) || W.waitingIn(m, grid, a) ? [] : [{ label: "No missed NoRs here", run: () => checkArea(grid, a) }];
  }
  shell.menu(({ id, at: { x, y } }) => {
    const { s, m, run, grid } = walked(), im = s.page.image;
    if (!im || !s.ui.tagging || x < 0 || y < 0 || x > im.W || y > im.H) return [];
    const a = C.addedNodes(m).find((c) => Math.hypot(c.cx - x, c.cy - y) <= C.radiusOf(c));
    return [!a ? { label: "Add a NoR Here", run: () => addAt(x, y) } : { label: `Remove Added NoR #${C.numOf(run, a)}`, run: () => shell.gt.act({ type: "delete", cand: a.id }) },
      ...(run && grid ? [...verdictsAt(a || C.nodeOf(m, run, id)), ...areaCheckAt(grid, x, y)] : [])];
  });

  // the finder while it runs
  let running = /** @type {string | null} */ (null);
  const image = () => { const { image } = w.get().page; return image && C.imageOf(image); };
  return {
    // the image alone, with no node, before any run
    blank() { const im = image(); return im && N.blank(im); },
    // the shell's Run algorithm (req/shell/processing/runner)
    starting() { running = w.get().page.algorithm?.key ?? null; shell.busy(true, "Finding nodes…"); return {}; },
    result(/** @type {string} */ _action, /** @type {FinderAnswer} */ meta, /** @type {Uint8Array} */ bytes) {
      shell.busy(false);
      shell.status("Done.");
      w.set({ answer: { meta, bytes, by: running } });
      const im = image();
      return im && { params: {}, output: N.identify(C.outputOf(C.detected(meta, bytes), im)) };
    },
  };
}
