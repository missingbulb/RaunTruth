// Drives req/setup/marks in headless Chromium on the fixture study, against the stand-in Google of stand_in_drive.mjs serving ROOT:
// the owner on Study Setup chooses an image and its Analysis Files are listed, with nothing to mark; the one the study file's lock
// names carries the lock, and so does the image's cell in the folder; a GT or official mark of before locks nothing.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_marks_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { personFile } from "../web/truth_folders.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, GT, studyFile, open, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
const Y = "y@lab.example", Z = "z@lab.example";

// IMAGE's extractions, as the page's own saves make them: y's and z's, each a count of its own
const image = path.join(rootDir, "img1.png"), bytes = fs.readFileSync(image), sha = createHash("sha256").update(bytes).digest("hex");
const sub = w.of(GT.extractions).folder(`img1__${sha.slice(0, 8)}`, { bySite: true });
const doc = (who, count) => Buffer.from(JSON.stringify({ created: "2026-11-01T10:00:00Z", tagger: who, image: { name: "img1.png", sha256: sha },
  labels: [{ threshold: 100, count }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true }));
const yFile = sub.holds({ name: await personFile(Y), bytes: doc(Y, 7) }, { bySite: true });
const zFile = sub.holds({ name: await personFile(Z), bytes: doc(Z, 5) }, { bySite: true });
const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll("#marks-list .mark-row")].map((r) => r.dataset.id));
const lockedRows = (page) => page.evaluate(() => [...document.querySelectorAll("#marks-list .mark-row")].filter((r) => r.querySelector(".mark-lock")?.checkVisibility()).map((r) => r.dataset.id));
const cellLocked = (page) => page.evaluate(() => !![...document.querySelectorAll("#folder-items .cell")].find((c) => c.querySelector(".name")?.textContent === "img1.png")?.querySelector(".tag.lock")?.checkVisibility());
// Study Setup opened afresh on the study file as it stands, the folder and then img1 chosen: whether img1's cell shows the lock
const reopen = async () => {
  await page.context().close();
  page = await open(true, { setup: true });
  await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length >= 1);
  await page.click("#data-tree .tree-folder .name");
  await page.waitForFunction(() => !!document.querySelector("#folder-items .cell .name"));
  await idle(page);
  const cell = await cellLocked(page);
  await page.click('#folder-items .cell:has(.name:text-is("img1.png")) .name');
  await page.waitForFunction(() => document.querySelectorAll("#marks-list .mark-row").length === 2);
  await idle(page);
  return cell;
};

// the owner on Study Setup, the image chosen
let page = await open(true, { setup: true });
await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length >= 1);
await page.click("#data-tree .tree-folder .name");
await check(await page.evaluate(() => !!document.querySelector("#folder-items .cell") && $("#marks-for").textContent === "No image chosen" && !document.querySelector("#marks-list .mark-row")),
  "with a folder chosen, the extractions box waits for an image, listing nothing");
await page.click('#folder-items .cell:has(.name:text-is("img1.png")) .name');
await page.waitForFunction(() => document.querySelectorAll("#marks-list .mark-row").length === 2);
await check(await page.evaluate(() => !document.querySelector("#marks-box").hidden), "choosing an image shows its extractions");
await check(JSON.stringify((await rowsOf(page)).sort()) === JSON.stringify([yFile.id, zFile.id].sort()), "it lists the image's two extractions", await rowsOf(page));
await check(await page.evaluate(() => !document.querySelector("#marks-list button")), "with nothing to press on them: marking is not done here", await page.evaluate(() => document.querySelector("#marks-list").innerHTML));
await check((await lockedRows(page)).length === 0, "with no lock in the study file, no row carries one", await lockedRows(page));

// the owner locked y's model on the study page: its row carries the lock, z's does not, and the folder's cell shows it
studyFile({ marks: { [sha]: { locked: { file: yFile.id, by: Y } } } });
let cell = await reopen();
await check(JSON.stringify(await lockedRows(page)) === JSON.stringify([yFile.id]), "the file the study file's lock names carries the lock, the other none", await lockedRows(page));
await check(cell, "and the image's cell in the folder shows it locked");

// marks of before, GT on y's and official on z's: neither is a lock
studyFile({ marks: { [sha]: { gt: { file: yFile.id, by: Y }, official: { file: zFile.id, by: Z } } } });
cell = await reopen();
await check((await lockedRows(page)).length === 0 && !cell, "a GT or official mark of before locks nothing, in the list or the folder", { rows: await lockedRows(page), cell });
await done(0);
