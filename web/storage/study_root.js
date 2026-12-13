// A study's root folder in the remote store (req/shell/data/roles, req/shell/study/one-file): the one folder its study.json
// names, and the two files at its top. The settings file holds the folders under it by id, the hide and grouping rules, the
// marks, the stage, the settings the owner changes (req/shell/study/settings) and the id of every other file kept for the
// study: the index file and, per data folder, its previews file and model summary (req/shell/study/reads). The index file
// holds the study index and the tags. Marks are {<image's SHA-256>: {locked: {file, by}}}: the model file the owner locked
// (req/shell/extractions/lock) by its id in the store, and the owner's email; keys of before (gt, official) are kept as they
// are and read by nothing. A root with no settings file has its folders found by name; one whose settings file holds its
// index and tags, or that still holds the index and tags files of before, is read as it was and written back as the two
// files by the next save. read() is kept for the visit per root (req/shell/drive/storage); every write reads the root afresh and merges into what
// it finds, as two managers may edit at once, and its answer is what it wrote, read back from nothing. reader: all(folder) as [{id, name, folder}], text(id), bytes(id) where
// previews are read; writer: folder(parent, name), create(parent, name, blob), replace(id, blob), share(id) (anyone with
// the link may view), ours(id), trash(id), and, where it offers it, together(ids): the files a save writes together.
"use strict";

export const SETTINGS = "rauntruth-study.json";
export const FORMAT = "rauntruth-study/3";
export const IMAGES = "RaunTruth-images.json";
export const IMAGES_FORMAT = "rauntruth-images/1";
export const PREVIEWS = "RaunTruth-previews.tiff";
// the files the settings file replaced, read while a root still holds them
const OLD_INDEX = "rauntruth-index.json", OLD_INDEX_FORMAT = "rauntruth-index/1";
const OLD_TAGS = "rauntruth-tags.json", OLD_TAGS_FORMAT = "rauntruth-tags/1";
// the names a folder is found by, lower-cased, best first, while the settings file does not name it
const NAMES = { data: ["data"] };
const known = new Map();
// per root, the listing of the root and the settings file's document, shared by every read of the visit that needs no more of the
// root than where its folders are
const heads = new Map();
const forget = (root) => { known.delete(root); heads.delete(root); };
// per root, its Literature folder as the root's last listing had it, kept for the visit: null for none
const literatureIn = new Map();
// per root, the values the page selected in place of ones the settings file lacks, and the ids it learned of files the
// settings file does not name yet: both go into the next write of the file, and nothing writes for them alone
const fallbacks = new Map(), learned = new Map();

const byName = (items, names) => {
  for (const n of names) {
    const f = items.find((x) => x.folder && x.name.trim().toLowerCase() === n);
    if (f) return f.id;
  }
  return null;
};
const json = (doc) => new Blob([JSON.stringify(doc, null, 1)], { type: "application/json" });
const parsed = async (reader, id) => { try { return JSON.parse(await reader.text(id)); } catch { return null; } };
const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const idsOf = (v) => Object.fromEntries(Object.entries(plain(v) ?? {}).filter(([, id]) => typeof id === "string"));
// a document's index section as the page uses it, null while there is none or it does not read as one
const indexOf = (d) => (Array.isArray(d?.folders) && Array.isArray(d?.images)
  ? { built_by: d.built_by ?? null, built_at: d.built_at ?? null, folders: d.folders, images: d.images, next: Number.isInteger(d.next) ? d.next : null } : null);
const tagsOf = (d) => ({ images: d?.images && typeof d.images === "object" ? d.images : {}, folders: d?.folders && typeof d.folders === "object" ? d.folders : {} });
const hasTags = (t) => !!t && (Object.keys(t.images ?? {}).length > 0 || Object.keys(t.folders ?? {}).length > 0);

