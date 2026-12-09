// Drives the Google Drive dialog (web/) in headless Chromium, in three studies: a stand-in TestStudy whose
// study.json names a Drive folder, the NoR study with the folder its own study.json names, and the Image Viewer,
// which names none. Checks req/shell/drive/dialog: a study's dialog lists its own folder, whatever link was pasted
// elsewhere; the Image Viewer's opens on the link last pasted in it.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_folder_driver.mjs
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { pressDrive, pickRecent } from "./drive_open.mjs";
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { image } from "./images.mjs";
import { world } from "./world.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const folder = (id) => `https://drive.google.com/drive/folders/${id}`;
const NOR_FOLDER = JSON.parse(fs.readFileSync(path.join(repo, "studies", "nor", "study.json"), "utf8")).root;
const { origin, server } = await serveSite({ "/web/worker.js": "" });

const browser = await launch(pw), w = world(browser, origin);
// the deploy with a Google key
w.site.withoutGoogleClient();
// on the Drive fake every folder is empty: what the dialog opens on is what is checked, not what it lists; listed,
// the folders listed since the test cleared them
const teststudy = w.folder("A folder").public(), pasted = w.folder("A folder").public();
const TEST_STUDY_FOLDER = folder(teststudy.id), PASTED = folder(pasted.id);
w.studies.rootedAt("teststudy", teststudy.id);
// the files the page keeps beside a study's images, in a study that accepts .json, so the name and not the extension hides them
const hiddenOnes = teststudy;
hiddenOnes.holds(image.tiff("a.tif", { width: 8 }));
for (const name of ["a_model.json", "RaunTruth-previews.tiff", "rauntruth-IMAGES.json", "RaunTruth-images.json", "b_model.json"]) hiddenOnes.holds({ name, bytes: Buffer.from("{}") });
w.studies.edit("teststudy", (own) => ({ ...own, files: { ...own.files, accept: `${own.files.accept},.json` } }));
const drive = w.drive;
let listedFrom = 0;
const listed = () => drive.calls.slice(listedFrom).filter((c) => c.kind === "list").map((c) => c.parent);
// one device's page, taken to each study's address in turn
const device = w.device(), page = await device.opens("teststudy", { until: "title" });
const visit = (study) => device.visits(`/web/${study ?? ""}`, { in: page, until: "title" });

// what the Drive dialog opens on, in this study (none: the Image Viewer): the link in its field where it takes one,
// else the link of the folder it lists
const opensOn = async (study) => {
  await visit(study);
  listedFrom = drive.calls.length;
  await pressDrive(page);
  const link = (await page.isVisible("#remote-link")) ? await page.inputValue("#remote-link") : listed().length ? folder(listed().at(-1)) : "";
  await page.click("#remote-dlg button[value=close]");
  return link;
};
const paste = async (study, link) => {
  await visit(study);
  await pressDrive(page);
  await page.fill("#remote-link", link); await page.click("#remote-go");
  check(!(await page.textContent("#remote-msg")).includes("Reading"), "the link pasted is read");
  await page.click("#remote-dlg button[value=close]");
};

try {
  check(/^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]{10,}$/.test(NOR_FOLDER || ""), `the NoR study names its Drive root: ${NOR_FOLDER}`);
  let at = await opensOn("teststudy");
  check(at === TEST_STUDY_FOLDER, `a study's dialog lists the root its study.json names, while the root names no data folder: ${at}`);
  at = await opensOn("nor");
  check(at === NOR_FOLDER, `each study its own: ${at}`);

  // a link pasted in the Image Viewer
  await paste(undefined, PASTED);
  at = await opensOn();
  check(at === PASTED, `the Image Viewer's dialog opens on the link last pasted there: ${at}`);
  at = await opensOn("teststudy");
  check(at === TEST_STUDY_FOLDER, `a link pasted elsewhere leaves a study's folder: ${at}`);
  check(!(await page.evaluate(() => { $("#load-remote").click(); return $("#remote-link").checkVisibility(); })), "and a study's dialog has no link to paste");

  // the files the page keeps beside the images are never listed as images (req/shell/data/hidden-files)
  await visit("teststudy");
  await pressDrive(page);
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length > 0);
  const names = await page.evaluate(() => [...document.querySelectorAll("#remote-list .item .name")].map((n) => n.textContent));
  check(names.length === 1 && names[0] === "a.tif", `the dialog lists a.tif alone, none of the page's own files: ${names}`);
} finally {
  await browser.close(); server.close();
}
