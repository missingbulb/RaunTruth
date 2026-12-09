// A study's root folder in the remote store (req/shell/data/roles, req/shell/ground-truth/setup, shell/study/one-file):
// the one folder its study.json names, and the one study file in it, which holds the folders under it by id, the study
// index, the tags, the hide and grouping rules, the marks and the stage. Its marks are
// {<image's SHA-256>: {locked: {file, by}}}: the model file the owner locked (req/shell/extractions/lock) by its id in the store, and the
// owner's email; keys of before (gt, official) are kept as they are and read by nothing. A root with no study file has its folders
// found by name; one still holding the settings, index and tags files of before is read as it was and written back as
// one file by the next save. read() is cached a minute per root; every write reads the root afresh and merges into what
// it finds, as two managers may edit at once. reader: all(folder) as [{id, name, folder}], text(id); writer:
// folder(parent, name), create(parent, name, blob), replace(id, blob), share(id) (anyone with the link may view),
// ours(id), trash(id).
"use strict";

export const SETTINGS = "rauntruth-study.json";
export const FORMAT = "rauntruth-study/2";
// the files the study file replaced, read while a root still holds them
const OLD_INDEX = "rauntruth-index.json", OLD_INDEX_FORMAT = "rauntruth-index/1";
const OLD_TAGS = "rauntruth-tags.json", OLD_TAGS_FORMAT = "rauntruth-tags/1";
// the names a folder is found by, lower-cased, best first, while the study file does not name it
const NAMES = { data: ["data"], extractions: ["analysis", "extractions"], previews: ["previews"] };
// the names setup() and previewsFolder() give the folders they make
const MADE = { extractions: "Analysis", previews: "Previews" };
const KEEP_MS = 60e3;
const known = new Map();
// per root, its Literature folder as the root's last listing had it, kept past the minute: null for none
const literatureIn = new Map();

const byName = (items, names) => {
  for (const n of names) {
    const f = items.find((x) => x.folder && x.name.trim().toLowerCase() === n);
    if (f) return f.id;
  }
  return null;
};
const json = (doc) => new Blob([JSON.stringify(doc, null, 1)], { type: "application/json" });
const parsed = async (reader, id) => { try { return JSON.parse(await reader.text(id)); } catch { return null; } };
// the study file's index section as the page uses it, null while there is none or it does not read as one
const indexOf = (d) => (Array.isArray(d?.folders) && Array.isArray(d?.images) ? { built_by: d.built_by ?? null, built_at: d.built_at ?? null, folders: d.folders, images: d.images } : null);
const tagsOf = (d) => ({ images: d?.images && typeof d.images === "object" ? d.images : {}, folders: d?.folders && typeof d.folders === "object" ? d.folders : {} });

