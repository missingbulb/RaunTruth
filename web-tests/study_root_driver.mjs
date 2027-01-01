// Runs a study's root (web/storage/study_root.js) under Node against an in-memory store, case by case, and prints each
// case's outcome as one JSON object for test_study_root.py to judge.
//   node web-tests/study_root_driver.mjs
// How it works: most cases run against an in-memory store made here. Two (reads, rolesAsked) run the page's Drive
// code against the Drive fake under Node (fakes/google_drive_under_node.mjs), which takes Node's fetch and the
// deploy's key; the Drive modules are imported inside those cases, after it, as they read the key when they load.
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = await import(path.join(repo, "web", "storage", "study_root.js"));
// the cases here judge what a read or a save does: each answers its value, or throws what refused it; the two saves that
// answered "not ours" before outcomes still do, so their cases read as they did
const WRITTEN = new Set(["writeIndex", "writeStudyData"]);
/** @param {string} name @returns {(a: any) => any} */
const valueOf = (name) => (a) => { const o = a.peek(); return WRITTEN.has(name) && o.kind === "denied" && o.why === "not-ours" ? "not ours" : a.orThrow(); };
const sr = Object.fromEntries(Object.entries(root).map(([k, v]) => [k, typeof v === "function" ? (/** @type {any[]} */ ...a) => { const r = v(...a); return typeof r?.answer === "function" ? r.answer().then(valueOf(k)) : r; } : v]));
const { refuse, reapply, override } = await import(path.join(repo, "web", "formats", "save_policy.js"));
// what the cases' saves do with a file edited elsewhere, where that is not what the case is about
const OVER = override("the case sets the key itself"), MERGE = reapply("the case changes one thing");
const { answering } = await import("./answers.mjs");
const { Answer } = await import(path.join(repo, "web", "storage", "outcomes.js"));

// an in-memory store: the reader's calls (all, text) and the writer's (folder, create, replace, share), each counted
function memory({ publicly = false } = {}) {
  let n = 0;
  const files = [], calls = [];
  const add = (f) => { const g = { id: "id" + n++, ...f }; files.push(g); return g; };
  const reader = {
    all: async (parent) => { calls.push(["all", parent]); return files.filter((f) => f.parent === parent && !f.trashed).map((f) => ({ id: f.id, name: f.name, folder: !!f.folder })); },
    text: async (id) => {
      calls.push(["text", id]);
      const f = files.find((g) => g.id === id);
      if (!f) new Answer({ kind: "missing", message: "File not found", error: new Error("File not found") }).orThrow();
      if (f.failing) throw new Error("Drive is down");
      return f.body;
    },
    exists: async (id) => { calls.push(["exists", id]); return files.some((f) => f.id === id && !f.trashed); },
  };
  if (publicly) reader.publicly = async (id) => { calls.push(["publicly", id]); return !!files.find((f) => f.id === id)?.shared; };
  const writer = answering({
    folder: async (parent, name) => { calls.push(["folder", name]); return add({ parent, name, folder: true }).id; },
    create: async (parent, name, blob) => { calls.push(["create", name]); return { id: add({ parent, name, body: await blob.text(), ours: true }).id }; },
    replace: async (id, blob) => {
      const f = files.find((g) => g.id === id);
      calls.push(["replace", f?.name ?? id]);
      if (!f) throw Object.assign(new Error("File not found"), { status: 404 });
      f.body = await blob.text();
      return { id };
    },
    share: async (id) => { calls.push(["share", files.find((f) => f.id === id).name]); files.find((f) => f.id === id).shared = true; },
    trash: async (id) => { calls.push(["trash", files.find((f) => f.id === id).name]); files.find((f) => f.id === id).trashed = true; },
    ours: async (id) => !!files.find((f) => f.id === id)?.ours,
  });
  return { files, calls, add, reader, writer };
}
const AT = new Date("2026-11-07T10:00:00Z");
const out = {};
const IMAGES = sr.IMAGES ?? "RaunTruth-images.json";
// a case that throws is told as its own failure, not the whole file
const attempt = async (name, run) => { try { await run(); } catch (e) { out[name] = { threw: String(e?.message ?? e) }; } };

// a root with only its data folder: found by name, nothing set up; the answer has no Extractions or Analysis folder in it
{
  const m = memory(); m.add({ parent: "ROOT", name: "Data", folder: true });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.bare = { data: !!s.data, keys: ["extractions", "extractionsName", "set"].filter((k) => k in s), calls: m.calls.length };
}

// a root holding folders named Analysis and Extractions, and a study file that says one: none is read, listed or downloaded
{
  const m = memory(); m.add({ parent: "ROOT", name: "data", folder: true });
  const a = m.add({ parent: "ROOT", name: "Analysis", folder: true });
  const e = m.add({ parent: "ROOT", name: "EXTRACTIONS", folder: true });
  m.add({ parent: "ROOT", name: "GT curated", folder: true });
  m.add({ parent: a.id, name: "x_model.json", body: "{}" });
  m.add({ parent: "ROOT", name: sr.SETTINGS, body: JSON.stringify({ format: sr.FORMAT, data: null, extractions: e.id }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  const f = await sr.readFolders(m.reader, "ROOT", { fresh: true });
  out.byName = { keys: ["extractions", "extractionsName", "set", "curated", "submissions"].filter((k) => k in s), folderKeys: Object.keys(f).sort(),
    touched: m.calls.filter(([k, id]) => id === a.id || id === e.id).length };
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
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, extractions: "EXTRACTIONS01", set_by: "dm@acme.example" }) });
  m.calls.length = 0;
  const s = await sr.setFolders({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", add: [data.id, other.id] });
  const doc = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body);
  const kept = (await sr.read(m.reader, "ROOT", { fresh: true })).folders;
  const fresh = memory(); const d2 = fresh.add({ parent: "R3", name: "Data", folder: true });
  await sr.setFolders({ onEdited: MERGE, reader: fresh.reader, writer: fresh.writer, root: "R3", add: [d2.id] });
  const made = JSON.parse(fresh.files.find((f) => f.name === sr.SETTINGS).body);
  const hand = memory(); hand.add({ parent: "R4", name: sr.SETTINGS, body: JSON.stringify({ format: sr.FORMAT, data: null }) });
  let refused = null;
  try { await sr.setFolders({ onEdited: MERGE, reader: hand.reader, writer: hand.writer, root: "R4", add: ["x"] }); } catch (e) { refused = /not made by this page/.test(e.message); }
  out.folders = { implicit: implicit.length === 1 && implicit[0] === data.id, rootOnly: rootOnly.length === 1 && rootOnly[0] === "BARE",
    writes: m.calls.filter(([k]) => k !== "all" && k !== "text").slice(0, 1), listed: s.folders.length === 2 && s.folders[1] === other.id,
    keysKept: !("extractions" in doc) && doc.set_by === "dm@acme.example", afterSetup: kept.length === 2,
    made: { format: made.format, folders: made.folders.length }, refused, handWrites: hand.calls.filter(([k]) => k !== "all" && k !== "text").length };
}

