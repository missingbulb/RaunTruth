// Drives req/shell/account/sign-in-again in headless Chromium on TestStudy against the stand-in Google of stand_in_drive.mjs: a
// Google sign-in that has run out asks for one click on a page-wide overlay, then the work that waited for it carries on as planned.
// Opening /teststudy#<image>+model with the token run out shows the overlay, not the Open Image dialog; its button renews the
// sign-in and the image and its model open, with the same Drive requests as with a live token; Log Out signs out and reloads;
// a refusal of the old token coming once a new one is in leaves the new one standing;
// Escape and a click beside it close nothing; a refused Google window leaves it up with a line saying so; background work waits
// with no overlay and goes on once signed in; Study Setup asks the same and goes on with its checks; the Image Viewer, which reads nothing at its start, asks nothing
// until the click that opens from the store. Exits 1 on a failed check,
// 2 when it cannot run.
// How it works: Google's sign-in window is played by the stand-in's own knobs (what it answers, what it was asked), every
// dialog the page shows is recorded by an init script wrapping showModal, background work is a test button the init script
// adds that lists a folder through the page's own Drive module, and the page's clock is installed and run past the token's
// hour. The rest arranges, acts and reads through the world.
//   node web-tests/sign_in_again_driver.mjs ANSWERS STUDIES ROOT IMAGE SECOND
import { standIn, idle, modelBytes, played, ran, expecting, frames, look, unsettled, realWorldClock } from "./world.mjs";
import { held } from "./held.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { holdImages, folderImages } from "./folder_index.mjs";
import { modelName } from "../web/formats/image_names.js";
import { LOAD } from "./deadlines.mjs";

const [answers, studies, rootDir, image, second] = process.argv.slice(2);
const { w, drive, google, ROOT, root, studyFile, origin, open, check, done, deviceOf } = await standIn({ answers, studies, rootDir, rooted: true });
const OTHER = "someone@example.com", OWNER = "owner@acme.example";
const STUDY = "/web/teststudy";
const SHOTS = process.env.SIGN_IN_SHOTS || "";

// the images in a data folder of their own, indexed; the second image's common model beside it
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
holdImages(w.of(DATA), [image, second]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));
const bytes = fs.readFileSync(second), sha = createHash("sha256").update(bytes).digest("hex");
const H2 = "#" + sha.slice(0, 7);
w.of(DATA).holds({ name: modelName(path.basename(second)), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: OWNER,
  image: { name: path.basename(second), sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true }) }, { bySite: true });

// every dialog the page shows, by its id; the page's motions are recorded by its device
const motions = (d) => d.recordsMotions();
const watching = async (ctx) => {
  await ctx.addInitScript(() => {
    window.shownDialogs = [];
    const show = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () { window.shownDialogs.push(this.id); return show.call(this); };
  });
};
const OVERLAY = "#sign-in-again-dlg";
const overlay = (page) => look(page, (sel) => {
  const d = document.querySelector(sel);
  if (!d) return null;
  return { open: d.open, modal: d.matches(":modal"), title: d.querySelector("h2")?.textContent.trim(), button: d.querySelector("#sign-in-again")?.textContent.trim(),
    logo: !!d.querySelector("#sign-in-again svg"), out: d.querySelector("#sign-in-again-out")?.textContent.trim(), failed: d.querySelector("#sign-in-again-failed")?.hidden === false
      ? d.querySelector("#sign-in-again-failed").textContent : null, close: !!d.querySelector("[value=close], .close, [aria-label=Close]"),
    blur: getComputedStyle(d, "::backdrop").backdropFilter, lines: [...d.querySelectorAll("p:not([hidden])")].map((p) => p.textContent) };
}, OVERLAY);
const overlayShown = (page) => page.waitForFunction((sel) => document.querySelector(sel)?.open, OVERLAY, { timeout: LOAD });
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); } };
const imageAndModel = async (page) => {
  await page.waitForFunction((n) => st.fileName === n && !!shellForTests.page.get("image") && shellForTests.page.get("analysis") === "view" && $("#busy").hidden,
    path.basename(second), { timeout: LOAD });
  await idle(page);
};
const visit = (hash, more = {}) => open(true, { email: OTHER, prepare: watching, arranging: motions, at: `${origin}${STUDY}${hash}`, ...more });
const RUN_OUT = -60e3;

// ---- the address of an image and its model, with a live token: what Drive is asked, for the same load once the sign-in is renewed
let n = w.driveCalls().length;
let page = await visit(H2 + "+model");
await imageAndModel(page);
const live = w.driveCalls().slice(n).map((c) => c.kind).sort();
await deviceOf(page).close();

// ---- (a) the same address, the token run out: the overlay, over a blurred page, and no Open Image dialog
n = w.driveCalls().length;
const asks = google.asked.length;
page = await visit(H2 + "+model", { scale: 2, tokenLeft: RUN_OUT });
await overlayShown(page);
await idle(page);
let o = await overlay(page);
await check(o?.open && o.modal && o.title === "Sign-in expired" && o.button === "Sign back in" && o.logo && o.out === "Log Out" && !o.close && !o.lines.length,
  "opening an image's address with the sign-in run out shows the overlay: Sign-in expired, one button with Google's logo, Log Out, nothing else", o);