// {root, data, extractions, extractionsName, previews, set, file, doc, folders, group, hide, stage, tags, marks, index, old}: the folders under root by id, each null while there is none
// (extractionsName the Analysis folder's name in the root, null where it is not there); set whether the study file named them;
// file its id or null and doc what it holds; folders the listed folders (req/shell/data/folders), the data folder or
// else the root while the file names none; group and hide its grouping tag and hide rules; stage its stage or null;
// tags {images, folders} and marks {} as it holds them; index its study index {folders, images, built_by, built_at}
// or null; old the ids of the index and tags files of before still in the root, {index, tags}, whose contents stand in
// for sections the study file lacks. fresh: read past the minute's copy.
export async function read(reader, root, { fresh = false } = {}) {
  const kept = known.get(root);
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return kept.value;
  const items = await reader.all(root), file = items.find((f) => !f.folder && f.name === SETTINGS) || null;
  const oldIndex = items.find((f) => !f.folder && f.name === OLD_INDEX) || null, oldTags = items.find((f) => !f.folder && f.name === OLD_TAGS) || null;
  const doc = file ? await parsed(reader, file.id) : null;
  // a section the study file lacks is the one the file of before held
  let index = indexOf(doc?.index), tags = doc?.tags ? tagsOf(doc.tags) : null;
  if (!index && oldIndex) { const d = await parsed(reader, oldIndex.id); if (d?.format === OLD_INDEX_FORMAT) index = indexOf(d); }
  if (!tags && oldTags) { const d = await parsed(reader, oldTags.id); if (d?.format === OLD_TAGS_FORMAT) tags = tagsOf(d); }
  // the file names a folder by id, wherever it now lives; the names count only where it names none
  const pick = (k) => doc?.[k] || byName(items, NAMES[k]);
  const data = pick("data"), listed = Array.isArray(doc?.folders) ? doc.folders.filter((id) => typeof id === "string") : null;
  literatureIn.set(root, byName(items, ["literature"]));
  const extractions = pick("extractions");
  const value = { root, data, extractions, extractionsName: items.find((x) => x.id === extractions)?.name ?? null, previews: pick("previews"), set: !!doc?.extractions, file: file?.id ?? null,
    doc, folders: listed || [data || root], index, tags: tags || tagsOf(null), marks: doc?.marks && typeof doc.marks === "object" ? doc.marks : {},
    stage: typeof doc?.stage === "string" ? doc.stage : null, old: { index: oldIndex?.id ?? null, tags: oldTags?.id ?? null },
    group: typeof doc?.group === "string" ? doc.group : null, spacing: spacingOf(doc?.spacing), hide: Array.isArray(doc?.hide) ? doc.hide.filter((t) => typeof t === "string") : [] };
  known.set(root, { at: Date.now(), value });
  return value;
}

// the µm between a stack's slices the study file states (req/setup/z-step), {um, by}, or null where it states none
const spacingOf = (s) => (s && Number.isFinite(s.um) && s.um > 0 ? { um: s.um, by: typeof s.by === "string" ? s.by : null } : null);

// The study file as it is written: what it holds, the sections of the files of before folded in, in the one format.
const whole = (was) => {
  const doc = { ...(was.doc || {}), format: FORMAT };
  if (was.index) doc.index = was.index;
  if (was.doc?.tags || was.old.tags) doc.tags = was.tags;
  return doc;
};

// The study file written once from what change makes of what the root holds now: read afresh, change(doc, was) returning
// the document to write (or changing it in place), a new file when the root has none, then the index and tags files of
// before trashed where the page made them. guard: a study file the page did not make is left alone. Returns read()'s
// answer afresh.
async function save({ reader, writer, root, change, guard = true }) {
  const was = await read(reader, root, { fresh: true });
  if (guard && was.file && !(await writer.ours(was.file))) throw new Error(`The study file, ${SETTINGS} in the study's root, was not made by this page, so the page leaves it alone. Delete it to let the page manage it.`);
  const doc = change(whole(was), was) || {};
  if (was.file) await writer.replace(was.file, json(doc)); else await writer.create(root, SETTINGS, json(doc));
  for (const id of [was.old.index, was.old.tags]) {
    if (!id) continue;
    try { if (await writer.ours(id)) await writer.trash(id); } catch (e) { console.warn("a file of before the one study file was not trashed:", e); }
  }
  known.delete(root);
  return read(reader, root, { fresh: true });
}

// The folders a new study's root must hold, by id, null where it holds none: its Data and Literature, found by name in items, its listing
export const holds = (items) => ({ data: byName(items, NAMES.data), literature: byName(items, ["literature"]) });

// The study file a new study starts with (req/shell/study/request-form), in a root that has none: every key a study file needs, data
// the Data folder's id, by who asked, at when. A study file already in the root is left as it is. Returns whether it was written.
export async function startStudy({ reader, writer, root, data, by, at = new Date() }) {
  if ((await read(reader, root, { fresh: true })).file) return false;
  await save({ reader, writer, root, change: (d) => ({ ...d, data, stage: "Setup", set_by: by, set_at: at.toISOString() }) });
  return true;
}