// a settings file renamed in the store after the page read it (req/shell/drive/outcomes, Q3): a save asks its id once, meets
// changed, and makes no second settings file beside it; one deleted for good is made anew
{
  const m = memory();
  await root.startStudy({ reader: m.reader, writer: m.writer, root: "R9", data: null, by: "dm@acme.example" }).orThrow();
  await sr.read(m.reader, "R9", { fresh: true });
  const settings = m.files.find((f) => f.name === sr.SETTINGS);
  settings.name = "renamed elsewhere.json";
  const renamed = (await root.setFolders({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "R9", add: ["x"] }).answer()).peek().kind;
  const again = (await root.setFolders({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "R9", add: ["x"] }).answer()).peek().kind;
  const made = m.calls.filter(([k, name]) => k === "create" && name === sr.SETTINGS).length;
  settings.trashed = true;
  const gone = (await root.setFolders({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "R9", add: ["x"] }).answer()).peek().kind;
  out.renamed = { renamed, again, made, asked: m.calls.filter(([k]) => k === "exists").length, gone, madeAgain: m.calls.filter(([k, name]) => k === "create" && name === sr.SETTINGS).length };
}

// the same, through a reader that keeps its first answer for the visit beside a fresh one: a settings file deleted after a save
// met it renamed is asked of the store anew, and made again
{
  const m = memory(), kept = new Map();
  const reader = { ...m.reader, exists: async (id) => { if (!kept.has(id)) kept.set(id, await m.reader.exists(id)); return kept.get(id); }, fresh: m.reader };
  await root.startStudy({ reader, writer: m.writer, root: "R10", data: null, by: "dm@acme.example" }).orThrow();
  await sr.read(reader, "R10", { fresh: true });
  const settings = m.files.find((f) => f.name === sr.SETTINGS);
  settings.name = "renamed elsewhere.json";
  const renamed = (await root.setFolders({ onEdited: MERGE, reader, writer: m.writer, root: "R10", add: ["x"] }).answer()).peek().kind;
  settings.trashed = true;
  const gone = (await root.setFolders({ onEdited: MERGE, reader, writer: m.writer, root: "R10", add: ["x"] }).answer()).peek().kind;
  out.renamedKept = { renamed, gone };
}

