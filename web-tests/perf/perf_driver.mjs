// Measures what a study's page costs a person who opens it, runs its algorithm, changes the model and moves the picture,
// one study a run, and prints every sample as one line, "perf-samples: {json}", which guard.py makes measures of:
//   open   the study opened on a device that has not seen the site, until it is ready
//   draw   Run pressed, the algorithm answering at once (a stand-in), until its model is on the picture
//   edit   one change to the model, until the picture shows it
//   zoom, pan   the 2D picture zoomed in and out, and dragged there and back, the model on it, a frame a step
//   turn   the 3D picture turned there and back, the model on it, a frame a step, of a study that draws in 3D
//   zoom-rate, pan-rate, turn-rate   the frames a second of the same gestures under a mouse that does not wait for them
//   node web-tests/perf/perf_driver.mjs STUDY INPUT STUDIES
// PERF_SAMPLES: how many samples of each measure, and half those of an edit: 9 unless said, or the study's own where its
// acts are long.
// PERF_SLOWED=0.3: each sample on a page slowed by that share of what the same act has just cost there, burnt on its
// main thread, to see that the measures tell.
// PERF_SHOTS: a folder for a screenshot of the page with its model, to see what is measured.
// How it works: it reads nothing of the study's own code. An act is a person's (a key, the mouse), and what it did is
// told by what the page shows: the picture's screenshot before and after it (the warm-up of each measure, which is not
// counted, checks that it changed), and a watch put in the page before its scripts (WATCH), which hears any change of
// the picture, whatever drew it, and notes the frame that showed it. An act ends when the page says it is at rest
// (idle()). Two things are read over an act. Its cost is processor time, which a neighbour on the machine adds little
// to: the browser's processes are listed over CDP (SystemInfo.getProcessInfo), and what each has run read from the
// kernel, every process counted, so work moved to a frame's own process, a worker or the graphics process stays in the
// sum. Its wait is the clock's, from the act to the last frame that changed the picture. Before each act a fixed job
// (JOB: a loop, drawing 2,000 circles, copying 8 MB) runs in a page beside, its cost read the same way: guard.py
// divides one by the other, so a slower machine cancels out.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, pw } from "../harness.mjs";
import { serveSite } from "../site_server.mjs";
import { SOFTWARE_3D } from "../engine.mjs";
import { BOOT, RUN } from "../deadlines.mjs";
import { world, openFromDrive, fromScratch, frames, idle, unsettled, mustHold } from "../world.mjs";

const [study, inputPath, studies] = process.argv.slice(2);
if (!studies) { console.error("usage: node web-tests/perf/perf_driver.mjs STUDY INPUT STUDIES"); process.exit(2); }
// what the study is measured on. file: the image; worker: the stand-in for its algorithm; given: what the page is given
// of the study; stage, says: what its folder keeps; in3D: whether it draws its image in 3D first; edit: "drag" where a
// mark is dragged; samples: how many of each measure, where the acts are long
const input = await import(pathToFileURL(path.resolve(inputPath)).href);
const SAMPLES = +(process.env.PERF_SAMPLES || input.samples || 9), SLOWED = +(process.env.PERF_SLOWED || 0);

