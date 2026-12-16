// Drives the page (web/) in headless Chromium against the fakes of Google's sign-in and the Drive API's app folder, and
// records an unsupported case (#1431): two devices of one user, whose Drive holds no settings file yet, making their
// first save at once each make a settings file, and each keeps its own from then on.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/settings_two_devices_driver.mjs
import { pw, launch, check } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { idle } from "./page_until.mjs";

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
w.site.withGoogle();
const { google } = w;
const cy = w.user("cy@acme.example").named("Cy");
const files = () => google.settings.filter((f) => f.owner === "cy@acme.example");
// each device's lookup of the app folder answered once both have looked
let looked = 0, release = () => {};
const both = new Promise((ok) => (release = ok));
google.holdRead = ({ find }) => { if (!find) return null; if (++looked === 2) release(); return both; };
const signedIn = () => w.device().keepsStudyDirectory().welcomed("google").signedInAs(cy);
const pages = await Promise.all([signedIn().opens("teststudy", { until: "title" }), signedIn().opens("teststudy", { until: "title" })]);
await both;
for (const p of pages) await idle(p);
const kept = await Promise.all(pages.map((p) => p.evaluate(() => JSON.parse(localStorage.getItem("nor-google-sign-in") || "{}").fileId)));
check(files().length === 2, "two devices' first saves at once make a settings file each", { files: files().map((f) => f.id) });
check(kept[0] !== kept[1] && kept.every((id) => files().some((f) => f.id === id)), "and each device keeps its own", { kept });
await browser.close();
server.close();
