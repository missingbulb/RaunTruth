// Drives req/setup/page in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT: Study Setup
// is the site page /setup?study=<id>, opened from the avatar's menu by those Drive lets write the study's root, online
// only; the study's own page keeps nothing of it. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_driver.mjs ANSWERS STUDIES ROOT
import { standIn, idle, held, expecting, NETWORK_GONE, look, newTab, timePasses, seemsOnline, textsSaid } from "./world.mjs";
import { LOAD } from "./deadlines.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, open, deviceOf, check, done, origin, EMAIL, ROOT } = await standIn({ answers, studies, rootDir });
const T = "t@example.com";

// the owner, on the study's own page: its menu offers Study Setup, and the page holds nothing of Data Management
let page = await open(true);
await check(await look(page, () => !document.querySelector('[id^="data-"], #open-data, #folder-view, #folder-box, #tags-box, #gt-setup, #gt-box')),
  "the study's page has none of Data Management's elements in its DOM");
// its switcher lists the Image Viewer, which Study Setup's list leaves out (below)
await check(await look(page, () => !!document.querySelector('#study-list a[data-id="viewer"]')), "the study's own switcher still lists the Image Viewer");
const item = await look(page, () => [$("#open-setup").textContent.trim(), $("#open-setup").getAttribute("href"), $("#open-setup").previousElementSibling.id]);
await check(item[2] === "study-menu" && item[0] === "Manage this study" && item[1] === "/web/setup?study=teststudy", "beside the study switcher stands Manage this study, pointing at the setup page of this study", item);
const here = page.url();
const study = page, setup = await newTab(page, () => page.click("#open-setup"));
await check(page.url() === here, "it opens in a new page, the study's own staying where it was", page.url());
page = setup;
await page.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("Ready"));
await check(await look(page, () => location.pathname === "/web/setup" && location.search === "?study=teststudy"), "it opens /setup?study=teststudy", await look(page, () => location.href));
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2);
await check(await look(page, () => document.documentElement.dataset.mode === "data" && !$("#data-col").hidden), "the setup page shows the study's folders");
await check(await look(page, () => $("#title").textContent !== "" && document.title !== ""), "under the study's own title");
await check(await look(page, () => !document.querySelector("#sb-res, #usage-dlg, #memory-dlg, #offline-dlg, #settings-dlg, #open-settings, #manage-storage")
  && !$("#sb-report").hidden && $("#sb-version").textContent !== "" && $("#sb-online").tagName === "SPAN"),
  "its status bar has Report a problem, the version and an online icon that opens nothing, and no resources, storage, settings or offline copy");
await deviceOf(study).close();

// the owner's token has run out by the page's own record when Manage this study is clicked: it opens Study Setup, which gives no verdict
// but asks to sign back in (req/shell/account/sign-in-again), and its click renews the token and the folders show, with no refused read
{
  const said401 = [];
  const main = await open(true, { arranging: (d) => d.dated().hearsConsole(({ text }) => { if (/status of 401\b/.test(text)) said401.push(text); }) });
  const from = w.driveCalls().length, saidFrom = said401.length;
  const refused = () => [...w.driveCalls().slice(from).filter((c) => c.status === 401).map((c) => c.url), ...said401.slice(saidFrom)];
  await timePasses(main, 65 * 60 * 1000);
  const late = await newTab(main, () => main.click("#open-setup"));
  await late.waitForFunction(() => document.querySelector("#sign-in-again-dlg")?.open, null, { timeout: LOAD });
  const says = await look(late, () => [location.pathname, $("#setup-note").textContent, $("#data-col").hidden]);
  await check(says[0] === "/web/setup" && !/may not/.test(says[1]) && says[2], "with a token run out, Study Setup opens asking to sign back in, with no verdict", says);
  await late.click("#sign-in-again");
  await late.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2 && $("#setup-note").hidden, null, { timeout: LOAD })
    .catch(async () => check(false, "signing back in renews the token and the folders show", await look(late, () => $("#setup-note").textContent)));
  await idle(late);
  await check(!refused().length, "no read was refused", refused());
  await deviceOf(main).close();
}

// someone Drive does not let write the root: no item in the menu, and the setup page, reached by its address, says whom it is for
page = await open(true, { email: T });
await idle(page);
await page.click("#user-menu summary");
await check(await look(page, () => !$("#open-setup") || $("#open-setup").hidden), "someone who may not write the root is offered no Study Setup");
await deviceOf(page).close();

