// Drives req/shell/account/sign-in's settings the page writes by itself, in headless Chromium on TestStudy against the
// stand-in Google of stand_in_drive.mjs serving ROOT: the version last seen, written as the page opens, and the images
// opened from Drive lately, written as one opens, are kept on the device, over the file's at the next visit's sync, and start no save of the user's settings file;
// a change of the user's own (the theme) then saves them with it. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/settings_noted_driver.mjs ANSWERS STUDIES ROOT IMAGE
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { idle } from "./page_until.mjs";
import { folderImages, holdImages } from "./folder_index.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, drive, google, ROOT, studyFile, root, open, check, done, EMAIL } = await standIn({ answers, studies, rootDir });
const DATA = w.of(ROOT).folder("Data").public().id;
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(drive.files, DATA));
const SEEN = "rauntruth-seen-version", RECENT = "rauntruth-drive-recent";
const saved = () => JSON.parse(google.settings.find((f) => f.owner === EMAIL)?.body ?? "{}");
const here = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
// the images the recents name (a visit reopening the image its address names refreshes when)
const ids = (json) => JSON.parse(json ?? "[]").map((r) => r.id).join();

// the user's settings file already in Drive, from another device, naming neither
google.savedSettings(EMAIL, { "rauntruth-theme": "dark" });
const page = await open(true, { keepSettings: true });
await idle(page);
check(!!(await here(page, SEEN)) && !(SEEN in saved()), "the version last seen, written as the page opens, is kept on the device and saves nothing",
  { here: await here(page, SEEN), saved: saved() });
await openFromDrive(page, image, { in: DATA });
await page.waitForFunction(() => !!window.shellForTests?.page.get("image"));
await idle(page);
check(!!(await here(page, RECENT)) && !(RECENT in saved()), "the images opened lately, written as one opens, are kept on the device and save nothing",
  { here: await here(page, RECENT), saved: saved() });

// the sync of a visit keeps them over the file's, which does not hold them
const kept = { seen: await here(page, SEEN), recent: ids(await here(page, RECENT)) };
await page.reload(); // visits again on purpose (a reload is the subject): a visit's sync is what keeps them
await idle(page);
check(await here(page, SEEN) === kept.seen && !!kept.recent && ids(await here(page, RECENT)) === kept.recent && !(SEEN in saved()),
  "a visit's sync keeps them on the device over the file's, and still saves nothing", { kept, seen: await here(page, SEEN), recent: await here(page, RECENT), saved: saved() });

// a change of the user's own saves them with it
await page.click("#theme");
await idle(page);
const after = saved();
check(after["rauntruth-theme"] === "light" && after[SEEN] === await here(page, SEEN) && after[RECENT] === await here(page, RECENT),
  "the user's next change saves them with it", after);
await done(0);