// the study index (req/shell/data/index) in the one study file: written when it differs from the one there, not when it is
// the same, and a study file made by hand left alone
{
  const m = memory();
  const index = { folders: [{ id: "F", name: "Data" }], images: [{ id: "I1", name: "a.png", folder: "F", path: ["Data"], size: 3, sha: "ab", modified: "2026-11-01T00:00:00Z" }] };
  const first = await sr.writeIndex({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", index, by: "dm@acme.example", at: AT });
  const doc = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body);
  const same = await sr.writeIndex({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", index, by: "other@acme.example", at: new Date("2026-11-08T10:00:00Z") });
  const more = { ...index, images: [...index.images, { id: "I2", name: "b.png", folder: "F", path: ["Data"], size: 4, sha: "cd", modified: null }] };
  const changed = await sr.writeIndex({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", index: more, by: "dm@acme.example", at: AT });
  const read = await sr.readIndex(m.reader, "ROOT");
  const hand = memory(); hand.add({ parent: "R5", name: sr.SETTINGS, body: "{}" });
  const handOut = await sr.writeIndex({ onEdited: MERGE, reader: hand.reader, writer: hand.writer, root: "R5", index, by: "dm@acme.example", at: AT });
  const none = await sr.readIndex(memory().reader, "R6");
  const images = JSON.parse(m.files.find((f) => f.name === IMAGES)?.body ?? "{}");
  out.index = { first, same, changed, format: doc.format, by: images.built_by, at: images.built_at, images: read.images.length,
    files: m.files.map((f) => f.name),
    writes: m.calls.filter(([k]) => k === "create" || k === "replace"), hand: handOut, handWrites: hand.calls.filter(([k]) => k === "create" || k === "replace").length, none };
}

// the tags in the study file (req/shell/data/tags): read as empty while there are none, written with the index in one write, a
// study file made by hand left alone; the study file's hiding set beside its other keys (req/shell/data/hidden), a group key of
// before kept and never read (req/shell/load/study-images)
{
  const m = memory();
  const none = await sr.readTags(m.reader, "ROOT");
  const doc = { images: { I1: { tags: ["group:sick"], description: "First" } }, folders: { F: { tags: ["dim"] } } };
  const index = { folders: [{ id: "F", name: "Data" }], images: [{ id: "I1", name: "a.png", folder: "F", path: ["Data"], size: 3, sha: "ab", modified: null }] };
  await sr.writeTags({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", doc });
  m.calls.length = 0;
  const both = await sr.writeStudyData({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", tags: { ...doc, images: {} }, index, by: "dm@acme.example", at: AT });
  const oneWrite = m.calls.filter(([k]) => k === "create" || k === "replace");
  const back = await sr.readTags(m.reader, "ROOT");
  const readIndex = await sr.readIndex(m.reader, "ROOT");
  const hand = memory(); hand.add({ parent: "R7", name: sr.SETTINGS, body: "{}" });
  let refused = null;
  try { await sr.writeTags({ onEdited: MERGE, reader: hand.reader, writer: hand.writer, root: "R7", doc }); } catch (e) { refused = /not made by this page/.test(e.message); }
  const st = memory(); const d = st.add({ parent: "R8", name: "Data", folder: true });
  await sr.setFolders({ onEdited: MERGE, reader: st.reader, writer: st.writer, root: "R8", add: [d.id] });
  const after = await sr.setStudy({ onEdited: OVER, reader: st.reader, writer: st.writer, root: "R8", changes: { group: "group", hide: ["damaged-slide"] } });
  const file = JSON.parse(st.files.find((f) => f.name === sr.SETTINGS).body);
  out.tags = { none: { images: Object.keys(none.images).length, folders: Object.keys(none.folders).length },
    both, oneWrite, back: { images: Object.keys(back.images).length, folder: back.folders.F.tags }, indexImages: readIndex.images.length,
    files: m.files.map((f) => f.name),
    refused, handWrites: hand.calls.filter(([k]) => k === "create" || k === "replace").length,
    study: { group: file.group, hide: file.hide, folders: file.folders.length, readGroup: "group" in after, readHide: after.hide } };
}

// one study file (shell/study/one-file): a root holding only it gives the folders, marks and stage from one download; an
// index and tags held in it, as a study file of before 2026-12-10 held them, are not read
{
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id], stage: "Review", group: "group", hide: ["x"],
    index: { built_by: "dm@acme.example", built_at: AT.toISOString(), folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"] }] },
    tags: { images: { I1: { tags: ["group:sick"] } }, folders: {} }, marks: { I1: { locked: { file: "E1", by: "owner@lab.example" } } } }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.oneFile = { stage: s.stage, folders: s.folders.length, index: s.index, group: "group" in s, hide: s.hide, tags: Object.keys(s.tags.images), marks: s.marks.I1.locked.file, calls: m.calls.filter(([k]) => k === "text").length };
}

// the index and tags files of before 2026-11-21 are not read, and a save leaves them as they are, written by no one
{
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id], group: "group" }) });
  m.add({ parent: "ROOT", name: "rauntruth-index.json", ours: true, body: JSON.stringify({ format: "rauntruth-index/1", built_by: "dm@acme.example", built_at: AT.toISOString(),
    folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"] }] }) });
  m.add({ parent: "ROOT", name: "rauntruth-tags.json", ours: true, body: JSON.stringify({ format: "rauntruth-tags/1", images: { I1: { tags: ["group:sick"] } }, folders: {} }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  const read = { index: s.index, tags: Object.keys(s.tags.images) };
  m.calls.length = 0;
  await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: "ROOT", changes: { stage: "Develop" } });
  const touched = m.calls.filter(([k, name]) => ["create", "replace", "trash"].includes(k) && /^rauntruth-(index|tags)\.json$/.test(name ?? "")).length;
  out.unread = { read, touched, files: m.files.filter((f) => !f.trashed).map((f) => f.name).sort() };
}

// the settings file's own keys (req/shell/study/settings), each null where the file holds none; a fallback given to read
// is returned, causes no write, and is folded into the next ordinary write of the file, once
await attempt("keys", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", data: data.id, folders: [data.id], group: "group",
    title: "A study", article: "https://example.org/a", channels: [{ name: "DAPI" }], truth: { areas: 3 }, measures: { count: "Cells" }, areas_by: "taggers" }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  const bare = memory(); bare.add({ parent: "R", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3" }) });
  const b = await sr.read(bare.reader, "R", { fresh: true });
  out.keys = { held: { title: s.title, description: s.description, article: s.article, channels: s.channels, truth: s.truth, measures: s.measures, areasBy: s.areasBy },
    absent: { title: b.title, description: b.description, article: b.article, channels: b.channels, truth: b.truth, measures: b.measures, areasBy: b.areasBy } };
  // who marks the areas: each value the file may hold, and one it may not
  /** @param {unknown} areasBy */
  const areasByOf = async (areasBy) => {
    const one = memory(); one.add({ parent: "A", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", areas_by: areasBy }) });
    return (await sr.read(one.reader, "A", { fresh: true })).areasBy;
  };
  out.keys.areasBy = { owner: await areasByOf("owner"), taggers: await areasByOf("taggers"), other: await areasByOf("everyone") };

  const f = memory(); const d = f.add({ parent: "F", name: "Data", folder: true });
  f.add({ parent: "F", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", data: d.id, folders: [d.id] }) });
  const got = await sr.read(f.reader, "F", { fresh: true, fallback: { title: "T", stage: "Develop", truth: { ring: "#0f0" }, areas_by: "owner" } });
  const readWrites = f.calls.filter(([k]) => ["create", "replace", "trash"].includes(k)).length;
  await sr.setStudy({ onEdited: OVER, reader: f.reader, writer: f.writer, root: "F", changes: { group: "g" } });
  const first = f.files.find((x) => x.name === sr.SETTINGS).body;
  await sr.setStudy({ onEdited: OVER, reader: f.reader, writer: f.writer, root: "F", changes: { group: "g" } });
  const second = f.files.find((x) => x.name === sr.SETTINGS).body;
  const doc = JSON.parse(first);
  out.fallback = { value: { title: got.title, ring: got.truth.ring, areas: got.truth.areas, areasBy: got.areasBy }, readWrites,
    doc: { title: doc.title, ring: doc.truth?.ring, group: doc.group, stage: doc.stage, folders: doc.folders.length, areasBy: doc.areas_by }, again: first === second };
  const own = memory(); const od = own.add({ parent: "O", name: "Data", folder: true });
  own.add({ parent: "O", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", data: od.id, folders: [od.id], stage: "Analyze" }) });
  await sr.read(own.reader, "O", { fresh: true, fallback: { stage: "Develop" } });
  await sr.setStudy({ onEdited: OVER, reader: own.reader, writer: own.writer, root: "O", changes: { group: "g" } });
  out.fallback.ownStage = JSON.parse(own.files.find((x) => x.name === sr.SETTINGS).body).stage;
  // a file saying taggers mark the areas keeps saying so, whatever the fallback says
  const tg = memory(); const td = tg.add({ parent: "TG", name: "Data", folder: true });
  tg.add({ parent: "TG", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: "rauntruth-study/3", data: td.id, folders: [td.id], areas_by: "taggers" }) });
  const theirs = await sr.read(tg.reader, "TG", { fresh: true, fallback: { areas_by: "owner" } });
  await sr.setStudy({ onEdited: OVER, reader: tg.reader, writer: tg.writer, root: "TG", changes: { group: "g" } });
  out.fallback.ownAreasBy = { read: theirs.areasBy, written: JSON.parse(tg.files.find((x) => x.name === sr.SETTINGS).body).areas_by };
});

// two files (req/shell/study/one-file): the settings file with no index or tags in it, naming the index file, which holds the images
await attempt("twoFiles", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  const index = { folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"], size: 3, sha: "ab", modified: null }] };
  await sr.writeStudyData({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", index, tags: { images: { I1: { tags: ["group:sick"] } }, folders: {} }, by: "dm@acme.example", at: AT });
  const settings = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body), file = m.files.find((f) => f.name === IMAGES);
  const held = JSON.parse(file.body);
  out.twoFiles = { settings: { format: settings.format, named: settings.index_file === file.id, inline: ["index", "tags"].filter((k) => k in settings) },
    images: { format: held.format, count: (held.images?.length ?? 0), tags: held.tags.images.I1.tags } };
  m.calls.length = 0;
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  out.splitRead = { index: s.index.images.length, folders: s.index.folders.length, tags: s.tags.images.I1.tags, marks: s.marks, group: "group" in s, hide: s.hide, spacing: s.spacing, stage: s.stage,
    texts: m.calls.filter(([k]) => k === "text").length };
});

// the marks of before the lock (gt, official) are read by nothing and gone from the file after the next save; the lock stays
await attempt("oldMarks", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id],
    marks: { S1: { locked: { file: "E1", by: "owner@lab.example" }, gt: { file: "G1", by: "t@lab.example" } }, S2: { official: { file: "O2", by: "owner@lab.example" } } } }) });
  const s = await sr.read(m.reader, "ROOT", { fresh: true });
  await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: "ROOT", changes: { stage: "Develop" } });
  out.oldMarks = { read: s.marks, written: JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body).marks };
});

// a lock records the SHA-256 of the model as it was locked, and a save of another image's lock, or of anything else, keeps it;
// a lock of before, with none, stays as it was
await attempt("lockSha", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id],
    marks: { S0: { locked: { file: "E0", by: "owner@lab.example" } } } }) });
  const marks = () => JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body).marks;
  await sr.writeMarks({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", changes: [{ sha: "S1", kind: "locked", mark: { file: "E1", by: "owner@lab.example", sha256: "H1" } }] });
  const locked = marks();
  await sr.writeMarks({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", changes: [{ sha: "S2", kind: "locked", mark: { file: "E2", by: "owner@lab.example" } }] });
  await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: "ROOT", changes: { stage: "Analyze" } });
  out.lockSha = { locked, kept: marks(), read: (await sr.read(m.reader, "ROOT", { fresh: true })).marks };
});

