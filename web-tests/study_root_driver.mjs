// Runs a study's root (web/shared/study_root.js) under Node against an in-memory store, case by case, and prints each
// case's outcome as one JSON object for test_study_root.py to judge.
//   node web-tests/study_root_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sr = await import(path.join(repo, "web", "shared", "study_root.js"));

// an in-memory store: the reader's calls (all, text) and the writer's (folder, create, replace, share), each counted
function memory({ publicly = false } = {}) {
  let n = 0;
  const files = [], calls = [];
  const add = (f) => { const g = { id: "id" + n++, ...f }; files.push(g); return g; };
  const reader = {
    all: async (parent) => { calls.push(["all", parent]); return files.filter((f) => f.parent === parent && !f.trashed).map((f) => ({ id: f.id, name: f.name, folder: !!f.folder })); },
    text: async (id) => { calls.push(["text", id]); return files.find((f) => f.id === id).body; },
  };
  if (publicly) reader.publicly = async (id) => { calls.push(["publicly", id]); return !!files.find((f) => f.id === id)?.shared; };
  const writer = {
    folder: async (parent, name) => { calls.push(["folder", name]); return add({ parent, name, folder: true }).id; },
    create: async (parent, name, blob) => { calls.push(["create", name]); return { id: add({ parent, name, body: await blob.text(), ours: true }).id }; },
    replace: async (id, blob) => { calls.push(["replace", files.find((f) => f.id === id).name]); files.find((f) => f.id === id).body = await blob.text(); return { id }; },
    share: async (id) => { calls.push(["share", files.find((f) => f.id === id).name]); files.find((f) => f.id === id).shared = true; },
    trash: async (id) => { calls.push(["trash", files.find((f) => f.id === id).name]); files.find((f) => f.id === id).trashed = true; },
    ours: async (id) => !!files.find((f) => f.id === id)?.ours,
  };
  return { files, calls, add, reader, writer };
}
const AT = new Date("2026-11-07T10:00:00Z");
const out = {};
const IMAGES = sr.IMAGES ?? "RaunTruth-images.json";
// a case that throws is told as its own failure, not the whole file
const attempt = async (name, run) => { try { await run(); } catch (e) { out[name] = { threw: String(e?.message ?? e) }; } };

// a root with only its data folder: found by name, nothing set up
{
  const m = memory(); m.add({ parent: "ROOT", name: "Data", folder: true });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.bare = { data: !!s.data, extractions: s.extractions, set: s.set, calls: m.calls.length };
}

// set up: the one Analysis folder made, shared to view by link, the study file naming it; read back from the file
{
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  const s = await sr.setup({ reader: m.reader, writer: m.writer, root: "ROOT", by: "dm@acme.example", at: AT });
  const file = m.files.find((f) => f.name === sr.SETTINGS);
  const doc = JSON.parse(file.body);
  const again = await sr.read(m.reader, "ROOT", { fresh: true });
  out.setup = { writes: m.calls.filter(([k]) => k !== "all" && k !== "text"), doc: { ...doc, extractions: !!doc.extractions, data: doc.data === data.id },
    readBack: again.extractions === s.extractions && again.data === data.id && again.set };
  // run again: nothing made twice, the file rewritten
  const before = m.files.filter((f) => f.folder).length;
  m.calls.length = 0;
  await sr.setup({ reader: m.reader, writer: m.writer, root: "ROOT", by: "dm@acme.example", at: AT });
  out.rerun = { folders: m.files.filter((f) => f.folder).length - before, writes: m.calls.filter(([k]) => k !== "all" && k !== "text") };
}

// a folder made by hand, no study file: found by name, any case
{
  const m = memory(); m.add({ parent: "ROOT", name: "data", folder: true });
  const e = m.add({ parent: "ROOT", name: "EXTRACTIONS", folder: true });
  m.add({ parent: "ROOT", name: "GT curated", folder: true });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.byName = { extractions: s.extractions === e.id, set: s.set, old: "curated" in s || "submissions" in s, named: s.extractionsName };
}

