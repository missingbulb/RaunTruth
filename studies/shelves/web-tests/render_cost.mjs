// The Bookshelf Reader's render-cost scenarios (req/checks/render-cost), for web-tests/render_cost_driver.mjs and
// web-tests/model_edit_bench.mjs: its page opened on a photo whose finder finds 60 books, or `times` that, tagging under
// way, and what a tagger does there, each scenario on a book of the first 60, so the page does the same at every size.
import { serveSite } from "../../../web-tests/site_server.mjs";
import { world } from "../../../web-tests/world.mjs";
import { image } from "../../../web-tests/images.mjs";
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { frames } from "../../../web-tests/page_frames.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { centreOf, screenOf, drag, presses, tap, truthActionsOf, REST } from "../../../web-tests/page_counts.mjs";
import { unsettled } from "../../../web-tests/page_acts.mjs";
import { realWorldClock } from "../../../web-tests/fakes/real_world_clock.mjs";
import { prepare } from "./reader_stand_in.mjs";

export const id = "shelves";
const actions = await truthActionsOf(id);
// the photo: 1200 × 900 pixels; the first 60 books spines of 14 × 44 pixels, ten a row in six rows, on a block of
// 200 × 300 pixels, and each further 60 on the next block, six blocks a row
const W = 1200, H = 900;
export const items = (times) => 60 * times;
const value = (x, y) => ((x >> 3) + (y >> 3)) % 2 ? 90 : 110;

// each title as long as "Book 1" and wider in any font than the page's layout takes its letters to be, so every
// machine presses it to fit (req/shelves/books/text) and counts the same
export function booksOf(times) {
  const books = [];
  for (let t = 0; t < times; t++) {
    const [bx, by] = [(t % 6) * 200, Math.floor(t / 6) * 300];
    for (let k = 0; k < 60; k++) {
      const [x, y] = [bx + 3 + (k % 10) * 20, by + 3 + Math.floor(k / 10) * 50];
      books.push({ corners: [[x, y], [x + 14, y], [x + 14, y + 44], [x, y + 44]], view: "spine", title: `MWMW ${books.length + 1}`, confidence: 0.9, turn: 1 });
    }
  }
  return books;
}

export function sized(times) {
  const png = image.greyPng("shelf.png", { width: W, height: H, value });
  return { image: png, model: actions.start({ image: png.name, W, H, reader: "lines", books: booksOf(times).map(({ title, ...b }) => ({ ...b, text: title })) }) };
}

// one action of each type the study's run takes, on the first book
export const actionsOf = (model) => {
  const b = model.books[0], moved = b.corners.map(([x, y], i) => (i ? [x, y] : [x + 2, y + 1]));
  return [
    { type: "approve", book: b.id }, { type: "unapprove", book: b.id }, { type: "move-corners", book: b.id, corners: moved },
    { type: "flip", book: b.id }, { type: "set-text", book: b.id, text: "Another title" }, { type: "set-fields", book: b.id, fields: { title: "A title", author: "Someone" } },
    { type: "add", book: actions.nextAdded(model), corners: [[1190, 880], [1198, 880], [1198, 898], [1190, 898]] }, { type: "delete", book: b.id },
    { type: "checked", kind: "missed", box: [0, 0, W, H] },
  ];
};

// the study's Python as the bridge runs it: its one run answers the books, read
const worker = (books) => `
const BOOKS = ${JSON.stringify(books)};
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "study") postMessage({ type: "ready", info: {} });
  else if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run")
    postMessage({ type: "result", action: "run", meta: { books: BOOKS, reader: "lines" }, bytes: null, echo: m.echo });
};`;

export async function open(browser, times, [studies]) {
  const { origin, server } = await serveSite({ "/web/worker.js": worker(booksOf(times)), "/web/vendor/wheels.json": "[]", "/web/studies.json": { file: studies } });
  const w = world(browser, origin), tagger = w.tagger(id);
  const device = w.device().signedInAs(tagger).countsDrawing();
  // the readers a book read again asks for, the page's own Tesseract and text finder, stood in for
  await prepare(await device.context());
  const page = await device.opens(id);
  await openFromDrive(page, image.greyPng("shelf.png", { width: W, height: H, value }), { in: w.studyFolder(id).study().folders[0] });
  await page.waitForFunction(() => $("#run")?.disabled === false || !!$("#annotate-scratch")?.checkVisibility());
  await fromScratch(page, "#run");
  await page.waitForFunction((n) => document.querySelectorAll('#overlay g[data-layer="bs"] g.bs-book').length === n && !!document.querySelector("g.bs-book.current"), items(times));
  await idle(page);
  return { page, close: () => server.close() };
}

