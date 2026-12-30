// Drives the Open Image dialog (web/) in headless Chromium against the Drive fake, TestStudy indexing
// N images, with a stand-in driveThumbs set whose thumbnail for row k is k + 1 pixels wide,
// so a thumbnail in the wrong row shows. Checks req/shell/drive/dialog: thumbnails are fetched for the rows in view and the next
// 10, each landing in its own row whatever order they arrive in; a fast scroll skips the rows passed over; closing stops the fetches and reopening shows those already fetched at once
// and fetches what the rows in view still lack.
// How it works: the study's thumbnails are answered by a route on the device's context that counts each request and holds
// its answer until the test lets that row's go, so answers come in the order the test sets; an init script wraps the
// page's fetch to count thumbnails asked before any reaches the route, and a mutation observer keeps each status message.
// The order of answers and the counts are what the checks compare; no fake of the world holds a study's own files.
// Optional SHOTS: a directory for a screenshot. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_thumbs_driver.mjs [SHOTS]
import path from "node:path";

import { testWorld, pressDrive, frames as framesOf, check, image, orMissed, unsettled, shot } from "./world.mjs";
import { untilHeard } from "./page_until.mjs";
import { folderImages } from "./folder_index.mjs";
import { STEP } from "./deadlines.mjs";

const [shots] = process.argv.slice(2);
const N = 60, AHEAD = 10;
// a grey PNG w pixels wide
const png = (w) => image.greyPng("thumb.png", { width: w, height: 4, value: 128 }).bytes;
// the images TestStudy's folder holds, each its Drive record, filled once the folder holds them
const IMAGES = [];

const w = await testWorld({ serves: { "/studies/teststudy/thumbs/index.json": () => JSON.stringify(IMAGES.map((f) => f.id)) } }), { origin } = w;
// TestStudy with ready-made thumbnails, opening the TIFFs its folder holds
w.studies.edit("teststudy", (m) => ({ ...m, driveThumbs: "thumbs/", files: { ...m.files, accept: ".tif,.tiff" } }));
// TestStudy's own folder, which its dialog lists, and a device remembering its link
const teststudy = w.studyFolder("teststudy");
const device = w.visitorWithLink(teststudy), ctx = await device.context();
// the Drive fake's folder: N images whose bytes are never read here, in the study's index, and one listed last that no ready-made
// thumbnail was made of
for (let k = 0; k < N; k++) IMAGES.push(teststudy.holds(image.bytes(`img ${String(k).padStart(2, "0")}.tif`, 1000), { createdTime: "2026-10-01T10:00:00Z" }));
const stranger = teststudy.holds(image.bytes("not ready-made.tif", 1000), { createdTime: "2026-10-01T10:00:00Z" });
teststudy.indexes(folderImages(w.driveFiles(), teststudy.id, "TestStudy"));
// each thumbnail's request, in order, each one answered, in order, and how many are still unanswered (answered or
// aborted by the page leaves them)
const asked = [], answered = [];
let inflight = 0;
// while held, no thumbnail is answered, so the answers are slower than whatever the test does meanwhile: gates holds
// each held answer's release by its row, and letGo(rows) lets those rows' answers go, every one held by default
let holdingAll = false;
const gates = new Map();
const hold = () => { holdingAll = true; };
const letGo = (rows = [...gates.keys()]) => {
  if (rows.length === gates.size) holdingAll = false;
  for (const k of rows) { gates.get(k)?.(); gates.delete(k); }
};
// resolves at the next request or answer
let moved, next = new Promise((ok) => { moved = ok; });
const note = () => { moved(); next = new Promise((ok) => { moved = ok; }); };
// a bound on waiting for the stand-in, so a page that never asks fails its check rather than hanging
const atMost = (ms) => new Promise((ok) => setTimeout(ok, ms)); // bounds a hang: a page that never asks fails its check
await ctx.route(`${origin}/studies/teststudy/thumbs/*.jpg`, async (route) => {
  const id = path.basename(new URL(route.request().url()).pathname, ".jpg"), k = IMAGES.findIndex((f) => f.id === id);
  asked.push(k); inflight++;
  const gate = holdingAll && new Promise((ok) => gates.set(k, ok));
  note();
  if (gate) await gate;
  try { await route.fulfill({ status: 200, contentType: "image/png", body: png(k + 1) }); answered.push(k); } catch { /* aborted by the page */ }
  inflight--; note();
});
// the thumbnails the page has asked for, counted as it asks, before any request reaches the stand-in
await ctx.addInitScript(() => {
  window.thumbsAsked = 0;
  const fetchNow = window.fetch;
  window.fetch = function (u, ...rest) { if (/\/thumbs\/[^/]+\.jpg$/.test(String(u?.url ?? u))) window.thumbsAsked++; return fetchNow.call(this, u, ...rest); };
});
const page = await device.opens("teststudy", { until: "title" });

