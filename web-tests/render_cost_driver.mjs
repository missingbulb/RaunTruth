// Plays a study's render-cost scenarios on its page and prints what each cost (req/checks/render-cost), as one line
// "render-cost: {json}" for render_cost.py to judge. The study's module (its render_cost.mjs) says how its page opens on a
// model `times` the usual size (several sizes, comma-separated, are played one after the other, each in a browser of
// its own, whose fakes hold that size's world, a line printed for each), the regions of the page to watch, and the scenarios; this driver counts each the same way:
// `before` sets it up, the page comes to rest, the counts are zeroed, `act` plays it, and the counts are read once the
// page has drawn. A scenario's act may close a phase of it (`phase("moving")`), counted apart from the rest
// (`last` names the rest); the leak scenario is played on the usual size alone. `after` puts the page back as `before`
// found it, so every scenario starts from the same page. A scenario that `follows` the one played just before it starts
// where that one's act left the page: in count mode the first's `handOff`, if it has one, stands in for its `after`, and
// the second's `prep`, if it has one, for its `before`; played alone, or timed, each keeps its own.
// In record mode each scenario is played 15 times, and the median of its script, layout and style time, the heap
// after a collection and the time of a fixed loop in the same page are printed instead: a trend, never a gate.
// With RENDER_BASELINE (the study's baseline file) and RENDER_TRACES (a folder), each scenario is counted under a
// Chromium timeline trace, kept in the folder only where one of its windows counts more layouts, recalcs or nodes than
// the baseline holds, and named in the printed line's traces.
//   node web-tests/render_cost_driver.mjs STUDY_MODULE TIMES[,TIMES...] count|record [ARGS...]
// How it works: drawing calls are counted by wrapping the canvas and WebGL methods before the page loads, regions
// watched by mutation observers, and layouts and style recalcs read from Chromium's own counters
// (instruments/page_counts.mjs). In count mode a frame is drawn only once the browser is at rest
// (instruments/held_frames.mjs), so that no count depends on how soon a study's sandbox answers. Each scenario is played from rest with the counts zeroed, at each size given in a
// browser of its own; render_cost.py compares the counts with render_counts.json, exact, so no timing is involved.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, pw } from "./harness.mjs";
import { idle } from "./page_until.mjs";
import { unsettled } from "./page_acts.mjs";
import { HELD_FRAMES, holdFrames } from "./instruments/held_frames.mjs";
import { counting, fromRest, resetCounts, counts, cdpOf, metrics, REST } from "./instruments/page_counts.mjs";

const [modulePath, timesArg, mode = "count", ...args] = process.argv.slice(2);
const sizes = String(timesArg ?? "").split(",").map(Number), record = mode === "record";
if (!modulePath || !sizes.every((t) => t > 0) || !["count", "record"].includes(mode)) {
  console.error("usage: node web-tests/render_cost_driver.mjs STUDY_MODULE TIMES[,TIMES...] count|record [ARGS...]");
  process.exit(2);
}
const study = await import(pathToFileURL(path.resolve(modulePath)).href);
const REPEATS = 15;

let browser, times, page, cdp;

const base = process.env.RENDER_BASELINE && process.env.RENDER_TRACES && !record
  ? JSON.parse(fs.readFileSync(process.env.RENDER_BASELINE, "utf8")) : null;
const TRACED = ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.stack",
  "disabled-by-default-devtools.timeline.invalidationTracking", "toplevel", "blink.user_timing", "v8.execute"];
const GATED = ["layouts", "recalcs", "nodes"].filter((k) => !(base?.unsteady ?? []).includes(k));
let traces = [];

// each window of a scenario's counts that holds more of a gated kind than the baseline, as "phase kind: count > recorded"
function exceeding(name, got) {
  const had = base.scenarios[name]?.[`${times}x`];
  if (!had) return [];
  const windows = "layouts" in got ? { "": [got, had] } : Object.fromEntries(Object.keys(got).map((w) => [w, [got[w], had[w] ?? {}]]));
  return Object.entries(windows).flatMap(([w, [g, h]]) => GATED
    .filter((k) => typeof h[k] === "number" && g[k] > h[k]).map((k) => `${w ? w + " " : ""}${k}: ${g[k]} > ${h[k]}`));
}