// the marks and the stage as the store holds them now, past the visit's copy: the settings file alone, by the id the visit
// read, with no listing; a root whose settings file the visit has not read lists it first
await attempt("marksNow", async () => {
  const m = memory(); const data = m.add({ parent: "RN", name: "Data", folder: true });
  const file = m.add({ parent: "RN", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id], stage: "Develop" }) });
  await sr.read(m.reader, "RN");
  file.body = JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id], stage: "Review", marks: { S1: { locked: { file: "E1", by: "o@x", sha256: "H1" } } } });
  const from = m.calls.length, now = await sr.readMarksNow(m.reader, "RN"), asked = m.calls.slice(from);
  const n = memory(); const nd = n.add({ parent: "RU", name: "Data", folder: true });
  n.add({ parent: "RU", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: nd.id, stage: "Analyze" }) });
  const unread = await sr.readMarksNow(n.reader, "RU");
  out.marksNow = { now, asked, unread: { ...unread, asked: n.calls.map(([k]) => k) } };
});

// the keys no page reads any more are dropped by a save; a key this page does not know is kept as it is
await attempt("deadKeys", async () => {
  const m = memory(); const data = m.add({ parent: "ROOT", name: "Data", folder: true });
  m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, data: data.id, folders: [data.id],
    extractions: "A1", curated: {}, submissions: {}, review: {}, set_by: "owner@lab.example", later: { kept: true } }) });
  await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: "ROOT", changes: { stage: "Develop" } });
  const doc = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body);
  out.deadKeys = ["extractions", "curated", "submissions", "review", "set_by", "later"].filter((k) => k in doc);
});

