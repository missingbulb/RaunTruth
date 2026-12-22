// A test's wait that nothing left can end fails within seconds (req/checks/test-waits/stalls), rather than running to
// its bound: while it waits, every open page and every request at the outside server, which all of the browser's pass
// through, are looked at, and once for
// STILL nothing has changed, no request is being answered and none of the page's deadlines falls due within the wait's bound, the wait
// fails where the test holds a request the page made (what it waits for comes only once it lets that go) or where a
// page has work under way with no call on its way. The harness gives what is open (sources), and says the failure.
//   const got = await watched("until", () => wait(), timeout);
import { unanswered } from "./fakes/outside_server.mjs";
import { STEP } from "./deadlines.mjs";

// what is open, and how a stall is said: set by the harness
export const sources = { pages: () => [], say: (text) => console.error(text) };
const EVERY = 200, STILL = 2000;
// a request the outside server has had this long with no answer begun is one a test holds: a fake answers at once
const HELD_MS = 100;

// What a page is doing, read with no user gesture, as an evaluate of Playwright's gives one: a stall's look keeps no user
// activation alive. Chromium gives a session that reads so; in the other engines each page tells it (TELLS), and a look
// waits for what it next tells.
const DOING = () => {
  window.__stallChanges ??= (() => {
    let n = 0;
    new MutationObserver(() => { n++; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    return () => n;
  })();
  const w = window.shellForTests?.work;
  return { at: location.href, started: w?.started ?? null, doing: w ? [...w.doing] : null, wire: [...(window.callsOnTheWire || [])],
    device: window.callsOnTheDevice ?? 0, changes: window.__stallChanges(), clock: window.realWorldClock?.waiting ?? null, due: window.realWorldClock?.due ?? null };
};
const LOOK = `(${DOING})()`;
// in each page, before its own code, on the clock no test has taken yet: what it is doing, said on its console
const TOLD = "harness: the page is doing ";
export const TELLS = `if (window === top && /^https?:$/.test(location.protocol)) setInterval(() => { if (document.documentElement) console.debug(${JSON.stringify(TOLD)} + JSON.stringify(${LOOK})); }, ${EVERY});`;
// a console message that is a page telling so: taken here, and none of the page's own
const awaited = new WeakMap();
export function toldBy(page, text) {
  if (!text.startsWith(TOLD)) return false;
  awaited.get(page)?.told(JSON.parse(text.slice(TOLD.length)));
  return true;
}
// (one a page at a time: a look given up on, its wait over, is taken up by the next)
function nextTold(page) {
  if (!awaited.has(page)) {
    let ok;
    const next = new Promise((r) => { ok = r; }), gone = () => told(null), told = (state) => { page.off("close", gone); awaited.delete(page); ok(state); };
    awaited.set(page, { next, told });
    page.once("close", gone);
  }
  return awaited.get(page).next;
}
const sessions = new WeakMap();
async function look(page) {
  try {
    if (!lookable(page)) return await nextTold(page);
    if (!sessions.has(page)) sessions.set(page, page.context().newCDPSession(page));
    const r = await (await sessions.get(page)).send("Runtime.evaluate", { expression: LOOK, returnByValue: true, userGesture: false });
    return r.result?.value ?? null;
  } catch { return null; }
}
// a page of a persistent context has no browser to name its engine, and none of those were ever watched
const watchable = (page) => !page.isClosed() && page.context().browser() !== null;
const lookable = (page) => page.context().browser()?.browserType().name() === "chromium";

// where in the drivers the wait was called from: each of their lines on the way, innermost first
export const calledFrom = () => new Error().stack.split("\n").filter((l) => /_driver\.mjs/.test(l)).slice(0, 3)
  .map((l) => l.trim().replace(/^at .*\//, "").replace(/\)$/, "").replace(/:\d+$/, "")).join(" < ") || "?";

let watching = 0;
export async function watched(what, wait, timeout = STEP) {
  // a wait within a wait is watched by the outer one
  if (watching) return wait();
  watching++;
  const end = performance.now() + timeout;
  let stop, last = null, since = performance.now(), done = false;
  const stopped = new Promise((ok) => { stop = ok; });
  const stalled = (async () => {
    for (;;) {
      let t;
      await Promise.race([stopped, new Promise((ok) => { t = setTimeout(ok, EVERY); })]); // waits on purpose (no event): the next look, nothing in the page telling a change
      clearTimeout(t);
      if (!watching || done) return new Promise(() => {});
      const pages = sources.pages().filter(watchable), seen = (await Promise.all(pages.map(look))).filter(Boolean);
      if (done) return new Promise(() => {});
      const open = unanswered(), held = open.filter((a) => !a.answering && a.ms >= HELD_MS).map((a) => a.what);
      const now = performance.now(), left = end - now;
      // an answer under way, a request just come, a page's call not yet at the server, or one the browser answers from
      // what it keeps for the page
      const moving = open.some((a) => a.answering || a.ms < HELD_MS) || seen.reduce((n, p) => n + p.wire.length, 0) > open.length
        || seen.some((p) => p.device > 0)
        || seen.some((p) => (p.due !== null && p.due < left) || p.doing?.some((d) => /^Python /.test(d)));
      const state = JSON.stringify([seen.map(({ due, ...p }) => p), held]);
      if (moving || state !== last) { last = state; since = now; continue; }
      if (now - since < STILL) continue;
      const working = seen.filter((p) => p.doing?.length && !p.wire.length);
      if (!held.length && !working.length) continue;
      return `${what}: nothing could move for ${STILL} ms, so nothing would end the wait: ` + (held.length
        ? `the test holds ${held.join(", ")}, and the page's work (${seen.flatMap((p) => p.doing || []).join(", ") || "none"}) waits on it`
        : `the page's work (${working.flatMap((p) => p.doing).join(", ")}) has no call on its way and no timer due`);
    }
  })();
  try {
    return await Promise.race([wait(), stalled.then((why) => { sources.say(why); throw new Error(why); })]);
  } finally { done = true; stop(); watching--; }
}
