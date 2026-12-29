// Drives Study Setup's Guess values from images (req/setup/guess) and the z-distance (req/setup/z-step) in headless Chromium on
// TestStudy, against the stand-in Google serving ROOT: three ImageJ stacks, one of another pixel size, and a flat image, no file
// stating a z-step. Exits 1 on a failed check, 2 when it cannot run. Optional SHOTS: a directory for screenshots.
//   node web-tests/setup_guess_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import { standIn, check, idle, aspect, until, look, shot, expecting } from "./world.mjs";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const { w, root, EMAIL, studyFile, open, imagesInData, done } = await standIn({ answers, studies, rootDir, rooted: true });
imagesInData(EMAIL);
const study = () => root.study();
// the parts of files read, and the images read whole
const pieces = () => w.driveCalls().filter((c) => c.piece);
const wholes = () => w.driveCalls().filter((c) => c.kind === "download" && !c.piece && /\.tif$/.test(w.driveFile(c.id)?.name ?? ""));
const calls = (kind) => w.driveCalls().filter((c) => c.kind === kind);
const panel = (page) => look(page, () => {
  const q = (s) => document.querySelector(`[data-panel=view_defaults] ${s}`), z = q("#view-zstep"), px = q("#view-pixel");
  return { rows: document.querySelectorAll("[data-panel=view_defaults] .channel").length, zShown: !!z.getClientRects().length, z: z.value, wanted: z.classList.contains("wanted"),
    pixel: px.getClientRects().length ? px.querySelector("button").textContent.trim() : null, help: px.querySelector("button").dataset.help ?? "",
    words: [...document.querySelectorAll("#view-words option")].map((o) => o.value), offered: q(".view-fields input")?.getAttribute("list") ?? null, msg: q("#view-msg").hidden ? "" : q("#view-msg").textContent };
});
const opened = async (said) => {
  studyFile(said);
  const page = await open(true, { setup: true, study: { channels: [], files: { from: ["drive"], accept: ".tif" } } });
  await aspect(page, "view_defaults"); await idle(page);
  return page;
};

// ---------- a study that says nothing of its channels ----------
let page = await opened({ kept: { other: "key" } });
let p = await panel(page);
await check(!p.zShown && p.pixel === null, "with no stack known of, the z-distance is not shown, nor a pixel size before a press", p);
await check(!pieces().length && !wholes().length, "opening Study Setup reads no part of an image", pieces().length);
await shot(page, shots, "before", "#image-view");
await page.click("#view-guess"); await idle(page);
p = await panel(page);
await check(pieces().length === 4 && pieces().every((c) => c.range === "bytes=0-65535") && !wholes().length,
  "a press reads the first 64 KB of each image, and no image whole", pieces().map((c) => c.range));
await check(p.rows === 2 && study().channels?.map((c) => c.colour).join() === "#ff0000,#00ff00" && study().channels.every((c) => !c.name),
  "a channel for each the images hold, in their colours, unnamed as the files name none", study().channels);
await check(study().kept?.other === "key" && !study().spacing, "the rest of the settings kept, and no z-distance made up", study());
await check(p.offered === "view-words" && p.words.join() === "CD31,488,IGG,555", "the words the images' series names share are offered as channel names, an animal's own left out", p);
await check(p.zShown && p.z === "" && p.wanted, "stacks that state no z-step: the z-distance shows, empty and marked", p);
await check(p.pixel === "0.55" && p.help === "3 images are 0.55 µm a pixel, 1 is 0.2. Click to select the 1.", "the pixel size the images share, and how many differ", p);
await shot(page, shots, "after", "#image-view");

// ---------- the z-distance ----------
const writes = () => calls("write").length;
let n = writes();
await page.fill('[data-panel=view_defaults] input[aria-label="Name of channel 1"]', "CD31"); await page.press('[data-panel=view_defaults] input[aria-label="Name of channel 1"]', "Enter"); await idle(page);
await check(study().channels?.[0]?.name === "CD31" && study().channels[0].colour === "#ff0000" && writes() === n + 1, "a setting is saved while the z-distance is marked", study().channels);
n = writes();
await page.fill("#view-zstep", "1.5"); await page.press("#view-zstep", "Enter"); await idle(page);
await check(study().spacing?.um === 1.5 && typeof study().spacing?.by === "string" && writes() === n + 1 && study().kept?.other === "key",
  "the z-distance is written into the settings file with who set it, the rest kept", study());
await check(!(await panel(page)).wanted, "and is marked no more");
await page.fill("#view-zstep", "0"); await page.press("#view-zstep", "Enter"); await idle(page);
await check(study().spacing?.um === 1.5 && writes() === n + 1 && (await panel(page)).msg === "A z-step is a number of µm above 0.", "a value not above 0 is refused, saying why", await panel(page));
await page.fill("#view-zstep", ""); await page.press("#view-zstep", "Enter"); await idle(page);
p = await panel(page);
await check(!study().spacing && p.wanted, "emptied, the study states none, and it is marked again", study().spacing);

// ---------- what was set stays ----------
n = writes();
await page.click("#view-guess"); await idle(page);
await check(writes() === n && study().channels?.[0]?.name === "CD31", "pressed again with nothing left to fill, nothing is written", writes() - n);

// ---------- the images that differ ----------
await page.click("#view-pixel button"); await idle(page);
await until(page, () => !document.querySelector("#images-view").hidden);
const picked = await look(page, () => [...document.querySelectorAll("#images-rows [aria-selected=true], #images-rows .selected")].map((r) => r.textContent.includes("s3.tif")));
await check(picked.length >= 1 && picked.every(Boolean), "a click on the pixel size selects the images that differ, in Images & Models", picked);
await page.close();

// ---------- an image Drive does not give ----------
page = await opened({ spacing: { um: 2, by: EMAIL } });
await check((await panel(page)).z === "2" && (await panel(page)).zShown, "a z-distance the study states shows before any image is known", await panel(page));
const s1 = w.driveFiles().find((f) => f.name === "s1.tif");
await expecting(/could not be read|failed/i, async () => {
  w.driveFails((c) => c.piece && c.id === s1.id);
  await page.click("#view-guess"); await idle(page);
});
p = await panel(page);
await shot(page, shots, "failed", "#image-view");
await check(p.rows === 2 && p.msg === "1 of 4 images could not be read.", "an image that cannot be read is said, and the rest are used", p);
await check(study().spacing?.um === 2, "the z-distance that was set stays", study().spacing);
await done();
