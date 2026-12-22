// Drives the page (web/) in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs
// serving ROOT, on a device dated now with the site's service worker stood in for, and checks that a hidden tab calls
// nothing on its own: req/shell/offline/default asks whether the site answers every 30 s, and
// req/shell/site/out-of-date fetches the published page every 5 minutes, while the tab is shown alone; shown again
// after longer, each asks at once. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/background_tab_driver.mjs ANSWERS STUDIES ROOT
import { standIn, orMissed, untilHeard, timePasses, tabHidden, tabShown, workerAsks, workerAskedPast } from "./world.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { open, check, done, origin } = await standIn({ answers, studies, rootDir });

// the published page, fetched to read its version, counted as the device asks for it
let published = 0, wake = () => {};
const fetchedAgain = () => new Promise((ok) => { wake = ok; });
const page = await open(false, {
  arranging: (device) => device.dated().withStandInWorker().hears((url) => { if (url === origin + "/web/teststudy") { published++; wake(); } }),
});

await workerAskedPast(page, 0);
let before = await workerAsks(page);
await timePasses(page, 30000);
await orMissed(workerAskedPast(page, before));
await check(await workerAsks(page) > before, "a shown tab asks whether the site answers every 30 s");

await tabHidden(page);
before = await workerAsks(page);
const fetched = published;
await timePasses(page, 11 * 60000);
await check(await workerAsks(page) === before, "a hidden tab asks nothing for 11 minutes", (await workerAsks(page)) - before);
await check(published === fetched, "a hidden tab fetches no published page for 11 minutes", published - fetched);

await tabShown(page);
await orMissed(workerAskedPast(page, before));
await check(await workerAsks(page) === before + 1, "shown again, it asks once at once", (await workerAsks(page)) - before);
await untilHeard(() => published > fetched, fetchedAgain);
await check(published === fetched + 1, "shown again after 5 minutes, it fetches the published page once", published - fetched);
await done();