// The images of index numbered: each keeps the number the index it replaces gave its id, or the one it carries, and an image
// with none takes the next, which only grows, so a number is never given twice
function numbered(index, held) {
  if (!index) return index;
  const had = new Map((held?.images ?? []).filter((i) => Number.isInteger(i.n)).map((i) => [i.id, i.n]));
  const mine = (i) => had.get(i.id) ?? (Number.isInteger(i.n) ? i.n : null);
  let next = Math.max(1, held?.next ?? 0, index.next ?? 0, ...index.images.map((i) => (mine(i) ?? 0) + 1), ...[...had.values()].map((n) => n + 1));
  return { ...index, images: index.images.map((i) => ({ ...i, n: mine(i) ?? next++ })), next };
}

// what reads past what the storage layer keeps, where the reader offers that (req/shell/drive/storage)
const past = (reader, fresh) => (fresh && reader.fresh) || reader;
// The root's listing and its settings file's document, read once for every caller of the visit: {items, file, doc}
function readHead(reader, root, fresh) {
  const kept = heads.get(root);
  if (!fresh && kept) return kept.value;
  const r = past(reader, fresh), value = (async () => {
    const items = await r.all(root), file = items.find((f) => !f.folder && f.name === SETTINGS) || null;
    return { items, file, doc: file ? await parsed(r, file.id) : null };
  })();
  heads.set(root, { value });
  value.catch(() => { if (heads.get(root)?.value === value) heads.delete(root); });
  return value;
}

// The folders the settings file names, {data, folders}, with the same pick read() makes of them, from the head alone:
// nothing waits on the index file, the previews or the summaries (req/shell/study/reads)
export async function readFolders(reader, root, { fresh = false } = {}) {
  const { items, doc } = await readHead(reader, root, fresh);
  const pick = (k) => doc?.[k] || byName(items, NAMES[k]);
  const data = pick("data"), listed = Array.isArray(doc?.folders) ? doc.folders.filter((id) => typeof id === "string") : null;
  return { data, folders: listed || [data || root] };
}

