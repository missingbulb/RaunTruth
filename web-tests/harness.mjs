// The browser every page test drives. Each context it opens answers the outside systems the page reaches with the
// fakes in fakes/, from a server of its own on this machine, turns away every other request that would leave this machine, and watches what the page and the
// browser write as warnings and errors: one the test did not declare with expecting() fails the run as it exits
// (req/checks/clean-console).
//   const browser = await launch(pw);                 in place of pw[ENGINE].launch(LAUNCH)
//   const ctx = await keptContext(pw, options);       a context that keeps what the page stores across a reload
//   const { drive, signIn } = googleOf(browser);      the browser's Google, to set up before a context opens
//   const { settings, studies } = siteOf(browser);    the browser's deploy and studies, the same way
//   await expecting(/could not be read/, async () => { ...the case that makes the page say so... });
//   await expecting(/ERR_INTERNET_DISCONNECTED/, async () => { ... }, { maybe: true });   one that may come or not
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ENGINE, LAUNCH, BLOBS_READ_OFFLINE } from "./engine.mjs";
import { FAKES } from "./fakes/index.mjs";
import { outsideServer, offSite, FAKED } from "./fakes/outside_server.mjs";
import { COPY } from "./instruments/page_pixels.mjs";
import { STEP } from "./deadlines.mjs";
import { idle } from "./page_until.mjs";
import { PAGE_LEDGER, stepped, timed, waitedOn, writeLedger } from "./wait_ledger.mjs";
import { sources as stallSources, TELLS, toldBy } from "./stalls.mjs";
import { driveIn } from "./fakes/google_drive.mjs";
import { signInIn } from "./fakes/google_sign_in.mjs";
import { settingsIn } from "./fakes/site_settings.mjs";
import { studiesIn } from "./fakes/studies.mjs";
export { check, mustHold } from "./checks.mjs";

export { pw } from "./playwright.mjs";

