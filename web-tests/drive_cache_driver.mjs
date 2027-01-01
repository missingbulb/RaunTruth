// Drives the Google Drive dialog (web/) in headless Chromium against the Drive fake, whose files' bytes can change,
// and which gives each file's SHA-256 only where a request's fields ask for it, as Drive does. Checks req/shell/drive/kept-images:
// a recent image opens from this device with no call to Drive; one chosen from Drive, in the list or by its link,
// opens from this device once its SHA-256 matches Drive's (the listing's, or the file's details for a link); one
// changed on Drive is downloaded again and kept in place of the old; with no SHA-256 from Drive it is downloaded,
// and with none to be had it does not open from this device. Then req/shell/load/recents-tip: opening a kept image from the dialog shows
// a tip at the image selector; its × closes it for good, a page opened with it closed too, and opening the selector does too.
// How it works: before each open the page's own record of the image open (st.fileName, st.sha) is cleared in the page, so
// the open the test makes next is the one its checks see, the same image's being already there; the copy kept on this
// device is read from Cache Storage and hashed in the page, its write held back once at Cache.put, and the tips closed are cleared there to show the tip again.
// The world says none of these, so they are made raw; a tip's screenshot is clipped to the selector's corner.
// Optional SHOTS: a directory for a screenshot. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_cache_driver.mjs [SHOTS]
import { createHash } from "node:crypto";
import path from "node:path";
import { testWorld, panel, until, idle, pressDrive, pickRecent, expecting, check, image, look } from "./world.mjs";

const [shots] = process.argv.slice(2);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const w = await testWorld();
// a.png on Drive, whose bytes the test changes
const cache = w.folder("Cache").public(), PNG = image.png("a.png");
const FILE = cache.holds(PNG, { createdTime: "2026-10-01T10:00:00Z" });
// the folder's link, which the dialog remembers until a file's link is opened in its place
const FOLDER = `https://drive.google.com/drive/folders/${cache.id}`;
// a device of its own, remembering the folder's link; keys: kept before the page opens
async function open(keys = {}) {
  const device = w.visitorWithLink(cache).kept().keeps(keys);
  return { device, page: await device.opens(undefined, { until: "title" }) };
}
const { device, page } = await open();
// every request the page made of Drive since the test last marked where they start, by kind: list, details or download
let mark = 0;
const calls = () => w.driveCalls().slice(mark), kinds = () => calls().map((c) => c.kind), cleared = () => { mark = w.driveCalls().length; };

// the image's downloads among them
const downloads = () => calls().filter((c) => c.kind === "download" && c.id === FILE.id).length;
// opens a.png from the Drive dialog, or from the recents, and waits until the page holds it
const fromDialog = async (p = page) => {
  await pressDrive(p);
  const own = panel(p, "browser");
  if (await own.inputValue("#viewer-link") !== FOLDER) { await own.fill("#viewer-link", FOLDER); await own.click("#viewer-go"); }
  await p.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 1);
  await p.evaluate(() => { st.fileName = ""; st.sha = ""; });
  await p.dblclick("#remote-list .item");
  check(await look(p, () => st.fileName === "a.png"), "a.png opens from the Drive dialog");
};
const fromLink = async () => {
  await pressDrive(page);
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 1);
  await page.evaluate(() => { st.fileName = ""; st.sha = ""; });
  await panel(page, "browser").fill("#viewer-link", `https://drive.google.com/file/d/${FILE.id}/view`);
  await panel(page, "browser").click("#viewer-go");
  check(await look(page, () => st.fileName === "a.png"), "a.png opens from its link");
};
const fromRecents = async () => {
  await page.evaluate(() => { st.fileName = ""; st.sha = ""; });
  await pickRecent(page);
  await page.waitForFunction(() => st.fileName === "a.png");
};
// the SHA-256 of the copy kept on this device
const keptSha = () => page.evaluate(async () => {
  const c = await caches.open("rauntruth-images-v1"), [q] = await c.keys();
  if (!q) return null;
  const b = await (await c.match(q)).arrayBuffer();
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
});
// the open gone as far as it goes with no Python: its SHA-256 taken, the image queued for Python
// a visit reads Drive once (req/shell/drive/storage), so a change made there is seen on the next
const nextVisit = async () => {
  await idle(page);
  const at = new URL(page.url());
  await device.visits(at.pathname + at.search, { in: page, until: "none" }); // visits again on purpose (a new visit is the subject): the next visit is where a change on Drive shows
  await page.waitForFunction(() => window.$ && !!$("#title").textContent);
};
const settle = async (p = page) => { await p.waitForFunction(() => !!st.sha); await idle(p); };
const tip = (p = page) => look(p, () => { const t = document.querySelector(".tip-bubble[data-tip]"); return t && !t.hidden ? t.dataset.tip : null; });

