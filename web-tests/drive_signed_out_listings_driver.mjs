// Drives the Google Drive dialog (web/) in headless Chromium against the Drive fake, and checks
// req/shell/drive/offline-listing's sign-out: a folder listed while signed in is kept as read signed in; signing out
// forgets every listing and study index read signed in, or kept with no word of how it was read, and keeps those the
// site's key read. Exits 1 on a failed check, 2 when it cannot run.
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
  const lab = w.folder("Lab").readableBy(ada);
  lab.holds(image.png("day 7.png"));
  const LINK = `https://drive.google.com/drive/folders/${lab.id}`;
  const entry = (signedIn) => ({ at: 1, name: "Kept", items: [], ...(signedIn === undefined ? {} : { signedIn }) });
  const device = w.device().signedInAs(ada).keeps({
    "nor-drive-link": JSON.stringify(LINK),
    "nor-drive-listings": JSON.stringify({ byKey00000000000001: entry(false), unsaid0000000000001: entry(undefined), byHer000000000000001: entry(true) }),
    "nor-study-index": JSON.stringify({ byKey00000000000001: { at: 1, index: { folders: [], images: [] }, signedIn: false }, unsaid0000000000001: { at: 1, index: { folders: [], images: [] } } }),
  });
  const page = await device.opens("viewer", { until: "title" });

  await pressDrive(page);
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 1);
  await idle(page);
  const kept = await page.evaluate((id) => JSON.parse(localStorage.getItem("nor-drive-listings"))[id], lab.id);
  check(kept?.signedIn === true, "a folder listed while signed in is kept as read signed in", kept);
  await page.keyboard.press("Escape");

  await page.click("#user-menu > summary");
  await page.click("#sign-out");
  await idle(page);
  const left = await page.evaluate(() => ({
    listings: Object.keys(JSON.parse(localStorage.getItem("nor-drive-listings") || "{}")).sort(),
    indexes: Object.keys(JSON.parse(localStorage.getItem("nor-study-index") || "{}")).sort(),
  }));
  check(left.listings.join() === "byKey00000000000001", "signing out keeps only the listings the site's key read", left.listings);
  check(left.indexes.join() === "byKey00000000000001", "and only the study indexes it read", left.indexes);
} finally {
  await browser.close();
  server.close();
}
