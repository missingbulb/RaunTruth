// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from ANSWERS (what TestStudy's
// own Python answers, written by test_study_runs.py), and checks that using it over and over leaves the page holding no more
// JavaScript heap, array buffers, DOM nodes or event listeners: an image opened from Drive and run on, by turns two of them;
// and the study left for the Image Viewer and come back to, so what the shell loads of a study goes with it.
// Prints what it measured; exits 1 on growth, 2 when it cannot run. THROTTLE=n slows its CPU n times over.
//   node web-tests/memory_page_driver.mjs ANSWERS IMAGE.png STUDIES
// How it works: each scenario is played 10 times to warm the page's caches, then 8 more rounds; every second round
// Chromium is made to collect garbage over DevTools (twice) and its counts of heap, buffers, DOM nodes and listeners
// are read. Heap with buffers, and listeners, are judged by the median growth between readings, nodes first to last; only
// when nodes grew are two heap snapshots diffed (instruments/detached_nodes.mjs) to name what holds them. A stand-in
// worker answers, so Python's memory is not in it; the repeats are the time.
import { pythonStandIn } from "./python_stand_in.mjs";
import fs from "node:fs";
import { ENGINE } from "./engine.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { fromScratch } from "./annotating.mjs";
import { pw, launch } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { detached, grown } from "./instruments/detached_nodes.mjs";

const [answers, image, studies] = process.argv.slice(2);

// answers every request the way web/python_worker.js does with TestStudy's Python, from answers.json
const STAND_IN = `
const A = ${fs.readFileSync(answers, "utf8")};
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
if (A.ready[STUDY]) postMessage({ type: "ready", info: A.ready[STUDY] });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call") { const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: A.count, bytes: b }); }
};`;

const { origin, server } = await serveSite({
  "/web/python_worker.js": pythonStandIn(STAND_IN),
  // the build's list of vendored wheels, which TestStudy needs none of
  "/web/vendor/wheels.json": "[]",
  "/web/studies.json": { file: studies },
});

// Chromium running its bytecode alone, and keeping it: its compilers, and its flushing of bytecode left idle, add and
// drop tens of kilobytes over the first hundred rounds, which would hide the few a round keeps
const browser = await launch(pw, ENGINE === "chromium" ? { args: ["--js-flags=--no-sparkplug --no-maglev --no-turbofan --no-flush-bytecode"] } : {});
const fail = async (why) => { console.error(why); await browser.close(); server.close(); process.exit(1); };
const w = world(browser, origin);
// the deploy with a Google key, the page offering no sign-in
w.site.withoutGoogleClient();
const device = w.device().welcomed(null).keepsItsLog(), ctx = await device.context();
const page = await ctx.newPage();
page.on("pageerror", (e) => fail("page error: " + e.message));
const cdp = await ctx.newCDPSession(page);
await cdp.send("Performance.enable");
if (process.env.THROTTLE) await cdp.send("Emulation.setCPUThrottlingRate", { rate: +process.env.THROTTLE });

const at = (title) => page.waitForFunction((t) => document.title === t && document.querySelector("#busy").hidden, title);
let opened = 0;
const picture = fs.readFileSync(image);
// an image opened, by turns two, each the same file on Drive every time, so the image selector lists the same two; then run on
async function use() {
  const name = `squares ${(++opened % 2) + 1}.png`;
  await openFromDrive(page, { name, mimeType: "image/png", buffer: picture });
  if (!(await page.evaluate((n) => shellForTests.page.get("image")?.name === n && $("#busy").hidden, name))) await fail(`${name} did not open, or something still runs`);
  await fromScratch(page, "#run", { edit: false });
}
// the study left for the Image Viewer from the header's switcher, then come back to the same way
async function swap() {
  for (const [id, title] of [["viewer", "Image Viewer"], ["teststudy", "TestStudy"]]) {
    await page.click("#study-menu summary");
    await page.click(`#study-list a[data-id="${id}"]`);
    await at(title);
  }
}