// the images' numbers: given once by the image's id in the store, never reused, kept through a rename and a move
await attempt("numbers", async () => {
  const m = memory();
  const image = (id, name, folder = "F") => ({ id, name, folder, path: ["Data"], size: 1, sha: id, modified: null });
  const write = (images) => sr.writeStudyData({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", index: { folders: [{ id: "F", name: "Data" }, { id: "G", name: "More" }], images }, by: "dm@acme.example", at: AT });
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
  const { drive: remote } = await import(path.join(repo, "web", "storage", "systems", "drive.js"));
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
    const remote = answering({ study: () => ({ root: ROOT }), all: (id) => m.reader.all(id), named: async () => [], signedIn: () => signedIn, indexed() {},
      file: async (id) => ({ bytes: new TextEncoder().encode(await m.reader.text(id)) }),
      canWrite: async (ids) => { asked.push(...ids); return ids.map((id) => writable({ root: ROOT, one: a.id, two: b.id }).includes(id)); } }, ["all", "named", "file", "canWrite", "publicly"]);
    return { place: sr.studyPlace(remote, () => ({ root: "x" })), asked, root: ROOT, ids: { one: a.id, two: b.id } };
  };
  const both = make((x) => [x.one, x.two]), oneOnly = make((x) => [x.root, x.one]), signedOut = make((x) => [x.one, x.two], false);
  const roles = [await both.place.roles().orThrow(), await oneOnly.place.roles().orThrow(), await signedOut.place.roles().orThrow()];
  out.roles = { roles, askedOnlyListed: both.asked.every((id) => [both.root, both.ids.one, both.ids.two].includes(id)), signedOutAsked: signedOut.asked.length };
});

// an index file deleted behind the page is forgotten and made again, shared as a new one is (missingbulb/RaunTruth#1636);
// one that could not be read for another reason is kept, never doubled
await attempt("indexGone", async () => {
  const writes = (m) => m.calls.filter(([k]) => ["create", "replace", "share"].includes(k)).map(([k, n]) => [k, n]);
  const setUp = (failing) => {
    const m = memory({ publicly: true }), data = m.add({ parent: "ROOT", name: "Data", folder: true });
    const index = failing ? m.add({ parent: "ROOT", name: IMAGES, ours: true, shared: true, failing: true, body: "{}" }).id : "GONE";
    m.add({ parent: "ROOT", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, index_file: index }) });
    return { m, data };
  };
  const built = (data) => ({ folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"], size: 3, sha: "ab", modified: null }] });
  const gone = setUp(false);
  const read = await sr.read(gone.m.reader, "ROOT", { fresh: true });
  await sr.writeStudyData({ onEdited: MERGE, reader: gone.m.reader, writer: gone.m.writer, root: "ROOT", index: built(gone.data), tags: { images: {}, folders: {} }, by: "dm@acme.example", at: AT });
  const made = gone.m.files.find((f) => f.name === IMAGES), settings = JSON.parse(gone.m.files.find((f) => f.name === sr.SETTINGS).body);
  const down = setUp(true);
  await sr.writeStudyData({ onEdited: MERGE, reader: down.m.reader, writer: down.m.writer, root: "ROOT", index: built(down.data), tags: { images: {}, folders: {} }, by: "dm@acme.example", at: AT }).catch(() => null);
  out.indexGone = { readIndexFile: read.indexFile, writes: writes(gone.m), names: settings.index_file === made?.id, shared: !!made?.shared,
    images: JSON.parse(made?.body ?? "{}").images?.length ?? null, down: down.m.files.filter((f) => f.name === IMAGES).length, downNamed: JSON.parse(down.m.files.find((f) => f.name === sr.SETTINGS).body).index_file };
});

// the index file is shared by link as it is made, as the settings file is shared for readers with no sign-in (req/shell/study/one-file), and
// one the page finds unshared is shared by the next ordinary write; one already shared is left alone
await attempt("indexShared", async () => {
  const writes = (m) => m.calls.filter(([k]) => ["create", "replace", "share"].includes(k));
  const made = memory({ publicly: true }); const data = made.add({ parent: "ROOT", name: "Data", folder: true });
  const index = { folders: [{ id: data.id, name: "Data" }], images: [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"], size: 3, sha: "ab", modified: null }] };
  await sr.writeStudyData({ onEdited: MERGE, reader: made.reader, writer: made.writer, root: "ROOT", index, tags: { images: {}, folders: {} }, by: "dm@acme.example", at: AT });
  const created = writes(made);
  made.calls.length = 0;
  await sr.setStudy({ onEdited: OVER, reader: made.reader, writer: made.writer, root: "ROOT", changes: { group: "g" } });
  const again = writes(made), askedAgain = made.calls.filter(([k]) => k === "publicly").length;
  const old = memory({ publicly: true }); old.add({ parent: "ROOT2", name: "Data", folder: true });
  const file = old.add({ parent: "ROOT2", name: IMAGES, ours: true, body: JSON.stringify({ format: "rauntruth-images/1", tags: { images: {}, folders: {} } }) });
  old.add({ parent: "ROOT2", name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, index_file: file.id }) });
  await sr.setStudy({ onEdited: OVER, reader: old.reader, writer: old.writer, root: "ROOT2", changes: { group: "g" } });
  const mended = writes(old), askedOnce = old.calls.filter(([k]) => k === "publicly").length;
  old.calls.length = 0;
  await sr.setStudy({ onEdited: OVER, reader: old.reader, writer: old.writer, root: "ROOT2", changes: { group: "h" } });
  out.indexShared = { created, again, mended, mendedOnce: writes(old), asked: [askedAgain, askedOnce, old.calls.filter(([k]) => k === "publicly").length] };
});

// the last tag taken off in a root with no index: the index file holds none after
await attempt("tagsCleared", async () => {
  const m = memory();
  await sr.writeTags({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", doc: { images: { I1: { tags: ["x"] } }, folders: {} } });
  const set = (await sr.read(m.reader, "ROOT", { fresh: true })).tags.images;
  await sr.writeTags({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: "ROOT", doc: { images: {}, folders: {} } });
  out.tagsCleared = { set, cleared: (await sr.read(m.reader, "ROOT", { fresh: true })).tags.images };
});

// the roles asked of Drive itself (req/shell/data/roles): the root and every listed folder in one batched request
await attempt("rolesAsked", async () => {
  const { driveUnderNode } = await import(path.join(repo, "web-tests", "fakes", "google_drive_under_node.mjs"));
  const { foldersOn } = await import(path.join(repo, "web-tests", "world.mjs"));
  const { drive, signIn: google } = driveUnderNode({ apiKey: "stand-in-key" });
  const { drive: remote } = await import(path.join(repo, "web", "storage", "systems", "drive.js"));
  const folders = foldersOn(drive), who = google.signedIn({ email: "tagger@acme.example" });
  remote.use({ signedIn: () => true, forRead: async () => who.token, refused() {} });
  const asked = async (writable) => {
    const root = folders.folder("Roles root").public().viewableOnly(), listed = ["One", "Two", "Three"].map((name) => root.folder(name).public());
    root.saysStudy({ folders: listed.map((f) => f.id) });
    listed.forEach((f, k) => (writable.includes(k) ? f.writableBy(who.user) : f.viewableOnly()));
    const place = sr.studyPlace(remote, () => ({ root: `https://drive.google.com/drive/folders/${root.id}` }));
    await place.settings();
    const from = drive.calls.length, roles = await place.roles().orThrow(), calls = drive.calls.slice(from);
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
  const remote = answering({ study: () => ({ root: "PREV" }), all: (id) => m.reader.all(id), named: async () => [], signedIn: () => true, indexed() {},
    file: async (id) => ({ bytes: new TextEncoder().encode(await m.reader.text(id)) }), canWrite: async (ids) => ids.map(() => true) }, ["all", "named", "file", "canWrite", "publicly"]);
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
  await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: "PREV", changes: { group: "g" } });
  const doc = JSON.parse(file.body);
  out.previewsPlace = { named: named?.id ?? null, none, quiet, before, listed: listed?.id ?? null, previewsFolderListed,
    written: { previews: doc.previews[a.id], summaries: doc.summaries?.[a.id], other: doc.previews[b.id], group: doc.group },
    shas: { named: named?.check ?? null, written: doc.preview_shas ?? null } };
});

// writes asked for at once, by parts of the page that know nothing of each other: each keeps what the others wrote
await attempt("together", async () => {
  const m = memory(), args = { reader: m.reader, writer: m.writer, root: "TOG" };
  const images = [{ id: "I1", name: "a.png", folder: "F", path: ["F"], size: 1, sha: "s1", modified: null }, { id: "I2", name: "b.png", folder: "F", path: ["F"], size: 1, sha: "s2", modified: null }];
  await sr.writeStudyData({ onEdited: MERGE, ...args, index: { folders: [{ id: "F", name: "F" }], images }, by: "o@x" });
  const before = m.calls.filter(([k, n]) => k === "replace" && n === sr.SETTINGS).length;
  await Promise.all([
    sr.setStudy({ onEdited: OVER, ...args, changes: { group: "g" } }),
    sr.writeRequested({ onEdited: MERGE, ...args, ids: ["I1"] }),
    sr.setStudy({ onEdited: OVER, ...args, changes: { hide: ["x"] } }),
    sr.writeStudyData({ onEdited: MERGE, ...args, index: { folders: [{ id: "F", name: "F" }], images: images.map((i) => ({ ...i, size: 2 })) }, by: "o@x" }),
    sr.setStudy({ onEdited: OVER, ...args, changes: { title: "T" } }),
  ]);
  const writes = m.calls.filter(([k, n]) => k === "replace" && n === sr.SETTINGS).length - before;
  const s = await sr.read(m.reader, "TOG", { fresh: true });
  out.together = { writes, group: s.doc?.group, hide: s.hide, title: s.title, requested: s.index.images.map((i) => i.requested ?? null), sizes: s.index.images.map((i) => i.size) };
});

// req/shell/drive/storage: a save reads the root afresh before it writes, and nothing after; the read that follows is answered from
// what the save wrote
await attempt("afterWrite", async () => {
  const m = memory(); m.add({ parent: "AW", name: "Data", folder: true });
  await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: "AW", changes: { title: "one" } });
  m.calls.length = 0;
  const s = await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: "AW", changes: { title: "two" } });
  const last = m.calls.findLastIndex(([k]) => ["create", "replace", "share", "trash", "folder"].includes(k));
  const after = m.calls.slice(last + 1).map(([k]) => k);
  const then = m.calls.length, again = await sr.read(m.reader, "AW");
  out.afterWrite = { readsAfter: after, title: s.title, readAgain: m.calls.length - then, titleAgain: again.title };
});

