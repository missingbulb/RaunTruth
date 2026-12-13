// The NoR Finder study's page: a finder proposes a list of NoRs, and the user's verdicts, lengths, added NoRs
// and mask become the summary, the CSVs and the ground truth. Finding them is the study's Python
// (algorithm/nor_finder.py), the one thing the page asks of Python; this module runs it, keeps its answer and records it
// in the log. It runs in the shell's page (web/study/shell.js), which then mounts the study's UI parts
// (req/shell/study/parts); each draws its own corner of the page from the shell's watched state (req/shell/study/watched):
// the log's model, and the view state declared below.
import * as N from "./model/gt_actions.js";
import * as C from "./model/candidates.js";
import * as W from "./model/walk.js";
import { oldMarks, OLD_KEYS } from "./services/old_marks.js";
import * as channelDisplay from "./channel-display/channels.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/summary.js";
/** @import { StudyShell, PartShell, StudyHooks, StudyParts, Snapshot, StudyTable, StoredSetting, StoredImage } from "../../../web/study/study_contract.js" */
/** @import { NorModel, NorAction, TruthDoc } from "./model/gt_actions.js" */
/** @import { Run, DetectedRun, Cand, CandIndex, FinderAnswer, Verdict } from "./model/candidates.js" */
/** @import { StepType } from "./model/walk.js" */
/** @import { StoreSource } from "../../../web/storage/drive.js" */
/**
 * @typedef {{ pass: boolean, fails: boolean, nums: boolean, lines: boolean, passW: number, passC: string, failW: number, failC: string, gtPass: boolean, gtAdded: boolean, gtFrame: boolean }} ShowSettings the Show menu
 * @typedef {{ pad: number, align: boolean, borders: boolean, bars: boolean, lenImg: boolean, lenCard: boolean, adjust: boolean }} CardOptions the cards' options
 * @typedef {{ run: Run | null, back: readonly string[], dir: number, went: number, show: Readonly<ShowSettings> | null, opt: Readonly<CardOptions> | null }} NorView
 * @typedef {{ selected: CandIndex, hover: unknown, task: string, area: number }} NorKeys
 * @typedef {{ SHOW: string, CARDS: string, CARD_DEFAULTS: CardOptions }} NorShared
 * @typedef {StudyShell<NorView, NorModel, NorAction, TruthDoc, NorKeys, Cand>} NorShell
 * @typedef {PartShell<NorView, NorModel, NorAction, TruthDoc, NorKeys, Cand>} NorPartShell
 * @typedef {Snapshot<NorView, NorModel, NorAction, NorKeys>} NorSnapshot
 */

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
/** @satisfies {StudyParts<NorPartShell, NorShared, Cand, TruthDoc>} */
export const parts = { "channel-display": channelDisplay, "model-view-layer": modelViewLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };
// what the page shows beyond the log's model: run, the candidates on show (model/candidates.js), the finder's answer or
// the model's own, null before any; back, the walk's steps before the one it is on, newest last; dir, the way the walk
// last went; went, how many times it moved; show, the Show menu; opt, the cards' options
/** @type {NorView} */
export const viewState = { run: null, back: Object.freeze([]), dir: 1, went: 0, show: null, opt: null };