try {
  // the copy's write held back, its thumbnail's let through: the page is at work until it is kept, so the open's own click
  // ends only then
  const release = await page.evaluateHandle((id) => {
    const put = Cache.prototype.put;
    let go;
    const held = new Promise((ok) => { go = ok; });
    Cache.prototype.put = async function (q, r) { if (String(q.url ?? q).includes(id) && !String(q.url ?? q).includes("drive-thumb/")) await held; return put.call(this, q, r); };
    return () => { Cache.prototype.put = put; go(); };
  }, FILE.id);
  const opening = fromDialog();
  await page.waitForFunction(() => !!st.sha && shellForTests.work.doing.join() === "an image kept");
  check(await look(page, async () => !(await (await caches.open("rauntruth-images-v1")).keys()).length), "an image shown and not yet kept leaves the page at work");
  await release.evaluate((go) => go());
  await opening;
  await until(page, async () => (await (await caches.open("rauntruth-images-v1")).keys()).length === 1);
  check(downloads() === 1 && (await tip()) === null, "a first open downloads the image, and shows no tip");

  // ---- req/shell/drive/kept-images ----
  cleared();
  await fromDialog(); await settle();
  check(downloads() === 0 && !kinds().includes("details"), `kept, and matching the listing's SHA-256, it opens from this device with no further request: ${kinds()}`);
  check((await tip()) === "recent-files", "and the tip shows");
  const near = await look(page, () => {
    const t = document.querySelector(".tip-bubble[data-tip]").getBoundingClientRect(), a = $("#image-pick").getBoundingClientRect();
    return Math.hypot((t.left + t.right) / 2 - (a.left + a.right) / 2, Math.min(Math.abs(t.top - a.bottom), Math.abs(t.bottom - a.top)));
  });
  check(near < 200, `the tip sits by the image selector: ${Math.round(near)} px away`);
  check(/To load recent files click here/.test(await page.textContent(".tip-bubble[data-tip]")), "and says to click there for recent files");
  if (shots) await page.screenshot({ path: path.join(shots, "tip.png"), clip: { x: 0, y: 0, width: 520, height: 260 } });

  cleared();
  await fromRecents(); await settle();
  check(calls().length === 0, `from the recents, it opens from this device with no call to Drive: ${kinds()}`);
  cleared();
  await fromLink(); await settle();
  // the dialog's one batch request searching the folder for its models apart (req/shell/drive/dialog)
  const asked = calls().filter((c) => c.kind !== "batch" && !c.batched).map((c) => c.kind);
  check(downloads() === 0 && asked.join() === "details" && calls().filter((c) => c.kind === "batch").length <= 1,
    `by its link, the file's details give its SHA-256 (its folder already listed this visit), and it opens from this device: ${kinds()}`);

  // the file changes on Drive
  w.rewriteFile(FILE, Buffer.concat([PNG.bytes, Buffer.from([0])]));
  await nextVisit();
  cleared();
  await fromDialog();
  await until(page, async (want) => {
    const c = await caches.open("rauntruth-images-v1"), [q] = await c.keys(), b = await (await c.match(q)).arrayBuffer();
    return b.byteLength === want;
  }, FILE.bytes.length);
  check(downloads() === 1, `changed on Drive, it is downloaded again: ${kinds()}`);
  check((await keptSha()) === sha(FILE.bytes), "and kept in place of the old copy");
  cleared();
  await fromDialog(); await settle();
  check(downloads() === 0, "after which it opens from this device again");

  // Drive gives no SHA-256, or cannot be asked: downloaded
  w.driveWithoutChecksums();
  await nextVisit();
  cleared();
  await fromDialog(); await settle();
  check(downloads() === 1, `with no SHA-256 in the listing, it is downloaded: ${kinds()}`);
  cleared();
  await fromLink(); await settle();
  check(downloads() === 1, `with no SHA-256 in the file's details, it is downloaded: ${kinds()}`);
  // a link's details also name the file, so with them unreachable nothing opens: the dialog shows the error
  w.driveWithoutChecksums(false).driveDetailsDown();
  await nextVisit();
  cleared();
  await expecting(/ERR_FAILED/, async () => {
    await pressDrive(page);
    await page.evaluate(() => { st.fileName = ""; st.sha = ""; });
    await panel(page, "browser").fill("#viewer-link", `https://drive.google.com/file/d/${FILE.id}/view`);
    await panel(page, "browser").click("#viewer-go");
  });
  check(await look(page, () => !st.fileName && $("#remote-msg").classList.contains("err")), `with the file's details unreachable, the kept copy does not open, and the dialog shows the error: "${await page.textContent("#remote-msg")}"`);
  await page.click("#remote-dlg button[value=close]");
  w.driveDetailsDown(false);
  await idle(page);
  w.driveWithoutChecksums(); cleared();
  await fromRecents(); await settle();
  check(calls().length === 0, `from the recents it still opens from this device, with no call to Drive: ${kinds()}`);
  await idle(page);
  w.driveWithoutChecksums(false);

  // ---- req/shell/load/recents-tip ----
  // opening the recents above closed the tip for good; start again
  check((await look(page, () => JSON.parse(localStorage.getItem("rauntruth-tips-closed")) || [])).includes("recent-files"), "opening the recents has closed the tip for good");
  await page.evaluate(() => localStorage.removeItem("rauntruth-tips-closed"));
  await fromDialog(); await settle();
  await page.click(".tip-bubble[data-tip] .x");
  check((await tip()) === null && (await look(page, () => JSON.parse(localStorage.getItem("rauntruth-tips-closed")))).includes("recent-files"), "the tip's × closes it, and its id is kept");
  await fromDialog(); await settle();
  check((await tip()) === null, "a closed tip does not show again");
  {
    cleared();
    const seeded = await open({ "rauntruth-tips-closed": JSON.stringify(["recent-files"]) });
    await fromDialog(seeded.page); await settle(seeded.page);
    await fromDialog(seeded.page); await settle(seeded.page);
    check(downloads() === 1 && (await tip(seeded.page)) === null, "a page opened with the tip closed opens a kept image with no tip");
    await seeded.device.close();
  }

  // opening the selector closes it too
  await page.evaluate(() => localStorage.removeItem("rauntruth-tips-closed"));
  await fromDialog(); await settle();
  check((await tip()) === "recent-files", "with the closed tips cleared, it shows again");
  await pickRecent(page, null); await page.click("#image-pick");
  check((await tip()) === null && (await look(page, () => JSON.parse(localStorage.getItem("rauntruth-tips-closed")) || [])).includes("recent-files"), "opening the selector closes it for good");

  await page.click("#user-menu summary"); await page.click("#open-settings");
  check(await look(page, () => $("#settings-dlg").open) && !!(await page.$('#settings-dlg input[name="rauntruth-tips-closed"][value="recent-files"]')), "Settings lists the closed tip, to clear");
} finally {
  await device.close(); await w.end();
}
