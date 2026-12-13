// The Bookshelf Reader's page: the books found on a photo of shelves, each a four-cornered box with its view (spine or
// cover) and the title read from it, and, while ground truth is made, one task that takes each book in turn, in the
// order they stand, its corners, its turn and its text set right, and adds the books the finder missed. Its UI parts
// (req/shell/study/parts) draw the books on the photo (model-view-layer/), take the pointer (model-edit-layer/), walk the books
// (ground-truth-tasks/), make the right-click menu (context-menu/) and list the titles (summary-box/), each from the
// shell's watched state (req/shell/study/watched); this module runs the algorithm and the readers.
import { engineSet, reader, services, READERS, MODELS, WORDS } from "./services/reading.js";
import { reading, run as change } from "./model/gt_actions.js";
import { bookById, nextOpen, opening, bounds, FRAMED } from "./model/books.js";
import { oldDraft } from "./services/old_draft.js";
import { straighten as cut } from "./model/straighten.js";
import { label as fieldsOf } from "./model/fields.js";
import * as modelViewLayer from "./model-view-layer/layer.js";
import * as modelEditLayer from "./model-edit-layer/edit.js";
import * as groundTruthTasks from "./ground-truth-tasks/tasks.js";
import * as contextMenu from "./context-menu/menu.js";
import * as summaryBox from "./summary-box/summary.js";
/** @import { StudyShell, PartShell, StudyParts, StudyHooks, Json, ServeAnswer, PageImage } from "../../../web/study/study_contract.d.ts" */
/** @import { Action, Book, BookRef, CornersAction, BookAction, Doc, Field, Fields, Model, OutputBook, Point, ReadAction } from "./model/gt_actions.js" */
/** @import { ShownBook } from "./model/books.js" */
/** @import { Engines, EngineSet, TesseractModule, Ort } from "./services/reading.js" */
/**
 * @typedef {object} ShelvesView
 * @property {readonly ShownBook[] | null} truth
 * @property {boolean} found
 * @property {readonly Point[] | null} drawing
 * @property {BookRef | null} editing
 * @property {BookRef | null} selectFor
 * @property {readonly BookRef[]} reading
 * @typedef {{ selected: BookRef, hover: unknown, task: unknown, area: unknown }} ShelvesKeys
 * @typedef {{ readonly name: string, readonly letter: string, readonly colour: string }} FieldLook
 * @typedef {{ readonly FIELD: { readonly [K in Field]: FieldLook } }} Shared
 * @typedef {StudyShell<ShelvesView, Model, Action, Doc, ShelvesKeys, ShownBook>} Shell
 * @typedef {PartShell<ShelvesView, Model, Action, Doc, ShelvesKeys, ShownBook>} Part
 * @typedef {OutputBook & { title?: string }} RunBook
 * @typedef {{ reader: string, books: RunBook[] }} RunMeta
 */

// the study's UI parts, which the shell mounts each in its own slot (req/shell/study/parts)
/** @type {StudyParts<Part, Shared, ShownBook, Doc>} */
export const parts = { "model-view-layer": modelViewLayer, "model-edit-layer": modelEditLayer, "ground-truth-tasks": groundTruthTasks, "context-menu": contextMenu, "summary-box": summaryBox };
/** @type {readonly never[]} */
const NONE = Object.freeze([]);
// the study's own view state: the books of a curated file shown read-only (truth); whether books were found, or drafted,
// on the photo open, for the summary to count (found); the missed book being drawn, its corners clicked so far (drawing);
// the book whose text is edited in place on the photo (editing); the book whose title is selected to retype once its
// task shows it (selectFor); the books being read again (reading)
/** @type {ShelvesView} */
export const viewState = { truth: null, found: false, drawing: null, editing: null, selectFor: null, reading: NONE };

const CDN = "https://cdn.jsdelivr.net/npm/";
const TESSERACT = CDN + "tesseract.js@7.0.0/dist/", CORE = CDN + "tesseract.js-core@7.0.0", ORT = CDN + "onnxruntime-web@1.31.1/dist/";
const MODEL_FILES = CDN + "@gutenye/ocr-models@1.4.2/assets/";
// the reader that reads a book again while it is tagged: the algorithm's own, never a choice on the page
const READER = "lines";

// the engines, from pinned builds
/** @returns {Engines} */
function engines() {
  /** @type {(url: string) => Promise<Uint8Array>} */
  const bytes = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
  return {
    Tesseract: () => import(TESSERACT + "tesseract.esm.min.js").then((/** @type {{ default: TesseractModule }} */ m) => m.default),
    ort: () => import(ORT + "ort.wasm.min.mjs").then((/** @type {Ort} */ o) => { o.env.wasm.wasmPaths = ORT; return o; }), langPath: new URL("tessdata", import.meta.url).href,
    tesseract: { workerPath: TESSERACT + "worker.min.js", corePath: CORE },
    model: (name) => bytes(MODEL_FILES + name), keys: async () => new TextDecoder().decode(await bytes(MODEL_FILES + MODELS.keys)),
    words: async () => (await Promise.all([WORDS.list, new URL(WORDS.names, import.meta.url).href].map(async (u) => new TextDecoder().decode(await bytes(u))))).join("\n"),
  };
}

