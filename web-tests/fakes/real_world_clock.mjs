// The real world's clock, as the page's quiet spells read it: the page's pacing (web/base/pacing.js) as the site serves
// it, its settle() alone running on a clock of the test's, so no test waits out a debounce (req/checks/test-waits). The
// page's own pacing file is the one run, twice: its within and after as they are, its settle and every with the timers
// taken from the clock below, every's on real time; both import the one pending.js, so the page counts its work as ever.
// A held settle is work under way, as the real one is: the test's waits (idle(), until(), waitForFunction,
// waitForSelector) let the clock run while they wait (wait_ledger.mjs waitedOn), so what a quiet spell sets off happens
// as the test waits for it, and a burst of input before the wait is still one quiet spell. A test checking a delay
// itself moves the clock by hand, between waits:
//   await realWorldClock(page).tick(399);     the clock 399 ms on, what falls due run
//   await realWorldClock(page).past();        the clock past every quiet spell held, for a case that waits on what
//                                             one sets off from outside the page (a stand-in's request)
//   await realWorldClock(page).waiting();     how many of the page's quiet spells are held
//   await realWorldClock(page).stillCadences(); the page's cadences (every) tick no more from now on, for a test counting
//                                             what an action alone draws (page_counts.mjs)
// A release's own files (/app/, offline.json's hashes) are the site's, on real time.

// In each page, before the page's own code: the clock. Held timers fire in due order; while a test's wait is under way (flow), each fires
// once none of the page's calls is on its way, the clock moved to it; past() and tick() move it whatever is.
export const CLOCK = () => {
  const native = setTimeout.bind(globalThis), timers = new Map();
  let now = 0, seq = 0, flowing = 0, pumping = false, still = false;
  const next = () => { let best = null; for (const [id, t] of timers) if (!best || t.at < best[1].at || (t.at === best[1].at && id < best[0])) best = [id, t]; return best; };
  const fire = ([id, t]) => { timers.delete(id); now = Math.max(now, t.at); t.fn(...t.args); };
  // a call of the page's still on its way (a save, a listing): time is not moved past it, as a quiet spell's real length
  // is far longer than the fakes take to answer (harness.mjs keeps the calls on the wire)
  const busy = () => (window.callsOnTheWire?.size ?? 0) > 0;
  const pump = () => {
    if (pumping || !flowing || !timers.size) return;
    pumping = true;
    native(() => {
      pumping = false;
      if (busy()) { pumping = true; return native(() => { pumping = false; pump(); }, 5); }
      const due = flowing && next();
      if (due) fire(due);
      pump();
    });
  };
  // the page's deadlines on real time (within, after), each kept with when it falls due, for a stalled wait to tell a
  // page about to move (stalls.mjs); on the window's timers as they are when called, a test's installed clock included
  const due = new Map();
  const real = {
    setTimeout(fn, ms, ...args) { // waits on purpose (no event): the page's own deadline (within, after), passed through
      const id = globalThis.setTimeout((...a) => { due.delete(id); fn(...a); }, ms, ...args); // waits on purpose (no event): the page's own deadline, as it asked
      due.set(id, performance.now() + Math.max(0, Number(ms) || 0));
      return id;
    },
    clearTimeout(id) { due.delete(id); globalThis.clearTimeout(id); },
  };
  const hold = (fn, ms = 0, ...args) => { const id = ++seq; timers.set(id, { at: now + Math.max(0, Number(ms) || 0), fn, args }); pump(); return id; };
  window.realWorldClock = {
    setTimeout: hold,
    clearTimeout(id) { timers.delete(id); },
    // a cadence on real time, as the page's own timers keep it (a test's installed clock included), its ticks dropped
    // once held still
    setInterval: (fn, ms, ...args) => globalThis.setInterval((...a) => { if (!still) fn(...a); }, ms, ...args),
    clearInterval: (id) => globalThis.clearInterval(id),
    stillCadences() { still = true; },
    tick(ms) {
      const until = now + ms;
      for (let due = next(); due && due[1].at <= until; due = next()) fire(due);
      now = until;
    },
    past() { for (let due = next(); due; due = next()) fire(due); },
    // how many of the test's waits are under way on the page: while any is, the clock runs
    flow(n) { flowing = n; pump(); },
    get waiting() { return timers.size; },
    real,
    // how long until the soonest of the page's deadlines on real time falls due, or null with none
    get due() { return due.size ? Math.max(0, Math.min(...due.values()) - performance.now()) : null; },
  };
};

const PACING = "**/web/base/pacing.js*";
// what the page's pacing exports: settle on the test's clock, every on real time unless a test holds it still, the rest as they are
export const HELD = ["settle", "every"], REAL = ["within", "after"];
const WRAPPER = `export { ${REAL.join(", ")} } from "./pacing.js?real";\nexport { ${HELD.join(", ")} } from "./pacing.js?held";\n`;
const REAL_PRELUDE = "const { setTimeout, clearTimeout } = globalThis.realWorldClock?.real ?? { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) };\n";
export const PRELUDE = "const { setTimeout, clearTimeout, setInterval, clearInterval } = globalThis.realWorldClock ?? { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis), setInterval: globalThis.setInterval.bind(globalThis), clearInterval: globalThis.clearInterval.bind(globalThis) };\n";

export async function fakeRealWorldClock(ctx, world, outside) {
  await ctx.addInitScript(CLOCK);
  outside.route(PACING, async (route) => {
    const q = new URL(route.request().url()).search;
    if (q === "?real" || q === "?held") {
      const site = await route.fetch();
      if (!site.ok) return route.fulfill({ response: site });
      return route.fulfill({ contentType: "text/javascript", body: (q === "?real" ? REAL_PRELUDE : PRELUDE) + (await site.text()) });
    }
    return route.fulfill({ contentType: "text/javascript", body: WRAPPER });
  });
}

// the clock of the page, for a test that checks a delay itself
export const realWorldClock = (page) => ({
  tick: (ms) => page.evaluate((ms) => window.realWorldClock.tick(ms), ms),
  past: () => page.evaluate(() => window.realWorldClock.past()),
  waiting: () => page.evaluate(() => window.realWorldClock.waiting),
  stillCadences: () => page.evaluate(() => window.realWorldClock.stillCadences()),
});