const unexpected = [];
// Each message as it is said, {line, expected}, to whoever listens besides the run's own record: a driver keeping its
// own account of what came when (explore/). A listener that judges takes the place of the run's record: a message no
// pattern declared fails the run only through the listener's own findings.
//   const stop = listen(({ line, expected }) => ..., { judges: true });
const hearers = new Set();
export const listen = (hear, { judges = false } = {}) => { const h = { hear, judges }; hearers.add(h); return () => hearers.delete(h); };
// the patterns declared by the cases running now, each with how many messages it matched
const declared = new Set();
// Expected in every run, the one message no test or page can avoid: with no GPU, headless Chromium composites in
// software and reads each frame of a WebGL canvas back, which its GL driver notes as a stall; a browser with a GPU
// does not, and nothing the page or a test does changes it.
declared.add({ pattern: /^warning: \[\.WebGL-\w+\]GL Driver Message \(OpenGL, Performance, [\w_]+, High\): GPU stall due to ReadPixels/, seen: 0 });
if (ENGINE === "firefox") {
  // Firefox's advice on any page whose scroll listener moves an element: the minimap's outline of the part in view
  // follows the image's scrolling, which is what it is for: with that listener off, the advice is gone, and so is
  // the outline's following.
  declared.add({ pattern: /^warning: \[JavaScript Warning: "This site appears to use a scroll-linked positioning effect\./, seen: 0 });
  // Firefox's note on Pyodide's own WebAssembly, compiled with the older exception instructions: nothing of the
  // page's, and gone only when Pyodide's build changes.
  declared.add({ pattern: /^warning: \[JavaScript Warning: "The WebAssembly exception handling 'try' instruction is deprecated/, seen: 0 });
}

// what the page and the browser did lately, of every kind, kept to print beside a failure: a run that fails says
// what led up to it without being run again
const lately = [], LATELY = 60;
function note(line) {
  const text = line.length > 600 ? line.slice(0, 600) + " ..." : line, last = lately.at(-1);
  // the same thing again and again is one line, counted
  if (last?.text === text) return void last.times++;
  lately.push({ text, times: 1 });
  if (lately.length > LATELY) lately.shift();
}
// the last few of them, as lines, for a failure that says them as it happens
export const saidLately = (most = 10) => lately.slice(-most).map((l) => l.text + (l.times > 1 ? ` (${l.times} times)` : ""));

// among the patterns in force (those declared when the message came, for one whose text took a moment to read);
// excused: one no case need declare, kept only among what happened lately, with why
function said(kind, text, where, among = declared, excused = "") {
  const line = `${kind}: ${text}${where ? ` (${where})` : ""}`;
  note(excused ? `${line} [${excused}]` : line);
  const d = [...among].find((d) => d.pattern.test(line));
  if (d) d.seen++;
  for (const h of hearers) h.hear({ line, expected: !!(d || excused) });
  if (d || excused || [...hearers].some((h) => h.judges)) return;
  unexpected.push(line);
  // as it comes, among the test's own lines, so the case it came in is plain
  console.log("not expected: " + line);
}

// One value the page handed console.warn or console.error, as text, read in the page: an Error with its name, message
// and stack, an object as JSON. Playwright's own text() gives these as "JSHandle@object" and "Error" in Firefox, which
// says nothing and matches no declared pattern.
const TEXT = (v) => {
  if (v && typeof v === "object" && typeof v.message === "string" && typeof v.name === "string") {
    const head = `${v.name}: ${v.message}`, stack = typeof v.stack === "string" ? v.stack : "";
    return !stack ? head : stack.includes(v.message) ? stack : head + "\n" + stack;
  }
  if (v && typeof v === "object") {
    try { const j = JSON.stringify(v); if (j && j !== "{}") return j; } catch { /* a cycle: its own string below */ }
  }
  return String(v);
};
// messages whose text is still being read from the page, each with what to say of it should the run end first
const reading = new Set();
const READ_MS = 3000;
function heard(m) {
  const where = m.location()?.url, among = [...declared], going = CUT && m.page() && leaving.has(m.page());
  const dark = !BLOBS_READ_OFFLINE && m.page() && offlineNow.has(m.page().context());
  // read: whether the text is the values' own, read from the page
  const say = (text, read) => said(m.type(), reasonAsCut(where ? asCut(text, where) : text), where && !text.includes(where) ? where : "", among,
    going && (CUT.test(text) || !read) ? "as its page was left" : dark && /Blob/.test(text) ? "a blob Playwright's offline refused" : "");
  const args = m.args();
  // the browser's own messages carry no values
  if (!args.length) return say(m.text(), true);
  const entry = { late: () => say(m.text(), false) };
  reading.add(entry);
  let timer;
  // the page gone before its values could be read: null, and Playwright's text of the message said instead
  const values = Promise.all(args.map((a) => a.evaluate(TEXT))).then((parts) => parts.join(" "), () => null);
  entry.done = Promise.race([
    values,
    new Promise((ok) => { timer = setTimeout(() => ok(null), READ_MS); }), // bounds a hang: a value the page never hands back
  ]).then((text) => {
    clearTimeout(timer);
    // said at the run's end already, or the page went before its values could be read: Playwright's text of it
    if (reading.delete(entry)) say(text ?? m.text(), text !== null);
  });
}
// the requests a page sent while its context was offline, until each is answered or fails: the browser may report
// such a failure only once the network is back, and the case that took it away still answers for it
const sentOffline = new WeakSet(), awayAnswered = new Map();
const sentAway = (q, ctx) => { sentOffline.add(q); let ok; awayAnswered.set(q, { done: new Promise((r) => { ok = r; }), ok, ctx }); };
const awayEnded = (q) => { awayAnswered.get(q)?.ok(); awayAnswered.delete(q); };
// a context gone takes its unanswered requests with it: the browser reports nothing more of them, and one left here
// would hold every later close for its whole wait
const awayGone = (ctx) => { for (const [q, a] of awayAnswered) if (a.ctx === ctx) awayEnded(q); };
// each request sent offline answered or failed, and its page given a turn after it: what the page says of a failure
// (and a retry it sends) comes a task later than the failure itself. One the browser never ends is waited for once.
const awayHeard = async () => {
  for (let round = 0; awayAnswered.size && round < 5; round++) {
    const waiting = [...awayAnswered];
    await Promise.all(waiting.map(([, a]) => Promise.race([a.done,
      new Promise((ok) => setTimeout(ok, STEP).unref())]))); // bounds a hang: a request the browser never ends
    for (const [q] of waiting) awayAnswered.delete(q);
    const pages = [...new Set(waiting.map(([, a]) => a.ctx))].flatMap((c) => c.pages());
    for (let turn = 0; turn < 2; turn++) await Promise.all(pages.map((p) => p.evaluate(() => 0).catch(() => {})));
  }
};
// every message heard so far, said: a case's declaration waits for these before it ends
const allHeard = () => awayHeard().then(() => Promise.all([...reading].map((e) => e.done)));
// a browser or context closes only once what its pages said has been read from them
const closesHeard = (target) => { const close = target.close.bind(target); target.close = async (...a) => { await allHeard(); return close(...a); }; };

// Chromium's console says "Failed to load resource" of each load the server refused (a 404) and each that failed.
// Firefox's says nothing of the first and words the second as a cross-origin block; WebKit's says nothing of a
// request a test or a fake failed. So that a case declares a failed load once, in the same words on every engine,
// the harness says Chromium's line itself where the engine's console does not, from what Playwright saw of the network.
const SILENT = { firefox: { refused: true, failed: true }, webkit: { failed: true } }[ENGINE] || {};
// the engine's names for the failures a test or a fake makes, as Chromium names them
const NET = {
  NS_ERROR_FAILURE: "ERR_FAILED", NS_ERROR_OFFLINE: "ERR_INTERNET_DISCONNECTED",
  // a request whose preflight failed, as Firefox names it
  NS_ERROR_DOM_BAD_URI: "ERR_FAILED",
  "Blocked by Web Inspector": "ERR_FAILED", "WebKit encountered an internal error": "ERR_INTERNET_DISCONNECTED",
};
// a request the page itself dropped by leaving, which no engine's console reports
const LEFT = /^NS_BINDING_ABORTED$|cancell?ed/i;
// Whether a worker made the request, as far as its headers say: one to the site's own address names the worker's
// script as where it came from. Chromium's console, as Playwright reads it, says nothing of a worker's failed load.
const byWorker = (q) => /\.m?js$/.test(q.headers().referer?.replace(/[?#].*$/, "") || "");
// the engine's own wording of a failed request, which the harness has said above as a failed load
if (ENGINE === "firefox") declared.add({ pattern: /^error: \[JavaScript Error: "Cross-Origin Request Blocked: .*\(Reason: CORS request did not succeed\)/, seen: 0 });
if (ENGINE === "firefox") declared.add({ pattern: /^warning: \[JavaScript Warning: "(Loading failed for the module with source|Module source URI is not allowed in this document:) /, seen: 0 });
if (ENGINE === "webkit") declared.add({ pattern: /^error: Failed to load resource: (WebKit encountered an internal error|Connection terminated unexpectedly|Could not parse HTTP response)/, seen: 0 });
// The addresses the server refused, each said above as Chromium says it: Firefox says a refused module a second time, as
// one of the wrong type, and its request as failed.
const refusedAt = new Set();
const refusedModule = (m) => ENGINE === "firefox" && refusedAt.has(m.text().match(/Loading module from “([^”]+)” was blocked because of a disallowed MIME type/)?.[1]);
// the addresses a worker asked for: WebKit's console says a worker's refused load as it says the page's
const workerAsked = new Set();
const ofWorker = (m) => ENGINE === "webkit" && /^Failed to load resource/.test(m.text()) && workerAsked.has(m.location()?.url);

// a test's own routes, which may answer only what no fake does: one answering a fake's address is a second fake
function ownRoutes(target) {
  const route = target.route.bind(target);
  target.route = (url, handler, o) => route(url, (r, q) => {
    const u = new URL(r.request().url());
    if (offSite(u) || FAKED.test(u.pathname)) said("route", "a test answered what a fake answers: " + u.href);
    return handler(r, q);
  }, o);
}

// a test's setup in the page, run on the site's own pages and never on the blank one each new page starts on, whose
// storage the browser refuses
function onSitePages(target) {
  const add = target.addInitScript.bind(target);
  target.addInitScript = (script, arg) => typeof script !== "function" ? add(script, arg)
    : add(`if (/^https?:$/.test(location.protocol)) (${script})(${arg === undefined ? "" : JSON.stringify(arg)});`);
}

// A page being left (reloaded, sent elsewhere, closed) cuts the requests it had under way. Firefox fails each as it
// would a lost network, so the page's own handling of that failure runs and warns, in a document on its way out;
// Chromium settles none of them. What such a page writes of a cut request is its leaving, not a failure of the page's,
// and so is what Firefox itself writes of a module the page was still loading.
// WebKit does the same, in its own words.
const CUT = {
  firefox: /NetworkError when attempting to fetch resource|The operation was aborted|Loading failed for the module|Error in input stream/,
  webkit: /Load failed|Context is stopped|due to access control checks|Blob loading failed|reading the Blob/,
}[ENGINE] || null;
// the pages on their way out: from the request that takes one elsewhere until its next document is read, or for good
const leaving = new WeakSet();
// what a page writes to its console as it starts to leave by its own doing (a reload, a link): Firefox can say a
// request the leaving cut before Playwright says the request that leaves, and the console keeps its page's order
const LEAVES = "harness: the page is leaving";
const SAYS_LEAVING = (said) => addEventListener("beforeunload", () => console.debug(said));
// the contexts closing, whose pages' and workers' requests the closing cuts
const closing = new WeakSet();
function leaves(ctx) {
  const shut = ctx.close.bind(ctx);
  ctx.close = (...a) => { closing.add(ctx); return shut(...a); };
  if (!CUT) return;
  const watch = (page) => {
    page.on("domcontentloaded", () => leaving.delete(page));
    for (const going of ["goto", "reload", "goBack", "goForward", "close"]) {
      const go = page[going].bind(page);
      page[going] = (...a) => { leaving.add(page); return go(...a); };
    }
  };
  ctx.pages().forEach(watch);
  ctx.on("page", watch);
  ctx.on("request", (q) => {
    let frame = null;
    try { frame = q.frame(); } catch { /* a worker's request, which takes no page anywhere */ }
    if (frame && q.isNavigationRequest() && !frame.parentFrame()) leaving.add(frame.page());
  });
  const close = ctx.close.bind(ctx);
  ctx.close = (...a) => { for (const page of ctx.pages()) leaving.add(page); return close(...a); };
}

// Playwright's Firefox takes its pages offline and leaves their workers online, where a person's Firefox takes both: each
// page tells its worker, whose navigator.onLine then says so. The worker's own file goes to it with what listens before it.
const TELLS_WORKERS = () => {
  if (!/^https?:$/.test(location.protocol)) return;
  const workers = new BroadcastChannel("harness: online"), tell = () => workers.postMessage(navigator.onLine);
  for (const e of ["online", "offline"]) addEventListener(e, tell);
  // a worker just started asks
  workers.onmessage = (e) => { if (e.data === "?") tell(); };
};
const HEARS_ONLINE = `{ let on = true; const page = new BroadcastChannel("harness: online");
  Object.defineProperty(navigator, "onLine", { get: () => on });
  page.onmessage = (e) => { if (typeof e.data !== "boolean" || e.data === on) return; on = e.data; dispatchEvent(new Event(on ? "online" : "offline")); };
  page.postMessage("?"); }
`;
async function workersGoOffline(ctx, outside) {
  await ctx.addInitScript(TELLS_WORKERS);
  outside.route((u) => u.pathname === "/web/worker.js", async (route) => {
    const site = await route.fetch(), body = await site.text();
    // a test's worker that is no code hears nothing
    return route.fulfill({ response: !site.ok || !body ? site : { ...site, body: HEARS_ONLINE + body } });
  });
}

// The requests the outside server cut, a fake failing one or its context offline, by address or by https host, each
// with the failure it stands for. The browser names such a failure by how the connection ended; the harness says it
// as what it stands for.
const cuts = new Map();
const cutName = (href) => cuts.get(href) || cuts.get(href.match(/^https:\/\/[^/]+/)?.[0]);
const asCut = (text, href) => (cutName(href) ? text.replace(/net::ERR_\w+/, "net::" + cutName(href)) : text);
// Firefox gives now and then, of a cross-origin request cut before any answer, the reason of an answer whose header came
// twice: said with the reason it gives of every other cut one. The same reason of a request nothing cut stays as it is.
const MISREASONED = /(remote resource at (\S+)\. \(Reason: )Multiple CORS header [^)]*\)/;
const reasonAsCut = (text) => text.replace(MISREASONED, (whole, before, href) => (cutName(href) ? `${before}CORS request did not succeed)` : whole));

// the contexts a test has taken offline: there, on an engine whose offline refuses the page its own blobs
// (engine.mjs), what the page writes of a blob it could not read is the harness's doing, not the page's
const offlineNow = new WeakSet();

// the outside systems' fakes, answering from the context's outside server (fakes/outside_server.mjs), which turns
// away every other request leaving this machine; a test's own route is asked before the request goes there
// world: the outside systems' state a browser's contexts share, one Google for all of them as for a person's devices
async function install(ctx, world, outside) {
  onSitePages(ctx); leaves(ctx); closesHeard(ctx);
  live.add(ctx); ctx.on("close", () => live.delete(ctx));
  // offline as its test sets it: the fakes answer nothing then, on an engine whose offline leaves a proxy reachable too
  const setOffline = ctx.setOffline.bind(ctx);
  // (a request the browser sent before its network went is answered: it was online when it asked)
  // (and the context is offline until the browser has its network back: what it sends meanwhile fails as offline)
  // (and it goes only once the pages have ended their work, which would otherwise meet it at a moment no test chose;
  // cutting: for a case that means the network to go under work it holds back)
  ctx.setOffline = async (on, { cutting = false } = {}) => {
    if (on && !cutting) await atRest();
    if (on) offlineNow.add(ctx); else outside.offline = false;
    await setOffline(on);
    // (Playwright's Firefox answers before its pages have heard, and a request cut meanwhile fails with the page still online;
    // a page whose test says what it reads, whatever the network, is not waited for)
    if (ENGINE === "firefox") await Promise.all(ctx.pages().map((page) => page.waitForFunction((offline) => (window.deviceTraits && "online" in window.deviceTraits) || navigator.onLine !== offline, on).catch((e) => { if (!page.isClosed()) throw e; })));
    if (!on) offlineNow.delete(ctx);
    outside.offline = on;
  };
  const newPage = ctx.newPage.bind(ctx);
  ctx.newPage = async () => { const page = await timed("open", newPage, "newPage"); onSitePages(page); ownRoutes(page); crashesHeard(page); fillsAsTyped(page); ledgered(page); return page; };
  // a kept context opens with a page of its own, which a driver uses as it is
  for (const page of ctx.pages()) { fillsAsTyped(page); ledgered(page); }
  devtoolsLedgered(ctx);
  for (const fake of FAKES) await fake(ctx, world, outside);
  driveIn(world).alone = (call) => said("drive", `asked alone, signed in, what the page gathers into a batch request: ${call.method} ${call.url}`);
  underWork(driveIn(world), "outage", "Drive's outage");
  underWork(driveIn(world), "checksums", "whether Drive gives checksums");
  underWork(signInIn(world), "savedSettings", "the settings another device saved");
  ctx.on("close", () => outside.close());
  await ctx.addInitScript(COPY);
  await ctx.addInitScript(ON_THE_WIRE);
  await ctx.addInitScript(ON_THE_DEVICE);
  await ctx.addInitScript(NO_NATIVE_TOOLTIP);
  await ctx.addInitScript(NO_REBUILD, !!process.env.REBUILD_STACKS);
  await ctx.addInitScript(PAGE_LEDGER);
  await ctx.addInitScript(SHORT_STATUS);
  if (CUT) await ctx.addInitScript(SAYS_LEAVING, LEAVES);
  if (ENGINE !== "chromium") await ctx.addInitScript(TELLS);
  if (ENGINE === "firefox") await workersGoOffline(ctx, outside);
  ownRoutes(ctx);
  ctx.on("console", (m) => {
    if (m.type() === "debug" && toldBy(m.page(), m.text())) return;
    if (m.text() === LEAVES) { if (m.page()) leaving.add(m.page()); return; }
    if ((m.type() !== "warning" && m.type() !== "error") || ofWorker(m) || refusedModule(m)) return note(`${m.type()}: ${m.text()}`);
    heard(m);
  });
  ctx.on("weberror", (e) => {
    const error = e.error(), message = String(error?.message ?? error);
    said("uncaught", error?.stack && !message.includes(error.stack) ? `${message}\n${error.stack}` : message, e.page()?.url(), declared,
      CUT?.test(message) && e.page() && leaving.has(e.page()) ? "as its page was left" : "");
  });
  ctx.on("request", (q) => { if (byWorker(q)) workerAsked.add(q.url()); if (offlineNow.has(ctx)) sentAway(q, ctx); });
  ctx.on("close", () => awayGone(ctx));
  ctx.on("requestfinished", awayEnded);
  ctx.on("requestfailed", (q) => {
    awayEnded(q);
    const why = q.failure()?.errorText || "";
    if (why === "NS_ERROR_CORRUPTED_CONTENT" && refusedAt.has(q.url())) return note(`request failed: ${q.method()} ${q.url()}: ${why}`);
    note(`request failed: ${q.method()} ${q.url()}: ${why}`);
    // WebKit names every request a route turns away the same, the harness's own turning away while offline too
    const name = cutName(q.url()) || ((offlineNow.has(ctx) || sentOffline.has(q)) && NET[why] ? "ERR_INTERNET_DISCONNECTED" : NET[why] || why);
    if (SILENT.failed && !LEFT.test(why) && !byWorker(q) && !q.url().startsWith("blob:") && !closing.has(ctx)) said("error", `Failed to load resource: net::${name}`, q.url());
  });
  ctx.on("response", (r) => {
    if (r.status() < 400) return void refusedAt.delete(r.url());
    refusedAt.add(r.url());
    note(`answered ${r.status()}: ${r.request().method()} ${r.url()}`);
    if (SILENT.refused && !byWorker(r.request())) said("error", `Failed to load resource: the server responded with a status of ${r.status()} (${r.statusText()})`, r.url());
  });
  return ctx;
}

// A person gives a dialog's field the keyboard by a press before typing in it, where Playwright's fill moves the
// keyboard there by script, which a dialog still placing its first focus (web/base/dialog_start.js) takes back: in
// Firefox and WebKit, whose fill types nothing into a field that lost it, the text is lost.
function fillsAsTyped(page) {
  const fill = page.fill.bind(page), press = page.click.bind(page);
  page.fill = async (selector, value, o) => {
    const field = await page.$(selector);
    if (await field?.evaluate((el) => el.matches("dialog:modal :is(textarea, input:not([type]), input[type=text], input[type=search], input[type=url], input[type=email], input[type=number])") && document.activeElement !== el)) await press(selector, o);
    return fill(selector, value, o);
  };
}

// a page's loads, sleeps, actions and calls into it told in the run's wait ledger (wait_ledger.mjs)
const ACTS = ["click", "dblclick", "fill", "press", "check", "uncheck", "setInputFiles", "selectOption", "tap", "type", "hover", "dragAndDrop", "focus"];
function ledgered(page) {
  const as = (target, names, how) => { for (const name of names) { const f = target[name].bind(target); target[name] = (...a) => how(name, () => f(...a), a); } };
  as(page, ["goto", "reload", "goBack", "goForward"], (m, f) => timed("load", f, m));
  as(page, ["waitForTimeout"], (m, f) => timed("sleep", f, m));
  // its bound as Playwright reads it: the options last, or its own default
  as(page, ["waitForFunction", "waitForSelector"], (m, f, a) => waitedOn(page, "page-wait", f, m, a[m === "waitForSelector" ? 1 : 2]?.timeout ?? 30000));
  as(page, ACTS, (m, f) => stepped(page, "act", f, m));
  as(page.mouse, ["click", "dblclick", "down", "up", "move", "wheel"], (m, f) => stepped(page, "act", f, "mouse." + m));
  as(page.keyboard, ["press", "type", "insertText", "down", "up"], (m, f) => stepped(page, "act", f, "keyboard." + m));
  as(page, ["evaluate", "evaluateHandle", "$eval", "$$eval", "screenshot"], (m, f) => stepped(page, "evaluate", f, m));
  as(page, ["close"], (m, f) => timed("open", f, m));
}

// what a driver asks the browser of a page through DevTools (its metrics, a collection), told as its calls into the page
function devtoolsLedgered(ctx) {
  const open = ctx.newCDPSession.bind(ctx);
  ctx.newCDPSession = async (target) => {
    const session = await open(target), send = session.send.bind(session);
    session.send = (...a) => stepped(target, "evaluate", () => send(...a), "cdp:" + a[0]);
    return session;
  };
}

// a page whose process died: said as it happens, where a later step only finds the page gone
const crashesHeard = (page) => page.on("crash", () => said("crash", "the page's process died", page.url()));

// How the browser is launched. Chromium takes the outside server's certificate for a page when its context says so,
// and for a service worker's own requests only when the whole browser does.
// A driver counting the page's calls of a function (store_cells.mjs) has V8 keep each function's counts from its first
// call: V8 counts the calls of a function only once it has made room for its feedback, which it makes lazily, so a
// handler called once in a while can run uncounted.
const TRUSTING = ENGINE === "chromium" ? ["--ignore-certificate-errors"] : [];
let countingCalls = false;
export const countsCalls = () => { countingCalls = true; };
const launching = (options = {}) => ({ ...LAUNCH, ...options, args: [...(LAUNCH.args || []), ...(options.args || []), ...TRUSTING,
  ...(countingCalls && ENGINE === "chromium" ? ["--js-flags=--no-lazy-feedback-allocation"] : [])] });

// a context's outside server, which turns away what no fake answers
const opening = () => outsideServer({ left: (href) => said("request", "left this machine: " + href), cutAs: (href, name) => cuts.set(href, name) });

export async function launch(pw, options = {}) {
  const browser = await timed("launch", () => pw[ENGINE].launch(launching(options)), "launch"), world = {};
  worlds.set(browser, world);
  const newContext = browser.newContext.bind(browser);
  const opened = [];
  browser.newContext = async (o) => { const outside = await opening(), ctx = await install(await timed("open", () => newContext({ ...o, ...outside.contextOptions }), "newContext"), world, outside); opened.push(ctx); return ctx; };
  closesHeard(browser);
  const shut = browser.close.bind(browser);
  browser.close = (...a) => { for (const ctx of opened) { closing.add(ctx); for (const page of ctx.pages()) leaving.add(page); } return shut(...a); };
  // a page of its own context, which closes with it, as Playwright's own newPage
  browser.newPage = async (o) => {
    const ctx = await browser.newContext(o), page = await ctx.newPage();
    page.once("close", () => ctx.close().catch(() => {}));
    return page;
  };
  return browser;
}

// a browser's Google, before any of its contexts opens: {drive, signIn}, the fakes' own (fakes/google_drive.mjs,
// fakes/google_sign_in.mjs)
const worlds = new WeakMap();
// the outside systems' state a browser's contexts share (world.mjs says it in a test's terms)
export const worldOf = (browser) => worlds.get(browser);
export const googleOf = (browser) => ({ drive: driveIn(worlds.get(browser)), signIn: signInIn(worlds.get(browser)) });
export const siteOf = (browser) => ({ settings: settingsIn(worlds.get(browser)), studies: studiesIn(worlds.get(browser)) });

// Playwright's WebKit empties the cache storage of a throwaway context on every reload, where Safari keeps it, so a
// test of what the page keeps on this device needs a profile of its own; world: the outside systems it shares, a world
// of its own unless given one (world.mjs gives its own)
export const keptContext = async (pw, options, world = {}) => {
  const outside = await opening();
  return install(await timed("launch", () => pw[ENGINE].launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "kept-")), { ...launching(options), ...outside.contextOptions })), world, outside);
};

// every message the page's status line shows is short (req/shell/status-bar/short): a longer one is a warning, which fails the run as
// any other does; Python's own words of an error, which no one wrote for the line, are let by
const SHORT_STATUS = () => {
  const LONGEST = 60;
  let last = "";
  addEventListener("DOMContentLoaded", () => {
    const line = document.querySelector("#status");
    if (!line) return;
    new MutationObserver(() => {
      const text = line.textContent;
      if (text === last || text.startsWith("Error: ")) return;
      last = text;
      if (text.length > LONGEST) console.warn(`the status line says more than ${LONGEST} characters: ${text}`);
    }).observe(line, { childList: true, characterData: true, subtree: true });
  });
};

// What the browser and the page say of a request the network does not carry, offline: the browser's line for the
// failed load, the words each engine's fetch() rejects with, and the page's own for a Drive request it gave up as the
// network went, which the page's own warnings repeat.
export const NETWORK_GONE = /ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|Load failed|Offline: no internet/;

// the contexts open now
const live = new Set();
// what a stalled wait looks at, and how it is said (stalls.mjs): every open page of the site's, never another's window
// (Google's sign-in, blank as it opens), which a look could disturb
const ofTheSite = (p) => { const u = new URL(p.url()); return /^https?:$/.test(u.protocol) && !offSite(u); };
stallSources.pages = () => [...live].flatMap((c) => c.pages()).filter((p) => !p.isClosed() && !leaving.has(p) && ofTheSite(p));
stallSources.say = (text) => said("stall", text);
// Every page of the site's still open has ended the work it was doing: what a case set off says its warnings and
// errors while the case's declaration still stands, not into the case after it. A page a case leaves working for good
// (an answer its stand-in holds) fails the case, naming the work.
export async function atRest() {
  for (const ctx of live) {
    for (const page of ctx.pages()) {
      if (page.isClosed() || leaving.has(page) || closing.has(ctx)) continue;
      if (!await page.evaluate(() => !!window.shellForTests?.work).catch(() => false)) continue;
      await idle(page, { timeout: STEP }).catch(async (e) => {
        if (page.isClosed() || leaving.has(page)) return;
        const doing = await page.evaluate(() => window.shellForTests?.work.doing).catch(() => null);
        if (!doing) return;
        throw new Error(`the case ended with its page still working (${doing.join(", ") || e.message.split("\n")[0]}): end the case once that work has, or release what holds it`);
      });
    }
  }
}

// In each page: its calls to the outside systems now on their way (a library's download is not one), kept where
// idle() reads them beside the page's own count of its work. A call ends here before the page's code takes its answer.
// the page explains a control only through its own help (req/shell/help): an element of the site's pages given a
// native tooltip, a title attribute, or a help reading "undefined", says so as an error, which fails the run unless its
// case expected it. A <meta>'s title is no tooltip.
const NO_NATIVE_TOOLTIP = () => {
  if (location.protocol === "about:" || !/^\/(web|studies)\//.test(location.pathname)) return;
  const say = (el) => {
    if (el.nodeType === 1 && el.getAttribute("data-help") === "undefined") console.error(`help reading "undefined": <${el.localName}${el.id ? "#" + el.id : ""}>`);
    if (el.nodeType !== 1 || !el.hasAttribute("title") || el.localName === "meta") return;
    console.error(`native tooltip: <${el.localName}${el.id ? "#" + el.id : ""}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}> title="${el.getAttribute("title")}"`);
  };
  const watch = () => {
    document.querySelectorAll("[title], [data-help]").forEach(say);
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "attributes") say(r.target);
        else for (const a of r.addedNodes) if (a.nodeType === 1) { say(a); a.querySelectorAll("[title], [data-help]").forEach(say); }
      }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["title", "data-help"] });
  };
  if (document.documentElement) watch(); else document.addEventListener("DOMContentLoaded", watch, { once: true });
};
// the page draws again only what changed (req/shell/rendering/no-rebuild): a part of the page it takes away and puts back
// the same, in one go, is drawn anew for nothing, an image in it loading again and showing what stands in for it meanwhile.
// Such a rebuild says so as an error, which fails the run unless its case expected it; a container marked
// data-redraws (its reason said where the page marks it) is one the page rebuilds on purpose. The same is markup equal
// but for which parts are hidden, which an image's load decides; a node moved is no rebuild. Run with REBUILD_STACKS=1,
// the error names the code that last changed that part's parent.
const NO_REBUILD = (stacks) => {
  if (location.protocol === "about:" || !/^\/(web|studies)\//.test(location.pathname)) return;
  const print = (el) => el.outerHTML.replace(/\shidden(="[^"]*")?/g, "");
  const named = (el) => `<${el.localName}${el.id ? "#" + el.id : ""}${typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).join(".") : ""}>`;
  const changedBy = new WeakMap();
  if (stacks) {
    const by = (parent) => { if (parent) changedBy.set(parent, [...(changedBy.get(parent) || []).slice(-1), new Error().stack.split("\n").slice(3, 9).map((l) => l.trim()).join(" < ")]); };
    for (const name of ["replaceChildren", "append", "prepend", "appendChild", "insertBefore", "replaceChild", "insertAdjacentElement", "insertAdjacentHTML"]) {
      for (const proto of [Element.prototype, Node.prototype, DocumentFragment.prototype]) {
        const f = Object.getOwnPropertyDescriptor(proto, name)?.value;
        if (f) proto[name] = function (...a) { by(this); return f.apply(this, a); };
      }
    }
    for (const name of ["replaceWith", "before", "after", "remove"]) {
      const f = Element.prototype[name];
      Element.prototype[name] = function (...a) { by(this.parentNode); return f.apply(this, a); };
    }
    for (const [proto, name, parent] of [[Element.prototype, "innerHTML", (el) => el], [Node.prototype, "textContent", (el) => el], [Element.prototype, "outerHTML", (el) => el.parentNode]]) {
      const d = Object.getOwnPropertyDescriptor(proto, name);
      Object.defineProperty(proto, name, { ...d, set(v) { by(parent(this)); d.set.call(this, v); } });
    }
  }
  const watch = () => new MutationObserver((records) => {
    const byParent = new Map();
    for (const r of records) {
      if (r.type !== "childList" || r.target.closest?.("[data-redraws]")) continue;
      const at = byParent.get(r.target) || { gone: [], came: [] };
      byParent.set(r.target, at);
      for (const n of r.removedNodes) if (n.nodeType === 1) at.gone.push(n);
      for (const n of r.addedNodes) if (n.nodeType === 1) at.came.push(n);
    }
    for (const [parent, { gone, came }] of byParent) {
      if (!gone.length || !came.length || !parent.isConnected) continue;
      const left = gone.filter((n) => !came.includes(n)).map(print);
      const again = came.filter((n) => n.isConnected && !gone.includes(n) && left.includes(print(n)));
      if (again.length) console.error(`rebuilt the same: ${again.length} of ${named(parent)}'s ${named(again[0])}, taken away and put back as they were${changedBy.has(parent) ? ", by " + changedBy.get(parent).join(" ; after ") : ""}`);
    }
  }).observe(document.documentElement, { subtree: true, childList: true });
  if (document.documentElement) watch(); else document.addEventListener("DOMContentLoaded", watch, { once: true });
};
// each call its own entry, numbered: two calls to one address at once (two batches) are two on their way until each ends
const ON_THE_WIRE = () => {
  const ask = window.fetch, wire = (window.callsOnTheWire = new Set());
  let n = 0;
  window.fetch = function (what, init) {
    const asked = ask.call(this, what, init);
    try {
      const to = new URL(String(what?.url ?? what), location.href);
      if (to.origin !== location.origin && /^https?:$/.test(to.protocol) && to.host !== "cdn.jsdelivr.net") {
        const call = `${(init?.method ?? what?.method ?? "GET").toUpperCase()} ${to.href} #${++n}`, end = () => wire.delete(call);
        wire.add(call);
        asked.then(end, end);
      }
    } catch { /* no address to read: the page's own failure to say */ }
    return asked;
  };
};

// the page's calls to what the browser keeps for it alone (Cache Storage, a body read out of it, the storage estimate),
// each counted until it ends: answered by the browser, never by a fake, so no test holds one, and while one is under way
// the page's work waiting on it is moving, however long a loaded machine takes (stalls.mjs). callsUncounted: those that
// ended with the page counting no work, so that what they were waited for could come after it said it was at rest, each as
// the call and the page's lines that made it, the innermost first; idle() fails on one (page_until.mjs). Only a call
// nothing waits for, persist(), which asks the person, is never one
const ON_THE_DEVICE = () => {
  let under = 0;
  const uncounted = (window.callsUncounted = new Set());
  Object.defineProperty(window, "callsOnTheDevice", { get: () => under });
  const count = (proto, names) => {
    for (const name of names) {
      const own = proto?.[name];
      if (typeof own !== "function") continue;
      proto[name] = function (...a) {
        const asked = own.apply(this, a);
        if (!(asked instanceof Promise)) return asked;
        under++;
        const made = new Error();
        const end = () => {
          under--;
          if (window.shellForTests?.work.busy === false && name !== "persist") {
            const by = [...made.stack.matchAll(/\/((?:web|studies)\/[^\s?:)]+\.js)[^\s:)]*:(\d+)/g)].slice(0, 3).map((m) => `${m[1]}:${m[2]}`);
            if (by.length) uncounted.add(`${name} by ${by.join(" < ")}`);
          }
        };
        asked.then(end, end);
        return asked;
      };
    }
  };
  count(window.CacheStorage?.prototype, ["open", "match", "has", "keys", "delete"]);
  count(window.Cache?.prototype, ["match", "matchAll", "keys", "put", "add", "addAll", "delete"]);
  count(window.Response?.prototype, ["blob", "arrayBuffer", "text", "json", "formData", "bytes"]);
  count(window.StorageManager?.prototype, ["estimate", "persist", "persisted"]);
  count(window.Blob?.prototype, ["arrayBuffer", "text", "bytes"]);
  count(window.SubtleCrypto?.prototype, ["digest"]);
  count(window.HTMLImageElement?.prototype, ["decode"]);
  count(window, ["createImageBitmap"]);
};

// A fake's knob a test turns as a plain step, which cannot wait: turned under work a page has under way, the work
// meets the change at a moment no test chose, so it is said, and fails the run unless the case declares it. A knob
// that is a function is wrapped, any other watched as it is set.
const watchedKnobs = new WeakMap();
function underWork(fake, knob, what) {
  if (watchedKnobs.get(fake)?.has(knob)) return;
  watchedKnobs.set(fake, (watchedKnobs.get(fake) || new Set()).add(knob));
  const turned = () => {
    for (const ctx of live) {
      for (const page of ctx.pages()) {
        if (page.isClosed() || leaving.has(page) || closing.has(ctx)) continue;
        const e = { late() {} };
        e.done = page.evaluate(() => window.shellForTests?.work.doing).then((doing) => {
          if (doing?.length) said("world", `${what} changed while the page was working (${doing.join(", ")}): wait for idle(page) first, or hold the answer that work waits on`);
        }, () => {}).finally(() => reading.delete(e));
        reading.add(e);
      }
    }
  };
  if (typeof fake[knob] === "function") {
    const turn = fake[knob].bind(fake);
    fake[knob] = (...a) => { turned(); return turn(...a); };
    return;
  }
  let now = fake[knob];
  Object.defineProperty(fake, knob, { get: () => now, set: (v) => { if (v !== now) turned(); now = v; }, enumerable: true, configurable: true });
}

// Runs during(), the case that makes the page warn or err: the messages matching pattern meanwhile are expected, and
// none matching it fails the case, unless maybe: for one that comes only when work in the background is under way as
// the case acts (a download the network's going cuts short). A loose pattern, a word or two, so a rewording leaves the
// test as it is.
export async function expecting(pattern, during, { maybe = false } = {}) {
  const d = { pattern, seen: 0 };
  declared.add(d);
  let result;
  try { result = await during(); await atRest(); await allHeard(); } finally { declared.delete(d); }
  if (!d.seen && !maybe) throw new Error(`expected a warning or error matching ${pattern}, and none came`);
  return result;
}

// stopped by its test at the test's bound: the run ends as a failed one, saying what the page did lately
process.on("SIGTERM", () => { console.error("stopped by its test, still running"); process.exit(1); });

process.on("exit", (code) => {
  writeLedger();
  for (const e of [...reading]) { reading.delete(e); e.late(); }
  if (unexpected.length) {
    process.stderr.write(`\n${unexpected.length} warning(s) or error(s) no case expected:\n` + [...new Set(unexpected)].map((l) => "  " + l).join("\n") + "\n");
    if (code === 0) process.exitCode = 1;
  }
  if ((process.exitCode || code) && lately.length) {
    process.stderr.write(`\nthe last ${lately.length} things the page and the browser did before the run ended (${ENGINE}):\n` + lately.map((l) => "  " + l.text.replace(/\n/g, "\n    ") + (l.times > 1 ? ` (${l.times} times)` : "")).join("\n") + "\n");
  }
});