// the folder under its name of today, found by it, and before one still named as before
{
  const m = memory();
  m.add({ parent: "ROOT", name: "Extractions", folder: true });
  const a = m.add({ parent: "ROOT", name: "Analysis", folder: true });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.byNewName = { extractions: s.extractions === a.id, named: s.extractionsName };
}

// a study file naming the folder by id wins over the names, so a renamed folder still counts
{
  const m = memory(); m.add({ parent: "ROOT", name: "Data", folder: true });
  const renamed = m.add({ parent: "ROOT", name: "Old GT", folder: true });
  m.add({ parent: "ROOT", name: "Extractions", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, body: JSON.stringify({ format: sr.FORMAT, data: null, extractions: renamed.id }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.byFile = { extractions: s.extractions === renamed.id, set: s.set };
}

// the root's Previews folder (req/shell/drive/previews): found by name, made once when missing, a data folder's file
// named by its id
{
  const m = memory(); m.add({ parent: "ROOT", name: "Data", folder: true });
  const none = (await sr.read(m.reader, "ROOT", { fresh: true })).previews;
  const made = await sr.previewsFolder({ reader: m.reader, writer: m.writer, root: "ROOT" });
  const again = await sr.previewsFolder({ reader: m.reader, writer: m.writer, root: "ROOT" });
  out.previews = { none, made: made === again, folders: m.calls.filter(([k]) => k === "folder"), found: (await sr.read(m.reader, "ROOT", { fresh: true })).previews === made,
    name: sr.previewsName("1AbCdataFolderId") };
}

// read twice within the minute: one listing; fresh reads again
{
  const m = memory(); m.add({ parent: "R2", name: "Data", folder: true });
  await sr.read(m.reader, "R2"); await sr.read(m.reader, "R2");
  const cached = m.calls.length;
  await sr.read(m.reader, "R2", { fresh: true });
  out.cache = { cached, fresh: m.calls.length - cached };
}

// the study's listed folders (req/shell/data/folders): the data folder, else the root, while the study file names none;
// Add and Remove write them into the study file, every other key kept; a study file made by hand is left alone
{
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true }), other = m.add({ parent: "ROOT", name: "Other", folder: true });
  const implicit = (await sr.read(m.reader, "ROOT", { fresh: true })).folders;
  const bare = memory();
  const rootOnly = (await sr.read(bare.reader, "BARE", { fresh: true })).folders;
  await sr.setup({ reader: m.reader, writer: m.writer, root: "ROOT", by: "dm@acme.example", at: AT });
  m.calls.length = 0;
  const s = await sr.setFolders({ reader: m.reader, writer: m.writer, root: "ROOT", folders: [data.id, other.id] });
  const doc = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body);
  await sr.setup({ reader: m.reader, writer: m.writer, root: "ROOT", by: "sm@acme.example", at: AT });
  const kept = (await sr.read(m.reader, "ROOT", { fresh: true })).folders;
  const fresh = memory(); const d2 = fresh.add({ parent: "R3", name: "Data", folder: true });
  await sr.setFolders({ reader: fresh.reader, writer: fresh.writer, root: "R3", folders: [d2.id] });
  const made = JSON.parse(fresh.files.find((f) => f.name === sr.SETTINGS).body);
  const hand = memory(); hand.add({ parent: "R4", name: sr.SETTINGS, body: JSON.stringify({ format: sr.FORMAT, data: null }) });
  let refused = null;
  try { await sr.setFolders({ reader: hand.reader, writer: hand.writer, root: "R4", folders: ["x"] }); } catch (e) { refused = /not made by this page/.test(e.message); }
  out.folders = { implicit: implicit.length === 1 && implicit[0] === data.id, rootOnly: rootOnly.length === 1 && rootOnly[0] === "BARE",
    writes: m.calls.filter(([k]) => k !== "all" && k !== "text").slice(0, 1), listed: s.folders.length === 2 && s.folders[1] === other.id,
    keysKept: !!doc.extractions && doc.set_by === "dm@acme.example", afterSetup: kept.length === 2,
    made: { format: made.format, folders: made.folders.length }, refused, handWrites: hand.calls.filter(([k]) => k !== "all" && k !== "text").length };
}

