// How it works: wraps the 2D canvas's and WebGL's drawing calls and watches the named regions with mutation observers
// before the page's own scripts run, and reads Chromium's layout, style, node and listener counters over DevTools; a
// scenario is reset, acted and counted from rest, and the counts compared with the study's recorded render_counts.json.
// What a page draws, counted, for the render-cost tests (req/checks/render-cost): every call a 2D canvas or a 3D
// view makes to draw or to upload, the frames in which a canvas drew and those the 3D view drew, the changes to each
// region of the page a study names, and, from the browser itself, its layouts, style recalculations, nodes and
// listeners. Counts are exact: the same action on the same page counts the same, run after run.
//   device.countsDrawing()                       (world.mjs) the counters in the page before any script of its own
//   await counting(page, { layer: "#overlay", summary: "#summary-box" })   the regions to watch, by selector
//   await fromRest(page);                        the page at rest, its cadences held, every count at zero
//   await resetCounts(page);                     every count back to zero, the regions looked up again
//   const c = await counts(page);                once the page is idle and drawn: what it drew since the reset
//   const cdp = await cdpOf(page); await metrics(cdp)   the browser's own counts (Chromium alone)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { panels } from "../page_panel.mjs";
import { idle } from "../page_until.mjs";
import { frames } from "../page_frames.mjs";
import { unsettled } from "../page_acts.mjs";
import { settled } from "./held_frames.mjs";
import { realWorldClock } from "../fakes/real_world_clock.mjs";
import { studyDir } from "../repo_file.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

