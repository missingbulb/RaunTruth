// Drives req/setup/page in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT: Study Setup
// is the site page /setup?study=<id>, opened from the avatar's menu by those Drive lets write the study's root, online
// only; the study's own page keeps nothing of it. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { held } from "./held.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { LOAD } from "./deadlines.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, drive, open, check, done, origin, EMAIL, ROOT } = await standIn({ answers, studies, rootDir });
const T = "t@example.com";

// the owner, on the study's own page: its menu offers Study Setup, and the page holds nothing of Data Management
let page = await open(true);
await check(await page.evaluate(() => !document.querySelector('[id^="data-"], #open-data, #folder-view, #folder-box, #tags-box, #gt-setup, #gt-box')),
  "the study's page has none of Data Management's elements in its DOM");
await page.click("#user-menu summary");
const item = await page.evaluate(() => [$("#open-setup").textContent.trim(), $("#open-setup").getAttribute("href")]);
await check(item[0] === "Study Setup…" && item[1] === "setup?study=teststudy", "the avatar's menu holds Study Setup…, pointing at the setup page of this study", item);
const here = page.url();
const [setup] = await Promise.all([page.waitForEvent("popup"), page.click("#open-setup")]);
await check(page.url() === here, "it opens in a new page, the study's own staying where it was", page.url());
page = setup;
await page.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("Ready"));
await check(await page.evaluate(() => location.pathname === "/web/setup" && location.search === "?study=teststudy"), "it opens /setup?study=teststudy", await page.evaluate(() => location.href));
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2);
await check(await page.evaluate(() => document.documentElement.dataset.mode === "data" && !$("#data-col").hidden), "the setup page shows the study's folders");
await check(await page.evaluate(() => $("#title").textContent !== "" && document.title !== ""), "under the study's own title");
await check(await page.evaluate(() => !document.querySelector("#sb-res, #usage-dlg, #memory-dlg, #offline-dlg, #settings-dlg, #open-settings, #manage-storage")
  && !$("#sb-report").hidden && $("#sb-version").textContent !== "" && $("#sb-online").tagName === "SPAN"),
  "its status bar has Report a problem, the version and an online icon that opens nothing, and no resources, storage, settings or offline copy");
await page.context().close();

// the owner's token has run out by the page's own record when the item is clicked: it opens Study Setup, which gives no verdict
// but asks to sign back in (req/shell/account/sign-in-again), and its click renews the token and the folders show, with no refused read
{
  const main = await open(true, { prepare: (ctx) => ctx.clock.install() });
  await main.click("#user-menu summary");
  await main.clock.fastForward("01:05:00");
  const refused = [];
  main.context().on("response", (r) => { if (r.status() === 401) refused.push(r.url()); });
  const [late] = await Promise.all([main.waitForEvent("popup"), main.click("#open-setup")]);
  await late.waitForFunction(() => document.querySelector("#sign-in-again-dlg")?.open, null, { timeout: LOAD });
  const says = await late.evaluate(() => [location.pathname, $("#setup-note").textContent, $("#data-col").hidden]);
  await check(says[0] === "/web/setup" && !/may not/.test(says[1]) && says[2], "with a token run out, Study Setup opens asking to sign back in, with no verdict", says);
  await late.click("#sign-in-again");
  await late.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2 && $("#setup-note").hidden, null, { timeout: LOAD })
    .catch(async () => check(false, "signing back in renews the token and the folders show", await late.evaluate(() => $("#setup-note").textContent)));
  await idle(late);
  await check(!refused.length, "no read was refused", refused);
  await main.context().close();
}

// someone Drive does not let write the root: no item in the menu, and the setup page, reached by its address, says whom it is for
page = await open(true, { email: T });
await idle(page);
await page.click("#user-menu summary");
await check(await page.evaluate(() => !$("#open-setup") || $("#open-setup").hidden), "someone who may not write the root is offered no Study Setup");
await page.context().close();
page = await open(true, { email: T, setup: true });
await idle(page);
const note = await page.evaluate(() => [$("#data-col").hidden, $("#setup-note").hidden, $("#setup-note").textContent]);
await check(note[0] && !note[1] && /may write/.test(note[2]), "and its address says it is for those who may write the root", note);
await page.context().close();

