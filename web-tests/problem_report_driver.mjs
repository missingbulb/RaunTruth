// Checks req/shell/browsers/supported, req/shell/report/bug and req/shell/report/action-log: which browsers the page tells
// apart and supports, from a table of user-agent strings; then drives the page (web/) in a headless browser, with a worker
// that never answers: no icon in a supported browser; in an unsupported one a warning icon in the status bar saying
// why, which says where the report goes and then opens a new GitHub issue on the bug-report form filled in with the browser, the page's state,
// the log's last lines and the newest error whole; Report a problem in the avatar's menu opening the same; an error the page
// meets marking the icon until it is reported or dismissed; the whole log to copy or download; the log kept on this device
// for a second visit, listed in Settings and cleared there; and no image's name reaching the log, the report or the download. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/problem_report_driver.mjs
// How it works: the page's reads of its own files (browsers.json) are watched by instruments/page_reads.mjs, which wraps
// fetch before the page's scripts run, so a check can follow a read the page shows nothing of until its handlers ran.
// The table of browsers is judged first under Node, by the page's own module imported where it lies.
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { watchReads, readsDone } from "./instruments/page_reads.mjs";
import { idle } from "./page_until.mjs";
import { pw, launch, expecting, check, mustHold } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { CLIPBOARD, STACK_FRAME } from "./engine.mjs";
import { world } from "./world.mjs";
import { githubIssues } from "./fakes/github_issues.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { identify, verdict } = await import(pathToFileURL(path.join(repo, "web", "shell", "browsers.js")).href);
const { supported } = JSON.parse(fs.readFileSync(path.join(repo, "web", "browsers.json")));
const SECRET = "SECRET-slide-42.tif";

// ---- which browser, and whether it is supported ----
const UA = {
  chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36",
  oldChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36",
  chromeAtFloor: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  chromeBelowFloor: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0",
  firefox: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
  firefoxAtFloor: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:147.0) Gecko/20100101 Firefox/147.0",
  firefoxEsr115: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:115.0) Gecko/20100101 Firefox/115.0",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15",
  safariAtFloor: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  oldSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15",
  opera: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 OPR/120.0.0.0",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Mobile Safari/537.36",
  headless: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/153.0.0.0 Safari/537.36",
};
const table = [
  ["chrome", 0, "Chrome", 153, true], ["oldChrome", 0, "Chrome", 109, false], ["chromeAtFloor", 0, "Chrome", 125, true], ["chromeBelowFloor", 0, "Chrome", 124, false],
  ["edge", 0, "Edge", 150, true],
  ["firefox", 0, "Firefox", 140, false], ["firefoxAtFloor", 0, "Firefox", 147, true], ["firefoxEsr115", 0, "Firefox", 115, false],
  ["safari", 0, "Safari", 18, false], ["safariAtFloor", 0, "Safari", 26, true], ["oldSafari", 0, "Safari", 16, false],
  ["opera", 0, "Opera", 120, false], ["samsung", 5, "Samsung Internet", 28, false],
  ["iphone", 5, "Safari", 18, false], ["androidChrome", 5, "Chrome", 153, false], ["headless", 0, "Chrome", 153, true],
  // an iPad asking for the desktop page reads as a Mac with a touch screen
  ["safari", 5, "Safari", 18, false],
];
for (const [key, touch, name, version, ok] of table) {
  const b = identify(UA[key], touch), v = verdict(b, supported);
  check(b.name === name && b.version === version && v.ok === ok, `${key}${touch ? " (touch)" : ""}: ${b.name} ${b.version} on ${b.os}, ${v.ok ? "supported" : "not supported: " + v.why}`);
}

