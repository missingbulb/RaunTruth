// The Bookshelf Reader's page: the books found on a photo of shelves, each a four-cornered box with its view (spine or
// cover) and the title read from it, and, while ground truth is made, one task that takes each book in turn, in the
// order they stand, its corners, its turn and its text set right, and adds the books the finder missed. Its UI parts
// (req/shell/study/parts) draw the books on the photo (model-view-layer/), take the pointer (model-edit-layer/), walk the books
// (ground-truth-tasks/), make the right-click menu (context-menu/) and list the titles (summary-box/); this module runs the
// algorithm and the readers, and holds what the parts share: the books and the page's state over them, and the steps
// of the walk more than one part takes.
import { engineSet, reader, services, READERS, MODELS, WORDS } from "./services/reading.js";
import { clockwise, inPlace, nextAdded, blank, reading, run as change } from "./ground-truth-tasks/gt_actions.js";
import { oldDraft } from "./ground-truth-tasks/old_draft.js";
import { straighten as cut } from "./ground-truth-tasks/straighten.js";
import { label as fieldsOf } from "./ground-truth-tasks/fields.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/summary.js";

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };


const CDN = "https://cdn.jsdelivr.net/npm/";
const TESSERACT = CDN + "tesseract.js@7.0.0/dist/", CORE = CDN + "tesseract.js-core@7.0.0", ORT = CDN + "onnxruntime-web@1.31.1/dist/";
const MODEL_FILES = CDN + "@gutenye/ocr-models@1.4.2/assets/";
// the reader that reads a book again while it is tagged: the algorithm's own, never a choice on the page
const READER = "lines";

// the engines, from pinned builds
function engines() {
  const bytes = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
  return {
    Tesseract: () => import(TESSERACT + "tesseract.esm.min.js").then((m) => m.default),
    ort: () => import(ORT + "ort.wasm.min.mjs").then((o) => { o.env.wasm.wasmPaths = ORT; return o; }), langPath: new URL("tessdata", import.meta.url).href,
    tesseract: { workerPath: TESSERACT + "worker.min.js", corePath: CORE },
    model: (name) => bytes(MODEL_FILES + name), keys: async () => new TextDecoder().decode(await bytes(MODEL_FILES + MODELS.keys)),
    words: async () => (await Promise.all([WORDS.list, new URL(WORDS.names, import.meta.url).href].map(async (u) => new TextDecoder().decode(await bytes(u))))).join("\n"),
  };
}

// each field of a book's text as the task shows it: its name, the letter on its box and on where it was read, and its
// colour there. Title and Author, the fields always shown, are the two colours kept apart from each other and from the
// current book's yellow; the letter tells the others
const FIELD = {
  title: { name: "Title", letter: "T", colour: "#2979ff" },
  author: { name: "Author", letter: "A", colour: "#ff1744" },
  publisher: { name: "Publisher", letter: "P", colour: "#00c853" },
  volume: { name: "Volume", letter: "V", colour: "#00e5ff" },
  library: { name: "Library mark", letter: "L", colour: "#ff9100" },
};

