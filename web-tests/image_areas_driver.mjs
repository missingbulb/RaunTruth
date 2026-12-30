// Runs an image's areas file (web/storage/image_areas.js) under Node against an in-memory Drive, case by case, and
// prints each case's outcome as one JSON object for test_image_areas.py to judge.
//   node web-tests/image_areas_driver.mjs
import * as ia from "../web/storage/image_areas.js";
import { reapply } from "../web/formats/save_policy.js";
import { createHash } from "node:crypto";

// an in-memory Drive: the public reader's calls (named, text, and fresh: the same, past any cache) and the signed-in
// writer's (create, replace, trash), each counted
function memoryDrive() {
  let n = 0, clock = Date.parse("2026-12-17T10:00:00Z");
  const files = [], calls = [], writes = [];
  const sha = (body) => createHash("sha256").update(body).digest("hex");
  const add = (f) => { const g = { id: "id" + n++, modified: new Date(clock += 1000).toISOString(), ...f }; files.push(g); return g; };
  const reader = {
    named: async (parent, names) => (calls.push(["named", parent]), files.filter((f) => f.parent === parent && !f.trashed && names.includes(f.name)))
      .map((f) => ({ id: f.id, name: f.name, folder: false, modified: f.modified, sha: sha(f.body) })),
    text: async (id) => (calls.push(["text", id]), files.find((f) => f.id === id).body),
  };
  reader.fresh = reader;
  // the layer's writer answers an outcome; these cases meet ok alone
  const answers = (f) => (...a) => ({ orThrow: () => f(...a) });
  const writer = {
    create: answers(async (parent, name, blob) => {
      writes.push(["create", name]); const g = add({ parent, name, body: await blob.text() });
      return { id: g.id, sha256Checksum: sha(g.body) };
    }),
    replace: answers(async (id, blob) => {
      const f = files.find((g) => g.id === id);
      writes.push(["replace", f.name]); f.body = await blob.text(); f.modified = new Date(clock += 1000).toISOString();
      return { id, sha256Checksum: sha(f.body) };
    }),
    trash: async (id) => { writes.push(["trash", files.find((g) => g.id === id).name]); files.find((g) => g.id === id).trashed = true; },
  };
  return { files, calls, writes, add, reader, writer };
}

const out = {};
const IMG = { name: "acme.png", sha256: "ab".repeat(32) }, NAME = "acme_areas.json";
const SQ = [[4, 4], [20, 4], [20, 20], [4, 20]], TRI = [[1, 1], [9, 1], [5, 8]], BIG = [[2, 2], [60, 2], [60, 60], [2, 60]];
const NAMES = [IMG.name, "beta.png"];
const body = (d, name = NAME) => JSON.parse(d.files.find((f) => f.name === name && !f.trashed).body);
// a case that throws is told as its own failure, not the whole file
const attempt = async (name, run) => { try { await run(); } catch (e) { out[name] = { threw: String(e?.stack ?? e) }; } };

// a first area creates the file beside the image; a second is added to what the file holds; one another writer added
// meanwhile is kept (req/shell/data/areas-file)
await attempt("save", async () => {
  const d = memoryDrive(), save = (change) => ia.saveAreas({ onEdited: reapply("one area"), reader: d.reader, writer: d.writer, folder: "D", image: IMG, names: NAMES, change }).orThrow();
  const first = await save(ia.withArea("damaged", SQ, "ada@acme.example", "2026-12-17T10:00:00.000Z"));
  const created = { writes: [...d.writes], parent: d.files[0].parent, body: body(d), file: first.file?.id === d.files[0].id, doc: first.doc };
  d.calls.length = 0;
  const saving = save(ia.withArea("interest", BIG, "bob@acme.example", "2026-12-17T10:01:00.000Z")), asked = d.calls.map(([k]) => k).sort(), second = await saving;
  const added = { asked, calls: d.calls.length, writes: d.writes.slice(1), body: body(d), outlines: ia.outlinesOf(second.doc) };
  // another person's page adds a damaged area after this page last read the file
  const theirs = ia.withArea("damaged", TRI, "cy@acme.example", "2026-12-17T10:02:00.000Z")(ia.parseAreas(d.files[0].body));
  d.files[0].body = ia.areasText(theirs);
  await save(ia.withArea("damaged", BIG, "ada@acme.example", "2026-12-17T10:03:00.000Z"));
  out.save = { created, added, raced: ia.outlinesOf(ia.parseAreas(d.files[0].body)) };
});

// emptying a kind writes the file with that kind empty, the other kept, never trashing it; where there is no file
// nothing is written
await attempt("empty", async () => {
  const d = memoryDrive(), save = (change) => ia.saveAreas({ onEdited: reapply("one area"), reader: d.reader, writer: d.writer, folder: "D", image: IMG, names: NAMES, change }).orThrow();
  await save(ia.withArea("damaged", SQ, "ada@acme.example", "2026-12-17T10:00:00.000Z"));
  await save(ia.withArea("interest", BIG, "ada@acme.example", "2026-12-17T10:00:01.000Z"));
  d.writes.length = 0;
  const emptied = await save(ia.without("damaged", [SQ]));
  const none = memoryDrive();
  const nothing = await ia.saveAreas({ onEdited: reapply("one area"), reader: none.reader, writer: none.writer, folder: "D", image: IMG, names: NAMES, change: ia.without("interest", [BIG]) }).orThrow();
  out.empty = { writes: d.writes, body: body(d), files: d.files.filter((f) => !f.trashed).length, outlines: ia.outlinesOf(emptied.doc),
    nothing: { writes: none.writes, files: none.files.length, file: nothing.file ?? null, outlines: ia.outlinesOf(nothing.doc) } };
});