// what the note says of the account waits for Drive's answer: while Drive is asked, the note is the page's waiting control, saying
// what is checked, with no verdict in it
{
  const roles = held();
  drive.hold = (c) => (c.kind === "details" && /capabilities/.test(c.fields || "") ? roles.hold() : null);
  page = await open(true, { email: T, at: `${origin}/web/setup?study=teststudy` });
  await roles.asked;
  const asking = await page.evaluate(() => ({ hidden: $("#setup-note").hidden, busy: $("#setup-note").getAttribute("aria-busy"),
    bar: $("#setup-note [role=progressbar]")?.textContent.trim() || null, text: $("#setup-note").textContent }));
  await check(!asking.hidden && asking.busy === "true" && /^Checking/.test(asking.bar) && !/may not/.test(asking.text),
    "while Drive is asked, the note shows the waiting control saying what it checks, and no verdict", asking);
  drive.hold = () => null; roles.release();
  await page.waitForFunction(() => /may not/.test($("#setup-note").textContent));
  await check(await page.evaluate(() => !$("#setup-note").hasAttribute("aria-busy") && !$("#setup-note [role=progressbar]")), "Drive's answer replaces the waiting control with the verdict");
  await page.context().close();
}

// the owner's first visit to Study Setup on this device, nothing learned of their roles here: the settings another device of theirs left
// on Drive coming in while Drive is asked for the roles give no verdict, the roles still unknown, and Drive's answer shows them the folders
{
  const roles = held();
  w.user(EMAIL).named("Tester").savedSettings({ "rauntruth-theme": "dark" });
  drive.hold = (c) => (c.kind === "details" && /capabilities/.test(c.fields || "") ? roles.hold() : null);
  page = await open(true, { at: `${origin}/web/setup?study=teststudy`, keepSettings: true, prepare: (ctx) => ctx.addInitScript(() => {
    window.notesSaid = [];
    new MutationObserver(() => { const n = document.querySelector("#setup-note"); if (n && !n.hidden) window.notesSaid.push(n.textContent); })
      .observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  }) });
  await roles.asked;
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  const asking = await page.evaluate(() => ({ text: $("#setup-note").textContent, said: [...new Set(window.notesSaid)] }));
  await check(!/may not/.test(asking.text) && !asking.said.some((s) => /may not/.test(s)),
    "the owner's settings applied while Drive is asked on a first visit, they are never told this account may not", asking);
  drive.hold = () => null; roles.release();
  await idle(page);
  const after = await page.evaluate(() => ({ folders: document.querySelectorAll("#setup-rail [data-folder]").length, note: $("#setup-note").hidden,
    said: [...new Set(window.notesSaid)] }));
  await check(after.folders === 2 && after.note && !after.said.some((s) => /may not/.test(s)),
    "Drive's answer shows the owner the folders, having never said this account may not", after);
  await page.context().close();
  w.user(EMAIL).named("Tester").savedSettings(null);
}

// the token run out by the page's own record, Study Setup opened by its address: Drive cannot be asked without a click, so the page
// asks to sign back in and the note gives no verdict; signing back in renews the token and the folders show
page = await open(true, { setup: true, until: Date.now() - 1000 });
await idle(page);
const ran = await page.evaluate(() => ({ text: $("#setup-note").textContent, asked: $("#sign-in-again-dlg").open, data: $("#data-col").hidden }));
await check(!/may not/.test(ran.text) && /^Checking/.test(ran.text) && ran.asked && ran.data,
  "with the token run out, the page asks to sign back in, and the note says what it checks and no verdict", ran);
await page.click("#sign-in-again");
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2 && $("#setup-note").hidden, null, { timeout: LOAD })
  .catch(async () => check(false, "signing back in renews the token and the folders show", await page.evaluate(() => $("#setup-note").textContent)));
await page.context().close();

