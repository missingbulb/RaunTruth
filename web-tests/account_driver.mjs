// Drives the page (web/) in headless Chromium against the fakes of Google's sign-in script, its account details
// and the Drive API's app folder, and checks req/shell/account/sign-in: a visitor who never signs in loads nothing from Google; signing
// in asks Google for the user's name, email and picture and the app's own Drive folder, nothing else of their
// Drive; the first sign-in starts the user's settings file from this device's settings that follow the user, not
// the ones that stay; a change is saved; a second device signing in takes the file's settings, the theme at once,
// and keeps its own left bar; a page opened within the hour syncs with no click; once the token has run out a page opened
// asks to sign back in, a click beside it opening nothing, and its button renews the token in that click, silently,
// and syncs; signing out
// keeps this device's settings and saves nothing more; a site with no Google client offers no sign-in; and the
// page reaches no address but these.
// Optional SHOTS: a directory for screenshots.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/account_driver.mjs [SHOTS]
// How it works: besides a person's acts, the test listens to the browser: every request leaving for an address outside
// the site's (so that the page reaches no other), a count of the page's calls to Google's APIs made by a script it adds
// before the page's own, the page's uncaught errors, and, in Chromium, DevTools' report of where Google's window opens.
// Google's sign-in and Drive's fakes are read raw (their calls, the settings file) and waited on as requests reach them,
// and a click past the browser's 5 s user activation is set off by a timer in the page.
import { ENGINE } from "./engine.mjs";
import { isDeepStrictEqual as same } from "node:util";
import { unsettled } from "./page_acts.mjs";
import { held as heldBack } from "./held.mjs";
import path from "node:path";

import { cutShort } from "./page_errors.mjs";
import { check, expecting } from "./harness.mjs";
import { CLIENT_ID as CLIENT } from "./fakes/site_settings.mjs";
import { testWorld, realWorldClock } from "./world.mjs";
import { orMissed, untilHeard, idle } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";
import { frames } from "./page_frames.mjs";

const [shots] = process.argv.slice(2);

const GSI = "https://accounts.google.com/gsi/client";
const w = await testWorld(), { origin } = w;
w.site.withGoogle();
// the user Google's window signs in; settings(): their settings file in their Drive's app folder, which savedSettings
// changes to play another device; seen(): every request the page made to Google
const { drive, google } = w;
const ada = w.user("ada@acme.example").named("Ada Lovelace").pictured(origin + "/web/logo.svg");
const settings = () => google.settings[0] || null;
// what the settings file says each setting is, without whose it says they are
const file = () => { const { "rauntruth-settings": _, ...said } = JSON.parse(settings()?.body ?? "null") ?? {}; return settings() ? said : null; };
// what a press of the header's switch keeps where it lands on what the computer uses anyway, light here
const followsComputer = () => !!file() && !("rauntruth-theme" in file());
// the tips closed in the file, among them any a click on the page retired by itself (req/shell/image/tips)
const closedTips = () => JSON.parse(file()?.["rauntruth-tips-closed"] ?? "[]");
const seen = () => [...google.calls, ...drive.calls.map((c) => `${c.method} ${c.url}`)];
// what Google holds changes only as a request reaches it: a wait on it looks again at each one
const until = async (fn, ms = STEP) => !!(await untilHeard(fn, () => Promise.race([google.next(), drive.next()]), { timeout: ms }));
// a page showing something, within ms
const shows = (page, fn, arg, ms = STEP) => orMissed(page.waitForFunction(fn, arg, { timeout: ms }));
// whether the page asked for Google's script, which it does by appending the script's element in the handler that
// wants it: there once that action returns, before any request reaches the route
const askedGoogle = (page) => page.evaluate((src) => !!document.querySelector(`script[src="${src}"]`), GSI);
// the calls the page has made to Google's APIs, counted as it makes them
const googleCalls = (page) => page.evaluate(() => window.googleCalls);