// The study's Analysis folder made where missing, shared to view by link, and the study file written naming it. by: who set it
// up; at: when. Returns read()'s answer afresh.
export async function setup({ reader, writer, root, by, at = new Date() }) {
  const was = await read(reader, root, { fresh: true });
  const extractions = was.extractions || await writer.folder(root, MADE.extractions);
  await writer.share(extractions);
  return save({ reader, writer, root, guard: false,
    change: (d) => ({ ...d, data: was.data, extractions, set_by: by, set_at: at.toISOString() }) });
}

// The study file's keys in changes written, every other key it holds kept; a new file when the root has none. A study
// file the page did not make is left alone. writer.ours(id): whether the page made the file. Returns read()'s answer
// afresh.
export const setStudy = ({ reader, writer, root, changes }) => save({ reader, writer, root, change: (d) => ({ ...d, ...changes }) });

// The listed folders written into the study file (req/shell/data/folders)
export const setFolders = ({ reader, writer, root, folders }) => setStudy({ reader, writer, root, changes: { folders: [...new Set(folders)] } });

// The marks of the study file changed (req/shell/extractions/lock), in one write that merges into the marks the root holds now:
// changes [{sha, kind, mark: {file, by} | null}], each setting the image's mark of that kind or, with null,
// taking it off; a kind holds one mark per image, so a later change replaces an earlier. A study file the page did not make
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

// The tags in the study file (req/shell/data/tags): {format, images: {id: {tags, description}}, folders: {id: {tags}}},
// empty while there are none, from the read of the minute
export async function readTags(reader, root) {
  const t = (await read(reader, root)).tags;
  return { format: OLD_TAGS_FORMAT, images: t.images, folders: t.folders };
}

// The tags written into the study file from doc ({images, folders}), with the study index too where index is given
// ({folders, images}; by: whose page built it, at: when): one write. "written" when anything differs from the file,
// "same" when nothing does, "not ours" when the study file there is not the page's.
export async function writeStudyData({ reader, writer, root, tags, index, by, at = new Date() }) {
  const was = await read(reader, root, { fresh: true });
  if (was.file && !(await writer.ours(was.file))) return "not ours";
  const held = (d) => JSON.stringify({ folders: d.folders, images: d.images, group: d.group ?? null, hide: d.hide ?? [] });
  const sameIndex = !index || (was.index && held({ ...was.index, group: was.group, hide: was.hide }) === held(index));
  const sameTags = !tags || (!was.old.tags && was.doc?.tags && JSON.stringify(tagsOf(was.doc.tags)) === JSON.stringify(tagsOf(tags)));
  if (sameIndex && sameTags && !was.old.index && !was.old.tags && was.doc?.format === FORMAT) return "same";
  await save({ reader, writer, root, change: (d) => ({ ...d,
    ...(tags ? { tags: { images: tags.images, folders: tags.folders } } : {}),
    ...(index ? { index: { built_by: by, built_at: at.toISOString(), folders: index.folders, images: index.images } } : {}) }) });
  return "written";
}

// The tags written from doc, the study file replaced or made; one the page did not make is left alone
export async function writeTags({ reader, writer, root, doc }) {
  if (await writeStudyData({ reader, writer, root, tags: doc }) === "not ours") {
    throw new Error(`The study file, ${SETTINGS} in the study's root, was not made by this page, so the page leaves it alone. Delete it to let the page manage it.`);
  }
}

// One image's own record in the study file changed (req/shell/data/annotations): its tags, damaged areas and area of interest
// as the tags keep them, and its entry in the study index where the index holds one, in one write, every other key kept.
// own(record): the image's record in the tags ({tags, description, damaged, interest}, each key there only while it holds
// something) as it is to be, from the one there now; entry(entry, was, now): its index entry as it is to be, from the one
// there now and the record before and after. A study file the page did not make is left alone. Returns read()'s answer afresh.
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

