// The settings of one person carried between two companies' accounts (req/shell/account/settings-carried), in headless Chromium against the
// fakes of Google and Dropbox: on a computer where somebody signed in with Google, a first sign-in with Dropbox asks whose settings to use; the
// wrong ones are chosen, spread to a second computer, and are taken out again in Settings; put back in Settings, they return; signing out shows
// the computer's own.
//   node web-tests/settings_question_driver.mjs ANSWERS STUDIES [SHOTS]
import { testWorld, check, mustHold, idle, until, look, expecting, shot } from "./world.mjs";

const [answers, studies, shots] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const BO = "bo@acme.example", ADA = "ada@acme.example";
const bo = w.user(BO).named("Bo").savedSettings({ "rauntruth-theme": "dark" });

const theme = (page) => look(page, () => localStorage.getItem("rauntruth-theme"));
const open = (page, dlg) => until(page, (dlg) => document.querySelector(dlg).open, dlg);
const closed = (page, dlg) => until(page, (dlg) => !document.querySelector(dlg).open, dlg);
const listed = (page) => look(page, () => [...document.querySelectorAll("#whose-list label")].map((l) => `${l.querySelector("input").checked ? "* " : ""}${l.children[1].textContent}`));

// Bo's own computer, in the dark; then Ada signs in there with Dropbox for the first time, her own Dropbox holding no settings yet
const shared = w.device().signedInAs(bo).keeps({ "rauntruth-theme": "dark" }).opensTabs(), page = await shared.opens(undefined, { until: "title" });
await idle(page);
await page.click("#user-menu > summary");
await shot(page, shots, "menu-signed-in");
await page.click("#sign-out");
await idle(page);
check((await look(page, () => document.querySelector("#who-where").textContent)) === "On this device, not signed in", "signed out, the menu says so");
await page.click("#user-menu > summary");
await shot(page, shots, "menu-signed-out");
await expecting(/409/, async () => { await page.click("#sign-in"); await page.click("#sign-in-dropbox"); await open(page, "#whose-dlg"); });
const offered = await listed(page);
mustHold(offered.some((o) => o === `${BO} (Google)`) && offered.at(-1) === "* None of these: start new", "a first sign-in with Dropbox asks whose settings to use, none chosen", offered);
check(/ada@acme\.example \(Dropbox\)/.test(await page.textContent("#whose-who")), "and says which account signed in", await page.textContent("#whose-who"));
check(await page.textContent("#whose-title") === "Are any of these accounts yours too?", "the question is whose the accounts are", await page.textContent("#whose-title"));
await shot(page, shots, "question");
await page.click(`#whose-list label:has-text("${BO}")`);
await page.click("#whose-go");
await closed(page, "#whose-dlg");
await idle(page);
check(await theme(page) === "dark", "Bo's chosen, the page is in Bo's dark", await theme(page));

// the mistake has spread to Ada's own computer by her Dropbox
const own = await w.device().signedInWithDropboxAs(ADA).opens(undefined, { until: "title" });
await idle(own);
check(await theme(own) === "dark" && !await look(own, () => document.querySelector("#whose-dlg").open), "on another computer they follow, nothing asked", await theme(own));

// put right in Settings there
const settings = async (p) => { await p.click("#user-menu > summary"); await p.click("#open-settings"); await open(p, "#settings-dlg"); };
const saves = async (p) => { await p.click("#settings-save"); await closed(p, "#settings-dlg"); await idle(p); };
const box = `#settings-dlg [name="whose-settings"]`;
await settings(own);
check(await look(own, (box) => [...document.querySelectorAll(box)].map((b) => b.checked).join(), box) === "true", "Settings lists Bo's account as joined");
await shot(own, shots, "settings-joined");
await own.uncheck(box);
await saves(own);
check(await theme(own) !== "dark", "cleared, Ada has her own again", await theme(own));
await settings(own);
await own.check(box);
await saves(own);
check(await theme(own) === "dark", "and ticked again, Bo's");
await settings(own);
await own.uncheck(box);
await saves(own);

// back on the shared computer, her Dropbox carries the correction
await page.click("#user-menu > summary");
await page.click("#sign-out");
await idle(page);
await page.click("#user-menu > summary");
await page.click("#sign-in");
await page.click("#sign-in-dropbox");
await until(page, () => !document.querySelector("#sign-out").hidden);
await idle(page);
check(await theme(page) !== "dark" && !await look(page, () => document.querySelector("#whose-dlg").open), "the shared computer follows the correction, nothing asked again", await theme(page));
check(bo.settingsSaved()["rauntruth-theme"] === "dark", "and Bo's own settings were never touched", bo.settingsSaved());

// what Bo keeps on this computer is his: Clear all, pressed as Ada, leaves it to its own tick
const ownTicks = () => look(page, () => [...document.querySelectorAll('#settings-dlg input[name="device-only"]')].map((i) => i.closest("label").textContent.trim()));
await settings(page);
const before = await ownTicks();
await page.click('#settings-dlg [data-fold-action="device"]');
const after = await ownTicks();
check(before.length > 1 && after.length === 1 && after[0].includes(`Settings of ${BO} (Google)`) && await page.locator('#settings-dlg [data-fold-action="device"]').count() === 0,
  "Clear all forgets this device's own settings and leaves another person's, and is offered no more", { before, after });
await page.click("#settings-cancel");
await closed(page, "#settings-dlg");

// from one account straight to another: another of the same company's, which its window is told, then another company's
const entry = async (p) => { await p.click("#user-menu > summary"); const says = (await p.textContent("#sign-in")).trim(); await p.click("#sign-in"); await open(p, "#sign-in-dlg"); return says; };
check(await entry(page) === "Switch Account…" && await page.textContent("#sign-in-title") === "Switch Account" && (await page.textContent("#sign-in-who")).includes(`${ADA} (Dropbox)`),
  "signed in, the menu offers Switch Account, saying who is signed in", await page.textContent("#sign-in-dlg"));
await shot(page, shots, "switch-account");
check(w.dropbox.asked().every((q) => !q.force_reauthentication), "a sign-in with Dropbox leaves the window as Dropbox has it");
await page.click("#sign-in-dropbox");
await closed(page, "#sign-in-dlg");
await idle(page);
check(w.dropbox.asked().at(-1).force_reauthentication === "true" && await look(page, () => document.querySelector("#who-where").textContent) === ADA,
  "Dropbox chosen again, its window lets another account be chosen", w.dropbox.asked().at(-1));
await entry(page);
await page.click("#sign-in-google");
await page.click("#guide-go");
await closed(page, "#sign-in-dlg");
await idle(page);
check(await look(page, () => document.querySelector("#who-where").textContent) === BO && await theme(page) === "dark", "and Google chosen, Bo is signed in, in his dark", await theme(page));
await w.end();