// {root, data, file, doc, folders, group, hide, stage, tags, marks, index, old,
// indexFile, legacy, tagsHeld, title, description, article, channels, truth, measures, previewFiles, summaryFiles}: the folders
// under root by id, each null while there is none; file its id or null and
// doc what it holds; folders the listed folders (req/shell/data/folders), the data folder or else the root while the file
// names none; group and hide its grouping tag and hide rules; stage its stage or null; tags {images, folders} and marks {} as
// they are held; index the study index {folders, images, built_by, built_at, next} or null; indexFile the index file's id or
// null; legacy whether the index or tags still sit in the settings file or in the files of before; old the ids of those
// files, {index, tags}, whose contents stand in for sections the settings file lacks. The settings of
// req/shell/study/settings, each null where the file holds none or the fallback has none: title, description, article,
// channels, truth {areas, ring}, measures. previewFiles and summaryFiles the ids it names per data folder, previewShas the SHA-256 it
// holds per previews file's id. Options: fresh reads
// past the visit's copy; fallback the values to give where the file holds none, written by the next ordinary write; previews
// and summaries also read each named previews file's bytes (previewData) and model summary (summaryData), all in one go.
export async function read(reader, root, { fresh = false, fallback, previews = false, summaries = false } = {}) {
  if (fallback) fallbacks.set(root, fallback);
  const kept = known.get(root);
  if (!fresh && kept && (!previews || kept.previews) && (!summaries || kept.summaries)) return withFallback(kept.value, fallbacks.get(root));
  const { items, file, doc } = await readHead(reader, root, fresh);
  reader = past(reader, fresh);
  const oldIndex = items.find((f) => !f.folder && f.name === OLD_INDEX) || null, oldTags = items.find((f) => !f.folder && f.name === OLD_TAGS) || null;
  const indexFile = typeof doc?.index_file === "string" ? doc.index_file : items.find((f) => !f.folder && f.name.toLowerCase() === IMAGES.toLowerCase())?.id ?? null;
  const previewFiles = idsOf(doc?.previews), summaryFiles = idsOf(doc?.summaries), previewShas = idsOf(doc?.preview_shas);
  const inlineIndex = indexOf(doc?.index), inlineTags = !!doc?.tags;
  const attempt = async (run) => { try { return await run(); } catch { return null; } };
  // every file the settings file names is asked for at once, none waiting on another's contents
  const [held, formerIndex, formerTags, previewData, summaryData] = await Promise.all([
    indexFile ? parsed(reader, indexFile) : null,
    !inlineIndex && !indexFile && oldIndex ? parsed(reader, oldIndex.id) : null,
    !inlineTags && !indexFile && oldTags ? parsed(reader, oldTags.id) : null,
    previews ? Promise.all(Object.entries(previewFiles).map(async ([folder, id]) => [folder, await attempt(() => reader.bytes(id))])).then(Object.fromEntries) : null,
    summaries ? Promise.all(Object.entries(summaryFiles).map(async ([folder, id]) => [folder, await parsed(reader, id)])).then(Object.fromEntries) : null,
  ]);
  let index = indexOf(held) || inlineIndex, tags = held?.tags ? tagsOf(held.tags) : doc?.tags ? tagsOf(doc.tags) : null;
  if (!index && formerIndex?.format === OLD_INDEX_FORMAT) index = indexOf(formerIndex);
  if (!tags && formerTags?.format === OLD_TAGS_FORMAT) tags = tagsOf(formerTags);
  // the settings file names a folder by id, wherever it now lives; the names count only where it names none
  const pick = (k) => doc?.[k] || byName(items, NAMES[k]);
  const data = pick("data"), listed = Array.isArray(doc?.folders) ? doc.folders.filter((id) => typeof id === "string") : null;
  literatureIn.set(root, byName(items, ["literature"]));
  const text = (v) => (typeof v === "string" ? v : null);
  const value = { root, data, file: file?.id ?? null,
    doc, folders: listed || [data || root], index, tags: tags || tagsOf(null), tagsHeld: !!tags, marks: doc?.marks && typeof doc.marks === "object" ? doc.marks : {},
    stage: typeof doc?.stage === "string" ? doc.stage : null, old: { index: oldIndex?.id ?? null, tags: oldTags?.id ?? null }, indexFile,
    legacy: !!(inlineIndex || inlineTags || doc?.index || doc?.tags || oldIndex || oldTags),
    group: typeof doc?.group === "string" ? doc.group : null, spacing: spacingOf(doc?.spacing), hide: Array.isArray(doc?.hide) ? doc.hide.filter((t) => typeof t === "string") : [],
    title: text(doc?.title), description: text(doc?.description), article: text(doc?.article), channels: Array.isArray(doc?.channels) ? doc.channels : null,
    truth: { areas: doc?.truth?.areas ?? null, ring: doc?.truth?.ring ?? null }, measures: plain(doc?.measures), previewFiles, summaryFiles, previewShas,
    ...(previewData ? { previewData } : {}), ...(summaryData ? { summaryData } : {}) };
  known.set(root, { value, previews, summaries });
  return withFallback(value, fallbacks.get(root));
}

// the settings value with each key the file lacks given the fallback's
function withFallback(value, fallback) {
  if (!fallback) return value;
  const out = { ...value, truth: { ...value.truth } };
  for (const k of ["title", "description", "article", "channels", "measures"]) if (out[k] == null && fallback[k] != null) out[k] = fallback[k];
  for (const k of ["areas", "ring"]) if (out.truth[k] == null && fallback.truth?.[k] != null) out.truth[k] = fallback.truth[k];
  return out;
}

// the µm between a stack's slices the study file states (req/setup/z-step), {um, by}, or null where it states none
const spacingOf = (s) => (s && Number.isFinite(s.um) && s.um > 0 ? { um: s.um, by: typeof s.by === "string" ? s.by : null } : null);

