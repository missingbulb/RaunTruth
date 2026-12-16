// Runs the study's models (web/models/truth_folders.js) under Node against an in-memory Drive, case by case, and
// prints each case's outcome as one JSON object for test_truth_folders.py to judge.
//   node web-tests/truth_folders_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { studyDir } from "./repo_file.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tf = await import(path.join(repo, "web", "models", "truth_folders.js"));
const { answering } = await import("./answers.mjs");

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
  const writer = answering({
    folder: async (parent, name) => { writes.push(["folder", name]); return add({ parent, name, folder: true }).id; },
    create: async (parent, name, blob) => { writes.push(["create", name]); return { id: add({ parent, name, body: await blob.text() }).id }; },
    replace: async (id, blob, opts) => {
      const f = files.find((g) => g.id === id);
      writes.push(["replace", f.name, !!opts?.keepForever]); f.body = await blob.text(); f.modified = new Date(clock += 1000).toISOString(); return { id };
    },
  });
  return { files, reader, writer, writes, add, lists, asks };
}

const out = {};
const IMG = { name: "slide3_s2.tif", sha256: "a1b2c3d4" + "0".repeat(56) };

out.names = { sub: tf.analysisName(IMG.name, IMG.sha256), model: tf.modelFile(IMG) };
out.marksOf = [tf.marksOf({ abc: { locked: { file: "B" } } }, "abc"), tf.marksOf({}, "abc"), tf.marksOf(null, "abc")];

