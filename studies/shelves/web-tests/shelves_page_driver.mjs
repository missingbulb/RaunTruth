// Drives the Bookshelf Reader's page in headless Chromium against stand-ins: a worker whose one run finds three books
// and reads each through the page's own engines (the text finder and Tesseract, asked for as the bridge asks), and a Tesseract that reads each crop as
// "Title <w>x<h>", surest when the crop is wider than tall. Checks req/shelves/books/find (the books drawn, their
// titles read in the same run), req/shelves/read/readers (each read at the turn that reads across, the reader kept,
// Read titles reading every book again), req/shelves/matcher/export (the matcher's file),
// req/shelves/truth/task (one book at a time in the order the books stand, Back and Next, a book picked on the photo
// whatever its verdict, its title ready to retype, a book marked not a book or deleted gone from the photo, a corner dragged past the photo, a book flipped, books added and
// deleted from the right-click menu, a missed book drawn, what is approved cut out of the photo, Submit's export, the
// draft kept and loaded in a page opened afresh, every change one GT action in the shell's log), req/shelves/truth/keys (the verdicts from the
// keyboard), req/shell/image/toolbar (no ruler or grid on a photo) and
// req/shell/waiting/visible (the light sweeping the photo while the study works). The real
// engines' readings are test_reading.py's. Exits 1 on a failed check, 2 when it cannot run.
//   node studies/shelves/web-tests/shelves_page_driver.mjs STUDIES [HALF]
import { fromScratch, defaultIs, startAgain } from "../../../web-tests/annotating.mjs";
import { noisePng } from "../../../web-tests/png_fixture.mjs";
import { edgeColours } from "../../../web-tests/left_bar_edges.mjs";
import fs from "node:fs";
import path from "node:path";

import { world } from "../../../web-tests/world.mjs";
import { legendRows, keepStudyKeyListeners, studyTakes } from "../../../web-tests/keys_legend.mjs";
import { prepare, seed } from "./reader_stand_in.mjs";
import { frames as framesOf } from "../../../web-tests/page_frames.mjs";
import { until, orMissed, idle } from "../../../web-tests/page_until.mjs";
import { pw, launch, expecting, check } from "../../../web-tests/harness.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { STEP } from "../../../web-tests/deadlines.mjs";
import { storedDrafts } from "../../../web-tests/device_storage.mjs";
import { readHistory as readLines, writeHistory, canonical } from "../../../web/models/truth_actions.js";
import { COLUMNS } from "../web/model/gt_actions.js";
const readHistory = (h) => readLines(h, { columns: COLUMNS });
import { parseModel } from "../../../web/models/model_file.js";
import { unsettled } from "../../../web-tests/page_acts.mjs";

const repo = path.resolve(import.meta.dirname, "..", "..", ".."), [studies, part] = process.argv.slice(2);
// HALF, 1 or 2, runs that half of the cases alone, so two runs side by side check them all; none runs both
const half = part ? Number(part) : 0;
const W = 400, H = 300;
// two standing spines and a cover, clockwise from the top left; the finder lists the second spine first
const BOOKS = [
  { corners: [[60, 40], [95, 40], [95, 280], [60, 280]], view: "spine" },
  { corners: [[10, 20], [50, 20], [50, 280], [10, 280]], view: "spine" },
  { corners: [[120, 100], [300, 100], [300, 280], [120, 280]], view: "cover" },
];
// the study's Python as the bridge runs it, its one run asking the page for what it reads with: the text finder over
// a 64×32 view of the photo (unless the edge-only finder), the word lists, and Tesseract on each book's crop as big as
// its box, at each turn its shape allows, the surest kept; the stand-in Tesseract's whole reading is the line it reads
const WORKER = `
const W = ${W}, H = ${H}, BOOKS = ${JSON.stringify(BOOKS)};
postMessage({ type: "ready", info: {} });
const size = (c) => [Math.round(Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1])), Math.round(Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]))];
let waiting = null;
const ask = (service, meta, bytes, echo) => new Promise((ok, no) => { waiting = { ok, no };
  postMessage({ type: "ask", service, meta, bytes, echo }, bytes ? [bytes.buffer] : []); });
const array = (n, dtype, shape) => ({ $bytes: [0, n], dtype, shape });
async function run(m) {
  const algorithm = m.args.algorithm;
  let books = BOOKS;
  if (algorithm === "r5") books = BOOKS.slice(0, 2);
  else {
    const x = new Uint8Array(3 * 32 * 64 * 4), r = await ask("det", [array(x.length, "float32", [1, 3, 32, 64])], x, m.echo);
    // a text map of any other size than the view's is no map of it: no books then; none at all, found without it
    if (r.value && !(r.value.shape.join() === "32,64" && r.bytes.length === 32 * 64 * 4)) books = [];
  }
  const words = (await ask("words", [], null, m.echo)).value;
  if (typeof words !== "string" || !words.includes("את")) throw new Error("no word lists: " + JSON.stringify(words));
  const out = [];
  for (const b of books) {
    const [w, h] = size(b.corners), tries = [];
    for (const turn of h > w ? [1, 3] : [0, 2]) {
      const [cw, ch] = turn % 2 ? [h, w] : [w, h], crop = new Uint8Array(cw * ch * 4).fill(200);
      const r = await ask("tesseract", [array(crop.length, "uint8", [ch, cw, 4]), ["heb", "eng"]], crop, m.echo);
      tries.push({ title: r.value.text.trim(), confidence: r.value.confidence / 100, turn });
    }
    out.push({ ...b, ...tries.reduce((p, q) => (q.confidence > p.confidence ? q : p)) });
  }
  return { books: out, reader: "lines" };
}
onmessage = ({ data: m }) => {
  if (m.type === "study") postMessage({ type: "ready", info: {} });
  else if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "reply") { const w = waiting; waiting = null; if (m.error) w.no(new Error(m.error)); else w.ok(m); }
  // one call at a time, as Python takes them: a run sent while another is under way waits for it
  else if (m.type === "call" && m.action === "run")
    turn = turn.then(() => run(m)).then((meta) => postMessage({ type: "result", action: "run", meta, bytes: null, echo: m.echo }),
      (e) => postMessage({ type: "error", text: String(e.message || e) }));
};
let turn = Promise.resolve();`;
const { origin, server } = await serveSite({
  "/web/worker.js": WORKER,
  "/web/vendor/wheels.json": "[]",
  "/web/studies.json": { file: studies },
});
const browser = await launch(pw), w = world(browser, origin);
const tagger = w.tagger("shelves");
let failed = false;

const PNG = noisePng(W, H);
async function load(page, name = "shelf.png", png = PNG) {
  await page.setInputFiles("#file", { name, mimeType: "image/png", buffer: png });
  await page.waitForFunction(() => $("#run")?.disabled === false);
  await page.evaluate(() => { $("#notice").hidden = true; });
}
// the tagger's device, annotating, or only viewing what the finder finds: the study as a published one shows it, which
// has no annotating to start; seed: browser keys and drafts: the ground-truth drafts it keeps before the page opens
// first(ctx): what the device's context is given before the page opens; before(page): what the test does with the photo open,
// before Start runs the algorithm; hold: the algorithm's call held until the test lets it go (window.releaseRuns());
// start: false leaves the photo open with no analysis started; edit: false leaves the model Start made in view mode
async function open(role, seed = {}, finder = {}, drafts = [], first = null, { before = null, hold = false, start = true, edit = true } = {}) {
  tagger.savedSettings(null);
  const device = w.device().signedInAs(tagger).withEditHistoryShown().withStudy("shelves", { stage: role === "viewer" ? "Public" : "Develop", groundTruth: { ring: "#ff00ff" } }).keeps(seed).keepsDrafts(drafts).with({ acceptDownloads: true });
  const ctx = await device.context();
  await keepStudyKeyListeners(ctx);
  if (first) await first(ctx);
  await prepare(ctx, finder);
  // the actions the page asks of its Python, for the checks that tagging asks it nothing (req/shell/python/file-bytes)
  await ctx.addInitScript((hold) => {
    const W = window.Worker; window.pyCalls = []; window.pyStarted = 0; window.pyEnded = 0;
    const held = []; window.releaseRuns = () => { hold = false; for (const go of held.splice(0)) go(); };
    window.Worker = class extends W {
      constructor(u, o) { super(u, o); this.python = /worker\.js/.test(String(u)); if (this.python) window.pyStarted++; }
      // held, every message waits in order behind the first call, so the image's closing and opening again stay where they were sent
      postMessage(m, t) {
        if (m?.type === "call") window.pyCalls.push(m.action);
        if (hold && this.python && (m?.type === "call" || held.length)) return void held.push(() => super.postMessage(m, t));
        return super.postMessage(m, t);
      }
      terminate() { if (this.python) window.pyEnded++; return super.terminate(); }
    };
  }, hold);
  const page = await ctx.newPage();
  // the questions the shell asks before it replaces the user's work are answered yes
  page.on("dialog", (d) => d.accept());
  await device.opens("shelves");
  await load(page);
  if (before) await before(page);
  if (!start) return page;
  // Start enters edit mode on the photo alone, and Run algorithm runs the finder (req/shell/analysis/start); held, its work
  // does not end until the test lets it go
  if (hold) {
    await fromScratch(page, "#run", { run: false });
    await unsettled(page).click("#run");
    await page.waitForFunction(() => pyCalls.length === 1 && !!$("#processing-box")?.checkVisibility());
  } else await fromScratch(page, "#run", { edit });
  return page;
}
// a download: a model file read as the page reads one, or with read the document it is (the matcher's, which is no model)
const saved = async (page, click, read = parseModel) => { const [d] = await Promise.all([page.waitForEvent("download"), page.click(click)]); const text = fs.readFileSync(await d.path(), "utf8"); return { name: d.suggestedFilename(), doc: read(text), text }; };
const books = (page) => page.$$eval('#overlay g[data-layer="bs"] g.bs-book', (gs) => gs.map((g) => g.getAttribute("class")));
const KEPT = seed;