// The settings file's document as the next ordinary write has it: what the root holds, with the values the page selected where
// the file lacks them and the ids it learned of files the file does not name
function settled(doc, root) {
  const out = { ...doc }, fallback = fallbacks.get(root), names = learned.get(root);
  for (const k of ["title", "description", "article", "channels", "measures"]) if (out[k] == null && fallback?.[k] != null) out[k] = fallback[k];
  for (const k of ["areas", "ring"]) if (out.truth?.[k] == null && fallback?.truth?.[k] != null) out.truth = { ...out.truth, [k]: fallback.truth[k] };
  for (const [key, ids] of Object.entries(names ?? {})) if (Object.keys(ids).length) out[key] = { ...out[key], ...ids };
  return out;
}

// the index file shared by link, as readers with no sign-in need it (req/shell/study/one-file); a refusal is told and the file
// shared by the next ordinary write that finds it unshared
const shared = async (writer, root, id) => { try { await writer.share(id); sharedIndex.set(root, id); } catch (e) { console.warn("the index file was not shared by link:", e); } };
// per root, the index file known this visit to be shared by link, so that it is asked of once
const sharedIndex = new Map();

// The document a save changes: the settings file's, the index and tags it keeps, the index and tags files of before folded in,
// in the one format.
const whole = (was) => {
  const doc = { ...was.doc, format: FORMAT };
  delete doc.index_file; delete doc.index; delete doc.tags;
  if (was.index) doc.index = was.index;
  if (was.tagsHeld) doc.tags = was.tags;
  return doc;
};

// the index file's document from the study index and the tags
const imagesDocument = (index, tags) => ({ format: IMAGES_FORMAT,
  ...(index ? { built_by: index.built_by ?? null, built_at: index.built_at ?? null, folders: index.folders, images: index.images, next: index.next } : {}),
  tags: tagsOf(tags) });

