// Checks req/shell/report/log-view: Log & usage…, in the avatar's menu, opens the page's own log in a dialog of three
// tabs: Usage, each thing counted with its counts this week, over 8 weeks and in all, the most done first; Timeline,
// the visit's records newest first under a line naming the visit; Errors, each error a line opening onto its whole
// text; each empty tab saying so; Copy log and Download log; and Study Setup's item showing Study Setup's own log.
// Exits 1 on a failed check, 2 when it cannot run.
// How it works: a person's path, but for the stack of a thrown error, which is told by the shape the engine under test
// writes one in (engine.mjs).
//   node web-tests/log_view_driver.mjs
import { testWorld, expecting, mustHold, idle, look, copied, download, errsInPage } from "./world.mjs";
import { STACK_FRAME } from "./engine.mjs";

const w = await testWorld();

const openView = async (page) => {
  await page.click("#user-menu summary");
  await page.click("#open-log");
  await page.waitForFunction(() => $("#log-dlg").open);
};
const tab = async (page, name) => {
  await page.click(`#log-dlg [role=tab][data-tab="${name}"]`);
  return look(page, (n) => {
    const p = $(`#log-dlg [role=tabpanel][data-tab="${n}"]`);
    return { shown: !p.hidden, text: p.textContent.replace(/\s+/g, " ").trim(),
      rows: [...p.querySelectorAll("tbody tr")].map((r) => [...r.cells].map((c) => c.textContent.trim())) };
  }, name);
};