// ---- the page ----
const { origin, server } = await serveSite({ "/web/python_worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

// a page in a browser saying it is `ua` (the engine's own when null), with one image from Drive among the recents;
// window.open records the address it is given; seed: browser keys kept before the page opens
async function open(ua, seed = {}, { stubbed = true } = {}) {
  const device = (stubbed ? w.device() : w.device().opensTabs()).keepsItsLog().with(ua ? { userAgent: ua } : {})
    .keeps({ "rauntruth-drive-recent": JSON.stringify([{ id: "d1", name: SECRET, path: ["Lab"], study: "teststudy" }]), ...seed });
  const ctx = await device.context();
  if (stubbed) await ctx.addInitScript(() => { window.open = (url) => { window.opened = url; return null; }; });
  // whether the page supports this browser waits on browsers.json, which a supported one shows nothing of
  await watchReads(ctx, ["browsers.json"]);
  // the device opens TestStudy on this tab, heard from the start
  (await ctx.newPage()).on("pageerror", async (e) => { if (!/thrown-for-the-test/.test(e.message)) { console.error("page error: " + e.message); await done(1); } });
  const page = await device.opens("teststudy", { until: "none" });
  await page.waitForFunction(() => $("#sb-version").textContent && $("#recent .recent"));
  await readsDone(page);
  return { ctx, page, device };
}
// what the Study page's log keeps on the device: its records and its errors, as written
const kept = (page) => page.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open("rauntruth-log-study");
  r.onsuccess = () => {
    const db = r.result, out = {};
    if (![..."chunks errors".split(" ")].every((s) => db.objectStoreNames.contains(s))) { db.close(); return ok({ recs: [], errors: [] }); }
    const tx = db.transaction(["chunks", "errors"]);
    tx.objectStore("chunks").getAll().onsuccess = (e) => { out.recs = e.target.result.flatMap((c) => c.recs); };
    tx.objectStore("errors").getAll().onsuccess = (e) => { out.errors = e.target.result; };
    tx.oncomplete = () => { db.close(); ok(out); };
  };
}));
// whether the icon carries the error's mark
const marked = (page) => page.evaluate(() => $("#sb-report").classList.contains("has-error") && [...document.querySelectorAll("#sb-report .err-dot")].some((d) => d.checkVisibility()));
// the report's line read and gone on from: Continue
const goOn = async (page) => { await mustHold(await page.evaluate(() => $("#report-dlg").open), "the report's line shows"); await page.click("#report-go"); };
const issue = async (page) => { const u = new URL(await page.evaluate(() => window.opened)); return Object.fromEntries(u.searchParams); };

// the status bar's report icon: shown, at the bar's right, its look and words
const reportIcon = (page) => page.evaluate(() => { const b = $("#sb-report"); return { shown: !b.hidden && b.getBoundingClientRect().width > 0,
  right: b.getBoundingClientRect().left > innerWidth / 2, warns: b.classList.contains("unsupported"), label: b.getAttribute("aria-label"), title: b.dataset.help }; });

// ---- a supported browser: the plain report icon, opening a report ----
{
  const { ctx, page } = await open(UA.chrome);
  const icon = await reportIcon(page);
  await mustHold(icon.shown && icon.right && !icon.warns && icon.label === "Report a problem" && /GitHub issue/.test(icon.title),
    `in a supported browser the status bar's right side shows the plain report icon: "${icon.title}"`);
  await page.click("#sb-report");
  const says = await page.evaluate(() => ({ words: $("#report-dlg").textContent, opened: window.opened ?? null, actions: [...$("#report-dlg").querySelectorAll("button")].filter((b) => !b.hidden).map((b) => b.textContent).join() }));
  await mustHold(/public/.test(says.words) && /sign in to GitHub/.test(says.words) && says.opened === null && says.actions === "download it,copy it,Cancel,Continue",
    "pressed, it first says the report is a public GitHub issue needing a sign-in, the log to download or copy in its words, Cancel and Continue, nothing opened yet", says);
  await mustHold(!(await marked(page)), "with no error met, the icon carries no mark");
  // a red status line is the page telling of something it handled, never an error (owner, 2026-12-17)
  await page.evaluate(() => { location.hash = "#0000000"; });
  await page.waitForFunction(() => $("#status").classList.contains("err"));
  await idle(page);
  const told = await kept(page);
  await mustHold(!(await marked(page)) && !told.errors.length && told.recs.some((r) => r.c === "status.red" && r.v && !/^Error$/.test(r.v)),
    "a red status line is kept as a line of the log, not as an error, and marks nothing", { status: await page.textContent("#status"), errors: told.errors.map((e) => e.msg) });
  await page.click("#report-cancel");
  await mustHold(await page.evaluate(() => !$("#report-dlg").open && (window.opened ?? null) === null), "Cancel closes it and opens nothing");
  await page.click("#sb-report");
  await goOn(page);
  const q = await issue(page);
  await mustHold(q.template === "bug-report.yml" && q.title === "Problem: " && !/not supported/.test(q.browser), `Continue opens a new issue on the bug-report form titled "${q.title}": ${q.browser}`);
  await ctx.close();
}