// The settings file written once from what the changes asked for make of what the root holds now: read afresh, each change(doc,
// was) returning the document to write (or changing it in place), in the order asked, whose index and tags go to the index file,
// written first where it changed, a new file when the root has none. The index and tags files of before are trashed where the page
// made them. guard: a settings file the page did not make is left alone. Returns read()'s answer from what was written.
// Each save reads the files and writes them whole, so two at once would each undo the other's change: one runs at a time per root,
// and the saves asked for while it runs go out together, as one more write (req/shell/drive/storage).
const NOT_OURS = `The study file, ${SETTINGS} in the study's root, was not made by this page, so the page leaves it alone. Delete it to let the page manage it.`;
// per root, the saves waiting for the one under way, [{reader, writer, root, change, guard, ok, fail}], and whether one is under way
const waiting = new Map(), running = new Set();
function inTurn(item) {
  return new Promise((ok, fail) => {
    const root = item.root;
    waiting.set(root, [...(waiting.get(root) ?? []), { ...item, ok, fail }]);
    if (running.has(root)) return;
    running.add(root);
    (async () => {
      for (let batch; (batch = waiting.get(root)); ) { waiting.delete(root); await saveNow(batch); }
      running.delete(root);
    })();
  });
}
const save = (args) => inTurn(args);
// per writer, whether the page made each file, as the store said: that never changes, so it is asked once
const made = new WeakMap();
const madeBy = (writer) => { if (!made.has(writer)) made.set(writer, new Map()); return made.get(writer); };
const madeHere = async (writer, id) => { const m = madeBy(writer); if (!m.has(id)) m.set(id, await writer.ours(id)); return m.get(id); };
async function saveNow(batch) {
  const { reader, writer, root } = batch[0];
  try {
    const was = await read(reader, root, { fresh: true });
    const theirs = was.file && !(await madeHere(writer, was.file));
    // each change in turn, the ones on a file the page did not make refused, or told so where they asked to be
    const start = whole(was), before = JSON.stringify([start.index ?? null, start.tags ?? null]), settledOn = new Map();
    let d = start, any = false;
    for (const it of batch) {
      if (theirs && it.guard !== false) { settledOn.set(it, { error: new Error(NOT_OURS) }); continue; }
      if (theirs) { settledOn.set(it, { value: "not ours" }); continue; }
      // null: nothing to change, as a write of the study data that finds it the same says
      const draft = structuredClone(d), next = it.change(draft, was);
      if (next === null) { settledOn.set(it, { value: "same" }); continue; }
      d = next || draft; any = true; settledOn.set(it, { written: true });
    }
    let answer = null;
    if (any) answer = await write({ reader, writer, root, was, doc: d, before });
    for (const it of batch) {
      const s = settledOn.get(it);
      if (s.error) it.fail(s.error);
      else if (s.written) it.ok(it.result ?? answer);
      else it.ok(s.value);
    }
  } catch (e) { for (const it of batch) it.fail(e); }
}
// the files written from the document a save made of what the root held (was), and read()'s answer from what was written
async function write({ reader, writer, root, was, doc: changedDoc, before }) {
  const { index: changed, tags, ...rest } = changedDoc;
  delete rest.index_file;
  const index = numbered(changed, was.index);
  let indexFile = was.indexFile, indexBody = null;
  writer.together?.([was.file, indexFile]);
  const items = [...(await readHead(reader, root, false)).items];
  if ((index || hasTags(tags) || indexFile) && (was.legacy || !indexFile || JSON.stringify([index ?? null, tags ?? null]) !== before)) {
    indexBody = JSON.stringify(imagesDocument(index, tags), null, 1);
    const body = new Blob([indexBody], { type: "application/json" });
    if (indexFile) await writer.replace(indexFile, body);
    else {
      indexFile = (await writer.create(root, IMAGES, body)).id; await shared(writer, root, indexFile);
      items.push({ id: indexFile, name: IMAGES, folder: false });
    }
  }
  if (was.indexFile && reader.publicly && sharedIndex.get(root) !== was.indexFile) {
    const open = await reader.publicly(was.indexFile).catch(() => null);
    if (open === false) await shared(writer, root, was.indexFile); else if (open) sharedIndex.set(root, was.indexFile);
  }
  const doc = settled({ ...rest, ...(indexFile ? { index_file: indexFile } : {}), format: FORMAT }, root);
  let file = was.file ? { id: was.file } : null;
  if (was.file) await writer.replace(was.file, json(doc));
  else {
    file = { id: (await writer.create(root, SETTINGS, json(doc))).id, name: SETTINGS, folder: false };
    madeBy(writer).set(file.id, true); items.push(file);
  }
  learned.delete(root);
  const gone = [];
  for (const id of [was.old.index, was.old.tags]) {
    if (!id) continue;
    try { if (await madeHere(writer, id)) { await writer.trash(id); gone.push(id); } } catch (e) { console.warn("a file of before the two study files was not trashed:", e); }
  }
  // the root as the writes left it, read from nothing: its listing, the settings file and the index file as written
  const listing = items.filter((f) => !gone.includes(f.id)), fileEntry = listing.find((f) => f.id === file.id) ?? null;
  forget(root);
  heads.set(root, { value: Promise.resolve({ items: listing, file: fileEntry, doc: JSON.parse(JSON.stringify(doc)) }) });
  const written = { ...reader, text: async (id) => (id === indexFile && indexBody != null ? indexBody : reader.text(id)) };
  return read(written, root);
}

// The id of a data folder's previews file, or of its model summary, learned where the settings file does not name it: put in
// the settings file by its next ordinary write, whoever makes it (req/shell/study/settings)
const learn = (key) => (root, folder, id) => { const now = learned.get(root) ?? {}; learned.set(root, { ...now, [key]: { ...now[key], [folder]: id } }); };
export const nameSummary = learn("summaries");
// sha: the previews file's SHA-256 where known, kept by the file's id, by which a page that lists no folder knows its kept copy
const previewsId = learn("previews"), previewsSha = learn("preview_shas");
export const namePreviews = (root, folder, id, sha) => { previewsId(root, folder, id); if (sha) previewsSha(root, id, sha); };