// what the page holds once garbage is collected; usedSize is the JavaScript heap, backingStorageSize
// the array buffers outside it (the image, the segments)
async function measure() {
  // The status bar's numbers hold a node or more for each character of their last change, and the network's
  // changes every second as its rate falls: written plain, and measured again whenever one changed meanwhile, the
  // count is the same whatever they last read.
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  // the page's frames done first, which a slow machine can still be drawing when the work itself has settled
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 100))))); // waits on purpose (no event): the memory count settles after the page's last frames; being reworked on #932
  // An attribute is a node of its own once something reads it as one, as Playwright does with every attribute of an
  // element it writes into an action's log, and the page adds attributes as it goes (a class the first time an
  // animation is seen off screen): each one in the document is read here, made a node whoever read it before, and
  // left out of the count, which is then the same whichever elements Playwright described and whatever state the
  // page's attributes are in.
  const attributes = () => page.evaluate(() => {
    let n = 0;
    for (const e of document.querySelectorAll("*")) { for (let i = 0; i < e.attributes.length; i++) void e.attributes[i]; n += e.attributes.length; }
    return n;
  });
  for (let tries = 0; ; tries++) {
    await page.evaluate(() => { for (const v of document.querySelectorAll("#statusbar .sb-item .v")) v.textContent = v.textContent; });
    const attrs = await attributes();
    // A node and its listeners leave the counts only when a collection's sweep reaches them, which on a slow
    // machine can trail the collection: collected again until two readings agree, garbage still unswept keeps
    // falling and a node something holds stays.
    let perf = await collected(), sweeps = 1;
    for (let was = null; sweeps < 10 && !(was && perf.Nodes === was.Nodes && perf.JSEventListeners === was.JSEventListeners); sweeps++) {
      was = perf; perf = await collected();
    }
    const h = await cdp.send("Runtime.getHeapUsage");
    // one that changed without rolling, "12%" to "2%", is still its characters a node each
    const rolled = await page.evaluate(() => [...document.querySelectorAll("#statusbar .sb-item .v")].some((v) => v.children.length || v.childNodes.length > 1));
    if ((rolled || (await attributes()) !== attrs) && tries < 10) continue;
    return { held: h.usedSize + h.backingStorageSize, heap: h.usedSize, buffers: h.backingStorageSize, nodes: perf.Nodes - attrs, listeners: perf.JSEventListeners, sweeps, where: await where() };
  }
}
// the page's counts after a collection; twice, as DOM nodes freed by the first are swept only after it
async function collected() {
  await cdp.send("HeapProfiler.collectGarbage"); await page.waitForTimeout(50); await cdp.send("HeapProfiler.collectGarbage"); // waits on purpose (no event): the page runs between the two collections, so the second sweeps what the first freed
  return Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
}
// the nodes in the document, by the nearest ancestor with an id, and how many that is in all
const where = () => page.evaluate(() => {
  const by = {}, walk = document.createTreeWalker(document, NodeFilter.SHOW_ALL);
  let all = 1; // the document itself
  for (let x = walk.nextNode(); x; x = walk.nextNode()) {
    all++;
    const e = (x.nodeType === 1 ? x : x.parentElement)?.closest("[id]"), k = e ? "#" + e.id : "(no id)";
    by[k] = (by[k] || 0) + 1;
  }
  return { by, all };
});
const KB = 1024;
// a round keeps a kilobyte or so; a warning the page writes keeps what it hands the console, an error's stack four
// kilobytes an open, and the image alone is a quarter of a megabyte
const ROUNDS = +(process.env.ROUNDS || 8);
// The heap and the buffers are judged as one: between two readings the browser can count the same 64 kilobytes now with
// the one, now with the other, each then moving against the other while what the page holds stays level.
const LIMITS = { held: 24 * KB, nodes: 0, listeners: 0 }, TOLD = ["heap", "buffers"];
// What is held and the listeners are read every EVERY rounds, and judged by the median growth between
// readings, as over ROUNDS: what the page keeps each round is in every interval, where a step it takes once, a cache
// filling or code compiled on a busy machine, two listeners now and then, is in one, and moves the median nothing.
// Nodes, whose growth is then traced to where it went, are judged over all the rounds.
const EVERY = 2, SLOPED = ["held", "listeners"];
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

await device.opens("teststudy");
await use(); await swap();
// a reading first, kept by none: the first one's own reads make what the page holds for them from then on (the DOM's
// interfaces, the shapes of what they return), which would otherwise be in the first base
await measure();
const problems = [];
for (const [name, act] of Object.entries({ use, swap })) {
  // the heap climbs by steps over the first eight or so opens, as the page's caches and compiled code fill, then holds
  for (let r = 0; r < 10; r++) await act();
  const readings = [await measure()];
  for (let r = 1; r <= ROUNDS; r++) {
    await act();
    if (!(r % EVERY)) readings.push(await measure());
  }
  const base = readings[0], m = readings.at(-1);
  console.log(name.padEnd(5), [...Object.keys(LIMITS), ...TOLD].map((k) => `${k} ${readings.map((x) => x[k]).join(" -> ")}`).join(", "), `(collections ${base.sweeps}, ${m.sweeps})`);
  for (const [k, lim] of Object.entries(LIMITS)) {
    const steps = readings.slice(1).map((x, i) => x[k] - readings[i][k]);
    const grew = SLOPED.includes(k) ? median(steps) * ROUNDS / EVERY : m[k] - base[k];
    if (grew > lim) problems.push(`${name}: ${k} grew by ${grew} over ${ROUNDS} rounds` + (SLOPED.includes(k) ? `, as the median of its growth every ${EVERY} (${steps.join(", ")})` : ""));
  }
  // where the nodes went, so a growth seen only on another machine says where to look
  if (m.nodes > base.nodes) {
    const a = base.where.by, b = m.where.by;
    const grew = Object.keys({ ...a, ...b }).filter((k) => (a[k] || 0) !== (b[k] || 0)).map((k) => `${k} ${a[k] || 0} -> ${b[k] || 0}`);
    problems.push(`${name}: in the document ${grew.join(", ") || "nothing changed"}; outside it ${base.nodes - base.where.all} -> ${m.nodes - m.where.all}`);
    // and, outside it, which nodes and what holds them: the rounds again between two heap snapshots, which cost too much
    // to take on a run that passes; a growth that shows only sometimes may not show again, and then names nothing here
    if (m.nodes - m.where.all > base.nodes - base.where.all) {
      const held = await detached(cdp);
      for (let r = 1; r <= ROUNDS; r++) await act();
      for (const d of grown(held, await detached(cdp))) problems.push(`${name}: outside the document, again with snapshots, ${d}`);
    }
  }
}
await browser.close(); server.close();
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