export function mount(shell) {
  const st = shell.state;
  // books: the model's books (shell.gt), each {id, corners, view, text, confidence, reader, turn, source: "found" | "missed",
  // verdict: null | "right", proposed: what the finder and the reader said, kept for scoring, turnSet: the tagger set the turn,
  // typed: the tagger typed its text}; the model is the log's, and the page draws what it hands over
  // curId: the book open in the task; drawing: the missed book being drawn, {pts}; drag: the corner being dragged,
  // {id, corner, corners}; opened: a photo is open; selectFor: the book whose title is selected to retype once drawn;
  // asked: the book whose title and author, left as read, one Enter has asked to approve as they are; pending: the fields
  // typed and not yet committed, {id, fields: {field: text}}; openedFields: the optional fields the tagger opened on a
  // book, "id:field"; focusTo: the field the focus goes to once the book is drawn again
  // found: whether books were found (or drafted) on the photo open, for the summary to count
  const S = { books: [], curId: null, drawing: null, drag: null, opened: false, selectFor: null, asked: null, found: false, pending: null, focusTo: null,
    openedFields: new Set() };
  // raw: the finder's books as found and read, what the log's run is made of
  let raw = null;
  // what the page keeps of a book beside the model: whether it is being read again, and which reading is the latest
  const reads = new Map();
  const readOf = (id) => reads.get(id) ?? reads.set(id, { gen: 0, reading: false }).get(id);
  let ocr = null;
  const truth = () => shell.makesTruth;
  // the tagger tags now: a book is open, framed and its corners dragged only then (req/shell/ground-truth/tagging)
  const tagging = () => truth() && shell.tasks.tagging();
  const byId = (id) => S.books.find((b) => b.id === id) ?? null;
  // a book as it shows now: its corners where a drag has them, which the log does not hold until the drop
  const live = (b) => (b && S.drag?.id === b.id ? { ...b, corners: S.drag.corners } : b);
  const cur = () => live(byId(S.curId));
  // the page's engines: what the study's algorithm asks for while it runs, and the tagger's readers beside it
  const enginesNow = () => (ocr ||= engineSet(engines()));
  let tagReader = null, served = null;
  const ocrNow = () => (tagReader ||= reader(enginesNow()));
  const servedNow = () => (served ||= services(enginesNow()));

  // what the parts draw, each filled in by its part: the books on the photo, the edit glyphs over them, the titles and the walk
  const bs = { state: S, FIELD, truth, tagging, byId, live, cur, readOf,
    drawModel: () => {}, drawEdit: () => {}, list: () => {}, tasks: () => {},
    opened: () => S.opened, drawing: () => S.drawing };
  const drawBoxes = () => { bs.drawModel(); bs.drawEdit(); };
  function draw(rebuild = true) { drawBoxes(); bs.list(); bs.tasks(rebuild); }

  // ---------- the model: every change of the books is a GT action (req/shell/ground-truth/history) ----------
  const act = (action) => shell.gt.act(action);
  // whether an action would leave the books as they are
  const same = (action) => { const m = shell.gt.model(); return !!m && change(m, action)?.skip === "nothing to change"; };
  // the fields typed and not yet committed are one GT action, when they are: not one a key
  let quiet = false;
  // what of the fields typed differs from the book's: none when nothing does
  const changed = (b, fields) => { const out = Object.fromEntries(Object.entries(fields).filter(([k, v]) => (b.fields?.[k] ?? "") !== v)); return Object.keys(out).length ? out : null; };
  function commitTitle() {
    if (!S.pending) return;
    const { id, fields } = S.pending;
    S.pending = null;
    const b = byId(id), now = b && changed(b, fields);
    if (!now) return;
    // the field keeps the focus and the buttons their place while it is committed
    quiet = true;
    try { act({ type: "set-fields", book: id, fields: now }); } finally { quiet = false; }
  }
  // the photo alone, with no book
  const blankDoc = () => blank({ W: st.W, H: st.H });
  // the log's first entry where no finder has run
  function rooted() {
    if (shell.gt.model()) return true;
    shell.gt.base(blankDoc(), { note: "the photo alone, before Find books", blank: true });
    legacy();
    return !!shell.gt.model();
  }
  shell.gt.on((m, why) => {
    S.books = m ? m.books : [];
    if (m) S.found = true;
    if (S.curId !== null && !byId(S.curId)) S.curId = null;
    if (why === "open") return;
    if (why !== "act" && why !== "run") { S.pending = null; S.asked = null; }
    // a model loaded with something in it was found and read; the photo alone, before Find books, was not
    if (why === "load" && (m?.books.length || m?.none_missed)) {
      shell.step("find", true);
      shell.step("read", true);
    }
    if (quiet) { drawBoxes(); bs.list(); bs.tasks(false); return; }
    draw();
  }, shell.signal);

  // a draft kept before Edit History, offered once with the base the log makes of it
  function legacy() {
    if (!truth()) return;
    shell.gt.legacy(oldDraft(shell.readJSON, { name: st.fileName, sha: st.sha, image: st.fileName, W: st.W, H: st.H, reader: READER }));
  }

  // ---------- Python: the algorithm in one go ----------
  // why the last Find ran without the text finder, or null when it ran with it; and how far the run has come, for the
  // busy line: "text" while the boxes are being found, "read" once the titles are being read
  let textless = null, phase = null, lines = 0;
  // the study's algorithm asking for an engine while it runs: answered by the page's own (reading.js); the text finder
  // out of reach, it is told there is none, and finds and reads without it
  async function serve(service, meta, bytes) {
    if (service === "det") {
      if (textless) return { meta: null };
      if (phase === "text") shell.busy(true, "Finding the text…");
      try { return await servedNow().serve(service, meta, bytes); }
      catch (e) { textless = String(e.message || e); console.warn("Find books without the text finder:", e); return { meta: null }; }
      finally { if (phase === "text") shell.busy(true, "Finding the books…"); }
    }
    if (service === "words") { phase = "read"; shell.busy(true, "Reading the titles…"); }
    if (service === "tesseract") shell.busy(true, `Reading the titles: ${++lines} lines read…`);
    return servedNow().serve(service, meta, bytes);
  }
  // the shell's Run algorithm (req/shell/processing/runner): the default version run once, its books boxed and their titles
  // read (the study's run action)
  function starting() { textless = null; phase = "text"; lines = 0; shell.busy(true, "Finding the books…"); }

  // the texts the tagger's readers read, read into fields in the page as the algorithm reads a block on its text
  // alone (req/shelves/read/fields)
  async function label(texts) {
    return texts.map(fieldsOf);
  }
  // the crops the tagger's readers read, straightened in the page from the photo's pixels as the shell decoded them
  // (req/shell/python/file-bytes)
  async function straighten(list) {
    const im = shell.page.get("image");
    return list.map((b) => cut(im, b.corners));
  }
  // the run's answer: its books shown, and recorded in the log as the run, the algorithm's whole output and not the
  // tagger's work
  function ran(meta) {
    raw = meta.books.map((b) => ({ corners: b.corners, view: b.view, turn: b.turn ?? 0, text: b.title ?? "", ...(b.fields ? { fields: b.fields, regions: b.regions ?? {} } : {}),
      confidence: b.confidence ?? null, reader: meta.reader }));
    S.books = raw.map((b, i) => ({ ...b, id: `r${i + 1}`, source: "found", verdict: null, typed: false, turnSet: false, proposed: null }));
    S.found = true; S.curId = null; phase = null; shell.busy(false);
    shell.step("find", true); shell.step("read", true);
    shell.status(`Titles read. ${shell.algorithm.title}: ${S.books.length} books found` + (textless ? `, without the text finder (${textless})` : "")
      + `; ${raw.filter((b) => b.text).length} of ${raw.length} titles read with ${READERS[meta.reader] ?? meta.reader}.`);
    shell.gt.ran({ algorithm: { key: shell.algorithm.key }, output: { image: st.fileName, W: st.W, H: st.H, reader: meta.reader,
      books: raw.map((b) => { const as = reading(b); return { corners: as.corners, view: b.view, text: b.text, ...(b.fields ? { fields: b.fields, regions: as.regions } : {}), confidence: b.confidence, reader: b.reader }; }) } });
    legacy();
    if (tagging() && S.curId === null) next();
    draw();
  }
  // one book read again while it is tagged, the photo left in view: at the turn the tagger set; a later reading of
  // the same book replaces one still under way. The answer that lands is one GT action, carrying it
  const reread = shell.work.counting("the book read again", async (id) => {
    const u = readOf(id), gen = ++u.gen, how = READER;
    u.reading = true; draw(); shell.status("Reading the book again…");
    try {
      const was = byId(id);
      if (!was) return;
      const [crop] = await straighten([was]);
      if (gen !== u.gen) return;
      const at = byId(id);
      if (!at) return;
      const r = await ocrNow().read(crop, how, { turn: at.turnSet ? at.turn : null });
      if (gen !== u.gen) return;
      const [{ fields, regions }] = await label([r.text]);
      if (gen !== u.gen) return;
      const b = byId(id);
      if (!b) return;
      // an added book's first title, read after it opened, is selected to retype as a found one's is
      if (!b.text && !b.typed && id === S.curId && b.verdict !== "right") S.selectFor = id;
      const read = { type: "read", book: id, text: r.text, fields, regions, confidence: r.confidence, reader: how, ...(r.turn != null ? { turn: r.turn } : {}) };
      // a reading the book already carries is no GT action
      if (!same(read)) act(read);
      shell.status("Book read again.");
    } finally { if (gen === u.gen) { u.reading = false; draw(); } }
  });

  // ---------- the walk: every book in the order they stand, then the missed ones ----------
  const walk = () => inPlace(S.books);
  // a book made the open one: a title not yet approved is selected, to retype
  function show(id, keepView = false) {
    commitTitle();
    const b = id ? byId(id) : null;
    S.curId = b ? b.id : null; S.asked = null; S.selectFor = b && b.verdict !== "right" ? b.id : null;
    if (b && !keepView) bs.focus(b);
    draw();
  }
  // the next book still open along the shelves after the one with this id, round to the first; none once every book is decided
  function next(afterId = S.curId) {
    const all = walk(), from = all.findIndex((b) => b.id === afterId);
    show([...all.slice(from + 1), ...all.slice(0, from + 1)].find((b) => !b.verdict)?.id ?? null);
  }
  function verdict(v) {
    if (!S.curId) return;
    if (v === "wrong") return remove(S.curId);
    // the fields typed and not yet committed go with the approval
    const b = byId(S.curId), now = S.pending?.id === S.curId ? changed(b, S.pending.fields) : null;
    S.pending = null;
    act({ type: "approve", id: S.curId, ...(now ? { fields: now } : {}) });
    next();
  }
  function flip(id) { commitTitle(); if (act({ type: "flip", book: id })) reread(id); }
  // a book the finder missed: one more book on the photo, open now and read
  function added(corners) {
    if (!rooted()) return;
    commitTitle();
    const id = nextAdded(shell.gt.model());
    if (!act({ type: "add", book: id, corners: clockwise(corners) })) return;
    show(id); reread(id);
  }
  // a book added at a point of the photo: upright, as wide and as tall as the books kept so far, in the middle
  function addAt([x, y]) {
    const side = (b, i, j) => Math.hypot(b.corners[i][0] - b.corners[j][0], b.corners[i][1] - b.corners[j][1]);
    const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
    const w = S.books.length ? median(S.books.map((b) => side(b, 0, 1))) : st.W / 15, h = S.books.length ? median(S.books.map((b) => side(b, 0, 3))) : st.H / 3;
    added(clockwise([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]));
  }
  // a book taken off the photo and out of the walk, found or added alike: Not a book, or Delete this book
  function remove(id) {
    const all = walk(), after = all[all.findIndex((b) => b.id === id) - 1]?.id ?? null, wasOpen = S.curId === id;
    S.pending = S.pending?.id === id ? null : S.pending;
    commitTitle();
    if (!act({ type: "delete", book: id })) return;
    if (wasOpen) return next(after);
    draw();
  }
  // Right, on the book open in the task, or on another, which stays where the task is
  function approve(id) {
    if (id === S.curId) return verdict("right");
    commitTitle();
    act({ type: "approve", id });
  }

  Object.assign(bs, { draw, drawBoxes, act, changed, commitTitle, blankDoc, legacy, reread, walk, show, next, verdict, flip, added, addAt, remove, approve });
  return {
    // what its UI parts need of the page (req/shell/study/parts)
    shared: bs,
    opened() {
      S.openedFields.clear(); S.focusTo = null;
      S.opened = true; S.found = false; S.books = []; raw = null; S.curId = null; S.drag = null; S.drawing = null; S.selectFor = null; S.asked = null; S.pending = null; reads.clear();
      draw();
    },
    starting,
    result(action, meta) { if (action === "run") ran(meta); },
    serve,
    error() { shell.busy(false); },
  };
}
