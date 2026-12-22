// Drives req/setup/open-reads in headless Chromium on TestStudy against the stand-in Google of stand_in_drive.mjs: a returning
// manager opens Study Setup on a study whose index is up to date, two listed data folders and a subfolder of five small
// images, and Drive is asked for the root's listing, the settings file and the index file once each, nothing twice and
// nothing written. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_open_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { settingsOf } from "./fakes/google_drive.mjs";
import { idle } from "./page_until.mjs";
import { image } from "./images.mjs";
import { check } from "./checks.mjs";
import { indexLine } from "./setup_images_page.mjs";
import { held } from "./held.mjs";
import { expecting } from "./harness.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, open, visitedAgain, check: mustHold, done } = await standIn({ answers, studies, rootDir, gt: false });

const data = root.folder("Data").public(), more = root.folder("More").public(), batch = data.folder("Batch");
[data.holds(image.png("a1.png", { width: 40, seed: 1 })), data.holds(image.png("a2.png", { width: 40, seed: 2 })),
  more.holds(image.png("b1.png", { width: 40, seed: 3 })), batch.holds(image.png("c1.png", { width: 40, seed: 4 })), batch.holds(image.png("c2.png", { width: 40, seed: 5 }))];
root.saysStudy({ folders: [data.id, more.id] });
const KINDS = { files: { from: ["drive"], accept: ".png,.tif,.tiff", empty: "Load an image." } };
const opened = async (rows = 5) => {
  const page = await open(true, { setup: true, study: KINDS });
  await page.waitForFunction((n) => document.querySelectorAll("#images-rows .img-row").length === n, rows);
  await page.waitForFunction(() => /^Study index: /.test(document.querySelector("#data-index").textContent || document.querySelector("#images-count")?.dataset.help || ""));
  await idle(page);
  return page;
};

// the manager's first visit writes the index the study lacked: a returning manager's open is the one measured
await (await opened()).context().close();
const settings = root.studyFile(), indexFile = settings && drive.get(root.study().index_file);
await mustHold(!!indexFile, "the first visit wrote the study index, which the settings file names", root.study());

const from = drive.calls.length;
const page = await opened();
const asked = drive.calls.slice(from), requests = asked.filter((c) => !c.batched);
const what = (c) => [c.kind, c.id ?? c.parent, c.fields.replace(/\s/g, "")];
const kinds = Object.fromEntries(["list", "download", "details", "batch", "write"].map((k) => [k, requests.filter((c) => c.kind === k).length]));
const said = await indexLine(page);

check(/up to date/.test(said) && !requests.some((c) => c.kind === "write"), "a returning manager's open finds the index up to date and writes nothing", { said, writes: requests.filter((c) => c.kind === "write").map(what) });
const rootListings = requests.filter((c) => c.kind === "list" && c.parent === root.id && c.names === null && !/thumbnailLink/.test(c.url));
const downloads = (id) => requests.filter((c) => c.kind === "download" && c.id === id).length;
check(rootListings.length === 1 && downloads(settings.id) === 1 && downloads(indexFile.id) === 1,
  "the root's listing, the settings file and the index file are each read once, mount, the sharing check and the index's own check sharing that read",
  { listings: rootListings.length, settings: downloads(settings.id), index: downloads(indexFile.id) });
// a batch request is told by the calls it carries, each logged on its own
const seen = new Map();
for (const c of asked.filter((x) => x.kind !== "batch")) { const k = `${c.method} ${c.url} ${c.batched}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
const twice = [...seen].filter(([, n]) => n > 1);
check(!twice.length, "no request is asked of Drive twice in the open", twice);
// the open's every request, by kind: what a change to Study Setup's open adds or saves shows here first; a device new to the
// site also reads each listed study's own settings file for the Study Directory (req/shell/study/directory)
const listed = drive.studies.filter((id) => settingsOf(id)).length;
const EXPECTED = { list: 4, download: 2 + listed, details: 5, batch: 4, write: 0 };
check(JSON.stringify(kinds) === JSON.stringify(EXPECTED), "Study Setup's open asks Drive for these and no more", { kinds, expected: EXPECTED, asked: requests.map(what) });
await page.context().close();

// an image added in Drive since: the open writes the index file, and the settings file, which says the same as before, is not
// written again; the page reads on from what it wrote, listing the root no more
more.holds(image.png("b2.png", { width: 40, seed: 6 }));
const since = drive.calls.length, wroteFrom = drive.writes.length;
await (await opened(6)).context().close();
const after = drive.calls.slice(since), wrote = drive.writes.slice(wroteFrom);
check(JSON.stringify(wrote) === JSON.stringify([["replace", "RaunTruth-images.json"]]), "the index written alone: the settings file, unchanged, is not written again", wrote);
const indexWritten = after.find((c) => c.kind === "write" && c.id === indexFile.id);
const relisted = after.filter((c) => c.kind === "list" && c.parent === root.id && indexWritten && c.began > indexWritten.answered);
check(!!indexWritten && !relisted.length, "and the root is not listed again after the write, whose answer the page holds", relisted.map(what));
// the index file deleted in Drive: the next open makes it anew, shared as a new one is, and the open after meets no file
// Drive no longer holds (missingbulb/RaunTruth#1636)
{
  w.removeFile(drive.get(root.study().index_file));
  const wroteFrom = drive.writes.length;
  await expecting(/status of 404/, async () => (await opened(6)).context().close(), { maybe: true });
  const wrote = drive.writes.slice(wroteFrom), made = drive.get(root.study().index_file);
  check(JSON.stringify(wrote) === JSON.stringify([["create", "RaunTruth-images.json"], ["share", "RaunTruth-images.json"], ["replace", "rauntruth-study.json"]]) && !!made,
    "an index file deleted in Drive is made again and shared, and the settings file names the new one", wrote);
}
// the store matrix's cell of the roles asked ahead (req/checks/store-matrix): a returning manager's open, the network gone under
// its every read of Drive; the open's own read of the roles meets it too. The open itself, before the cell, is the one after the
// remade index, meeting no file Drive no longer holds
{
  const page = await opened(6);
  const h = held();
  await expecting(/not read|not synced|offline|disconnected|failed/i, async () => {
    // the open and its held read begun before the cell: the cell is the network going under a read on its way
    drive.hold = () => h.hold();
    await visitedAgain(page, { until: "sent" });
    await h.asked;
    await covering(page, "setup.roles-ahead", "verdict", "offline", async () => {
      await page.context().setOffline(true, { cutting: true });
      await idle(page);
      check(await page.evaluate(() => document.querySelector("#open-setup").hidden), "the open's reads gone with the network: no manager's link is shown on a guess");
    });
    drive.hold = () => null; h.release();
    await page.context().setOffline(false);
    await idle(page);
  }, { maybe: true });
  await page.context().close();
}
await done(0);