// The folders a new study's root must hold, by id, null where it holds none: its Data and Literature, found by name in items, its listing
export const holds = (items) => ({ data: byName(items, NAMES.data), literature: byName(items, ["literature"]) });

// The study file a new study starts with (req/shell/study/request-form), in a root that has none: every key a study file needs, data
// the Data folder's id, by who asked, at when. A study file already in the root is left as it is. Returns whether it was written.
export async function startStudy({ reader, writer, root, data, by, at = new Date() }) {
  if ((await read(reader, root, { fresh: true })).file) return false;
  await save({ reader, writer, root, change: (d) => ({ ...d, data, stage: "Setup", set_by: by, set_at: at.toISOString() }) });
  return true;
}

// The settings file's keys in changes written, every other key it holds kept; a new file when the root has none. A settings
// file the page did not make is left alone. writer.ours(id): whether the page made the file. Returns read()'s answer afresh.
export const setStudy = ({ reader, writer, root, changes }) => save({ reader, writer, root, change: (d) => ({ ...d, ...changes }) });

// The listed folders written into the settings file (req/shell/data/folders)
export const setFolders = ({ reader, writer, root, folders }) => setStudy({ reader, writer, root, changes: { folders: [...new Set(folders)] } });

// The marks of the settings file changed (req/shell/extractions/lock), in one write that merges into the marks the root holds now:
// changes [{sha, kind, mark: {file, by} | null}], each setting the image's mark of that kind or, with null,
// taking it off; a kind holds one mark per image, so a later change replaces an earlier. A settings file the page did not make
// is left alone. Returns read()'s answer afresh.
export function writeMarks({ reader, writer, root, changes }) {
  return save({ reader, writer, root, change: (d) => {
    const marks = { ...(d.marks && typeof d.marks === "object" ? d.marks : {}) };
    for (const { sha, kind, mark } of changes) {
      const one = { ...(typeof marks[sha] === "object" && marks[sha] ? marks[sha] : {}) };
      if (mark) one[kind] = { file: mark.file, by: mark.by ?? null }; else delete one[kind];
      if (Object.keys(one).length) marks[sha] = one; else delete marks[sha];
    }
    return { ...d, marks };
  } });
}

// The tags in the index file (req/shell/data/tags): {format, images: {id: {tags, description}}, folders: {id: {tags}}},
// empty while there are none, from the read of the visit
export async function readTags(reader, root) {
  const t = (await read(reader, root)).tags;
  return { format: OLD_TAGS_FORMAT, images: t.images, folders: t.folders };
}

// the keys of an index entry the page computes from the listing and the tags: every other key is carried through a rebuild
const COMPUTED = new Set(["id", "name", "folder", "path", "size", "sha", "modified", "ets", "tags", "description", "damaged", "interest", "n"]);

// The tags written into the index file from doc ({images, folders}), with the study index too where index is given
// ({folders, images}; by: whose page built it, at: when): one write of each file that changed. "written" when anything differs
// from what is held, "same" when nothing does, "not ours" when the settings file there is not the page's.
export function writeStudyData({ reader, writer, root, tags, index: computed, by, at = new Date() }) {
  const change = (d, was) => {
    // what an entry carries beside what the page computes for it (`requested`, and what a later page adds) stays with it
    const extras = new Map((d.index?.images ?? []).map((i) => [i.id, Object.fromEntries(Object.entries(i).filter(([k]) => !COMPUTED.has(k)))]));
    const index = computed && { ...computed, images: computed.images.map((i) => ({ ...i, ...extras.get(i.id) })) };
    const held = (x) => JSON.stringify({ folders: x.folders, images: x.images.map(({ n, ...i }) => i), group: x.group ?? null, hide: x.hide ?? [] });
    const sameIndex = !index || (d.index && d.index.images.every((i) => Number.isInteger(i.n)) && held({ ...d.index, group: d.group, hide: d.hide }) === held(index));
    const sameTags = !tags || (d.tags && JSON.stringify(tagsOf(d.tags)) === JSON.stringify(tagsOf(tags)));
    if (sameIndex && sameTags && !was.legacy && was.doc?.format === FORMAT) return null;
    return { ...d,
      ...(tags ? { tags: { images: tags.images, folders: tags.folders } } : {}),
      ...(index ? { index: { built_by: by, built_at: at.toISOString(), folders: index.folders, images: index.images } } : {}) };
  };
  return inTurn({ reader, writer, root, change, guard: false, result: "written" });
}

