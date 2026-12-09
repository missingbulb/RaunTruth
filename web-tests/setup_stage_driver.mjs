// Drives req/setup/promote in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT
// (three images): the owner on Study Setup sees the study's stage, promotes and moves back (the stage written into the study file, the
// sharing checked again), and freezes: locking and data close; no image's extractions are listed for any of it; the main app's Save of a
// session begun before the freeze still writes the extraction, labelled as not counted.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_stage_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { pressDrive } from "./drive_open.mjs";
import { until, idle } from "./page_until.mjs";
import { fromScratch } from "./annotating.mjs";
import { personFile } from "./old_extractions.mjs";
import { aspect, stageAct } from "./setup_page.mjs";
import { WHAT, NEXT } from "../web/shared/stages.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, ROOT, FILES, GT, studyFile, open, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
// an Analysis folder of the earlier layout, outside the root the page walks: nothing reads it
const leftover = w.folder("Analysis", { in: "elsewhere" }).writableByAnyone();
const Y = "y@lab.example", Z = "z@lab.example";

const shaOf = (n) => createHash("sha256").update(fs.readFileSync(path.join(rootDir, n))).digest("hex");
// a person's extraction of an image, in the image's own folder of the extractions folder, both as the site makes them
const extractions = w.of(leftover.id), perImage = new Map();
const extraction = async (name, who) => {
  const sha = shaOf(name), sub = `${name.replace(/\.[^.]*$/, "")}__${sha.slice(0, 8)}`;
  if (!perImage.has(sub)) perImage.set(sub, extractions.folder(sub, { bySite: true }));
  return perImage.get(sub).holds({ name: await personFile(who), bytes: Buffer.from(JSON.stringify({ created: "2026-11-01T10:00:00Z", tagger: who,
    image: { name, sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true })) }, { bySite: true });
};
// img1: y's extraction is locked, and z saved one after it; img2: y's alone
const y1 = await extraction("img1.png", Y);
await extraction("img2.png", Y);
await extraction("img1.png", Z);
// the model the lock is on, saved beside the image as the main app saves it
FILES.push({ id: "stagemodel0000000001", name: "img1_model.json", parent: ROOT, folder: false, bytes: Buffer.from("{}"), mine: true, props: {}, modified: "2026-11-02T10:00:00Z" });
studyFile({ stage: "Develop", marks: { [shaOf("img1.png")]: { locked: { file: y1.id, by: Y } } } });
const study = () => root.study();

// an image of the study opened the way a person does, from the study's own list in the Drive dialog
const openFromStudy = async (page, file) => {
  await pressDrive(page);
  await page.dblclick(`#remote-list .item[data-id="${FILES.find((f) => f.parent === ROOT && f.name === path.basename(file)).id}"]`);
};

const text = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
const visible = (page, sel) => page.evaluate((s) => !!document.querySelector(s)?.checkVisibility(), sel);
const settledStage = (page, stage) => page.waitForFunction((s) => document.querySelector("#stage-steps > li[aria-current]")?.dataset.stage === s && !document.querySelector("#stage-box").classList.contains("busy"), stage);
const checks = (page) => page.evaluate(() => +document.querySelector("#sharing-box").dataset.checks);

let page = await open(true, { setup: true });
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
await settledStage(page, "Develop");
await check(await visible(page, "#stage-box"), "Study Setup has a stage box, whatever the stage");
await check(await text(page, "#stage-up") === "Promote to Finalize & Analyze…" && await text(page, "#stage-back") === "Move back to Initialize…", "it offers the next stage and the one before", { up: await text(page, "#stage-up"), back: await text(page, "#stage-back") });
// the strip carries the stages' names alone, each its help on hover; the changes are a cogwheel's menu at its left (owner, 2026-12-09)
const strip = await page.evaluate(() => {
  const cog = document.querySelector("#stage-menu > summary"), steps = document.querySelector("#stage-steps");
  return { blocks: [...steps.children].map((li) => [li.textContent.trim(), li.dataset.help, li.dataset.stage]), under: [...document.querySelectorAll("#stage-box p")].filter((p) => p.checkVisibility() && p.textContent.trim()).map((p) => p.textContent),
    cogLeft: !!cog && cog.getBoundingClientRect().right <= steps.getBoundingClientRect().left, inMenu: ["#stage-up", "#stage-back"].every((s) => document.querySelector(s)?.closest("#stage-menu")),
    shut: !document.querySelector("#stage-up").checkVisibility() };
});
await check(strip.blocks.map((b) => b[0]).join() === "Initialize,Tag & Optimize,Finalize & Analyze,Submitted,Published", "each stage's block holds its shown name alone", strip.blocks);
await check(strip.blocks.map((b) => b[2]).join() === "Setup,Develop,Analyze,Review,Public", "while each block keeps the stage's stored key", strip.blocks);
await check(strip.blocks.every(([, h, k]) => h === `${WHAT[k]} ${NEXT[k]}`), "and, hovered, says what the stage is and what moves the study on", strip.blocks);
await check(strip.blocks[1][1] === "Locked models score the algorithm: each version's precision and recall is recorded. To move on to Finalize & Analyze: the owner judges the analysis valid."
  && strip.blocks[2][1] === "Models and results are finalized: locked models replace the algorithm's answer in the study's numbers. To move on to Submitted: the owner calls the results final.",
  "the help names the next stage by its shown name, and Analyze's says the models and results are finalized (the owner, 2026-12-09)", strip.blocks);
await check(strip.under.length === 0, "no line runs under the strip", strip.under);
await check(strip.cogLeft && strip.inMenu && strip.shut, "promoting and moving back are a menu under a cogwheel left of the strip, shut until opened", strip);
// a stage's help opens below its block, lined up with it, covering nothing of the strip (owner, 2026-12-09)
await page.hover('#stage-steps > li[data-stage="Develop"]');
await page.waitForFunction(() => document.querySelector("#tip").checkVisibility() && document.querySelector("#tip").textContent === document.querySelector('#stage-steps > li[data-stage="Develop"]').dataset.help);
const under = await page.evaluate(() => {
  const t = document.querySelector("#tip").getBoundingClientRect(), lis = [...document.querySelectorAll("#stage-steps > li")], li = lis.find((l) => l.dataset.stage === "Develop").getBoundingClientRect();
  const covers = lis.filter((l) => { const r = l.getBoundingClientRect(); return l.dataset.stage !== "Develop" && t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top; }).map((l) => l.dataset.stage);
  return { below: t.top >= li.bottom - 0.5, lined: Math.abs(t.left - li.left) <= 1, covers, tip: [t.left, t.top, t.right, t.bottom], block: [li.left, li.top, li.right, li.bottom] };
});
await check(under.below && under.lined && under.covers.length === 0, "a stage's help opens below its block, lined up with it, covering no other stage", under);
await page.mouse.move(2, 2);
await page.keyboard.press("Escape");
// at 900 px wide no stage's name is cut off or overlaps another, and a stage's help still shows whole (the owner, 2026-12-09)
const wide = page.viewportSize();
await page.setViewportSize({ width: 900, height: wide.height });
const narrow = await page.evaluate(() => {
  const names = [...document.querySelectorAll("#stage-steps .stage-name")].map((n) => n.getBoundingClientRect());
  return { overlap: names.some((r, k) => k && r.left < names[k - 1].right), inside: [...document.querySelectorAll("#stage-steps > li")].every((li) => {
    const r = li.getBoundingClientRect(), n = li.querySelector(".stage-name").getBoundingClientRect(); return n.left >= r.left && n.right <= r.right; }),
    cut: [...document.querySelectorAll("#stage-steps .stage-name")].filter((n) => n.scrollWidth > n.clientWidth).map((n) => [n.textContent, n.scrollWidth, n.clientWidth]),
    names: names.map((r) => [Math.round(r.left), Math.round(r.right)]), end: document.querySelector("#stage-steps > li:last-child").getBoundingClientRect().right,
    fits: document.documentElement.scrollWidth <= innerWidth };
});
await check(!narrow.overlap && narrow.inside, "at 900 px no stage's name overlaps another's or leaves its block", narrow);
await check(narrow.cut.length === 0, "and no stage's name is cut off", narrow);
await check(narrow.fits && narrow.end <= 900, "and the strip ends inside the window, the page not widened by the names", narrow);
await page.hover('#stage-steps > li[data-stage="Analyze"]');
await page.waitForFunction(() => document.querySelector("#tip").checkVisibility() && document.querySelector("#tip").textContent === document.querySelector('#stage-steps > li[data-stage="Analyze"]').dataset.help);
const whole = await page.evaluate(() => { const t = document.querySelector("#tip"), r = t.getBoundingClientRect(); return { fits: r.left >= 0 && r.right <= innerWidth && t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1, r: [r.left, r.right] }; });
await check(whole.fits, "and its help shows whole, inside the window", whole);
await page.mouse.move(2, 2);
await page.setViewportSize(wide);

// no listing of an image's extractions on opening or on a stage change: only the image chosen has its own listed
const lists = () => drive.calls.filter((c) => c.kind === "list" && FILES.some((f) => f.id === c.parent && f.folder && (f.parent === leftover.id || f.id === leftover.id)))
  .map((c) => FILES.find((f) => f.id === c.parent).name).filter((n) => n !== "Analysis").map((n) => n.split("__")[0]);
await idle(page);
await check(lists().length === 0, "opening Study Setup lists no image's extractions", lists());
await page.click("#setup-rail [data-folder]");
await page.click('#images-rows .img-row:has(.name:text-is("img2.png")) .name');
await idle(page);
await check(lists().length === 0, "choosing an image lists no extractions: Study Setup has no Analysis Files to list", lists());

// promote to Analyze: the stage is written into the study file, its other keys kept, and the sharing is checked again
const was = await checks(page);
const wrote = drive.writes.length;
const listed = lists().length;
// every stage change asks first (the owner, 2026-11-25): what the stage is and what the change opens and closes; Cancel writes nothing
const asking = (page) => page.waitForFunction(() => document.querySelector("#stage-change-dlg").open);
await stageAct(page, "#stage-up");
await asking(page);
await check(await text(page, "#stage-change-title") === "Promote to Finalize & Analyze" && (await text(page, "#stage-change-what")).startsWith("Finalize & Analyze: Models and results are finalized: ") && await text(page, "#stage-change-go") === "Promote to Finalize & Analyze",
  "Promote to Finalize & Analyze asks first, naming the stage and what it is", await text(page, "#stage-change-dlg"));
await check(/opens the study's numbers|changes nothing people may do/.test(await text(page, "#stage-change-moves")), "and says what the change opens and closes", await text(page, "#stage-change-moves"));
await page.click("#stage-change-cancel");
await page.waitForFunction(() => !document.querySelector("#stage-change-dlg").open);
await idle(page);
await check(study().stage === "Develop" && drive.writes.length === wrote, "Cancel writes nothing", { stage: study().stage, writes: drive.writes.slice(wrote) });
await stageAct(page, "#stage-up");
await asking(page);
await page.click("#stage-change-go");
await settledStage(page, "Analyze");
await check(await text(page, "#status") === "Moved the study to Finalize & Analyze.", "the status line says the study was moved", await text(page, "#status"));
await idle(page);
const kept = await page.evaluate(() => ({ on: document.activeElement?.className || document.activeElement?.localName, text: document.activeElement?.textContent.trim() }));
await check(kept.on === "summary" && await page.evaluate(() => document.activeElement.closest("#stage-menu") && !document.querySelector("#stage-menu").open), "the keyboard is back on the cogwheel, its menu shut", kept);
await check(lists().slice(listed).length === 0, "a stage change lists no image's extractions", lists().slice(listed));
await check(study().stage === "Analyze" && study().marks?.[shaOf("img1.png")]?.locked?.file === y1.id, "promoting writes the stage into the study file and keeps the rest of it", study());
await check((await until(page, (n) => +document.querySelector("#sharing-box").dataset.checks > n && document.querySelector("#sharing-title").textContent === "Sharing (Finalize & Analyze)", was)) !== false, "and the sharing is checked again, for the new stage", await text(page, "#sharing-title"));
await check(drive.writes.slice(wrote).every((w) => w[0] === "replace" && w[1] === "rauntruth-study.json"), "the promotion writes the study file and nothing else", drive.writes.slice(wrote));

// promote to Review: a dialog names what freezes, listing nothing for it; Cancel writes nothing
await check(await text(page, "#stage-up") === "Promote to Submitted…", "the way into Review is marked as asking", await text(page, "#stage-up"));
const listsBefore = lists().length;
await stageAct(page, "#stage-up");
await page.waitForFunction(() => document.querySelector("#stage-freeze-dlg").open);
await check(lists().length === listsBefore, "promoting to Review lists no image's extractions before the Freeze dialog is shown", lists().slice(listsBefore));
await check(await text(page, "#stage-freeze-title") === "Promote to Submitted" && /locking/i.test(await text(page, "#stage-freeze-dlg")) && /data/i.test(await text(page, "#stage-freeze-dlg")), "titled with the shown name, it says locking and data close", await text(page, "#stage-freeze-dlg"));
await page.click("#stage-freeze-cancel");
await page.waitForFunction(() => !document.querySelector("#stage-freeze-dlg").open);
await check(study().stage === "Analyze", "Cancel leaves the stage as it was", study().stage);
await stageAct(page, "#stage-up");
await page.click("#stage-freeze");
await settledStage(page, "Review");
await check(study().stage === "Review", "Freeze writes Review into the study file", study().stage);

// frozen: no data control; the extractions still listed, the lock on; the stage and the way back stay
await aspect(page, "images");
await page.click("#setup-rail [data-folder]");
await page.click('#images-rows .img-row:has(.name:text-is("img1.png")) .name');
await idle(page);
await check(await page.evaluate(() => [...document.querySelectorAll("#images-rows .img-row")].some((c) => c.querySelector(".name").textContent === "img1.png" && c.querySelector(".lock")?.dataset.state === "locked")), "after the freeze the locked model's image still shows its lock");
await check(!(await visible(page, "#study-hide-add")) && !(await visible(page, ".folder-rows .update-previews")), "and the data controls are gone");
await check(await page.evaluate(() => !document.querySelector("#stage-back").hidden) && await text(page, "#stage-back") === "Move back to Finalize & Analyze…" && await text(page, "#stage-up") === "Promote to Published…", "while the stage's menu still offers both", { up: await text(page, "#stage-up") });

// moving back reopens them
await stageAct(page, "#stage-back");
await asking(page);
await check(await text(page, "#stage-change-title") === "Move back to Finalize & Analyze" && /^Moving from Submitted opens /.test(await text(page, "#stage-change-moves")) && /locking an image's model/.test(await text(page, "#stage-change-moves")) && /changing the study's folders, tags and areas/.test(await text(page, "#stage-change-moves")),
  "Move back asks first too, saying what reopens", await text(page, "#stage-change-dlg"));
await check(study().stage === "Review", "and writes nothing until its button is pressed", study().stage);
await page.click("#stage-change-go");
await settledStage(page, "Analyze");
await check(study().stage === "Analyze", "Move back writes the earlier stage", study().stage);
await idle(page);
const after = await page.evaluate(() => !!document.activeElement?.matches("#stage-menu > summary"));
await check(after, "and the keyboard is on the cogwheel again", after);
await page.waitForFunction(() => document.querySelector("#study-hide-add")?.checkVisibility());
await check(await visible(page, "#study-hide-add"), "and data is open again");
await page.context().close();

// the main app: a session begun before the freeze saves after it; the save is made and says it is not counted
page = await open(true);
await openFromStudy(page, path.join(rootDir, "img3.png"));
await page.waitForFunction(() => st.fileName === "img3.png" && !!window.shellForTests?.page.get("image") && /^Image loaded/.test($("#status").textContent));
await fromScratch(page, "#run");
await until(page, () => !!window.teststudy.model());
await page.click("#fx-add");
studyFile({ stage: "Review" });
const before = drive.writes.length;
await page.evaluate(() => $("#gt-submit").click());
await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
await page.click("#gt-send");
await page.waitForFunction(() => /^Uploaded/.test($("#gt-msg").textContent));
const said = await text(page, "#gt-msg");
await check(/after the freeze, not counted/.test(said), "the main app's Save still works after the freeze and says it is after the freeze, not counted", said);
await check(drive.writes.slice(before).some((w) => w[0] === "create" && /_model\.json$/.test(w[1])), "and the extraction is written", drive.writes.slice(before));
await done(0);