// the study index (req/shell/data/index) in the one study file: written when it differs from the one there, not when it is
// the same, and a study file made by hand left alone
{
  const m = memory();
  const index = { folders: [{ id: "F", name: "Data" }], images: [{ id: "I1", name: "a.png", folder: "F", path: ["Data"], size: 3, sha: "ab", modified: "2026-11-01T00:00:00Z" }] };
  const first = await sr.writeIndex({ reader: m.reader, writer: m.writer, root: "ROOT", index, by: "dm@acme.example", at: AT });
  const doc = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body);
  const same = await sr.writeIndex({ reader: m.reader, writer: m.writer, root: "ROOT", index, by: "other@acme.example", at: new Date("2026-11-08T10:00:00Z") });
  const more = { ...index, images: [...index.images, { id: "I2", name: "b.png", folder: "F", path: ["Data"], size: 4, sha: "cd", modified: null }] };
  const changed = await sr.writeIndex({ reader: m.reader, writer: m.writer, root: "ROOT", index: more, by: "dm@acme.example", at: AT });
  const read = await sr.readIndex(m.reader, "ROOT");
  const hand = memory(); hand.add({ parent: "R5", name: sr.SETTINGS, body: "{}" });
  const handOut = await sr.writeIndex({ reader: hand.reader, writer: hand.writer, root: "R5", index, by: "dm@acme.example", at: AT });
  const none = await sr.readIndex(memory().reader, "R6");
  const images = JSON.parse(m.files.find((f) => f.name === IMAGES)?.body ?? "{}");
  out.index = { first, same, changed, format: doc.format, by: images.built_by, at: images.built_at, images: read.images.length,
    files: m.files.map((f) => f.name),
    writes: m.calls.filter(([k]) => k === "create" || k === "replace"), hand: handOut, handWrites: hand.calls.filter(([k]) => k === "create" || k === "replace").length, none };
}

// the tags in the study file (req/shell/data/tags): read as empty while there are none, written with the index in one write, a
// study file made by hand left alone; the study file's grouping and hiding set beside its other keys (req/shell/data/hidden)
{
  const m = memory();
  const none = await sr.readTags(m.reader, "ROOT");
  const doc = { images: { I1: { tags: ["group:sick"], description: "First" } }, folders: { F: { tags: ["dim"] } } };
  const index = { folders: [{ id: "F", name: "Data" }], images: [{ id: "I1", name: "a.png", folder: "F", path: ["Data"], size: 3, sha: "ab", modified: null }] };
  await sr.writeTags({ reader: m.reader, writer: m.writer, root: "ROOT", doc });
  m.calls.length = 0;
  const both = await sr.writeStudyData({ reader: m.reader, writer: m.writer, root: "ROOT", tags: { ...doc, images: {} }, index, by: "dm@acme.example", at: AT });
  const oneWrite = m.calls.filter(([k]) => k === "create" || k === "replace");
  const back = await sr.readTags(m.reader, "ROOT");
  const readIndex = await sr.readIndex(m.reader, "ROOT");
  const hand = memory(); hand.add({ parent: "R7", name: sr.SETTINGS, body: "{}" });
  let refused = null;
  try { await sr.writeTags({ reader: hand.reader, writer: hand.writer, root: "R7", doc }); } catch (e) { refused = /not made by this page/.test(e.message); }
  const st = memory(); const d = st.add({ parent: "R8", name: "Data", folder: true });
  await sr.setFolders({ reader: st.reader, writer: st.writer, root: "R8", folders: [d.id] });
  const after = await sr.setStudy({ reader: st.reader, writer: st.writer, root: "R8", changes: { group: "group", hide: ["damaged-slide"] } });
  const file = JSON.parse(st.files.find((f) => f.name === sr.SETTINGS).body);
  out.tags = { none: { images: Object.keys(none.images).length, folders: Object.keys(none.folders).length },
    both, oneWrite, back: { images: Object.keys(back.images).length, folder: back.folders.F.tags }, indexImages: readIndex.images.length,
    files: m.files.map((f) => f.name),
    refused, handWrites: hand.calls.filter(([k]) => k === "create" || k === "replace").length,
    study: { group: file.group, hide: file.hide, folders: file.folders.length, readGroup: after.group, readHide: after.hide } };
}

