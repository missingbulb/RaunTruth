// Drives the Image Viewer's own image browser (req/viewer/image-browser) in its Open Image dialog, in headless Chromium against
// the Drive fake: a pasted folder link lists its subfolders then its images; down into a subfolder, back by the trail and by Up
// with no request; Up above the pasted folder by one request for its parent, signed in; signed out, Drive gives no parent and
// the browser says so and stays; only the kinds the viewer opens are listed; the dialog opens again on the link last pasted; an image's link opens it at once;
// the dialog opened while the browser is still on its way shows the browser once it comes.
// Exits 1 on a failed check, 2 when it cannot run.
//   node studies/viewer/web-tests/image_browser_driver.mjs
// How it works: a plain page test, but for the cases wrapped in covering() (instruments/store_cells.mjs): store-matrix
// claims, each proven from the Drive fake's answers and V8's call count of the place's own handler, its CPU seconds held
// to store_matrix_budget.json; the census reads the claims off these calls, so their arguments stay string literals.
import { pressDrive } from "../../../web-tests/drive_open.mjs";
import { pw, launch, check, expecting } from "../../../web-tests/harness.mjs";
import { covering } from "../../../web-tests/instruments/store_cells.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { look, panel, world } from "../../../web-tests/world.mjs";
import { image } from "../../../web-tests/images.mjs";
import { legend } from "../../../web-tests/keys_legend.mjs";
import { idle, orMissed } from "../../../web-tests/page_until.mjs";
import { held } from "../../../web-tests/held.mjs";
import { unsettled } from "../../../web-tests/page_acts.mjs";
import { STEP } from "../../../web-tests/deadlines.mjs";