// hidden tags (req/shell/data/hidden-tags): the study page's place answers none, in the tags, the index or the rules, and no group key;
// Study Setup's place answers them all; a save the study page makes keeps every hidden tag the index file holds
await attempt("hiddenTags", async () => {
  const m = memory(), ROOT = "HID";
  const data = m.add({ parent: ROOT, name: "Data", folder: true });
  const entry = (id, name, tags, more = {}) => ({ id, name, folder: data.id, path: ["Data"], size: 1, sha: "s" + id, modified: null, tags, n: Number(id.slice(1)), ...more });
  const doc = { format: sr.IMAGES_FORMAT, built_by: "o@x", built_at: "2026-12-01T10:00:00.000Z", folders: [{ id: data.id, name: "Data" }], next: 3,
    // I2's entry carries a hidden_tags key by hand: the place answers it without
    images: [entry("I1", "a.png", ["dim", "group:sick"]), entry("I2", "b.png", ["dim"], { hidden_tags: ["secret-word"] })],
    tags: { images: { I1: { tags: ["group:sick"], hidden_tags: ["cohort:b", "secret-word"], description: "First" }, I2: { hidden_tags: ["second-pass"] } },
      folders: { [data.id]: { tags: ["dim"], hidden_tags: ["litter:3"] } } } };
  const file = m.add({ parent: ROOT, name: IMAGES, body: JSON.stringify(doc), ours: true });
  m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, folders: [data.id], index_file: file.id, group: "cohort", hide: ["second-pass", "dim", "litter"] }) });
  const remote = answering({ study: () => ({ root: ROOT }), all: (id) => m.reader.all(id), named: async () => [], signedIn: () => true, indexed(images) { this.told = images; },
    file: async (id) => ({ bytes: new TextEncoder().encode(await m.reader.text(id)) }), publicly: async () => true, canWrite: async (ids) => ids.map(() => true) }, ["all", "named", "file", "canWrite", "publicly"]);
  const words = ["hidden_tags", "cohort", "secret-word", "second-pass", "litter:3"];
  const holds = (v) => words.filter((x) => JSON.stringify(v).includes(x));
  const page = sr.studyPlace(remote, () => ({ root: "x" }));
  const s = await page.settings(), ix = await page.index(), told = remote.told, fresh = await page.index({ fresh: true });
  const setup = sr.studyPlace(remote, () => ({ root: "x" }), { hiddenTags: true });
  const full = await setup.settings(), fullIx = await setup.index();
  const again = await page.settings();
  // the study page's saves, through its place's reader: an image's own tags, and a lock
  await sr.writeImage({ onEdited: MERGE, reader: page.reader, writer: m.writer, root: ROOT, id: "I1", own: (r) => ({ ...r, tags: ["group:well"] }), entry: (e) => ({ ...e, tags: ["dim", "group:well"] }) });
  await sr.writeMarks({ onEdited: MERGE, reader: page.reader, writer: m.writer, root: ROOT, changes: [{ sha: "sI1", kind: "locked", mark: { file: "M1", by: "o@x" } }] });
  const after = JSON.parse(file.body).tags;
  out.hiddenTags = { page: { settings: holds(s), index: holds(ix), told: holds(told), fresh: holds(fresh), again: holds(again),
    group: "group" in s || "group" in (s.doc ?? {}), hide: s.hide, ixGroup: "group" in ix, ixHide: ix.hide, tags: s.tags, entries: ix.images.map((i) => i.tags) },
    setup: { images: full.tags.images, folders: full.tags.folders, group: full.doc?.group, read: "group" in full, hide: full.hide, ixGroup: "group" in fullIx },
    saved: { images: after.images, folders: after.folders } };
});

// a tag renamed study-wide (req/setup/tags-panel): the tags, the rules naming it and the index, in one save of each file; a file
// holding no hidden tag reads, and is written back, as it was but for the change
await attempt("renameSave", async () => {
  const m = memory(), ROOT = "REN", args = { reader: m.reader, writer: m.writer, root: ROOT, by: "o@x", at: AT };
  const { renameTag, renameRule } = await import(path.join(repo, "web", "formats", "tags.js"));
  const images = [{ id: "I1", name: "a.png", folder: "F", path: ["F"], size: 1, sha: "s1", modified: null, tags: ["dim", "group:sick"] },
    { id: "I2", name: "b.png", folder: "F", path: ["F"], size: 1, sha: "s2", modified: null, tags: ["dim"] }];
  await sr.writeStudyData({ onEdited: MERGE, ...args, tags: { images: { I1: { tags: ["group:sick"] } }, folders: { F: { tags: ["dim"] } } }, index: { folders: [{ id: "F", name: "F" }], images } });
  await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: ROOT, changes: { group: "group", hide: ["dim", "group:sick"] } });
  const indexFile = () => m.files.find((f) => f.name === IMAGES), before = indexFile().body;
  const same = await sr.writeStudyData({ onEdited: MERGE, ...args, tags: (now) => now, look: (now) => now, index: (tags, look) => ({ folders: [{ id: "F", name: "F" }], images, ...look }) });
  m.calls.length = 0;
  const renamed = await sr.writeStudyData({ onEdited: MERGE, ...args, tags: (now) => renameTag(now, "dim", "faint"), look: (now) => renameRule(now, "dim", "faint"),
    index: (tags, look) => ({ folders: [{ id: "F", name: "F" }], images: images.map((i) => ({ ...i, tags: i.tags.map((t) => (t === "dim" ? "faint" : t)) })), ...look }) });
  const writes = m.calls.filter(([k]) => k === "create" || k === "replace");
  const study = JSON.parse(m.files.find((f) => f.name === sr.SETTINGS).body);
  out.renameSave = { same, renamed, writes, group: study.group, hide: study.hide, asBefore: indexFile().body === before.replaceAll('"dim"', '"faint"'),
    hidden: indexFile().body.includes("hidden_tags") };
});

