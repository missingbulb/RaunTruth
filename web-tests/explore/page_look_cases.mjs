// What page_look.mjs reads of a page it is handed, on pages drawn here for each case: a link wrapped over two lines is
// one a person can press, and of two modal dialogs the one opened last is the one in scope. Exits 1 on a failure.
//   node web-tests/explore/page_look_cases.mjs
import { pw, launch, check } from "../harness.mjs";
import { look } from "./page_look.mjs";

const browser = await launch(pw), page = await browser.newPage({ viewport: { width: 400, height: 300 } });
// (the link longer than its paragraph is wide, in whatever font the engine draws it, so it wraps on each)
await page.setContent(`<p style="width: 240px; font: 16px/40px sans-serif">Help others by <a href="https://example.org/">starring it on the site every single day</a>.</p>`);
const link = (await look(page)).controls.find((c) => c.tag === "a");
check(link?.reachable === true && (await page.evaluate(() => document.querySelector("a").getClientRects().length)) === 2,
  "a link wrapped over two lines is one a person can press", link);

// the one opened last stands first in the page, as the Prepare for Offline box before Resources and Offline
await page.setContent(`<dialog id="over" style="width: 120px; height: 80px"><button>Over</button></dialog>
  <dialog id="under" style="width: 300px; height: 200px"><button>Under</button></dialog>`);
await page.evaluate(() => { document.querySelector("#under").showModal(); document.querySelector("#over").showModal(); });
const now = await look(page);
check(now.modal === "#over" && now.controls.find((c) => c.text === "Over")?.inScope && !now.controls.find((c) => c.text === "Under")?.inScope,
  "of two modal dialogs, the one opened last, later in the page or not, is the one whose controls can be used", now.modal);

// what a person sees is read: a dialog's words changed, and not those scrolled out of view, under a dialog, or in the status bar
await page.setContent(`<p id="under-it">Under</p><footer id="statusbar">12 MB</footer><dialog id="box" style="width: 200px; height: 90px; overflow: auto"><p id="says">Tip #1</p><p style="margin-top: 300px" id="below">Below</p></dialog>`);
await page.evaluate(() => document.querySelector("#box").showModal());
const reads = async (sel, words) => { const was = (await look(page)).seen; await page.evaluate(([s, t]) => { document.querySelector(s).textContent = t; }, [sel, words]); return (await look(page)).seen !== was; };
check(await reads("#says", "Tip #2"), "the words of a dialog changed are a change a person sees");
check(!(await reads("#below", "Below still")), "words scrolled out of view are not");
check(!(await reads("#statusbar", "13 MB")), "nor are the status bar's figures");

// what is no control yet says more under the pointer is told, once for a control's own help and never for what is hidden
await page.setContent(`<p><span id="word" data-help="How it is counted">Count</span> <button data-help="Runs it"><b data-help="x">Run</b></button> <i id="gone" data-help="Unseen" hidden>i</i></p>`);
const { helped } = await look(page);
check(JSON.stringify(helped) === JSON.stringify([{ key: "#word", text: "Count" }]), "words with hover help, no control of their own, are told of", helped);

// a control beside an error that still stands is one already answered, another box's is not
await page.setContent(`<form><button id="refused">Add</button><p class="err">A tag is words</p></form><form><button id="silent">Go</button><p class="err"></p></form>`);
const beside = (await look(page)).controls;
check(beside.find((c) => c.key === "#refused").error === "A tag is words" && !beside.find((c) => c.key === "#silent").error, "an error on show is read with the controls of its own box", beside.map((c) => c.error));

// what the page knows that decides whether an element shows, on a page that knows none of it and one that does
check(Object.values((await look(page)).facts).every((v) => v === false), "a page with no study open knows no tags, gesture, memory unread, damaged area, tiles or common model to lock", (await look(page)).facts);
await page.setContent(`<p id="image-hint"><span id="image-hint-text">Click the book's four corners</span></p><span id="areas-damaged-count">(1)</span><a id="open-setup">Manage</a><button id="annotate-load-common">Common Model</button>`);
await page.evaluate(() => { window.st = { heap: null }; window.shellForTests = { tasks: { areas: { count: () => 9 } }, page: { get: (k) => (k === "tags" ? { tags: ["damaged"] } : null) } }; });
check(Object.values((await look(page)).facts).every((v) => v === true), "one with a tagged image, a gesture under way, Python unread, a damaged area, tiles and a common model to lock knows each", (await look(page)).facts);
await browser.close();
