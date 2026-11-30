// Runs the extractions folder (web/truth_folders.js) under Node against an in-memory Drive, case by case, and
// prints each case's outcome as one JSON object for test_truth_folders.py to judge.
//   node web-tests/truth_folders_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tf = await import(path.join(repo, "web", "truth_folders.js"));

// an in-memory Drive: the public reader's calls (all, named, text) and the signed-in writer's (create, folder, replace)
function memoryDrive() {
  let n = 0, clock = Date.parse("2026-11-05T10:00:00Z");
  const files = [], lists = [], asks = [];
  const add = (f) => { const g = { id: "id" + n++, properties: {}, modified: new Date(clock += 1000).toISOString(), ...f }; files.push(g); return g; };
  const reader = {
    all: async (parent) => (lists.push(parent), files.filter((f) => f.parent === parent && !f.trashed))
      .map((f) => ({ id: f.id, name: f.name, folder: !!f.folder, modified: f.modified, properties: { ...f.properties } })),
    named: async (parent, names) => (asks.push(parent), files.filter((f) => f.parent === parent && !f.trashed && names.includes(f.name)))
      .map((f) => ({ id: f.id, name: f.name, folder: !!f.folder, modified: f.modified })),
    text: async (id) => files.find((f) => f.id === id).body,
  };
  const writes = [];
  const writer = {
    folder: async (parent, name) => { writes.push(["folder", name]); return add({ parent, name, folder: true }).id; },
    create: async (parent, name, blob) => { writes.push(["create", name]); return { id: add({ parent, name, body: await blob.text() }).id }; },
    replace: async (id, blob, opts) => {
      const f = files.find((g) => g.id === id);
      writes.push(["replace", f.name, !!opts?.keepForever]); f.body = await blob.text(); f.modified = new Date(clock += 1000).toISOString(); return { id };
    },
  };
  return { files, reader, writer, writes, add, lists, asks };
}

const out = {};
const JANE = await tf.personFile("jane@lab.org"), key = tf.personKey;
const doc = (who, created, n = 1) => ({ format: "norfinder-ground-truth/2", created, tagger: who,
  image: { name: "slide3_s2.tif", sha256: "a1b2c3d4" + "0".repeat(56) }, labels: Array(n).fill({ label: 1 }) });
const IMG = { name: "slide3_s2.tif", sha256: "a1b2c3d4" + "0".repeat(56) };

out.names = { sub: tf.analysisName(IMG.name, IMG.sha256), model: tf.modelFile(IMG), file: await tf.personFile("Jane@Lab.org"), run: tf.runFile(IMG, "count", "1.2.3") };
out.folder = { named: tf.folderOf({ extractions: "EXTRACTIONS01", curated: "OLD" }), none: tf.folderOf(null), unset: tf.folderOf({ data: "D" }) };

// a listing passes over what is no extraction, and reads a batch run's name as its algorithm and version
{
  const d = memoryDrive(), sub = d.add({ parent: "EXT", name: tf.analysisName(IMG.name, IMG.sha256), folder: true });
  d.add({ parent: sub.id, name: await tf.personFile("new@x.org"), body: "{}" });
  d.add({ parent: sub.id, name: "run_find_nodes__0.11121.154+ab12.json", body: "{}" });
  d.add({ parent: sub.id, name: "notes.txt", body: "not an extraction" });
  d.add({ parent: sub.id, name: "x_nested.json", folder: true });
  const listed = await tf.files(d.reader, "EXT", IMG);
  out.listing = { names: listed.map((f) => f.name), run: listed.find((f) => f.run)?.run, by: listed.find((f) => f.by)?.by,
    other: await tf.files(d.reader, "EXT", { name: "other.tif", sha256: "f".repeat(64) }) };
}

// a file of the name before x_, gt_<email>.json, read as that person's; passed over once they also have an x_ file
{
  const d = memoryDrive(), sub = d.add({ parent: "EXT", name: tf.analysisName(IMG.name, IMG.sha256), folder: true });
  d.add({ parent: sub.id, name: "gt_Old@X.org.json", body: "{}" });
  const alone = await tf.files(d.reader, "EXT", IMG), own = await tf.own(d.reader, "EXT", IMG, "old@x.org");
  d.add({ parent: sub.id, name: await tf.personFile("old@x.org"), body: "{}" });
  const both = await tf.files(d.reader, "EXT", IMG), ownBoth = await tf.own(d.reader, "EXT", IMG, "old@x.org");
  out.older = { alone: alone.map((f) => [f.name, f.by]), own: own?.name ?? null, key: await tf.personKey("old@x.org"),
    both: both.map((f) => f.name), ownBoth: ownBoth?.name ?? null, sub: sub.id,
    inSub: (await tf.files(d.reader, "EXT", IMG, { model: null, sub: sub.id, runs: null })).map((f) => f.name) };
}