// the areas the index file held before they moved to each image's areas file (req/shell/data/areas-file): not read, the
// study data found the same with nothing written, and gone from the file with its next ordinary write
await attempt("oldAreas", async () => {
  const m = memory(), A = [[1, 1], [5, 1], [5, 5]], ROOT = "ROOT_AREAS";
  m.add({ parent: ROOT, name: "Data", folder: true });
  const entry = (id, n, name) => ({ id, n, name, folder: "F", path: ["Data"], size: 1, sha: "s" + n, modified: null, tags: n === 1 ? ["x"] : [] });
  const images = [{ ...entry("I1", 1, "a.png"), damaged: [A], interest: [A] }, { ...entry("I2", 2, "b.png"), damaged: [A] }];
  const file = m.add({ parent: ROOT, name: IMAGES, ours: true, body: JSON.stringify({ format: sr.IMAGES_FORMAT, built_by: "dm@acme.example", built_at: AT.toISOString(),
    folders: [{ id: "F", name: "Data" }], images, next: 3, tags: { images: { I1: { tags: ["x"], damaged: [A], interest: [A] }, I2: { damaged: [A] } }, folders: {} } }) });
  m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, index_file: file.id }) });
  const held = (v) => /"(damaged|interest)"/.test(JSON.stringify(v));
  const s = await sr.read(m.reader, ROOT, { fresh: true });
  const read = { held: held([s.index, s.tags]), records: Object.keys(s.tags.images).sort(), tags: s.tags.images };
  const body = file.body;
  m.calls.length = 0;
  const answer = await sr.writeStudyData({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: ROOT, checked: true,
    index: { folders: [{ id: "F", name: "Data" }], images: [entry("I1", 1, "a.png"), entry("I2", 2, "b.png")].map(({ n, ...i }) => i) }, by: "dm@acme.example", at: AT });
  const same = { answer, writes: m.calls.filter(([k]) => k === "create" || k === "replace"), unchanged: file.body === body };
  await sr.writeImage({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: ROOT, id: "I1", own: (r) => ({ ...r, tags: ["x", "y"] }), entry: (e) => ({ ...e, tags: ["x", "y"] }) });
  out.oldAreas = { read, same, after: { held: held(JSON.parse(file.body)), tags: JSON.parse(file.body).tags.images } };
});

// two pages that read the study at once and then each save (req/shell/study/one-file): a folder added or taken out is that one
// folder, whatever else the list holds by then; a setting is written over only while it is still what the page showed
await attempt("twoPages", async () => {
  const m = memory(), ROOT = "TWO", place = { reader: m.reader, writer: m.writer, root: ROOT };
  const f = m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, stage: "Develop", title: "Kept", folders: ["A", "B"], looks: { cell: { width: 2 } }, spacing: { um: 0.5 } }) });
  const doc = () => JSON.parse(f.body), kind = async (set) => (await root.setStudy({ ...place, ...set }).answer()).peek().kind;
  await sr.setFolders({ onEdited: MERGE, ...place, add: ["C"] });
  await sr.setFolders({ onEdited: MERGE, ...place, add: ["D"], drop: ["A"] });
  const folders = doc().folders;
  const looks = { cell: { width: 2 } }, theirs = { ...looks, nucleus: { width: 3 } };
  const first = await kind({ changes: { looks: theirs }, onEdited: refuse({ looks }) }), writes = m.calls.filter(([k]) => k === "replace").length;
  const second = await kind({ changes: { looks: { cell: { width: 9 } }, title: "Lost" }, onEdited: refuse({ looks, title: "Kept" }) });
  out.twoPages = { folders, first, second, unwritten: m.calls.filter(([k]) => k === "replace").length === writes, doc: { looks: doc().looks, title: doc().title },
    agreed: await kind({ changes: { looks: theirs }, onEdited: refuse({ looks }) }),
    apart: await kind({ changes: { title: "New" }, onEdited: refuse({ title: "Kept" }) }),
    asTheFileHasIt: await kind({ changes: { spacing: { um: 1, by: null } }, onEdited: refuse({ spacing: { um: 0.5, by: null } }) }),
    none: await kind({ changes: { description: "First" }, onEdited: refuse({ description: "" }) }), last: doc() };
  const shown = await kind({ changes: { title: "Unseen", looks }, onEdited: refuse({ title: "New" }) });
  out.twoPages.unseen = { shown, title: doc().title };
});

// a save whose own read of the study's files fails, or brings bytes that are not JSON, writes nothing and says so: the file is not
// taken for an empty one and written over; the same save once the file reads again goes through
await attempt("unreadSave", async () => {
  const saves = {
    image: { save: sr.writeImage, with: { onEdited: MERGE, id: "I1", own: (r) => ({ ...r, tags: ["new"] }), entry: (e) => ({ ...e, tags: ["new"] }) } },
    stage: { save: sr.setStudy, with: { onEdited: OVER, changes: { stage: "Review" } } },
  };
  const ways = { down: (f) => { f.failing = true; return () => { f.failing = false; }; }, damaged: (f) => { const body = f.body; f.body = body.slice(0, -1); return () => { f.body = body; }; } };
  out.unreadSave = {};
  for (const [which, name] of [["settings", sr.SETTINGS], ["index", IMAGES]]) for (const [how, spoil] of Object.entries(ways)) for (const [asked, { save, with: given }] of Object.entries(saves)) {
    const m = memory(), ROOT = `UNREAD-${which}-${how}-${asked}`;
    const index = m.add({ parent: ROOT, name: IMAGES, ours: true, body: JSON.stringify({ format: "rauntruth-images/1", folders: [{ id: "F", name: "Data" }], next: 3,
      images: ["I1", "I2"].map((id, k) => ({ id, name: `${id}.png`, folder: "F", path: [], tags: [], n: k + 1 })), tags: { images: { I2: { description: "kept" } }, folders: {} } }) });
    const settings = m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, title: "Kept", stage: "Develop", folders: ["F"], index_file: index.id,
      marks: { S1: { locked: { file: "E1", by: "owner@lab.example" } } } }) });
    const mended = spoil({ settings, index }[which]), before = [settings.body, index.body], args = { reader: m.reader, writer: m.writer, root: ROOT, ...given };
    const failed = await save(args).then(() => "saved", () => "refused");
    const writes = m.calls.filter(([k]) => k === "create" || k === "replace").length, untouched = settings.body === before[0] && index.body === before[1];
    mended();
    await save(args);
    const doc = JSON.parse(settings.body), images = JSON.parse(index.body);
    out.unreadSave[`${which} ${how}, ${asked}`] = { failed, writes, untouched,
      after: [doc.title, doc.stage, Object.keys(doc.marks ?? {}), images.images?.length, images.tags.images.I2?.description, images.tags.images.I1?.tags ?? null] };
  }
});

