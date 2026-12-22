// Checks req/shell/report/log-view: Log & usage…, in the avatar's menu, opens the page's own log in a dialog of three
// tabs: Usage, each thing counted with its counts this week, over 8 weeks and in all, the most done first; Timeline,
// the visit's records newest first under a line naming the visit; Errors, each error a line opening onto its whole
// text; each empty tab saying so; Copy log and Download log; and Study Setup's item showing Study Setup's own log.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/log_view_driver.mjs
import { pw, launch, expecting, mustHold } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { CLIPBOARD, STACK_FRAME } from "./engine.mjs";
import { world } from "./world.mjs";
import { idle } from "./page_until.mjs";

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);

const openView = async (page) => {
  await page.click("#user-menu summary");
  await page.click("#open-log");
  await page.waitForFunction(() => $("#log-dlg").open);
};
const tab = async (page, name) => {
  await page.click(`#log-dlg [role=tab][data-tab="${name}"]`);
  return page.evaluate((n) => {
    const p = $(`#log-dlg [role=tabpanel][data-tab="${n}"]`);
    return { shown: !p.hidden, text: p.textContent.replace(/\s+/g, " ").trim(),
      rows: [...p.querySelectorAll("tbody tr")].map((r) => [...r.cells].map((c) => c.textContent.trim())) };
  }, name);
};