// ---------- in the page, before its own scripts ----------
// perf.arm(burn, times): from the next act on; burn: ms of the main thread that each of the next `times` events of a
// person's costs more. perf.read(): the ms from the act to the last frame that changed the picture, how many frames
// did, and the ms from the first to the last
const WATCH = () => {
  if (window !== top) return;
  let at = null, burn = 0, burns = 0, first = null, last = null, shown = 0, asked = false;
  const spin = (ms) => { const end = performance.now() + ms; while (performance.now() < end); };
  const act = () => { at ??= performance.now(); if (burns-- > 0) spin(burn); };
  for (const type of ["keydown", "pointermove", "wheel", "click", "pointerup"]) addEventListener(type, act, { capture: true, passive: true });
  const changed = () => {
    if (asked || at === null) return;
    asked = true;
    requestAnimationFrame(() => { asked = false; last = performance.now(); first ??= last; shown++; });
  };
  const wrap = (proto, names) => { for (const name of names) { const f = proto?.[name]; if (f) proto[name] = function (...a) { changed(); return f.apply(this, a); }; } };
  wrap(window.CanvasRenderingContext2D?.prototype, ["fill", "stroke", "fillRect", "clearRect", "drawImage", "fillText", "putImageData"]);
  wrap(window.WebGL2RenderingContext?.prototype, ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]);
  addEventListener("scroll", changed, { capture: true, passive: true });
  addEventListener("DOMContentLoaded", () => {
    new MutationObserver(changed).observe(document.querySelector("#view"), { subtree: true, childList: true, attributes: true, characterData: true });
  });
  window.perf = {
    arm(ms = 0, times = 0) { at = first = last = null; shown = 0; burn = ms; burns = ms ? times : 0; },
    read: () => ({ wait: last === null ? null : last - at, frames: shown, over: last === null ? 0 : last - first }),
  };
};
// the fixed job, in the page beside
const JOB = () => new Promise((ok) => {
  let x = 0;
  for (let i = 0; i < 6e6; i++) x = (x + Math.sqrt(i)) % 1e9;
  const from = (window.jobFrom ??= new Uint8Array(8 << 20)), to = (window.jobTo ??= new Uint8Array(8 << 20)), g = document.querySelector("g");
  for (let k = 0; k < 4; k++) to.set(from);
  for (const c of g.children) c.setAttribute("r", 3 + ((+c.getAttribute("r") + (x < 0)) % 3));
  requestAnimationFrame(() => requestAnimationFrame(() => ok())); // waits on purpose (a measured rate): the job is its drawing too
});

// ---------- what the browser's processes have run ----------
const { origin, server } = await serveSite({ "/web/python_worker.js": input.worker, "/web/vendor/wheels.json": "[]", "/web/studies.json": { file: studies } });
const browser = await launch(pw), cdp = await browser.newBrowserCDPSession();
let reader = "kernel";
async function spent() {
  const by = {};
  for (const p of (await cdp.send("SystemInfo.getProcessInfo")).processInfo) {
    let ms = 0;
    try { for (const t of fs.readdirSync(`/proc/${p.id}/task`)) ms += +fs.readFileSync(`/proc/${p.id}/task/${t}/schedstat`, "utf8").split(" ")[0] / 1e6; }
    catch { reader = "browser"; ms = p.cpuTime * 1000; }
    by[p.type] = (by[p.type] ?? 0) + ms;
  }
  return by;
}
const total = (c) => Object.values(c).reduce((a, b) => a + b, 0);
const less = (a, b) => Object.fromEntries(Object.keys(b).map((k) => [k, b[k] - (a[k] ?? 0)]));

const beside = await (await browser.newContext()).newPage();
await beside.setContent(`<svg width="800" height="560"><g>${Array.from({ length: 2000 },
  (_, i) => `<circle cx="${(i % 50) * 16}" cy="${Math.floor(i / 50) * 14}" r="3" stroke="red" fill="none"/>`).join("")}</g></svg>`);
// what the processes have run once they run no more: the page at rest, the browser may still be painting what it left.
// A look is three frames of the page beside; at rest is a look costing under twice what one cost before any page was
// open. restless: how often it had not come to rest in LOOKS of them, which the samples say, and went on as it was
const LOOKS = 20;
async function look() {
  const was = await spent();
  await frames(beside, 3); // waits on purpose (a measured rate): the processor's time over three frames
  const now = await spent();
  return { now, ms: total(less(was, now)) };
}
const alone = [];
for (let k = 0; k < 9; k++) alone.push((await look()).ms);
const QUIET = 2 * alone.sort((a, b) => a - b)[4];
let restless = 0;
async function quiet() {
  for (let k = 0; k < LOOKS; k++) { const { now, ms } = await look(); if (ms < QUIET) return now; }
  restless++;
  return spent();
}
async function job() {
  const was = await quiet();
  await beside.evaluate(JOB);
  return less(was, await quiet());
}