// what the note says of the account waits for Drive's answer: while Drive is asked, the note is the page's waiting control, saying
// what is checked, with no verdict in it
{
  const roles = held();
  w.driveHolds((c) => (c.kind === "details" && /capabilities/.test(c.fields || "") ? roles.hold() : null));
  page = await open(true, { email: T, at: `${origin}/web/setup?study=teststudy` });
  await roles.asked;
  const asking = await look(page, () => ({ hidden: $("#setup-note").hidden, busy: $("#setup-note").getAttribute("aria-busy"),
    bar: $("#setup-note [role=progressbar]")?.textContent.trim() || null, text: $("#setup-note").textContent }));
  await check(!asking.hidden && asking.busy === "true" && /^Checking/.test(asking.bar) && !/may not/.test(asking.text),
    "while Drive is asked, the note shows the waiting control saying what it checks, and no verdict", asking);
  w.driveHolds(null); roles.release();
  await page.waitForFunction(() => /may not/.test($("#setup-note").textContent));
  await check(await look(page, () => !$("#setup-note").hasAttribute("aria-busy") && !$("#setup-note [role=progressbar]")), "Drive's answer replaces the waiting control with the verdict");
  await idle(page);
  const note = await look(page, () => [$("#data-col").hidden, $("#setup-note").hidden, $("#setup-note").textContent]);
  await check(note[0] && !note[1] && /may write/.test(note[2]), "and its address says it is for those who may write the root", note);
  await deviceOf(page).close();
}

// the owner's first visit to Study Setup on this device, nothing learned of their roles here: the settings another device of theirs left
// on Drive coming in while Drive is asked for the roles give no verdict, the roles still unknown, and Drive's answer shows them the folders
{
  const roles = held();
  w.user(EMAIL).named("Tester").savedSettings({ "rauntruth-theme": "dark" });
  w.driveHolds((c) => (c.kind === "details" && /capabilities/.test(c.fields || "") ? roles.hold() : null));
  page = await open(true, { at: `${origin}/web/setup?study=teststudy`, keepSettings: true, arranging: (d) => d.recordsTexts("#setup-note") });
  await roles.asked;
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  const asking = { text: await page.textContent("#setup-note"), said: await textsSaid(page, "#setup-note") };
  await check(!/may not/.test(asking.text) && !asking.said.some((s) => /may not/.test(s)),
    "the owner's settings applied while Drive is asked on a first visit, they are never told this account may not", asking);
  w.driveHolds(null); roles.release();
  await idle(page);
  const after = { ...await look(page, () => ({ folders: document.querySelectorAll("#setup-rail [data-folder]").length, note: $("#setup-note").hidden })),
    said: await textsSaid(page, "#setup-note") };
  await check(after.folders === 2 && after.note && !after.said.some((s) => /may not/.test(s)),
    "Drive's answer shows the owner the folders, having never said this account may not", after);
  await deviceOf(page).close();
  w.user(EMAIL).named("Tester").savedSettings(null);
}

// the token run out by the page's own record, Study Setup opened by its address: Drive cannot be asked without a click, so the page
// asks to sign back in and the note gives no verdict; signing back in renews the token and the folders show
page = await open(true, { setup: true, tokenLeft: -1000 });
await idle(page);
const ran = await look(page, () => ({ text: $("#setup-note").textContent, asked: $("#sign-in-again-dlg").open, data: $("#data-col").hidden }));
await check(!/may not/.test(ran.text) && /^Checking/.test(ran.text) && ran.asked && ran.data,
  "with the token run out, the page asks to sign back in, and the note says what it checks and no verdict", ran);
await page.click("#sign-in-again");
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2 && $("#setup-note").hidden, null, { timeout: LOAD })
  .catch(async () => check(false, "signing back in renews the token and the folders show", await look(page, () => $("#setup-note").textContent)));
await deviceOf(page).close();