// run in the page before its own scripts: the drawing methods wrapped where every canvas finds them
export function install() {
  if (window.__counts) return;
  const c = window.__counts = { canvas2d: { calls: 0, frames: 0 }, webgl: { draws: 0, uploads: 0, frames: 0 }, mutations: {} };
  const wrap = (proto, names, bump) => {
    for (const name of names) {
      const f = proto?.[name];
      if (typeof f !== "function") continue;
      proto[name] = function (...a) { bump(); return f.apply(this, a); };
    }
  };
  wrap(window.CanvasRenderingContext2D?.prototype, ["fill", "stroke", "fillRect", "strokeRect", "clearRect", "drawImage", "fillText", "strokeText", "putImageData"],
    () => c.canvas2d.calls++);
  wrap(window.OffscreenCanvasRenderingContext2D?.prototype, ["fill", "stroke", "fillRect", "strokeRect", "clearRect", "drawImage", "fillText", "strokeText", "putImageData"],
    () => c.canvas2d.calls++);
  for (const gl of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    wrap(gl?.prototype, ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"], () => c.webgl.draws++);
    wrap(gl?.prototype, ["bufferData", "bufferSubData", "texImage2D", "texSubImage2D", "texImage3D", "texSubImage3D"], () => c.webgl.uploads++);
  }
  // a frame in which a canvas drew: one whose start finds the calls risen since the frame before
  let seen = 0;
  const tick = () => {
    if (c.canvas2d.calls !== seen) { c.canvas2d.frames++; seen = c.canvas2d.calls; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  c.zero = () => {
    c.canvas2d.calls = c.canvas2d.frames = 0; seen = 0;
    c.webgl.draws = c.webgl.uploads = c.webgl.frames = 0;
  };
}

// the regions a study's test watches, by selector; each is looked up again at every reset
export async function counting(page, regions) {
  await page.evaluate((regions) => {
    if (!window.__counts) throw new Error("the page counts nothing: open it on a device that countsDrawing() (world.mjs)");
    window.__counts.regions = regions;
  }, regions);
}

// the page brought to rest, the pointer off it, and every count at zero: where a scenario starts. Its cadences are held
// first, so that the rest draws the last tick (the status bar's numbers each second): one after the rest would be drawn
// with the action, and counted as the action's or not by chance.
// The log's pill goes seconds after a message, so it too would fall in a later scenario by chance: it
// is taken off the page, its own small cost then in no count (req/shell/status-bar/log)
export async function fromRest(page) {
  await realWorldClock(page).stillCadences();
  await page.evaluate(() => document.querySelector("#sb-log .pill")?.remove());
  await unsettled(page).mouse.move(...REST);
  await idle(page);
  await resetCounts(page);
}

export async function resetCounts(page) {
  for (const [, own] of await panels(page)) await own.evaluate(watchPanel);
  await page.evaluate(() => {
    const c = window.__counts;
    for (const o of c.observers ?? []) o.observer.disconnect();
    c.observers = [];
    c.mutations = {};
    for (const [name, sel] of Object.entries(c.regions ?? {})) {
      const el = document.querySelector(sel);
      // a region not on the page now counts as unknown, never as quiet
      c.mutations[name] = el ? 0 : null;
      if (!el) continue;
      const observer = new MutationObserver((records) => { c.mutations[name] += records.length; });
      observer.observe(el, { childList: true, attributes: true, characterData: true, subtree: true });
      c.observers.push({ name, observer });
    }
    // the 3D view's draws, once it is there: heard through its own hook, never counted from frames that passed
    const three = window.shellForTests?.viewer?.three;
    if (three && c.three !== three) { c.three = three; three.onDraw(() => c.webgl.frames++); }
    c.zero();
    window.shellForTests?.watched?.stats.reset();
  });
}

// run in a panel's frame: its changes counted from zero
function watchPanel() {
  window.__panelCounts?.observer.disconnect();
  const c = window.__panelCounts = { n: 0, observer: new MutationObserver((records) => { c.n += records.length; }) };
  c.observer.observe(document.documentElement, { childList: true, attributes: true, characterData: true, subtree: true });
}

// what the page drew since the last reset, once it has ended its work and drawn what that set off
export async function counts(page) {
  await idle(page);
  // what changed in a study's panel, in a frame of its own, is counted with the region it is in
  const inPanels = {};
  for (const [which, own] of await panels(page)) inPanels[which] = await own.evaluate(() => { const c = window.__panelCounts; c.n += c.observer.takeRecords().length; return c.n; });
  return page.evaluate((inPanels) => {
    const c = window.__counts;
    for (const { name, observer } of c.observers ?? []) c.mutations[name] += observer.takeRecords().length;
    for (const [which, n] of Object.entries(inPanels)) {
      const at = document.querySelector(`#${which}-panel`);
      for (const { name } of c.observers ?? []) if (document.querySelector(c.regions[name])?.contains(at)) c.mutations[name] += n;
    }
    const stats = window.shellForTests?.watched?.stats;
    return { canvas2d: { ...c.canvas2d }, webgl: { ...c.webgl }, mutations: { ...c.mutations }, watch: stats ? stats.read() : null };
  }, inPanels);
}

export async function cdpOf(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  return cdp;
}

// the browser's own counts now; collected: after a collection, so that nodes and listeners no longer held are gone, and
// those two counted; timing: the durations and heap too, which vary run to run and are only ever recorded
export async function metrics(cdp, { timing = false, collected = true } = {}) {
  if (collected) await cdp.send("HeapProfiler.collectGarbage");
  const { metrics: all } = await cdp.send("Performance.getMetrics"), m = Object.fromEntries(all.map(({ name, value }) => [name, value]));
  const out = { layouts: m.LayoutCount, recalcs: m.RecalcStyleCount, ...(collected ? { nodes: m.Nodes, listeners: m.JSEventListeners } : {}) };
  if (timing) Object.assign(out, { scriptS: m.ScriptDuration, layoutS: m.LayoutDuration, recalcS: m.RecalcStyleDuration, heap: m.JSHeapUsedSize });
  return out;
}

// What a study's scenarios do as a person does, for its render_cost.mjs: where things are found before the counts start,
// so that what is counted is the action alone.
// the centre of an element on the screen
export const centreOf = (page, sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
// a point of the image, in its pixels, on the screen of the 2D view
export const screenOf = (page, x, y) => page.evaluate(([x, y]) => { const r = document.querySelector("#base").getBoundingClientRect(); return [r.left + x * st.zoom, r.top + y * st.zoom]; }, [x, y]);
// where the pointer rests between actions: over the page's header, which answers no pointer, so no help waits to show
export const REST = [2, 2];
// a click at a point, the pointer then moved to rest, as a hand leaves a button it pressed
export async function tap(page, at) {
  await page.mouse.click(...at);
  await page.mouse.move(...REST);
}
// a press at from, 10 moves to from + by and the release; phase, where given, closes the counts of the moves before the release
export async function drag(page, from, by, phase) {
  await page.mouse.move(...from);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) {
    await page.mouse.move(from[0] + (by[0] * k) / 10, from[1] + (by[1] * k) / 10);
    await settled(page);
  }
  if (phase) await phase("moving");
  await page.mouse.up();
  await page.mouse.move(...REST);
}
// n presses of a key, each let finish before the next, where the driver holds the frames (held_frames.mjs)
export async function presses(page, key, n = 1) {
  for (let k = 0; k < n; k++) {
    await page.keyboard.press(key);
    await settled(page);
  }
}
// the two scenarios every study plays alike (req/checks/render-cost), home putting the page on one item, key the verdict
// given there and undo taking it back: standing idle, and what an edit and its undo, twice, leave behind
export const idleAndLeak = ({ home, undo, key = "KeyF" }) => [
  { name: "idle", before: home, act: (page) => frames(page, 10) },
  { name: "leak", before: home, act: async (page) => { for (let k = 0; k < 2; k++) { await home(page); await presses(page, key); await undo(page); } } },
];
// a study's GT actions module, wherever the study layout puts it
export function truthActionsOf(id) {
  const layout = JSON.parse(fs.readFileSync(path.join(REPO, "web", "storage", "study_layout.json"), "utf8"));
  return import(pathToFileURL(path.join(studyDir(REPO, id), layout.truthActions)).href);
}
