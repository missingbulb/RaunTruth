// Drives req/setup/folder-walk in headless Chromium on TestStudy against the stand-in Google of stand_in_drive.mjs: a returning
// manager opens Study Setup on a study of 3 folders, then of 15 and a cellSens image, each named in its index. Every listing of
// the walk is held and the held ones answered together each time the page has gone quiet, so the rounds it takes until the
// rows are drawn count the listings that waited on another's answer. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/data_walk_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { frames } from "./page_frames.mjs";
import { image } from "./images.mjs";
import { check } from "./checks.mjs";
import { folderImages } from "./folder_index.mjs";
import { createHash } from "node:crypto";

const [answers, studies, rootDir] = process.argv.slice(2);
const { root, drive, open, done } = await standIn({ answers, studies, rootDir, gt: false });
const KINDS = { files: { from: ["drive"], accept: ".png,.vsi" } };
// the most listings the walk keeps in flight at once
const AT_ONCE = 6;

const data = root.folder("Data").public(), folders = [data];
root.saysStudy({ folders: [data.id] });
let seed = 0;
// the study's folders grown to n, each holding an image, each new one under an earlier one, so that the tree is several deep
const grow = (n) => {
  while (folders.length < n) folders.push(folders[Math.floor((folders.length - 1) / 2)].folder(`F${folders.length}`));
  for (const f of folders) if (!f.pictured) { f.holds(image.png(`p${++seed}.png`, { width: 16, seed })); f.pictured = true; }
};
const rowsOn = (page, n) => page.waitForFunction((n) => document.querySelectorAll("#images-rows .img-row").length === n, n);
const walking = (c) => c.kind === "list" && /thumbnailLink/.test(c.url);

// the study index as the last visit left it: every folder's images, and the cellSens image with its .ets where given
const indexed = (pair) => root.indexes([...folders.flatMap((f) => folderImages(drive.files, f.id, f.name)), ...(pair ? [pair] : [])]);

// the next visit with every listing of the walk held: the rounds of answers until the rows are drawn, the walk's listings
// with when each began and was answered, and what the open asked of Drive
async function measured(rows) {
  const from = drive.calls.length, gate = [];
  let arrived = () => {};
  drive.hold = (call) => {
    if (!walking(call)) return null;
    arrived();
    return new Promise((ok) => gate.push(ok));
  };
  const page = await open(true, { setup: true, study: KINDS });
  const drawn = () => page.evaluate((n) => document.querySelectorAll("#images-rows .img-row").length === n, rows);
  // quiet: no listing arrived over the page's next three frames, twice running
  const quiet = async () => { for (let calm = 0, n = gate.length; calm < 2; ) { await frames(page, 3); if (gate.length === n) calm++; else { calm = 0; n = gate.length; } } };
  let rounds = 0;
  for (;;) {
    await quiet();
    if (gate.length) { rounds++; gate.splice(0).forEach((ok) => ok()); continue; }
    if (await drawn()) break;
    // a listing that came while the rows were looked at has told its arrival already
    if (gate.length) continue;
    // something else of the page's is under way: the rows, or another listing, come next
    await Promise.race([new Promise((ok) => { arrived = ok; }), rowsOn(page, rows).catch(() => {})]);
  }
  drive.hold = () => null;
  await idle(page);
  const asked = drive.calls.slice(from);
  await page.context().close();
  return { rounds, asked, listings: asked.filter(walking) };
}

// the most listings of the walk in flight at once, by when each began and was answered
const peak = (listings) => Math.max(0, ...listings.map((c) => listings.filter((d) => d.began <= c.began && c.began < d.answered).length));

grow(3);
indexed();
const small = await measured(3);

grow(15);
const bytes = Buffer.from("vsi"), vsi = data.holds({ name: "scan.vsi", bytes }), pair = data.folder("_scan_"), stack = pair.folder("stack1");
const ets = stack.holds({ name: "frame_t_0.ets", bytes: Buffer.from("ets") });
indexed({ id: vsi.id, name: vsi.name, folder: data.id, path: [data.name], size: bytes.length + ets.bytes.length, sha: createHash("sha256").update(bytes).digest("hex"),
  modified: vsi.modified, ets: ets.id });
const large = await measured(16);

const rounds = { small: small.rounds, large: large.rounds }, wanted = { small: Math.ceil(3 / AT_ONCE), large: Math.ceil(15 / AT_ONCE) };
check(JSON.stringify(rounds) === JSON.stringify(wanted), "the walk lists every folder the index names at once, as many as it keeps in flight: its rounds grow with the folders only past that many",
  { rounds, wanted, listed: { small: small.listings.length, large: large.listings.length } });
check(peak(large.listings) === AT_ONCE && peak(small.listings) === 3, `never more than ${AT_ONCE} listings in flight, and that many while there are as many to list`,
  { small: peak(small.listings), large: peak(large.listings) });
check(!large.listings.some((c) => [pair.id, stack.id].includes(c.parent)), "a cellSens image the index describes is not listed for its .ets", large.listings.map((c) => c.parent));
const access = (q) => q.asked.filter((c) => /capabilities/.test(c.fields));
check(access(large).length >= 15 && access(large).every((c) => c.batched), "every folder's access is asked in a batch request, none in a request of its own",
  access(large).map((c) => [c.id, c.batched]));
await done(0);
