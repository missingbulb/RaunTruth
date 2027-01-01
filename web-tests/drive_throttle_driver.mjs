// Drives the Google Drive dialog (web/) in headless Chromium against the Drive fake, which can refuse
// downloads as Google does when it throttles a site (a 403 without the header that lets the page read it, which
// the page sees as a failed request) while
// still answering for files' details, or fail outright. Checks req/shell/drive/throttle: a refused download starts a 15-minute wait: a large notice and a red countdown, and no call to Drive from the dialog,
// nor from a page opened with the wait kept; an image kept on this device still opens; when the countdown ends the dialog lists its link
// again. A failure where the details fail too starts no wait.
// Optional SHOTS: a directory for a screenshot. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_throttle_driver.mjs [SHOTS]
import { testWorld, panel, idle, pressDrive, pickRecent, expecting, check, image, look, act, shot, timePasses, clockOf, cachedIn,
  cacheEmptied } from "./world.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [shots] = process.argv.slice(2);
// the same PNG under each name, c.tif's too
const PNG = image.png("a.png"), FILES = ["a.png", "b.png", "c.tif"];
const w = await testWorld();
// a folder of three images on Drive
const throttled = w.folder("Throttled").public();
for (const name of FILES) throttled.holds({ ...PNG, name }, { createdTime: "2026-10-01T10:00:00Z" });
// a device of its own remembering the folder's link, opened at the page on a clock the test moves; time: the clock's
// start; keys: kept before the page opens
async function start({ time, keys = {} } = {}) {
  const device = w.visitorWithLink(throttled).kept().keeps(keys).keepsStudyDirectory().dated(time);
  return { device, page: await device.opens(undefined, { until: "title" }) };
}
const { device, page } = await start();
// calls: every request the page made of Drive since the test last marked where they start
let mark = 0;
const calls = () => w.driveCalls().slice(mark), kinds = () => calls().map((c) => c.kind);

const listed = () => page.waitForFunction((n) => document.querySelectorAll("#remote-list .item").length === n, FILES.length);
// what the dialog shows of the wait: the notice, the clock and whether its controls are held
const wait = async (p = page) => {
  const shown = await look(p, () => ({
    notice: !$("#remote-throttle").hidden && $("#remote-throttle").textContent.includes("Try again in 15 minutes"),
    clock: $("#remote-clock").textContent, red: getComputedStyle($("#remote-clock")).color,
    opens: $("#remote-open").disabled,
  }));
  const own = panel(p, "browser");
  return { ...shown, held: shown.opens && await own.isDisabled("#viewer-link") && await own.isDisabled("#viewer-go") };
};

try {
  // b.png opened while Drive answers, so it is kept on this device
  await pressDrive(page);
  await page.dblclick("#remote-list .item:nth-child(2)");
  check(await look(page, () => st.fileName === "b.png") && (await cachedIn(page, "rauntruth-images-v1")).length === 1, "b.png opens, kept on this device");

  // throttled: opening a.png is refused
  await idle(page);
  await pressDrive(page);
  await expecting(/ERR_FAILED/, () => covering(page, "images.open", "id", "throttled", async () => {
    w.driveThrottles();
    await page.dblclick("#remote-list .item:nth-child(1)");
  }));
  let shown = await wait();
  check(shown.notice && /^1[45]:\d\d$/.test(shown.clock) && shown.held, `a refused download shows the notice and a countdown from 15:00, and holds the dialog: ${JSON.stringify(shown)}`);
  check(/rgb\((1\d\d|2\d\d), \d{1,2}, \d{1,2}\)/.test(shown.red), `the countdown is red: ${shown.red}`);
  await shot(page, shots, "drive_throttle", "#remote-dlg");
  await timePasses(page, 61000);
  shown = await wait();
  check(/^1[34]:\d\d$/.test(shown.clock), `it counts down: ${shown.clock} a minute later`);

  // nothing reaches Drive from the dialog while it waits, nor from a page opened with the wait kept
  mark = w.driveCalls().length;
  await panel(page, "browser").click("#viewer-go", { force: true });
  await act(page, () => $("#remote-open").click());
  await page.dblclick("#remote-list .item:nth-child(1)", { force: true }).catch(() => {});
  await page.click("#remote-dlg button[value=close]");
  check(calls().length === 0, `no call to Drive from the dialog while it waits: ${kinds()}`);
  const [end, now] = [await look(page, () => localStorage.getItem("rauntruth-drive-throttled-until")), await clockOf(page)];
  check(Number(end) - now > 13 * 60000 && Number(end) - now <= 14 * 60000, `the wait's end is kept, 15 minutes from the refusal: ${end} at ${now}`);
  {
    const from = calls().length, seeded = await start({ time: now, keys: { "rauntruth-drive-throttled-until": end } });
    await pressDrive(seeded.page);
    // the notice is the page holding Drive: it shows in place of the listing it would otherwise ask for
    check(await look(seeded.page, () => $("#remote-dlg").open && !$("#remote-throttle").hidden), "the dialog opens on the notice");
    shown = await wait(seeded.page);
    check(shown.notice && shown.held && calls().length === from, `a page opened with the wait kept shows it, with no call to Drive: ${kinds().slice(from)}`);
    await seeded.device.close();
  }

  // a kept image still opens, from this device
  await pickRecent(page);
  check(await look(page, () => st.fileName === "b.png") && calls().length === 0, "an image kept on this device opens while it waits, with no call to Drive");
  // one no longer kept shows the notice instead of downloading
  await cacheEmptied(page, "rauntruth-images-v1");
  await pickRecent(page);
  check(await look(page, () => $("#remote-dlg").open && !$("#remote-throttle").hidden) && calls().length === 0, `a recent image no longer kept shows the notice, with no call to Drive: ${kinds()}`);
  await page.click("#remote-dlg button[value=close]");

  // the countdown ends: the notice goes and the dialog lists its link again
  await idle(page);
  w.driveThrottles(false);
  await pressDrive(page);
  await timePasses(page, 15 * 60000);
  await listed();
  shown = await wait();
  // the link was listed before the wait, and the visit keeps what it read (req/shell/drive/storage)
check(!shown.notice && !shown.held, `after 15 minutes the notice goes and the link's listing shows again: ${JSON.stringify(shown)}`);

  // a failure where the details fail too is an error, not a wait
  await idle(page);
  w.driveDown();
  await expecting(/ERR_FAILED/, async () => {
    await page.dblclick("#remote-list .item:nth-child(1)");
  });
  shown = await wait();
  check(await look(page, () => $("#remote-dlg").open && $("#remote-msg").classList.contains("err")) && !shown.notice && !shown.held, `with Drive unreachable, the dialog shows an error and does not wait: "${await page.textContent("#remote-msg")}"`);
} finally {
  await device.close(); await w.end();
}