// the person's own file, found from the two listings alone: the extractions folder, then the image's subfolder; nothing read
{
  const d = memoryDrive(), reads = [], text = d.reader.text;
  d.reader.text = async (id) => (reads.push(id), text(id));
  const sub = d.add({ parent: "EXT", name: tf.analysisName(IMG.name, IMG.sha256), folder: true });
  d.add({ parent: sub.id, name: await tf.personFile("bob@lab.org"), body: "{}" });
  d.lists.length = 0;
  const nobody = await tf.own(d.reader, "EXT", IMG, "jane@lab.org");
  d.add({ parent: sub.id, name: JANE, body: "{}" });
  d.lists.length = 0; d.asks.length = 0;
  const mine = await tf.own(d.reader, "EXT", IMG, "Jane@Lab.org");
  const listed = [...d.lists], asked = [...d.asks];
  out.own = { nobody, mine: mine && { name: mine.name, hasId: !!mine.id, hasTime: !!mine.modified }, listed, asked, subId: sub.id, reads };
}

// the list: mine, then marked, then the others, each labelled; a member sees who made each, an outsider only the marked
{
  const f = (id, by, run) => ({ id, name: by ? "x_" + by + ".json" : tf.runFile(IMG, run[0], run[1]), modified: `2026-11-05T10:0${id.length}:00Z`, by, run: run ? { algorithm: run[0], version: run[1] } : null });
  const files = [f("A", await key("jane@lab.org")), f("B", await key("yael@lab.org")), f("C", null, ["count", "1.2"]), f("D", await key("dan@lab.org")), f("E", null, ["count", "1.3"])];
  const marks = { gt: { file: "B" }, official: { file: "C" } };
  const view = (r) => r.map((x) => [x.label, x.group, x.marks]);
  out.list = {
    member: view(tf.rows({ files, marks, key: await key("Jane@lab.org"), member: true })),
    memberNames: JSON.stringify(tf.rows({ files, marks, key: await key("Jane@lab.org"), member: true })),
    outsider: view(tf.rows({ files, marks, key: null, member: false })),
    outsiderNames: JSON.stringify(tf.rows({ files, marks, key: null, member: false })),
    signedInNonMember: view(tf.rows({ files, marks, key: await key("dan@lab.org"), member: false })),
    mineMarked: view(tf.rows({ files, marks: { gt: { file: "A" } }, key: await key("jane@lab.org"), member: true })).slice(0, 1),
    staleMark: view(tf.rows({ files, marks: { gt: { file: "gone" } }, key: null, member: false })),
    marksOf: [tf.marksOf({ abc: { gt: { file: "B" } } }, "abc"), tf.marksOf({}, "abc"), tf.marksOf(null, "abc")],
  };
}

// needing ground truth: a marker in the extractions folder named as the image's subfolder, read from the folder's one listing;
// two images of one name marked apart
{
  const d = memoryDrive();
  const A = { name: "a.jpg", sha256: "1".repeat(64) }, B = { name: "b.jpg", sha256: "2".repeat(64) };
  const D1 = { name: "dup.jpg", sha256: "3".repeat(64) }, D2 = { name: "dup.jpg", sha256: "4".repeat(64) };
  for (const x of [A, B, D1]) await tf.markNeeded({ writer: d.writer, folder: "EXT", image: x });
  d.add({ parent: "EXT", name: tf.analysisName(B.name, B.sha256), folder: true });
  d.lists.length = 0;
  const s = await tf.held(d.reader, "EXT"), listed = [...d.lists];
  const pick = (x) => s.get(tf.analysisName(x.name, x.sha256)) ?? null;
  const id = (x) => d.files.find((f) => f.name === tf.neededName(x.name, x.sha256))?.id ?? null;
  out.needed = { name: tf.neededName(A.name, A.sha256), writes: d.writes, parents: [...new Set(d.files.filter((f) => !f.folder).map((f) => f.parent))],
    a: pick(A), aId: id(A), b: pick(B), bId: id(B), d1: pick(D1), d1Id: id(D1), d2: pick(D2), listed };
}