/** @param {NorShell} shell @returns {StudyHooks<NorShared>} */
export function mount(shell) {
  const { status, busy, until, readJSON } = shell, st = shell.state, w = shell.watched;
  const OLD_FILTERS = "nor-filter-settings-v1"; // what the page's filters were set to, when it had them
  const SHOW = "nor-show-v1"; // the image view's Show menu
  const CARDS = "nor-cards-v3"; // the cards' options: {pass: {...}}, only what the user changed
  // the gt keys switch the markings of the ground-truth tasks (req/nor/truth/marks)
  const SHOW_DEFAULTS = { pass: true, fails: true, nums: true, lines: true, passW: 1, passC: "#ff69c8", failW: 1, failC: "#008cff",
    gtPass: true, gtAdded: true, gtFrame: true };
  // the cards open with everything needed to check and adjust lengths
  const CARD_DEFAULTS = { pad: 4, align: true, borders: true, bars: true, lenImg: true, lenCard: false, adjust: true };
  w.set({ show: Object.freeze({ ...SHOW_DEFAULTS, .../** @type {Partial<ShowSettings>} */ (readJSON(SHOW)) }), opt: Object.freeze({ ...CARD_DEFAULTS, .../** @type {{ pass?: Partial<CardOptions> }} */ (readJSON(CARDS)).pass }) });
  // the finder's key while it runs, the one the image was last searched with, and whether the older keys' marks were offered
  let /** @type {string | null | undefined} */ running = null, /** @type {string | null | undefined} */ lastRun = null, offered = false;

  // what each of the study's browser keys holds, for the shell's Manage storage dialog
  /** @type {{ readonly [key: string]: string }} */
  const SETTINGS = { [OLD_FILTERS]: "Filter settings, no longer used", [SHOW]: "Show menu of the image view", [CARDS]: "Options of the candidates' cards" };
  // what the page kept per image before the tagger's work was GT actions (old_marks.js): listed, so it can be seen and deleted, for as
  // long as a browser still holds it
  /** @param {string} key @returns {StoredSetting | StoredImage | null} */
  function stored(key) {
    if (SETTINGS[key]) return { group: "settings", what: SETTINGS[key] };
    const [prefix, what, byFinder] = OLD_KEYS.find(([p]) => key.startsWith(p)) || [];
    if (!prefix) return null;
    const rest = key.slice(prefix.length), bar = rest.lastIndexOf("|");
    return byFinder && bar >= 0
      ? { group: "images", image: rest.slice(0, bar), what: `earlier ${what} (${rest.slice(bar + 1)})` }
      : { group: "images", image: rest, what: `earlier ${what}` };
  }

  // ---------- the tagger's work: GT actions (req/shell/ground-truth/history) ----------
  // The shell's log holds the decisions, the lengths moved, the NoRs added and the areas checked, as GT actions on
  // candidates named by id (gt_actions.js); the parts read them from its model (model/candidates.js).
  const image = () => { const src = st.source || { kind: "local" }; return C.imageOf(st, shell.remote.owns(src) ? shell.remote.locate(/** @type {StoreSource} */ (src)) : { source: "local" }); };
  // A model whose candidates are not those on show (a draft, a stored model) is taken as they are, with no outline,
  // the walk starting again; an added NoR selected and gone is no longer selected.
  shell.gt.on((m) => {
    const s = w.get(), { run } = s.study;
    if (m && !C.aligned(m, run)) {
      w.set({ run: C.adopted(m), selected: null, task: null, back: Object.freeze([]) });
      shell.statusBar();
    } else if (m && C.isAdded(s.ui.selected) && !C.candOf(m, run, s.ui.selected)) w.set({ selected: null });
  }, shell.signal);

  // recorded once per detection; what the older keys hold is offered after the image's first one
  /** @param {Readonly<DetectedRun>} run */
  function recordRun(run) {
    const output = N.identify(C.outputOf(run, image()));
    shell.gt.ran({ algorithm: { key: run.meta.finder, params: {} }, output });
    if (offered) return;
    offered = true;
    shell.gt.legacy(oldMarks(readJSON, { name: st.fileName, finder: run.meta.finder, output,
      typical: (x, y) => C.typicalLines(C.finalists(w.get().model, w.get().study.run)?.passes, x, y) }));
  }
  // the finder's answer on show, the walk starting again, and recorded in the log
  /** @param {FinderAnswer} meta @param {Uint8Array} seg */
  function onDetected(meta, seg) {
    const run = C.detected(meta, seg);
    w.set({ run, selected: null, task: null, back: Object.freeze([]) });
    recordRun(run);
  }

  // the shell's Run algorithm starting the finder (req/shell/processing/runner)
  function starting() {
    running = shell.algorithm.key;
    busy(true, "Finding candidates…");
  }

  // ---------- the study's steps ----------
  // how finished the ground truth is (model/walk.js progress)
  /** @param {NorSnapshot} s */
  const progressOf = (s) => {
    const { grid, w: steps } = W.walkOf(s, shell.tasks.areas);
    return W.progress(s.model, s.study.run, s.ui.tagging, steps, W.areasChecked(s.model, grid), grid?.count ?? 0, !shell.remote.owns(st.source), shell.remote.label);
  };
  // Run algorithm is done while the image was searched with the finder now chosen (Find Candidates shines until then),
  // Review all items while the Upload button says the analysis is complete
  function steps() {
    const s = w.get(), ran = !!s.study.run && shell.algorithm.key === lastRun;
    shell.step("find", ran);
    shell.step("review", ran && progressOf(s).state === "done");
  }
  w.watch("steps", (s) => ({ run: s.study.run, done: progressOf(s).state === "done" }), steps, { same: w.shallow });
  function updateFind() {
    if (!shell.algorithm.key) return;
    steps();
  }
  shell.algorithm.on(updateFind);
  shell.algorithm.ready.then(() => { if (!shell.signal.aborted) updateFind(); });

  // ---------- downloads ----------
  /** @param {{ cx: number, cy: number }} c */
  const inMask = (c) => shell.mask.inside(c.cx, c.cy);
  // the candidates inside the mask as a table, the added ones first, which the shell's Download Analysis offers as a CSV
  /** @returns {StudyTable} */
  function candidatesTable() {
    return { key: "candidates", label: "Candidates (CSV)", suffix: "_candidates.csv",
      head: () => ["n", "x_px", "y_px", "decision", "lengths", ...C.MEASURES.map(([k, , s]) => (s ? `${k}_${st.um ? "um" : "px"}` : k))],
      rows: () => {
        const { model: m, study: { run } } = w.get();
        return run ? [...C.addedCands(m), ...run.order].filter(inMask).map((c) => [C.numOf(run, c), C.fmt(c.cx, 1), C.fmt(c.cy, 1),
          { in: "approved", out: "rejected by you" }[/** @type {Verdict} */ (C.verdictOf(m, c))] || (c.added ? "added by you" : ""), C.measured(m, c) || "", ...C.measures(m, c, st.um).map(([, v]) => C.fmt(v, 3))]) : [];
      } };
  }
  w.watch("tables", (s) => !!s.study.run, (on) => shell.tables.set(on ? [candidatesTable()] : null));

  // for the study's page tests, which drive it from outside: what the page shows, read from the watched state
  const walked = () => { const s = w.get(); return { s, m: s.model, run: s.study.run, ...W.walkOf(s, shell.tasks.areas) }; };
  /** @param {CandIndex} i @param {"approve" | "reject" | null} d */
  const decide = (i, d) => { const { m, run } = walked(), c = C.candOf(m, run, i); if (c) shell.gt.act(C.verdictAction(c, d)); };
  window.nor = {
    taskItems: (/** @type {StepType} */ t) => { const { w: steps, m } = walked(); return W.taskItems(steps, m, t); },
    walk: () => walked().w,
    goTo: (/** @type {string | null} */ key, /** @type {{ dir?: number, remember?: boolean }} */ opts) => { const { s, w: steps, p } = walked(); w.set(W.goTo(steps, key, opts, p, s.study)); },
    focusOn: (/** @type {Cand} */ c) => shell.viewer.focus(c.cx, c.cy), model: () => shell.gt.model(), document: () => shell.gt.document(), imageInfo: image,
    candOf: (/** @type {CandIndex} */ i) => { const { m, run } = walked(); return C.candOf(m, run, i); }, addedCands: () => C.addedCands(shell.gt.model()),
    linesOf: (/** @type {Cand} */ c) => C.linesOf(shell.gt.model(), c), decide, numOf: (/** @type {Cand} */ c) => C.numOf(w.get().study.run, c), result: (/** @type {CandIndex} */ i) => C.result(shell.gt.model(), i),
    summaryRows: (/** @type {readonly Cand[]} */ p) => C.summaryRows(shell.gt.model(), p, st.um), inMask, fmt: C.fmt,
    // what the page keeps of the image and the walk, by the names it kept them under before they were computed
    state: {
      get meta() { return w.get().study.run?.meta ?? null; }, get cands() { return w.get().study.run?.cands ?? []; },
      get order() { return w.get().study.run?.order ?? []; }, get numbers() { return w.get().study.run?.numbers ?? new Map(); },
      get passes() { const { m, run } = walked(); return C.finalists(m, run)?.passes ?? null; },
      get rejects() { const { m, run } = walked(); return C.finalists(m, run)?.rejects ?? null; },
      get forced() { return C.verdicts(shell.gt.model()); }, get edits() { return C.edits(shell.gt.model()); },
      get added() { return C.added(shell.gt.model()); }, get checked() { return C.checked(shell.gt.model()); },
      get areas() { const { m, grid } = walked(); return W.areasChecked(m, grid); }, get mask() { return shell.mask.polygons(); },
      get sel() { return walked().p.sel; }, get cur() { return walked().p.cur; }, get task() { return walked().p.t; }, get area() { return walked().p.area; },
      get back() { return w.get().study.back; }, get running() { return running; }, get lastRun() { return lastRun; },
    },
  };

  // ---------- what the shell asks of the study ----------
  return {
    opening() {
      offered = false; lastRun = null;
      w.set({ run: null, task: null, area: null, selected: null, back: Object.freeze([]) });
    },
    opened() {
      updateFind();
      status(shell.makesTruth ? "Image loaded. Press Find Candidates." : "Image loaded. Press Start.");
    },
    result(action, meta, bytes) {
      if (action === "run") {
        busy(false);
        lastRun = running; running = null;
        status("Done.");
        onDetected(/** @type {FinderAnswer} */ (meta), /** @type {Uint8Array} */ (bytes)); shell.statusBar(); updateFind();
      }
    },
    error() { running = null; updateFind(); },
    starting,
    // a button held for a finder run is held until that is done
    async settled() {
      if (running) await until("result:run");
    },
    idle: updateFind,
    shared: { SHOW, CARDS, CARD_DEFAULTS },
    stored,
    memory: () => { const run = w.get().study.run; return run?.seg ? [{ name: "The candidates", what: `${run.meta.cands.length} candidates' outlines`, size: run.seg.byteLength }] : []; },
  };
}
