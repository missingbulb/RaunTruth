// Runs the page's own Drive code (web/storage/drive.js) under Node, with no browser, against the Drive fake answering
// each listing in pages, the first of them empty, as Drive may: a folder's listing, a cellSens image's folders looked up
// entry by entry, a look for a folder's entries by name, alone or as a call of a batch request, each finds the entries
// past the first page. With Drive answering in one page, each listing is one request, as before Drive paged it.
// The settings file's lookup in the user's app folder is the page's sign-in's, tested in a browser (account_driver.mjs).
// Exits 1 on a failed check.
//   node web-tests/drive_paging_driver.mjs
// How it works: no browser. The Drive fake under Node (fakes/google_drive_under_node.mjs) takes Node's fetch and
// the deploy's Google key, and only then are the page's Drive modules imported, as they read the key when they load.
// The test calls that code itself and reads what Drive was asked from the fake's own record of its calls.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { foldersOn } from "./world.mjs";
import { check } from "./checks.mjs";

const { drive } = driveUnderNode({ apiKey: "stand-in-key" });
const { remote } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web", "storage", "drive.js")).href);
remote.use(null);

const folders = foldersOn(drive), bytes = Buffer.from("not a picture, which no read here opens");
const shared = folders.folder("Acme folder").public();
for (const name of ["a.png", "b.png", "c.png"]) shared.holds({ name, mimeType: "image/png", bytes });
// a cellSens image in a folder of its own, beside other entries: its .vsi, and its _scan_/stack1/frame_t_0.ets
const cellSens = () => {
  const scans = folders.folder("Acme scans").public(), vsi = scans.holds({ name: "scan.vsi", bytes });
  scans.holds({ name: "other.vsi", bytes }); scans.folder("_other_");
  const scan = scans.folder("_scan_");
  scan.folder("stack0");
  scan.folder("stack1").holds({ name: "frame_t_0.ets", bytes });
  return { scans, vsi };
};
shared.holds({ name: "scan.vsi", bytes }); shared.folder("_scan_");
// what a read came to: its value, or the Error it failed with
const outcome = (read) => read.orThrow().then((value) => ({ value }), (error) => ({ error }));
// the listings it asked of Drive, alone or in a batch request
const listings = (from) => drive.calls.slice(from).filter((c) => c.kind === "list").length;

for (const pages of [null, 1]) {
  folders.answersInPages(pages);
  const say = pages ? "with Drive answering in pages, the first empty," : "with Drive answering in one page,";
  let from = drive.calls.length;
  const listed = await outcome(remote.list(shared.id, ".png,.vsi"));
  const names = listed.value?.map((f) => f.name).sort();
  check(JSON.stringify(names) === JSON.stringify(["a.png", "b.png", "c.png", "scan.vsi"]), `${say} a folder's listing holds every entry, the cellSens folder as its .vsi's`, listed.error?.message ?? names);
  if (!pages) check(listings(from) === 1, `${say} it is one request`, listings(from));

  // the .vsi as the study index names it, by the folder it is in: its _scan_ folder, stack1 and the .ets each looked up in turn
  const { scans, vsi } = cellSens();
  remote.indexed([{ id: vsi.id, name: "scan.vsi", folder: scans.id }]);
  from = drive.calls.length;
  const opened = await outcome(remote.file(vsi.id, "scan.vsi"));
  check(opened.value?.bytes.byteLength > 2 * bytes.length, `${say} a cellSens image opens, its folder and .ets found entry by entry`, opened.error?.message);
  if (!pages) check(listings(from) === 3, `${say} each lookup is one request`, listings(from));

  from = drive.calls.length;
  const found = await outcome(remote.named(shared.id, ["b.png", "c.png"]));
  check(JSON.stringify(found.value?.map((f) => f.name).sort()) === JSON.stringify(["b.png", "c.png"]), `${say} a look for a folder's entries by name finds them all`, found.error?.message ?? found.value);
  if (!pages) check(listings(from) === 1, `${say} it is one request`, listings(from));

  from = drive.calls.length;
  const batched = await outcome(remote.batched([`files?${remote.namedQuery(shared.id, ["a.png", "c.png"])}`, `files?${remote.namedQuery(shared.id, ["b.png"])}`]));
  const got = batched.value?.map((a) => remote.namedEntries(a?.body?.files ?? [], ["a.png", "b.png", "c.png"]).map((f) => f.name).sort());
  check(JSON.stringify(got) === JSON.stringify([["a.png", "c.png"], ["b.png"]]) && batched.value.every((a) => a.status === 200 && !a.body.nextPageToken),
    `${say} the same look, as calls of a batch request, finds them all, each call's answer whole`, batched.error?.message ?? got);
  if (!pages) check((listings(from) === 2 && drive.calls.slice(from).filter((c) => c.kind === "batch").length === 1), `${say} it is the one batch request`, drive.calls.slice(from).map((c) => c.kind));
}

process.exit(0);