const outside = []; // every address outside the page's own the browser was asked for
// a World device, opened on TestStudy
async function device(dev) {
  const ctx = await dev.context();
  ctx.on("request", (q) => { if (!q.url().startsWith(origin)) outside.push(new URL(q.url()).origin + new URL(q.url()).pathname); });
  await ctx.addInitScript(() => {
    window.googleCalls = 0;
    const fetchNow = window.fetch;
    window.fetch = function (u, ...rest) { if (/googleapis\.com\//.test(String(u?.url ?? u))) window.googleCalls++; return fetchNow.call(this, u, ...rest); };
  });
  // the device opens TestStudy on this tab, heard from the start
  (await ctx.newPage()).on("pageerror", (e) => { if (!cutShort(e)) check(false, "page error: " + e.message); });
  return { ctx, dev, page: await dev.opens("teststudy", { until: "title" }) };
}
// no one signed in here, a sign-in first opens the guide to Google's screens (req/shell/account/consent-guide): on through it
const throughGuide = async (page) => { await page.waitForSelector("#guide-dlg[open]"); await unsettled(page).click("#guide-go"); };
const signInVia = async (page) => {
  await page.click("#user-menu summary");
  await page.click("#sign-in");
  await page.click("#sign-in-google");
  await throughGuide(page);
  // a sign-in that never finishes says how far it got
  await page.waitForFunction(() => !document.querySelector("#sign-out").hidden).catch(async (e) => {
    const state = await page.evaluate(() => ({ asked: window.tokenClient?.asked?.length ?? "no token client", calls: window.googleCalls, status: document.querySelector("#status")?.textContent }))
      .then((x) => JSON.stringify(x), (x) => "the page does not answer: " + x.message);
    throw new Error(`signing in never finished: ${state}; Google saw ${JSON.stringify(seen().slice(-6))}`, { cause: e });
  });
};
const takesThisComputers = async (page) => { await page.waitForSelector("#whose-dlg[open]"); await page.check('#whose-list [value="here"]'); await page.click("#whose-go"); };
const local = (page, k) => page.evaluate((k) => localStorage.getItem(k), k);
// the sign-in the page keeps on this device
const signedIn = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-google-sign-in")));
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + ".png"), clip: { x: 1000, y: 0, width: 400, height: 260 } }); };