try {
  let page;
  // the helpers both halves read
  const found = () => page.evaluate(() => $("#status").textContent);
  const rowsOf = (page) => page.$$eval("#gt-tasks > li:not([data-task=edits]) .t", (h) => h.map((x) => x.textContent.trim()));
  // the GT actions made, newest first, as Edit History words them, and how many of them are not yet saved
  const history = (page) => page.$$eval("#eh-list .what", (h) => h.map((x) => x.textContent.trim()));
  // how many GT actions of the user's the log holds, as Edit History counts them
  const unsaved = (page) => page.evaluate(() => +(/\d+/.exec($("#eh-count").textContent)?.[0] ?? 0));
  const toScreenOf = (page, x, y) => page.evaluate(([x, y]) => { const r = $("#base").getBoundingClientRect(); return [r.left + x * st.zoom, r.top + y * st.zoom]; }, [x, y]);
  // a key pressed where the page has the focus, and whether the page took it
  const press = (spec) => page.evaluate((spec) => {
    const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...spec });
    (document.activeElement || document.body).dispatchEvent(e);
    return e.defaultPrevented;
  }, spec);
  if (half !== 2) {
    // a viewer: the books found and read, and the file for the matcher
    page = await open("viewer", KEPT, {}, [], null, { before: (page) => page.evaluate(() => { window.looks = []; new MutationObserver(() => { if (!$("#busy").hidden) looks.push($("#busy").className); }).observe($("#busy"), { attributes: true }); }) });
    check(await page.evaluate(() => !$("#bs-reader") && !$("#bs-read")), "the page offers no reader to choose and no Read titles: the runner is the shell's (req/shell/processing/runner)");
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read"));
    const looks = await page.evaluate(() => looks);
    check(looks.length && looks.every((c) => c.includes("scan")),
      "while the study works, the shell sweeps its light over the photo, without the study asking (req/shell/waiting/visible)", looks);
    const lines = await page.$eval('#overlay g.bs-book .over', (p) => { const s = getComputedStyle(p); return { effect: s.vectorEffect, width: parseFloat(s.strokeWidth) }; });
    check(lines.effect === "non-scaling-stroke" && lines.width >= 2, "a book's outline keeps its screen width at any zoom, thick enough to see", lines);
    const drawn = await books(page);
    check(drawn.length === 3 && drawn.filter((c) => c.includes("cover")).length === 1, "Find books draws each book on the photo, the cover marked as one", drawn);
    check(await page.evaluate(() => window.textRuns) === 1 && !/without the text finder/.test(await found()) && / text-guided: 3 books found/.test(await found()),
      "Find books runs the study's default finder, the text-guided one: the text finder over Python's view of the photo, its map handed to the finder", [await page.evaluate(() => window.textRuns), await found()]);
    check(await page.evaluate(() => tess.reads) === 6, "and reads every book's title in the same run, at both turns its shape allows", await page.evaluate(() => tess.reads));
    const titles = await page.$$eval("#bs-list li", (l) => l.map((x) => x.textContent));
    // a tall spine reads across once turned a quarter, so its crop is read as its height by its width
    check(titles.join() === "Title 240x35,Title 260x40,Title 180x180", "each book is read at the turn that reads across, listed in the order found", titles);
    const helps = await page.$$eval("#bs-list li", (l) => l.map((x) => x.dataset.help));
    check(helps.join() === "spine,spine,cover", "a viewer's row says the book's view, not how sure its reading is", helps);
    check(await page.evaluate(() => $("#tasks-box").hidden && !$("#summary-box").hidden), "a viewer has no ground-truth box: Summary lists the titles");
    check(await page.evaluate(() => !document.querySelector("#bs-continue") && !document.querySelector("#gt-continue")), "a viewer is offered no ground truth to continue");
    check(await page.evaluate(() => ["#ruler-btn"].every((s) => getComputedStyle($(s)).display === "none") && getComputedStyle($("#zoom-in")).display !== "none"),
      "a photo has no ruler in the toolbar, its zoom kept (req/shell/image/toolbar)");
    check(await page.evaluate(() => $("#channels").children.length === 0), "a photo shows no channel rows (req/shell/channels/rows)");
    const m = await saved(page, "#bs-export", JSON.parse);
    const asked = await page.evaluate(() => pyCalls);
    check(asked.join() === "run", "Run algorithm asks Python for the study's one run", asked);
    const [m1, m2, m3] = m.doc.books;
    check(m.name === "shelf_books.json" && m.doc.books.length === 3 && m1.id === 1 && m1.text === "Title 240x35" && m1.confidence === 0.9 && m1.reader === "lines"
      && m3.view === "cover" && m2.corners.length === 4 && m.doc.W === W,
    "Download for the matcher saves each book's id, view, text, confidence, reader and corners", m);

    // req/shelves/summary: how many books, and each one's text, saved through the shell's Download Summary
    const csv = async () => { const [d] = await Promise.all([page.waitForEvent("download"), page.click("#summary-dl")]);
      // a cell is quoted when it holds a comma, a quote doubled inside it
      const cells = (r) => [...r.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map(([, c]) => (c.startsWith('"') ? c.slice(1, -1).replace(/""/g, '"') : c));
      return fs.readFileSync(await d.path(), "utf8").trim().split("\n").slice(1).map(cells); };
    const count = () => page.textContent("#bs-count");
    let summaryRows = await csv();
    check((await count()) === "3 books: 2 spines, 1 covers." && summaryRows[0][3] === "Books" && summaryRows[0][5] === "3" && summaryRows.length === 6
      && summaryRows[3][3] === "Book 1 (spine)" && summaryRows[3][5] === "Title 240x35", "Summary counts the books and the CSV lists each one's text", [await count(), summaryRows]);
    // req/shelves/summary: the study takes no area of interest (owner, 2026-11-29): Summary offers none, and counts every book
    check(await page.evaluate(() => !$("#mask-row").checkVisibility() && !$("#mask-add").checkVisibility()), "Summary offers no Define Area of Interest");

    // req/shelves/books/versions: the page runs the study's default finder, the text-guided one, and offers no other; how it
    // works, how well and how a book is scored are in the popup of the (?) beside Run algorithm
    const fold = await page.evaluate(() => ({ lists: document.querySelectorAll("#left select#algorithm, dialog select").length, inBox: !!$("#processing-box #algorithm-help"),
      bold: $("#algorithm-note strong")?.textContent || "", scoring: !$("#scoring-part").hidden && $("#scoring-note").textContent }));
    check(!fold.lists && fold.inBox && /^It shows precision of 0\.\d\d and recall of 0\.\d\d /.test(fold.bold), "no finder is offered to choose; the (?) says how the default one did", fold);
    check(/A book/.test(fold.scoring) && /title/.test(fold.scoring), "and after it how a book's box and its title are scored", fold.scoring);
    await page.context().close();

    // the edge-only finder, where the study's list marks it default, finds without the text finder
    page = await open("viewer", KEPT, {}, [], (ctx) => defaultIs(ctx, "shelves", "r5"));
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read") && $("#bs-list").children.length === 2);
    check((await books(page)).length === 2 && !(await page.evaluate(() => window.textRuns)) && / edge-only: 2 books found;/.test(await found()),
      "the edge-only finder runs without the text finder, and the status names it", [await page.evaluate(() => window.textRuns), await found()]);
    await page.context().close();

    // the text finder out of reach: the books are found without it, and Find says so
    await expecting(/text finder|status of 404|onnxruntime/, async () => {
      page = await open("viewer", KEPT, { textFinder: false });
      await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read"));
    });
    const without = await page.evaluate(() => $("#status").textContent);
    check((await books(page)).length === 3 && /without the text finder/.test(without), "with the text finder out of reach, Find books finds without it and says so", without);
    await page.context().close();

    // Unload Python after each run (req/shell/resources-dialog/unload-python): Python shut down once Find books has read
    // the titles; a book flipped while tagging is then read on the page's own engines with no Python, and the next run
    // starts it again
    const python = (page) => page.evaluate(() => [pyStarted, pyEnded].join());
    // the next run: Unload analysis, then Start (req/shell/processing/runner)
    const findBooks = async (page, n) => { await startAgain(page, "#run", { edit: false }); await page.waitForFunction((n) => $("#status").textContent.startsWith("Titles read") && pyEnded === n, n); };
    page = await open("viewer", { ...KEPT, "rauntruth-unload-python": "true" });
    check(await page.evaluate(() => $("#unload-python").checked), "the setting kept shows checked in the CPU tab");
    await page.waitForFunction(() => pyEnded === 1);
    check(await python(page) === "1,1" && (await books(page)).length === 3, "Find books ends with Python shut down, its books drawn", await python(page));
    await findBooks(page, 2);
    check(await python(page) === "2,2" && (await books(page)).length === 3, "the next Find books starts Python again, and shuts it down once done", await python(page));
    await page.context().close();
    page = await open("tagger", { ...KEPT, "rauntruth-unload-python": "true" });
    // Start's one run, shut down as it ends: edit mode opens in place, running nothing again (req/shell/analysis/modes)
    await page.waitForFunction(() => pyStarted === 1 && pyEnded === 1 && $("#busy").hidden);
    const turned = await page.evaluate(() => tess.reads), ranBefore = await python(page);
    await page.click('.bs-item [data-do="flip"]');
    check(await page.evaluate((n) => tess.reads > n && $("#status").textContent === "Book read again.", turned), "the book flipped is read again");
    check(await python(page) === ranBefore, "with Python shut down, a book flipped while tagging is read again, starting no Python", { ranBefore, after: await python(page) });
    await page.context().close();

    const valueOf = (page) => page.evaluate(() => $(".bs-item input")?.value);

    // a tagger taking books off the photo: Not a book and Delete this book leave nothing behind on it
    page = await open("tagger", KEPT);
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read"));
    check(await unsaved(page) === 0 && (await history(page)).join() === "Algorithm ran: 3 books,Image opened", "Find books and its first reading are one run in the log, no action yet", await history(page));
    await page.click('.bs-verdicts [data-do="wrong"]');
    check((await books(page)).length === 2 && (await rowsOf(page))[0] === "0/2 Books" && await valueOf(page) === "Title 240x35",
      "Not a book takes the box off the photo and out of the walk, and moves on", [await books(page), await rowsOf(page)]);
    await page.click('.bs-tools [data-do="back"]');
    check(await valueOf(page) === "Title 180x180", "Back no longer finds the book marked not a book", await valueOf(page));
    await page.mouse.click(...(await toScreenOf(page, 77, 200)), { button: "right" });
    await page.click('#point-menu .item:text-is("Delete this book")');
    check((await books(page)).length === 1 && (await rowsOf(page))[0] === "0/1 Books" && !(await page.$$eval("#overlay g.bs-book.wrong", (g) => g.length)),
      "Delete this book takes a found book off the photo too, nothing left faint", [await books(page), await rowsOf(page)]);
    check((await history(page)).slice(0, 2).join() === "Deleted 2 books,Algorithm ran: 3 books" && await unsaved(page) === 2,
      "Not a book and Delete this book are one GT action each, Edit History folding the two deletions", [await history(page), await unsaved(page)]);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Control+z");
    check((await books(page)).length === 2 && (await rowsOf(page))[0] === "0/2 Books", "Ctrl+Z brings back the book deleted last", [await books(page), await rowsOf(page)]);
    await page.click("#gt-undo");
    check((await books(page)).length === 3 && (await rowsOf(page))[0] === "0/3 Books" && await unsaved(page) === 0, "and Undo the one marked not a book", [await books(page), await rowsOf(page)]);
    await page.context().close();

    // req/shelves/truth/keys: the verdicts from the keyboard, the title's text box keeping its letters
    page = await open("tagger", KEPT);
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read"));
    const ENTER = { key: "Enter", code: "Enter" };
    // req/shell/image/keys: the legend lists the view's states alone, of which the study has none: only the shell's numbered views (req/shell/image/views-2d)
    await page.waitForFunction(() => document.activeElement === $(".bs-item input"));
    check(await legendRows(page) === "Model 1, Markings 2", "a book open, the legend lists only the shell's numbered views, each key on its button", await legendRows(page));
    const KEYS = [{ code: "Enter" }, { code: "ArrowLeft", altKey: true }, { code: "ArrowRight", altKey: true }, { code: "ArrowUp", ctrlKey: true }, { code: "Backspace", ctrlKey: true }];
    const heard = await studyTakes(page, KEYS);
    check(heard.listeners >= 1 && heard.took.length === 0, "the study takes no shortcut key itself: the shell is the only one wiring them", heard);
    const hints = await page.evaluate(() => Object.fromEntries(["right", "wrong", "flip", "back", "next"].map((k) => [k, $(`.bs-item [data-do="${k}"] kbd`)?.textContent])));
    check(hints.right === "Enter" && hints.wrong === "Ctrl+Backspace" && hints.flip === "Ctrl+↑" && hints.back === "Alt+←" && hints.next === "Alt+→",
      "each button shows its key", hints);
    const confirm = () => page.evaluate(() => { const p = $(".bs-item .bs-confirm"); return p && !p.hidden ? p.textContent : ""; });
    check(await press({ ...ENTER, isComposing: true }) === false && (await rowsOf(page))[0] === "0/3 Books" && await confirm() === "",
      "an Enter ending a word being composed approves nothing", await rowsOf(page));
    await page.keyboard.press("Enter");
    check((await rowsOf(page))[0] === "0/3 Books" && await valueOf(page) === "Title 260x40" && /^Left as read: Enter again if it is exactly right/.test(await confirm()),
      "Enter on a title left as the reader read it approves nothing yet, and says so", [await rowsOf(page), await confirm()]);
    await page.keyboard.press("Enter");
    check((await rowsOf(page))[0] === "1/3 Books" && await valueOf(page) === "Title 240x35" && await confirm() === "",
      "a second Enter approves it as read and moves on, as Right does", [await rowsOf(page), await valueOf(page)]);
    const sure = await page.$$eval("#bs-list li", (l) => Object.fromEntries(l.map((x) => [x.textContent, x.dataset.help])));
    check(sure["Title 260x40"] === "spine" && sure["Title 240x35"] === "spine, 90% sure", "annotating, a book not yet approved says how sure its reading is, an approved one does not", sure);
    // the next title is selected a frame after its book is drawn: typed before then, its first letters would be typed over
    await page.waitForFunction(() => { const t = $(".bs-item input"); return document.activeElement === t && t.selectionStart === 0 && t.selectionEnd === t.value.length; });
    check(await unsaved(page) === 1, "the verdict is one GT action", await history(page));
    await page.keyboard.type("Dune");
    check(await unsaved(page) === 1, "a title typed is no GT action a key: nothing is recorded while the field is typed in", await history(page));
    await page.keyboard.press("Enter");
    check((await rowsOf(page))[0] === "2/3 Books" && await valueOf(page) === "Title 180x180", "Enter on a title typed approves it at once", await rowsOf(page));
    check(await unsaved(page) === 2 && (await history(page)).slice(0, 2).join() === "Approved 2 books,Algorithm ran: 3 books",
      "Enter on a title typed is one GT action, the approval carrying the title: no title set apart from it", await history(page));
    await page.click("#eh-list .eh-fold");
    check((await history(page)).slice(0, 3).join() === "Approved 2 books,Approved a book: Dune,Approved a book", "and Edit History's row names the title it carried", await history(page));
    await page.click("#eh-list .eh-fold");
    await page.click("#gt-undo");
    await page.keyboard.press("Alt+ArrowLeft");
    check((await rowsOf(page))[0] === "1/3 Books" && await valueOf(page) === "Title 240x35" && await unsaved(page) === 1,
      "Undo takes the verdict and the title back together", [await rowsOf(page), await valueOf(page), await unsaved(page)]);
    await page.click("#gt-redo");
    await page.keyboard.press("Alt+ArrowRight");
    check((await rowsOf(page))[0] === "2/3 Books" && await unsaved(page) === 2, "and Redo brings both back", [await rowsOf(page), await unsaved(page)]);
    await page.keyboard.press("Alt+ArrowLeft");
    check(await valueOf(page) === "Dune", "Alt+← is Back", await valueOf(page));
    await page.fill(".bs-item input", "Dune II");
    check(await unsaved(page) === 2, "a title filled in is still no GT action", await history(page));
    await page.keyboard.press("Alt+ArrowRight");
    check(await unsaved(page) === 3 && (await history(page))[0] === "Set a title: Dune II", "going to another book commits the title: one GT action", await history(page));
    await page.keyboard.press("Alt+ArrowLeft");
    await page.fill(".bs-item input", "Dune III");
    await page.click('.bs-item [data-do="right"]');
    check(await unsaved(page) === 4 && (await history(page))[0] === "Approved a book: Dune III" && await valueOf(page) === "Title 180x180",
      "Right pressed on a title typed is one GT action too: the field left for the button sets no title apart from it", [await history(page), await valueOf(page)]);
    await page.keyboard.press("Alt+ArrowLeft");
    check(await valueOf(page) === "Dune III", "the title it carried is the book's", await valueOf(page));
    await page.fill(".bs-item input", "Dune IV");
    {
      const r = await page.$eval('.bs-item [data-do="right"]', (b) => { const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
      await page.mouse.move(...r); await page.mouse.down(); await page.mouse.move(r[0], r[1] + 200, { steps: 3 }); await page.mouse.up();
    }
    check(await unsaved(page) === 5 && (await history(page))[0] === "Set a title: Dune IV" && await valueOf(page) === "Dune IV",
      "Right pressed and let go off the button approves nothing: the title is committed as the field left is", [await history(page), await valueOf(page)]);
    await page.keyboard.down("Alt"); await page.keyboard.down("ArrowRight"); await page.keyboard.down("ArrowRight"); await page.keyboard.up("ArrowRight"); await page.keyboard.up("Alt");
    check(await valueOf(page) === "Title 180x180", "Alt+→ is Next, and held down it moves one book", await valueOf(page));
    const reads0 = await page.evaluate(() => tess.reads);
    await page.keyboard.press("Control+ArrowUp");
    check(await page.evaluate((n) => tess.reads > n && $("#status").textContent === "Book read again.", reads0), "the book flipped is read again");
    check(await page.evaluate((n) => tess.reads - n, reads0) === 1, "Ctrl+↑ is Flip");
    await page.evaluate(() => { $('.bs-item [data-do="wrong"]').disabled = true; });
    check(!(await press({ key: "Backspace", code: "Backspace", ctrlKey: true })) && (await books(page)).length === 3, "a key does nothing while its button is off");
    await page.evaluate(() => { $('.bs-item [data-do="wrong"]').disabled = false; });
    await page.keyboard.press("Control+Backspace");
    check((await books(page)).length === 2 && (await rowsOf(page))[0] === "2/2 Books", "Ctrl+Backspace is Not a book", [await books(page), await rowsOf(page)]);
    check(!(await press({ key: "a", code: "KeyA", ctrlKey: true })), "a key the task does not use is left to the page");
    await page.context().close();

    // req/shelves/truth/fields: a book's text set field by field
    page = await open("tagger", KEPT);
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read"));
    await page.waitForFunction(() => document.activeElement === $(".bs-item input"));
    const fieldsShown = () => page.$$eval(".bs-item input[data-field]", (l) => l.map((x) => `${x.dataset.field}=${x.value}`));
    const adds = () => page.$$eval(".bs-item .bs-add a", (l) => l.map((x) => x.textContent));
    const chips = () => page.$$eval(".bs-item .bs-chip", (l) => l.map((x) => x.textContent));
    const focusedField = () => page.evaluate(() => document.activeElement?.dataset?.field ?? null);
    const fHistory = (n = 1) => history(page).then((h) => h.slice(0, n).join());
    check((await fieldsShown()).join() === "title=Title 260x40,author=" && (await chips()).join() === "T,A"
      && (await adds()).join() === "+ Publisher,+ Volume,+ Library mark",
      "Title and Author are shown, each led by its letter, and the other fields wait behind small links", [await fieldsShown(), await chips(), await adds()]);
    await page.keyboard.press("Tab");
    check(await focusedField() === "author", "Tab moves from the title to the author", await focusedField());
    await page.keyboard.type("Herbert");
    await page.keyboard.press("Tab");
    check(await fHistory() === "Set an author: Herbert", "leaving a field commits it: one GT action", await history(page));
    await page.focus('.bs-item input[data-field="author"]');
    await page.keyboard.press("Alt+ArrowUp");
    await page.waitForFunction(() => document.activeElement?.dataset?.field === "title");
    check((await fieldsShown()).join() === "title=Herbert,author=Title 260x40" && await fHistory() === "Swapped the title and the author",
      "Alt+↑ swaps a field with the one above, the focus going with its text", [await fieldsShown(), await history(page)]);
    await page.click(".bs-item .bs-swap");
    check((await fieldsShown()).join() === "title=Title 260x40,author=Herbert", "⇅ swaps them back", await fieldsShown());
    // part of the title selected and sent down to the author
    await page.fill('.bs-item input[data-field="title"]', "Dune Frank");
    await page.evaluate(() => { const t = $('.bs-item input[data-field="title"]'); t.focus(); t.setSelectionRange(5, 10); });
    await page.keyboard.press("Alt+ArrowDown");
    await page.waitForFunction(() => document.activeElement?.dataset?.field === "author");
    check((await fieldsShown()).join() === "title=Dune,author=Frank Herbert", "Alt+↓ with text selected moves only that text to the field below", await fieldsShown());
    await page.click('.bs-item .bs-add a[data-open="volume"]');
    await page.waitForFunction(() => document.activeElement?.dataset?.field === "volume");
    check((await adds()).join() === "+ Publisher,+ Library mark", "+ Volume opens the volume's box, focused", await adds());
    await page.keyboard.type("IV");
    await page.keyboard.press("Enter");
    check((await rowsOf(page))[0] === "1/3 Books" && await fHistory() === "Approved a book: IV",
      "Enter approves the book, carrying the field typed and not yet committed: one GT action", await history(page));
    check(!(await fieldsShown()).some((f) => f.startsWith("volume")), "the next book has no volume, and shows none", await fieldsShown());
    await page.click('.bs-item .bs-add a[data-open="library"]');
    await page.keyboard.type("892.4 הר");
    await page.keyboard.press("Tab");
    await page.click('.bs-verdicts [data-do="right"]');
    check((await fieldsShown()).some((f) => f === "library="), "once a book on the photo has a library mark, every book shows its box open", await fieldsShown());
    check(await page.evaluate(() => $(".bs-item .bs-field input[data-field=title]").style.borderLeftColor || getComputedStyle($(".bs-item .bs-field input[data-field=title]")).borderLeftColor) === "rgb(41, 121, 255)",
      "each field's box carries its colour", null);
    await page.context().close();

  }
  if (half !== 1) {
      // a tagger: one book at a time, in the order the books stand, the missed ones added, then Submit
    page = await open("tagger", KEPT);
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read"));
    const rows = () => rowsOf(page);
    check((await rows()).join() === "0/3 Books" && await page.evaluate(() => !$("#summary-box").hidden && !$("#tasks-box").hidden),
      "Ground Truth Tasks has one task, Books, found and missed alike, and Summary shows beside it", await rows());
    check(await page.evaluate(() => !/finder found/.test($("#tasks-box").textContent)), "the tasks box carries no instructions of its own");
    check(await page.evaluate(() => !!document.querySelector(".bs-item") && !!document.querySelector("#gt-tasks > li.now")), "annotating, a book is open once the books are found (req/shell/ground-truth/tagging)");
    const value = () => page.evaluate(() => $(".bs-item input")?.value);
    const isSelected = () => { const t = $(".bs-item input"); return document.activeElement === t && t.selectionStart === 0 && t.selectionEnd === t.value.length && t.value.length > 0; };
    const selected = () => page.evaluate(isSelected);
    // a few frames' grace for the box to take focus, bounded so a miss fails at once rather than hanging
    const settledSelected = () => orMissed(page.waitForFunction(isSelected, null, { timeout: STEP }));
    const titleState = () => page.evaluate(() => [document.activeElement?.tagName, $(".bs-item input")?.selectionStart, $(".bs-item input")?.selectionEnd]);
    check(await value() === "Title 260x40" && await page.$$eval(".bs-item canvas", (c) => c[0].width) === 260,
      "the walk starts at the leftmost book, not the finder's first, upright with what the reader read", await value());
    await page.waitForFunction(() => document.activeElement === $(".bs-item input"));
    check(await selected(), "the open book's title is focused with all its text selected, ready to retype");
    check(await page.evaluate(() => !document.querySelector(".bs-item [data-view], .bs-item [data-lang], .bs-item [data-do='turn']")),
      "the task asks no spine or cover, no language and no quarter turn: Flip alone");
    // the stand-in worker's crops are flat grey: a picture with the photo's noise in it is drawn by the page itself
    check(await page.$eval(".bs-item canvas", (c) => { const d = testCopy(c).getImageData(0, 0, c.width, c.height).data; return new Set(Array.from(d.filter((_, i) => i % 4 === 0))).size > 10; }),
      "the book's picture is drawn by the page from the photo it shows, not by Python");
    // flipped upside down: drawn so, and read again at that turn alone, in both languages
    const reads = await page.evaluate(() => tess.reads);
    await page.click('.bs-item [data-do="flip"]');
    check(await page.evaluate((n) => tess.reads > n && $("#status").textContent === "Book read again.", reads), "the book flipped is read again");
    check(await page.evaluate((n) => tess.reads - n, reads) === 1 && await page.evaluate(() => tess.langs.every((l) => l === "heb+eng")),
      "Flip turns the book upside down and reads it again at that turn alone, in Hebrew and English", await page.evaluate(() => tess.langs));
    await page.fill(".bs-item input", "הארי פוטר");
    // nothing is blacked out of the photo: an approved book stays as the photo shows it, its text on its backing enough
    // (owner, 2026-11-29)
    const cut = () => page.$$eval("#overlay .done-mask, #overlay [clip-path]", (p) => p.length);
    await page.click('.bs-verdicts [data-do="right"]');
    check((await rows())[0] === "1/3 Books" && await value() === "Title 240x35", "a verdict moves on to the next book along the shelf", [await rows(), await value()]);
    check(await cut() === 0, "the approved book is not cut out of the photo while tagging", await cut());
    await page.click('.bs-tools [data-do="back"]');
    check((await rows())[0] === "1/3 Books" && await value() === "הארי פוטר" && await page.$eval('.bs-verdicts [data-do="right"]', (b) => b.getAttribute("aria-pressed")) === "true",
      "Back goes to the book left of this one, its verdict kept and shown", await rows());
    // the same verdict again changes nothing, so the page acts nothing: no action goes to the log to be refused there
    await page.click('.bs-verdicts [data-do="right"]');
    check((await rows())[0] === "1/3 Books" && await value() === "Title 240x35", "a verdict given again there moves on to the next book still open", await value());
    await page.click('.bs-verdicts [data-do="right"]');
    check((await rows())[0] === "2/3 Books" && await value() === "Title 180x180" && await cut() === 0, "the next verdict moves on along the shelf, and still nothing is cut out");
    // pressed as a hand presses it: what the press set off has run before the button comes up
    await page.hover('.bs-tools [data-do="next"]'); await page.mouse.down(); await idle(page); await page.mouse.up();
    check(await value() === "הארי פוטר", "Next goes to the next book along the shelves, round to the first", await value());
    check(!(await selected()), "an approved book's title is not selected for retyping");
    // the cover picked on the photo, and a book already approved picked there too
    const toScreen = (x, y) => page.evaluate(([x, y]) => { const r = $("#base").getBoundingClientRect(); return [r.left + x * st.zoom, r.top + y * st.zoom]; }, [x, y]);
    const viewOf = () => page.evaluate(() => [st.zoom, $("#scroller").scrollLeft, $("#scroller").scrollTop]);
    // the page's next n frames drawn, by when a smooth scroll begun has moved the view
    const frames = (n) => framesOf(page, n);
    // the view still for a frame, a smooth scroll that framed the last book over
    const settled = async () => {
      for (let at = null, n = 0; n < 300; n++) {
        const now = await viewOf();
        if (at && now[1] === at[1] && now[2] === at[2]) return;
        at = now; await framesOf(page);
      }
    };
    // zoomed in, the cover's left edge alone in view, at the view's right
    await settled();
    for (let i = 0; i < 4; i++) await page.click("#zoom-in");
    await page.evaluate(() => { const sc = $("#scroller"); sc.scrollLeft = 130 * st.zoom - sc.clientWidth + 40; sc.scrollTop = 190 * st.zoom - sc.clientHeight / 2; });
    await settled(); await frames(1);
    const viewBefore = await viewOf();
    await page.evaluate(() => { window.scrolls = 0; $("#scroller").addEventListener("scroll", () => window.scrolls++); });
    await page.mouse.click(...(await toScreen(125, 190)));
    check(await value() === "Title 180x180", "clicking a book on the photo opens it in the task", await value());
    await frames(3);
    check(await page.evaluate(() => window.scrolls) === 0, "a book clicked on the photo, partly in view, starts no scroll", await page.evaluate(() => window.scrolls));
    check(JSON.stringify(await viewOf()) === JSON.stringify(viewBefore), "a book clicked on the photo, partly in view, leaves the view where it was", [viewBefore, await viewOf()]);
    await page.waitForFunction(() => document.activeElement === $(".bs-item input"));
    check(await selected(), "a book picked on the photo, not yet approved, has its title selected to retype");
    for (let i = 0; i < 4; i++) await page.click("#zoom-out");
    await page.mouse.click(...(await toScreen(77, 200)));
    check(await value() === "Title 240x35", "a book already approved opens from the photo too", await value());
    await page.mouse.click(...(await toScreen(210, 190)));
    // the cover's top-left corner dragged 140 px to the left, past the photo's edge, the photo zoomed in so it could
    // pan: the picture follows while dragging, the book is straightened and read again with the photo never covered,
    // and the photo stays where it was (req/shell/image/minimap). The pointer stays inside the window, over the left
    // bar, on whole pixels: only Chromium's Playwright carries one past the window's edge, or between two pixels.
    for (let i = 0; i < 3; i++) await page.click("#zoom-in");
    await page.evaluate(() => { const sc = $("#scroller"); sc.scrollLeft = 50 * st.zoom; sc.scrollTop = 100 * st.zoom - sc.clientHeight / 2; });
    const scrolled = () => page.evaluate(() => [$("#scroller").scrollLeft, $("#scroller").scrollTop]);
    const before = await scrolled();
    const knob = await page.$$eval("#overlay .bs-corner", (cs) => { const r = cs[0].getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; });
    const zoom = await page.evaluate(() => st.zoom);
    // Escape in the middle of a corner's drag puts the corner back, the book read as it was (req/shell/drag/escape)
    {
      const corners = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll("#overlay .bs-corner")].map((c) => [c.getAttribute("cx"), c.getAttribute("cy")])));
      const kept = await corners(), read = await page.$eval(".bs-item input", (i) => i.value), logged = await history(page);
      await page.mouse.move(...knob); await page.mouse.down(); await page.mouse.move(Math.round(knob[0] - 60 * zoom), knob[1], { steps: 6 });
      const mid = await corners();
      await page.keyboard.press("Escape"); await page.mouse.move(Math.round(knob[0] - 80 * zoom), knob[1], { steps: 2 }); await page.mouse.up();
      check(mid !== kept && await corners() === kept && await page.$eval(".bs-item input", (i) => i.value) === read && (await history(page)).join() === logged.join(),
        "Escape mid-drag puts a corner back where it was, the book unchanged and no GT action made", { kept, mid, after: await corners() });
    }
    await page.evaluate(() => { window.covered = !$("#busy").hidden; new MutationObserver(() => { if (!$("#busy").hidden) covered = true; }).observe($("#busy"), { attributes: true }); });
    await page.mouse.move(...knob); await page.mouse.down(); await page.mouse.move(Math.round(knob[0] - 140 * zoom), knob[1], { steps: 6 });
    // the picture is painted in the frame after the corner moves
    await framesOf(page);
    const live = await page.$eval(".bs-item canvas", (c) => c.width);
    check(live === 250, "the book's picture follows the corner while it is dragged", live);
    // where a pointer on a whole pixel put the corner, within that pixel of 140 px left of where it was
    const dragged = await page.$$eval("#overlay .bs-corner", (cs) => cs.map((c) => [+c.getAttribute("cx"), +c.getAttribute("cy")]));
    check(Math.abs(dragged[0][0] + 20) < 0.3 && Math.abs(dragged[0][1] - 100) < 0.3 && dragged.slice(1).join() === "300,100,300,280,120,280", "the corner is where the pointer is, past the photo's left edge, the other three where they were", dragged);
    await page.mouse.up();
    const after = await scrolled();
    check(before[0] > 0 && after.join() === before.join(), "dragging a corner moves the corner alone, never the photo under it", { before, after });
    // the box as dropped, straightened to the means of its opposite sides
    check(await page.evaluate(() => $(".bs-item input")?.value === "Title 250x204"), "the box dropped is read again, straightened");
    check((await history(page)).slice(0, 2).join() === "Read a title again,Moved a book's corner",
      "a corner dropped is one GT action, and the reading that follows it is another, carrying its answer", await history(page));
    check(!(await page.evaluate(() => covered)), "a corner dragged on the photo re-straightens and re-reads the book, the photo never covered");
    // a row of Edit History hovered rings its book on the photo, in a colour the book's own outline and corners are not drawn in
    await page.hover("#eh-list li.go");
    await page.waitForFunction(() => !!document.querySelector('#overlay g[data-layer="ring"]')?.dataset.box);
    const ringed = await page.evaluate(() => { const g = document.querySelector('#overlay g[data-layer="ring"]'); return { box: g.dataset.box, colour: getComputedStyle(g.querySelector("ellipse")).stroke }; });
    check(ringed.box === [dragged[0][0], Math.min(dragged[0][1], 100), 300, 280].join() && ringed.colour === "rgb(255, 0, 255)", "a row's hover rings the book it is about, in the colour its settings name, round the corners as dragged", ringed);
    await page.mouse.move(5, 5);
    for (let i = 0; i < 3; i++) await page.click("#zoom-out");
    await page.click('.bs-verdicts [data-do="right"]');
    check((await rows())[0] === "3/3 Books" && await page.evaluate(() => $("#gt-submit").disabled && !!document.querySelector('[data-do="none"]')),
      "every book decided, the task asks for the missed ones before Submit", await rows());
    // right-click on the photo: a book added where no box is, sized as the books found, and one deleted from inside it
    // Edit History floats over the photo's right side, where the next clicks are: it is switched off
    await page.evaluate(() => { if ($("#history-btn").getAttribute("aria-pressed") === "true") $("#history-btn").click(); });
    // and painted gone: WebKit sends a click to what its last painted frame showed there
    await framesOf(page);
    await page.mouse.click(...(await toScreen(390, 250)), { button: "right" });
    check(await page.$$eval("#point-menu:not([hidden]) .item", (b) => b.map((x) => x.textContent).join()) === "Add a book here", "right-click off every book offers only Add a book");
    await page.click('#point-menu .item:text-is("Add a book here")');
    check(await page.evaluate(() => $(".bs-item input")?.value === "Title 240x40"), "the book added is read");
    check((await books(page)).length === 4 && (await rows())[0] === "3/4 Books", "Add a book here boxes a book at the click, sized as the books found, and reads it as one more book", await rows());
    check(await settledSelected(), "a book added here opens with its title focused and all its text selected, to retype", await titleState());
    await page.mouse.click(...(await toScreen(390, 250)), { button: "right" });
    await page.click('#point-menu .item:text-is("Delete this book")');
    check((await books(page)).length === 3 && (await rows())[0] === "3/3 Books", "Delete this book takes an added book away", await rows());
    const tagged = await page.evaluate(() => pyCalls);
    check(tagged.length && tagged.every((x) => x === "run"), "a book flipped, dragged or added is straightened and labelled in the page, asking Python for nothing but Find books' run", tagged);
    // a book can be added over a box already drawn: a box the finder drew over two books hides one of them
    await page.mouse.click(...(await toScreen(30, 150)), { button: "right" });
    check(await page.$$eval("#point-menu:not([hidden]) .item", (b) => b.map((x) => x.textContent).join()) === "Add a book here,Edit text,Swap title and author,Flip upside down,Delete this book", "right-click on a book offers Add a book too, with the book's own edits, Approve gone once it is right");
    await page.keyboard.press("Escape");
    await page.click('[data-do="draw"]');
    for (const [x, y] of [[330, 60], [380, 60], [380, 280], [330, 280]]) await page.mouse.click(...(await toScreen(x, y)));
    check(await page.evaluate(() => $(".bs-item input")?.value === "Title 220x50"), "the book drawn is read");
    check((await rows())[0] === "3/4 Books", "Draw a book takes four corners on the photo, and the book drawn is one more book to review", await rows());
    check(await settledSelected(), "a book drawn opens with its title focused and all its text selected, to retype", await titleState());
    await page.click('.bs-verdicts [data-do="right"]');
    await page.click('[data-do="none"]');
    check((await rows()).join() === "4/4 Books" && !(await page.evaluate(() => $("#gt-submit").disabled)), "None missed ends the task, and Submit opens", await rows());
    const gt = await saved(page, "#analysis-dl");
    const [b1, b2, b3, b4] = gt.doc.books;
    check(gt.name === "shelf_analysis.json" && !("format" in gt.doc) && canonical(gt.doc.image.size) === canonical([W, H]) && gt.doc.books.length === 4 && !("view" in b2) && b2.text === "הארי פוטר"
      // the second book, flipped: its corners from the one at its text's top left, the photo's top right; the added one's, read bottom to top, from its bottom left
      && gt.doc.books.every((b) => !("turn" in b)) && canonical(b2.corners) === canonical([[50, 20], [50, 280], [10, 280], [10, 20]])
      && b3.corners[0][0] === dragged[0][0] && Math.abs(b4.corners[1][0] - 330) < 1 && Math.abs(b4.corners[1][1] - 60) < 1 && Math.abs(b4.corners[0][1] - 280) < 1
      && gt.doc.books.every((b) => !("proposed" in b) && !("verdict" in b) && !("source" in b) && !("checked" in b)) && !("none_missed" in gt.doc),
    "Submit's file is the model alone: the photo's size and each book, its corners from the one at its text's top left (past the photo's edge where dragged there) and its text, no turn, and nothing the finder proposed or the tagger decided", gt.doc);
    check(gt.doc.books.map((b) => b.id).join() === "1,2,3,5",
      "each book carries its id and keeps its place: the finder's 1, 2, 3 in the order found, then the tagger's own, 4 taken by the book added and deleted again", gt.doc.books.map((b) => b.id));
    const logged = await readHistory(gt.doc.history), kinds = logged.map((a) => a.type);
    check(gt.doc.study === "shelves/2" && kinds[0] === "run" && kinds.includes("move-corners") && kinds.includes("flip") && kinds.includes("add") && kinds.includes("delete")
      && kinds.includes("read") && !kinds.includes("set-text-per-key"), "the file's history holds every GT action in order, from the run", kinds);
    // the run's own books, as the finder and the reader gave them: the first spine, read bottom to top, from its bottom left
    const ranBooks = logged[0].output.books;
    check(ranBooks.length === 3 && ranBooks.every((b) => !("turn" in b)) && canonical(ranBooks[0].corners) === canonical([[60, 280], [60, 40], [95, 40], [95, 280]]),
      "the run's books in the history say no turn: each one's corners are listed from the one at its text's top left", ranBooks.map((b) => b.corners));
    const approvals = logged.filter((a) => a.type === "approve").map((a) => a.id), none = logged.filter((a) => a.type === "checked");
    check(canonical([...new Set(approvals)].sort((p, q) => p - q)) === canonical([1, 2, 3, 5]) && none.length === 1 && none[0].kind === "missed" && canonical(none[0].box) === canonical([0, 0, W, H])
      && gt.doc.history.lines.some((l) => l[1] === "approve" && typeof l[2] === "number") && gt.doc.history.lines.some((l) => l[1] === "delete" && l.length === 3 && l[2] === 4)
      && gt.doc.history.lines.filter((l) => l[1] === "add").length === 2 && gt.doc.history.lines.filter((l) => l[1] === "add").every((l) => l[3].flat().every((v) => Math.round(v * 10) / 10 === v)),
    "Right and None missed are the history's alone: the shell's approve of each book's id and its check of the whole photo for a missed book, each action written by position, a book added with its corners to a tenth of a pixel",
    gt.doc.history.lines.filter((l) => typeof l[0] === "number" && l[1] !== "run" && l[1] !== "read"));
    const typedOnce = logged.filter((a) => (a.text ?? a.fields?.title)?.startsWith("הארי"));
    check(typedOnce.length === 1 && typedOnce[0].type === "approve", "the Hebrew title filled in and marked right is one GT action, whatever the keys it took", typedOnce);
    check(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("gt-draft|")).length) === 0, "the study keeps no draft of its own in the browser's storage: the log is the shell's");
    // the photo's draft keeps itself on the device; a page opened with it there, the photo opened: Continue brings every book
    // back, without finding again
    await idle(page);
    const drafts = await storedDrafts(page), { history: filed, study: _study, ...doc } = gt.doc;
    check(drafts.length === 1 && drafts[0].study === "shelves" && drafts[0].name === "shelf.png" && canonical(drafts[0].model) === canonical(doc)
      && canonical(await readHistory(drafts[0].log)) === canonical(logged),
      "the photo's draft is on the device by itself: the books and the log of the file Submit made", drafts.map((d) => [d.study, d.name, d.count]));
    await page.context().close();
    page = await open("tagger", KEPT, {}, drafts, null, { start: false });
    await until(page, () => !!$("#annotate-local")?.checkVisibility());
    check((await books(page)).length === 0, "and no book is shown before Continue: the algorithm has not run");
    await page.click("#annotate-local");
    await page.waitForFunction(() => $("#gt-tasks > li:not([data-task=edits]) .t")?.textContent.includes("4/4"));
    check((await rows()).join() === "4/4 Books" && (await books(page)).length === 4 && await page.evaluate(() => !$("#gt-submit").disabled) && (await page.evaluate(() => pyCalls)).length === 0,
      "Continue brings back every book, verdict and title, with no run", await rows());
    const back = await saved(page, "#analysis-dl");
    check(JSON.stringify(back.doc.books) === JSON.stringify(gt.doc.books) && (await readHistory(back.doc.history)).length === logged.length,
      "the file made from the loaded draft is the file made before, books and log", back.doc.books);
    await page.click("#user-menu summary"); await page.click("#manage-storage");
    check(await page.evaluate(() => $("#usage-dlg").open && !/Reading/.test($("#storage-list").textContent)), "Manage storage opens, its listing read");
    const kept = await page.$$eval('#storage-list .entry[data-kind="selections"]', (es) => es.map((e) => [e.querySelector(".name").textContent, e.querySelector(".what").textContent]));
    check(kept.length === 1 && kept[0][0] === "shelf.png" && /ground-truth draft/.test(kept[0][1]), "Manage storage lists the draft under its photo", kept);
    await page.keyboard.press("Escape");
    // another photo, of other bytes: a draft is its photo's by what the photo holds, not by its name
    await load(page, "other.png", noisePng(W, H, 2));
    check(await page.evaluate(() => st.fileName === "other.png" && !document.querySelector("#overlay g.bs-book")), "the other photo opens, no book on it");
    check(await page.evaluate(() => document.documentElement.dataset.gtLookup === "done"), "its drafts looked up");
    check(await page.evaluate(() => !$("#annotate-local").checkVisibility()), "another photo has no draft to continue");
    await page.context().close();

    // the file opened read-only (req/shell/ground-truth/view): the books a person approved are those its history says, the file
    // itself holding none of that
    page = await open("tagger", KEPT, {}, [], null, { start: false });
    const asFile = (name, text) => ({ name, mimeType: "application/json", buffer: Buffer.from(text) });
    const viewed = async () => { await page.waitForFunction(() => shellForTests.page.get("analysis") === "view"); await idle(page); return [(await books(page)).length, await page.textContent("#annotate-say")]; };
    await page.setInputFiles("#annotate-file-input", asFile("whole_analysis.json", gt.text));
    const whole = await viewed();
    check(whole[0] === 4 && /4 books, 4 with a title/.test(whole[1]) && (await edgeColours(page))[1] === "green",
      "a file shown read-only draws the books its history says were approved, and is final where that says every book was and none was missed", [whole, await edgeColours(page)]);
    await page.click("#annotate-clear");
    await page.waitForFunction(() => shellForTests.page.get("analysis") === "none");
    const less = JSON.parse(gt.text);
    less.history = less.history.filter((l) => !(l[1] === "approve" && l[2] === 5));
    await page.setInputFiles("#annotate-file-input", asFile("less_analysis.json", JSON.stringify(less)));
    const fewer = await viewed();
    check(less.history.length === JSON.parse(gt.text).history.length - 1 && fewer[0] === 3 && /3 books, 3 with a title/.test(fewer[1]) && (await edgeColours(page))[1] === "orange",
      "the same model with one approval less in its history shows one book less, and is not final", [fewer, await edgeColours(page)]);
    await page.context().close();

    // a book added before Find books has answered: the log starts from the photo alone, and Find books' answer is not used
    // (req/shell/ground-truth/run-first)
    page = await open("tagger", KEPT, {}, [], null, { hold: true });
    // the run held on purpose: the clicks end as soon as they are made
    await unsettled(page).mouse.click(...(await toScreenOf(page, 350, 150)), { button: "right" });
    await unsettled(page).click('#point-menu .item:text-is("Add a book here")');
    await page.waitForFunction(() => $(".bs-item input")?.value && $("#status").textContent === "Book read again.");
    check((await books(page)).length === 1 && (await rowsOf(page))[0] === "0/1 Books", "a book is added on a photo where no book was found yet", [await books(page), await rowsOf(page)]);
    check((await history(page)).join() === "Read a title again,Added a missed book,Ground truth from the image alone, before any run, no history,Image opened" && await unsaved(page) === 2,
      "the log starts from the photo alone, the book added and its reading the first GT actions", [await history(page), await unsaved(page)]);
    check(!/drafted/.test(await page.evaluate(() => $("#status").textContent)), "and nothing says books were drafted");
    await page.evaluate(() => releaseRuns());
    await page.waitForFunction(() => /^The algorithm's answer was not used/.test($("#status").textContent));
    check((await books(page)).length === 1 && (await history(page))[0] === "Read a title again" && !(await history(page)).some((h) => /^Algorithm ran/.test(h)),
      "Find books' answer then lands on nothing: the book added stays alone, and no run joins the history", [await books(page), await history(page)]);
    await page.context().close();
    // a photo with no book on it, none missed: its draft continued is found and read, as one with books is
    const last = logged.at(-1), emptied = [...logged, ...gt.doc.books.map((b) => ({ type: "delete", book: b.id, at: last.at, by: last.by }))];
    const bare = { ...drafts[0], model: { ...drafts[0].model, books: [] }, log: await writeHistory(emptied, { columns: COLUMNS }) };
    page = await open("tagger", KEPT, {}, [bare], null, { start: false });
    await until(page, () => !!$("#annotate-local")?.checkVisibility());
    await page.click("#annotate-local");
    await until(page, () => shellForTests.page.get("analysis") === "edit");
    await idle(page);
    const stepped = await page.evaluate(() => shellForTests.steps.filter((p) => p.key === "find" || p.key === "read").map((p) => p.done));
    check((await books(page)).length === 0 && stepped.join() === "true,true",
      "a draft of a photo with no book and none missed, continued, has Find books and Read titles done", [await books(page), stepped]);
    await page.context().close();

    // req/shelves/truth/corner-preview: a corner dragged shows the book as the drop would leave it, its outline following
    // and the Summary as it was; a reading that lands mid-drag waits for the drop, the drag going on as it was
    page = await open("tagger", KEPT);
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read") && !!$(".bs-item canvas"));
    await idle(page);
    // the whole photo in view, a book added at its right and read again, its reading held: the page is never idle
    // while it is, so each step after waits for what it draws
    for (let i = 0; i < 4; i++) await page.click("#zoom-out");
    await page.evaluate(() => { tess.hold = true; });
    await page.mouse.click(...(await toScreenOf(page, 350, 150)), { button: "right" });
    await unsettled(page).click('#point-menu .item:text-is("Add a book here")');
    await page.waitForFunction(() => tess.held.length > 0);
    await unsettled(page).click('.bs-item [data-do="next"]');
    await page.waitForFunction(() => /^Title /.test($(".bs-item input")?.value) && document.querySelectorAll("#overlay .bs-corner").length === 4);
    const handles = () => page.$$eval("#overlay .bs-corner", (cs) => cs.map((c) => [+c.getAttribute("cx"), +c.getAttribute("cy")]).join(" "));
    const outline = () => page.$eval("#overlay g.bs-book.current .over", (p) => p.getAttribute("points"));
    // the book added, listed last in the Summary
    const added = () => page.evaluate(() => [...document.querySelectorAll("#bs-list li")].at(-1)?.textContent);
    const [resting, shape] = [await handles(), await outline()];
    const grip = await page.$eval("#overlay .bs-corner", (c) => { const r = c.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; });
    await page.evaluate(() => { window.summed = 0; new MutationObserver((r) => { summed += r.length; }).observe($("#summary-box"), { subtree: true, childList: true, attributes: true, characterData: true }); });
    const held = unsettled(page);
    await held.mouse.move(...grip); await held.mouse.down(); await held.mouse.move(grip[0] - 30, grip[1] - 20, { steps: 4 });
    await framesOf(page);
    const [moving, moved] = [await handles(), await outline()];
    check(moving !== resting && moved !== shape && await page.evaluate(() => summed) === 0,
      "a corner dragged moves the book's handles and outline, the Summary as it was", { resting, moving, shape, moved, summed: await page.evaluate(() => summed) });
    // the stand-in answers at once, every read of the book's lines after: their answer is read into fields within the frame
    await page.evaluate(() => { tess.hold = false; tess.release(); });
    await framesOf(page, 5);
    check(await handles() === moving && await added() === "", "a reading that lands mid-drag waits, the drag going on as it was", [await handles(), await added()]);
    await held.mouse.up();
    await idle(page);
    const landed = await history(page);
    check(/^Title /.test(await added()) && /^Read (a title|\d titles) again$/.test(landed[0]) && landed[1] === "Moved a book's corner",
      "the reading held lands once the corner is dropped, after the move", [await added(), landed]);
    await page.context().close();

    // a draft kept before Edit History, under its own key: deleted as the page opens, nothing of it offered after Find books
    page = await open("tagger", KEPT);
    const key = await page.evaluate(() => "gt-draft|shelves|" + st.fileName + "|" + st.sha);
    await page.context().close();
    page = await open("tagger", { ...KEPT, [key]: JSON.stringify({ books: [{ corners: BOOKS[1].corners, verdict: "right" }], noneMissed: false, open: 0 }) });
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read"));
    await idle(page);
    check(await page.evaluate((k) => localStorage.getItem(k) === null && ![...document.querySelectorAll("button")].some((b) => /earlier edits/i.test(b.textContent)), key)
      && (await rowsOf(page))[0] === "0/3 Books", "the old draft is gone and nothing of it is offered or loaded", await rowsOf(page));
    await page.context().close();

    // req/shelves/books/text: each book's text drawn over it on the photo, in the model layer, on an opaque backing, along
    // a tall spine; in view mode and in edit mode alike, and key 2 held hides it with the outlines (req/shell/image/markings-key)
    page = await open("tagger", KEPT, {}, [], null, { edit: false });
    await page.waitForFunction(() => $("#status").textContent.startsWith("Titles read") && shellForTests.page.get("analysis") === "view" && $("#busy").hidden);
    const labels = (page) => page.$$eval('#overlay > g[data-kind="model"] g[data-layer="bs"] g.bs-label', (gs) => gs.map((g) => {
      const r = g.querySelector("rect"), s = r && getComputedStyle(r), t = g.querySelector("text");
      return { lines: [...g.querySelectorAll("text")].map((x) => x.textContent), angle: +(/rotate\((-?[\d.]+)/.exec(g.getAttribute("transform"))?.[1] ?? NaN),
        back: s?.fill, opaque: !!s && +s.fillOpacity === 1 && +s.opacity === 1, ink: t && getComputedStyle(t).fill,
        shown: getComputedStyle(g.closest("#overlay > g[data-kind]")).display !== "none" && getComputedStyle(g).display !== "none" };
    }));
    let drawnText = await labels(page);
    check(drawnText.length === 3 && drawnText.map((l) => l.lines[0]).join() === "Title 240x35,Title 260x40,Title 180x180" && drawnText.every((l) => l.shown && l.opaque && l.back && l.ink !== l.back),
      "in view mode each book's text is drawn over it, on an opaque backing, in the model layer", drawnText);
    check(drawnText.map((l) => l.angle).join() === "-90,-90,0", "a tall spine's text runs along it, as it was read; the cover's across it", drawnText.map((l) => l.angle));
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.down("Digit2");
    check((await labels(page)).every((l) => !l.shown), "key 2 held hides the text with the outlines, to show the photo", await labels(page));
    await page.keyboard.up("Digit2");
    check((await labels(page)).every((l) => l.shown), "and let go shows it again");
    // req/shelves/books/text-toggle: the Model menu's Book text hides the text and leaves each book's outline
    const outlined = () => page.$$eval('#overlay g[data-layer="bs"] g.bs-book polygon.over', (ps) => ps.length === 3 && ps.every((p) => getComputedStyle(p).display !== "none"));
    const bookText = async () => { await page.click("#model summary"); await page.locator("#model .pop label", { hasText: "Book text" }).locator("input").click(); await page.click("#model summary"); };
    await bookText();
    check((await labels(page)).every((l) => !l.shown) && await outlined(), "Book text off: each book's outline alone, no text over it", await labels(page));
    await bookText();
    check((await labels(page)).every((l) => l.shown), "and on again, the text is back");
    const editor = (page) => page.evaluate(() => { const f = document.querySelector(".bs-text-edit"); return f && !f.hidden ? [...f.querySelectorAll("input")].map((i) => [i.dataset.field, i.value]) : null; });
    // the first book found and the cover, in the photo's pixels: where they are on the screen is read at each click
    const r1 = [77, 200], r3 = [210, 190], at = (p) => toScreenOf(page, ...p);
    await page.mouse.click(...(await at(r1)), { button: "right" });
    check(await page.evaluate(() => $("#point-menu").hidden), "in view mode a right-click on a book offers none of its edits");
    await page.mouse.dblclick(...(await at(r3)));
    check(await editor(page) === null && await unsaved(page) === 0, "and a double-click opens no text to edit");
    // the mode changes in place (req/shell/analysis/modes): the study on show stays, its panels the same nodes, and Python is
    // asked nothing; the page is never held for a study coming in again
    const inPlace = () => page.evaluate(() => ({ calls: pyCalls.length, panel: document.querySelector("[data-study-panel]") === window.studyPanel, held: window.heldSeen,
      books: document.querySelectorAll('#overlay g[data-layer="bs"] g.bs-book').length, status: $("#status").textContent }));
    await page.evaluate(() => {
      window.studyPanel = document.querySelector("[data-study-panel]"); window.heldSeen = false;
      new MutationObserver(() => { if (document.documentElement.hasAttribute("data-held")) window.heldSeen = true; }).observe(document.documentElement, { attributes: true });
    });
    await page.click("#edit-mode");
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && !!$(".bs-item"));
    await idle(page);
    let still = await inPlace();
    check(still.calls === 1 && still.panel && !still.held && still.books === 3 && still.status.startsWith("Titles read"),
      "Enter Edit Mode changes the mode in place: no Python call, the study not mounted again, its books and what its run said kept", still);
    await page.evaluate(() => { if ($("#history-btn").getAttribute("aria-pressed") === "true") $("#history-btn").click(); });
    await framesOf(page);
    drawnText = await labels(page);
    check(drawnText.length === 3 && drawnText.every((l) => l.shown), "in edit mode the text is drawn too", drawnText);
    // req/shelves/truth/menu: a book's edits from the right-click menu, each its GT action, one row of Edit History
    const menuItems = () => page.$$eval("#point-menu:not([hidden]) .item", (b) => b.map((x) => x.textContent).join());
    const choose = async (p, label) => { await page.mouse.click(...(await at(p)), { button: "right" }); await page.click(`#point-menu .item:text-is("${label}")`); };
    const latest = async () => { await page.evaluate(() => { if ($("#history-btn").getAttribute("aria-pressed") !== "true") $("#history-btn").click(); }); const h = await history(page);
      await page.evaluate(() => $("#history-btn").click()); await framesOf(page); return h[0]; };
    await page.mouse.click(...(await at(r1)), { button: "right" });
    check(await menuItems() === "Add a book here,Edit text,Approve this book,Swap title and author,Flip upside down,Delete this book", "in edit mode a right-click on a book offers its edits", await menuItems());
    await page.keyboard.press("Escape");
    await choose(r1, "Approve this book");
    check(await unsaved(page) === 1 && await latest() === "Approved a book" && (await books(page))[0].includes("done"), "Approve this book approves it: one GT action", [await unsaved(page), await history(page), await books(page)]);
    await page.mouse.click(...(await at(r1)), { button: "right" });
    check(!/Approve/.test(await menuItems()), "a book approved is offered no Approve again", await menuItems());
    await page.keyboard.press("Escape");
    await choose(r1, "Swap title and author");
    check(await unsaved(page) === 2 && /^Swapped/.test(await latest()) && (await labels(page))[0].lines[0] === "Title 240x35", "Swap title and author swaps them: one GT action", await unsaved(page));
    await choose(r3, "Edit text");
    check(JSON.stringify((await editor(page))?.[0]) === JSON.stringify(["title", "Title 180x180"]) && await page.evaluate(() => document.activeElement?.closest(".bs-text-edit") !== null),
      "Edit text opens the book's text in place on the photo, its title focused", await editor(page));
    const placed = await page.evaluate(() => { const r = document.querySelector(".bs-text-edit").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    const corner = await toScreenOf(page, 120, 100), far = await toScreenOf(page, 300, 280);
    check(placed[0] > corner[0] && placed[0] < far[0] && placed[1] > corner[1] && placed[1] < far[1], "over the book", { placed, corner, far });
    await page.fill(".bs-text-edit input", "Dune");
    await page.keyboard.press("Enter");
    check(await editor(page) === null && await unsaved(page) === 3 && /Dune$/.test(await latest()) && (await labels(page))[2].lines[0] === "Dune",
      "Enter commits it, the same set-fields GT action the task makes, and the photo shows it", [await unsaved(page), await labels(page)]);
    // what is selected on the photo is the task's book (req/shell/ground-truth/selection): a click opens the first, a double-click the cover
    const opened = () => page.evaluate(() => ({ item: shellForTests.tasks.current()?.item ?? null,
      current: [...document.querySelectorAll('#overlay g[data-layer="bs"] g.bs-book')].map((g, k) => (g.classList.contains("current") ? k : -1)).filter((k) => k >= 0) }));
    await page.mouse.click(...(await at(r1)));
    const first = await opened();
    check(first.item != null && first.current.join() === "0", "a book clicked on the photo is the task's, the one drawn current", first);
    await page.mouse.dblclick(...(await at(r3)));
    check(JSON.stringify((await editor(page))?.[0]) === JSON.stringify(["title", "Dune"]), "a double-click on a book opens its text the same way", await editor(page));
    const cover = await opened();
    check(cover.item != null && cover.item !== first.item && cover.current.join() === "2", "and opens the book in the task, as a click does", cover);
    await page.keyboard.type(" Messiah");
    await page.keyboard.press("Escape");
    check(await editor(page) === null && await unsaved(page) === 3 && (await labels(page))[2].lines[0] === "Dune", "Escape closes it, recording nothing", await unsaved(page));
    await choose(r3, "Flip upside down");
    await choose(r3, "Delete this book");
    await idle(page);
    check(await unsaved(page) >= 5 && (await labels(page)).length === 2, "Flip and Delete are there as before, the text going with the book", await labels(page));
    await page.click("#edit-mode");
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating") && shellForTests.page.get("analysis") === "view");
    await idle(page);
    still = await inPlace();
    check(still.calls === 1 && still.panel && !still.held && still.books === 2 && await unsaved(page) === 0 && (await storedDrafts(page)).length === 1,
      "Back to View Mode changes it in place too, the edits kept as the device's draft and on view", still);
    await page.context().close();
  }
} catch (e) { failed = true; console.error(e); }
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
