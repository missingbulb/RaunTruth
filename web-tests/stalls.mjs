// DIAGNOSTIC (not for merge as is): while a test waits, how long nothing could move: every open page unchanged (its work,
// its calls on the wire, its document, the clock's held spells) and no answer of the outside server under way. Each
// stretch of 1 s or more is said on stderr as STALL, with whether the wait it fell in was then met.
import fs from "node:fs";
import { unanswered } from "./fakes/outside_server.mjs";

export const sources = { pages: () => [] };
const EVERY = 200, LONG = 1000;
let watching = 0;

// read with no user gesture, as a Playwright evaluate gives one, which would keep the page's user activation alive
const PROBE = `(() => {
  window.__changes ??= (() => {
    let n = 0;
    new MutationObserver(() => { n++; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    return () => n;
  })();
  const w = window.shellForTests?.work;
  return JSON.stringify([location.href, w?.started, w?.doing, [...(window.callsOnTheWire || [])], window.__changes(), window.realWorldClock?.waiting]);
})()`;
const sessions = new WeakMap();
const look = async (page) => {
  try {
    if (!sessions.has(page)) sessions.set(page, page.context().newCDPSession(page));
    const cdp = await sessions.get(page);
    const r = await cdp.send("Runtime.evaluate", { expression: PROBE, returnByValue: true, userGesture: false });
    return r.result?.value ?? "?";
  } catch { return "gone"; }
};

export async function watched(what, wait) {
  if (watching) return wait();
  watching++;
  let done = false, stop, stopped = new Promise((ok) => { stop = ok; }), last = null, since = performance.now(), longest = null;
  const loop = (async () => {
    while (!done) {
      const pages = sources.pages();
      const seen = (await Promise.all(pages.map(look))).join("|");
      const open = unanswered(), moving = open.some((a) => a.answering) || /"Python /.test(seen);
      const at = performance.now();
      if (seen !== last || moving) { last = seen; since = at; }
      else if (at - since >= LONG && (!longest || at - since > longest.ms)) longest = { ms: at - since, held: open.map((a) => a.what), pages: seen };
      let t; await Promise.race([stopped, new Promise((ok) => { t = setTimeout(ok, EVERY); })]); clearTimeout(t); // waits on purpose (no event): the sampling interval, nothing in the page telling a change
    }
  })();
  let met = false;
  try { const got = await wait(); met = !!got; return got; } finally {
    done = true; stop(); watching--;
    if (longest && process.env.STALL_LOG) fs.appendFileSync(process.env.STALL_LOG, `${process.argv[1].split("/").pop()} STALL ${Math.round(longest.ms)} ms ${met ? "then met" : "never met"} at ${what}: held ${JSON.stringify(longest.held)} pages ${longest.pages.slice(0, 600)}\n`);
    if (longest) console.error(`STALL ${Math.round(longest.ms)} ms ${met ? "then met" : "never met"} at ${what}: held ${JSON.stringify(longest.held)} pages ${longest.pages.slice(0, 600)}`);
  }
}