// ---------- the page, opened as each study's own page is ----------
const w = world(browser, origin), tagger = w.tagger(study);
if (input.stage) w.studies.atStage(study, input.stage);
if (input.says) w.studyFolder(study).saysStudy(input.says);
const data = w.studyFolder(study).study().folders[0];
const device = () => {
  const d = w.device().signedInAs(tagger).keeps({ "rauntruth-motion": "false" });
  if (input.in3D) d.with(SOFTWARE_3D);
  return input.given ? d.withStudy(study, input.given) : d;
};
async function opened() {
  const d = device(), ctx = await d.context();
  await ctx.addInitScript(WATCH);
  return { d, page: await ctx.newPage() };
}
const boxOf = (page) => page.locator("#image-view").boundingBox();
const picture = async (page) => page.screenshot({ clip: await boxOf(page) });

const samples = {};
const kept = (name, sample) => (samples[name] ??= []).push(sample);

// a measure's samples: act(page) made from rest and ended at rest, back(page) undoing it out of the measure, the
// picture checked to have changed in the warm-up (seen: after the act, or, for a gesture that ends where it began, by
// the frames it drew)
async function measured(page, name, { ready, act, back, steps = 1, frames: least = 1, returns = false, times = SAMPLES }) {
  const once = async (burn) => {
    await ready?.();
    await idle(page);
    const beforeJob = await job();
    // what earlier acts left is collected now, not in the middle of this one
    await page.requestGC();
    await page.evaluate(([ms, times]) => window.perf.arm(ms, times), [burn, steps]);
    const was = await quiet();
    await act();
    await idle(page);
    const cost = less(was, await quiet()), seen = await page.evaluate(() => { const r = window.perf.read(); window.perf.arm(); return r; });
    if (!seen.frames) throw new Error(`${study} ${name}: an act that changed nothing on the picture`);
    return { cost, job: beforeJob, steps, ...seen };
  };
  await ready?.();
  await idle(page);
  const before = await picture(page);
  const warm = await once(0);
  mustHold(warm.frames >= least, `${study} ${name}: the picture changed in ${least} frames or more`, warm);
  if (!returns) mustHold(!before.equals(await picture(page)), `${study} ${name}: the picture shows it`);
  await back?.();
  for (let k = 0; k < times; k++) {
    let burn = 0;
    if (SLOWED) { const plain = await once(0); await back?.(); burn = (SLOWED * total(plain.cost)) / steps; }
    kept(name, await once(burn));
    await back?.();
  }
}

// the study opened on a device of its own, SAMPLES times and once to warm up, the burnt time in the page's first script
async function opening(burn) {
  const { d, page } = await opened();
  if (burn) await page.addInitScript((ms) => { const end = performance.now() + ms; while (performance.now() < end); }, burn);
  const beforeJob = await job(), was = await quiet();
  await d.opens(study);
  await idle(page);
  const cost = less(was, await quiet()), wait = await page.evaluate(() => performance.now());
  await d.close();
  return { cost, job: beforeJob, steps: 1, wait };
}
await opening(0);
for (let k = 0; k < SAMPLES; k++) {
  const plain = SLOWED ? await opening(0) : null;
  kept("open", await opening(plain ? SLOWED * total(plain.cost) : 0));
}

const { d, page } = await opened(), raw = unsettled(page);
await d.opens(study);
await openFromDrive(page, input.file, { in: data });

const runner = async () => {
  if (await page.locator("#annotate-clear").isVisible()) await page.click("#annotate-clear");
  await page.waitForFunction(() => !!document.querySelector("#annotate-scratch")?.checkVisibility(), null, { timeout: BOOT });
  await fromScratch(page, "#run", { run: false });
};
await measured(page, "draw", { ready: runner, act: () => raw.click("#run", { timeout: RUN }) });
await runner();
await page.click("#run");
await idle(page);
if (process.env.PERF_SHOTS) await page.screenshot({ path: `${process.env.PERF_SHOTS}/${study}.png` });