// The tags written from doc, the index file replaced or made; a settings file the page did not make is left alone
export async function writeTags({ reader, writer, root, doc }) {
  if (await writeStudyData({ reader, writer, root, tags: doc }) === "not ours") {
    throw new Error(`The study file, ${SETTINGS} in the study's root, was not made by this page, so the page leaves it alone. Delete it to let the page manage it.`);
  }
}

// One image's own record in the index file changed (req/shell/data/annotations): its tags, damaged areas and area of interest
// as the tags keep them, and its entry in the study index where the index holds one, in one write, every other key kept.
// own(record): the image's record in the tags ({tags, description, damaged, interest}, each key there only while it holds
// something) as it is to be, from the one there now; entry(entry, was, now): its index entry as it is to be, from the one
// there now and the record before and after. A settings file the page did not make is left alone. Returns read()'s answer afresh.
export function writeImage({ reader, writer, root, id, own, entry }) {
  return save({ reader, writer, root, change: (d) => {
    const tags = tagsOf(d.tags), images = { ...tags.images }, was = images[id] || {}, now = { ...own({ ...was }) };
    for (const k of ["tags", "damaged", "interest"]) if (!now[k]?.length) delete now[k];
    if (!now.description) delete now.description;
    if (Object.keys(now).length) images[id] = now; else delete images[id];
    const out = { ...d, tags: { images, folders: tags.folders } };
    if (d.index?.images?.some((i) => i.id === id)) out.index = { ...d.index, images: d.index.images.map((i) => (i.id === id ? entry({ ...i }, was, now) : i)) };
    return out;
  } });
}

// A model asked for each of the images with an id in ids (req/setup/batch): their index entries given `requested: true`, in one write that
// leaves every other key of the entry as it is. Returns read()'s answer afresh.
export function writeRequested({ reader, writer, root, ids }) {
  const asked = new Set(ids);
  return save({ reader, writer, root, change: (d) => (d.index ? { ...d, index: { ...d.index, images: d.index.images.map((i) => (asked.has(i.id) ? { ...i, requested: true } : i)) } } : d) });
}

// The study index in the index file (req/shell/data/index), {folders, images, group, hide}, or null while there is none. fresh: the
// index file read again by the id the settings file gave, where the visit's copy would otherwise answer, and the settings file
// with it where that copy names none (req/shell/drive/dialog); an index file that cannot be read leaves the copy
export async function readIndex(reader, root, { fresh = false } = {}) {
  const kept = known.get(root), cached = !!kept;
  // a settings file naming no index file may have been given one since: it is read again with the index
  const s = await read(reader, root, { fresh: fresh && cached && !kept.value.indexFile });
  if (fresh && cached && kept.value.indexFile) {
    const held = await parsed(past(reader, true), s.indexFile), index = indexOf(held);
    if (index) {
      kept.value = { ...kept.value, index, ...(held.tags ? { tags: tagsOf(held.tags), tagsHeld: true } : {}) };
      return { ...index, group: s.group, hide: s.hide };
    }
  }
  return s.index ? { ...s.index, group: s.group, hide: s.hide } : null;
}

// The study index written from index ({folders, images}): "written" when it differs from the one there, "same" when it
// does not, "not ours" when the settings file there is not the page's. by: whose page built it; at: when.
export const writeIndex = ({ reader, writer, root, index, by, at }) => writeStudyData({ reader, writer, root, index, by, at });