// The study index in the study file (req/shell/data/index), {folders, images, group, hide}, or null while there is none
export async function readIndex(reader, root) {
  const s = await read(reader, root);
  return s.index ? { ...s.index, group: s.group, hide: s.hide } : null;
}

// The study index written from index ({folders, images}): "written" when it differs from the one there, "same" when it
// does not, "not ours" when the study file there is not the page's. by: whose page built it; at: when.
export const writeIndex = ({ reader, writer, root, index, by, at }) => writeStudyData({ reader, writer, root, index, by, at });

// a data folder's previews file, in the root's Previews folder, named by the data folder's id
export const previewsName = (folder) => `${folder}.tiff`;

// the root's Previews folder, made when it has none: its id
export async function previewsFolder({ reader, writer, root }) {
  const was = await read(reader, root, { fresh: true });
  if (was.previews) return was.previews;
  const id = await writer.folder(root, MADE.previews);
  known.delete(root);
  return id;
}

// What reads a study's root in the remote store, as the signed-in user where anyone is (req/shell/drive/credentials)
export const rootReader = (remote) => ({ all: (id) => remote.all(id), named: (folder, names) => remote.named(folder, names), text: async (id) => new TextDecoder().decode((await remote.file(id, SETTINGS)).bytes) });

// The study on show's place in the remote store, for the page: remote the store, manifest() the study.
// Its reads are the store's own, as the signed-in user where anyone is (req/shell/drive/credentials).
export function studyPlace(remote, manifest) {
  const reader = rootReader(remote);
  const root = () => remote.study(manifest()).root;
  const settings = async ({ fresh = false } = {}) => (root() ? read(reader, root(), { fresh }) : null);
  // the Previews folder's listing, once a minute at most: {at, folder, items}
  let previews = null;
  return {
    reader, root, settings,
    // the root's Literature folder (req/setup/literature), by id, null for none: from the root's listing the page last made, read only
    // where it has made none
    async literature() {
      if (!root()) return null;
      if (!literatureIn.has(root())) await settings();
      return literatureIn.get(root()) ?? null;
    },
    // the store's entry for a data folder's previews file, null for none, undefined when the store could not say;
    // fresh: read past the minute's copy
    async previewsOf(folder, { fresh = false } = {}) {
      try {
        const s = await settings({ fresh });
        if (!s?.previews) return null;
        if (fresh || !previews || previews.folder !== s.previews || Date.now() - previews.at >= KEEP_MS) previews = { at: Date.now(), folder: s.previews, items: await reader.all(s.previews) };
        return previews.items.find((f) => !f.folder && f.name === previewsName(folder)) || null;
      } catch (e) { console.warn("the study's previews could not be listed:", e); return undefined; }
    },
    // what was written into the root or its Previews folder, read afresh next time
    forgetPreviews() { previews = null; if (root()) known.delete(root()); },
    // the folders Load browses: the listed folders (req/shell/data/folders); [] for a study with no root
    async dataFolders() {
      if (!root()) return [];
      try { return (await settings()).folders; } catch { return [root()]; }
    },
    // the study index (req/shell/data/index), from the study file's read of the minute; null for none or a study with no root
    async index() {
      if (!root()) return null;
      const ix = await readIndex(reader, root());
      remote.indexed(ix?.images);
      return ix;
    },
    // what was written into the study file, read afresh next time
    forgetIndex() { if (root()) known.delete(root()); },
    // {manager, tagger}: whether the store lets the signed-in user write to the root and to the extractions folder
    // (req/shell/data/roles); both false for nobody signed in or a study with no root
    async roles() {
      if (!root() || !remote.signedIn()) return { manager: false, tagger: false };
      const s = await settings().catch(() => null);
      const [manager, tagger] = await Promise.all([remote.canWrite(root()), s?.extractions ? remote.canWrite(s.extractions) : false]);
      return { manager: !!manager, tagger: !!tagger };
    },
  };
}
