// Drives Data Management (web/study-management/data_mode.js, web/storage/systems/drive.js, web/shell/account.js) in headless Chromium, against the Google fakes
// as stand_in_drive.mjs sets them up, serving ROOT, for a study manager whose token is from before sign-in asked for
// Drive's per-file permission: the first click on a Drive control renews it, Google asked for the permission too, and
// the folders Drive's sharing lets the user add to are writable, none picked or approved; a sign-in whose permission
// Google does not give reads every folder as No permission, saying how to give it, and on the study's page Upload is off,
// saying so, as it is for an image of this computer, which is warned of once annotated. Checks req/shell/data/drive-access,
// req/shell/account/sign-in and req/shell/extractions/save. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_write_permission_driver.mjs ANSWERS STUDIES ROOT
import { standIn, orMissed, until, idle, look, act, fromScratch, unfoldTo, googlePickerOf, DRIVE_FILE } from "./world.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, tester, open, deviceOf, dataManagement, check, done } = await standIn({ answers, studies, rootDir });
const BEFORE = "openid email profile https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.readonly";

// the folders' headings and the access badge each shows, once every one has been read: none where the folder is writable
const access = (page, all) => orMissed(until(page, (all) => {
  const a = [...document.querySelectorAll("#images-rows .folder-head")].map((h) => h.querySelector(".access")?.textContent ?? null);
  return a.length && a.every((x) => x === all) && a;
}, all, { timeout: STEP }));

let page = await open(true, { scopes: BEFORE });
await dataManagement(page);
const asked = w.googleAsked().map((o) => o.scope).find((s) => s?.split(" ").includes(DRIVE_FILE)) ?? null;
await check(!!asked, "a token from before is renewed on the click opening Data Management, Google asked for the per-file permission too", w.googleAsked());
const writable = await access(page, null);
await check(!!writable, "then every folder the user may add to is writable, no badge saying otherwise, none of them picked", writable);
await check(await look(page, () => !document.querySelector("#data-approve, .gt-approve")), "nothing offers to approve the site or its folders");
await check(!googlePickerOf(page).loads, "Google's picker is never loaded", googlePickerOf(page));
await deviceOf(page).close();

// Google gives the token without the per-file permission, its box left unticked
tester.without(DRIVE_FILE);
const wrote = w.driveWrites().length;
page = await open(true, { scopes: BEFORE });
await dataManagement(page);
const viewOnly = await access(page, "No permission");
await check(!!viewOnly, "a sign-in without the per-file permission reads every folder as No permission", viewOnly);
const why = await page.getAttribute("#images-rows .folder-head .access", "data-help");
await check(/sign out/i.test(why || "") && /tick/i.test(why || "") && !/owner/.test(why || ""), "saying to sign in again ticking the box, not to ask the folder's owner", why);
await check(await orMissed(until(page, () => /not written/.test($("#data-index").textContent) && $("#data-index").checkVisibility(), null, { timeout: STEP })) && w.driveWrites().length === wrote,
  "and writes nothing, saying the study index was not written", w.driveWrites().slice(wrote));
const after = w.googleAsked().length;
await page.click("#user-menu summary"); await page.click("#who-avatar");
await check(w.googleAsked().length === after, "and a later click asks Google nothing more", w.googleAsked().length - after);
await deviceOf(page).close();

// the study's page for that tagger: a Drive image is annotated with no warning, and Upload is off with the way to
// give the permission
const png = w.driveFiles().find((f) => f.name === "c.png");
page = await open(true, { scopes: BEFORE });
await page.click("#load-remote");
await unfoldTo(page, `#remote-list .item[data-id="${png.id}"]`);
await page.dblclick(`#remote-list .item[data-id="${png.id}"]`);
await page.waitForFunction((n) => st.fileName === n && !!shellForTests.page.get("image"), png.name);
const warning = () => look(page, () => { const n = $("#notice"), r = n.getBoundingClientRect(), v = $("#view").getBoundingClientRect(); return n.checkVisibility() ? { says: $("#notice-text").textContent, top: r.top - v.top, off: (r.left + r.right) / 2 - (v.left + v.right) / 2 } : null; });
// a run made, then Upload's dialog opened and shut again: whether its button is off, and why
const upload = async (access) => {
  await fromScratch(page, "#run"); await idle(page);
  if (access) await page.waitForFunction((a) => $("#left .gt-access").dataset.access === a, access);
  await act(page, () => $("#gt-submit").click());
  const said = await look(page, () => ({ open: $("#gt-dlg").open, off: $("#gt-send").disabled, why: $("#gt-send").dataset.help }));
  await page.click("#gt-close");
  return said;
};
let off = await upload("unpermitted");
await check(await warning() === null, "annotating an image from Drive warns of nothing", await warning());
await check(off.open && off.off && /No permission/.test(off.why) && /sign out/i.test(off.why), "without the per-file permission Upload is off, and says to sign in again ticking its box", off);
await page.setInputFiles("#file", { name: "here.png", mimeType: "image/png", buffer: png.bytes });
off = await upload();
const warned = await warning();
await check(/local files/.test(warned?.says ?? "") && Math.abs(warned.top - 56) <= 1 && Math.abs(warned.off) <= 1, "annotating an image of this computer warns that its model cannot be saved, at the top of the view, across its middle", warned);
await check(off.open && off.off && /local files/.test(off.why), "and its Upload is off, and says why", off);
await done(0);