// ---- an unsupported browser: the icon, and the report it opens ----
{
  let { ctx, page, device } = await open(UA.opera);
  const icon = await reportIcon(page);
  await mustHold(icon.shown && icon.right && icon.warns && icon.label === "Unsupported browser" && /Opera is not one the page supports/.test(icon.title) && /report a problem/i.test(icon.title),
    `in Opera the same icon is a warning sign, saying why: "${icon.title}"`);

  // the actions quoted oldest first, each by what it is: the recent image never by its name
  await page.click("#image-pick");
  await page.click("#recent .recent");
  // the image is not on this device and Drive cannot be reached: the Drive dialog opens on its folder
  await mustHold(await page.evaluate(() => $("#remote-dlg").open), "the Drive dialog opens on the image's folder");
  await page.keyboard.press("Escape");
  await mustHold(await page.evaluate(() => !$("#remote-dlg").open), "Escape closes the Drive dialog");
  await page.click("#user-menu summary");
  await page.click("#open-settings");
  await page.click("#settings-cancel");
  // an error the page meets, uncaught, for the report to list
  await expecting(/thrown-for-the-test/, async () => {
    await page.evaluate(() => { const c = new MessageChannel(); c.port1.onmessage = () => { throw new Error("thrown-for-the-test"); }; c.port2.postMessage(0); });
    await page.waitForFunction(() => $("#sb-report").classList.contains("has-error"));
  });
  await mustHold(await marked(page), "an error the page met marks the report icon");
  await mustHold((await kept(page)).errors.some((e) => /thrown-for-the-test/.test(e.msg) && STACK_FRAME.test(e.stack)), "and is kept at once, with its stack");
  await page.click("#sb-report");
  await goOn(page);
  const q = await issue(page);
  await mustHold(q.template === "bug-report.yml" && q.title === "Unsupported browser: ", `the icon opens a new issue on the bug-report form: ${q.template}, "${q.title}"`);
  await mustHold(/^Opera 120 on Windows, not supported \(Mozilla/.test(q.browser), `it names the browser: ${q.browser}`);
  await mustHold(/^- Page: Study page\n- Site version: \d/.test(q.state) && /- Study: TestStudy \(teststudy\)/.test(q.state) && /- Image: none open/.test(q.state) && /- Online: yes/.test(q.state),
    `and the page's state:\n${q.state}`);
  const lines = q.actions.split("\n"), at = (re) => lines.findIndex((l) => re.test(l));
  await mustHold(/^1\. \d/.test(lines[0]) && at(/Opened the study teststudy$/) >= 0 && at(/Opened the study/) < at(/Clicked “image\.recent-image”$/) && at(/Clicked “image\.recent-image”$/) < at(/Clicked “account\.open-settings”/)
    && at(/An error \(page\): thrown-for-the-test/) < at(/Clicked “statusbar\.sb-report”$/) && /Opened Report a problem$/.test(lines.at(-1)),
    `and the log's last lines, oldest first, the error among them where it came:\n${q.actions}`);
  await mustHold(/^Error: thrown-for-the-test\nWhere: page; 1 time/.test(q.errors) && /Before it:[\s\S]*Clicked “account\.open-settings”/.test(q.errors) && STACK_FRAME.test(q.errors),
    `the error the page met is given whole, with what came before it and its stack:\n${q.errors}`);
  await mustHold(!(await marked(page)), "reported, the icon's mark goes");
  const log = await kept(page);
  await mustHold(log.recs.length >= 5, `the page keeps the log on this device (${log.recs.length} records)`);
  await mustHold(!JSON.stringify(log).includes(SECRET) && !JSON.stringify(q).includes(SECRET), "no image's name is in the log or the report");

  // the whole log, as a file: what the dialog's "download it" saves, with no image's name in it
  await page.click("#sb-report");
  const saved = page.waitForEvent("download");
  await page.click("#report-download");
  const file = fs.readFileSync(await (await saved).path(), "utf8");
  await mustHold(/^\{"session":/.test(file) && file.includes("thrown-for-the-test") && file.includes("\"usage\"") && !file.includes(SECRET),
    `"download it" saves the whole log, sessions, errors and counts, one JSON a line (${file.split("\n").length} lines), naming no image`);
  await mustHold(await page.textContent("#report-download") === "Downloaded!", "and the link then says it is downloaded", await page.textContent("#report-download"));
  // the log copied where the browser refuses the clipboard: the dialog says so, "download it" a link in its words, the dialog not moving
  const box = () => page.evaluate(() => { const r = $("#report-dlg").getBoundingClientRect(); return [r.top, r.height]; });
  const still = await box();
  // Chromium refuses a page with no permission; the other engines take any press's copy, and refuse here as it does
  const asksFirst = CLIPBOARD.includes("clipboard-write");
  if (!asksFirst) await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException("Write permission denied.", "NotAllowedError")); });
  await expecting(/could not be copied/, async () => {
    await page.click("#report-copy"); await page.waitForFunction(() => $("#report-msg").textContent);
    // asked again, the same words stay as they are
    await page.click("#report-copy"); await idle(page);
  });
  const instead = page.locator("#report-msg button.link", { hasText: "download it" });
  await mustHold(await instead.count() === 1 && await page.textContent("#report-copy") === "copy it",
    "the clipboard refused, the dialog says the log could not be copied, with download it as a link", await page.textContent("#report-msg"));
  await mustHold(JSON.stringify(await box()) === JSON.stringify(still), "the message's line was kept for it: the dialog does not move", { before: still, after: await box() });
  const savedInstead = page.waitForEvent("download");
  await instead.click();
  await mustHold(/^\{"session":/.test(fs.readFileSync(await (await savedInstead).path(), "utf8")), "and that link saves the whole log");
  await page.click("#report-cancel");
  // opened again, the links read as they did; the clipboard allowed, the log is copied and the link says so
  await page.click("#sb-report");
  await mustHold(await page.textContent("#report-download") === "download it" && await page.textContent("#report-copy") === "copy it" && !(await page.textContent("#report-msg")),
    "opened again, the report's links read download it and copy it, and no message is left");
  await ctx.grantPermissions(CLIPBOARD);
  if (!asksFirst) await page.evaluate(() => { delete navigator.clipboard.writeText; });
  await page.click("#report-copy");
  await page.waitForFunction(() => $("#report-copy").textContent === "Copied!");
  await mustHold(/^\{"session":/.test(await page.evaluate(() => navigator.clipboard.readText())), "the clipboard allowed, the whole log is copied and the link says Copied!");
  await page.click("#report-cancel");

  // an error dismissed, never reported: the mark goes
  await expecting(/thrown-for-the-test-dismissed/, async () => {
    await page.evaluate(() => { const c = new MessageChannel(); c.port1.onmessage = () => { throw new Error("thrown-for-the-test-dismissed"); }; c.port2.postMessage(0); });
    await page.waitForFunction(() => $("#sb-report").classList.contains("has-error"));
  });
  await page.click("#sb-report");
  await mustHold(await page.evaluate(() => !$("#report-dismiss").hidden), "with an error unreported, the report offers Dismiss errors");
  await page.click("#report-dismiss");
  await mustHold(!(await marked(page)) && await page.evaluate(() => !$("#report-dlg").open), "Dismiss errors takes the mark away and closes the report");
  await page.click("#sb-report");
  await mustHold(await page.evaluate(() => $("#report-dismiss").hidden), "opened again, the report no longer offers Dismiss errors");
  await page.click("#report-cancel");

  // second-visit-in-test: the log kept on the device is the case, so the same device opens the page again
  await page.close();
  page = await device.opens("teststudy", { until: "none" });
  await page.waitForFunction(() => $("#sb-version").textContent && $("#recent .recent"));
  await readsDone(page);
  await page.click("#user-menu summary");
  await page.click("#report-problem");
  await goOn(page);
  const again = await issue(page);
  await mustHold(again.title === "Unsupported browser: " && /Clicked “account\.report-problem”/.test(again.actions) && /— an earlier visit/.test(again.actions) && /Clicked “statusbar\.sb-report”/.test(again.actions),
    `a page opened again still has the earlier visit's lines, headed as such, and Report a problem in the avatar's menu opens the same report:\n${again.actions}`);

  // listed in Settings, kept on this device only, and cleared there
  await page.click("#user-menu summary");
  await page.click("#open-settings");
  await page.click('#settings-dlg details[data-id="device"] > summary .name');
  const listed = page.locator("#settings-dlg label.tick", { hasText: "Your actions, errors and usage counts here" });
  await mustHold(await listed.count() === 1, "Settings lists the log among what is kept on this device only");
  await listed.locator("input").uncheck();
  await page.click("#settings-save");
  await idle(page);
  const left = await kept(page);
  await mustHold(left.errors.length === 0 && left.recs.length <= 2, "unticked and saved, the log is cleared", left);
  await ctx.close();
}

// ---- a supported browser: Report a problem in the menu too ----
{
  const { ctx, page } = await open(UA.chrome);
  await page.click("#user-menu summary");
  await page.click("#report-problem");
  await goOn(page);
  const q = await issue(page);
  await mustHold(q.title === "Problem: " && !/not supported/.test(q.browser), `in a supported browser the menu opens a report titled "${q.title}": ${q.browser}`);
  await ctx.close();
}

// ---- Study Setup: its report says it came from there, and names the study it shows ----
{
  const device = w.device().keepsItsLog().with({ userAgent: UA.chrome });
  const ctx = await device.context();
  await ctx.addInitScript(() => { window.open = (url) => { window.opened = url; return null; }; });
  const page = await device.opensSetup("teststudy", { until: "none" });
  await page.waitForFunction(() => $("#sb-version").textContent && $("#title").textContent);
  await page.click("#sb-report");
  await goOn(page);
  const q = await issue(page);
  await mustHold(q.title === "Problem: " && /^- Page: Study Setup\n- Site version: \d/.test(q.state) && /- Study: TestStudy \(teststudy\)/.test(q.state),
    `Study Setup's report says the page it came from and its study:\n${q.state}`);
  await ctx.close();
}

// ---- the report as it leaves the page: a new tab on GitHub's new-issue form, here its stand-in, carrying what the page filled in ----
{
  const { ctx, page } = await open(UA.chrome, {}, { stubbed: false });
  await page.click("#sb-report");
  const tab = ctx.waitForEvent("page");
  await goOn(page);
  const form = await tab;
  await form.waitForSelector('[data-field="title"]');
  const sent = githubIssues(ctx).opened;
  await mustHold(sent.length === 1 && sent[0].template === "bug-report.yml" && /\//.test(sent[0].repo) && (await form.textContent('[data-field="title"]')) === "Problem: "
    && (await form.textContent('[data-field="actions"]')).includes("Clicked “statusbar.sb-report”"),
    "Continue opens one new tab on the repo's new-issue form, filled in with the title and the last actions", sent.map((o) => [o.repo, o.template, o.title]));
  await ctx.close();
}
await done(0);