try {
  // device A: used before, never signed in; it answered the sign-in popup (req/shell/account/welcome) and closed its tip
  const a = await device(w.device().keepsStudyDirectory().keeps({ "rauntruth-theme": "dark", "rauntruth-tips-closed": JSON.stringify(["recent-files", "sign-in"]), "rauntruth-bars-v1": JSON.stringify({ left: 300 }),
    "rauntruth-drive-link": JSON.stringify("https://drive.google.com/drive/folders/acmeold") }));
  // the one read a visitor's page makes: the study's root, by the site's key, to read the study file's stage (a visitor's study file is link-shared)
  await a.page.waitForFunction(() => window.googleCalls >= 1);
  await idle(a.page);
  const reads = drive.calls.filter((c) => !c.token);
  check(google.scriptLoads === 0 && !(await askedGoogle(a.page)) && !outside.some((u) => /google/.test(u) && !/^https:\/\/www\.googleapis\.com\/drive\/v3\/files$/.test(u)),
    "a visitor who never signs in loads nothing from Google but the study's shared file", outside);
  check(drive.calls.length === reads.length && reads.length === 1 && reads[0].kind === "list" && reads[0].parent === w.studyFolder("teststudy").id && reads[0].key,
    "and the one read it makes is the study's root listed by the site's key, for the study file's stage", drive.calls.map((c) => [c.kind, c.parent, c.id, !!c.key, !!c.token]));
  check(await a.page.textContent("#who-where") === "On this device, not signed in" && await a.page.isHidden("#sign-out"), "not signed in, the menu says so");
  // the empty viewer's tip on signing in: its Show me points at where signing in starts
  for (let i = 0; i < 60 && await a.page.evaluate(() => document.querySelector("#idle-tip").dataset.tip) !== "24"; i++) await a.page.click("#idle-tip-next");
  check(await a.page.isVisible("#idle-tip-show"), "signed out, the tip on signing in offers Show me", await a.page.evaluate(() => document.querySelector("#idle-tip").dataset.tip));
  await a.page.click("#user-menu summary");
  check(await a.page.textContent("#sign-in") === "Sign In…" && await a.page.isVisible("#manage-storage"), "opening the menu offers Sign In beside Manage storage");
  // req/shell/header: the avatar before the dark/light switch, and the menu's own avatar over the header's
  const head = await a.page.evaluate(() => {
    const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); };
    const pop = document.querySelector("#user-menu .pop").getBoundingClientRect();
    return { bar: box("#user-menu summary .avatar"), menu: box("#who-avatar .avatar"), theme: box("#theme"), row: document.querySelector("#who-avatar").closest(".who").contains(document.querySelector("#who-name")),
      inside: pop.left >= 0 && pop.right <= innerWidth && pop.top >= 0 };
  });
  check(head.bar[0] < head.theme[0], "the avatar comes before the dark/light switch, which is last", head);
  check(head.row && head.menu.join() === head.bar.join() && head.inside, "the menu's top row holds the avatar beside the name, at the header avatar's place and size", head);
  await shot(a.page, "account_signed_out");
  // opened by the keyboard, its first line has it, and the arrows go round its lines; opened by the mouse, no line is lit
  const line = () => a.page.evaluate(() => document.activeElement.id || document.activeElement.textContent);
  check(await line() !== "sign-in", "opened by the mouse, the menu leaves the keyboard on the avatar", await line());
  await a.page.keyboard.press("Escape");
  await a.page.keyboard.press("Enter");
  check(await a.page.evaluate(() => document.querySelector("#user-menu").open && document.activeElement.matches("#sign-in:focus-visible")), "opened by the keyboard, its first line has the focus, ringed", await line());
  await a.page.keyboard.press("ArrowDown");
  const second = await line();
  await a.page.keyboard.press("ArrowUp"); await a.page.keyboard.press("ArrowUp");
  const last = await line();
  await a.page.keyboard.press("ArrowDown");
  check(second === "open-settings" && last === "License" && await line() === "sign-in", "the arrows move between its lines, hidden ones passed over, and go round", { second, last, first: await line() });
  check(!(await askedGoogle(a.page)), "and loads nothing from Google");
  await a.page.click("#sign-in");
  await a.page.waitForFunction(() => window.tokenClient);
  check(await a.page.textContent("#sign-in-title") === "Sign In" && await a.page.isHidden("#sign-in-who"), "its dialog is where the company is chosen");
  const asked = await a.page.evaluate(() => window.tokenClient);
  const drives = asked.scope.split(" ").filter((s) => /drive/.test(s)).sort();
  check(asked.client === CLIENT && JSON.stringify(drives) === JSON.stringify(["https://www.googleapis.com/auth/drive.appdata", "https://www.googleapis.com/auth/drive.file", "https://www.googleapis.com/auth/drive.readonly"])
    && ["email", "profile"].every((s) => asked.scope.split(" ").includes(s)),
    "signing in asks for the user's name, email and picture, the app's own Drive folder, to read their Drive and to add files to it, no more of it", drives);
  // a first sign-in's window opens where Google's script places it (Chromium alone reports it)
  const opens = [];
  if (ENGINE === "chromium") { const cdp = await a.ctx.newCDPSession(a.page); await cdp.send("Page.enable"); cdp.on("Page.windowOpen", (e) => opens.push(e)); }
  await a.page.click("#sign-in-google");
  await throughGuide(a.page);
  await a.page.waitForFunction(() => !document.querySelector("#sign-out").hidden);
  // the card is drawn again once the page has read what they may open
  check(await shows(a.page, () => document.querySelector("#idle-tip").dataset.tip !== "24"), "signed in, the tip on signing in leaves the card");
  if (ENGINE === "chromium") {
    const at = Object.fromEntries((opens[0]?.windowFeatures || []).map((f) => f.split("=")).map(([k, v]) => [k, Number(v)]));
    const s = await a.page.evaluate(() => ({ width: screen.width, height: screen.height }));
    check(opens.length === 1 && at.left === s.width / 2 - at.width / 2 && at.top === s.height / 2 - at.height / 2, "a first sign-in opens Google's window where Google's script places it, centred", { opens, s });
    check(!(await a.page.evaluate(() => document.querySelector("#why-flicker").classList.contains("open"))), "and offers no \"Why the flicker?\"");
  }
  check(await a.page.textContent("#who-name") === "Ada Lovelace" && await a.page.textContent("#who-where") === "ada@acme.example",
    "signed in, the menu names the user");
  check(await a.page.evaluate(() => document.querySelector("#user-menu summary .avatar").tagName === "IMG" && document.querySelector("#sign-in").textContent === "Switch Account…"),
    "the avatar is the user's picture, and Sign In is now Switch Account");
  check(await a.page.evaluate(() => document.querySelector("#who-avatar .avatar").tagName === "IMG" && document.querySelector("#who-avatar .avatar").src === document.querySelector("#user-menu summary .avatar").src),
    "and the menu's avatar is the same picture");
  await shot(a.page, "account_signed_in");
  // this computer's settings are theirs, once they say so (req/shell/account/settings-carried)
  await takesThisComputers(a.page);
  check(await until(() => file()?.["rauntruth-theme"] === "dark"), "a first sign-in starts the user's settings file from this device's");
  check(same(settings().parents, ["appDataFolder"]), "the file is in the app's hidden folder in the user's Drive");
  check(file()["rauntruth-tips-closed"] === JSON.stringify(["recent-files", "sign-in"]) && !("rauntruth-bars-v1" in file()),
    "the file holds the settings that follow the user, not the left bar's width");
  await a.page.click("body", { position: { x: 700, y: 500 } });
  await unsettled(a.page).click("#theme");
  check(await a.page.evaluate(() => shellForTests.work.doing.join()).then((d) => /settings/.test(d)), "... and until it has, the save still owed counts as the page's work");
  await idle(a.page);
  check(followsComputer() && (await signedIn(a.page)).changed.length === 0,
    "and once the page is idle the save has reached the file and the page has taken its answer", { file: file()?.["rauntruth-theme"], changed: (await signedIn(a.page)).changed });
  check(await a.page.evaluate(() => document.documentElement.dataset.theme === undefined && localStorage.getItem("rauntruth-theme") === null),
    "switched to what the computer uses anyway, the page follows the computer again");
  check(await until(() => a.page.evaluate(() => !/settings/.test(shellForTests.work.doing.join()))), "... no longer once it is saved");

  // req/shell/account/settings: Settings, from the avatar's menu
  const openSettings = async (page) => {
    await page.click("#user-menu summary");
    await page.click("#open-settings");
    await page.waitForFunction(() => document.querySelector("#settings-dlg").open);
  };
  await openSettings(a.page);
  const listed = await a.page.evaluate(() => {
    const d = document.querySelector("#settings-dlg"), v = (sel) => d.querySelector(sel);
    return { title: document.getElementById(d.getAttribute("aria-labelledby"))?.textContent, where: v("#settings-where").textContent,
      theme: v('select[name="rauntruth-theme"]').value, tip: v('input[name="rauntruth-tips-closed"][value="recent-files"]')?.checked,
      thumbs: !!v('input[name="rauntruth-drive-thumbs"]'), memory: !!v('input[name="rauntruth-memory-tip-off"]'),
      motion: v('input[name="rauntruth-motion"]')?.checked, link: v('input[name="rauntruth-drive-link"]')?.checked, seen: !!v('input[name="rauntruth-seen-version"]'),
      groups: [...d.querySelectorAll(".settings-group")].map((g) => [g.querySelector("h3").textContent,
        [...g.querySelectorAll(":scope > .setting [name], [data-settings-link], details.settings-fold .name")].map((i) => i.getAttribute("name") ?? i.dataset.settingsLink ?? i.textContent).join()]),
      folds: [...d.querySelectorAll("details.settings-fold")].map((f) => ({ name: f.querySelector(".name").textContent, open: f.open, count: f.querySelector(".count").textContent,
        action: f.querySelector("summary button")?.textContent ?? null })),
      text: !!v('input[type="text"]'), tips: [...d.querySelectorAll('input[name="rauntruth-tips-closed"]')].map((i) => i.closest("label").textContent.trim()) };
  });
  check(listed.title === "Settings" && /Google Drive/.test(listed.where), "Settings opens from the avatar's menu and says they are kept in the user's Google Drive", listed);
  check(listed.theme === "" && listed.tip === true && !listed.thumbs && !listed.memory && listed.motion === true && listed.link === true && listed.seen,
    "it lists every setting that follows the user, as this device holds it, a popup never dismissed and Show thumbnails not among them", listed);
  check(JSON.stringify(listed.groups) === JSON.stringify([["Other accounts on this computer", "whose-settings"], ["Looks", "rauntruth-theme,rauntruth-resources,rauntruth-tips-off"],
    ["Keys on the image", "rauntruth-keys-look,rauntruth-keys-size,rauntruth-keys-clear"],
    ["A slow computer", "rauntruth-motion,rauntruth-unload-python"], ["Little disk space", "rauntruth-drive-autosave,storage"],
    ["Privacy", "Remembered from your work,Kept on this device only"], ["Tips you missed", "Popups and tips you dismissed"]]),
    "Settings groups what it holds by what a person comes for: looks, the keys, a slow computer, little disk space, privacy, tips missed", listed.groups);
  check(listed.folds.map((f) => f.name).join("|") === "Remembered from your work|Kept on this device only|Popups and tips you dismissed" && listed.folds.every((f) => !f.open)
    && listed.folds[2].action === "Show all again" && listed.folds[0].action === "Clear" && /^\d+$/.test(listed.folds[2].count),
    "what the page only remembers is folded shut, each fold with how many it holds and one action", listed.folds);
  // the tips closed: the two the device was seeded with, and the theme's, retired by the switch used above
  check(!listed.text && listed.tips.length === 3 && listed.tips.every((t) => /^Tip: /.test(t) && !/recent-files|sign-in/.test(t)),
    "no setting is a text box, and a tip is named by its words, not its id", listed.tips);
  if (shots) await a.page.locator("#settings-dlg").screenshot({ path: path.join(shots, "settings.png") });
  await a.page.selectOption('#settings-dlg select[name="rauntruth-theme"]', "dark");
  // a row unfolding slides nothing under the pointer, an empty one opens onto nothing, and what stands in a row or a column lines up
  const summaryTop = () => a.page.evaluate(() => document.querySelector("#settings-dlg [data-id=dismissed] > summary").getBoundingClientRect().top);
  await a.page.hover("#settings-dlg details.settings-fold[data-id=dismissed] > summary .name");
  const top0 = await summaryTop();
  await a.page.click("#settings-dlg details.settings-fold[data-id=dismissed] > summary .name");
  check(Math.abs(await summaryTop() - top0) < 1, "a Settings row unfolded stays where it was pressed", [top0, await summaryTop()]);
  const lined = await a.page.evaluate(() => {
    const d = document.querySelector("#settings-dlg"), at = (e) => e.getBoundingClientRect(), mid = (r) => (r.top + r.bottom) / 2;
    const theme = d.querySelector('select[name="rauntruth-theme"]'), name = theme.closest(".setting").querySelector(".name"), tick = d.querySelector(".settings-group > .setting > .tick > input");
    const arrows = [...d.querySelectorAll(".settings-fold > summary")].map((s) => { const b = getComputedStyle(s, "::before"); return `${s.parentElement.hasAttribute("data-empty")} ${b.content !== "none" && b.visibility === "visible"}`; });
    return { theme: mid(at(theme)) - mid(at(name)), tick: at(tick).left - at(tick.closest(".setting")).left, arrows };
  });
  check(Math.abs(lined.theme) < 1.5 && Math.abs(lined.tick) < 0.5 && lined.arrows.every((x) => x === "false true" || x === "true false"),
    "Theme stands level with its list, a tick box starts where its row does, and each row that opens has an arrow", lined);
  await a.page.uncheck('#settings-dlg input[name="rauntruth-tips-closed"][value="recent-files"]');
  await a.page.click("#settings-dlg details.settings-fold[data-id=remembered] > summary .name");
  await a.page.uncheck('#settings-dlg input[name="rauntruth-drive-link"]');
  await a.page.click("#settings-save");
  check(await until(() => file()?.["rauntruth-theme"] === "dark" && closedTips().includes("sign-in") && !closedTips().includes("recent-files") && !file()["rauntruth-drive-link"]),
    "Save writes what changed, a tick cleared forgetting it, and saves the user's settings file", file());
  check(await a.page.evaluate(() => document.documentElement.dataset.theme === "dark" && !document.querySelector("#settings-dlg").open), "the theme changes at once, and the dialog closes");
  await openSettings(a.page);
  await a.page.selectOption('#settings-dlg select[name="rauntruth-theme"]', "light");
  // Cancel writes nothing, here or in a save waiting to run: the theme a save would carry is this device's own
  await a.page.click("#settings-cancel");
  check(await local(a.page, "rauntruth-theme") === "dark" && file()["rauntruth-theme"] === "dark", "Cancel changes nothing");
  await a.page.click("#theme"); // back to light, as the rest of this test expects
  await until(() => followsComputer());
  // a setting changed while the save before it is on its way is saved too: another tab, opened before it is,
  // keeps it rather than taking Drive's copy
  {
    const gates = [], writes = () => google.calls.filter((c) => /^PATCH /.test(c)).length, before = writes();
    google.hold = () => new Promise((ok) => gates.push(ok));
    await unsettled(a.page).click("#theme");
    await realWorldClock(a.page).past();
    await until(() => writes() > before);
    // changed while that save is held: saved after it, nothing sent meanwhile
    await unsettled(a.page).click("#theme");
    await realWorldClock(a.page).past();
    await shows(a.page, () => shellForTests.work.doing.filter((d) => d === "your settings to save").length === 2);
    check(writes() === before + 1, "a setting changed while the save before it is on its way waits for that save", { writes: writes() - before });
    gates.shift()();
    await until(() => file()?.["rauntruth-theme"] === "dark");
    // opened from the page, as a user opens another tab, which starts from this one's session
    const [tab] = await Promise.all([a.ctx.waitForEvent("page"), a.page.evaluate(() => { window.openForReal(location.href); })]);
    await tab.waitForFunction(() => document.querySelector("#sign-out")?.hidden === false);
    // its sync done: Drive's copy taken, or this device's change kept and saved
    await orMissed(Promise.race([tab.waitForFunction(() => document.documentElement.dataset.theme === "dark"), untilHeard(() => writes() > before + 2, () => google.next())]));
    check(await tab.evaluate(() => document.documentElement.dataset.theme) === undefined, "a setting changed while the save before it was on its way stays, in another tab too");
    google.hold = () => null;
    for (const ok of gates.splice(0)) ok();
    await until(() => followsComputer());
    await tab.close();
  }
  // the tip closed again, as the rest of this test expects of the file, once the page has ended what it was doing
  await idle(a.page);
  ada.savedSettings({ ...file(), "rauntruth-tips-closed": JSON.stringify(["recent-files"]) });
  // animations turned off on another device
  ada.savedSettings({ ...file(), "rauntruth-motion": "false" });

  // device B: its own theme and left bar
  let b = await device(w.device().keepsStudyDirectory().keeps({ "rauntruth-tips-closed": JSON.stringify(["sign-in"]), "rauntruth-theme": "dark", "rauntruth-bars-v1": JSON.stringify({ left: 400 }) }));
  check(await b.page.evaluate(() => document.documentElement.dataset.theme) === "dark", "a second device starts in its own theme");
  // signing in there, the account's details held at Google: the page counts reading them as its work
  const details = heldBack();
  google.holdAccount = () => details.hold();
  await b.page.click("#user-menu summary");
  await b.page.click("#sign-in");
  await b.page.click("#sign-in-google");
  await b.page.waitForSelector("#guide-dlg[open]");
  await check(await b.page.evaluate(() => { const g = document.querySelector("#guide-go"); return !!g.querySelector("svg")?.checkVisibility() && g.textContent.trim() === "Open Google's window"; }), "the button opening Google's window carries Google's logo");
  const look = await b.page.evaluate(() => ({ steps: $("#guide-steps").children.length, brief: $("#guide-dlg").classList.contains("brief"), marker: getComputedStyle($("#guide-steps li")).listStyleType, places: [...$("#guide-steps").children].map((l) => [l.offsetLeft, l.offsetTop, l.offsetWidth]) }));
  check(look.steps > 1 && !look.brief && look.marker === "none" && look.places.slice(1).every(([x, y], k) => x > look.places[k][0] && x < look.places[k][0] + look.places[k][2] && y > look.places[k][1]), "the sign-in's guide, several screens, stays wide, each screen over the one before, down and to its right", look);
  const still = await b.page.evaluate(() => {
    const r = document.documentElement, was = r.dataset.motion;
    r.dataset.motion = "off";
    const left = $("#guide-dlg").getAnimations({ subtree: true }).filter((a) => /^guide-/.test(a.animationName)).length;
    if (was === undefined) delete r.dataset.motion; else r.dataset.motion = was;
    return left;
  });
  check(still === 0, "with animations off, the guide's screens stand still", still);
  await b.page.click("#guide-why");
  const why = await b.page.evaluate(() => (document.querySelector("#tip").checkVisibility() ? document.querySelector("#tip").textContent : ""));
  check(/can't sign in/.test(why) && /Log & usage/.test(why), "asked why, it says so, and where Log & usage lists what the site does in Drive (req/shell/report/drive-log)", why);
  await unsettled(b.page).click("#guide-go");
  await details.asked;
  const reading = await b.page.evaluate(() => [...shellForTests.work.doing]);
  check(reading.some((w) => /account/.test(w)), "the account's details on their way count as the page's work", reading);
  google.holdAccount = () => null; details.release();
  await b.page.waitForFunction(() => !document.querySelector("#sign-out").hidden);
  // settings of somebody not signed in are kept here too: none of them are this user's
  await b.page.waitForSelector("#whose-dlg[open]"); await b.page.click("#whose-go");
  check(await shows(b.page, () => document.documentElement.dataset.theme === undefined), "signing in there brings the user's theme at once");
  check(await local(b.page, "rauntruth-tips-closed") === JSON.stringify(["recent-files"]), "and the tips they closed elsewhere");
  check(await b.page.evaluate(() => document.documentElement.dataset.motion === "off" && !document.querySelector("#motion").checked),
    "and their animations turned off elsewhere, at once");
  check(await local(b.page, "rauntruth-bars-v1") === JSON.stringify({ left: 400 }), "and leaves this device's left bar alone");
  check(followsComputer(), "bringing the file's settings does not overwrite the file");

  const asks = await b.page.evaluate(() => window.tokenClient.asked.length);
  const kept = await b.page.evaluate(() => ({ ...localStorage }));
  const me = JSON.parse(kept["rauntruth-google-sign-in"] || "null");
  check(me?.user?.email === "ada@acme.example" && !!me.token && me.until > Date.now() + 50 * 60000,
    "signing in keeps the user and Google's token for the hour", me && { ...me, token: !!me.token });
  await b.ctx.close();
  // another device changes the file; a page opened within the hour from what this device keeps takes it with no click
  ada.savedSettings({ ...file(), "rauntruth-theme": "dark" });
  b = await device(w.device().keepsStudyDirectory().welcomed(null).keeps(kept));
  check(await shows(b.page, () => !document.querySelector("#sign-out").hidden), "a page opened within the hour stays signed in");
  check(await shows(b.page, () => document.documentElement.dataset.theme === "dark"), "and syncs with no click");
  check(await b.page.evaluate(() => !window.tokenClient || window.tokenClient.asked.length === 0) && asks === 1, "and asks Google for no new token");
  // the hour is up: a page opened then asks to sign back in (req/shell/account/sign-in-again), Google asked only in that click,
  // silently, for the same user
  const expire = async () => {
    // off the page first, to a file of the site's that runs none of its code: a sync still running on it would write
    // the sign-in back, an hour long, and a request still on its way would meet the revoked token
    const at = b.page.url().slice(origin.length);
    // and its own saves ended first: one cut short by leaving stays this device's to save, over what another wrote since
    await idle(b.page);
    await b.dev.visits("/web/logo.svg", { in: b.page, until: "none" });
    await b.dev.tokenRunsOut(b.page);
    // the page writes it again as it loads: a setting that changes with no click
    await b.page.evaluate(() => localStorage.removeItem("rauntruth-seen-version"));
    await b.dev.visits(at, { in: b.page, until: "none" });
    await b.page.waitForFunction(() => !document.querySelector("#sign-out").hidden && window.tokenClient && $("#sign-in-again-dlg").open);
  };
  const askedNow = () => b.page.evaluate(() => window.tokenClient.asked.length);
  await expire();
  const before = seen().length;
  // to light, by a script, once the user activation a test's evaluate itself carries (5 s) is over
  await b.page.evaluate(() => setTimeout(() => document.querySelector("#theme").click(), 5500)); // waits on purpose (user activation): the browser's 5 s user activation lapses, which no clock moves
  await shows(b.page, () => document.documentElement.dataset.theme === undefined, undefined, 10000);
  check(await local(b.page, "rauntruth-theme") === null && await askedNow() === 0 && file()["rauntruth-theme"] === "dark", "a change no user made asks Google for nothing");
  const calls = await googleCalls(b.page);
  await b.page.mouse.click(8, 8);
  check(await askedNow() === 0 && await googleCalls(b.page) === calls && seen().length === before, "with the token run out, neither the page's own writes nor a click beside the overlay open anything or reach Drive");
  await b.page.click("#sign-in-again");
  check(await until(() => followsComputer()), "signing back in renews the token in that click and saves the setting changed meanwhile");
  const renewal = (await b.page.evaluate(() => window.tokenClient.asked))[0];
  check(await askedNow() === 1 && renewal?.prompt === "" && renewal.login_hint === "ada@acme.example", "renewing asks Google once, silently, for the same user");

  await idle(b.page);
  ada.savedSettings({ ...file(), "rauntruth-theme": "dark" }); // another device
  await expire();
  await b.page.click("#sign-in-again");
  check(await shows(b.page, () => document.documentElement.dataset.theme === "dark"), "signing back in brings the file's settings");
  check(await until(() => typeof file()?.["rauntruth-seen-version"] === "string" && file()["rauntruth-theme"] === "dark"),
    "the setting this device changed meanwhile is saved beside the other device's, not over it");
  await b.page.mouse.click(700, 500);

  // signing out while a save is on its way to Drive: its answer, coming after, keeps nothing of the user who left and
  // says nothing (a change, and back, within the save's quiet: one save, of the setting as it stands)
  let release, reached;
  const held = new Promise((ok) => { release = ok; }), writing = new Promise((ok) => { reached = ok; });
  google.hold = () => { reached(); return held; };
  await unsettled(b.page).click("#theme");
  await unsettled(b.page).click("#theme");
  await realWorldClock(b.page).past();
  await Promise.race([writing, new Promise((ok) => setTimeout(ok, STEP))]); // bounds a hang: a save that never starts fails the checks below
  const saved = orMissed(b.page.waitForResponse((r) => /upload\/drive/.test(r.url()) && r.request().method() !== "GET", { timeout: STEP }));
  await unsettled(b.page).click("#user-menu summary");
  await unsettled(b.page).click("#sign-out");
  await b.page.waitForFunction(() => document.querySelector("#sign-out").hidden);
  release(); google.hold = () => null;
  check(await saved, "a save on its way as the user signs out is answered after", null);
  await frames(b.page);
  check(await local(b.page, "rauntruth-google-sign-in") === null, "and its answer keeps nothing of the user who left");
  check(await b.page.textContent("#who-where") === "On this device, not signed in" && await b.page.evaluate(() => document.querySelector("#user-menu summary .avatar").tagName === "svg"),
    "signing out shows the device's own avatar again");
  check(await b.page.evaluate(() => document.querySelector("#who-avatar .avatar").tagName === "svg"), "in the menu too");
  check(await local(b.page, "rauntruth-theme") === "dark" && await local(b.page, "rauntruth-google-sign-in") === null, "and keeps this device's settings, forgetting the user and the token");
  await b.page.click("body", { position: { x: 700, y: 500 } });
  // signed out, a change starts no save, now or later: the sign-in record it would be kept in stays gone
  await b.page.click("#theme");
  check(file()["rauntruth-theme"] === "dark" && await local(b.page, "rauntruth-google-sign-in") === null, "a change after signing out is not saved to the user's file");
  {
    const left = await b.page.evaluate(() => ({ ...localStorage }));
    await b.ctx.close();
    const after = await device(w.device().keepsStudyDirectory().welcomed(null).keeps(left));
    check(await after.page.isHidden("#sign-out") && await after.page.textContent("#who-where") === "On this device, not signed in",
      "a page opened after signing out stays signed out");
    await after.ctx.close();
  }

  // a user whose Drive holds no settings file yet: the first sync's save making it is slow, and a setting changed
  // meanwhile is saved into the file that save makes, not into a second one of its own
  {
    const bea = w.user("bea@acme.example").named("Bea");
    const files = () => google.settings.filter((f) => f.owner === "bea@acme.example");
    const gates = [], writes = [];
    google.hold = ({ method }) => { writes.push(method); return new Promise((ok) => gates.push(ok)); };
    const d = await device(w.device().keepsStudyDirectory().signedInAs(bea));
    await until(() => gates.length > 0);
    await unsettled(d.page).click("#theme");
    await realWorldClock(d.page).past();
    // what the second save asks of Drive meanwhile, asked
    await frames(d.page);
    google.hold = ({ method }) => { writes.push(method); return null; };
    for (const ok of gates.splice(0)) ok();
    const theme = await local(d.page, "rauntruth-theme");
    await until(() => files().some((f) => JSON.parse(f.body)["rauntruth-theme"] === theme));
    await idle(d.page);
    check(files().length === 1 && writes.filter((m) => m === "POST").length === 1, "two saves begun before the settings file exists make one file between them", { files: files().map((f) => f.id), writes });
    google.hold = () => null;
    // the settings file deleted in Drive while the page is open (the app's hidden data cleared): the next save makes
    // another, with no warning
    const gone = files()[0].id;
    bea.savedSettings(null);
    // Drive's 404 to the save that still names it, which the browser says
    await expecting(/status of 404/, async () => {
      await unsettled(d.page).click("#theme");
      await realWorldClock(d.page).past();
      const theme = await local(d.page, "rauntruth-theme");
      await until(() => files().some((f) => JSON.parse(f.body)["rauntruth-theme"] === theme));
      await idle(d.page);
    });
    check(files().length === 1 && files()[0].id !== gone, "a settings file deleted in Drive is made again by the next save", files().map((f) => f.id));
    // deleted again, and the sync the network's return starts, reading it, finds it gone and makes it again
    const again = files()[0].id;
    bea.savedSettings(null);
    await idle(d.page);
    await d.ctx.setOffline(true);
    await expecting(/status of 404/, async () => {
      await d.ctx.setOffline(false);
      await until(() => files().length === 1);
      await idle(d.page);
    });
    check(files().length === 1 && files()[0].id !== again, "and by the sync when the network comes back", files().map((f) => f.id));
    await d.ctx.close();
  }

  // a user whose settings file another device saved, Drive answering its listings in pages, the first of them empty, as
  // it may: the page finds the file past the first page, takes its settings, and makes no second one
  {
    const cy = w.user("cy@acme.example").named("Cy").savedSettings({ "rauntruth-theme": "dark" });
    const files = () => google.settings.filter((f) => f.owner === "cy@acme.example");
    w.driveAnswersInPages(1);
    const d = await device(w.device().keepsStudyDirectory().signedInAs(cy));
    check(await shows(d.page, () => document.documentElement.dataset.theme === "dark"), "with Drive answering in pages, a page signed in takes the settings file past the first page");
    await idle(d.page);
    check(files().length === 1, "and makes no second file", files().map((f) => f.id));
    w.driveAnswersInPages(null);
    await d.ctx.close();
  }

  // a site with no Google client
  w.site.withoutGoogleClient();
  const loads = google.scriptLoads;
  const c = await device(w.device().keepsStudyDirectory().welcomed(null).keeps({ "rauntruth-drive-thumbs": JSON.stringify("off") }));
  check(await local(c.page, "rauntruth-drive-thumbs") === null, "what a device kept of Show thumbnails is forgotten");
  // req/shell/account/welcome: a device never welcomed meets no popup with no Google client
  check(await c.page.evaluate(() => !document.querySelector("#welcome-dlg")?.open), "with no Google client there is no popup");
  await c.page.click("#user-menu summary");
  check(google.scriptLoads === loads && !(await askedGoogle(c.page)) && await c.page.isHidden("#sign-in") && await c.page.isVisible("#manage-storage"), "with no Google client, the menu offers no sign-in");
  await c.page.click("#open-settings");
  await c.page.waitForFunction(() => document.querySelector("#settings-dlg").open);
  check(/this device/.test(await c.page.textContent("#settings-where")), "not signed in, Settings says they are kept on this device only");
  await c.page.uncheck('#settings-dlg input[name="rauntruth-motion"]');
  await c.page.click("#settings-save");
  check(await shows(c.page, () => localStorage.getItem("rauntruth-motion") === "false"), "and Save keeps them there");

  const services = new Set(outside);
  // the study's root, its listing and the user's write access on it, for the roles (req/shell/data/roles), and the listed studies' roots asked of Drive in one batch (shell/study/members)
  const ROOT = w.studyFolder("teststudy").id;
  // and Python's own files, kept on this device ahead of the first Run (req/shell/python/on-run); and each listed study's
  // settings file, read for the Study Directory (req/shell/study/directory)
  const directoryReads = new Set(drive.studies.map((id) => w.studyFolder(id).studyFile()?.id).filter(Boolean));
  const known = (u) => u === GSI || u === "https://openidconnect.googleapis.com/v1/userinfo" || u.startsWith("https://cdn.jsdelivr.net/pyodide/")
    || /^https:\/\/www\.googleapis\.com\/((upload\/)?drive\/v3\/files(\/appdatafile\d+)?|batch\/drive\/v3)$/.test(u) || u === `https://www.googleapis.com/drive/v3/files/${ROOT}`
    || directoryReads.has(u.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([\w-]+)$/)?.[1]);
  check(services.size >= 4 && [...services].every(known), `the page reached only Google's sign-in script, account details, the Drive API and Python's files (${[...services].join(", ")})`);
  check(seen().filter((s) => /drive\/v3\/files(\?|$)/.test(s) && s.startsWith("GET")).every((s) => /spaces=appDataFolder/.test(s) || new RegExp(`'${ROOT}'[+ ]in[+ ]parents`).test(decodeURIComponent(s)) || /in[+ ]parents[+ ]and[+ ]\(name[+ ]=[+ ]'rauntruth-study\.json'\)/.test(decodeURIComponent(s))),
    "every Drive listing it made looked only in the app's own folder, the study's root for the roles, or a listed study's root for its settings file alone (req/shell/study/directory)");
} finally {
  await w.end();
}
