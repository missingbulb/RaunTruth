// Drives the page (web/) in headless Chromium against the fake of Google's sign-in and its app folder, and checks
// req/shell/account/sign-in: a device signed in as a user whose Drive holds their settings from another device keeps
// them, though the user changes a setting that follows them (the theme) as the page opens while Drive is slow to answer
// the read of their file: nothing this device saves meanwhile replaces the file before the page has taken it; and the
// version the page wrote by itself as it opened is saved with that change.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/settings_sync_driver.mjs
import { testWorld, check, realWorldClock, held, idle, untilHeard, unsettled, look } from "./world.mjs";

const w = await testWorld();
w.site.withGoogle();
const ada = w.user("ada@acme.example").named("Ada").savedSettings({ "rauntruth-motion": "false" });
const file = () => ada.settingsSaved();

try {
  // a new device: nothing kept, so the page writes the site version it shows as it opens, and the user switches the theme
  const read = held();
  w.googleHoldsReads(({ find }) => (find ? null : read.hold()));
  const page = await w.device().signedInAs(ada).opens("teststudy", { until: "title" });
  await read.asked;
  await page.waitForFunction(() => localStorage.getItem("rauntruth-seen-version"));
  await unsettled(page).click("#theme");
  // the quiet spell after that change over, with Drive's answer still on its way: a save the page sends now lands first
  await realWorldClock(page).past();
  const sent = await look(page, () => [...window.callsOnTheWire].filter((c) => c.startsWith("PATCH ")).length);
  await untilHeard(() => w.googleCalls().filter((c) => c.startsWith("PATCH ")).length >= sent, () => w.nextGoogleCall());
  read.release();
  await idle(page);
  check(file()["rauntruth-motion"] === "false" && !!file()["rauntruth-theme"] && !!file()["rauntruth-seen-version"],
    "the user's settings file keeps the setting saved from another device, with the one the user changed here and the version the page wrote", file());
  check(await look(page, () => localStorage.getItem("rauntruth-motion") === "false" && document.documentElement.dataset.motion === "off"),
    "and the page takes it: animations off");
} finally {
  await w.end();
}