// offline: it says it needs the internet and asks Drive nothing
const was = drive.calls.length;
page = await open(true, { setup: true, prepare: (ctx) => ctx.addInitScript(() => { window.down = true; Object.defineProperty(Navigator.prototype, "onLine", { get: () => !window.down }); }) });
await idle(page);
const off = await page.evaluate(() => [$("#data-col").hidden, $("#setup-note").hidden, $("#setup-note").textContent]);
await check(off[0] && !off[1] && /needs the internet/i.test(off[2]), "offline, the page says Study Setup needs the internet", off);
await check(drive.calls.length === was, "and it makes no Drive call", drive.calls.slice(was).map((c) => [c.kind, c.id]));
// the network back: the page reads the study's folders, as one opened with it does
await page.evaluate(() => { window.down = false; window.dispatchEvent(new Event("online")); });
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2 && $("#setup-note").hidden);
await check(await page.evaluate(() => !$("#data-col").hidden), "once the network is back, the page shows the study's folders");
await page.context().close();

// the network gone and back while the folders are on show: they stay on show
page = await open(true, { setup: true });
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2);
await expecting(NETWORK_GONE, async () => {
  await page.context().setOffline(true);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await page.context().setOffline(false);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
  await idle(page);
}, { maybe: true });
const stays = await page.evaluate(() => [document.documentElement.dataset.mode, $("#data-col").hidden, $("#open-setup").hidden]);
await check(stays[0] === "data" && !stays[1] && !stays[2], "the network gone and back, Study Setup still shows the folders and its way out", stays);
// opened with no study in its address: the study switcher's list opens, and nothing more; the title button says to select a study,
// no study comes in, nothing is said of the account and Drive is asked nothing of a study's folder. The list holds only studies with
// a settings file to manage: none without a root, the Image Viewer among them, which the study's own page still lists; a study chosen
// there comes in
{
  const was = drive.calls.length;
  page = await open(true, { at: `${origin}/web/setup` });
  await idle(page);
  const bare = await page.evaluate(() => ({ menu: $("#study-menu").open, rows: [...document.querySelectorAll("#study-list a[data-id]")].map((a) => a.dataset.id), title: $("#title").textContent,
    note: $("#setup-note").hidden ? null : $("#setup-note").textContent, folders: $("#data-col").hidden, address: location.pathname + location.search }));
  const asked = drive.calls.slice(was).filter((c) => (c.kind === "details" && /capabilities/.test(c.fields || "")) || (c.kind === "list" && c.parent === ROOT));
  await check(bare.menu && bare.rows.length > 0 && bare.title === "Select Study" && bare.note === null && bare.folders && bare.address === "/web/setup",
    "opened with no study in its address, Study Setup opens the study switcher's list, the title saying Select Study, with no study in and nothing said of the account", bare);
  await check(!bare.rows.includes("viewer"), "the list leaves out a study with no settings file to manage: the Image Viewer, which has no root", bare.rows);
  await check(!asked.length, "and asks Drive nothing of a study's folder", asked.map((c) => [c.kind, c.id ?? c.parent]));
  const pick = bare.rows[0];
  await page.click(`#study-list a[data-id="${pick}"]`);
  await idle(page);
  const chosen = await page.evaluate(() => ({ address: location.search, menu: $("#study-menu").open, title: $("#title").textContent }));
  await check(chosen.address === `?study=${pick}` && !chosen.menu && chosen.title && chosen.title !== "Select Study", "a study chosen there comes in, at its own address", chosen);
  await page.context().close();
  // the study's own page still lists the Image Viewer
  page = await open(true);
  await check(await page.evaluate(() => !!document.querySelector('#study-list a[data-id="viewer"]')), "the study's own switcher still lists the Image Viewer");
  await page.context().close();
  // signed out, no study is one to manage: the list holds none, and says to sign in; a search finding nothing says that instead
  page = await open(false, { at: `${origin}/web/setup` });
  await idle(page);
  const out = await page.evaluate(() => ({ menu: $("#study-menu").open, rows: [...document.querySelectorAll("#study-list a[data-id]")].map((a) => a.dataset.id), title: $("#title").textContent }));
  await check(out.menu && !out.rows.length && out.title === "Select Study", "signed out, Study Setup's list holds no study", out);
  const none = () => page.evaluate(() => ($("#study-none").hidden ? null : $("#study-none").textContent));
  const empty = await none();
  await check(empty === "Sign in to see your studies", "and says to sign in to see your studies", empty);
  await page.fill("#study-search", "zzz");
  const searched = await none();
  await check(searched === "No study matches.", "a search that matches nothing says so", searched);
  await page.context().close();
}
await done(0);
