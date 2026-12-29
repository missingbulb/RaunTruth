// How it works: counts what the page has in flight, which no read of the page shows. Every folder listing and previews
// download is held in the Drive fake and the held ones released together each time the page has gone quiet (frames);
// an init script wraps the page's fetch to keep the most of those requests under way at once, as the browser itself
// sends no more than six to one host and would hide a page asking for more. That peak is held to six, and each previews
// file's downloads to one.
// Drives req/setup/folder-walk's cap in headless Chromium on TestStudy against the stand-in Google of stand_in_drive.mjs: a
// returning manager opens Study Setup on a study of 20 data folders, each holding an image and its previews file, half of
// those named in the settings file with their SHA-256 (read beside the walk) and half found by the folders' listings (read
// after it). Every request of the folders' listings and the previews' downloads is held and the held ones answered together
// each time the page has gone quiet: never more than six of them are in flight at once, and every previews file is still
// downloaded, once. In flight is counted as the page sends them, as the browser itself sends no more than six at a time to
// one host and would hide a page asking for more. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_previews_cap_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { frames } from "./page_frames.mjs";
import { image } from "./images.mjs";
import { check } from "./checks.mjs";
import { folderImages } from "./folder_index.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { root, drive, open, done } = await standIn({ answers, studies, rootDir, gt: false });
const KINDS = { files: { from: ["drive"], accept: ".png" } };
const FOLDERS = 20, AT_ONCE = 6, PREVIEWS = "RaunTruth-previews.tiff";

const data = Array.from({ length: FOLDERS }, (_, k) => root.folder(`Data ${k + 1}`).public());
const previews = data.map((d, k) => {
  d.holds(image.png(`p${k}.png`, { width: 16, seed: k + 1 }));
  return d.holds({ name: PREVIEWS, bytes: Buffer.from(`previews ${k}`) }, { bySite: true });
});
const sha = (f) => createHash("sha256").update(f.bytes).digest("hex"), named = previews.slice(0, FOLDERS / 2);
root.saysStudy({ folders: data.map((d) => d.id), previews: Object.fromEntries(named.map((p, k) => [data[k].id, p.id])),
  preview_shas: Object.fromEntries(named.map((p) => [p.id, sha(p)])) });
root.indexes(data.flatMap((d) => folderImages(drive.files, d.id, d.name)));

// the reads the cap is over: the folders' listings and the previews files' downloads
const ids = new Set(previews.map((p) => p.id));
const capped = (c) => (c.kind === "list" && /thumbnailLink/.test(c.url)) || (c.kind === "download" && ids.has(c.id));
const from = drive.calls.length, gate = [];
let arrived = () => {};
drive.hold = (call) => {
  if (!capped(call)) return null;
  arrived();
  return new Promise((ok) => gate.push(ok));
};
// the page's own fetches of those reads under way at once, the most of them
const counting = (ctx) => ctx.addInitScript((names) => {
  if (window !== window.top) return;
  const sent = window.fetch, ours = new RegExp(names);
  let now = 0;
  window.cappedPeak = 0;
  window.fetch = async (u, init) => {
    const mine = ours.test(String(u?.url ?? u));
    if (mine) window.cappedPeak = Math.max(window.cappedPeak, ++now);
    try { return await sent(u, init); } finally { if (mine) now--; }
  };
}, `thumbnailLink|/files/(${[...ids].join("|")})\\?alt=media`);
const page = await open(true, { setup: true, study: KINDS, prepare: counting });
const drawn = () => page.evaluate((n) => document.querySelectorAll("#images-rows .img-row").length === n, FOLDERS);
const quiet = async () => { for (let calm = 0, n = gate.length; calm < 2; ) { await frames(page, 3); if (gate.length === n) calm++; else { calm = 0; n = gate.length; } } };
for (;;) {
  await quiet();
  if (gate.length) { gate.splice(0).forEach((ok) => ok()); continue; }
  if (await drawn()) break;
  await Promise.race([new Promise((ok) => { arrived = ok; }), frames(page, 10)]);
}
drive.hold = () => null;
await idle(page);
const peak = await page.evaluate(() => window.cappedPeak);
const asked = drive.calls.slice(from).filter(capped), downloads = asked.filter((c) => c.kind === "download").map((c) => c.id);
check(peak > 0 && peak <= AT_ONCE, `never more than ${AT_ONCE} of the folders' listings and previews downloads in flight at once`, { peak });
check(previews.every((p) => downloads.filter((d) => d === p.id).length === 1), "and every folder's previews file downloaded once, named or found",
  { downloads: downloads.length, of: previews.length });
await page.context().close();
await done(0);