// the marks as the settings file says them now, where the store does not give the file: unknown, never no lock
await attempt("marksUnread", async () => {
  const now = async (spoil, visited) => {
    const m = memory(), ROOT = `MARKS-${visited}-${spoil.name}`;
    const f = m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, marks: { S1: { locked: { file: "E1", by: "owner@lab.example" } } } }) });
    if (visited) await sr.read(m.reader, ROOT, { fresh: true });
    spoil(f);
    return sr.readMarksNow(m.reader, ROOT).then((r) => Object.keys(r.marks), () => "unread");
  };
  const down = (f) => { f.failing = true; }, damaged = (f) => { f.body = "{"; }, deleted = (f) => { f.id = "under another id"; };
  out.marksUnread = { down: await now(down, true), downUnvisited: await now(down, false), damaged: await now(damaged, true), deleted: await now(deleted, true) };
});

// two pages that each write one image's description: the later is refused where the description is no longer the one it was written
// over, and a tag the other page put on is kept where it still is
await attempt("describedTwice", async () => {
  const m = memory(), ROOT = "DESC", place = { reader: m.reader, writer: m.writer, root: ROOT };
  const index = m.add({ parent: ROOT, name: IMAGES, ours: true, body: JSON.stringify({ format: "rauntruth-images/1", tags: { images: { I1: { description: "theirs", tags: ["t"] } }, folders: {} } }) });
  m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, stage: "Develop", index_file: index.id }) });
  const held = () => JSON.parse(index.body).tags.images.I1;
  const describe = async (text, seen) => {
    const o = (await root.writeStudyData({ ...place, tags: (now) => ({ ...now, images: { ...now.images, I1: { ...now.images.I1, description: text } } }), onEdited: refuse({ I1: { description: seen } }) }).answer()).peek();
    return { kind: o.kind, edited: !!o.edited, held: held() };
  };
  out.describedTwice = { over: await describe("mine", ""), again: await describe("mine", "theirs"), agreed: await describe("mine", "older") };
});

// a study file made in the root since the page looked: a new study's save, which looks once, leaves it as it is
await attempt("startedTwice", async () => {
  const m = memory(), ROOT = "START", theirs = JSON.stringify({ format: sr.FORMAT, stage: "Develop", title: "Theirs" });
  await sr.read(m.reader, ROOT, { fresh: true });
  const file = m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: theirs });
  m.calls.length = 0;
  const wrote = await sr.startStudy({ reader: m.reader, writer: m.writer, root: ROOT, data: "D", by: "me@acme.example", at: AT });
  const looks = () => m.calls.filter(([k]) => k === "all").length, first = looks();
  m.calls.length = 0;
  const empty = await sr.startStudy({ reader: m.reader, writer: m.writer, root: "START-EMPTY", data: "D", by: "me@acme.example", at: AT });
  out.startedTwice = { wrote, looks: first, untouched: file.body === theirs, empty, emptyLooks: looks() };
});

// which of the site's studies a file says it is (req/shell/study/code-entry): written into a new root where the caller says, read only
// in the one shape the page knows, and carried through a save whatever its shape
await attempt("code", async () => {
  const written = (m) => m.files.find((f) => f.name === sr.SETTINGS).body;
  const start = async (ROOT, more) => {
    const m = memory();
    await sr.startStudy({ reader: m.reader, writer: m.writer, root: ROOT, data: "D", by: "me@acme.example", at: AT, ...more });
    return { body: written(m), read: await sr.read(m.reader, ROOT, { fresh: true }) };
  };
  const given = await start("CODE-GIVEN", { code: "acme", title: "Our own" }), plain = await start("CODE-PLAIN", {});
  const shapes = { builtin: { builtin: "acme" }, blank: { builtin: " " }, number: { builtin: 3 }, more: { builtin: "acme", from: "elsewhere" }, text: "acme", list: ["acme"], none: null, other: { url: "https://acme.example/code" } };
  const held = {};
  for (const [name, code] of Object.entries(shapes)) {
    const m = memory(), ROOT = `CODE-${name}`;
    m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, stage: "Develop", code }) });
    const read = (await sr.read(m.reader, ROOT, { fresh: true })).code;
    await sr.setStudy({ onEdited: OVER, reader: m.reader, writer: m.writer, root: ROOT, changes: { title: "Saved" } });
    const doc = JSON.parse(written(m));
    held[name] = { read, saved: doc.title, kept: JSON.stringify(doc.code) === JSON.stringify(code) };
  }
  out.code = { given: { doc: JSON.parse(given.body), code: given.read.code, title: given.read.title }, plain: { body: plain.body, code: plain.read.code }, held };
});

// a save on a root the visit has read asks for the listing, the settings file and the index file at once, none waiting on another;
// where the settings file has come to name another index file, that one is read and the one asked for early is not used
await attempt("readsAtOnce", async () => {
  const run = async (elsewhere) => {
    const m = memory(), ROOT = `AT-ONCE-${elsewhere}`, index = (tag) => JSON.stringify({ format: "rauntruth-images/1", tags: { images: { I1: { tags: [tag] } }, folders: {} } });
    const first = m.add({ parent: ROOT, name: IMAGES, ours: true, body: index("first") });
    const settings = m.add({ parent: ROOT, name: sr.SETTINGS, ours: true, body: JSON.stringify({ format: sr.FORMAT, stage: "Develop", index_file: first.id }) });
    await sr.read(m.reader, ROOT, { fresh: true });
    const second = elsewhere ? m.add({ parent: ROOT, name: "another.json", ours: true, body: index("second") }) : null;
    if (second) settings.body = JSON.stringify({ format: sr.FORMAT, stage: "Develop", index_file: second.id });
    m.calls.length = 0;
    let release; const gate = new Promise((ok) => { release = ok; });
    const { all, text } = m.reader;
    Object.assign(m.reader, { all: async (id) => { const v = all(id); await gate; return v; }, text: async (id) => { const v = text(id); await gate; return v; } });
    const saved = sr.writeTags({ onEdited: MERGE, reader: m.reader, writer: m.writer, root: ROOT, doc: (now) => ({ ...now, images: { I1: { tags: [...now.images.I1.tags, "mine"] } } }) });
    await new Promise((ok) => setImmediate(ok));
    const asked = m.calls.map(([k]) => k).sort();
    release(); await saved;
    return { asked, reads: m.calls.filter(([k]) => k === "all" || k === "text").length, tags: JSON.parse((second ?? first).body).tags.images.I1.tags, first: JSON.parse(first.body).tags.images.I1.tags };
  };
  out.readsAtOnce = { same: await run(false), moved: await run(true) };
});

console.log(JSON.stringify(out));
