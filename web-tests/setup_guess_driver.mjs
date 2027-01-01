// Drives Study Setup's Guess values from images (req/setup/guess) and the z-distance (req/setup/z-step) in headless Chromium on
// TestStudy, against the stand-in Google serving ROOT: three ImageJ stacks, one of another pixel size, and a flat image, no file
// stating a z-step. Exits 1 on a failed check, 2 when it cannot run. Optional SHOTS: a directory for screenshots.
//   node web-tests/setup_guess_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import fs from "node:fs";
import path from "node:path";
import { guessFrom, headFacts } from "../web/formats/image_guess.js";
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
  return { rows: document.querySelectorAll("[data-panel=view_defaults] .channel").length, zShown: !!z.getClientRects().length, z: z.value, zHint: z.placeholder,
    pixel: px.getClientRects().length ? px.querySelector(".um").textContent : null, help: px.querySelector(".sizes").dataset.help, differ: px.querySelector("button")?.checkVisibility() ? px.querySelector("button").textContent : null,
    words: [...document.querySelectorAll("#view-words option")].map((o) => o.value), offered: q(".view-channel input[type=text]")?.getAttribute("list") ?? null,
    blocks: [...document.querySelectorAll("[data-panel=view_defaults] .view-channel")].map((b) => [b.querySelectorAll(".channel").length, ...[...b.querySelectorAll("input[type=text]")].map((i) => i.value || i.placeholder), b.querySelectorAll(".view-control input[type=text]").length, b.querySelector(".ch-name .help") ? "?" : ""].join()), msg: q("#view-msg").hidden ? "" : q("#view-msg").textContent };
});
const opened = async (said) => {
  studyFile(said);
  const page = await open(true, { setup: true, study: { channels: [], files: { from: ["store"], accept: ".tif" } } });
  await aspect(page, "view_defaults"); await idle(page);
  return page;
};

// ---------- a z-step the files state ----------
const facts = (file) => ({ ...headFacts(new Uint8Array(fs.readFileSync(file)).buffer), id: file });
const stated = facts(path.join(rootDir, "..", "stated.tif")), silent = facts(path.join(rootDir, "s1.tif"));
await check(guessFrom([silent, silent, stated]).spacing === 0.4, "a z-step a stack states is taken over the guess, however many state none", stated);
await check(guessFrom([facts(path.join(rootDir, "flat.tif"))]).spacing === null && guessFrom([silent, silent]).spacing === null, "with no stack, or none stating a z-step, no z-distance is guessed");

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
await check(study().kept?.other === "key" && !study().spacing, "the rest of the settings kept, and no z-distance written where no file says one", study());
await check(p.offered === "view-words" && p.words.join() === "CD31,488,IGG,555", "the words the images' series names share are offered as channel names, an animal's own left out", p);
await check(p.zShown && p.z === "" && p.zHint === "1", "with stacks, the z-distance shows, empty, the 1 the 3D view takes only hinted", p);
await check(p.blocks.join("|") === "1,Red,Description,1,|1,Green,Description,1,", "each channel has a block of its own: its control, the name typed in it and its colour's name offered, then its description", p.blocks);
await check(await look(page, () => { const f = document.querySelector("#view-found"); return f.checkVisibility() && f.textContent; }) === "Found in the images just now:", "what the images said is headed as found just now, not a setting kept");
await check(p.pixel === "0.55" && p.help === "3 images are 0.55 µm a pixel, 1 is 0.2." && p.differ === "1 image differs", "the pixel size the images share, and a link saying how many differ", p);
await shot(page, shots, "after", "#image-view");

// ---------- a channel's name, in its control as it is typed ----------
const NAME = '[data-panel=view_defaults] input[aria-label="Name of channel 1"]';
const labels = async () => (await panel(page)).blocks.map((b) => b.split(",")[1]).join();
await page.fill(NAME, "Vess");
await check(await labels() === "Vess,Green" && await look(page, () => document.activeElement?.getAttribute("aria-label")) === "Name of channel 1", "a name is typed in its own channel's control, the field kept", await labels());
await page.fill(NAME, "");
await check(await labels() === "Red,Green", "emptied, the control calls it by its colour again", await labels());

// ---------- a channel's description, behind a (?) by its name ----------
const ABOUT = '[data-panel=view_defaults] input[aria-label="Description of channel 1"]';
const marks = async () => (await panel(page)).blocks.map((b) => b.split(",").at(-1)).join();
await page.fill(ABOUT, "Vessel walls");
await check(await marks() === "?,", "a description puts a (?) by the channel's name as it is typed", await marks());
await page.fill(ABOUT, "");
await check(await marks() === ",", "and none without one", await marks());

// ---------- the z-distance ----------
const writes = () => calls("write").length;
let n = writes();
await page.fill(NAME, "CD31"); await page.press(NAME, "Enter"); await idle(page);
await check(study().channels?.[0]?.name === "CD31" && study().channels[0].colour === "#ff0000" && writes() === n + 1, "and is saved once entered", study().channels);
n = writes();
await page.fill(NAME, ""); await page.press(NAME, "Enter"); await idle(page);
await check(study().channels[0].name === undefined && writes() === n + 1 && await labels() === "Red,Green", "a name emptied is taken off, the channel called by its colour", study().channels);
await page.fill(NAME, "CD31"); await page.press(NAME, "Tab"); await idle(page);
await check(await look(page, () => document.activeElement?.getAttribute("aria-label")) === "CD31 black point", "Tab goes on along the control, which calls the channel by its new name");
n = writes();
await page.fill("#view-zstep", "1.5"); await page.press("#view-zstep", "Enter"); await idle(page);
await check(study().spacing?.um === 1.5 && typeof study().spacing?.by === "string" && writes() === n + 1 && study().kept?.other === "key",
  "the z-distance is written into the settings file with who set it, the rest kept", study());
await page.fill("#view-zstep", "0"); await page.press("#view-zstep", "Enter"); await idle(page);
await check(study().spacing?.um === 1.5 && writes() === n + 1 && (await panel(page)).msg === "A z-step is a number of µm above 0.", "a value not above 0 is refused, saying why", await panel(page));
await page.fill("#view-zstep", ""); await page.press("#view-zstep", "Enter"); await idle(page);
p = await panel(page);
await check(!study().spacing && p.zShown, "emptied, the study states none, and the field stays", study().spacing);
await page.fill("#view-zstep", "2"); await page.press("#view-zstep", "Enter"); await idle(page);

// ---------- what was set stays ----------
n = writes();
await page.click("#view-guess"); await idle(page);
await check(writes() === n && study().channels?.[0]?.name === "CD31", "pressed again with nothing left to fill, nothing is written", writes() - n);

// ---------- the images that differ ----------
await page.click("#view-pixel button"); await idle(page);
await until(page, () => !document.querySelector("#images-view").hidden);
const picked = await look(page, () => [...document.querySelectorAll("#images-rows [aria-selected=true], #images-rows .selected")].map((r) => r.textContent.includes("s3.tif")));
await check(picked.length >= 1 && picked.every(Boolean), "the link selects the images that differ, in Images & Models", picked);
await check(await page.textContent("#status") === "Selected the image whose pixel size differs.", "and the status line says why they are selected", await page.textContent("#status"));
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
