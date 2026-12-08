// Makes a folder's rauntruth-previews.tiff with the page's writer (web/study-management/previews_writer.js) under Node: the images
// in IMAGES (its TIFFs, the only images given one) each read by the reader Data Management reads them with, the ones the OLD previews file already covers with the
// same SHA-256 kept from it as they were, written to OUT. With TIFFS, each image's preview is also written there as
// the TIFF Data Management hands a study's Python (NAME.preview.tif). Prints {kept, made} names and each stack's
// drawn depth, the µm between its slices SPACING when its file does not say, as JSON.
//   node web-tests/previews_writer_driver.mjs IMAGES OUT [OLD|-] [TIFFS|-] [SPACING]
import fs from "node:fs";
import "./cdn_from_node_modules.mjs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { makePreview, buildPreviews } = await import(path.join(repo, "web", "study-management", "previews_writer.js"));
const { readPreviews } = await import(path.join(repo, "web", "shared", "previews.js"));
const { previewTiff } = await import(path.join(repo, "web", "study-management", "data_mode.js"));
const { readImage } = await import(path.join(repo, "web", "shared", "image_open.js"));
const { isTiff } = await import(path.join(repo, "web", "shared", "accepts.js"));
const [images, out, oldArg, tiffsArg, spacing] = process.argv.slice(2), old = oldArg === "-" ? null : oldArg, tiffs = tiffsArg === "-" ? null : tiffsArg;
const pv = old ? readPreviews(new Uint8Array(fs.readFileSync(old)).buffer) : null;
const kept = [], made = [];
for (const name of fs.readdirSync(images).sort()) {
  if (!isTiff(name) || name.startsWith("rauntruth-previews")) continue;
  const bytes = new Uint8Array(fs.readFileSync(path.join(images, name))), sha256 = createHash("sha256").update(bytes).digest("hex");
  const e = pv?.entry(name, sha256);
  if (e) { kept.push({ entry: e, pages: await pv.pages(e) }); continue; }
  made.push({ name, sha256, ...(await makePreview(await readImage(bytes))) });
}
const bytes = await buildPreviews(kept, made);
fs.writeFileSync(out, bytes);
if (tiffs) {
  const pv = readPreviews(bytes.buffer);
  for (const e of pv.index.images) fs.writeFileSync(path.join(tiffs, e.name.replace(/\.[^.]*$/, "") + ".preview.tif"), new Uint8Array(previewTiff(e, await pv.pages(e))));
}
const written = readPreviews(bytes.buffer, spacing ? +spacing : null), depths = {};
for (const e of written.index.images) if (e.kind === "stack") depths[e.name] = (await written.volume(e)).depth;
console.log(JSON.stringify({ kept: kept.map((k) => k.entry.name), made: made.map((m) => m.name), depths }));