// one model per image (req/shell/extractions/model) and a save that never replaces newer work (req/shell/extractions/save-safe)
{
  const ta = await import(path.join(repo, "web", "truth_actions.js")), fx = await import(path.join(repo, "studies", "fixture", "web", "gt_actions.js"));
  let t = Date.parse("2026-11-29T10:00:00.000Z"), who = "jane@lab.org";
  const log = ta.actionLog(fx, { now: () => new Date(t += 1000).toISOString(), author: () => who });
  log.open({ name: IMG.name }, "fixture"); log.ran({ algorithm: { key: "count" }, output: { threshold: 5, count: 1, spots: [[1, 1]] } });
  const docOf = async () => ({ ...fx.document(log.model), history: await ta.writeHistory(log.actions) });
  const d = memoryDrive(), reads = [], text = d.reader.text;
  d.reader.text = async (id) => (reads.push(id), text(id));
  const put = (doc, known) => tf.saveModel({ reader: d.reader, writer: d.writer, folder: "EXT", image: IMG, doc, known });
  const first = await put(await docOf(), null);
  const model = () => d.files.find((f) => f.name === tf.modelFile(IMG));
  // the same session goes on, and is saved again over what it saved
  log.act({ type: "check", on: true });
  const second = await put(await docOf(), first.key);
  const w1 = d.writes.length;
  // another person saves over it, from what they loaded
  who = "bob@lab.org";
  const theirs = ta.actionLog(fx, { now: () => new Date(t += 1000).toISOString(), author: () => who });
  theirs.load(await ta.readHistory(JSON.parse(model().body).history)); theirs.act({ type: "add-mark", mark: "m2", to: [3, 3] });
  const bobs = await put({ ...fx.document(theirs.model), history: await ta.writeHistory(theirs.actions) }, null);
  // jane, still on what she saved, saves again: Drive moved ahead, so nothing is written
  who = "jane@lab.org"; log.act({ type: "check", on: false });
  const w2 = d.writes.length, moved = await put(await docOf(), second.key);
  // a write landing between the read and the write is seen by the second read
  const raced = memoryDrive(); let asked = 0;
  const named = raced.reader.named;
  raced.reader.named = async (p, names) => {
    if (++asked === 2) await raced.writer.create(p, tf.modelFile(IMG), new Blob([JSON.stringify({ history: await ta.writeHistory(theirs.actions) })]));
    return named(p, names);
  };
  const race = await tf.saveModel({ reader: raced.reader, writer: raced.writer, folder: "EXT", image: IMG, doc: await docOf(), known: null });
  // a batch run's model: written where there is none, left alone where there is one, unless the owner overrides it
  const b = memoryDrive(), runDoc = (n) => ({ count: n, history: { format: ta.HISTORY_FORMAT, deflate: "" } });
  const putRun = (n, over) => tf.putModel({ reader: b.reader, writer: b.writer, folder: "EXT", image: IMG, doc: runDoc(n), over });
  const made = await putRun(1, false), kept = await putRun(2, false), over = await putRun(3, true);
  // an image not migrated yet: the model.json of its subfolder of before is its model, left alone unless the owner overrides it
  const o = memoryDrive(), oldSub = o.add({ parent: "EXT", name: tf.analysisName(IMG.name, IMG.sha256), folder: true });
  const oldModel = o.add({ parent: oldSub.id, name: tf.MODEL, body: "{}" });
  const putOld = (n, over) => tf.putModel({ reader: o.reader, writer: o.writer, folder: "EXT", image: IMG, doc: runDoc(n), over });
  const oldKept = await putOld(1, false), oldOver = await putOld(2, true);
  // a batch run's record: in the Runs folder, made the first time a run is written, named for the image, the algorithm and the version
  const r = memoryDrive(), putRec = (n, version) => tf.saveRun({ reader: r.reader, writer: r.writer, folder: "EXT", image: IMG, algorithm: "count", version, doc: runDoc(n) });
  const rec1 = await putRec(1, "1.2"), rec2 = await putRec(2, "1.2"), rec3 = await putRec(3, "1.3");
  const runsFolder = r.files.find((f) => f.folder && f.name === tf.RUNS);
  // the list: the model first, then the older files as earlier ones; the person's own is the model where there is one
  const sub = d.add({ parent: "EXT", name: tf.analysisName(IMG.name, IMG.sha256), folder: true });
  d.add({ parent: sub.id, name: JANE, body: "{}" });
  d.add({ parent: sub.id, name: "run_count__1.2.json", body: "{}" });
  const files = await tf.files(d.reader, "EXT", IMG), key = await tf.personKey("jane@lab.org");
  const view = (r) => r.map((x) => [x.label, x.group, x.marks]);
  out.model = {
    name: tf.modelFile(IMG), parent: model().parent, firstWrites: d.writes.slice(0, 1), secondWrite: d.writes[1], written: [first.id === model().id, second.id === model().id],
    bob: { wrote: d.writes.slice(w1), id: bobs.id === model().id },
    moved: { wrote: d.writes.slice(w2), by: moved.moved && (await ta.lastBy(moved.moved.doc.history)).by, id: moved.moved?.id === model().id, modified: moved.moved?.modified === model().modified },
    race: { moved: !!race.moved, writes: raced.writes.map(([w, n]) => [w, n]) },
    batch: { made: made.kept, kept: kept.kept, over: over.kept, body: JSON.parse(b.files.find((f) => f.name === tf.modelFile(IMG)).body).count, writes: b.writes,
      old: { kept: [oldKept.kept, oldKept.id === oldModel.id], over: oldOver.kept, writes: o.writes, untouched: oldModel.body === "{}",
        flat: JSON.parse(o.files.find((f) => f.name === tf.modelFile(IMG) && f.parent === "EXT")?.body ?? "null")?.count ?? null } },
    run: { writes: r.writes, ids: [rec1.id === rec2.id, rec1.id !== rec3.id], parents: [...new Set(r.files.filter((f) => !f.folder).map((f) => f.parent))], runs: runsFolder?.id,
      runsIn: runsFolder?.parent, body: JSON.parse(r.files.find((f) => f.id === rec1.id).body).count },
    entry: files.find((f) => f.name === tf.modelFile(IMG))?.model ?? null,
    rows: view(tf.rows({ files, marks: { gt: { file: files.find((f) => f.name === JANE).id } }, key, member: true })),
    outsider: view(tf.rows({ files, marks: {}, key: null, member: false })),
    own: (await tf.own(d.reader, "EXT", IMG, "jane@lab.org"))?.name ?? null,
  };
}