// the image rows in view, by row number, and the window the page should fetch for them
const inView = () => page.evaluate(() => {
  const box = $("#remote-list").getBoundingClientRect();
  return [...document.querySelectorAll("#remote-list .item:not(.folder)")].flatMap((b, k) => {
    const r = b.getBoundingClientRect();
    return r.bottom > box.top && r.top < box.bottom ? [k] : [];
  });
});
const span = (rows) => { const out = []; for (let k = rows[0]; k <= Math.min(N - 1, rows[rows.length - 1] + AHEAD); k++) out.push(k); return out; };
// the width of the picture each image row shows, null where it shows none
const shown = () => page.evaluate(() => [...document.querySelectorAll("#remote-list .item:not(.folder) .pic")].map((p) => p.querySelector("img")?.naturalWidth || null));
// waits until every row in view and the next AHEAD has its picture or has been asked for, every request is answered, and the page says
// its thumbnails are in (the status bar's "Thumbnails n of m" gone); 10 s at most, the checks after it saying what is missing
const quiet = async () => {
  let want, pics;
  const done = await untilHeard(async () => {
    want = span(await inView()); pics = await shown();
    if (!want.every((k) => asked.includes(k) || pics[k]) || inflight) return false;
    await orMissed(page.waitForFunction(() => !/^Thumbnails /.test($("#status").textContent), null, { timeout: STEP }));
    await framesOf(page);
    const now = await shown();
    return !inflight && span(await inView()).every((k) => asked.includes(k) || now[k]);
  // woken by a request or an answer, or a frame drawn: a picture decoded makes neither of the first two
  }, () => Promise.race([next, framesOf(page)]), { timeout: STEP });
  if (!done) console.log("quiet: gave up after 10 s", JSON.stringify({ want, pics: want.map((k) => pics[k]), asked: sorted(asked), inflight, status: await page.textContent("#status") }));
};
// the page's handlers for what was just done have all run
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const sorted = (a) => [...new Set(a)].sort((x, y) => x - y);
const open = async () => {
  // this opening's listing: opened again, the dialog still holds the last one's rows, and empties them before it lists
  await page.evaluate((n) => {
    const list = $("#remote-list"), rows = () => list.querySelectorAll(".item").length;
    let emptied = !rows();
    window.listed = false;
    new MutationObserver((changes, seen) => {
      emptied ||= changes.some((c) => c.removedNodes.length);
      if (emptied && rows() === n) { seen.disconnect(); window.listed = true; }
    }).observe(list, { childList: true, subtree: true });
  }, N + 1);
  // the thumbnails held, the page is left working: the click does not wait for it
  await pressDrive(unsettled(page));
  await orMissed(page.waitForFunction(() => window.listed, null, { timeout: STEP }));
  check(await page.evaluate((n) => document.querySelectorAll("#remote-list .item:not(.folder)").length === n, N + 1), "the dialog lists every image");
};

