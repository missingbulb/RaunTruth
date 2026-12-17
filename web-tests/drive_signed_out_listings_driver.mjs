// Drives the Open Image dialog (web/) in headless Chromium against the Drive fake, and checks req/shell/drive/dialog's sign-out:
// a study index read while signed in is kept as read signed in; signing out forgets every index read signed in, or kept with no
// word of how it was read, and keeps those the site's key read; the folder listings a page of before kept are gone.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_signed_out_listings_driver.mjs
import { idle } from "./page_until.mjs";
import { pressDrive } from "./drive_open.mjs";
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
try {
  w.site.withGoogle();
  const ada = w.user("ada@acme.example").named("Ada Lovelace");
  const root = w.folder("Lab").readableBy(ada), data = root.folder("Data").readableBy(ada);
  const day = data.holds(image.png("day 7.png"));
  root.saysStudy({ folders: [data.id] }).indexes([{ id: day.id, name: "day 7.png", folder: data.id, path: ["Data"], size: day.bytes.length, sha: null, modified: null }]);
  w.studies.rootedAt("teststudy", root.id);
  const empty = { folders: [], images: [] };
  const device = w.device().signedInAs(ada).keeps({
    "nor-drive-listings": JSON.stringify({ byHer000000000000001: { at: 1, name: "Kept", items: [], signedIn: true } }),
    "rauntruth-study-index": JSON.stringify({ byKey00000000000001: { at: 1, index: empty, signedIn: false }, unsaid0000000000001: { at: 1, index: empty } }),
  });
  const page = await device.opens("teststudy", { until: "title" });
  check(await page.evaluate(() => localStorage.getItem("nor-drive-listings") === null), "the folder listings a page of before kept are gone");

  await pressDrive(page);
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 1);
  await idle(page);
  const kept = await page.evaluate((id) => JSON.parse(localStorage.getItem("rauntruth-study-index"))[id], root.id);
  check(kept?.signedIn === true, "a study index read while signed in is kept as read signed in", kept);
  await page.keyboard.press("Escape");

  await page.click("#user-menu > summary");
  await page.click("#sign-out");
  await idle(page);
  const left = Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem("rauntruth-study-index") || "{}"))).sort();
  check(left.join() === "byKey00000000000001", "signing out keeps only the study indexes the site's key read", left);
} finally {
  await browser.close();
  server.close();
}
