import { spent, counted, waitedOn } from "./wait_ledger.mjs";
import { STEP } from "./deadlines.mjs";
import { watched, calledFrom } from "./stalls.mjs";
// Waits until fn, run in the page with arg, resolves to something truthy, and gives what it resolved to, for the check
// after it to read the value the wait saw rather than read the page again. page.waitForFunction cannot do this for an
// async fn: it takes the promise fn returns as the truthy value, and resolves at once, on every engine.
export const until = (page, fn, arg, o) => waitedOn(page.page?.() ?? page, "page-wait", () => polled(page, fn, arg, o), "until", o?.timeout);
async function polled(page, fn, arg, { timeout = STEP, every = 100 } = {}) {
  const end = Date.now() + timeout;
  let threw;
  for (;;) {
    // a navigation under way destroys the page's context, and what fn reads may not be there yet: not yet, rather
    // than a failure; the last such error is what the timeout says, so a wrong fn says why it never held
    const got = await page.evaluate(fn, arg).then((v) => { threw = null; return v; }, (e) => { threw = e; return false; });
    if (got) return got;
    if (Date.now() > end) throw new Error(`timed out after ${timeout} ms waiting for ${fn}` + (threw ? `; it last threw: ${String(threw.message ?? threw).split("\n")[0]}` : ""));
    const slept = performance.now();
    await new Promise((ok) => setTimeout(ok, every)); // waits on purpose (no event): the poll's interval, an async fn having no event to wait on
    spent("poll", performance.now() - slept);
  }
}

// Waits until the page's own work (web/base/pending.js) is done and stays done over a frame drawn after it, nothing begun
// meanwhile: what the page was doing has ended, and what that set off has been drawn. Fails where the page is then
// still calling an outside system, or has waited for the browser (harness.mjs, callsUncounted) while it counted
// nothing: work it started and does not count.
// Its time is told in the run's wait ledger (wait_ledger.mjs) by what the page was doing meanwhile.
export async function idle(page, { timeout = STEP } = {}) {
  counted("idle");
  page = page.page?.() ?? page;
  return waitedOn(page, "idle-other", (framing) => settled(page, timeout, framing), "idle", timeout);
}

// The whole settle in one call into the page, frame by frame: work done, the started count read, two frames drawn, then
// the same count still at rest. A navigation under way destroys the call's document; it is asked again of the new one,
// whose shell may not be there yet.
async function settled(page, timeout, framing) {
  const end = Date.now() + timeout;
  for (;;) {
    let at;
    try {
      at = await page.evaluate((left) => new Promise((ok) => {
        const until = performance.now() + left, work = () => window.shellForTests?.work;
        let begun, drawn = 0, framed = 0, f0 = 0;
        const frame = () => {
          const w = work();
          if (begun === undefined) {
            if (w?.pending === 0) { begun = w.started; drawn = 0; f0 = performance.now(); }
          } else if (++drawn === 2) {
            framed += performance.now() - f0;
            if (w?.pending === 0 && w.started === begun) return ok({ rest: true, framed, wire: [...(window.callsOnTheWire || [])], uncounted: [...(window.callsUncounted || [])] });
            begun = undefined;
          }
          if (performance.now() > until) return ok({ rest: false, framed, doing: [...(w?.doing || [])] });
          requestAnimationFrame(frame);
        };
        frame();
      }), Math.max(1, end - Date.now()));
    } catch (e) {
      if (!/Execution context was destroyed|navigat/i.test(String(e?.message)) || Date.now() > end) throw e;
      continue;
    }
    framing(at.framed);
    // a call still on its way with nothing counted is work web/base/pending.js does not know of, which the next step would race
    if (at.rest && at.wire.length) throw new Error(`the page says it is idle with a call on its way that it does not count as work: ${at.wire.join(", ")}`);
    if (at.rest && at.uncounted.length) throw new Error(`the page waited for what it does not count as work (web/base/pending.js): ${at.uncounted.join("; ")}`);
    if (at.rest) return;
    throw new Error(`the page was still working after ${timeout} ms` + (at.doing.length ? `: ${at.doing.join(", ")}` : ""));
  }
}

// What a wait resolves to, or null once it fails, saying on stderr what was not seen: for a wait whose miss the test
// reads for itself in the check after it, rather than one quietly swallowed.
export const orMissed = (wait) => wait.then((x) => x ?? true, (e) => { console.error("not seen: " + String(e?.message ?? e).split("\n")[0]); return null; });

// Waits until fn, run here (async allowed), gives something truthy, looking again each time the promise wake() gives
// settles: something the test hears (a request reaching its stand-in, a page event), never a clock. The wake is asked
// for before fn looks, so what comes while it looks wakes the next look. What fn gave, or false once timeout has
// passed without it, for the check after it to say what is missing.
export const untilHeard = (fn, wake, o) => watched("untilHeard " + calledFrom(), () => heard(fn, wake, o), o?.timeout);
async function heard(fn, wake, { timeout = STEP } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const woken = Promise.resolve(wake()).catch(() => {});
    const got = await fn();
    if (got) return got;
    const left = end - Date.now();
    if (left <= 0) return false;
    let stop;
    await Promise.race([woken, new Promise((ok) => { stop = setTimeout(ok, left); })]); // bounds a hang: what is never heard ends the wait
    clearTimeout(stop);
  }
}