const settled = async () => { await unsettled(page).mouse.move(...REST); await idle(page); };

const shape = (c, m0, m1) => ({
  draws: c.watch?.draws ?? {}, items: c.watch?.items ?? {}, ...(c.watch ? { loops: c.watch.loops } : {}),
  mutations: c.mutations, canvas2d: c.canvas2d, webgl: c.webgl,
  layouts: m1.layouts - m0.layouts, recalcs: m1.recalcs - m0.recalcs,
  ...("nodes" in m1 ? { nodes: m1.nodes - m0.nodes, listeners: m1.listeners - m0.listeners } : {}),
});

const chained = (a, b) => !!a && b?.follows === a.name;

async function counted(s, prev, next) {
  const ctx = chained(prev, s) ? await s.prep?.(page) : await s.before?.(page);
  if (base) await browser.startTracing(page, { categories: TRACED });
  await fromRest(page);
  // nodes and listeners, and the collection they need, are the leak scenario's alone
  const collected = s.name === "leak";
  let m0 = await metrics(cdp, { collected });
  const take = async () => {
    const c = await counts(page), m1 = await metrics(cdp, { collected }), r = shape(c, m0, m1);
    await resetCounts(page);
    m0 = m1;
    return r;
  };
  const parts = {};
  await s.act(page, ctx, async (name) => { parts[name] = await take(); });
  const last = await take();
  const got = Object.keys(parts).length ? { ...parts, [s.last ?? "rest"]: last } : last;
  if (base) {
    const trace = await browser.stopTracing(), over = exceeding(s.name, got);
    if (over.length) {
      const file = path.join(process.env.RENDER_TRACES, `${study.id}-${s.name}-${times}x.json`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, trace);
      traces.push({ scenario: s.name, times, over, file, bytes: trace.length });
    }
  }
  if (chained(s, next)) await s.handOff?.(page, ctx);
  else if (s.after) await s.after(page, ctx);
  await settled();
  return got;
}

const median = (xs) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
async function timed(s) {
  const ms = [];
  for (let k = 0; k < REPEATS; k++) {
    const ctx = s.before ? await s.before(page) : undefined;
    await settled();
    const m0 = await metrics(cdp, { timing: true });
    await s.act(page, ctx, async () => {});
    await idle(page);
    const m1 = await metrics(cdp, { timing: true });
    ms.push(1000 * (m1.scriptS - m0.scriptS + m1.layoutS - m0.layoutS + m1.recalcS - m0.recalcS));
    if (s.after) await s.after(page, ctx);
  }
  await settled();
  const heap = (await metrics(cdp, { timing: true })).heap;
  return { ms: median(ms), heapKB: Math.round(heap / 1024) };
}
// a fixed pure loop's time in this page, the yardstick a scenario's time is divided by
const yardstick = () => page.evaluate(() => {
  const runs = [];
  for (let r = 0; r < 7; r++) {
    const t = performance.now();
    let x = 0;
    for (let i = 0; i < 2e6; i++) x = (x + Math.sqrt(i)) % 1e9;
    runs.push(performance.now() - t + (x < 0 ? 1 : 0));
  }
  return runs.sort((a, b) => a - b)[3];
});

for (times of sizes) {
  // timed plays draw as a person's browser does: held frames would time the holding
  browser = await launch(pw, record ? {} : { args: HELD_FRAMES });
  if (!record) holdFrames(browser);
  const opened = await study.open(browser, times, args);
  page = opened.page;
  await counting(page, study.regions);
  cdp = await cdpOf(page);
  traces = [];
  const out = { study: study.id, times, items: study.items(times), scenarios: {} };
  if (record) out.loopMs = await yardstick();
  const played = study.scenarios.filter((s) => s.name !== "leak" || times === 1);
  for (const [k, s] of played.entries()) {
    if (record) {
      const t = await timed(s);
      out.scenarios[s.name] = { ms: +t.ms.toFixed(2), ratio: +(t.ms / out.loopMs).toFixed(3), heapKB: t.heapKB };
    } else out.scenarios[s.name] = await counted(s, played[k - 1], played[k + 1]);
  }
  if (base) out.traces = traces;
  console.log("render-cost: " + JSON.stringify(out));
  await opened.close?.();
  await browser.close();
}
