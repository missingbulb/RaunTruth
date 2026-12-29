// Checks req/shell/report/action-log's costs and promises on the log itself (web/base/client_log.js), in headless Chromium on
// a blank page of the site's, over the browser's own IndexedDB, its clock set by the test: a run of the same edit is one
// record; a storm of ten thousand events and hundreds of errors leaves the page's log within its budget and its errors
// within their number; the same error met again is counted, its first kept whole with its stack and what came before;
// a record past its days is gone at the next start; a second visit reads the first's last records under a line of their
// own, and the two pages' logs never meet; a code no one declared is not written; and a report's address stays within its
// budget however long the stack. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/client_log_driver.mjs
// How it works: the log's module, and the report's address maker, are imported into a blank page of the site's and
// called there under a clock the test passes in, as many times as a storm takes; what the log wrote is read straight
// from the browser's IndexedDB. The log is the subject, and its budgets are what is checked: no page of the site's
// runs, since a page would write its own lines among the test's.
import { testWorld, check, expecting } from "./world.mjs";

const w = await testWorld({ serves: { "/web/blank.html": "<!doctype html><meta charset=utf-8><title>blank</title>" } });
const page = await w.device().keepsItsLog().visits("/web/blank.html", { until: "none" });
let failed = false;
const holds = (ok, what, got) => { failed ||= !ok; check(ok, what, got); };