await check(/blur/.test(o.blur), "the page behind it is blurred", o.blur);
await check(await look(page, () => !shownDialogs.includes("remote-dlg") && !$("#remote-dlg").open && !st.fileName), "and not the Open Image dialog, nor an image yet",
  await look(page, () => shownDialogs));
// the page's own first motions, since it opened
await check((await ran(page, 0, [{ name: "sign-in-again-in" }])).missing !== true, "the overlay comes in by its motion, which ends");
await shot(page, "1-page-start-expired.png");

// ---- (d) Escape and a click beside it close nothing
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
await page.mouse.click(8, 8);
await frames(page);
await check((await overlay(page)).open, "Escape, twice, and a click beside the overlay leave it up");

// ---- Google's window closed: the overlay stays, a line under the button saying so
google.answer = "closed";
await expecting(/sign-in window/, async () => {
  await page.click("#sign-in-again");
  await page.waitForFunction(() => !$("#sign-in-again-failed").hidden);
});
google.answer = "grant";
o = await overlay(page);
await check(o.open && !!o.failed && await look(page, () => !st.fileName), "Google's window closed leaves the overlay up, a line under the button saying what went wrong", o);
await shot(page, "2-google-window-closed.png");

// ---- (b) its button renews the sign-in: the overlay goes, and the image and its model open, as with a live token
const closing = await played(page);
await page.click("#sign-in-again");
await imageAndModel(page);
o = await overlay(page);
await check(!o.open, "the button's click closes the overlay", o);
await check((await ran(page, closing, [{ name: "opacity" }])).missing !== true, "by its motion, which ends");
const renewed = w.driveCalls().slice(n).map((c) => c.kind).sort();
await check(JSON.stringify(renewed) === JSON.stringify(live), "the image and its model open, Drive asked what a live token's load asks", { live, renewed });
await check(await look(page, () => !shownDialogs.includes("remote-dlg") && location.hash.endsWith("+model")), "with no Open Image dialog between", await look(page, () => shownDialogs));
await check(google.asked.length - asks === 2 && google.asked.slice(asks).every((a) => a.prompt === "" && a.login_hint === "someone@example.com"),
  "Google is asked once a click, silently, for the same user", google.asked.slice(asks));
await shot(page, "3-signed-back-in.png");
await deviceOf(page).close();

// ---- (c) Log Out signs out and reloads the page
page = await visit("", { scale: 2, tokenLeft: RUN_OUT });
await overlayShown(page);
await Promise.all([page.waitForEvent("load"), page.click("#sign-in-again-out")]);
await page.waitForFunction(() => window.shellForTests && $("#status").textContent.startsWith("Ready"));
const after = await look(page, () => ({ kept: localStorage.getItem("rauntruth-google-sign-in"), open: !!document.querySelector("#sign-in-again-dlg")?.open, who: $("#who-where").textContent }));
await check(after.kept === null && !after.open && /not signed in/.test(after.who), "Log Out signs out and reloads the page, signed out", after);
await shot(page, "5-logged-out.png");
await deviceOf(page).close();

// ---- (d) a setting changed after Google stopped taking the token, its save waiting for the user to sign back in, then Log Out:
// the save ends quietly, the setting kept on the device as theirs for their next sign-in (#1713)
page = await visit("");
await page.waitForFunction(() => $("#status").textContent.startsWith("Ready"));
await w.device().googleRefusesTokens();
let theme;
await expecting(/401/, async () => {
  await page.click("#theme");
  theme = await look(page, () => localStorage.getItem("rauntruth-theme"));
  await page.waitForFunction(() => [...document.querySelectorAll('#sb-calls .net-call[data-server="drive"]')].some((c) => /settings.*sign back in/.test(c.textContent)),
    null, { timeout: LOAD });
  await page.click("#user-menu > summary");
  await page.click("#sign-out");
  await idle(page);
});
await check(await look(page, (theme) => Object.values(JSON.parse(localStorage.getItem("rauntruth-settings-files")).layers).some((l) => l.who && l.values["rauntruth-theme"] === theme), theme), "a setting whose save Log Out cut short stays on the device as theirs, with no warning");
await deviceOf(page).close();