// each field of a book's text as the task shows it: its name, the letter on its box and on where it was read, and its
// colour there. Title and Author, the fields always shown, are the two colours kept apart from each other and from the
// current book's yellow; the letter tells the others
/** @type {Shared["FIELD"]} */
const FIELD = {
  title: { name: "Title", letter: "T", colour: "#2979ff" },
  author: { name: "Author", letter: "A", colour: "#ff1744" },
  publisher: { name: "Publisher", letter: "P", colour: "#00c853" },
  volume: { name: "Volume", letter: "V", colour: "#00e5ff" },
  library: { name: "Library mark", letter: "L", colour: "#ff9100" },
};

/**
 * @param {Shell} shell
 * @returns {StudyHooks<Shared>}
 */
export function mount(shell) {
  const st = shell.state, w = shell.watched;
  const model = () => shell.gt.model(), books = /** @returns {readonly Book[]} */ () => model()?.books ?? NONE;
  // which reading of a book is the latest
  const gens = new Map();
  /** @type {EngineSet | null} */
  let ocr = null;
  const truth = () => shell.makesTruth;
  // the tagger tags now (req/shell/ground-truth/tagging)
  const tagging = () => truth() && shell.tasks.tagging();
  // the page's engines: what the study's algorithm asks for while it runs, and the tagger's readers beside it
  const enginesNow = () => (ocr ||= engineSet(engines()));
  /** @type {ReturnType<typeof reader> | null} */
  let tagReader = null, /** @type {ReturnType<typeof services> | null} */ served = null;
  const ocrNow = () => (tagReader ||= reader(enginesNow()));
  const servedNow = () => (served ||= services(enginesNow()));

  // whether an action would leave the books as they are
  /** @type {(action: Action) => boolean} */
  const same = (action) => { const m = model(); return !!m && change(m, action)?.skip === "nothing to change"; };
  // a book made the open one, framed in the view
  /** @param {BookRef | null} id */
  function show(id) {
    const b = bookById(books(), id);
    w.set(opening(books(), id));
    if (b) shell.viewer.frame(bounds(b), FRAMED);
  }
  /** @type {(id: BookRef, on: boolean) => void} */
  const reads = (id, on) => { const now = w.get().study.reading.filter((x) => x !== id); w.set({ reading: Object.freeze(on ? [...now, id] : now) }); };
  // a book moved, added or flipped is read again; another image, or another model taken, lets a curated file's books go,
  // and a book gone is no longer the open one
  shell.gt.on((m, why, action) => {
    w.set({ truth: null, ...(m ? { found: true } : {}) });
    const open = w.get().ui.selected;
    if (open !== null && !bookById(m?.books, open)) w.set({ selected: null });
    if (why === "open") return;
    // a model loaded with something in it was found and read; the photo alone, before Find books, was not
    if (why === "load" && (m?.books.length || m?.noneMissed)) {
      shell.step("find", true);
      shell.step("read", true);
    }
    if (why === "act" && /** @type {readonly (string | undefined)[]} */ (["move-corners", "add", "flip"]).includes(action?.type)) reread(/** @type {CornersAction | BookAction} */ (action).book);
  }, shell.signal);

  // a draft kept before Edit History, offered once with the base the log makes of it, as the tagger starts
  function legacy() {
    if (!truth()) return;
    shell.gt.legacy(oldDraft(shell.readJSON, { name: st.fileName, sha: st.sha, image: st.fileName, W: st.W, H: st.H, reader: READER }));
  }
  w.watch("legacy", (s) => s.ui.tagging, (on) => { if (on && model()) legacy(); });
  // a corner being dragged: a reading that lands meanwhile waits for the drop, or for the drag let go
  /** @type {{ done: Promise<unknown>, ok?: (value?: unknown) => void } | null} */
  let dropped = null;
  w.watch("dragged", (s) => s.ui.preview === null, (none) => { if (none && dropped) { /** @type {(value?: unknown) => void} */ (dropped.ok)(); dropped = null; } });
  const undragged = () => {
    if (w.get().ui.preview === null) return null;
    if (!dropped) { /** @type {((value?: unknown) => void) | undefined} */ let ok; dropped = { done: new Promise((y) => { ok = y; }) }; dropped.ok = ok; }
    return dropped.done;
  };

  // ---------- Python: the algorithm in one go ----------
  // why the last Find ran without the text finder, or null when it ran with it; and how far the run has come, for the
  // busy line: "text" while the boxes are being found, "read" once the titles are being read
  /** @type {string | null} */
  let textless = null, /** @type {"text" | "read" | null} */ phase = null, lines = 0;
  // the study's algorithm asking for an engine while it runs: answered by the page's own (reading.js); the text finder
  // out of reach, it is told there is none, and finds and reads without it
  /**
   * @param {string} service
   * @param {Json} meta
   * @param {Uint8Array | null} bytes
   * @returns {Promise<ServeAnswer>}
   */
  async function serve(service, meta, bytes) {
    if (service === "det") {
      if (textless) return { meta: null };
      if (phase === "text") shell.busy(true, "Finding the text…");
      try { return await servedNow().serve(service, meta, bytes); }
      catch (e) { textless = String(/** @type {{ message?: string }} */ (e).message || e); console.warn("Find books without the text finder:", e); return { meta: null }; }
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
  /** @param {readonly string[]} texts */
  async function label(texts) {
    return texts.map(fieldsOf);
  }
  // the crops the tagger's readers read, straightened in the page from the photo's pixels as the shell decoded them
  // (req/shell/python/file-bytes)
  /** @param {readonly { readonly corners: readonly Point[] }[]} list */
  async function straighten(list) {
    const im = /** @type {PageImage} */ (shell.page.get("image"));
    return list.map((b) => cut(im, b.corners));
  }
  // the run's answer: its books shown, and recorded in the log as the run, the algorithm's whole output and not the
  // tagger's work
  /** @param {RunMeta} meta */
  function ran(meta) {
    const raw = meta.books.map((b) => ({ corners: b.corners, view: b.view, turn: b.turn ?? 0, text: b.title ?? "", ...(b.fields ? { fields: b.fields, regions: b.regions ?? {} } : {}),
      confidence: b.confidence ?? null, reader: meta.reader }));
    w.set({ found: true, selected: null }); phase = null; shell.busy(false);
    shell.step("find", true); shell.step("read", true);
    shell.status(`Titles read. ${shell.algorithm.title}: ${raw.length} books found` + (textless ? `, without the text finder (${textless})` : "")
      + `; ${raw.filter((b) => b.text).length} of ${raw.length} titles read with ${READERS[meta.reader] ?? meta.reader}.`);
    shell.gt.ran({ algorithm: { key: shell.algorithm.key }, output: { image: st.fileName, W: st.W, H: st.H, reader: meta.reader,
      books: raw.map((b) => { const as = reading(b); return { corners: as.corners, view: b.view, text: b.text, ...(b.fields ? { fields: b.fields, regions: as.regions } : {}), confidence: b.confidence, reader: b.reader }; }) } });
    legacy();
    if (tagging() && w.get().ui.selected === null) show(nextOpen(books(), null));
  }
  // one book read again while it is tagged, the photo left in view: at the turn the tagger set; a later reading of
  // the same book replaces one still under way. The answer that lands is one GT action, carrying it
  const reread = shell.work.counting("the book read again", async (/** @type {BookRef} */ id) => {
    const gen = (gens.get(id) ?? 0) + 1, how = READER, latest = () => gens.get(id) === gen;
    gens.set(id, gen);
    reads(id, true); shell.status("Reading the book again…");
    try {
      const was = bookById(books(), id);
      if (!was) return;
      const [crop] = await straighten([was]);
      if (!latest()) return;
      const at = bookById(books(), id);
      if (!at) return;
      const r = await ocrNow().read(crop, how, { turn: at.turnSet ? at.turn : null });
      if (!latest()) return;
      const [{ fields, regions }] = await label([r.text]);
      await undragged();
      if (!latest()) return;
      const b = bookById(books(), id);
      if (!b) return;
      // an added book's first title, read after it opened, is selected to retype as a found one's is
      if (!b.text && !b.typed && id === w.get().ui.selected && b.verdict !== "right") w.set({ selectFor: id });
      /** @type {ReadAction} */
      const read = { type: "read", book: id, text: r.text, fields, regions, confidence: r.confidence, reader: how, ...(r.turn != null ? { turn: r.turn } : {}) };
      // a reading the book already carries is no GT action
      if (!same(read)) shell.gt.act(read);
      shell.status("Book read again.");
    } finally { if (latest()) reads(id, false); }
  });

  return {
    // what its UI parts share of the page (req/shell/study/parts): the fields' names, letters and colours
    shared: { FIELD },
    opened() {
      gens.clear();
      w.set({ truth: null, found: false, selected: null, preview: null, drawing: null, editing: null, selectFor: null, reading: NONE });
    },
    starting,
    result(action, meta) { if (action === "run") ran(/** @type {RunMeta} */ (meta)); },
    serve,
    error() { shell.busy(false); },
  };
}