export const regions = { layer: "#overlay", tasks: "#tasks-box", summary: "#summary-box", menu: "#point-menu" };

// a book's middle on the screen, of the first 60
const bookAt = (page, n) => { const [[x0, y0], , [x1, y1]] = booksOf(1)[n - 1].corners; return screenOf(page, (x0 + x1) / 2, (y0 + y1) / 2); };
const undo = async (page, n = 1) => { const at = await centreOf(page, "#gt-undo"); for (let k = 0; k < n; k++) { await tap(page, at); await idle(page); } };
const current = (page) => page.evaluate(() => [...document.querySelectorAll('#overlay g[data-layer="bs"] g.bs-book')].indexOf(document.querySelector("g.bs-book.current")));
// the first book open: where every scenario starts, walked back to with Back, as the view frames the book open and the
// first may be out of it
async function home(page) {
  for (let k = 0; k < 40 && await current(page) > 0; k++) await presses(page, "Alt+ArrowLeft");
  if (await current(page) !== 0) throw new Error(`the walk does not come back to the first book: it is on ${await current(page)}`);
}
const round = async (page, at) => { await tap(page, at); await idle(page); await undo(page); await home(page); };
// the open book's verdict Right, on its card
const right = (page) => centreOf(page, '.bs-item [data-do="right"]');
// the open book's top-left corner, its handle on the photo
const corner = (page) => { const [x, y] = booksOf(1)[0].corners[0]; return screenOf(page, x, y); };

// the open book's corner dragged and dropped, and the reading the drop sets off answered once the draft's quiet spell
// has passed, as the page's reader, loaded for its first reading, answers: held, the spell passed, then let go
async function dragRead(page, [x, y], phase) {
  await page.evaluate(() => { (globalThis.tess ??= {}).hold = true; });
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= 60; k++) await page.mouse.move(x + (6 * k) / 60, y + (4 * k) / 60);
  await phase("moving");
  await unsettled(page).mouse.up();
  await page.waitForFunction(() => globalThis.tess?.held?.length > 0);
  await realWorldClock(page).past();
  await page.evaluate(() => { tess.hold = false; tess.release(); });
  await page.mouse.move(...REST);
}

export const scenarios = [
  // the open book approved, the walk moving on
  { name: "verdict", before: async (page) => { await home(page); return right(page); }, act: (page, at) => tap(page, at), after: (page) => undo(page) },
  { name: "undo", before: async (page) => { await home(page); await tap(page, await right(page)); await idle(page); return centreOf(page, "#gt-undo"); }, act: (page, at) => tap(page, at) },
  // another book picked on the photo, which opens its card
  { name: "select", before: async (page) => { await home(page); return bookAt(page, 2); }, act: (page, at) => tap(page, at) },
  // the open book's corner dragged, its card open
  { name: "drag", last: "drop", before: async (page) => { await home(page); return corner(page); }, act: dragRead,
    // the move and the reading it set off
    after: (page) => undo(page, 2) },
  { name: "sweep", before: async (page) => { await home(page); return right(page); },
    act: async (page, at) => { for (let k = 0; k < 20; k++) { await tap(page, at); await idle(page); } }, after: (page) => undo(page, 20) },
  // on to the next book
  { name: "next", before: home, act: (page) => page.keyboard.press("Alt+ArrowRight") },
  { name: "zoom", before: async (page) => { await home(page); return [await centreOf(page, "#zoom-in"), await centreOf(page, "#zoom-out")]; },
    act: (page, [zoomIn]) => tap(page, zoomIn), after: async (page, [, zoomOut]) => { await tap(page, zoomOut); await idle(page); } },
  // a drag from between the first two rows of books, where no book is at any size
  { name: "pan", before: async (page) => { await home(page); return screenOf(page, 10, 50); }, act: (page, at) => drag(page, at, [-60, -40]),
    after: async (page, at) => { await drag(page, [at[0] - 60, at[1] - 40], [60, 40]); await idle(page); } },
  { name: "idle", before: home, act: (page) => frames(page, 10) },
  // one round before the five counted: the page holds 65 nodes and 16 listeners more after a verdict and its undo
  // than after a zoom, once, which a count from a zoom would take for left behind
  { name: "leak", before: async (page) => { await home(page); const at = await right(page); await round(page, at); return at; },
    act: async (page, at) => { for (let k = 0; k < 5; k++) await round(page, at); } },
];