// a study's edit: its first mark dragged, or the item in question said yes to with its key
const undo = () => page.keyboard.press("Control+z");
// twice the samples: an edit is the shortest act, so the machine's noise is the largest share of it; not where each is
// made twice, for undoing an edit does not bring its item back, and an area has some twenty of them
const edit = input.edit === "drag" ? dragMark : () => raw.keyboard.press("KeyF");
await measured(page, "edit", { act: edit, back: undo, times: SLOWED ? SAMPLES : 2 * SAMPLES });
async function dragMark() {
  const b = await page.locator("#overlay circle").first().boundingBox(), [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await raw.mouse.move(x, y); await raw.mouse.down(); await raw.mouse.move(x + 12, y + 8); await raw.mouse.up();
}

// a gesture's steps, each shown before the next: HALF there and HALF back, fewer where each is a large model drawn whole
const HALF = input.in3D ? 5 : 15, there = Array.from({ length: 2 * HALF + 1 }, (_, k) => HALF - Math.abs(HALF - k));
const dragged = async ([x, y], [dx, dy]) => {
  await raw.mouse.move(x, y); await raw.mouse.down();
  for (const k of there.slice(1)) { await raw.mouse.move(x + dx * k, y + dy * k); await frames(page, 1); }
  await raw.mouse.up();
};
// the frames a second of a gesture whose moves come as fast as a mouse tells of them, every 8 ms, whatever the page has
// shown of the ones before: moves of them, few where the browser makes the page answer each and a step is slow
const TELLS = 8, MOVES = 120;
async function rate(name, begin, move, end = () => {}, moves = MOVES) {
  await begin();
  await idle(page);
  await page.evaluate(() => window.perf.arm());
  const sent = [];
  for (let k = 1; k <= moves; k++) {
    sent.push(move(k));
    await new Promise((ok) => setTimeout(ok, TELLS)); // waits on purpose (a measured rate): the mouse's own pace
  }
  await Promise.all(sent);
  await end();
  await idle(page);
  const r = await page.evaluate(() => window.perf.read());
  kept(name, { rate: (1000 * (r.frames - 1)) / r.over });
}
const swung = (k, by) => by * (30 - Math.abs(30 - (k % 60)));
const pulling = (name, [x, y], [dx, dy]) => rate(name, async () => { await raw.mouse.move(x, y); await raw.mouse.down(); },
  (k) => raw.mouse.move(x + swung(k, dx), y + swung(k, dy)), () => raw.mouse.up());
const gesture = { steps: 2 * HALF, frames: HALF, returns: true };
const box = await boxOf(page), middle = [box.x + box.width / 2, box.y + box.height / 2];
const RATES = 3, low = [middle[0], box.y + box.height - 5];
if (input.in3D) {
  // in view mode, which shows the whole model and not one tile's
  await page.click("#edit-mode");
  // from the picture's bottom edge, clear of the model's points
  await measured(page, "turn", { ...gesture, act: () => dragged(low, [6, -4]) });
  for (let k = 0; k < RATES; k++) await pulling("turn-rate", low, [6, -4]);
  await page.click("#swap-key");
}
await measured(page, "zoom", { ...gesture, act: async () => {
  await raw.mouse.move(...middle);
  for (let k = 0; k < 2 * HALF; k++) { await raw.mouse.wheel(0, k < HALF ? -60 : 60); await frames(page, 1); }
} });
// a wheel's turns are not made one by the browser as a mouse's moves are: as many as show in a second and a half
const shown = samples.zoom.at(-1), wheels = Math.max(10, Math.min(MOVES, Math.round(1500 / (shown.over / shown.frames))));
for (let k = 0; k < RATES; k++) await rate("zoom-rate", () => raw.mouse.move(...middle), (n) => raw.mouse.wheel(0, n <= wheels / 2 ? -30 : 30), undefined, wheels);
// zoomed in, so that there is more picture than the view holds
await page.mouse.move(...middle);
for (let k = 0; k < 6; k++) await raw.mouse.wheel(0, -120);
await measured(page, "pan", { ...gesture, act: () => dragged(middle, [-6, -4]) });
for (let k = 0; k < RATES; k++) await pulling("pan-rate", middle, [-6, -4]);

const load = +fs.readFileSync("/proc/loadavg", "utf8").split(" ")[0];
console.log("perf-samples: " + JSON.stringify({ study, reader, slowed: SLOWED, load, quiet: QUIET, restless, samples }));
await browser.close();
server.close();