// What reads a study's root in the remote store, as the signed-in user where anyone is (req/shell/drive/credentials)
// (req/shell/drive/storage): fresh, the same reads past what the storage layer keeps, for a write that merges into what is there now
const readsOf = (r) => ({ all: (id) => r.all(id), named: (folder, names) => r.named(folder, names), text: async (id) => new TextDecoder().decode((await r.file(id, SETTINGS)).bytes),
  bytes: async (id) => (await r.file(id, PREVIEWS)).bytes, publicly: (id) => r.publicly(id) });
export const rootReader = (remote) => ({ ...readsOf(remote), ...(remote.fresh ? { fresh: readsOf(remote.fresh) } : {}) });

// The study on show's place in the remote store, for the page: remote the store, manifest() the study.
// Its reads are the store's own, as the signed-in user where anyone is (req/shell/drive/credentials).
export function studyPlace(remote, manifest) {
  const reader = rootReader(remote);
  const root = () => remote.study(manifest()).root;
  const settings = async (options = {}) => (root() ? read(reader, root(), options) : null);
  const folders = async (options = {}) => (root() ? readFolders(reader, root(), options) : null);
  return {
    reader, root, settings,
    // the root's Literature folder (req/setup/literature), by id, null for none: from the root's listing the page last made, read only
    // where it has made none
    async literature() {
      if (!root()) return null;
      if (!literatureIn.has(root())) await settings();
      return literatureIn.get(root()) ?? null;
    },
    // the store's entry for a data folder's previews file, null for none, undefined when the store could not say: the file
    // the settings file names, with no listing (req/shell/drive/previews); where it names none, the one in listed, a listing
    // of the folder the page made anyway, which the next ordinary write of the settings file then names; with neither, none.
    // fresh: read past the visit's copy
    async previewsOf(folder, { fresh = false, listed } = {}) {
      try {
        const s = await settings({ fresh }), id = s?.previewFiles?.[folder];
        if (id) return listed?.find((f) => f.id === id) ?? { id, name: PREVIEWS, folder: false, sha: s.previewShas?.[id] ?? null };
        const found = listed?.find((f) => !f.folder && f.name.toLowerCase() === PREVIEWS.toLowerCase()) ?? null;
        if (found) namePreviews(root(), folder, found.id, found.sha);
        return found;
      } catch (e) { console.warn("the study's previews could not be found:", e); return undefined; }
    },
    // the ids of a data folder's previews file and model summary, for the next ordinary write of the settings file to name
    namePreviews: (folder, id, sha) => namePreviews(root(), folder, id, sha),
    nameSummary: (folder, id) => nameSummary(root(), folder, id),
    // what was written into the root or beside its images, read afresh next time
    forgetPreviews() { if (root()) forget(root()); },
    // the folders Load browses: the listed folders (req/shell/data/folders); [] for a study with no root
    async dataFolders() {
      if (!root()) return [];
      try { return (await settings()).folders; } catch { return [root()]; }
    },
    // the study index (req/shell/data/index), from the index file's read of the visit, or read again where fresh; null for none
    // or a study with no root
    async index({ fresh = false } = {}) {
      if (!root()) return null;
      const ix = await readIndex(reader, root(), { fresh });
      remote.indexed(ix?.images);
      return ix;
    },
    // what was written into the settings or index file, read afresh next time
    forgetIndex() { if (root()) forget(root()); },
    // {manager, tagger}: whether the store lets the signed-in user write to the root and to every listed folder, all asked in one
    // request (req/shell/data/roles); both false for nobody signed in or a study with no root
    async roles() {
      if (!root() || !remote.signedIn()) return { manager: false, tagger: false };
      const listed = (await folders().catch(() => null))?.folders ?? [], asked = [...new Set([root(), ...listed])];
      const answers = await remote.canWrite(asked), may = new Map(asked.map((id, k) => [id, !!answers[k]]));
      return { manager: may.get(root()), tagger: listed.length > 0 && listed.every((id) => may.get(id)) };
    },
  };
}
