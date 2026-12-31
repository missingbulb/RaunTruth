// Drives one case of the harness itself (req/checks/clean-console) on a page of its own, which writes what CASE
// names: the calls idle makes into a page at rest, a warning nobody declared, one declared, one of values that are not strings, a load refused or failed, what
// led up to a failure, a declaration nothing answers, an uncaught error, a request
// leaving the machine, a library from jsDelivr, Python's files from it, a test's setup reading storage, Google's Drive and sign-in, the fakes while offline, the
// deploy's variables, a study's edits, a test's own route answering what a fake does, a body posted to a test's own answer, and a wait in the page that
// holds or never does, and a call to the browser that never answers, bounded. Prints what the page saw; the harness
// decides the exit. Several cases run one after the other, each in a world and on a page of its own, after a line
// naming it; a browser is launched only for a case that has a page.
//   node web-tests/harness_driver.mjs CASE...
// How it works: the harness is the subject, so each case works it from below: a page of the test's own makes the
// warnings, failures, requests and waits a case names, the fakes are built and held by hand, the page's work is set in
// it directly, and the harness's own verdict, its exit and stderr, is what test_harness.py reads, cases expected to
// fail among them. Several cases share one run, so one launch serves them all.
import path from "node:path";
import { pw, launch, expecting, siteOf, worldOf, check, mustHold } from "./harness.mjs";
import { googleDrive } from "./fakes/google_drive.mjs";
import { signIn } from "./fakes/google_sign_in.mjs";
import { ENGINE } from "./engine.mjs";
import { until, idle, untilHeard } from "./page_until.mjs";
import { held } from "./held.mjs";
import { bounded } from "./page_bound.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { NEVER, BRIEF } from "./deadlines.mjs";
import { PYODIDE } from "../web/study/python_files.js";

const cases = process.argv.slice(2);
// a heavy file of Python itself, one of its package wheels, and a light one: the light one is always whole
const PY = ["pyodide.asm.wasm", "python_stdlib.zip", "numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl", "pyodide-lock.json"].map((f) => PYODIDE + f);
const { origin, server } = await serveSite({
  // an answer still on its way as the page leaves
  "/slow": async () => { await new Promise((ok) => setTimeout(ok, 3000)); return { type: "text/plain", body: "late" }; }, // waits on purpose (no event): an answer the page's leaving cuts
  "/echo": async (q) => { const parts = []; for await (const part of q) parts.push(part); return { type: "text/plain", body: Buffer.concat(parts) }; },
  "/": (q, u) => (/study\.json$/.test(u) ? { type: "application/json", body: '{"id": "served"}' }
    : /missing/.test(u) ? null : { type: "text/html", body: "<!doctype html><title>harness</title>" }),
});
// the case's browser, world and page, each case's own but the browser
let browser, w, page;
const warn = () => page.evaluate(() => console.warn("the thing went wrong"));
// in the page: work of its own under way for ms, or until the test calls finishWork() where ms is null, counted as the
// site's pages count theirs
const working = (ms) => {
  const work = { pending: 1, started: 1, doing: ["a save on its way"] };
  window.shellForTests = { work };
  window.finishWork = () => { work.pending = 0; work.doing = []; };
  if (ms !== null) setTimeout(window.finishWork, ms); // waits on purpose (no event): the work's own end, after the test's next step
};
const got = (u) => page.evaluate((u) => fetch(u).then((r) => r.text()), u);
// the page's work under way, waiting on a Drive call the test holds (call) or on nothing, and done set once timer ms have
// passed on a deadline of the page's where timer is given; then wait, saying how long it took and how it ended. The work
// ends once its call has been answered
async function holding(call, wait, timer = null) {
  const drive = googleDrive(page.context()), kept = held();
  drive.hold = () => kept.hold();
  await page.evaluate(([call, timer]) => {
    window.shellForTests = { work: { pending: 1, started: 1, doing: [call ? "a listing" : "a save on its way"] } };
    window.called = call && fetch("https://www.googleapis.com/drive/v3/files?q=slow", { headers: { authorization: "Bearer nobody" } }).catch(() => 0);
    if (timer) window.realWorldClock.real.setTimeout(() => { window.done = true; }, timer); // waits on purpose (no event): a deadline of the page's, kept as its pacing keeps one
  }, [call, timer]);
  if (call) await kept.asked;
  const t0 = Date.now();
  try { console.log("ended: " + await wait()); } catch (e) { console.log("ended: " + String(e.message).split("\n")[0]); } finally {
    console.log("waited " + (Date.now() - t0));
    drive.hold = () => null; kept.release();
    await expecting(/status of 401/, () => page.evaluate(async () => { await window.called; shellForTests.work.pending = 0; shellForTests.work.doing = []; }), { maybe: true });
  }
}
// the page's work under way for 3 s on what the browser keeps for it alone, its Cache Storage read entry by entry as
// the Storage tab reads it, with no call on the wire, no timer and nothing on the page changing; then the wait, as holding's
async function readingStorage(wait) {
  await page.evaluate(async () => {
    const work = { pending: 1, started: 1, doing: ["a listing of what this device keeps"] };
    window.shellForTests = { work };
    const kept = await caches.open("acme-kept");
    await kept.put("/acme-kept", new Response("x".repeat(100000)));
    const end = performance.now() + 3000;
    (async () => {
      while (performance.now() < end) await (await kept.match("/acme-kept")).blob();
      window.done = true; work.pending = 0; work.doing = [];
    })();
  });
  const t0 = Date.now();
  try { console.log("ended: " + await wait()); } catch (e) { console.log("ended: " + String(e.message).split("\n")[0]); } finally {
    console.log("waited " + (Date.now() - t0));
  }
}
// a file of the page's reading the kept files, its work counted or not
const waitedFor = async (counted) => {
  await page.route("**/web/planted.js", (r) => r.fulfill({ contentType: "text/javascript", body: "caches.keys().then(() => answered());" }));
  await page.evaluate((counted) => {
    window.shellForTests = { work: { pending: +counted, busy: counted, started: 0, doing: [] } };
    window.answered = () => { Object.assign(shellForTests.work, { pending: 0, busy: false }); window.over = true; };
    document.head.append(Object.assign(document.createElement("script"), { src: "/web/planted.js" }));
  }, counted);
  await page.waitForFunction(() => window.over);
  await idle(page);
};