try {
  const got = await page.evaluate(async () => {
    const { clientLog, BUDGET, MAX_ERRORS, KEEP_DAYS, dbName } = await import(`${location.origin}/web/base/client_log.js`);
    const { problemUrl, URL_BUDGET } = await import(`${location.origin}/web/shell/problem_report.js`);
    let clock = Date.UTC(2026, 11, 1);
    const now = () => clock;
    const codes = { click: "Clicked “{v}”", "gt.act": "Edited the annotation: {v}", "gt.undo": "Undid an edit", "study.open": "Opened the study {v}" };
    // what a page's database holds: every record of every store, and its size as the log counts it
    const stored = (page) => new Promise((ok) => {
      const r = indexedDB.open(dbName(page));
      r.onsuccess = () => {
        const db = r.result, out = { bytes: 0 };
        const tx = db.transaction(["chunks", "errors", "meta"]);
        let left = 3;
        for (const s of ["chunks", "errors", "meta"]) tx.objectStore(s).getAll().onsuccess = (e) => {
          out[s] = e.target.result; out.bytes += e.target.result.reduce((a, x) => a + JSON.stringify(x).length, 0);
          if (!--left) { db.close(); ok(out); }
        };
      };
    });
    const out = {};

    // ---- a run of the same edit, one record; the counts hold every one ----
    let log = clientLog({ page: "study", codes, now });
    await log.ready;
    log.add("study.open", "teststudy");
    for (let i = 0; i < 100; i++) { clock += 300; log.add("gt.act", "move-vertex"); }
    log.add("gt.undo");
    await log.flush();
    const s1 = await stored("study");
    out.run = { recs: s1.chunks.flatMap((c) => c.recs), counts: Object.values(s1.meta.find((m) => m.weeks).weeks)[0], bytes: s1.bytes };

    // ---- a code no one declared ----
    const warned = console.warn; console.warn = () => {};
    log.add("typed.text", "SECRET-typed");
    console.warn = warned;
    out.rejected = log.lines(5).some((l) => l.includes("SECRET")) || JSON.stringify(log.usage()).includes("typed");

    // ---- a study's own codes: those its study.json declares, in its scope; any other refused ----
    log.study("acme", { "mark.add": "Added a mark of {v}" });
    const own = log.forStudy();
    own.log("mark.add", "kind-a");
    console.warn = () => {};
    own.log("mark.secret", "SECRET-study");
    console.warn = warned;
    out.study = { line: log.lines(1)[0], counts: Object.values(log.usage().weeks)[0], secret: log.lines(5).some((l) => l.includes("SECRET")) };

    // ---- the same error again, and what it keeps ----
    const boom = () => { try { null.x(); } catch (e) { return e; } };
    for (let i = 0; i < 500; i++) { clock += 10; log.error(boom(), { src: "page" }); }
    await log.flush();
    const s2 = await stored("study");
    out.repeat = s2.errors.map((e) => ({ n: e.n, stack: e.stack.split("\n").length, before: e.before.length, msg: e.msg }));
    out.repeatText = log.errorText(log.errors()[0]);
    out.unreported = log.unreported();
    await log.markReported();
    out.reported = log.unreported();

    // ---- a storm: ten thousand events, hundreds of distinct errors, the clock moving ----
    for (let i = 0; i < 10000; i++) {
      clock += 50;
      if (i % 3 === 0) log.add("click", `box.control-${i}`);
      else if (i % 3 === 1) log.add("gt.act", `kind-${i % 7}`);
      else log.add("gt.undo");
      if (i % 40 === 0) { clock += 7000; log.error(new Error(`failure number ${i} in step ${i % 13}`), { src: `place${i % 250}` }); }
      if (i % 500 === 0) await log.flush();
    }
    await log.flush();
    const s3 = await stored("study");
    out.storm = { bytes: s3.bytes, errors: s3.errors.length, chunks: s3.chunks.length, logBytes: log.bytes() };

    // ---- a second visit: the first's last lines, headed, after its own; then past its days, gone ----
    clock += 60_000;
    const second = clientLog({ page: "study", codes, now });
    await second.ready;
    second.add("study.open", "other");
    out.visit = second.lines(8);
    // ---- every visit the device keeps, whole, for the log's view; the counts as rows in words ----
    const visits = await second.visits();
    out.visits = { n: visits.length, newestFirst: visits[0].head.session === second.head.session, own: visits[0].lines.map((l) => l.text),
      earlier: visits[1]?.lines.length, order: visits[1] && visits[1].lines[0].t > visits[1].lines.at(-1).t };
    second.study("acme", { "mark.add": "Added a mark of {v}" });
    out.rows = second.usageRows();
    const setup = clientLog({ page: "setup", codes, now });
    await setup.ready;
    setup.add("click", "in setup");
    await setup.flush(); await second.flush();
    out.apart = { setup: (await stored("setup")).chunks.flatMap((c) => c.recs).map((r) => r.v), studyHasSetup: JSON.stringify((await stored("study")).chunks).includes("in setup") };
    clock += (KEEP_DAYS + 1) * 24 * 3600 * 1000;
    const third = clientLog({ page: "study", codes, now });
    await third.ready;
    const s4 = await stored("study");
    out.expired = { chunks: s4.chunks.length, errors: s4.errors.length, lines: third.lines(5) };
    // a visit whose first line is written before its start has read the visits before it: its own line is not one of theirs
    const quick = clientLog({ page: "study", codes, now });
    quick.add("study.open", "quick");
    await quick.flush(); await quick.ready;
    out.quick = quick.lines(8);

    // ---- the counts past the weeks kept: summed apart, so all time stays the whole ----
    const aged = clientLog({ page: "setup", codes, now });
    await aged.ready;
    for (let i = 0; i < 12; i++) { aged.add("gt.undo"); await aged.flush(); clock += 7 * 24 * 3600 * 1000; }
    out.aged = { usage: aged.usage(), row: aged.usageRows().find((r) => r.code === "gt.undo") };
    await aged.clear();

    // ---- the log as downloaded: one request's items in one record, and nothing a reader does not need ----
    aged.study("acme", { "mark.add": "Added a mark of {v}" });
    aged.add("click", "account.open"); clock -= 5000; aged.add("click", "tips.next");
    aged.add("study.open", ["list a (1)", "details b (2)"]); aged.add("study.open", ["list a (1)", "details b (2)"]);
    aged.forStudy().log("mark.add", "x");
    out.dump = (await aged.dump()).trim().split("\n").map((l) => JSON.parse(l));
    out.listed = aged.lines(2)[0];
    await aged.clear();

    // ---- a log kept in the earlier form: read in today's, the user's name in it gone ----
    await new Promise((ok) => {
      const r = indexedDB.open(dbName("setup"));
      r.onsuccess = () => {
        const tx = r.result.transaction(["chunks", "errors", "meta"], "readwrite");
        const head = { session: "early", page: "setup", at: clock - 1000, version: "1", browser: "x" };
        const recs = [{ q: 1, t: 5, s: "sh", c: "click", v: "“Ada Acme, signed in”" }, { q: 2, t: 5, s: "sh", c: "click", v: "“Storage” in Resource Usage" }];
        tx.objectStore("chunks").put({ s: "early", i: 0, head, recs, end: clock - 900 });
        tx.objectStore("errors").put({ fp: "page:e", session: "early", at: clock - 900, last: clock - 900, n: 1, s: "sh", src: "page", type: "Error", msg: "m", stack: "", cause: [], before: recs, head });
        tx.objectStore("meta").put({ life: { click: 9 }, weeks: { "2026-W40": { click: 4 } } }, "usage");
        tx.oncomplete = () => { r.result.close(); ok(); };
      };
    });
    const later = clientLog({ page: "setup", codes, now });
    await later.ready;
    out.early = { dump: await later.dump(), lines: later.lines(5), before: later.errorText(later.errors()[0]), usage: later.usage(), row: later.usageRows()[0] };

    // ---- a report's address: the budget, however long the stack and the lines ----
    const stack = Array.from({ length: 200 }, (_, i) => `    at fn${i} (https://example.test/web/study/very/long/path/module_${i}.js:${i}:${i})`).join("\n");
    const url = problemUrl({ repo: "o/r", browser: { text: "Chrome 153 on Linux (" + "x".repeat(300) + ")", supported: true }, state: [["Page", "Study page"], ["Study", "a".repeat(400)]],
      actions: Array.from({ length: 15 }, (_, i) => `12:00:0${i % 10} Clicked “some-dialog.a-control-with-a-fairly-long-name-number-${i}”`),
      errors: ["TypeError: x\nWhere: page\n" + stack, "Earlier: Error: y", "Earlier: Error: z"] });
    const q = new URL(url).searchParams;
    out.url = { length: url.length, budget: URL_BUDGET, cut: /Cut to fit/.test(q.get("actions")), error: (q.get("errors") || "").slice(0, 40), lines: (q.get("actions") || "").split("\n").length };
    out.short = problemUrl({ repo: "o/r", browser: { text: "Chrome", supported: true }, state: [], actions: ["a", "b"], errors: [] }).includes("Cut+to+fit");

    // ---- the log's write: the page's work while under way, never new work begun, so a rest it falls in goes on ----
    const { actionLog } = await import(`${location.origin}/web/base/action_log.js`);
    const { work } = await import(`${location.origin}/web/base/pending.js`);
    const pageLog = actionLog({ page: "study" });
    await pageLog.ready;
    pageLog.toldRed("Error: The study acme.json could not be read: 404");
    out.red = pageLog.lines(1)[0];
    await pageLog.flush();
    const begun = work.started;
    pageLog.add("report.open");
    out.write = { pending: work.pending, doing: work.doing };
    await pageLog.flush();
    out.write = { ...out.write, after: work.pending, begun: work.started - begun };
    return { out, BUDGET, MAX_ERRORS };
  });
  const { out, BUDGET, MAX_ERRORS } = got;
  // a device that refuses every write: the warning it gives starts no write of its own, so the page goes on
  out.refused = await expecting(/could not be written/, () => page.evaluate(async () => {
    const { clientLog } = await import(`${location.origin}/web/base/client_log.js`);
    let tries = 0, ready = false;
    const log = clientLog({ page: "setup", codes: { "study.open": "Opened the study {v}", "console.warn": "Warned: {v}" },
      idb: { open: (...a) => {
        const r = indexedDB.open(...a);
        r.addEventListener("success", () => {
          const real = r.result.transaction.bind(r.result);
          // the refusal ends after a thousand tries, so a log that loops on it still lets the case end
          r.result.transaction = (...t) => { if (!ready || ++tries > 1000) return real(...t); throw new DOMException("The database connection is closing.", "InvalidStateError"); };
        });
        return r;
      } } });
    await log.ready;
    ready = true;
    const warn = console.warn;
    console.warn = (...a) => { warn(...a); if (typeof a[0] === "string") log.add("console.warn", a[0].split(":")[0]); };
    log.add("study.open", "refused");
    await log.flush();
    // the next task: a log asking for write after write would still be at it, never letting one run
    await new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = ok; c.port2.postMessage(0); });
    console.warn = warn;
    return { tries, lines: log.lines(4) };
  }));
  const edits = out.run.recs.filter((r) => r.c === "gt.act");
  holds(edits.length === 1 && edits[0].n === 100 && edits[0].v === "move-vertex" && out.run.recs.length === 3,
    "a hundred of the same edit are one record counting them, beside the study's opening and the undo", out.run.recs);
  holds(out.run.counts?.["gt.act"] === 100 && out.run.counts?.["gt.undo"] === 1, "the counts hold each one", out.run.counts);
  holds(out.run.bytes < 2000, `that log takes ${out.run.bytes} bytes`);
  holds(!out.rejected, "a code no one declared is neither written nor counted under its own name");
  holds(/\[study\] Added a mark of kind-a$/.test(out.study.line) && out.study.counts["st:acme:mark.add"] === 1 && !out.study.secret && out.study.counts["log.rejected"] === 2,
    "a study's declared code is written in its scope and counted under it; one it did not declare is refused", out.study);
  holds(out.repeat.length === 1 && out.repeat[0].n === 500 && out.repeat[0].stack >= 2 && out.repeat[0].before >= 3 && /null/.test(out.repeat[0].msg),
    "the same error met 500 times is kept once, whole, with its stack and the records before it, counting each", out.repeat);
  holds(/Before it:[\s\S]*Undid an edit/.test(out.repeatText) && /TypeError/.test(out.repeatText), "its text says what it was and what came before it", out.repeatText);
  holds(out.unreported && !out.reported, "an error marks the log until it is reported");
  holds(out.storm.bytes <= BUDGET && out.storm.logBytes <= BUDGET && out.storm.errors <= MAX_ERRORS,
    `a storm of ten thousand events and 250 errors leaves ${out.storm.bytes} bytes (budget ${BUDGET}) and ${out.storm.errors} errors (most ${MAX_ERRORS})`, out.storm);
  holds(/^\d.*Opened the study other$/.test(out.visit.at(-1)) && out.visit.some((l) => /^— an earlier visit/.test(l)) && out.visit.length <= 8,
    "a second visit's lines end with its own, the first's last before them under a line of their own", out.visit);
  holds(out.visits.n === 2 && out.visits.newestFirst && /Opened the study other$/.test(out.visits.own[0]) && out.visits.earlier > 30 && out.visits.order,
    "the visits the device keeps are read whole for the log's view, the newest first and each one's records newest first, not only the 30 a report quotes", out.visits);
  holds(Object.keys(out.aged.usage.weeks).length <= 9 && out.aged.usage.older["gt.undo"] >= 3 && out.aged.row.life === 12 && out.aged.row.weeks < 12,
    "the weeks let go are summed as older, and all time is still every one", out.aged);
  const recs = out.dump.slice(1, -1), tail = out.dump.at(-1);
  holds(recs.length === 4 && recs.every((r) => !("q" in r)) && recs.filter((r) => "s" in r).length === 1 && recs[3].s === "st" && recs[0].v === "account.open" && recs[1].t < recs[0].t,
    "a downloaded record has no number and names its scope only where a study did it, in the order done though the clock stepped back", recs);
  holds(recs[2].v.length === 2 && recs[2].n === 2 && /list a \(1\), details b \(2\) \(×2\)$/.test(out.listed), "a request of several items is one record listing them, its repeat counted", { rec: recs[2], line: out.listed });
  holds(Object.keys(tail).join() === "usage" && Object.keys(tail.usage).sort().join() === "older,weeks", "the counts end it, with no table of words", tail);
  holds(!/Ada Acme/.test(out.early.dump + out.early.lines + out.early.before) && !/"q":|"sh"/.test(out.early.dump) && out.early.lines.some((l) => /Clicked “account.open”$/.test(l)) && out.early.lines.some((l) => /Clicked “Storage” in Resource Usage$/.test(l)),
    "a log kept in the earlier form reads in today's, without the user's name", out.early);
  holds(out.early.usage.older.click === 5 && out.early.row.life === 9 && out.early.row.weeks === 4, "its total over the device's life is kept", out.early.usage);
  const row = (label) => out.rows.find((r) => r.label === label);
  holds(row("Clicked")?.life >= 3334 && row("Clicked").week === row("Clicked").life && row("Edited the annotation")?.life >= 3333
    && row("acme: Added a mark of")?.life === 1 && out.rows.every((r, i) => i === 0 || out.rows[i - 1].life >= r.life),
    "the counts are rows in the codes' words without their value, a study's named with it, the most done first", out.rows.slice(0, 8));
  holds(out.apart.setup.length === 1 && !out.apart.studyHasSetup, "Study Setup's log is its own, apart from the Study page's", out.apart);
  holds(out.expired.chunks === 0 && out.expired.errors === 0 && out.expired.lines.length === 0, "past its days, the log is gone at the next start", out.expired);
  holds(out.url.length <= out.url.budget && out.url.cut && /^TypeError/.test(out.url.error), `a report's address keeps to its budget (${out.url.length} of ${out.url.budget}), saying it was cut, the newest error first`, out.url);
  holds(!out.short, "an address within its budget is not cut");
  holds(out.quick.length === 1 && /Opened the study quick$/.test(out.quick[0]), "a visit's own lines, written before its start ends, are never an earlier visit's", out.quick);
  holds(out.refused.tries <= 2 && out.refused.lines.some((l) => /Opened the study refused$/.test(l)),
    "a device refusing the log's writes: the warning that says so writes nothing of its own, and the records stay readable", out.refused);
  holds(/The status line said: The study … could not be read$/.test(out.red), "a red status line keeps what it said after its opening Error:, a file's name masked", out.red);
  holds(out.write.pending === 1 && out.write.after === 0 && out.write.begun === 0,
    "the log's write is the page's work until it is written, and no work begun: a rest it falls in is not started over", out.write);
  // ---- a device not keeping its log, as every other page test's: the log works, in the page's memory alone ----
  const memory = await w.device().visits("/web/blank.html", { until: "none" });
  const fake = await memory.evaluate(async () => {
    const { clientLog, dbName } = await import(`${location.origin}/web/base/client_log.js`);
    const codes = { "study.open": "Opened the study {v}" };
    const log = clientLog({ page: "study", codes });
    await log.ready;
    log.add("study.open", "inmemory");
    await log.flush();
    const again = clientLog({ page: "study", codes });
    await again.ready;
    return { lines: log.lines(4), again: again.lines(4), kept: (await indexedDB.databases()).map((d) => d.name).filter((n) => n === dbName("study")) };
  });
  holds(fake.lines.length === 1 && /Opened the study inmemory$/.test(fake.lines[0]) && fake.again.some((l) => /inmemory$/.test(l)) && !fake.kept.length,
    "a page test's log is kept in the page's memory: it reads back what it wrote, and the browser's storage holds none of it", fake);
} catch (e) {
  console.error(e); failed = true;
}
await w.end();
process.exit(failed ? 1 : 0);