try {
  // ---- the Study page ----
  {
    const device = w.device().keepsItsLog().allowsClipboard(), page = await device.opens("teststudy", { until: "none" });
    await page.keyboard.press("Escape");
    for (let i = 0; i < 3; i++) { await page.click("#theme"); }
    await openView(page);
    const title = await look(page, () => document.getElementById($("#log-dlg").getAttribute("aria-labelledby")).textContent);
    await mustHold(title === "Log & usage", "Log & usage… in the avatar's menu opens a dialog titled Log & usage", title);
    const tabs = await look(page, () => [...document.querySelectorAll("#log-dlg [role=tab]")].map((t) => t.textContent.trim()));
    await mustHold(tabs.join() === "Usage,Timeline,Errors", "its tabs are Usage, Timeline and Errors, in that order", tabs);
    const firstShown = await look(page, () => !$('#log-dlg [role=tabpanel][data-tab="usage"]').hidden && $('#log-dlg [role=tab][data-tab="usage"]').getAttribute("aria-selected") === "true");
    await mustHold(firstShown, "it opens on Usage");

    const usage = await tab(page, "usage");
    const head = await look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="usage"] thead th')].map((t) => t.textContent.trim()));
    await mustHold(head.join("|") === "|This week|8 weeks|All time", "Usage counts each thing this week, over 8 weeks and in all", head);
    const clicked = usage.rows.find((r) => r[0] === "Clicked");
    await mustHold(!!clicked && +clicked[1] >= 4 && clicked[1] === clicked[2] && clicked[2] === clicked[3],
      "a thing counted is named in its words without its value, with its counts", usage.rows);
    const totals = usage.rows.map((r) => +r[3]);
    await mustHold(totals.every((n, i) => i === 0 || totals[i - 1] >= n), "the most done first", totals);
    await mustHold(!usage.rows.some((r) => /\{v\}|“/.test(r[0])), "no row carries a placeholder or a value", usage.rows);

    const timeline = await tab(page, "timeline");
    const lines = await look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="timeline"] li')].map((l) => l.textContent.trim()));
    await mustHold(/This visit/.test(timeline.text) && /version \d/.test(timeline.text), "Timeline heads the visit with a line naming it and the site's version", timeline.text.slice(0, 200));
    const at = (re) => lines.findIndex((l) => re.test(l));
    await mustHold(/Clicked “log\.tab\.timeline”/.test(lines[0]) && at(/Clicked “account\.open-log”/) > 0
      && at(/Clicked “header\.theme” \(×3\)/) > at(/Clicked “account\.open-log”/) && at(/Opened the study/) > at(/header\.theme/),
      "its records are the report's lines, the newest first", lines.slice(0, 6));

    const noErrors = await tab(page, "errors");
    await mustHold(noErrors.text === "Nothing yet", "a tab with nothing to show says Nothing yet", noErrors.text);
    await page.click("#log-close");
    await mustHold(await look(page, () => !$("#log-dlg").open), "Close closes it");

    await expecting(/thrown-for-the-log-view/, async () => {
      await errsInPage(page, "thrown-for-the-log-view");
      await page.waitForFunction(() => $("#sb-report").classList.contains("has-error"));
    });
    await openView(page);
    await tab(page, "errors");
    const err = await look(page, () => {
      const d = $('#log-dlg [data-tab="errors"] details');
      return d && { summary: d.querySelector("summary").textContent.replace(/\s+/g, " ").trim(), open: d.open, body: d.querySelector("pre")?.textContent ?? "" };
    });
    await mustHold(!!err && /Error: thrown-for-the-log-view/.test(err.summary) && /×1/.test(err.summary) && !err.open,
      "Errors lists each error as a line with its kind, message and how often, folded", err);
    await mustHold(/Before it:/.test(err.body) && STACK_FRAME.test(err.body), "opening onto its whole text, its records before it and its stack", err?.body.slice(0, 300));

    const file = await download(page, () => page.click("#log-download"));
    await mustHold(/^rauntruth-log-study-page-\d{4}-\d\d-\d\d\.jsonl$/.test(file.name), "Download log saves the whole log as the report's link does", file.name);
    await page.click("#log-copy");
    const log = (await copied(page)).at(-1) ?? "";
    await mustHold(/"session"/.test(log) && /"usage"/.test(log), "Copy log puts the whole log on the clipboard", log.slice(0, 120));
    await device.close();
  }

  // ---- what the page asked of Drive (req/shell/report/drive-log): the Timeline's Drive filter ----
  {
    w.site.withGoogle();
    const ada = w.user("ada@acme.example").named("Ada").savedSettings({ "rauntruth-theme": "dark" }).annotates("teststudy");
    const device = w.device().signedInAs(ada).keepsItsLog().allowsClipboard(), page = await device.opens("teststudy", { until: "none" });
    await page.keyboard.press("Escape");
    await idle(page);
    await openView(page);
    await tab(page, "timeline");
    const pressed = () => look(page, () => $("#log-store").getAttribute("aria-pressed"));
    await mustHold(await pressed() === "false", "the Timeline opens on every record, its Drive filter off");
    await page.click("#log-store");
    await page.waitForFunction(() => $("#log-store")?.getAttribute("aria-pressed") === "true");
    const lines = await look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="timeline"] li')].map((l) => l.textContent.trim()));
    await mustHold(lines.length > 0 && lines.every((l) => /^\S+( [AP]M)? Drive: /.test(l)), "Drive only shows the requests to Drive alone", lines.slice(0, 8));
    await mustHold(lines.some((l) => /rauntruth-settings\.json/.test(l)), "the settings file the sign-in read is among them, by name", lines);
    await mustHold(lines.some((l) => /asked in one request: .*, /.test(l)), "a request asking about several items is one line listing them", lines);
    await page.click("#log-store");
    await page.waitForFunction(() => $("#log-store")?.getAttribute("aria-pressed") === "false");
    const all = await look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="timeline"] li')].map((l) => l.textContent.trim()));
    await mustHold(all.some((l) => / Clicked /.test(l)), "pressed again, the Timeline shows every record", all.slice(0, 4));
    await page.click("#log-copy");
    const whole = (await copied(page)).at(-1) ?? "";
    await mustHold(whole.includes("account.open") && !/\bAda\b/.test(whole), "the account's button is told by its name, never by the signed-in user's", whole.match(/.*account.*/g));
    await device.close();
  }

  // ---- Study Setup: its own log ----
  {
    const device = w.device().keepsItsLog(), page = await device.opensSetup("teststudy", { until: "none" });
    await page.waitForFunction(() => $("#sb-version").textContent && $("#title").textContent);
    await openView(page);
    const timeline = await tab(page, "timeline");
    await mustHold(/Clicked “account\.open-log”/.test(timeline.text), "Study Setup's item shows Study Setup's own log", timeline.text.slice(0, 200));
    await device.close();
  }
} finally {
  await w.end();
}