const { origin, server } = await serveSite({ "/web/python_worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
w.site.withGoogle();
const ada = w.user("ada@acme.example").named("Ada");
// Above / Pasted / {Sub / deep.tif, x.png}, every folder shared by link
const above = w.folder("Above").public(), pasted = above.folder("Pasted").public(), sub = pasted.folder("Sub").public();
sub.holds(image.png("deep.png")); pasted.holds(image.png("x.png"));
// kinds the viewer does not open, by its files.accept, are not listed
for (const name of ["photo.jpg", "notes.pdf"]) pasted.holds(image.bytes(name, 100, "application/octet-stream"));
// a file the page keeps beside the images, of a kind the viewer opens, is never listed as an image (req/shell/data/hidden-files)
pasted.holds({ name: "RaunTruth-previews.tiff", bytes: Buffer.from("{}") });
const LINK = `https://drive.google.com/drive/folders/${pasted.id}`;

const rows = (page) => page.evaluate(() => [...document.querySelectorAll("#remote-list .item")].map((e) => (e.classList.contains("folder") ? "/" : "") + e.querySelector(".name").textContent));
// the viewer's own browser, in the frame the dialog holds it in
const own = (page) => panel(page, "browser");
const trail = (page) => own(page).evaluate(() => [...document.querySelectorAll("#viewer-trail button")].map((b) => b.textContent).join(" / "));
const listing = (page, want) => orMissed(page.waitForFunction((r) => JSON.stringify([...document.querySelectorAll("#remote-list .item")]
  .map((e) => (e.classList.contains("folder") ? "/" : "") + e.querySelector(".name").textContent)) === r, JSON.stringify(want), { timeout: STEP }));
const details = (from) => w.drive.calls.slice(from).filter((c) => c.kind === "details").length;

let page = await w.device().signedInAs(ada).opens(undefined, { until: "title" });
await pressDrive(page);
await own(page).waitForSelector("#viewer-link");
await check(await own(page).isVisible("#viewer-link") && await own(page).isVisible("#viewer-go"), "the Image Viewer's dialog has its own link box and Go");
await check(!(await page.evaluate(() => !!document.querySelector("#viewer-link"))), "in a frame of the study's own, none of it in the page");
await check(await look(page, () => document.activeElement?.closest("#remote-dlg") && document.activeElement.textContent) === "Cancel", "opened, the dialog starts on its cancel, not in the frame", await look(page, () => document.activeElement?.outerHTML.slice(0, 120)));
// a link of a storage system the page lacks: said, with an email asking for it (req/shell/support-requests)
await own(page).fill("#viewer-link", "https://app.box.com/s/acme123"); await own(page).click("#viewer-go"); await idle(page);
const boxed = await page.evaluate(() => { const m = document.querySelector("#remote-msg"); return { text: m.textContent, href: m.querySelector("a")?.href }; });
await check(/^Box is not supported yet/.test(boxed.text) && /^mailto:.*Box/.test(boxed.href), "a Box link is said to be not supported yet, with an email asking for it", boxed);
// a press in the frame is one the page never hears of: the keyboard stays there all the same as the rows come (req/shell/dialogs/first-focus)
await own(page).click("#viewer-link"); await own(page).fill("#viewer-link", LINK); await own(page).press("#viewer-link", "Enter");
await listing(page, ["/Sub", "x.png"]); await idle(page);
await check(await look(page, () => document.activeElement?.localName) === "iframe", "who typed the link in the frame keeps the keyboard there as what it lists comes", await look(page, () => document.activeElement?.outerHTML.slice(0, 120)));
await check(JSON.stringify(await rows(page)) === '["/Sub","x.png"]', "a folder link lists its subfolders, then the images of the kinds the viewer opens, none of the page's own files", await rows(page));

await page.dblclick('#remote-list .item.folder:has(.name:text-is("Sub"))');
await listing(page, ["deep.png"]);
await check((await trail(page)).split(" / ").length === 2, "down into a subfolder, the trail names both", await trail(page));
const upLook = await own(page).evaluate(() => { const u = document.querySelector("#viewer-up"), t = document.querySelector("#viewer-trail");
  return { text: u.textContent, link: getComputedStyle(u).color === getComputedStyle(t.querySelector("button")).color && getComputedStyle(u).borderStyle === "none",
    first: u.parentElement.firstElementChild === u && !!(u.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
await check(upLook.text === "..\\" && upLook.link && upLook.first, "Up is a ..\\ link, drawn as the trail's links, heading the folder path", upLook);
// its help is the page's box, drawn inside the dialog, which is above all else on the page
await own(page).hover("#viewer-up");
await orMissed(page.waitForFunction(() => document.querySelector("#remote-dlg #tip:not([hidden])")?.textContent === "The folder holding this one", null, { timeout: STEP }));
await check(await page.isVisible("#remote-dlg #tip"), "Up's help shows over the dialog", await page.textContent("#tip"));
let from = w.drive.calls.length;
await own(page).click("#viewer-up");
await listing(page, ["/Sub", "x.png"]);
await idle(page);
await check(details(from) === 0, "Up within the trail lists the folder above with no request for it", w.drive.calls.slice(from).map((c) => c.kind));

from = w.drive.calls.length;
await own(page).click("#viewer-up");
await listing(page, ["/Pasted"]);
await idle(page);
await check(details(from) === 1, "Up above the pasted folder asks Drive once for its parent, and lists it", w.drive.calls.slice(from).map((c) => c.kind));
await page.dblclick('#remote-list .item.folder:has(.name:text-is("Pasted"))');
await listing(page, ["/Sub", "x.png"]);
await page.dblclick('#remote-list .item:has(.name:text-is("x.png"))');
await orMissed(page.waitForFunction(() => !document.querySelector("#remote-dlg").open, null, { timeout: STEP }));
await check(!(await page.evaluate(() => document.querySelector("#remote-dlg").open)), "an image opened from the list closes the dialog");
await idle(page);
const keyed = await legend(page);
await check(await page.evaluate(() => !document.querySelector("#empty").checkVisibility()) && keyed.map((r) => r.key).join("") === "123",
  "an image open shows its channels' keys alone, no Model and no Markings key: the Image Viewer has no models (req/shell/image/keys)", keyed);

// an image of a kind the page has no reader for: said, with an email asking for it; a broken one offers none (req/shell/support-requests)
const odd = w.folder("Odd").public();
odd.holds({ name: "big.tif", bytes: Buffer.from([0x49, 0x49, 43, 0, 8, 0, 0, 0]) }); odd.holds({ name: "broken.tif", bytes: Buffer.from([0x49, 0x49, 42, 0, 0, 0, 0, 0]) });
await pressDrive(page);
await own(page).fill("#viewer-link", `https://drive.google.com/drive/folders/${odd.id}`); await own(page).click("#viewer-go");
await listing(page, ["big.tif", "broken.tif"]);
const opensNot = async (name) => {
  if (!(await page.evaluate(() => document.querySelector("#remote-dlg").open))) await pressDrive(page);
  await page.dblclick(`#remote-list .item:has(.name:text-is("${name}"))`);
  await orMissed(page.waitForFunction((n) => document.querySelector("#status").textContent === `${n} could not be opened`, name, { timeout: STEP }));
  await idle(page);
  return page.evaluate(() => [...document.querySelectorAll("#sb-now a")].filter((a) => a.checkVisibility()).map((a) => `${a.textContent} ${decodeURIComponent(a.href)}`));
};
let lacking, broken;
await expecting(/could not be read/, async () => { lacking = await opensNot("big.tif"); broken = await opensNot("broken.tif"); });
await check(lacking.length === 1 && /^Tell us you need it mailto:.*BigTIFF/.test(lacking[0]), "an image of a kind the page cannot read yet offers an email asking for that kind", lacking);
await check(broken.length === 0, "a broken one offers none", broken);

// a device no one is signed in on: Drive gives the site's key no folder's parent
page = await w.device().opens(undefined, { until: "title" });
await pressDrive(page);
await own(page).fill("#viewer-link", LINK); await own(page).click("#viewer-go");
await listing(page, ["/Sub", "x.png"]);
await own(page).click("#viewer-up");
await orMissed(page.waitForFunction(() => /holds this folder/.test(document.querySelector("#remote-msg").textContent), null, { timeout: STEP }));
await check(/holds this folder/.test(await page.textContent("#remote-msg")) && JSON.stringify(await rows(page)) === '["/Sub","x.png"]',
  "signed out, Up says Drive does not tell which folder holds this one, and the folder stays listed", await page.textContent("#remote-msg"));
await page.click("#remote-dlg button[value=close]");
await pressDrive(page);
await listing(page, ["/Sub", "x.png"]);
await check(await own(page).inputValue("#viewer-link") === LINK, "the dialog opens again on the link last pasted, listed at once", await own(page).inputValue("#viewer-link"));
// Escape with the keyboard in the browser closes the dialog, as it does elsewhere in it
await own(page).focus("#viewer-link"); await page.keyboard.press("Escape");
await orMissed(page.waitForFunction(() => !document.querySelector("#remote-dlg").open, null, { timeout: STEP }));
await check(!(await page.evaluate(() => document.querySelector("#remote-dlg").open)), "Escape in the browser closes the dialog");
await pressDrive(page);
await listing(page, ["/Sub", "x.png"]);

// an image's link opens it at once
const lone = w.file(image.png("lone.png"));
await own(page).fill("#viewer-link", `https://drive.google.com/file/d/${lone.id}/view`); await own(page).click("#viewer-go");
await orMissed(page.waitForFunction(() => !document.querySelector("#remote-dlg").open, null, { timeout: STEP }));
await check(!(await page.evaluate(() => document.querySelector("#remote-dlg").open)), "an image's link opens it at once");
await idle(page);

// the dialog opened before the viewer's browser has come: once it comes, the dialog is the browser's, saying nothing of the
// study's folders (#1461)
const late = w.device(), coming = held();
await (await late.context()).route("**/studies/viewer/web/image-browser/browser.js", async (r) => { await coming.hold(); await r.continue(); });
page = await late.opens(undefined, { until: "title" });
await coming.asked;
// the page's work is held with the browser, so the press does not wait for it to settle
await unsettled(page).evaluate(() => /** @type {HTMLElement} */ (document.querySelector("#load-remote")).click());
await page.waitForFunction(() => document.querySelector("#remote-dlg").open);
coming.release();
await orMissed(own(page).waitForSelector("#viewer-link", { timeout: STEP }));
await idle(page);
await check(await own(page).isVisible("#viewer-link") && !(await page.textContent("#remote-msg")).trim(),
  "Drive pressed before the viewer's browser came: once it comes the dialog is the browser's, with no word of a study folder", await page.textContent("#remote-msg"));

// a study naming a folder the shell handed it none of is refused: it lists what it was given and nothing else
const bogus = w.device().signedInAs(ada);
await (await bogus.context()).route("**/studies/viewer/web/image-browser/browser.js", (r) => r.fulfill({ contentType: "text/javascript",
  body: `export function mount(shell) { shell.answers("browser.opened", () => shell.browser.show(["${pasted.id}"]).catch(() => {})); return {}; }` }));
page = await bogus.opens(undefined, { until: "title" });
from = w.drive.calls.length;
await expecting(/ignored a message|study/i, async () => { await pressDrive(page); await idle(page); }, { maybe: true });
await check(!(await rows(page)).length && !w.drive.calls.slice(from).some((c) => c.kind === "list" && c.parent === pasted.id),
  "a folder the study was not handed is not listed, though it names its id", { rows: await rows(page), calls: w.drive.calls.slice(from) });

// The store matrix's cells of the browser (req/checks/store-matrix): Top / Mid / Low, each change made behind the page while it
// rests, or the network cut under a request held for it, and the browser's next request meeting it
const top = w.folder("Top").public(), mid = top.folder("Mid").public(), low = mid.folder("Low").public(), gone = top.folder("Gone").public();
low.holds(image.png("low.png"));
page = await w.device().signedInAs(ada).opens(undefined, { until: "title" });
await pressDrive(page);
await own(page).fill("#viewer-link", `https://drive.google.com/drive/folders/${mid.id}`); await own(page).click("#viewer-go");
await listing(page, ["/Low"]);
const said = () => page.textContent("#remote-msg");
// the calls that match held from act() on, the network cut once the first is asked, then what the page shows awaited; returns
// what lets them go and the network back
const cutUnder = async (match, act) => {
  const h = held();
  w.drive.hold = (c) => (match(c) ? h.hold() : null);
  await act();
  await h.asked;
  await page.context().setOffline(true, { cutting: true });
  await idle(page);
  return async () => { w.drive.hold = () => null; h.release(); await page.context().setOffline(false); await idle(page); };
};
let back;
await expecting(/offline|disconnected/i, async () => {
  await covering(page, "viewer.listing", "listing", "offline", async () => {
    back = await cutUnder((c) => c.kind === "list" && c.parent === low.id, () => unsettled(page).dblclick('#remote-list .item.folder:has(.name:text-is("Low"))'));
    await check(!(await rows(page)).includes("low.png"), "the network gone as a folder is listed: nothing of it is listed", await rows(page));
  });
  await back();
  await listing(page, ["low.png"]);
  await own(page).click("#viewer-up");
  await listing(page, ["/Low"]);
  await covering(page, "viewer.up", "id", "offline", async () => {
    back = await cutUnder((c) => c.kind === "details" && c.id === mid.id, () => own(page).unsettled().click("#viewer-up"));
    await check(!(await trail(page)).includes("Folder / Folder"), "the network gone as Up asks for the folder above: the trail stays", await trail(page));
  });
  await back();
}, { maybe: true });
await listing(page, ["/Low"]);
await expecting(/404/, async () => {
  w.removeFile(mid.record);
  await covering(page, "viewer.up", "id", "deleted", async () => {
    await own(page).click("#viewer-up");
    await check((await said()).trim() && JSON.stringify(await rows(page)) === '["/Low"]', "the folder deleted elsewhere: Up says so, and its listing stays", { said: await said(), rows: await rows(page) });
  });
  w.removeFile(gone.record);
  await covering(page, "viewer.listing", "id", "deleted", async () => {
    await own(page).fill("#viewer-link", `https://drive.google.com/drive/folders/${gone.id}`); await own(page).click("#viewer-go");
    await check((await said()).trim() && !(await rows(page)).length, "a pasted link to a folder deleted elsewhere: the browser says so, and lists nothing", { said: await said(), rows: await rows(page) });
  });
});

await browser.close(); server.close();