// one model per image, beside it (req/shell/extractions/model, req/shell/extractions/layout) and a save that never replaces newer work
// (req/shell/extractions/save-safe)
{
  const ta = await import(path.join(repo, "web", "models", "truth_actions.js")), mf = await import(path.join(repo, "web", "models", "model_file.js")), fx = await import(path.join(studyDir(repo, "teststudy"), "web", "model", "gt_actions.js"));
  let t = Date.parse("2026-11-29T10:00:00.000Z"), who = "jane@lab.org";
  const log = ta.actionLog(fx, { now: () => new Date(t += 1000).toISOString(), author: () => who });
  log.open({ name: IMG.name }, "teststudy"); log.ran({ algorithm: { key: "count" }, output: { threshold: 5, count: 1, spots: [[1, 1]] } });
  const docOf = async () => ({ ...fx.document(log.model), history: await ta.writeHistory(log.actions) });
  const d = memoryDrive(), reads = [], text = d.reader.text, here = [IMG.name, "other.tif"];
  d.reader.text = async (id) => (reads.push(id), text(id));
  // a root that also holds the Analysis folder of before, its Runs and Earlier, none of which is ever asked about
  const analysis = d.add({ parent: "ROOT", name: "Analysis", folder: true });
  d.add({ parent: analysis.id, name: tf.analysisName(IMG.name, IMG.sha256) + ".json", body: "{}" });
  d.add({ parent: analysis.id, name: "Runs", folder: true }); d.add({ parent: analysis.id, name: "Earlier", folder: true });
  const put = (doc, known) => tf.saveModel({ reader: d.reader, writer: d.writer, folder: "D", image: IMG, names: here, doc, known });
  const first = await put(await docOf(), null);
  const model = () => d.files.find((f) => f.name === tf.modelFile(IMG));
  // the same session goes on, and is saved again over what it saved
  log.act({ type: "check", on: true });
  const second = await put(await docOf(), first.key);
  const w1 = d.writes.length;
  // another person saves over it, from what they loaded
  who = "bob@lab.org";
  const theirs = ta.actionLog(fx, { now: () => new Date(t += 1000).toISOString(), author: () => who });
  theirs.load(await ta.readHistory(mf.parseModel(model().body).history)); theirs.act({ type: "add-mark", mark: "m2", to: [3, 3] });
  const bobs = await put({ ...fx.document(theirs.model), history: await ta.writeHistory(theirs.actions) }, null);
  // jane, still on what she saved, saves again: Drive moved ahead, so nothing is written
  who = "jane@lab.org"; log.act({ type: "check", on: false });
  const w2 = d.writes.length, moved = await put(await docOf(), second.key);
  const touched = { asked: [...new Set(d.asks)], listed: [...new Set(d.lists)] };
  // a write landing between the read and the write is seen by the second read
  const raced = memoryDrive(); let asked = 0;
  const named = raced.reader.named;
  raced.reader.named = async (p, names) => {
    if (++asked === 2) await raced.writer.create(p, tf.modelFile(IMG), new Blob([await mf.modelText({ history: await ta.writeHistory(theirs.actions) })])).orThrow();
    return named(p, names);
  };
  const race = await tf.saveModel({ reader: raced.reader, writer: raced.writer, folder: "D", image: IMG, names: here, doc: await docOf(), known: null });
  // a batch run's model: written where there is none, left alone where there is one, unless the owner overrides it
  const b = memoryDrive(), runDoc = (n) => ({ count: n, history: { lines: [], snapshots: {} } });
  const putRun = (n, over) => tf.putModel({ reader: b.reader, writer: b.writer, folder: "D", image: IMG, names: here, doc: runDoc(n), over });
  const made = await putRun(1, false), kept = await putRun(2, false), over = await putRun(3, true);
  // a name that repeats in its folder (req/shell/extractions/unique-names): nothing is written, by a save or a run, until the names differ
  const r = memoryDrive(), twins = [IMG.name, "slide3_s2.png"], tidy = [IMG.name, "slide3_s3.png"];
  const refused = [await tf.saveModel({ reader: r.reader, writer: r.writer, folder: "D", image: IMG, names: twins, doc: await docOf(), known: null }),
    await tf.putModel({ reader: r.reader, writer: r.writer, folder: "D", image: IMG, names: twins, doc: runDoc(1) })];
  const refusedWrites = [...r.writes], refusedAsked = [...r.asks];
  const renamed = await tf.saveModel({ reader: r.reader, writer: r.writer, folder: "D", image: IMG, names: tidy, doc: await docOf(), known: null });
  out.model = {
    name: tf.modelFile(IMG), parent: model().parent, firstWrites: d.writes.slice(0, 1), secondWrite: d.writes[1], written: [first.id === model().id, second.id === model().id],
    bob: { wrote: d.writes.slice(w1), id: bobs.id === model().id },
    moved: { wrote: d.writes.slice(w2), by: moved.moved && (await ta.lastBy(moved.moved.doc.history)).by, id: moved.moved?.id === model().id, modified: moved.moved?.modified === model().modified },
    race: { moved: !!race.moved, writes: raced.writes.map(([w, n]) => [w, n]) },
    batch: { made: made.kept, kept: kept.kept, over: over.kept, body: mf.parseModel(b.files.find((f) => f.name === tf.modelFile(IMG)).body).count, writes: b.writes },
    writes: d.writes.map(([w]) => w), touched,
    repeated: { refused, writes: refusedWrites, asked: refusedAsked, renamed: { written: !!renamed.id, writes: r.writes.map(([w, n]) => [w, n]) } },
  };
}

// one request finds the image's model, in its own folder (req/shell/extractions/model, req/shell/extractions/list)
{
  const d = memoryDrive(), other = { name: "other.tif", sha256: "f".repeat(64) };
  const analysis = d.add({ parent: "ROOT", name: "Analysis", folder: true });
  d.add({ parent: analysis.id, name: tf.analysisName(IMG.name, IMG.sha256) + ".json", body: "{}" });
  const none = await tf.lookup(d.reader, "D", IMG), noneCalls = { asked: [...d.asks], listed: [...d.lists] };
  const flat = d.add({ parent: "D", name: tf.modelFile(IMG), body: "{}" });
  d.add({ parent: "D", name: tf.modelFile(other), body: "{}" });
  d.asks.length = 0; d.lists.length = 0;
  const found = await tf.lookup(d.reader, "D", IMG), calls = { asked: [...d.asks], listed: [...d.lists] };
  out.layout = { none: none.model, noneCalls, flat: flat.id, found: found.model?.id, calls, otherFolder: (await tf.lookup(d.reader, "E", IMG)).model };
}

console.log(JSON.stringify(out));