// a kind emptied takes off the areas the person saw, never one another page added since; and a file whose bytes are not JSON is
// not one with no areas: the save fails and leaves it as it is
await attempt("unseen", async () => {
  const d = memoryDrive(), save = (change) => ia.saveAreas({ onEdited: reapply("one area"), reader: d.reader, writer: d.writer, folder: "D", image: IMG, names: NAMES, change });
  await save(ia.withArea("damaged", SQ, "ada@acme.example", "2026-12-17T10:00:00.000Z")).orThrow();
  await save(ia.withArea("damaged", TRI, "bob@acme.example", "2026-12-17T10:01:00.000Z")).orThrow();
  const left = ia.outlinesOf((await save(ia.without("damaged", [SQ])).orThrow()).doc);
  const cut = d.files[0].body = d.files[0].body.slice(0, -1);
  d.writes.length = 0;
  const kind = (await save(ia.withArea("damaged", BIG, "ada@acme.example", "2026-12-17T10:02:00.000Z")).answer()).peek().kind;
  out.unseen = { left, refused: kind !== "ok", writes: d.writes, untouched: d.files[0].body === cut };
});

// reading is tolerant: a file that is not JSON is no areas, an area without an outline of three points is dropped, and a
// key this page does not know is kept when the file is written again
await attempt("parse", async () => {
  const bad = ia.outlinesOf(ia.parseAreas("{not json"));
  const doc = ia.parseAreas(JSON.stringify({ format: ia.AREAS_FORMAT, image: { name: IMG.name }, later: { kept: 1 },
    damaged: [{ outline: [[0, 0], [5, 5]], by: "x", at: "y" }, { outline: SQ, by: "x", at: "y" }, { by: "x" }, { outline: [[0, 0], [1, "a"], [2, 2]] }],
    interest: "no" }));
  const d = memoryDrive();
  d.add({ parent: "D", name: NAME, body: ia.areasText(doc) });
  await ia.saveAreas({ onEdited: reapply("one area"), reader: d.reader, writer: d.writer, folder: "D", image: IMG, names: NAMES, change: ia.withArea("interest", BIG, "ada@acme.example", "2026-12-17T10:00:00.000Z") }).orThrow();
  out.parse = { bad, kept: ia.outlinesOf(doc), rewritten: body(d) };
});

// an image whose name another in its folder shares once the extension is dropped has no areas file: nothing asked or written
await attempt("repeated", async () => {
  const d = memoryDrive(), twins = [IMG.name, "acme.tif"];
  const saved = await ia.saveAreas({ onEdited: reapply("one area"), reader: d.reader, writer: d.writer, folder: "D", image: IMG, names: twins, change: ia.withArea("damaged", SQ, "a", "b") }).orThrow();
  const read = await ia.readAreas({ reader: d.reader, folder: "D", image: IMG, names: twins });
  out.repeated = { saved, read: { file: read.file, outlines: ia.outlinesOf(read.doc) }, calls: d.calls, writes: d.writes };
});

// two files of the name (two first marks racing): the later-modified one is read and written
await attempt("twins", async () => {
  const d = memoryDrive();
  const older = d.add({ parent: "D", name: NAME, body: ia.areasText(ia.withArea("damaged", SQ, "a", "b")(ia.parseAreas("{}"))) });
  const newer = d.add({ parent: "D", name: NAME, body: ia.areasText(ia.withArea("damaged", TRI, "a", "b")(ia.parseAreas("{}"))) });
  const read = await ia.readAreas({ reader: d.reader, folder: "D", image: IMG, names: NAMES });
  await ia.saveAreas({ onEdited: reapply("one area"), reader: d.reader, writer: d.writer, folder: "D", image: IMG, names: NAMES, change: ia.withArea("interest", BIG, "a", "b") }).orThrow();
  out.twins = { read: read.file?.id === newer.id, outlines: ia.outlinesOf(read.doc), writes: d.writes,
    older: ia.outlinesOf(ia.parseAreas(older.body)), newer: ia.outlinesOf(ia.parseAreas(newer.body)) };
});

// what opening an image costs: one look-up where it has no file; one more, the download, where it has one; the
// download not made again while the file is unchanged in the visit
await attempt("cost", async () => {
  const d = memoryDrive(), read = () => ia.readAreas({ reader: d.reader, folder: "D", image: IMG, names: NAMES });
  const kinds = () => { const k = d.calls.map(([c]) => c); d.calls.length = 0; return k; };
  const none = await read(), noneCalls = kinds();
  d.add({ parent: "D", name: NAME, body: ia.areasText(ia.withArea("damaged", SQ, "a", "b")(ia.parseAreas("{}"))) });
  const one = await read(), oneCalls = kinds();
  const again = await read(), againCalls = kinds();
  d.files[0].body = ia.areasText(ia.withArea("damaged", TRI, "a", "b")(ia.parseAreas(d.files[0].body)));
  const changed = await read(), changedCalls = kinds();
  out.cost = { none: { file: none.file, calls: noneCalls }, one: { calls: oneCalls, outlines: ia.outlinesOf(one.doc) },
    again: { calls: againCalls, outlines: ia.outlinesOf(again.doc) }, changed: { calls: changedCalls, outlines: ia.outlinesOf(changed.doc) } };
});

console.log(JSON.stringify(out));