// one study file (shell/study/one-file): a root holding only it gives the folders, index, tags, marks and stage
{
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id], stage: "Review", group: "group", hide: ["x"],
    index: { built_by: "dm@acme.example", built_at: AT.toISOString(), folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"] }] },
    tags: { images: { I1: { tags: ["group:sick"] } }, folders: {} }, marks: { I1: { locked: { file: "E1", by: "owner@lab.example" } } } }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  const ix = await sr.readIndex(m.reader, "ROOT"), tg = await sr.readTags(m.reader, "ROOT");
  out.oneFile = { stage: s.stage, folders: s.folders.length, index: ix.images.length, group: ix.group, hide: ix.hide, tags: tg.images.I1.tags, marks: s.marks.I1.locked.file, calls: m.calls.filter(([k]) => k === "text").length };
}

// a root still holding the three files of before is read once and written back as one file by the next manager save, the
// old two trashed only where the page made them
{
  const make = (oursOld) => {
    const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
    m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/1", data: data.id, group: "group" }) });
    m.add({ parent: "ROOT", name: "rauntruth-index.json", ours: oursOld, body: JSON.stringify({ format: "rauntruth-index/1", built_by: "dm@acme.example", built_at: AT.toISOString(),
      folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"] }] }) });
    m.add({ parent: "ROOT", name: "rauntruth-tags.json", ours: oursOld, body: JSON.stringify({ format: "rauntruth-tags/1", images: { I1: { tags: ["group:sick"] } }, folders: {} }) });
    return m;
  };
  const m = make(true);
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  const before = { index: (await sr.readIndex(m.reader, "ROOT")).images.length, tags: Object.keys((await sr.readTags(m.reader, "ROOT")).images), old: !!s.old.index && !!s.old.tags };
  m.calls.length = 0;
  await sr.setStudy({ reader: m.reader, writer: m.writer, root: "ROOT", changes: { stage: "Develop" } });
  const doc = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body);
  const after = await sr.read(m.reader, "ROOT", { fresh: true });
  const hand = make(false);
  await sr.setStudy({ reader: hand.reader, writer: hand.writer, root: "ROOT", changes: { stage: "Develop" } });
  const held = JSON.parse(m.files.find((f) => f.name === IMAGES)?.body ?? "{}");
  out.migration = { before, writes: m.calls.filter(([k]) => ["create", "replace", "trash"].includes(k)),
    one: { format: doc.format, inline: ["index", "tags"].filter((k) => k in doc), index: (held.images?.length ?? 0), tags: Object.keys((held.tags?.images ?? {})), stage: doc.stage, group: doc.group },
    after: { old: after.old, index: after.index.images.length, tags: Object.keys(after.tags.images) },
    hand: { trashes: hand.calls.filter(([k]) => k === "trash").length, files: hand.files.filter((f) => !f.trashed).map((f) => f.name).sort() } };
}

// the settings file's own keys (req/shell/study/settings), each null where the file holds none; a fallback given to read
// is returned, causes no write, and is folded into the next ordinary write of the file, once
await attempt("keys", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", data: data.id, folders: [data.id], group: "group",
    title: "A study", article: "https://example.org/a", channels: [{ name: "DAPI" }], truth: { areas: 3 }, measures: { count: "Cells" } }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  const bare = memory(); bare.add({ parent: "R", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3" }) });
  const b = await sr.read(bare.reader, "R", { fresh: true });
  out.keys = { held: { title: s.title, description: s.description, article: s.article, channels: s.channels, truth: s.truth, measures: s.measures },
    absent: { title: b.title, description: b.description, article: b.article, channels: b.channels, truth: b.truth, measures: b.measures } };

  const f = memory(); const d = f.add({ parent: "F", name: "Data", folder: true });
  f.add({ parent: "F", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", data: d.id, folders: [d.id], stage: "Develop" }) });
  const got = await sr.read(f.reader, "F", { fresh: true, fallback: { title: "T", truth: { ring: "#0f0" } } });
  const readWrites = f.calls.filter(([k]) => ["create", "replace", "trash"].includes(k)).length;
  await sr.setStudy({ reader: f.reader, writer: f.writer, root: "F", changes: { group: "g" } });
  const first = f.files.find((x) => x.name === sr.SETTINGS).body;
  await sr.setStudy({ reader: f.reader, writer: f.writer, root: "F", changes: { group: "g" } });
  const second = f.files.find((x) => x.name === sr.SETTINGS).body;
  const doc = JSON.parse(first);
  out.fallback = { value: { title: got.title, ring: got.truth.ring, areas: got.truth.areas }, readWrites,
    doc: { title: doc.title, ring: doc.truth?.ring, group: doc.group, stage: doc.stage, folders: doc.folders.length }, again: first === second };
});

// two files (req/shell/study/one-file): the settings file with no index or tags in it, naming the index file, which holds the images
await attempt("twoFiles", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  const index = { folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"], size: 3, sha: "ab", modified: null }] };
  await sr.writeStudyData({ reader: m.reader, writer: m.writer, root: "ROOT", index, tags: { images: { I1: { tags: ["group:sick"] } }, folders: {} }, by: "dm@acme.example", at: AT });
  const settings = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body), file = m.files.find((f) => f.name === IMAGES);
  const held = JSON.parse(file.body);
  out.twoFiles = { settings: { format: settings.format, named: settings.index_file === file.id, inline: ["index", "tags"].filter((k) => k in settings) },
    images: { format: held.format, count: (held.images?.length ?? 0), tags: held.tags.images.I1.tags } };
  m.calls.length = 0;
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.splitRead = { index: s.index.images.length, folders: s.index.folders.length, tags: s.tags.images.I1.tags, marks: s.marks, group: s.group, hide: s.hide, spacing: s.spacing, stage: s.stage,
    texts: m.calls.filter(([k]) => k === "text").length };
});

// a study file of the format before, holding its index and tags inside, is read as it was and split on the next write
await attempt("formerFormat", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/2", data: data.id, folders: [data.id], stage: "Review",
    index: { built_by: "dm@acme.example", built_at: AT.toISOString(), folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"] }] },
    tags: { images: { I1: { tags: ["group:sick"] } }, folders: {} } }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  const before = { index: s.index.images.length, tags: Object.keys(s.tags.images), stage: s.stage };
  m.calls.length = 0;
  await sr.setStudy({ reader: m.reader, writer: m.writer, root: "ROOT", changes: { group: "g" } });
  const doc = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body), held = JSON.parse(m.files.find((f) => f.name === IMAGES)?.body ?? "{}");
  out.formerFormat = { before, writes: m.calls.filter(([k]) => ["create", "replace", "trash"].includes(k)),
    settings: { format: doc.format, inline: ["index", "tags"].filter((k) => k in doc), stage: doc.stage, group: doc.group, named: doc.index_file === m.files.find((f) => f.name === IMAGES).id },
    images: { count: (held.images?.length ?? 0), tags: Object.keys((held.tags?.images ?? {})) } };
});

// the images' numbers: given once by the image's id in the store, never reused, kept through a rename and a move
await attempt("numbers", async () => {
  const m = memory();
  const image = (id, name, folder = "F") => ({ id, name, folder, path: ["Data"], size: 1, sha: id, modified: null });
  const write = (images) => sr.writeStudyData({ reader: m.reader, writer: m.writer, root: "ROOT", index: { folders: [{ id: "F", name: "Data" }, { id: "G", name: "More" }], images }, by: "dm@acme.example", at: AT });
  const numbers = async () => Object.fromEntries((await sr.readIndex(m.reader, "ROOT")).images.map((i) => [i.id, i.n]));
  await write([image("I1", "a.png"), image("I2", "b.png"), image("I3", "c.png")]);
  const first = await numbers();
  await write([image("I1", "a.png"), image("I2", "b.png"), image("I4", "d.png")]);
  const added = await numbers();
  await write([image("I1", "renamed.png", "G"), image("I2", "b.png"), image("I4", "d.png")]);
  const moved = await numbers();
  const next = JSON.parse(m.files.find((f) => f.name === IMAGES)?.body ?? "{}").next;
  const same = await write([image("I1", "renamed.png", "G"), image("I2", "b.png"), image("I4", "d.png")]);
  out.numbers = { first, added, moved, next, same };
});

// no double hop (req/shell/study/reads), against the Drive fake with every answer held and released by hand
await attempt("reads", async () => {
  const { driveUnderNode } = await import(path.join(repo, "web-tests", "fakes", "google_drive_under_node.mjs"));
  const { foldersOn } = await import(path.join(repo, "web-tests", "world.mjs"));
  const { drive } = driveUnderNode({ apiKey: "stand-in-key" });
  const { remote } = await import(path.join(repo, "web", "shared", "drive.js"));
  const folders = foldersOn(drive), root = folders.studyFolder("teststudy");
  const one = root.folder("One").public(), two = root.folder("Two").public();
  const put = (f, name, text) => f.holds({ name, bytes: Buffer.from(text) }).id;
  const pre1 = put(one, "RaunTruth-previews.tiff", "tiff1"), pre2 = put(two, "RaunTruth-previews.tiff", "tiff2");
  const sum1 = put(one, "RaunTruth-models.json", "{}"), sum2 = put(two, "RaunTruth-models.json", "{}");
  root.indexes([{ id: "I1", name: "a.png", folder: one.id, path: ["One"], size: 1, sha: "x", modified: null }]);
  root.saysStudy({ folders: [one.id, two.id] }).namesPreviews(one, pre1).namesPreviews(two, pre2).namesSummary(one, sum1).namesSummary(two, sum2);
  const place = sr.studyPlace(remote, () => ({ root: `https://drive.google.com/drive/folders/${root.id}` }));
  const gate = [];
  drive.hold = (call) => new Promise((ok) => gate.push({ call, ok }));
  const turns = async (n, ready = () => false) => { for (let i = 0; i < n && !ready(); i++) await new Promise((r) => setImmediate(r)); };
  const until = (ready) => turns(100000, ready);
  const reading = place.settings({ fresh: true, previews: true, summaries: true });
  await until(() => gate.length >= 1);
  gate.splice(0).forEach((g) => g.ok());
  await until(() => gate.length >= 1);
  await turns(200);
  const alone = gate.length;
  gate.splice(0).forEach((g) => g.ok());
  await until(() => gate.length >= 5);
  await turns(200);
  const together = gate.map((g) => g.call);
  gate.splice(0).forEach((g) => g.ok());
  const s = await reading;
  const began = together.map((c) => c.began), answered = together.map((c) => c.answered);
  out.reads = { alone, together: together.length,
    inFlightTogether: began.every((b) => typeof b === "string") && answered.every((a) => typeof a === "string") && began.every((b) => answered.every((a) => b < a)),
    index: s.index?.images.length, previews: Object.keys(s.previewData || {}).length, summaries: Object.keys(s.summaryData || {}).length };
});

// roles (req/shell/data/roles): a tagger writes every listed folder; there is no Analysis folder to ask about
await attempt("roles", async () => {
  let made = 0;
  const make = (writable, signedIn = true) => {
    const ROOT = "ROLES" + ++made;
    const m = memory(); const a = m.add({ parent: ROOT, name: "One", folder: true }), b = m.add({ parent: ROOT, name: "Two", folder: true });
    m.add({ parent: ROOT, name: "Analysis", folder: true });
    m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", folders: [a.id, b.id] }) });
    const asked = [];
    const remote = { study: () => ({ root: ROOT }), all: (id) => m.reader.all(id), named: async () => [], signedIn: () => signedIn, indexed() {},
      file: async (id) => ({ bytes: new TextEncoder().encode(await m.reader.text(id)) }),
      canWrite: async (ids) => { asked.push(...ids); return ids.map((id) => writable({ root: ROOT, one: a.id, two: b.id }).includes(id)); } };
    return { place: sr.studyPlace(remote, () => ({ root: "x" })), asked, root: ROOT, ids: { one: a.id, two: b.id } };
  };
  const both = make((x) => [x.one, x.two]), oneOnly = make((x) => [x.root, x.one]), signedOut = make((x) => [x.one, x.two], false);
  const roles = [await both.place.roles(), await oneOnly.place.roles(), await signedOut.place.roles()];
  out.roles = { roles, askedOnlyListed: both.asked.every((id) => [both.root, both.ids.one, both.ids.two].includes(id)), signedOutAsked: signedOut.asked.length };
});

// the index file is shared by link as it is made, as the settings file is shared for readers with no sign-in (req/shell/study/one-file), and
// one the page finds unshared is shared by the next ordinary write; one already shared is left alone
await attempt("indexShared", async () => {
  const writes = (m) => m.calls.filter(([k]) => ["create", "replace", "share"].includes(k));
  const made = memory({ publicly: true }); const data = made.add({ parent: "ROOT", name: "Data", folder: true });
  const index = { folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"], size: 3, sha: "ab", modified: null }] };
  await sr.writeStudyData({ reader: made.reader, writer: made.writer, root: "ROOT", index, tags: { images: {}, folders: {} }, by: "dm@acme.example", at: AT });
  const created = writes(made);
  made.calls.length = 0;
  await sr.setStudy({ reader: made.reader, writer: made.writer, root: "ROOT", changes: { group: "g" } });
  const again = writes(made), askedAgain = made.calls.filter(([k]) => k === "publicly").length;
  const old = memory({ publicly: true }); old.add({ parent: "ROOT2", name: "Data", folder: true });
  const file = old.add({ parent: "ROOT2", name: IMAGES, ours: true, body: JSON.stringify({ format: "rauntruth-images/1", tags: { images: {}, folders: {} } }) });
  old.add({ parent: "ROOT2", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, index_file: file.id }) });
  await sr.setStudy({ reader: old.reader, writer: old.writer, root: "ROOT2", changes: { group: "g" } });
  const mended = writes(old), askedOnce = old.calls.filter(([k]) => k === "publicly").length;
  old.calls.length = 0;
  await sr.setStudy({ reader: old.reader, writer: old.writer, root: "ROOT2", changes: { group: "h" } });
  out.indexShared = { created, again, mended, mendedOnce: writes(old), asked: [askedAgain, askedOnce, old.calls.filter(([k]) => k === "publicly").length] };
});

// the last tag taken off in a root with no index: the index file holds none after
await attempt("tagsCleared", async () => {
  const m = memory();
  await sr.writeTags({ reader: m.reader, writer: m.writer, root: "ROOT", doc: { images: { I1: { tags: ["x"] } }, folders: {} } });
  const set = (await sr.read(m.reader, "ROOT", { fresh: true })).tags.images;
  await sr.writeTags({ reader: m.reader, writer: m.writer, root: "ROOT", doc: { images: {}, folders: {} } });
  out.tagsCleared = { set, cleared: (await sr.read(m.reader, "ROOT", { fresh: true })).tags.images };
});

// the roles asked of Drive itself (req/shell/data/roles): the root and every listed folder in one batched request
await attempt("rolesAsked", async () => {
  const { driveUnderNode } = await import(path.join(repo, "web-tests", "fakes", "google_drive_under_node.mjs"));
  const { foldersOn } = await import(path.join(repo, "web-tests", "world.mjs"));
  const { drive, signIn: google } = driveUnderNode({ apiKey: "stand-in-key" });
  const { remote } = await import(path.join(repo, "web", "shared", "drive.js"));
  const folders = foldersOn(drive), who = google.signedIn({ email: "tagger@acme.example" });
  remote.use({ signedIn: () => true, forRead: async () => who.token, refused() {} });
  const asked = async (writable) => {
    const root = folders.folder("Roles root").public().viewableOnly(), listed = ["One", "Two", "Three"].map((name) => root.folder(name).public());
    root.saysStudy({ folders: listed.map((f) => f.id) });
    listed.forEach((f, k) => (writable.includes(k) ? f.writableBy(who.user) : f.viewableOnly()));
    const place = sr.studyPlace(remote, () => ({ root: `https://drive.google.com/drive/folders/${root.id}` }));
    await place.settings();
    const from = drive.calls.length, roles = await place.roles(), calls = drive.calls.slice(from);
    return { roles, requests: calls.filter((c) => !c.batched).map((c) => c.kind), parts: calls.filter((c) => c.batched).length };
  };
  try { out.rolesAsked = { all: await asked([0, 1, 2]), some: await asked([0, 2]) }; } finally { remote.use(null); }
});

// where a data folder's previews file is: named by the settings file, no listing; named by the next write where only a listing shows it;
// nowhere else: the Previews folder of before is never listed
await attempt("previewsPlace", async () => {
  const m = memory(); const a = m.add({ parent: "PREV", name: "One", folder: true }), b = m.add({ parent: "PREV", name: "Two", folder: true });
  const old = m.add({ parent: "PREV", name: "Previews", folder: true }); m.add({ parent: old.id, name: a.id + ".tiff", body: "old" });
  const file = m.add({ parent: "PREV", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", folders: [a.id, b.id], previews: { [a.id]: "P1" }, preview_shas: { P1: "aa" } }) });
  const remote = { study: () => ({ root: "PREV" }), all: (id) => m.reader.all(id), named: async () => [], signedIn: () => true, indexed() {},
    file: async (id) => ({ bytes: new TextEncoder().encode(await m.reader.text(id)) }), canWrite: async (ids) => ids.map(() => true) };
  const place = sr.studyPlace(remote, () => ({ root: "x" }));
  await place.settings();
  const mark = m.calls.length;
  const named = await place.previewsOf(a.id);
  const quiet = m.calls.length === mark;
  const none = await place.previewsOf(b.id);
  const kept = m.add({ parent: "PREV", name: "Three", folder: true });
  m.add({ parent: old.id, name: kept.id + ".tiff", body: "old" });
  const before = await place.previewsOf(kept.id, { fresh: true });
  const listed = await place.previewsOf(b.id, { listed: [{ id: "P2", name: "RAUNTRUTH-previews.tiff", folder: false, sha: "bb" }] });
  const previewsFolderListed = m.calls.some(([k, id]) => k === "all" && id === old.id);
  place.nameSummary(a.id, "S1");
  m.calls.length = 0;
  await sr.setStudy({ reader: m.reader, writer: m.writer, root: "PREV", changes: { group: "g" } });
  const doc = JSON.parse(file.body);
  out.previewsPlace = { named: named?.id ?? null, none, quiet, before, listed: listed?.id ?? null, previewsFolderListed,
    written: { previews: doc.previews[a.id], summaries: doc.summaries?.[a.id], other: doc.previews[b.id], group: doc.group },
    shas: { named: named?.sha ?? null, written: doc.preview_shas ?? null } };
});

console.log(JSON.stringify(out));
