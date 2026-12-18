import { watched } from "./stalls.mjs";
// Where a driver's time goes, by reason (req/checks/test-waits): what the run spent waiting on a clock (a sleep, a poll's
// interval, a debounce the page held while nothing else was under way) apart from what it spent on work (the
// browser's launch, a page's load, the page's own work by the module that began it). One JSON line per driver,
// written as it exits into the folder WAIT_LEDGER_DIR names, which the run's pytest plugin sets and reads
// (dev/tools/build/wait_ledger.py); with no such folder nothing is written.
// With WAIT_LEDGER_WHERE set, each reason's time is also told by the call that spent it (the reason, the Playwright
// method, the first place in the tests' own code that called it, and the driver) and the page's work by the name it
// began under, as the line's `where`, for dev/tools/test-image/waits.py blocks.
//   spent("sleep", ms)                    time the driver spent on a reason
//   const t = await pageMark(page); ...; const s = await pageSplit(page, t)   the page's own split of a stretch
import fs from "node:fs";
import path from "node:path";

const ms = {}, n = {}, where = process.env.WAIT_LEDGER_WHERE ? {} : null;
// the first frame of a stack in the tests' own code, past this ledger and the harness that calls it, and the driver
function siteOf(stack) {
  let site = "?", driver = "?";
  for (const line of String(stack).split("\n").slice(1)) {
    const m = line.match(/at (?:async )?(?:(\S[^(]*?) \()?file:\/\/\S*\/([\w.-]+\.m?js):(\d+):\d+/);
    if (!m || m[2] === "wait_ledger.mjs" || m[2] === "harness.mjs") continue;
    if (site === "?") site = `${m[2]}:${m[3]}${m[1] ? " " + m[1] : ""}`;
    if (/_driver\.mjs$/.test(m[2]) || /\/explore\//.test(line)) { driver = m[2]; break; }
  }
  return `${site}|${driver}`;
}
const here = () => (where ? siteOf(new Error().stack) : null);
const toldAt = (reason, method, at, t) => { if (where && at && t > 0) { const k = `${reason}|${method || ""}|${at}`; where[k] = (where[k] || 0) + t; } };
const started = performance.now();
// the reasons a driver's time is told by: a reason out of this list is a bug in whoever told it
export const REASONS = ["node-start", "launch", "open", "load", "act", "evaluate", "sleep", "poll", "debounce", "frames", "idle-other", "page-wait", "steps"];
export const spent = (reason, t) => {
  if (!REASONS.includes(reason) && !/^(work|justified):[\w.-]+$/.test(reason)) throw new Error(`no such wait reason: ${reason}`);
  if (t > 0) { ms[reason] = (ms[reason] || 0) + t; within += t; }
};
export const counted = (what, k = 1) => { n[what] = (n[what] || 0) + k; };
// what fn's promise gives, its time told as reason
export const timed = async (reason, fn, method) => {
  const t = performance.now(), at = here();
  try { return await fn(); } finally { const dt = performance.now() - t; spent(reason, dt); toldAt(reason, method, at, dt); }
};
// as timed, for a step on a page, told only where no wait on that page is under way: a wait tells its own time
export const stepped = (page, reason, fn, method) => ((depth.get(page) || 0) ? fn() : timed(reason, fn, method));
// the page's own evaluate, under whatever a test wrapped it in: the ledger's calls are none of the driver's steps
const evaluate = (page, ...a) => Object.getPrototypeOf(page).evaluate.call(page, ...a);

// In each page, before the page's own code: the page's work (web/base/pending.js, reached as shellForTests.work)
// remembered as spans, each by the file that began it, read off the stack; a span begun in the page's pacing
// (web/base/pacing.js) is a debounce. The page's clock is taken before a test can install Playwright's.
export const PAGE_LEDGER = () => {
  const now = performance.now.bind(performance), spans = [];
  const origin = () => {
    for (const line of String(new Error().stack).split("\n").slice(1)) {
      const m = line.match(/\/([\w.-]+\.m?js)(?:\?[^:\s)]*)?:\d+:\d+/);
      if (m && m[1] !== "pending.js") return m[1];
    }
    return "unknown";
  };
  let seen = null;
  const patch = (work) => {
    if (!work || work === seen || typeof work.begin !== "function") return;
    seen = work;
    const begin = work.begin;
    work.begin = function (what) {
      const span = { t0: now(), t1: null, from: origin(), what: String(what ?? "") }, end = begin.call(this, what);
      spans.push(span);
      return () => { if (span.t1 === null) span.t1 = now(); return end(); };
    };
  };
  let shell;
  Object.defineProperty(window, "shellForTests", { configurable: true, get: () => shell, set: (v) => { shell = v; patch(v?.work); } });
  window.waitLedger = {
    now,
    // [t0, now] split: debounce while only the pacing's spans ran, work:<file> while another's did (the earliest
    // begun's file), the rest quiet; and under "@", the same work by file and the name it began under
    split(t0) {
      const t1 = now(), out = {}, named = {}, cut = [t0, t1];
      const live = spans.filter((s) => (s.t1 ?? t1) > t0 && s.t0 < t1);
      for (const s of live) cut.push(Math.max(s.t0, t0), Math.min(s.t1 ?? t1, t1));
      cut.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cut.length; k++) {
        const a = cut[k], b = cut[k + 1];
        if (b <= a) continue;
        const on = live.filter((s) => s.t0 <= a && (s.t1 ?? t1) >= b);
        const busy = on.find((s) => s.from !== "pacing.js");
        const why = busy ? `work:${busy.from}` : on.length ? "debounce" : "quiet";
        out[why] = (out[why] || 0) + (b - a);
        if (busy) { const k = `${why}#${busy.what}`; named[k] = (named[k] || 0) + (b - a); }
      }
      // what ended before this stretch is read no more
      for (let k = spans.length - 1; k >= 0; k--) if (spans[k].t1 !== null && spans[k].t1 < t0) spans.splice(k, 1);
      out["@"] = named;
      return out;
    },
  };
};
// What fn gives, a wait on the page: its time split by what the page did meanwhile (debounce and work by the page's
// own split, frames as framing() tells, what the wait itself told, the rest as rest), a wait within another on the
// same page told by the outer one alone. While it waits, the page's real-world clock runs (fakes/real_world_clock.mjs):
// a test's wait is time passing.
const depth = new WeakMap();
let within = 0;
// the page's clock runs while any wait on it is under way, in whatever document it holds by then
const running = (page, n) => evaluate(page, (n) => window.realWorldClock?.flow(n), n).catch(() => {});
const callerOf = () => (new Error().stack.split("\n").find((l) => /_driver\.mjs/.test(l)) || "?").trim().replace(/^at .*\//, "");
export async function waitedOn(page, rest, fn, method) {
  const n = (depth.get(page) || 0) + 1, outer = n === 1;
  depth.set(page, n);
  const t0 = performance.now(), told0 = within, at = outer ? here() : null;
  const mark = await evaluate(page, ([n, mark]) => { window.realWorldClock?.flow(n); return mark ? window.waitLedger?.now() ?? null : null; }, [n, outer]).catch(() => null);
  const again = () => running(page, depth.get(page));
  page.on("domcontentloaded", again);
  let framed = 0;
  try { return await watched(`${method} ${callerOf()}`, () => fn((t) => { framed += t; })); } finally {
    page.off("domcontentloaded", again);
    const left = depth.get(page) - 1;
    depth.set(page, left);
    const split = await evaluate(page, ([n, t]) => { window.realWorldClock?.flow(n); return t === null ? {} : window.waitLedger?.split(t) ?? {}; }, [left, mark]).catch(() => ({}));
    if (outer) {
      let told = framed + (within - told0);
      for (const [why, t] of Object.entries(split)) if (why !== "quiet" && why !== "@") { spent(why, t); told += t; }
      for (const [why, t] of Object.entries(split["@"] || {})) toldAt(`${rest}>${why}`, method, at, t);
      const left = performance.now() - t0 - told;
      spent("frames", framed); spent(rest, left);
      toldAt(`${rest}>frames`, method, at, framed); toldAt(rest, method, at, left);
    }
  }
}

// one line for this driver, as it exits
export function writeLedger() {
  const dir = process.env.WAIT_LEDGER_DIR;
  if (!dir) return;
  // Node's clock counts from the process's start: what it took to reach this file is Node's own start and imports
  const wall = performance.now();
  spent("node-start", started);
  const told = Object.values(ms).reduce((a, b) => a + b, 0) - (ms.steps || 0);
  ms.steps = Math.max(0, wall - told);
  const test = (process.env.PYTEST_CURRENT_TEST || "").replace(/ \((setup|call|teardown)\)$/, "");
  const round = Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, Math.round(v)]));
  const line = JSON.stringify({ test, driver: path.basename(process.argv[1] || ""), wall: Math.round(wall), ms: round, n,
    ...(where ? { where: Object.fromEntries(Object.entries(where).map(([k, v]) => [k, Math.round(v)])) } : {}) });
  try { fs.mkdirSync(dir, { recursive: true }); fs.appendFileSync(path.join(dir, `${process.pid}.jsonl`), line + "\n"); } catch { /* the run goes on untold */ }
}
