// The NoR Finder study's page: a finder proposes a list of NoRs, and the user's verdicts, lengths, added NoRs
// and mask become the summary, the CSVs and the ground truth. Finding them is the study's Python
// (algorithm/nor_finder.py), the one thing the page asks of Python; this module keeps the user's decisions and
// measurements and makes the cards. It runs in the shell's page (web/shell.js), which hands it the services below, and
// then mounts the study's UI parts (req/shell/study/parts), each handed this module's shared, to which each adds what
// the page and the others call once all are mounted.
import * as N from "./ground-truth-tasks/gt_actions.js";
import { oldMarks, OLD_KEYS } from "./ground-truth-tasks/old_marks.js";
import * as channelDisplay from "./channel-display/channels.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/lines.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/summary.js";

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "channel-display": channelDisplay, "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };


export function mount(shell) {
  const { status, busy, until, readJSON } = shell, st = shell.state;
  const OLD_FILTERS = "nor-filter-settings-v1"; // what the page's filters were set to, when it had them
  const SHOW = "nor-show-v1"; // the image view's Show menu
  const CARDS = "nor-cards-v3"; // the cards' options: {pass: {...}}, only what the user changed
  // while the study makes ground truth (edit mode) its tasks are in the left bar, one candidate at a time, and the image is the
  // only view; the mode changes in place, which the tasks' tagging tells (req/shell/analysis/modes)
  const truth = () => shell.makesTruth;
  // the image cut into the shell's areas, each task's candidates taken area by area so the review fills one area after another
  // (req/shell/ground-truth/areas)
  const AREAS = shell.tasks.areas;
  // an added NoR counts as found when a candidate lies within this distance of its middle: about half a
  // NoR's length on the lab's slide (median 26 px)
  const MISSING_RADIUS = 12;
  const MISSING_COLOUR = "#ffd400"; // yellow: none of the image's own colours
  // a new NoR's lines before any finder has run: the lab slide's median finalist (px)
  const TYPICAL = { length: 25, red_length: 10, width: 4.6 };
  // where ground truth is submitted: an issue with this label, which the repo's daily intake reads
  const MEASURES = [
    ["length", "length", true], ["red_length", "red length", true], ["width", "width", true],
    ["red_over_length", "red / length", false], ["length_over_width", "length / width", false],
  ];
  const BY_YOU = "rejected by you";
  // the gt keys switch the markings of the ground-truth tasks (req/nor/truth/marks)
  const SHOW_DEFAULTS = { pass: true, fails: true, nums: true, lines: true, passW: 1, passC: "#ff69c8", failW: 1, failC: "#008cff",
    gtPass: true, gtAdded: true, gtFrame: true };
  // the cards open with everything needed to check and adjust lengths
  const CARD_DEFAULTS = { pad: 4, align: true, borders: true, bars: true, lenImg: true, lenCard: false, adjust: true };

  const readOpts = () => ({ ...CARD_DEFAULTS, ...readJSON(CARDS).pass });
  // the study's part of the page's state, beside the shell's (shell.state)
  Object.assign(st, {
    meta: null, seg: null, cands: [],
    forced: new Map(), edits: new Map(), lastRun: null,
    added: [], mask: [], checked: [], areas: new Set(), area: null, task: null, cur: undefined, back: [], numbers: new Map(), order: [], sel: null,
    show: { ...SHOW_DEFAULTS, ...readJSON(SHOW) }, opt: readOpts(), crops: new Map(),
  });

  // what each of the study's browser keys holds, for the shell's Manage storage dialog
  const SETTINGS = { [OLD_FILTERS]: "Filter settings, no longer used", [SHOW]: "Show menu of the image view", [CARDS]: "Options of the candidates' cards" };
  // what the page kept per image before the tagger's work was GT actions (old_marks.js): listed, so it can be seen and deleted, for as
  // long as a browser still holds it
  function stored(key) {
    if (SETTINGS[key]) return { group: "settings", what: SETTINGS[key] };
    const [prefix, what, byFinder] = OLD_KEYS.find(([p]) => key.startsWith(p)) || [];
    if (!prefix) return null;
    const rest = key.slice(prefix.length), bar = rest.lastIndexOf("|");
    return byFinder && bar >= 0
      ? { group: "images", image: rest.slice(0, bar), what: `earlier ${what} (${rest.slice(bar + 1)})` }
      : { group: "images", image: rest, what: `earlier ${what}` };
  }

  // ---------- the tagger's work: GT actions, which the page draws (req/shell/ground-truth/history) ----------
  // The shell's log holds the decisions, the lengths moved, the NoRs added and the areas checked, as GT actions on candidates named
  // by id (gt_actions.js). The page reads them as st.forced (a candidate's index -> "in" | "out"), st.edits (-> {length, red, width,
  // approved}), st.added ([{id, lines, verdict}]) and st.areas, which sync() derives from the log's model after every change.
  const act = (action) => shell.gt.act(action);
  // the user's word on a candidate: "approve" (a NoR, with the lengths shown), "reject" (not one: it is taken out of the candidates
  // that remain), or null (no verdict)
  function decide(i, d) {
    const c = candOf(i);
    if (c) act({ type: d === "approve" ? "approve" : d === "reject" ? "delete" : "undecide", cand: c.id });
  }
  const imageInfo = () => {
    const src = st.source || { kind: "local" };
    return { name: st.fileName, sha256: st.sha, width: st.W, height: st.H, um_per_px: st.um || null, location: shell.remote.owns(src) ? shell.remote.locate(src) : { source: "local" } };
  };
  // the model's candidates as the page's, with no outline: its masks are not in the log (the run's output holds none)
  function adopt(m) {
    const all = [...m.cands, ...m.deleted];
    st.meta = { finder: m.meta.finder, drafted: true }; st.seg = null; st.crops = new Map(); st.cands = [];
    for (const c of all) st.cands[c.i] = { i: c.i, id: c.id, cx: c.x, cy: c.y, bb: c.bb, x0: 0, y0: 0, h: 0, w: 0, blk: [], ...(c.lines ? { lines: c.lines, m: c.m } : {}) };
    st.order = [...all].sort((a, b) => a.n - b.n).map((c) => st.cands[c.i]);
    st.numbers = new Map(all.map((c) => [c.i, c.n]));
    st.sel = null; st.task = null; st.cur = undefined; st.back = [];
    n.buildOverlay();
    shell.statusBar();
  }
  // whether the page's candidates are those the model holds
  const aligned = (m) => N.holds(m, st.order.map((c) => ({ i: c.i, id: c.id, x: c.cx, y: c.cy })));
  // the model's word on the page: what the tagger decided, measured, added and checked
  function sync(m) {
    if (!m) { st.forced = new Map(); st.edits = new Map(); st.added = []; st.checked = []; st.areas = new Set(); return; }
    if (!aligned(m)) adopt(m);
    const was = st.edits;
    st.forced = new Map(); st.edits = new Map();
    for (const c of m.cands) {
      if (c.approved) st.forced.set(c.i, "in");
      const e = { ...c.edited, ...(c.approved ? { approved: true } : {}) };
      if (Object.keys(e).length) st.edits.set(c.i, e);
    }
    for (const c of m.deleted) { st.forced.set(c.i, "out"); if (c.edited) st.edits.set(c.i, { ...c.edited }); }
    st.added = m.added.map((a) => ({ id: a.id, lines: a.lines, verdict: a.approved ? "in" : null }));
    st.checked = m.checked; st.areas = areasChecked();
    if (isAdded(st.sel) && !candOf(st.sel)) st.sel = null;
    for (const c of st.order) if (JSON.stringify(was.get(c.i)) !== JSON.stringify(st.edits.get(c.i)) && c.lineEl) n.drawLines(c);
    n.drawAdded();
    if (st.meta) render();
  }
  shell.gt.on(sync, shell.signal);

  // the run, as the log keeps it: the numbered NoRs, each with its place, box and lines
  function outputOf() {
    const cands = [...st.order].sort((a, b) => a.i - b.i).map((c) => ({ i: c.i, n: st.numbers.get(c.i), x: c.cx, y: c.cy, bb: c.bb, ...(c.lines ? { lines: c.lines, m: c.m } : {}) }));
    return { image: imageInfo(), finder: st.meta.finder, finder_settings: {}, numbered: cands.length, cands };
  }
  // recorded once per detection; what the older keys hold is offered after the image's first one
  function recordRun() {
    if (!st.meta || st.meta.drafted) return;
    const output = N.identify(outputOf());
    for (const c of output.cands) st.cands[c.i].id = c.id;
    shell.gt.ran({ algorithm: { key: st.meta.finder, params: {} }, output });
    if (st.offered) return;
    st.offered = true;
    shell.gt.legacy(oldMarks(readJSON, { name: st.fileName, finder: st.meta.finder, output, typical: (x, y) => typicalLines(x, y) }));
  }
  // the image alone, with no candidate
  const blankDoc = () => N.blank(imageInfo(), { finder: shell.algorithm.key });
  // the log's first entry where no finder has run
  function rooted() {
    if (shell.gt.model()) return true;
    shell.gt.base(blankDoc(), { note: "the image alone, before Find Candidates", blank: true });
    return !!shell.gt.model();
  }

  const fmt = (v, d = 2) => (v == null || !isFinite(v) ? "–" : Number(v).toFixed(d));

  // the shell's Run algorithm starting the finder (req/shell/processing/runner)
  function starting() {
    st.running = shell.algorithm.key;
    busy(true, "Finding candidates…");
  }

  // ---------- candidates ----------
  // Pixel-edge outlines of one segment value inside a candidate's block, as SVG path data in image coordinates.
  function outline(c, blk, val) {
    const { h, w, x0, y0 } = c; let d = "";
    const at = (y, x) => (y >= 0 && y < h && x >= 0 && x < w ? blk[y * w + x] : 0);
    const isv = val === 2 ? (v) => v === 2 || v === 3 : (v) => v === val;
    for (let y = 0; y <= h; y++) { // horizontal edges between rows y-1 and y
      let run = -1;
      for (let x = 0; x <= w; x++) {
        const e = x < w && isv(at(y - 1, x)) !== isv(at(y, x));
        if (e && run < 0) run = x;
        if (!e && run >= 0) { d += `M${x0 + run} ${y0 + y}h${x - run}`; run = -1; }
      }
    }
    for (let x = 0; x <= w; x++) { // vertical edges between columns x-1 and x
      let run = -1;
      for (let y = 0; y <= h; y++) {
        const e = y < h && isv(at(y, x - 1)) !== isv(at(y, x));
        if (e && run < 0) run = y;
        if (!e && run >= 0) { d += `M${x0 + x} ${y0 + run}v${y - run}`; run = -1; }
      }
    }
    return d;
  }

  function onDetected(meta, seg) {
    st.meta = meta; st.seg = seg; st.crops = new Map(); st.sel = null; st.task = null; st.cur = undefined; st.back = [];
    st.forced = new Map(); st.edits = new Map();
    st.cands = meta.cands.map((c) => {
      const blk = seg.subarray(c.off, c.off + c.h * c.w);
      let ty0 = c.h, tx0 = c.w, ty1 = -1, tx1 = -1;
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (blk[y * c.w + x]) {
        if (y < ty0) ty0 = y; if (y > ty1) ty1 = y; if (x < tx0) tx0 = x; if (x > tx1) tx1 = x;
      }
      return { ...c, blk, bb: [c.x0 + tx0, c.y0 + ty0, c.x0 + tx1 + 1, c.y0 + ty1 + 1] };
    });
    // the NoRs: the candidates the answer passes, one number each for as long as this detection lasts, top to bottom
    st.order = st.cands.filter((c) => c.bb[2] > c.bb[0] && c.fail === null).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
    st.numbers = new Map(st.order.map((c, k) => [c.i, k + 1]));
    n.buildOverlay(); n.drawAdded();
    recordRun(); render();
  }

  // the measuring lines as the user left them: their own length and red lines, else the finder's
  function linesOf(c) {
    if (c.added) return c.lines;
    if (!c.lines) return null;
    const e = st.edits.get(c.i) || {};
    return { ...c.lines, length: e.length || c.lines.length, red: e.red || c.lines.red, width: e.width || c.lines.width };
  }

  // ---------- added candidates: NoRs the user added where the finder proposed none ----------
  // Each has measuring lines the user corrects on its card, and lists first among the finalists until it is removed. Until the
  // user gives a verdict, a glowing circle marks it on the image. It has an id of its own kind, u1, u2, …, that stays its own.
  // level lines centred on (x, y), as long and wide as this image's finalists' medians
  function typicalLines(x, y) {
    const med = (k) => { const s = stats((st.passes || []).filter((c) => !c.added).map((c) => c.m && c.m[k])); return s.n ? s.med : TYPICAL[k]; };
    const len = med("length"), red = Math.min(len - 2, med("red_length")), w = med("width");
    const level = (a) => [[x - a / 2, y], [x + a / 2, y]];
    return { length: level(len), red: level(red), width: [[x, y - w / 2], [x, y + w / 2]] };
  }
  // an added NoR as a candidate: "u1", "u2", ... in place of a finder's index
  const isAdded = (i) => typeof i === "string";
  function addedCand(k) {
    const a = st.added[k]; if (!a) return null;
    const L = a.lines, pts = [...L.length, ...L.red, ...L.width], [[p, q], [r, t]] = L.length;
    const m = { length: dist(L.length), red_length: dist(L.red), width: dist(L.width) };
    m.red_over_length = m.red_length / m.length; m.length_over_width = m.length / m.width;
    return { i: a.id, id: a.id, k, added: true, lines: L, cx: (p + r) / 2, cy: (q + t) / 2, m, x0: 0, y0: 0, h: 0, w: 0, blk: [],
      bb: [Math.min(...pts.map((v) => v[0])), Math.min(...pts.map((v) => v[1])), Math.max(...pts.map((v) => v[0])), Math.max(...pts.map((v) => v[1]))] };
  }
  const candOf = (i) => (i == null ? null : isAdded(i) ? addedCand(st.added.findIndex((a) => a.id === i)) : st.cands[i]);
  const addedCands = () => st.added.map((_, k) => addedCand(k));
  // a candidate's one number: the finder's top to bottom, then the added NoRs in the order added
  const numOf = (c) => (c.added ? st.order.length + c.k + 1 : st.numbers.get(c.i));
  const nameOf = (c) => "#" + numOf(c);
  const radiusOf = (c) => Math.max(MISSING_RADIUS, dist(c.lines.length) / 2 + 4);
  // the result shown for candidate i: null = a NoR, else rejected by the user
  const result = (i) => (!isAdded(i) && st.forced.get(i) === "out" ? BY_YOU : null);

  // ---------- measurements ----------
  const unitName = () => (st.um ? "µm" : "px");
  const dist = ([[a, b], [c, d]]) => Math.hypot(c - a, d - b);
  // the numbers behind the table, in pixels, with the user's lengths where they set them
  function measuresPx(c) {
    if (!c.m) return {};
    const e = st.edits.get(c.i) || {}, m = { ...c.m };
    if (e.length) m.length = dist(e.length);
    if (e.red) m.red_length = dist(e.red);
    if (e.width) m.width = dist(e.width);
    if (e.length || e.red || e.width) { m.red_over_length = m.red_length / m.length; m.length_over_width = m.length / m.width; }
    return m;
  }
  function measures(c) {
    const f = st.um || 1, m = measuresPx(c);
    return MEASURES.map(([k, label, scaled]) => [label + (scaled ? ` (${unitName()})` : ""), m[k] == null ? null : scaled ? m[k] * f : m[k]]);
  }

  // ---------- Find Candidates ----------
  const runKey = () => shell.algorithm.key;
  function updateFind() {
    if (!shell.algorithm.key) return;
    steps();
  }
  // the study's steps: Run algorithm is done while the image was searched with the finder now chosen (Find Candidates
  // shines until then), Review all items while the Upload button says the analysis is complete
  function steps() {
    const ran = !!st.meta && runKey() === st.lastRun;
    shell.step("find", ran);
    shell.step("review", ran && n.gtState().state === "done");
  }

  // ---------- drawing ----------
  function render() {
    const passes = [], rejects = [];
    for (const c of st.order) (result(c.i) === null ? passes : rejects).push(c);
    n.markResults();
    passes.push(...addedCands());
    st.passes = passes; st.rejects = rejects;
    n.renderSummary(); n.renderSelected(); n.placeRing(); downloads(true); n.renderTasks();
  }

  function stats(xs) {
    const v = xs.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b), n = v.length;
    if (!n) return { n };
    const mean = v.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(n - 1, 1));
    const med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    return { n, mean, sd, med, min: v[0], max: v[n - 1], v };
  }

  // ---------- downloads ----------
  // whether the user set a candidate's lengths, or approved the finder's
  const measured = (c) => { if (c.added) return "adjusted"; const e = st.edits.get(c.i) || {}; return e.length || e.red || e.width ? "adjusted" : e.approved ? "approved" : null; };
  // the candidates inside the mask as a table, the added ones first, which the shell's Download Analysis offers as a CSV
  function candidatesTable() {
    return { key: "candidates", label: "Candidates (CSV)", suffix: "_candidates.csv",
      head: () => ["n", "x_px", "y_px", "decision", "lengths", ...MEASURES.map(([k, , s]) => (s ? `${k}_${st.um ? "um" : "px"}` : k))],
      rows: () => [...addedCands(), ...st.order].filter(inMask).map((c) => [numOf(c), fmt(c.cx, 1), fmt(c.cy, 1),
        { in: "approved", out: "rejected by you" }[verdictOf(c)] || (c.added ? "added by you" : ""), measured(c) || "", ...measures(c).map(([, v]) => fmt(v, 3))]) };
  }
  function downloads(on) {
    if (!on) shell.summary.set(null);
    shell.tables.set(on ? [candidatesTable()] : null);
    n.gtButton();
  }

  // ---------- the image's areas, the shell's, which the ground-truth tasks walk one after another ----------
  const areaCount = () => AREAS.count() ** 2;
  const verdictOf = (c) => (c.added ? st.added.find((a) => a.id === c.id)?.verdict : st.forced.get(c.i));
  const reviewed = (v) => (v === "in" ? "yes" : v === "out" ? "no" : "todo");
  // the image's areas by their place in the walk, the shell's
  const areaOf = (c) => AREAS.areaAt(c.cx / st.W, c.cy / st.H);
  // an area's box in whole pixels, [x0, y0, x1, y1]: a pixel is in the area its column and row fall in
  const areaPixels = (a) => AREAS.box(a, st.W, st.H).map(Math.ceil);
  // the areas at the count now whose every pixel is checked, by checks made under any count
  const areasChecked = () => (st.W ? new Set(Array.from({ length: areaCount() }, (_, a) => a).filter((a) => N.covered(st.checked, areaPixels(a)))) : new Set());
  // an added NoR in area a with no verdict yet: the area waits for it
  const waitingIn = (a) => addedCands().find((c) => !verdictOf(c) && areaOf(c) === a);
  // what the mode draws differently: the overlay's markings, the Show menu's, and each candidate's and added NoR's verdict
  function moded() {
    n.markMode();
    if (st.meta) render();
    n.drawAdded();
  }

  // ---------- the summary mask: the shell's (req/shell/summary/mask), a candidate counted where its centre lies ----------
  const inMask = (c) => shell.mask.inside(c.cx, c.cy);
  // ---------- the image view ----------
  const focusOn = (c) => shell.viewer.focus(c.cx, c.cy);

  shell.algorithm.on(updateFind);
  shell.algorithm.ready.then(() => { if (!shell.signal.aborted) updateFind(); });

  // what its UI parts need of the page (req/shell/study/parts), and what they add to it
  const n = { SHOW, BY_YOU, MEASURES, MISSING_RADIUS, CARDS, CARD_DEFAULTS, fmt, dist, stats, unitName, measures, linesOf, outline, typicalLines,
    rooted, blankDoc, result, verdictOf, reviewed, nameOf, numOf, decide, candOf, addedCand, addedCands, radiusOf, areaCount, areaOf, areaPixels,
    areasChecked, waitingIn, inMask, focusOn, steps, moded };

  // for the study's page tests, which drive it from outside
  window.nor = { taskItems: (t) => n.taskItems(t), walk: () => n.walk(), goTo: (...a) => n.goTo(...a), focusOn, model: () => shell.gt.model(),
    document: () => shell.gt.document(), imageInfo, candOf, addedCands, linesOf, decide, numOf, result, summaryRows: (p) => n.summaryRows(p), inMask, fmt, card: (c, where) => n.card(c, where) };

  // ---------- what the shell asks of the study ----------
  return {
    opening(name) {
      st.offered = false; st.added = []; st.forced = new Map(); st.edits = new Map(); st.mask = []; st.checked = []; st.areas = new Set(); st.task = null; st.area = null; st.cur = undefined; st.back = []; st.meta = null; st.lastRun = null; st.cands = []; st.order = []; st.passes = st.rejects = null; st.sel = null; st.ring = null; st.crops = new Map();
      n.emptySummary();
      downloads(false); n.renderSelected(); n.renderTasks();
    },
    opened() {
      updateFind(); n.drawAdded();
      status(truth() ? "Image loaded. Press Find Candidates." : "Image loaded. Press Start.");
    },
    result(action, meta, bytes) {
      if (action === "run") {
        busy(false);
        st.lastRun = st.running; st.running = null;
        status("Done.");
        onDetected(meta, bytes); shell.statusBar(); updateFind();
      }
    },
    error() { st.running = null; updateFind(); },
    starting,
    // a button held for a finder run is held until that is done
    async settled() {
      if (st.running) await until("result:run");
    },
    idle: updateFind,
    shared: n,
    stored,
    memory: () => (st.seg ? [{ name: "The candidates", what: `${st.cands.length} candidates' outlines`, size: st.seg.byteLength }] : []),
  };
}
