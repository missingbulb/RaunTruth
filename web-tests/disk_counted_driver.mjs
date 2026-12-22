// Drives req/shell/status-bar/disk in headless Chromium: the disk's count at start reads every listed study's
// study.json, and the page is not at rest until it has; another study's held, a test's wait for rest does not end while
// it is out, and the count ends once it is let go. Exits 1 on a failed check.
//   node web-tests/disk_counted_driver.mjs
import { idle, orMissed } from "./page_until.mjs";
import { SHORT_OF_STALL } from "./deadlines.mjs";
import { held } from "./held.mjs";
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
try {
  const other = w.drive.studies.find((id) => id !== "teststudy"), listing = held();
  w.studies.holdsStudy(other, () => listing.hold());
  const page = await w.device().opens("teststudy", { until: "sent" });
  await listing.asked;
  // a wait for rest bounded short of a stall's report, the page answering everything else in far less
  const rested = (await orMissed(idle(page, { timeout: SHORT_OF_STALL }))) !== null;
  listing.release();
  check(!rested, "the page is not at rest while the disk's count reads a study's study.json", other);
  await idle(page);
} finally {
  await browser.close();
  server.close();
}
