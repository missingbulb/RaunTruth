// Makes a folder's rauntruth-previews.tiff with the page's writer (web/study-management/previews_writer.js) under Node: the images
// in IMAGES (its TIFFs, the only images given one) each opened as the viewer opens them, with the study in the folder STUDY's view, and put in its channel order,
// as Update previews does, the ones the OLD previews file already covers with the same SHA-256 kept from it as they were, written to
// OUT. With TIFFS, each image's preview is also written there as the TIFF Data Management hands a study's Python (NAME.preview.tif).
// Prints as JSON {kept, made} names, each stack's drawn depth, the µm between its slices SPACING when its file does not say, and,
// drawn with the study channels LOOK (JSON), each flat preview's picture {W, H, rgb: base64} and each stack's volume
// {channels, colours, windows, palettes}.
//   node web-tests/previews_writer_driver.mjs IMAGES OUT [OLD|-] [TIFFS|-] [SPACING|-] [LOOK|-] [STUDY|-]
// How it works: no browser. The decoders the page takes from jsDelivr resolve, through a Node loader hook, to their
// files in web-tests/node_modules (cdn_from_node_modules.mjs), imported before the page's modules; the pixels
// made are written to the files the test gives, which it compares.
import fs from "node:fs";
import "./cdn_from_node_modules.mjs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { makePreview, buildPreviews } = await import(path.join(repo, "web", "study-management", "previews_writer.js"));
const { readPreviews, isPreviews, composite } = await import(path.join(repo, "web", "storage", "previews.js"));
const { previewTiff, studyOrder } = await import(path.join(repo, "web", "study-management", "data_mode.js"));
const { openImage, inOrder } = await import(path.join(repo, "web", "formats", "image_open.js"));
const { resolve } = await import(path.join(repo, "web", "formats", "channels.js"));
const { isTiff } = await import(path.join(repo, "web", "formats", "accepts.js"));
const given = (a) => (a === undefined || a === "-" ? null : a);
const [images, out, old, tiffs, spacing, lookArg, study] = process.argv.slice(2).map(given);
const look = lookArg ? JSON.parse(lookArg) : null;
let order = null, view = {};
if (study) {
  const { complete } = await import(path.join(repo, "web", "storage", "study_layout.js"));
  const manifest = complete(JSON.parse(fs.readFileSync(path.join(study, "study.json"), "utf8")), path.basename(study));
  order = await studyOrder(pathToFileURL(study + "/").href, manifest.page);
  view = manifest.view || {};
}
const pv = old ? readPreviews(new Uint8Array(fs.readFileSync(old)).buffer) : null;
const kept = [], made = [];
for (const name of fs.readdirSync(images).sort()) {
  if (!isTiff(name) || isPreviews(name)) continue;
  const bytes = new Uint8Array(fs.readFileSync(path.join(images, name))), sha256 = createHash("sha256").update(bytes).digest("hex");
  const e = pv?.entry(name, sha256);
  if (e) { kept.push({ entry: e, pages: await pv.pages(e) }); continue; }
  made.push({ name, sha256, ...makePreview(inOrder(await openImage(bytes, view), order)) });
}
const bytes = await buildPreviews(kept, made);
fs.writeFileSync(out, bytes);
if (tiffs) {
  const pv = readPreviews(bytes.buffer);
  for (const e of pv.index.images) fs.writeFileSync(path.join(tiffs, e.name.replace(/\.[^.]*$/, "") + ".preview.tif"), new Uint8Array(previewTiff(e, await pv.pages(e))));
}
const written = readPreviews(bytes.buffer, spacing ? +spacing : null, () => look), depths = {}, pictures = {}, volumes = {};
for (const e of written.index.images) {
  if (e.kind === "stack") {
    const v = await written.volume(e);
    depths[e.name] = v.depth;
    volumes[e.name] = { channels: v.vol.length, colours: v.colours, windows: v.windows, palettes: v.palettes ?? null };
  } else {
    const pages = await written.pages(e);
    pictures[e.name] = { W: pages[0].W, H: pages[0].H, rgb: Buffer.from(composite(pages, resolve(look, e.said, e.channels))).toString("base64") };
  }
}
console.log(JSON.stringify({ kept: kept.map((k) => k.entry.name), made: made.map((m) => m.name), depths, pictures, volumes }));