try {
  // answers arrive in reverse order of asking: the later rows' first
  hold();
  // the status bar's message, each time it changes
  await page.evaluate(() => {
    window.said = []; window.saidBefore = $("#status").textContent;
    new MutationObserver(() => said.push($("#status").textContent)).observe($("#status"), { childList: true, characterData: true, subtree: true });
  });
  await open();
  // every request the page has made held at the stand-in: it asks a few at a time, and while they are held asks no more
  await untilHeard(async () => gates.size > 0 && gates.size === await page.evaluate(() => window.thumbsAsked), () => next);
  for (const k of [...gates.keys()].sort((x, y) => y - x)) {
    // that row's own answer: the page asks the next row in the slot it frees, so how many are on their way may not fall
    const had = answered.length;
    letGo([k]);
    await untilHeard(() => answered.slice(had).includes(k), () => next);
  }
  letGo();
  await quiet();
  const told = await page.evaluate(() => ({ said, before: saidBefore, now: $("#status").textContent, own: !!document.querySelector("#sb-thumbs") }));
  check(told.said.some((t) => /^Thumbnails \d+ of \d+ · /.test(t)) && !told.own, `while thumbnails load, the status message says how many: ${JSON.stringify(told.said)}`);
  // what the page last said besides them, which may have moved on while they loaded
  const lastSaid = told.said.filter((t) => !t.startsWith("Thumbnails ")).at(-1) ?? told.before;
  check(told.now === lastSaid, `and once they are in it says again what the page last said: ${told.now} (last said ${lastSaid})`);
  const first = span(await inView());
  check(same(sorted(asked), first), `fetched only the rows in view and the next ${AHEAD}: ${sorted(asked)} (want ${first})`);
  check(asked.length === first.length, `each once: ${asked.length} fetches for ${first.length} rows`);
  let pics = await shown();
  check(first.every((k) => pics[k] === k + 1), `each thumbnail in its own row, whatever order they arrived in: ${first.map((k) => pics[k])}`);
  await shot(page, shots, "drive_thumbs", "#remote-dlg");

  // a fast scroll to the bottom, answers slower than the scroll: the rows passed over are never fetched
  asked.length = 0; hold();
  const height = await page.evaluate(() => $("#remote-list").scrollHeight);
  // a step a frame, as a flung wheel scrolls
  for (let y = 0; y <= height; y += 250) { await page.evaluate((t) => { $("#remote-list").scrollTop = t; }, y); await framesOf(page, 1); }
  letGo();
  await quiet();
  const last = span(await inView());
  // the fetches started as the scroll began, before it outran them, are the only rows passed over that are fetched
  const passed = sorted(asked).filter((k) => !first.includes(k) && !last.includes(k));
  check(passed.length <= 4, `a fast scroll skips the rows passed over, bar the ${passed.length} it started on: ${passed}`);
  check(last.length > 0 && last.every((k) => first.includes(k) || asked.includes(k)), `and fetches the ${last.length} rows it stops on`);
  pics = await shown();
  check(last.every((k) => pics[k] === k + 1), `which land in their own rows: ${last.map((k) => pics[k])}`);

  check(pics.length === N + 1 && pics[N] === null && !w.driveCalls().some((c) => c.kind === "download" && c.id === stranger.id),
    "an image with no ready-made thumbnail shows none, and its file is not read for one", pics[N]);

  // closing midway stops the fetches; reopening shows what was fetched at once and fetches the rest in view
  await page.evaluate(() => { $("#remote-list").scrollTop = 0; });
  await quiet();
  const had = (await shown()).flatMap((w, k) => (w ? [k] : []));
  asked.length = 0; hold();
  const from = await page.evaluate(() => window.thumbsAsked);
  await page.evaluate(() => { $("#remote-list").scrollTop = $("#remote-list").scrollHeight / 2; });
  // the first rows there asked for, their answers still on the way
  await orMissed(page.waitForFunction((n) => window.thumbsAsked > n, from));
  const middle = span(await inView());
  check(had.length >= first.length && middle.length > AHEAD, `${had.length} thumbnails held before closing, ${middle.length} rows wanted midway`);
  // what the page had asked for, read in the same task as the close, so none is asked between the two
  const cut = await page.evaluate(() => { const n = window.thumbsAsked; document.querySelector("#remote-dlg button[value=close]").click(); return n; }) - from;
  // every request made before closing answered or cut off, and the page done with them
  letGo();
  await untilHeard(() => !inflight, () => next, { timeout: STEP });
  await framesOf(page);
  const after = (await page.evaluate(() => window.thumbsAsked)) - from - cut;
  check(cut > 0 && after === 0, `closing the dialog stops the fetches: ${cut} asked before, ${after} after`);
  asked.length = 0;
  await open();
  // decoded, which a browser may do a moment after the picture is in place
  await orMissed(page.waitForFunction((rows) => { const p = document.querySelectorAll("#remote-list .item:not(.folder) .pic"); return rows.every((k) => p[k].querySelector("img")?.naturalWidth); }, had, { timeout: STEP }));
  pics = await shown();
  check(had.every((k) => pics[k] === k + 1) && asked.length === 0, `reopened, the thumbnails fetched before show at once, none fetched again: ${had.filter((k) => pics[k] !== k + 1)}; asked ${asked}`);
  await page.evaluate(() => { $("#remote-list").scrollTop = $("#remote-list").scrollHeight / 2; });
  await quiet();
  pics = await shown();
  check(middle.every((k) => pics[k] === k + 1), `and it goes on to fetch what the rows in view lack: ${middle.map((k) => pics[k])}`);
  check(asked.every((k) => !had.includes(k)), `never one it already has: ${asked.filter((k) => had.includes(k))}`);
} finally {
  await w.end();
}
