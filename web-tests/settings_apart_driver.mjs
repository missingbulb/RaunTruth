// Drives req/shell/account/settings-apart in headless Chromium on TestStudy against the stand-in Google of
// stand_in_drive.mjs serving ROOT, whose Drive and settings are answered at Google's own addresses: with the study's
// store answering nothing, a setting the user changes is still saved to their settings file and nothing is sent to the
// store; and Study Setup writing the study's files sends nothing to the settings file. Exits 1 on a failed check, 2 when
// it cannot run.
//   node web-tests/settings_apart_driver.mjs ANSWERS STUDIES ROOT
import { standIn, idle } from "./world.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, tester, open, deviceOf, dataManagement, check, done } = await standIn({ answers, studies, rootDir });
// the requests that wrote the settings file, and those that asked anything of the study's store, since here
const settingsWrites = () => w.googleCalls().filter((c) => /^(POST|PATCH) .*\/upload\/drive\//.test(c)).length;

tester.savedSettings({ "rauntruth-theme": "dark" });
let page = await open(true, { keepSettings: true });
await idle(page);
w.driveDown();
const store = w.driveCalls().length;
await page.click("#theme");
await idle(page);
await check(tester.settingsSaved()["rauntruth-theme"] === "light", "with the study's store answering nothing, a changed setting is saved to the user's settings file", tester.settingsSaved());
await check(w.driveCalls().length === store, "and the study's store is asked nothing for it", w.driveCalls().slice(store));
w.driveDown(false);
await deviceOf(page).close();

page = await open(true);
const settings = settingsWrites(), wrote = w.driveWrites().length;
await dataManagement(page);
await idle(page);
await check(w.driveWrites().length > wrote, "Study Setup writes the study's files to its store", w.driveWrites());
await check(settingsWrites() === settings && !w.driveWrites().some(([, name]) => /settings\.json/.test(name)), "and the user's settings are neither written nor among them",
  { settings: settingsWrites() - settings, store: w.driveWrites() });
await done(0);
