// Drives the study's page (web/) in headless Chromium against the fakes of Google's sign-in and Drive, and checks
// req/shell/dialogs/focus-kept for the overlay of req/shell/account/sign-in-again: a page opened with the sign-in run out
// shows the overlay, its button's click renews the sign-in and closes it, and the keyboard lands on a control of the
// page, not its body.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/sign_in_again_focus_driver.mjs
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { orMissed, idle } from "./page_until.mjs";
import { world } from "./world.mjs";
import { STEP } from "./deadlines.mjs";

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
w.site.withGoogle();
const ada = w.user("ada@acme.example").named("Ada Lovelace");

try {
  const page = await w.device().keepsStudyDirectory().signedInAs(ada, { tokenLeft: -60e3 }).opens("teststudy", { until: "title" });
  await page.waitForSelector("#sign-in-again-dlg[open]");
  await page.click("#sign-in-again");
  await page.waitForFunction(() => !$("#sign-in-again-dlg").open);
  await idle(page);
  const focus = () => page.evaluate(() => { const f = document.activeElement; return !f || f === document.body ? "body" : f.closest("dialog") ? "in " + f.closest("dialog").id : f.id || f.localName; });
  const landed = await orMissed(page.waitForFunction(() => { const f = document.activeElement; return f && f !== document.body && !f.closest("dialog"); }, null, { timeout: STEP }));
  check(landed, "the overlay closed by its button's click leaves the keyboard on a control of the page, not its body", await focus());
} finally {
  await browser.close();
  server.close();
}