const CASES = {
  // a wait nothing left can end (req/checks/test-waits/stalls): the test holding the call the page's work waits on, or
  // the page's work waiting on nothing on its way; and one a page timer ends, with and without a call held
  stallheld: () => holding(true, () => until(page, () => window.never)),
  stallheard: () => holding(true, () => untilHeard(() => false, () => new Promise(() => {}))),
  stallwork: () => holding(false, () => until(page, () => window.never)),
  stalltimer: () => holding(false, () => until(page, () => window.done), 3000),
  stallheldtimer: () => holding(true, () => until(page, () => window.done), 3000),
  // the page's work reading what this device keeps, for longer than a stall's 2 s: the browser answering it is no stall
  stallstorage: () => readingStorage(() => until(page, () => window.done)),
  settings: async () => {
    console.log("unset: " + (await got("/web/config.js")).slice(0, 15));
    siteOf(browser).settings.env = { GOOGLE_API_KEY: "the-key", GOOGLE_CLIENT_ID: "the-client" };
    console.log("set: " + await got("/web/config.js"));
  },
  studies: async () => {
    siteOf(browser).studies.edit("acme", (m) => ({ ...m, stage: "PreGT" }));
    console.log("study: " + await got("/studies/acme/study.json") + " other: " + await got("/studies/other/study.json"));
  },
  ownroute: async () => {
    await page.route("**/web/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: "window.RAUNTRUTH_CONFIG = {};" }));
    console.log(await got("/web/config.js"));
  },
  // a failed check fails the run, whatever the test sets its exit code to
  failedcheck: async () => { check(true, "a check that held"); check(false, "a check that did not", { seen: 1 }); process.exitCode = 0; },
  musthold: async () => { mustHold(true, "a check that held"); mustHold(false, "a check the rest needs", { seen: 2 }); check(true, "a check after it"); },
  undeclared: warn,
  declared: () => expecting(/went wrong/, warn),
  // values that are not strings, said as what they hold
  values: () => page.evaluate(() => console.warn("the thing went wrong:", new RangeError("too far"), { left: 3 })),
  // a load the server refuses and one that fails, each declared in the same words on every engine
  refused: async () => {
    await expecting(/status of 404/, () => page.evaluate(() => fetch("/missing").then((r) => r.status)));
    await page.route("**/cut", (r) => r.abort("failed"));
    await expecting(/ERR_FAILED/, () => page.evaluate(() => fetch("/cut").catch(() => 0)));
  },
  // Drive answering nothing to many requests at once: Firefox words a few of the cut ones as answers with a doubled
  // header, each told a while after the request has failed
  cutmany: async () => {
    googleDrive(page.context()).outage = "down";
    const ROUNDS = 10, AT_ONCE = 20, blocked = [];
    page.on("console", (m) => { if (/Cross-Origin Request Blocked/.test(m.text())) blocked.push(m.text()); });
    await expecting(/ERR_FAILED/, async () => {
      let failed = 0;
      // a call into the page for each round: in one call for them all, Firefox words every one right
      for (let round = 0; round < ROUNDS; round++) failed += await page.evaluate(async ([round, n]) => (await Promise.all(Array.from({ length: n }, (_, i) =>
        fetch(`https://www.googleapis.com/drive/v3/files?q=${round}-${i}`, { headers: { authorization: "Bearer nobody" } }).then(() => 0, () => 1)))).reduce((a, b) => a + b), [round, AT_ONCE]);
      console.log("failed " + failed);
      if (ENGINE === "firefox") await check(await untilHeard(() => blocked.length === failed, () => page.waitForEvent("console")), "Firefox tells of each", blocked.length);
      console.log("as a doubled header " + blocked.filter((t) => /Multiple CORS header/.test(t)).length);
    });
  },
  // an answer that came, its header doubled, is no cut request
  doubledheader: async () => {
    const other = await serveSite({ "/twice": () => ({ type: "text/plain", body: "x", headers: { "access-control-allow-origin": ["*", "*"] } }) });
    // the browser's own error: the harness's line of what the page is doing names the address too
    const told = page.waitForEvent("console", (m) => m.type() === "error" && /\/twice/.test(m.text()));
    try {
      console.log(await page.evaluate((u) => fetch(u).then(() => "read", () => "refused"), other.origin + "/twice"));
      await told;
    } finally { other.server.close(); }
  },
  // what came before a failure, of every kind, is printed with it
  lately: async () => { await page.evaluate(() => { console.log("a step the page took"); return fetch("/missing"); }); },
  unanswered: () => expecting(/went wrong/, async () => {}),
  // work the case set off, and left under way, says its warning after the case's own steps have ended
  outlives: () => expecting(/went wrong/, () => page.evaluate(() => {
    const work = { pending: 1, started: 1, doing: ["a save on its way"] };
    window.shellForTests = { work };
    setTimeout(() => { console.warn("the thing went wrong"); work.pending = 0; work.doing = []; }, 300); // waits on purpose (no event): the work's own answer, coming after the case's last step
  })),
  // the network going waits for work the page has under way, which then ends as it would have
  offlineafterwork: async () => {
    await page.evaluate(working, 300);
    await page.context().setOffline(true);
    console.log("as the network went, the page had " + await page.evaluate(() => shellForTests.work.pending) + " under way");
  },
  // the page sending itself elsewhere cuts what it had asked for, which it warns of as it goes: its leaving, said as
  // such however soon the warning comes, each of several times
  leftbyitself: async () => {
    for (let i = 0; i < 20; i++) {
      await Promise.all([page.waitForEvent("load"), page.evaluate(() => {
        fetch("/slow").catch((e) => console.warn("not read:", e));
        location.reload(); // visits again on purpose (a reload is the subject): the page leaving by its own doing
      })]);
    }
  },
  // a fake's answers changed under work the page has under way is said, as a mistake of the test's
  // the work ends by a step of the test's own, which the page runs after the harness has read what it was doing
  changedmidwork: async () => {
    await page.evaluate(working, null);
    googleDrive(page.context()).outage = "down";
    await page.evaluate(() => finishWork());
  },
  changedatrest: async () => { await page.evaluate(working, 0); await page.waitForFunction(() => shellForTests.work.pending === 0); googleDrive(page.context()).outage = "down"; },
  // a call to an outside system on its way while the page says it has no work under way is work it does not count
  uncounted: async () => {
    const drive = googleDrive(page.context()), kept = held();
    drive.hold = () => kept.hold();
    await page.evaluate(() => {
      window.shellForTests = { work: { pending: 0, started: 0, doing: [] } };
      fetch("https://www.googleapis.com/drive/v3/files?q=slow", { headers: { authorization: "Bearer nobody" } }).catch(() => 0);
    });
    await kept.asked;
    try { await idle(page); } finally { drive.hold = () => null; kept.release(); }
  },
  // and one the page counts, or one to the site itself, is not
  countedcall: async () => {
    await expecting(/status of 401/, async () => {
      await page.evaluate(() => {
        const work = { pending: 1, started: 1, doing: ["a listing"] };
        window.shellForTests = { work };
        fetch("https://www.googleapis.com/drive/v3/files?q=slow", { headers: { authorization: "Bearer nobody" } }).catch(() => 0).then(() => { work.pending = 0; work.doing = []; });
        fetch("/").catch(() => 0);
      });
      await idle(page);
    });
  },
  // the page's file waits for what the browser keeps, counted as its work or not, and rests once it is answered
  countedwait: () => waitedFor(true),
  uncountedwait: () => waitedFor(false),
  // the page went to a new document between the wait seeing the old one at rest and the next read, the new one's shell
  // not yet there, as a click that navigates leaves it on WebKit (missingbulb/RaunTruth#1467): idle waits for the new
  // document's work, never failing on the shell's absence
  newdocument: async () => {
    await page.evaluate(() => {
      const work = { started: 1, doing: [] };
      Object.defineProperty(work, "pending", { get() {
        queueMicrotask(() => {
          delete window.shellForTests;
          setTimeout(() => { window.shellForTests = { work: { pending: 0, started: 7, doing: [] } }; }, 300); // waits on purpose (no event): the new document's shell comes after the wait has looked
        });
        return 0;
      } });
      window.shellForTests = { work };
    });
    await idle(page);
    console.log("settled on started " + await page.evaluate(() => shellForTests.work.started));
  },
  // a page at rest: how many calls into it idle makes
  idlecalls: async () => {
    await page.evaluate(() => { window.shellForTests = { work: { pending: 0, started: 1, doing: [] } }; });
    let n = 0;
    for (const m of ["evaluate", "waitForFunction"]) { const f = page[m].bind(page); page[m] = (...a) => { n++; return f(...a); }; }
    await idle(page);
    console.log("idle called the page " + n);
  },
  // a run that never ends, stopped by its test
  hangs: async () => { console.log("ok: a step before the hang"); await page.evaluate(() => { console.log("a step the page took"); }); await page.waitForFunction(() => window.never, null, { timeout: NEVER }); },
  uncaught: () => page.evaluate(() => { setTimeout(() => { throw new Error("thrown by the page"); }); return new Promise((ok) => setTimeout(ok, 50)); }), // waits on purpose (no event): the page's own throw, a task after
  offsite: async () => console.log(await page.evaluate(() => fetch("https://acme.example/x").then((r) => "reached " + r.status, () => "turned away"))),
  // a worker's failed request leaves no line in the console of its own
  offsiteworker: async () => console.log(await page.evaluate(() => new Promise((ok) => {
    const w = new Worker(URL.createObjectURL(new Blob(['fetch("https://acme.example/x").then((r) => postMessage("reached " + r.status), () => postMessage("turned away"))'], { type: "text/javascript" })));
    w.onmessage = (e) => ok(e.data);
  }))),
  setup: async () => {
    const ctx = await browser.newContext();
    await ctx.addInitScript((v) => localStorage.setItem("seeded", v), "yes");
    const p = await ctx.newPage();
    await w.device().on(ctx).visits("/", { in: p, until: "none" });
    console.log("seeded " + await p.evaluate(() => localStorage.getItem("seeded")));
  },
  drive: async () => {
    const drive = googleDrive(page.context()), google = signIn(page.context());
    const open = drive.folder({ name: "Open", access: "public" }), closed = drive.folder({ name: "Closed", access: "private" });
    drive.file({ name: "a.png", parent: open.id, bytes: Buffer.from("png bytes") });
    drive.file({ name: "b.png", parent: closed.id, bytes: Buffer.from("secret") });
    const { token } = google.signedIn({ email: "ada@acme.example" });
    // the refusals asked for, as the browser reports each failed load
    const seen = await expecting(/status of 40[134]/, () => page.evaluate(async ([open, closed, token]) => {
      const API = "https://www.googleapis.com/drive/v3/files", q = (id) => "?q=" + encodeURIComponent(`'${id}' in parents and trashed = false`) + "&fields=files(id,name,sha256Checksum)";
      const status = async (url, init) => (await fetch(url, init)).status;
      const byKey = await (await fetch(API + q(open) + "&key=k")).json();
      const bytes = await (await fetch(`${API}/${byKey.files[0].id}?alt=media&key=k`, { headers: { range: "bytes=0-2" } })).text();
      return { listed: byKey.files.map((f) => f.name + (f.sha256Checksum ? "+sha" : "")), piece: bytes, closedByKey: await status(API + q(closed) + "&key=k"),
        closedByToken: await status(API + q(closed), { headers: { authorization: "Bearer " + token } }),
        stranger: await status(API + q(open), { headers: { authorization: "Bearer nobody" } }), nothing: await status(API + q(open)) };
    }, [open.id, closed.id, token]));
    console.log("drive " + JSON.stringify(seen));
  },
  signin: async () => {
    const google = signIn(page.context());
    const seen = await page.evaluate(async () => {
      await new Promise((ok) => document.head.append(Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", onload: ok })));
      const t = await new Promise((ok) => google.accounts.oauth2.initTokenClient({ client_id: "c", scope: "openid", callback: ok }).requestAccessToken({ prompt: "" }));
      const auth = { authorization: "Bearer " + t.access_token };
      const who = await (await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: auth })).json();
      const body = "--b\r\ncontent-type: application/json\r\n\r\n" + JSON.stringify({ name: "rauntruth-settings.json", parents: ["appDataFolder"] }) + "\r\n--b\r\ncontent-type: application/json\r\n\r\n{\"theme\":\"dark\"}\r\n--b--";
      await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", { method: "POST", headers: { ...auth, "content-type": "multipart/related; boundary=b" }, body });
      const list = await (await fetch("https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=" + encodeURIComponent("name = 'rauntruth-settings.json'"), { headers: auth })).json();
      const kept = await (await fetch(`https://www.googleapis.com/drive/v3/files/${list.files[0].id}?alt=media`, { headers: auth })).text();
      return { email: who.email, kept };
    });
    console.log("signin " + JSON.stringify({ ...seen, asked: google.asked.length, loads: google.scriptLoads }));
  },
  offline: async () => {
    await page.context().setOffline(true);
    console.log(await page.evaluate(() => fetch("https://cdn.jsdelivr.net/npm/libheif-js@1.19.8/package.json").then(() => "reached", () => "unreachable")));
  },
  posted: async () => console.log(await page.evaluate(() => fetch("/echo", { method: "POST", body: "the page's body" }).then((r) => r.text()))),
  cdn: async () => console.log(await page.evaluate(() => fetch("https://cdn.jsdelivr.net/npm/libheif-js@1.19.8/package.json").then((r) => r.json()).then((j) => "served " + j.version))),
  // Python's heavy files as the fake serves them to a device, and to one whose case keeps Python
  python: async () => {
    const sizes = (p) => p.evaluate((u) => Promise.all(u.map((f) => fetch(f).then((r) => r.arrayBuffer()).then((b) => b.byteLength > 0))), PY);
    const keeping = await w.device().keepsPython().visits("/", { until: "none" });
    console.log("python " + JSON.stringify({ plain: await sizes(page), keeping: await sizes(keeping) }));
  },
  untilgives: async () => {
    await page.evaluate(() => setTimeout(() => { window.answer = { n: 42 }; }, 200)); // waits on purpose (no event): the value comes after the wait starts
    console.log("gave " + JSON.stringify(await until(page, () => window.answer)));
  },
  // a call to the browser that never answers trips its bound, naming the call and saying where the page stood: on a
  // page that still answers, its address, its document's state, its text and its work under way
  boundtrips: async () => {
    await page.setContent("<p>the text the page shows</p>");
    await page.evaluate(working, null);
    try { await bounded("the popup() evaluate", () => page.evaluate(() => new Promise(() => {})), { page, timeout: BRIEF }); } catch (e) { console.log(e.message); }
    try { await bounded("the device's newPage", () => new Promise(() => {}), { timeout: BRIEF }); } catch (e) { console.log(e.message); }
  },
  // and on a page that answers nothing (its script never yields), says so rather than wait on the page in turn
  boundstuck: async () => {
    page.evaluate(() => { for (;;); }).catch(() => {});
    try { await bounded("an evaluate on a stuck page", () => page.evaluate(() => 1), { page, timeout: BRIEF, look: BRIEF }); } catch (e) { console.log(e.message); }
  },
  untilthrows: async () => {
    try { await until(page, () => window.missing.field, null, { timeout: BRIEF }); } catch (e) { console.log(e.message); }
  },
};
// the cases that touch no page
const PAGELESS = new Set(["failedcheck", "musthold", "unanswered"]);
try {
  for (const which of cases) {
    console.log(`case: ${which}`);
    if (!PAGELESS.has(which)) {
      browser ??= await launch(pw);
      for (const ctx of browser.contexts()) await ctx.close();
      const shared = worldOf(browser);
      for (const k of Object.keys(shared)) delete shared[k];
      w = world(browser, origin);
      page = await w.device().visits("/", { until: "none" });
    }
    await CASES[which]();
  }
} finally { await browser?.close(); server.close(); }