// the layout of one model per image (req/shell/extractions/layout): the image's model in the extractions folder and its runs'
// records in Runs, beside its subfolder of before, still read until the owner migrates it
{
  const d = memoryDrive(), name = tf.analysisName(IMG.name, IMG.sha256), other = { name: "other.tif", sha256: "f".repeat(64) };
  const sub = d.add({ parent: "EXT", name, folder: true }), runs = d.add({ parent: "EXT", name: tf.RUNS, folder: true });
  d.add({ parent: "EXT", name: tf.EARLIER, folder: true });
  const old = d.add({ parent: sub.id, name: tf.MODEL, body: "{}" });
  d.add({ parent: sub.id, name: JANE, body: "{}" });
  d.add({ parent: sub.id, name: "run_count__1.1.json", body: "{}" });
  d.add({ parent: runs.id, name: `${name}.count__1.2.json`, body: "{}" });
  d.add({ parent: runs.id, name: `${tf.analysisName(other.name, other.sha256)}.count__1.2.json`, body: "{}" });
  d.add({ parent: runs.id, name: `${name}.notes.txt`, body: "" });
  const view = (r) => r.map((x) => [x.label, x.group, x.marks]), key = await tf.personKey("jane@lab.org");
  // before the image is migrated: the subfolder's model.json leads, the runs' records follow as earlier files
  d.lists.length = 0; d.asks.length = 0;
  const before = await tf.files(d.reader, "EXT", IMG), beforeCalls = { asked: [...d.asks], listed: [...d.lists] };
  const flat = d.add({ parent: "EXT", name: tf.modelFile(IMG), body: "{}" });
  d.add({ parent: "EXT", name: tf.neededName(other.name, other.sha256), body: "" });
  d.lists.length = 0; d.asks.length = 0;
  const found = await tf.lookup(d.reader, "EXT", IMG), lookupCalls = { asked: [...d.asks], listed: [...d.lists] };
  const after = await tf.files(d.reader, "EXT", IMG, found), afterCalls = { asked: [...d.asks], listed: [...d.lists] };
  d.lists.length = 0; d.asks.length = 0;
  const own = await tf.ownFound(d.reader, found, key), ownCalls = { asked: [...d.asks], listed: [...d.lists] };
  const status = await tf.held(d.reader, "EXT");
  // an image whose only file is its model in the extractions folder
  const lone = memoryDrive(); lone.add({ parent: "EXT", name: tf.modelFile(IMG), body: "{}" });
  out.layout = {
    sub: sub.id, runs: runs.id, old: old.id, flat: flat.id,
    before: { rows: view(tf.rows({ files: before, marks: {}, key, member: true })), model: before.find((f) => f.model)?.id, calls: beforeCalls,
      run: before.find((f) => f.name.startsWith(name + "."))?.run },
    found: { model: found.model?.id, sub: found.sub, runs: found.runs, calls: lookupCalls },
    after: { rows: view(tf.rows({ files: after, marks: { gt: { file: old.id } }, key, member: true })), model: after.filter((f) => f.model).map((f) => f.id), calls: afterCalls },
    own: { id: own?.id, calls: ownCalls },
    held: { image: status.get(name) ?? null, other: status.get(tf.analysisName(other.name, other.sha256)) ?? null, runs: status.get(tf.RUNS) ?? null, earlier: status.get(tf.EARLIER) ?? null },
    lone: { held: (await tf.held(lone.reader, "EXT")).get(name) ?? null, files: ((lone.lists.length = 0), await tf.files(lone.reader, "EXT", IMG)).map((f) => [f.name, !!f.model]), listed: lone.lists },
  };
}

console.log(JSON.stringify(out));