// ---- (d2) Google refusing three requests of one token, two of them only once a new one is in: a refusal of the old token
// leaves the new one standing, and Google is asked once
page = await visit("");
await page.waitForFunction(() => $("#status").textContent.startsWith("Ready"));
await idle(page);
await w.device().googleRefusesTokens();
{
  const settings = held(), read = held(), asked = google.asked.length;
  const kept = () => look(page, () => !!JSON.parse(localStorage.getItem("rauntruth-google-sign-in")).token);
  google.hold = () => { google.hold = () => null; return settings.hold(); };
  w.driveHolds((call) => (call.id === DATA ? read.hold() : null));
  await expecting(/401/, async () => {
    await unsettled(page).click("#theme");
    await realWorldClock(page).past();
    await settings.asked;
    // each asked in a task of its own, so that Drive's questions of one moment, which travel together, are two requests here
    await page.evaluate(([late, soon]) => import(location.origin + "/web/storage/systems/drive.js").then(async ({ drive: remote }) => {
      window.reads = {};
      for (const [k, id] of [["late", late], ["soon", soon]]) {
        remote.name(id).orThrow().then((n) => { window.reads[k] = n; }, (e) => { window.reads[k] = "error: " + e.message; });
        await new Promise((ok) => setTimeout(ok, 20));
      }
    }), [DATA, ROOT]);
    await read.asked;
    await page.waitForFunction(() => window.reads.soon);
    await check(google.asked.length === asked + 1 && await kept(), "a refused token is renewed in the click", google.asked.length - asked);
    const saved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.status() === 200);
    settings.release();
    await Promise.race([saved, page.waitForFunction(() => !JSON.parse(localStorage.getItem("rauntruth-google-sign-in")).token)]);
    await check(await kept() && google.asked.length === asked + 1, "the settings' request refused late leaves the new token standing", { kept: await kept(), asked: google.asked.length - asked });
    w.driveHolds(null); read.release();
    await page.waitForFunction(() => window.reads.late || $("#sign-in-again-dlg").open);
    await idle(page);
    await check(await kept() && google.asked.length === asked + 1 && !(await overlay(page)).open, "and so does a read refused late, which goes again with it",
      { kept: await kept(), asked: google.asked.length - asked, reads: await look(page, () => window.reads) });
  });
}
await deviceOf(page).close();

// ---- (e) background work with the token run out shows no overlay: Study Setup's checks when the network comes back wait, the status
// bar saying so, and go on once the person signs back in by a click that reads Drive: a control of the test's own, reading Drive the
// way any of the page's controls does
const reader = (ctx) => ctx.addInitScript((folder) => addEventListener("DOMContentLoaded", () => {
  const b = Object.assign(document.createElement("button"), { id: "test-read", textContent: "read" });
  b.style.cssText = "position:fixed;left:0;bottom:0;z-index:99999";
  b.onclick = () => import(location.origin + "/web/storage/systems/drive.js").then(({ drive: remote }) => remote.list(folder, ".png").orThrow()).then((l) => (b.dataset.got = l.length), (e) => (b.dataset.got = "error: " + e.message));
  document.body.append(b);
}), DATA);
page = await open(true, { setup: true, arranging: motions, prepare: async (ctx) => { await watching(ctx); await reader(ctx); await ctx.clock.install(); } });
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
await idle(page);
await page.clock.fastForward("01:05:00");
await deviceOf(page).goesOffline(page);
await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
n = w.driveCalls().length;
await deviceOf(page).backOnline(page);
await page.waitForFunction(() => /sign back in/.test($("#sb-calls").textContent));
await idle(page);
await check(!(await overlay(page)).open && !w.driveCalls().slice(n).some((c) => c.kind === "batch"),
  "background work with the token run out shows no overlay, asks Drive nothing, and the status bar says it waits", await look(page, () => $("#sb-calls").textContent));
await page.click("#test-read");
await page.waitForFunction(() => $("#test-read").dataset.got && !/sign back in/.test($("#sb-calls").textContent));
await idle(page);
await check(w.driveCalls().slice(n).some((c) => c.kind === "batch") && !(await overlay(page)).open, "a click that reads Drive signs back in, and the work that waited goes on",
  w.driveCalls().slice(n).map((c) => c.kind));
await deviceOf(page).close();

// ---- (f) Study Setup, the token run out: the overlay, and its checks go on once signed back in
page = await open(true, { setup: true, scale: 2, tokenLeft: RUN_OUT, prepare: watching, arranging: motions });
await overlayShown(page);
await idle(page);
await check((await overlay(page)).open && await look(page, () => !document.querySelector("#setup-note button")), "Study Setup with the sign-in run out shows the overlay, and no button of its own", await overlay(page));
await shot(page, "4-study-setup.png");
await page.click("#sign-in-again");
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1 && $("#setup-note").hidden, null, { timeout: LOAD })
  .catch(async () => check(false, "signed back in, Study Setup's checks go on and the folders show", await look(page, () => $("#setup-note").textContent)));
await check(!(await overlay(page)).open, "and the overlay is gone");
await deviceOf(page).close();

// ---- (g) the Image Viewer, which has no folder of its own to read, the token run out: nothing is asked until
// the click that opens from the store
page = await visit("", { tokenLeft: RUN_OUT, at: `${origin}/web/viewer` });
await page.waitForSelector("#load-remote:not([disabled])");
await idle(page);
await check(!(await overlay(page))?.open && await look(page, () => !shownDialogs.includes("sign-in-again-dlg")), "a study that reads nothing at its start opens with no overlay", await look(page, () => shownDialogs));
const before = google.asked.length;
await page.click("#load-remote");
await page.waitForFunction(() => $("#remote-dlg").open);
await idle(page);
await check(google.asked.length === before + 1 && !(await overlay(page))?.open, "the click that opens from the store renews the sign-in itself, with no overlay", google.asked.length - before);
await deviceOf(page).close();

await done(0);