try {
  // ---- the Study page ----
  {
    const page = await w.device().keepsItsLog().opens("teststudy", { until: "none" });
    await page.keyboard.press("Escape");
    for (let i = 0; i < 3; i++) { await page.click("#theme"); }
    await openView(page);
    const title = await page.evaluate(() => document.getElementById($("#log-dlg").getAttribute("aria-labelledby")).textContent);
    await mustHold(title === "Log & usage", "Log & usage… in the avatar's menu opens a dialog titled Log & usage", title);
    const tabs = await page.$$eval("#log-dlg [role=tab]", (ts) => ts.map((t) => t.textContent.trim()));
    await mustHold(tabs.join() === "Usage,Timeline,Errors", "its tabs are Usage, Timeline and Errors, in that order", tabs);
    const firstShown = await page.evaluate(() => !$('#log-dlg [role=tabpanel][data-tab="usage"]').hidden && $('#log-dlg [role=tab][data-tab="usage"]').getAttribute("aria-selected") === "true");
    await mustHold(firstShown, "it opens on Usage");

    const usage = await tab(page, "usage");
    const head = await page.$$eval('#log-dlg [data-tab="usage"] thead th', (th) => th.map((t) => t.textContent.trim()));
    await mustHold(head.join("|") === "|This week|8 weeks|All time", "Usage counts each thing this week, over 8 weeks and in all", head);
    const clicked = usage.rows.find((r) => r[0] === "Clicked");
    await mustHold(!!clicked && +clicked[1] >= 4 && clicked[1] === clicked[2] && clicked[2] === clicked[3],
      "a thing counted is named in its words without its value, with its counts", usage.rows);
    const totals = usage.rows.map((r) => +r[3]);
    await mustHold(totals.every((n, i) => i === 0 || totals[i - 1] >= n), "the most done first", totals);
    await mustHold(!usage.rows.some((r) => /\{v\}|“/.test(r[0])), "no row carries a placeholder or a value", usage.rows);

    const timeline = await tab(page, "timeline");
    const lines = await page.$$eval('#log-dlg [data-tab="timeline"] li', (li) => li.map((l) => l.textContent.trim()));
    await mustHold(/This visit/.test(timeline.text) && /version \d/.test(timeline.text), "Timeline heads the visit with a line naming it and the site's version", timeline.text.slice(0, 200));
    const at = (re) => lines.findIndex((l) => re.test(l));
    await mustHold(/Clicked “Timeline” in Log & usage/.test(lines[0]) && at(/Clicked “Log & usage…”/) > 0
      && at(/Clicked “Switch between dark and light” \(×3\)/) > at(/Clicked “Log & usage…”/) && at(/Opened the study/) > at(/dark and light/),
      "its records are the report's lines, the newest first", lines.slice(0, 6));

    const noErrors = await tab(page, "errors");
    await mustHold(noErrors.text === "Nothing yet", "a tab with nothing to show says Nothing yet", noErrors.text);
    await page.click("#log-close");
    await mustHold(await page.evaluate(() => !$("#log-dlg").open), "Close closes it");

    await expecting(/thrown-for-the-log-view/, async () => {
      await page.evaluate(() => { const c = new MessageChannel(); c.port1.onmessage = () => { throw new Error("thrown-for-the-log-view"); }; c.port2.postMessage(0); });
      await page.waitForFunction(() => $("#sb-report").classList.contains("has-error"));
    });
    await openView(page);
    await tab(page, "errors");
    const err = await page.evaluate(() => {
      const d = $('#log-dlg [data-tab="errors"] details');
      return d && { summary: d.querySelector("summary").textContent.replace(/\s+/g, " ").trim(), open: d.open, body: d.querySelector("pre")?.textContent ?? "" };
    });
    await mustHold(!!err && /Error: thrown-for-the-log-view/.test(err.summary) && /×1/.test(err.summary) && !err.open,
      "Errors lists each error as a line with its kind, message and how often, folded", err);
    await mustHold(/Before it:/.test(err.body) && STACK_FRAME.test(err.body), "opening onto its whole text, its records before it and its stack", err?.body.slice(0, 300));

    const saved = page.waitForEvent("download");
    await page.click("#log-download");
    const file = await saved;
    await mustHold(/^rauntruth-log-study-page-\d{4}-\d\d-\d\d\.jsonl$/.test(file.suggestedFilename()), "Download log saves the whole log as the report's link does", file.suggestedFilename());
    await page.context().grantPermissions(CLIPBOARD);
    await page.click("#log-copy");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    await mustHold(/"session"/.test(copied) && /"usage"/.test(copied), "Copy log puts the whole log on the clipboard", copied.slice(0, 120));
    await page.context().close();
  }

  // ---- what the page asked of Drive (req/shell/report/drive-log): the Timeline's Drive filter ----
  {
    w.site.withGoogle();
    const ada = w.user("ada@acme.example").named("Ada").savedSettings({ "rauntruth-theme": "dark" }).annotates("teststudy");
    const page = await w.device().signedInAs(ada).keepsItsLog().opens("teststudy", { until: "none" });
    await page.keyboard.press("Escape");
    await idle(page);
    await openView(page);
    await tab(page, "timeline");
    const pressed = () => page.$eval("#log-store", (b) => b.getAttribute("aria-pressed"));
    await mustHold(await pressed() === "false", "the Timeline opens on every record, its Drive filter off");
    await page.click("#log-store");
    await page.waitForFunction(() => $("#log-store")?.getAttribute("aria-pressed") === "true");
    const lines = await page.$$eval('#log-dlg [data-tab="timeline"] li', (li) => li.map((l) => l.textContent.trim()));
    await mustHold(lines.length > 0 && lines.every((l) => /^\S+( [AP]M)? Drive: /.test(l)), "Drive only shows the requests to Drive alone", lines.slice(0, 8));
    await mustHold(lines.some((l) => /rauntruth-settings\.json/.test(l)), "the settings file the sign-in read is among them, by name", lines);
    await page.click("#log-store");
    await page.waitForFunction(() => $("#log-store")?.getAttribute("aria-pressed") === "false");
    const all = await page.$$eval('#log-dlg [data-tab="timeline"] li', (li) => li.map((l) => l.textContent.trim()));
    await mustHold(all.some((l) => / Clicked /.test(l)), "pressed again, the Timeline shows every record", all.slice(0, 4));
    await page.context().close();
  }

  // ---- Study Setup: its own log ----
  {
    const page = await w.device().keepsItsLog().opensSetup("teststudy", { until: "none" });
    await page.waitForFunction(() => $("#sb-version").textContent && $("#title").textContent);
    await openView(page);
    const timeline = await tab(page, "timeline");
    await mustHold(/Clicked “Log & usage…”/.test(timeline.text), "Study Setup's item shows Study Setup's own log", timeline.text.slice(0, 200));
    await page.context().close();
  }
} finally {
  await browser.close(); server.close();
}