// offline: it says it needs the internet and asks Drive nothing
const was = w.driveCalls().length;
// (the signed-in user's settings are not synced, and the page says so)
await expecting(/settings not synced/, async () => {
  page = await open(true, { setup: true, arranging: (d) => d.listsStudies("teststudy").seemingOffline() });
  await idle(page);
});
const off = await look(page, () => [$("#data-col").hidden, $("#setup-note").hidden, $("#setup-note").textContent]);
await check(off[0] && !off[1] && /needs the internet/i.test(off[2]), "offline, the page says Study Setup needs the internet", off);
await check(w.driveCalls().length === was, "and it makes no Drive call", w.driveCalls().slice(was).map((c) => [c.kind, c.id]));
// the network back: the page reads the study's folders, as one opened with it does
await seemsOnline(page, true);
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2 && $("#setup-note").hidden);
await check(await look(page, () => !$("#data-col").hidden), "once the network is back, the page shows the study's folders");

// the network gone and back while the folders are on show: they stay on show
await expecting(NETWORK_GONE, async () => {
  await seemsOnline(page, false);
  await deviceOf(page).goesOffline(page);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await deviceOf(page).backOnline(page);
  await seemsOnline(page, true);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
  await idle(page);
}, { maybe: true });
const stays = await look(page, () => [document.documentElement.dataset.mode, $("#data-col").hidden, $("#open-setup").hidden]);
await check(stays[0] === "data" && !stays[1] && !stays[2], "the network gone and back, Study Setup still shows the folders and its way out", stays);
// opened with no study in its address: the study switcher's list opens, and nothing more; the title button says to select a study,
// no study comes in, nothing is said of the account and Drive is asked nothing of a study's folder. The list holds only studies with
// a settings file to manage: none without a root, the Image Viewer among them; a study chosen
// there comes in
{
  const was = w.driveCalls().length;
  page = await open(true, { at: `${origin}/web/setup`, arranging: (d) => d.listsStudies(...w.studiesOnDrive()) });
  await idle(page);
  const bare = await look(page, () => ({ menu: $("#study-menu").open, rows: [...document.querySelectorAll("#study-list a[data-id]")].map((a) => a.dataset.id), title: $("#title").textContent,
    note: $("#setup-note").hidden ? null : $("#setup-note").textContent, folders: $("#data-col").hidden, address: location.pathname + location.search }));
  const asked = w.driveCalls().slice(was).filter((c) => (c.kind === "details" && /capabilities/.test(c.fields || "")) || (c.kind === "list" && c.parent === ROOT));
  await check(bare.menu && bare.rows.length > 0 && bare.title === "Select Study" && bare.note === null && bare.folders && bare.address === "/web/setup",
    "opened with no study in its address, Study Setup opens the study switcher's list, the title saying Select Study, with no study in and nothing said of the account", bare);
  await check(!bare.rows.includes("viewer"), "the list leaves out a study with no settings file to manage: the Image Viewer, which has no root", bare.rows);
  await check(!asked.length, "and asks Drive nothing of a study's folder", asked.map((c) => [c.kind, c.id ?? c.parent]));
  const pick = bare.rows[0];
  await page.click(`#study-list a[data-id="${pick}"]`);
  await idle(page);
  const chosen = await look(page, () => ({ address: location.search, menu: $("#study-menu").open, title: $("#title").textContent }));
  await check(chosen.address === `?study=${pick}` && !chosen.menu && chosen.title && chosen.title !== "Select Study", "a study chosen there comes in, at its own address", chosen);
  await deviceOf(page).close();
  // signed out, no study is one to manage: the list holds none, and says to sign in; a search finding nothing says that instead
  page = await open(false, { at: `${origin}/web/setup`, arranging: (d) => d.listsStudies(...w.studiesOnDrive()) });
  await idle(page);
  const out = await look(page, () => ({ menu: $("#study-menu").open, rows: [...document.querySelectorAll("#study-list a[data-id]")].map((a) => a.dataset.id), title: $("#title").textContent }));
  await check(out.menu && !out.rows.length && out.title === "Select Study", "signed out, Study Setup's list holds no study", out);
  const none = () => look(page, () => ($("#study-none").hidden ? null : $("#study-none").textContent));
  const empty = await none();
  await check(empty === "Sign in to see your studies", "and says to sign in to see your studies", empty);
  await page.fill("#study-search", "zzz");
  const searched = await none();
  await check(searched === "No study matches.", "a search that matches nothing says so", searched);
  await deviceOf(page).close();
}
await done(0);
