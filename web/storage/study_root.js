// A study's root folder in the remote store (req/shell/data/roles, req/shell/study/one-file): the one folder its study.json
// names, and the two files at its top. The settings file holds the folders under it by id, the hide rules, the
// marks, the stage, the settings the owner changes (req/shell/study/settings) and the id of every other file kept for the
// study: the index file and, per data folder, its previews file and model summary (req/shell/study/reads). The index file
// holds the study index and the tags. Marks are {<image's SHA-256>: {locked: {file, by, sha256}}}: the model file the owner locked
// (req/shell/extractions/lock) by its id in the store, the owner's email and the file's SHA-256 as locked, where the store gave
// one; a save keeps no other key. A root with no settings file has its folders found by name. read() is kept for the visit per root (req/shell/drive/storage); every write reads the root afresh and merges into what
// it finds, as two managers may edit at once, and its answer is what it wrote, read back from nothing. reader: all(folder) as [{id, name, folder}], text(id), bytes(id) where
// previews are read; writer: folder(parent, name), create(parent, name, blob), replace(id, blob), share(id) (anyone with
// the link may view), ours(id), and, where it offers it, together(ids): the files a save writes together.
"use strict";
import { reapply } from "../formats/save_policy.js";
import { lookSetOf } from "../formats/looks.js";
import { locksOf } from "../formats/marks.js";
import { AT_ONCE, limiter } from "./in_flight.js";
import { checkOf } from "./contents_check.js";
import { TRIES, beginSave, leaveFile, copyFrom, copyOf, countingCopy, dropCopy, finishSaves, keepCopy, putOver, reread, setCopy } from "./chained_saves.js";
import { rulesWithoutHidden, withoutHidden } from "../formats/tags.js";
/** @import { Override, Reapply, Rebuild, Refuse, SavePolicy } from "../formats/save_policy.js" */
/** @import { NamedEntry, Seen, StoreFile, StoreManifest, StoreStudy, ReadOutcome, Written as StoreWritten } from "./store_contract.js" */
import { Answer, Pending, ok, refusalOf, now } from "./outcomes.js";
/** @import { Ok, Unknown, Missing, Denied, Changed, Refusal } from "./outcomes.js" */
/**
 * What a save of the study's files can meet (req/shell/drive/outcomes): changed where the settings file the page read is in
 * the root no more under its name though its id still answers (renamed or moved in the store), denied not-ours where the page
 * did not make it
 * @template T
 * @typedef {Ok<T> | Missing | Denied | Changed | Unknown} SaveOutcome
 */
/** @import { StudyChannel } from "../formats/channels.js" */

/**
 * Any other keys, which the page carries as they are
 * @typedef {Record<string, unknown>} OtherKeys
 */
/**
 * An entry of a folder's listing, as a root is read by
 * @typedef {{ id: string, name: string, folder: boolean, sha?: string | null, check?: string | null } & Seen} ListedItem
 */
/**
 * What reads a study's root
 * exists(id): whether a file the page read by its id is still there, not in the store's bin; revisions(id), revision(id, revision): a
 * file's past versions, and what it held then; held: the reads are of the copies the visit holds
 * @typedef {{ all(id: string): Promise<ListedItem[]>, named(folder: string, names: readonly string[]): Promise<NamedEntry[]>, text(id: string): Promise<string>, bytes(id: string): Promise<ArrayBuffer>, publicly?(id: string): Promise<boolean | null>, guess?(id: string): Promise<void>, exists?(id: string): Promise<boolean>, kind?: string, revisions?(id: string): Promise<string[]>, revision?(id: string, revision: string): Promise<string>, held?: boolean }} RootReads
 */
/**
 * fresh: the same reads past what the storage layer keeps
 * @typedef {RootReads & { fresh?: RootReads }} RootReader
 */
/**
 * What writes into a study's root: the storage layer's writer; unasked: for a write the page makes by itself, which asks nothing of the
 * person and is refused where the store would ask
 * @typedef {{ create(parent: string, name: string, blob: Blob, options: { again: true }): Pending<ReadOutcome<StoreWritten> | Changed>, replace(id: string, blob: Blob, options: { onEdited: SavePolicy }): Pending<ReadOutcome<StoreWritten>>, share(id: string): Pending<ReadOutcome<string | void>>, ours(id: string): Pending<ReadOutcome<boolean>>, trash(id: string): Pending<ReadOutcome<void>>, together?(ids: (string | null)[]): void, unasked?: boolean }} RootWriter
 */
/**
 * An image in the study index; n its number, which no other image of the study is ever given
 * @typedef {{ id: string, name: string, folder: string, path: string[], size: number | null, sha: string | null, modified: string | null, ets?: string, tags: string[], description?: string, n?: number, requested?: boolean, hidden?: boolean } & OtherKeys} IndexImage
 */
/**
 * @typedef {{ id: string, name: string }} IndexFolder
 * @typedef {{ built_by: string | null, built_at: string | null, folders: IndexFolder[], images: IndexImage[], next: number | null }} StudyIndex
 */
/**
 * The study index as the page builds it, to be written
 * @typedef {{ folders: IndexFolder[], images: IndexImage[], hide?: string[] }} BuiltIndex
 */
/**
 * The study index as read, with the settings file's hide rules
 * @typedef {StudyIndex & { hide: string[] }} ReadIndex
 */
/**
 * An image's own record in the tags, each key there only while it holds something; hidden_tags its hidden tags
 * (req/shell/data/hidden-tags)
 * @typedef {{ tags?: string[], hidden_tags?: string[], description?: string, hidden?: boolean }} ImageRecord
 */
/**
 * @typedef {{ tags?: string[], hidden_tags?: string[] }} FolderRecord
 * @typedef {{ images: Record<string, ImageRecord>, folders: Record<string, FolderRecord> }} StudyTags
 * @typedef {StudyTags & { format: string }} TagsDocument
 */
/**
 * A mark on an image: the model file the owner locked, by its id in the store, and the owner's email
 * @typedef {{ file: string, by: string | null }} Mark
 */
/**
 * Marks by the image's SHA-256, then by kind: the lock alone
 * @typedef {Record<string, Record<string, Mark>>} Marks
 */
/** @typedef {{ sha: string, kind: string, mark: { file: string, by?: string | null, sha256?: string | null } | null }} MarkChange */
/**
 * The µm between a stack's slices the study file states, and who set it
 * @typedef {{ um: number, by: string | null }} Spacing
 */
/** @typedef {{ areas: number | null, ring: string | null }} Truth */
/** @import { LookSet } from "../formats/looks.js" */
/**
 * The study's hide rules (req/shell/data/hidden)
 * @typedef {{ hide: string[] }} Look
 */
/**
 * The study's measures, their titles by key
 * @typedef {Record<string, string>} Measures
 */
/**
 * The settings file's document as the page writes it; a key it does not know is kept as it is
 * The index section a document holds; next the number the next image is given
 * @typedef {{ built_by?: string | null, built_at?: string | null, folders: IndexFolder[], images: IndexImage[], next?: number | null }} IndexSection
 */
/** @typedef {{ format?: string, data?: string | null, folders?: string[], index_file?: string, index?: IndexSection, tags?: StudyTags, marks?: Marks, stage?: string, set_by?: string | null, set_at?: string, show_article?: boolean, group?: string | null, hide?: string[], spacing?: Spacing | null, code?: unknown, title?: string, description?: string, article?: string, channels?: StudyChannel[], truth?: Partial<Truth> & OtherKeys, measures?: Measures, previews?: Record<string, string>, summaries?: Record<string, string>, preview_shas?: Record<string, string>, [key: string]: unknown }} SettingsDoc */
/**
 * The index file's document
 * @typedef {{ format?: string, built_by?: string | null, built_at?: string | null, folders?: IndexFolder[], images?: IndexImage[], next?: number, tags?: StudyTags }} ImagesDoc
 */
/**
 * The values the page selects where the settings file holds none
 * @typedef {{ title?: string | null, description?: string | null, article?: string | null, channels?: StudyChannel[] | null, measures?: Measures | null, truth?: Partial<Truth> & OtherKeys, areas_by?: AreasBy | null } & OtherKeys} Fallback
 */
/**
 * The study as its root holds it (read())
 * @typedef {{ root: string, data: string | null, file: string | null, doc: SettingsDoc | null, folders: string[], index: StudyIndex | null, tags: StudyTags, tagsHeld: boolean, marks: Marks, stage: string | null, code: string | null, indexFile: string | null, spacing: Spacing | null, hide: string[], title: string | null, description: string | null, article: string | null, showArticle: boolean, channels: StudyChannel[] | null, truth: Truth, measures: Measures | null, areasBy: AreasBy | null, looks: LookSet, previewFiles: Record<string, string>, summaryFiles: Record<string, string>, previewShas: Record<string, string>, previewData?: Record<string, ArrayBuffer | null>, summaryData?: Record<string, unknown> }} StudySettings
 */
/** @typedef {{ fresh?: boolean, fallback?: Fallback, previews?: boolean, summaries?: boolean, sure?: boolean }} ReadOptions */
// who marks an image's areas (req/shell/study/settings): those who manage the study alone, or anyone who may save to its data folders too
/** @typedef {"owner" | "taggers"} AreasBy */
/**
 * The root's listing and its settings file's document
 * @typedef {{ items: ListedItem[], file: ListedItem | null, doc: SettingsDoc | null }} Head
 */
/**
 * What a save reads and writes with
 * @typedef {{ reader: RootReader, writer: RootWriter, root: string }} Place
 */
/**
 * A change a save makes of the settings file's document: the document to write, or null for nothing to change
 * @typedef {(doc: SettingsDoc, was: StudySettings) => SettingsDoc | null | undefined} Change
 */
/** @typedef {"written" | "same" | "not ours"} Written */
/**
 * Keys of the settings file to write, each given what the page showed there; or none, the save naming the files learned of
 * @typedef {{ changes: SettingsDoc, onEdited: Refuse | Override } | { changes: Record<string, never>, onEdited: Reapply }} SettingsChange
 */
/** @typedef {{ add?: readonly string[], drop?: readonly string[], onEdited: Reapply }} FoldersChange */
/**
 * A folder's previews file as a listing gives it
 * @typedef {{ id: string, name: string, folder: boolean, sha?: string | null, check?: string | null }} ListedPreviews
 */
/**
 * A save asked for: guard false for one that answers "not ours" rather than fail where the page did not make the settings file;
 * result what it answers once written, else read()'s answer; onEdited: what its caller does about an edit made elsewhere, none for a
 * study's first file
 * @typedef {Place & { change: Change, onEdited?: SavePolicy, guard?: boolean, result?: Written }} Save
 */
/**
 * @typedef {Save & { ok: (answer: StudySettings | Written) => void, fail: (error: unknown) => void }} Waiting
 * @typedef {{ error?: Error, value?: Written, written?: boolean }} Settled
 */
/**
 * The store's reads a root is read through (the storage layer)
 * @typedef {{ all(id: string): Pending<ReadOutcome<ListedItem[]>>, named(folder: string, names: readonly string[]): Pending<ReadOutcome<NamedEntry[]>>, file(id: string, name: string): Pending<ReadOutcome<StoreFile>>, guess?(id: string, name: string): Pending<ReadOutcome<StoreFile>>, publicly(id: string): Pending<ReadOutcome<boolean | null>>, kind?: string, name?(id: string): Pending<ReadOutcome<string>>, revisions?(id: string): Pending<ReadOutcome<string[]>>, revision?(id: string, revision: string): Pending<ReadOutcome<ArrayBuffer>> }} ReadingStore
 */
/**
 * The store a study's place is in (the storage layer)
 * @typedef {ReadingStore & { fresh?: ReadingStore, study(m: StoreManifest | null): StoreStudy, indexed(images: IndexImage[] | undefined): void, signedIn(): boolean, canWrite(ids: readonly string[]): Pending<ReadOutcome<(boolean | null)[]>>, label?: string }} PlaceStore
 */

export const SETTINGS = "rauntruth-study.json";
export const FORMAT = "rauntruth-study/3";
export const IMAGES = "RaunTruth-images.json";
export const IMAGES_FORMAT = "rauntruth-images/1";
export const PREVIEWS = "RaunTruth-previews.tiff";
const TAGS_FORMAT = "rauntruth-tags/1";
// the names a folder is found by, lower-cased, best first, while the settings file does not name it
const NAMES = { data: ["data"] };
/** @type {Map<string, { value: StudySettings, previews: boolean, summaries: boolean }>} */
const known = new Map();
// per root, the settings file a read last found there, kept past a read that no longer finds it by its name until the store
// says it is gone: a save asks it by that id rather than make a second one beside it (req/shell/drive/outcomes)
/** @type {Map<string, string>} */
const settingsSeen = new Map();
// per root, the listing of the root and the settings file's document, shared by every read of the visit that needs no more of the
// root than where its folders are
/** @type {Map<string, { value: Promise<Head> }>} */
const heads = new Map();
/** @param {string} root */
const forget = (root) => { known.delete(root); heads.delete(root); };
// per root, its Literature folder as the root's last listing had it, kept for the visit: null for none
/** @type {Map<string, string | null>} */
const literatureIn = new Map();
// per root, the values the page selected in place of ones the settings file lacks, and the ids it learned of files the
// settings file does not name yet: both go into the next write of the file, and nothing writes for them alone
/** @type {Map<string, Fallback>} */
const fallbacks = new Map(), learned = /** @type {Map<string, Partial<Record<"previews" | "summaries" | "preview_shas", Record<string, string>>>>} */ (new Map());

/** @param {readonly ListedItem[]} items @param {readonly string[]} names @returns {string | null} */
const byName = (items, names) => {
  for (const n of names) {
    const f = items.find((x) => x.folder && x.name.trim().toLowerCase() === n);
    if (f) return f.id;
  }
  return null;
};
/** @param {SettingsDoc} doc */
const json = (doc) => new Blob([JSON.stringify(doc, null, 1)], { type: "application/json" });
// a document as text with every object's keys in order, so that two holding the same compare equal however their keys came
/** @param {unknown} doc */
const sameText = (doc) => JSON.stringify(doc, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v));
/** @param {RootReads} reader @param {string} id */
const parsed = async (reader, id) => { try { return JSON.parse(await reader.text(id)); } catch { return null; } };
// reads keeping what each of the entries held, for a save to be made from (req/shell/drive/save-check)
/** @param {RootReads} reader @param {readonly ListedItem[]} entries @returns {RootReads} */
const keeping = (reader, entries) => (reader.held ? reader : { ...reader, text: async (id) => { const text = await reader.text(id), f = entries.find((x) => x.id === id); if (f) keepCopy(f, text); return text; } });
// reads of files whose listing is not read with them
/** @param {RootReads} reader @returns {RootReads} */
const anew = (reader) => ({ ...reader, text: async (id) => { const text = await reader.text(id); reread(id, text); return text; } });
// the same for what a save or an upload goes by: null only where the store says the file is not there, any other failure thrown, as
// one not read is not an empty one (req/shell/study/one-file); name: the file's, for one that is not JSON
/** @param {RootReads} reader @param {string} id @param {string} name */
const parsedOrThrow = async (reader, id, name) => {
  let text;
  try { text = await reader.text(id); } catch (e) { if (refusalOf(e).kind === "missing") return null; throw e; }
  try { return JSON.parse(text); } catch { throw Object.assign(new Error(`${name}, in the study's root, is damaged and could not be read, so nothing was saved. Restore an earlier version of it`), { status: 400 }); }
};
/** @template T @param {T} v @returns {(T & object) | null} */
const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
/** @param {unknown} v @returns {Record<string, string>} */
const idsOf = (v) => Object.fromEntries(Object.entries(plain(v) ?? {}).filter(([, id]) => typeof id === "string"));
// the keys an index entry or an image's tags record held before an image's areas moved to its own file
// (req/shell/data/areas-file): read by no one, and left out of what the page writes
const AREAS = ["damaged", "interest"];
/** @template {object} T @param {T} r @returns {T} */
const withoutAreas = (r) => (r && typeof r === "object" && AREAS.some((k) => k in r) ? /** @type {T} */ (Object.fromEntries(Object.entries(r).filter(([k]) => !AREAS.includes(k)))) : r);
// a document's index section as the page uses it, null while there is none or it does not read as one
/** @param {Partial<IndexSection> | null | undefined} d @returns {StudyIndex | null} */
const indexOf = (d) => (Array.isArray(d?.folders) && Array.isArray(d?.images)
  ? { built_by: d.built_by ?? null, built_at: d.built_at ?? null, folders: d.folders, images: d.images.map(withoutAreas), next: Number.isInteger(d.next) ? /** @type {number} */ (d.next) : null } : null);
// a record left with nothing once its areas are taken off goes
/** @param {Record<string, ImageRecord>} images @returns {Record<string, ImageRecord>} */
const recordsOf = (images) => Object.fromEntries(Object.entries(images).flatMap(([id, r]) => {
  const now = withoutAreas(r);
  return now !== r && !Object.keys(now).length ? [] : [[id, now]];
}));
/** @param {Partial<StudyTags> | null | undefined} d @returns {StudyTags} */
const tagsOf = (d) => ({ images: d?.images && typeof d.images === "object" ? recordsOf(d.images) : {}, folders: d?.folders && typeof d.folders === "object" ? d.folders : {} });
/** @param {Partial<StudyTags> | null | undefined} t */
const hasTags = (t) => !!t && (Object.keys(t.images ?? {}).length > 0 || Object.keys(t.folders ?? {}).length > 0);

// The images of index numbered: each keeps the number the index it replaces gave its id, or the one it carries, and an image
// with none takes the next, which only grows, so a number is never given twice
/** @param {IndexSection | null | undefined} index @param {StudyIndex | null} held @returns {IndexSection | null | undefined} */
function numbered(index, held) {
  if (!index) return index;
  const had = new Map((held?.images ?? []).filter((i) => Number.isInteger(i.n)).map((i) => [i.id, /** @type {number} */ (i.n)]));
  const mine = (/** @type {IndexImage} */ i) => had.get(i.id) ?? (Number.isInteger(i.n) ? i.n : null);
  let next = Math.max(1, held?.next ?? 0, index.next ?? 0, ...index.images.map((i) => (mine(i) ?? 0) + 1), ...[...had.values()].map((n) => n + 1));
  return { ...index, images: index.images.map((i) => ({ ...i, n: mine(i) ?? next++ })), next };
}

// what reads past what the storage layer keeps, where the reader offers that (req/shell/drive/storage)
/** @param {RootReader} reader @param {boolean} fresh @returns {RootReads} */
const past = (reader, fresh) => (fresh && reader.fresh) || reader;
// The root's listing and its settings file's document, read once for every caller of the visit: {items, file, doc}; sure: a
// settings file that could not be read fails the read
/** @param {RootReader} reader @param {string} root @param {boolean} fresh @param {boolean} [sure] @returns {Promise<Head>} */
function readHead(reader, root, fresh, sure = false) {
  const kept = heads.get(root);
  if (!fresh && kept) return kept.value;
  const r = past(reader, fresh), value = (async () => {
    const items = await r.all(root), file = items.find((f) => !f.folder && f.name === SETTINGS) || null;
    return { items, file, doc: file ? await (sure ? parsedOrThrow(keeping(r, items), file.id, SETTINGS) : parsed(keeping(r, items), file.id)) : null };
  })();
  heads.set(root, { value });
  value.catch(() => { if (heads.get(root)?.value === value) heads.delete(root); });
  return value;
}

// The folders the settings file names, {data, folders}, with the same pick read() makes of them, from the head alone:
// nothing waits on the index file, the previews or the summaries (req/shell/study/reads)
/**
 * @param {RootReader} reader
 * @param {string} root
 * @param {{ fresh?: boolean }} [options]
 * @returns {Promise<{ data: string | null, folders: string[] }>}
 */
async function foldersNow(reader, root, { fresh = false } = {}) {
  const { items, doc } = await readHead(reader, root, fresh);
  /** @param {keyof typeof NAMES} k */
  const pick = (k) => doc?.[k] || byName(items, NAMES[k]);
  const data = pick("data"), listed = Array.isArray(doc?.folders) ? doc.folders.filter((id) => typeof id === "string") : null;
  return { data, folders: listed || [data || root] };
}

// the index file's id: the one the settings file names, else the one in the root under its name, null for none
/** @param {SettingsDoc | null} doc @param {readonly ListedItem[]} items @returns {string | null} */
const indexFileOf = (doc, items) => (typeof doc?.index_file === "string" ? doc.index_file : items.find((f) => !f.folder && f.name.toLowerCase() === IMAGES.toLowerCase())?.id ?? null);

// {root, data, file, doc, folders, hide, stage, tags, marks, index,
// indexFile, tagsHeld, code, title, description, article, channels, truth, measures, previewFiles, summaryFiles}: the folders
// under root by id, each null while there is none; file its id or null and
// doc what it holds; folders the listed folders (req/shell/data/folders), the data folder or else the root while the file
// names none; hide its hide rules; stage its stage or null; tags {images, folders} and marks {} as
// they are held; index the study index {folders, images, built_by, built_at, next} or null; indexFile the index file's id or
// null; code the study of the site's whose code it runs, or null (codeOf). The settings of
// req/shell/study/settings, each null where the file holds none or the fallback has none: title, description, article,
// channels, truth {areas, ring}, measures. previewFiles and summaryFiles the ids it names per data folder, previewShas the SHA-256 it
// holds per previews file's id. Options: fresh reads
// past the visit's copy; fallback the values to give where the file holds none, written by the next ordinary write; previews
// and summaries also read each named previews file's bytes (previewData) and model summary (summaryData), all in one go; sure
// fails where the settings or the index file is there and could not be read, for a save to go by.
/**
 * @param {RootReader} reader
 * @param {string} root
 * @param {ReadOptions} [options]
 * @returns {Promise<StudySettings>}
 */
async function readNow(reader, root, { fresh = false, fallback, previews = false, summaries = false, sure = false } = {}) {
  if (fallback) fallbacks.set(root, fallback);
  const kept = known.get(root);
  if (!fresh && kept && (!previews || kept.previews) && (!summaries || kept.summaries)) return withFallback(kept.value, fallbacks.get(root));
  const { items, file, doc } = await readHead(reader, root, fresh, sure);
  reader = keeping(past(reader, fresh), items);
  let indexFile = indexFileOf(doc, items);
  const previewFiles = idsOf(doc?.previews), summaryFiles = idsOf(doc?.summaries), previewShas = idsOf(doc?.preview_shas);
  /** @template T @param {() => Promise<T>} run @returns {Promise<T | null>} */
  const attempt = async (run) => { try { return await run(); } catch { return null; } };
  // every file the settings file names is asked for at once, none waiting on another's contents, at most AT_ONCE in flight:
  // the index file first, then the previews files, then the summaries
  const limit = limiter(AT_ONCE);
  /** @type {[ImagesDoc | null, Record<string, ArrayBuffer | null> | null, Record<string, unknown> | null]} */
  const [held, previewData, summaryData] = await Promise.all([
    indexFile ? limit(async () => {
      try {
        const read = await parsedOrThrow(reader, /** @type {string} */ (indexFile), IMAGES);
        // an index file deleted behind the page is forgotten, so the next ordinary write makes it again (req/shell/data/index)
        if (!read) indexFile = null;
        return read;
      } catch (e) { if (sure) throw e; return null; }
    }) : null,
    previews ? Promise.all(Object.entries(previewFiles).map(async ([folder, id]) => [folder, await limit(() => attempt(() => reader.bytes(id)))])).then(Object.fromEntries) : null,
    summaries ? Promise.all(Object.entries(summaryFiles).map(async ([folder, id]) => [folder, await limit(() => parsed(reader, id))])).then(Object.fromEntries) : null,
  ]);
  const index = indexOf(held), tags = held?.tags ? tagsOf(held.tags) : null;
  // the settings file names a folder by id, wherever it now lives; the names count only where it names none
  /** @param {keyof typeof NAMES} k */
  const pick = (k) => doc?.[k] || byName(items, NAMES[k]);
  const data = pick("data"), listed = Array.isArray(doc?.folders) ? doc.folders.filter((id) => typeof id === "string") : null;
  literatureIn.set(root, byName(items, ["literature"]));
  /** @param {unknown} v */
  const text = (v) => (typeof v === "string" ? v : null);
  /** @type {StudySettings} */
  const value = { root, data, file: file?.id ?? null,
    doc, folders: listed || [data || root], index, tags: tags || tagsOf(null), tagsHeld: !!tags, marks: locksOf(doc?.marks),
    stage: typeof doc?.stage === "string" ? doc.stage : null, code: codeOf(doc), indexFile,
    spacing: spacingOf(doc?.spacing), hide: Array.isArray(doc?.hide) ? doc.hide.filter((t) => typeof t === "string") : [],
    title: text(doc?.title), description: text(doc?.description), article: text(doc?.article), showArticle: doc?.show_article === true, channels: Array.isArray(doc?.channels) ? doc.channels : null,
    truth: { areas: doc?.truth?.areas ?? null, ring: doc?.truth?.ring ?? null }, measures: plain(doc?.measures), areasBy: areasByOf(doc?.areas_by), looks: lookSetOf(doc?.looks), previewFiles, summaryFiles, previewShas,
    ...(previewData ? { previewData } : {}), ...(summaryData ? { summaryData } : {}) };
  known.set(root, { value, previews, summaries });
  if (value.file) settingsSeen.set(root, value.file);
  return withFallback(value, fallbacks.get(root));
}

// the settings value with each key the file lacks given the fallback's
/** @param {StudySettings} value @param {Fallback} [fallback] @returns {StudySettings} */
function withFallback(value, fallback) {
  if (!fallback) return value;
  /** @type {StudySettings & OtherKeys & { truth: Truth & OtherKeys }} */
  const out = { ...value, truth: { ...value.truth } };
  for (const k of ["title", "description", "article", "channels", "measures"]) if (out[k] == null && fallback[k] != null) out[k] = fallback[k];
  for (const k of ["areas", "ring"]) if (out.truth[k] == null && fallback.truth?.[k] != null) out.truth[k] = fallback.truth[k];
  if (out.areasBy == null) out.areasBy = areasByOf(fallback.areas_by);
  return out;
}

// who marks an image's areas as the study file says it, or null for anything else
/** @param {unknown} v @returns {AreasBy | null} */
const areasByOf = (v) => (v === "owner" || v === "taggers" ? v : null);

// the study of the site's whose code a settings file says it runs (req/shell/study/code-entry), its id, or null where the file says none
// in the one shape read here, {builtin: id}; an id the site may not have
/** @param {{ code?: unknown } | null | undefined} doc @returns {string | null} */
export function codeOf(doc) {
  const code = /** @type {{ builtin?: unknown } | null} */ (plain(doc?.code));
  return code && Object.keys(code).length === 1 && typeof code.builtin === "string" && code.builtin.trim() ? code.builtin : null;
}

// the µm between a stack's slices the study file states (req/setup/z-step), {um, by}, or null where it states none
/** @param {Spacing | null | undefined} s @returns {Spacing | null} */
const spacingOf = (s) => (s && Number.isFinite(s.um) && s.um > 0 ? { um: s.um, by: typeof s.by === "string" ? s.by : null } : null);

// The settings file's document as the next ordinary write has it: what the root holds, with the values the page selected where
// the file lacks them and the ids it learned of files the file does not name
/** @param {SettingsDoc} doc @param {string} root @returns {SettingsDoc} */
function settled(doc, root) {
  /** @type {SettingsDoc} */
  const out = { ...doc }, fallback = fallbacks.get(root), names = learned.get(root);
  for (const k of ["title", "description", "article", "channels", "measures", "stage"]) if (out[k] == null && fallback?.[k] != null) out[k] = fallback[k];
  if (areasByOf(out.areas_by) == null && areasByOf(fallback?.areas_by) != null) out.areas_by = fallback?.areas_by;
  for (const k of ["areas", "ring"]) if (out.truth?.[k] == null && fallback?.truth?.[k] != null) out.truth = { ...out.truth, [k]: fallback.truth[k] };
  for (const [key, ids] of Object.entries(names ?? {})) if (Object.keys(ids).length) out[key] = { .../** @type {Record<string, string> | undefined} */ (out[key]), ...ids };
  return out;
}

// the index file shared by link, as readers with no sign-in need it (req/shell/study/one-file); a refusal is told and the file
// shared by the next ordinary write that finds it unshared
/** @param {RootWriter} writer @param {string} root @param {string} id */
const shared = async (writer, root, id) => { try { await writer.share(id).orThrow(); sharedIndex.set(root, id); } catch (e) { console.warn("the index file was not shared by link:", e); } };
// per root, the index file known this visit to be shared by link, so that it is asked of once
/** @type {Map<string, string>} */
const sharedIndex = new Map();

// the settings file's keys no page reads any more, which a save drops; any other key it does not know is kept as it is
const DROPPED = ["extractions", "curated", "submissions", "review"];

// The document a save changes: the settings file's and the index and tags it keeps, in the one format.
/** @param {StudySettings} was */
const whole = (was) => {
  /** @type {SettingsDoc} */
  const doc = { ...was.doc, format: FORMAT };
  for (const k of ["index_file", "index", "tags", "marks", ...DROPPED]) delete doc[k];
  if (Object.keys(was.marks).length) doc.marks = was.marks;
  if (was.index) doc.index = was.index;
  if (was.tagsHeld) doc.tags = was.tags;
  return doc;
};

// the index file's document from the study index and the tags
/** @param {IndexSection | null | undefined} index @param {StudyTags | undefined} tags */
const imagesDocument = (index, tags) => ({ format: IMAGES_FORMAT,
  ...(index ? { built_by: index.built_by ?? null, built_at: index.built_at ?? null, folders: index.folders, images: index.images, next: index.next } : {}),
  tags: tagsOf(tags) });

// The settings file written once from what the changes asked for make of what the root holds: each change(doc,
// was) returning the document to write (or changing it in place), in the order asked, whose index and tags go to the index file,
// written first where it changed, a new file when the root has none. guard: a settings file the page did not make is left alone. Returns read()'s answer from what was written.
// Each save writes the files whole, so two at once would each undo the other's change: one runs at a time per root,
// and the saves asked for while it runs go out together, as one more write (req/shell/drive/storage).
const NOT_OURS = `The study file, ${SETTINGS} in the study's root, was not made by this page, so the page leaves it alone. Delete it to let the page manage it.`;
const RENAMED = `The study file, ${SETTINGS}, is not in the study's root under its name, though it is still in the store: renamed or moved there. The page saves nothing beside it; give it its name back in its root.`;
// the refusals a save makes itself, by what it threw
/** @type {WeakMap<Error, Refusal>} */
const refusals = new WeakMap();
// the files as a save writes them: each change in it was made to what the save had just read, by the policy its caller gave
const MERGED = reapply("each change was made to the file as this save read it");
const notOurs = () => { const e = new Error(NOT_OURS); refusals.set(e, { kind: "denied", why: "not-ours", message: NOT_OURS, error: e }); return e; };
const renamed = () => { const e = new Error(RENAMED); refusals.set(e, { kind: "changed", message: RENAMED, error: e }); return e; };
// a save whose person decided on what the page showed, not what the file holds by now: nothing of it is written
/** @param {string[]} keys */
const edited = (keys) => {
  const message = `The study's ${keys.map((k) => SAID[k] ?? k).join(" and ")} changed elsewhere since this page last read the study, so nothing was saved. The page now shows what the study holds: make the change again.`;
  const e = new Error(message); refusals.set(e, { kind: "changed", message, error: e, edited: true }); return e;
};
/** @type {Record<string, string>} */
const SAID = { title: "name", show_article: "article link", spacing: "z-distance", truth: "tagging settings", areas_by: "setting of who marks the areas" };
// a setting as the page shows it, of what the settings file holds
/** @param {StudySettings} was @param {string} key @returns {unknown} */
const shownOf = (was, key) => (key === "show_article" ? was.showArticle : key === "areas_by" ? was.areasBy : Object.entries(was).find(([k]) => k === key)?.[1]);
// a setting as text to compare: a key holding nothing is one not there
/** @param {unknown} v */
const settingText = (v) => { const t = sameText(JSON.parse(JSON.stringify(v ?? null), (_, x) => (x === null ? undefined : x)) ?? null); return ['""', "{}", "[]", "false"].includes(t) ? "null" : t; };
// the settings a file holding none of leaves the page with the study.json's
const STARTED = ["title", "channels", "stage"];
// The keys of changes the file no longer holds as the page showed them (seen), a key it holds already as it is to be left out
/** @param {StudySettings} was @param {SettingsDoc} changes @param {OtherKeys} seen */
const movedKeys = (was, changes, seen) => Object.keys(seen).filter((k) => {
  const now = settingText(shownOf(was, k));
  return now !== settingText(seen[k]) && now !== settingText(changes[k]) && !(now === "null" && STARTED.includes(k));
});
// a read's or a save's value as its answer, what it threw the outcome it stands for (req/shell/drive/outcomes)
/** @template T @param {Promise<T>} p @returns {Pending<SaveOutcome<T>>} */
const answered = (p) => new Pending(p.then((v) => new Answer(/** @type {SaveOutcome<T>} */ (ok(v))),
  (e) => new Answer(/** @type {SaveOutcome<T>} */ ((e instanceof Error && refusals.get(e)) || refusalOf(e)))));
/** @template T @param {Promise<T>} p @returns {Pending<ReadOutcome<T>>} */
const readAnswer = (p) => new Pending(p.then((v) => new Answer(/** @type {ReadOutcome<T>} */ (ok(v))), (e) => new Answer(/** @type {ReadOutcome<T>} */ (refusalOf(e)))));
// per root, the saves waiting for the one under way, [{reader, writer, root, change, guard, ok, fail}], and whether one is under way
/** @type {Map<string, Waiting[]>} */
const waiting = new Map(), running = /** @type {Set<string>} */ (new Set());
/** @param {Save} item @returns {Promise<StudySettings | Written>} */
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
// a save with the guard on, whose change always writes: read()'s answer afresh
/** @param {Save} args */
const save = (args) => /** @type {Promise<StudySettings>} */ (inTurn(args));
// per writer, whether the page made each file, as the store said: that never changes, so it is asked once
/** @type {WeakMap<RootWriter, Map<string, boolean>>} */
const made = new WeakMap();
/** @param {RootWriter} writer */
const madeBy = (writer) => { if (!made.has(writer)) made.set(writer, new Map()); return /** @type {Map<string, boolean>} */ (made.get(writer)); };
/** @param {RootWriter} writer @param {string} id */
const madeHere = async (writer, id) => { const m = madeBy(writer); if (!m.has(id)) m.set(id, await writer.ours(id).orThrow()); return /** @type {boolean} */ (m.get(id)); };
// what reads a root for a save, past what is kept: the settings and the index file the visit read last asked for at once with the
// root's listing, none waiting on another; one the listing or the settings file no longer names is not used
/** @param {RootReader} reader @param {string} root @returns {RootReader} */
function ahead(reader, root) {
  const r = past(reader, true), seen = known.get(root)?.value, asked = /** @type {Map<string, Promise<string>>} */ (new Map());
  for (const id of [seen?.file, seen?.indexFile]) if (id) { const text = r.text(id); text.catch(() => {}); asked.set(id, text); }
  const reads = { ...r, text: (/** @type {string} */ id) => { const text = asked.get(id); asked.delete(id); return text ?? r.text(id); } };
  return { ...reads, fresh: reads };
}
// per root, what waits for the person's next save there to go through
/** @type {Map<string, () => void>} */
const afterSave = new Map();
/** @param {string} root @param {() => void} then */
export const afterNextSave = (root, then) => { afterSave.set(root, then); };
/** @import { Copy, PastVersions, Saving } from "./chained_saves.js" */
/**
 * What a save is made from: the root as it was read, and of its files the copies that reading was of, which nothing read meanwhile changes
 * @typedef {{ was: StudySettings, copies: Map<string, Copy> }} Base
 */
// the files as they are now, each read again where it was answered at another moment than its listing
/** @param {RootReader} reader @param {string} root @returns {Promise<Base>} */
async function readForSave(reader, root) {
  for (let k = 0; k < TRIES; k++) {
    const r = k ? past(reader, true) : ahead(reader, root), texts = /** @type {Map<string, string>} */ (new Map());
    /** @type {readonly ListedItem[]} */
    let items = [];
    const noted = { ...r, all: async (/** @type {string} */ id) => (items = await r.all(id)), text: async (/** @type {string} */ id) => { const t = await r.text(id); texts.set(id, t); return t; } };
    const was = await readNow({ ...noted, fresh: noted }, root, { fresh: true, sure: true }), copies = /** @type {Map<string, Copy>} */ (new Map());
    let apart = false;
    for (const f of items) {
      const text = f.id === was.file || f.id === was.indexFile ? texts.get(f.id) : undefined;
      if (text === undefined || !f.head || !checkOf(f)) continue;
      const copy = await copyFrom(f, text);
      if (copy) copies.set(f.id, copy); else apart = true;
    }
    if (!apart) return { was, copies };
  }
  throw new Error(CROWDED);
}
// the root as the copies this visit holds of its files have it, those of from first, or null where it lacks one of them; asking: what reads
// an index file the settings file has come to name, which there is no copy of
/** @param {string} root @param {{ from?: Map<string, Copy>, asking?: RootReads }} [options] @returns {Promise<Base | null>} */
async function readHeld(root, { from = new Map(), asking } = {}) {
  const head = await heads.get(root)?.value.catch(() => null), file = head?.file;
  const settings = file && (from.get(file.id) ?? await copyOf(file.id));
  if (!settings) return null;
  const copies = new Map([[settings.id, settings]]), texts = new Map([[settings.id, settings.text]]);
  let { items } = head;
  /** @type {string | null | undefined} */
  let index;
  try { index = indexFileOf(JSON.parse(settings.text), items); } catch { return null; }
  if (index) {
    let copy = from.get(index) ?? await copyOf(index), text = copy?.text;
    if (text === undefined && !asking) return null;
    for (let k = 0; !copy && asking && k < TRIES; k++) {
      items = await asking.all(root); text = await asking.text(index);
      const entry = items.find((f) => f.id === index);
      if (!entry?.head || !checkOf(entry)) break;
      copy = await copyFrom(entry, text);
    }
    if (copy) copies.set(index, copy);
    texts.set(index, /** @type {string} */ (text));
  }
  /** @type {RootReader} */
  const held = { held: true, all: async () => items, named: async () => [], bytes: async () => new ArrayBuffer(0),
    text: async (id) => { const t = texts.get(id); if (t === undefined) throw new Error("this visit holds no copy of the file"); return t; } };
  return { was: await readNow(held, root, { fresh: true, sure: true }), copies };
}
// whether a file of the root holds a save that does not count, owed then told of it and its copy that of the last that does
/** @param {RootReads} asking @param {Base} base @param {Set<string>} owed @returns {Promise<boolean>} */
async function uncounted(asking, { copies }, owed) {
  let any = false;
  if (!asking.revisions || !asking.revision) return any;
  for (const [id, copy] of copies) {
    if (copy.sound) continue;
    const now = await countingCopy(/** @type {PastVersions} */ (asking), copy);
    copies.set(id, now); setCopy(id, now);
    if (now.head !== copy.head) { owed.add(id); any = true; }
  }
  return any;
}
const CROWDED = "Others were saving the study at the same moment, again and again. Try again.";
// The save of every change waiting. Where each of them is right whatever the files hold by now, or asks to be written first, they are
// made to the copies this visit holds and written with nothing read; else to the files as read now. Where a write then proves not to count, another's having come
// first, the changes are made again to what that one left (req/shell/drive/save-check).
/** @param {Waiting[]} batch */
async function saveNow(batch) {
  // saves going out together are asked for as the person's among them is
  const { reader, writer, root } = batch.find((it) => !it.writer.unasked) ?? batch[0], policies = batch.map((it) => it.onEdited?.policy);
  const saving = beginSave(policies.includes("refuse") ? "theirs" : "ours");
  // the files left holding a save that does not count, each to be written again whatever the changes come to
  const owed = /** @type {Set<string>} */ (new Set()), went = /** @type {Set<Waiting>} */ (new Set()), left = /** @type {Set<string>} */ (new Set());
  try {
    let held = batch.every(({ onEdited: o }) => o?.policy === "reapply" || o?.policy === "rebuild" || (o?.policy === "refuse" && o.writeFirst)) ? await readHeld(root) : null, base = held ?? await readForSave(reader, root);
    const asking = past(reader, true);
    // sure: made of the files as read by this save
    let sure = !held;
    for (let k = 0; ; k++) {
      while (await uncounted(asking, base, owed)) base = held = await readHeld(root, { from: base.copies, asking }) ?? base;
      const { was, copies } = base;
      // an index file of our own making that the study has not taken up is no more this save's
      for (const id of owed) if (id !== was.file && id !== was.indexFile) { owed.delete(id); left.add(id); }
      const seen = settingsSeen.get(root);
      if (!was.file && seen && asking.exists) { if (await asking.exists(seen)) throw renamed(); settingsSeen.delete(root); }
      const theirs = was.file && !(await madeHere(writer, was.file));
      // each change in turn, the ones on a file the page did not make refused, or told so where they asked to be
      const start = whole(was), before = JSON.stringify([start.index ?? null, start.tags ?? null]), settledOn = /** @type {Map<Waiting, Settled>} */ (new Map());
      let d = start, any = owed.size > 0, idle = false;
      for (const it of batch) {
        if (theirs && it.guard !== false) { settledOn.set(it, { error: notOurs() }); continue; }
        if (theirs) { settledOn.set(it, { value: "not ours" }); continue; }
        // null: nothing to change, as a write of the study data that finds it the same says
        const draft = structuredClone(d);
        let next;
        try { next = it.change(draft, was); } catch (e) {
          // one save refused leaves the others going out with it
          if (!(e instanceof Error) || !refusals.has(e)) throw e;
          // judged by a copy that may be behind what the person saw, unless another's save is what it met
          if (!sure && !went.has(it)) idle = true;
          settledOn.set(it, { error: e }); continue;
        }
        if (!sure && (next === null || sameText(next || draft) === sameText(d))) idle = true;
        if (next === null) { settledOn.set(it, went.has(it) ? { written: true } : { value: "same" }); continue; }
        d = next || draft; any = true; went.add(it); settledOn.set(it, { written: true });
      }
      // a change that a copy refuses may be right by now, and one that finds nothing to do in it may have been taken back since, and with nothing written none would be told
      if (idle && k + 1 < TRIES) {
        if (!k) went.clear();
        sure = true; held = null; base = await readForSave(reader, root);
        continue;
      }
      let answer = null;
      if (any) {
        const wrote = await write({ reader, writer, root, was, copies, doc: d, before, saving, owed, held: !sure });
        if (wrote === "gone" || wrote === "crossed") {
          if (k + 1 >= TRIES) throw new Error(CROWDED);
          held = wrote === "crossed" ? await readHeld(root, { from: copies, asking }) : null;
          if (wrote === "gone") { owed.clear(); for (const id of [was.file, was.indexFile]) if (id) dropCopy(id); sure = true; }
          base = held ?? await readForSave(reader, root);
          continue;
        }
        answer = wrote;
      }
      for (const id of left) leaveFile(id, saving);
      const then = any && !writer.unasked ? afterSave.get(root) : null;
      if (then) { afterSave.delete(root); then(); }
      for (const it of batch) {
        const s = /** @type {Settled} */ (settledOn.get(it));
        if (s.error) it.fail(s.error);
        else if (s.written) it.ok(it.result ?? /** @type {StudySettings} */ (answer));
        else it.ok(/** @type {Written} */ (s.value));
      }
      return;
    }
  } catch (e) {
    // what the next save is made from is read, as this one's copies may be what was wrong
    for (const id of [heads.get(root) && (await heads.get(root)?.value.catch(() => null))?.file?.id, known.get(root)?.value.indexFile]) if (id) dropCopy(id);
    for (const it of batch) it.fail(e);
  } finally { saving.end(); }
}
// a new file of the root, or null where someone else made it meanwhile, in a store that holds one of a name
/** @param {RootWriter} writer @param {string} root @param {string} name @param {Blob} blob */
const created = (writer, root, name, blob) => writer.create(root, name, blob, { again: true }).orThrow().catch((e) => { if (refusalOf(e).kind === "changed") return null; throw e; });
// The files written from the document a save made of what the root held (was), and read()'s answer from what was written; "crossed"
// where one of them does not count, its copy and owed then told what to make the save again on; "gone" where the settings file was
// renamed, moved or, written from a copy (held), deleted
/**
 * @param {Place & Base & { doc: SettingsDoc, before: string, saving: Saving, owed: Set<string>, held: boolean }} save
 * @returns {Promise<StudySettings | "crossed" | "gone">}
 */
async function write({ reader, writer, root, was, copies, doc: changedDoc, before, saving, owed, held }) {
  const { index: changed, tags, ...rest } = changedDoc;
  delete rest.index_file;
  const index = numbered(changed, was.index), asking = past(reader, true);
  let indexFile = was.indexFile, indexBody = /** @type {string | null} */ (null), gone = false;
  writer.together?.([was.file, indexFile]);
  // one file written over, and checked where this visit knows how far it had come
  /** @param {string} id @param {Record<string, unknown>} doc @param {{ name: string, folder: string }} [at] */
  const over = async (id, doc, at) => {
    const copy = asking.revisions && asking.revision ? copies.get(id) : null;
    if (!copy) { await writer.replace(id, new Blob([JSON.stringify(doc, null, 1)], { type: "application/json" }), { onEdited: MERGED }).orThrow(); dropCopy(id); return; }
    const put = await putOver({ versions: /** @type {PastVersions} */ (asking), writer, copy, doc, saving, onEdited: MERGED, at, space: 1 });
    if ("elsewhere" in put) { gone = true; return; }
    setCopy(id, put.copy);
    if (put.copy) copies.set(id, put.copy); else copies.delete(id);
    if (put.counts) owed.delete(id); else owed.add(id);
  };
  const items = [...(await readHead(reader, root, false)).items];
  if ((index || hasTags(tags) || indexFile) && (!indexFile || owed.has(indexFile) || JSON.stringify([index ?? null, tags ?? null]) !== before)) {
    const doc = imagesDocument(index, tags);
    indexBody = JSON.stringify(doc, null, 1);
    if (indexFile) await over(indexFile, doc);
    else {
      const made = await created(writer, root, IMAGES, new Blob([indexBody], { type: "application/json" }));
      if (!made) return "gone";
      indexFile = made.id; keepCopy(made, indexBody); await shared(writer, root, indexFile);
      items.push({ id: indexFile, name: IMAGES, folder: false });
    }
  }
  if (was.indexFile && reader.publicly && sharedIndex.get(root) !== was.indexFile) {
    const open = await reader.publicly(was.indexFile).catch(() => null);
    if (open === false) await shared(writer, root, was.indexFile); else if (open) sharedIndex.set(root, was.indexFile);
  }
  const doc = settled({ ...rest, ...(indexFile ? { index_file: indexFile } : {}), format: FORMAT }, root);
  /** @type {{ id: string } | ListedItem | null} */
  let file = was.file ? { id: was.file } : null;
  // the settings file written only where its document changed (req/setup/open-reads)
  if (was.file) { if (owed.has(was.file) || sameText(doc) !== sameText(was.doc)) {
    try { await over(was.file, doc, { name: SETTINGS, folder: root }); } catch (e) {
      const o = refusalOf(e);
      // one in the store's bin still holds the study, so it is told of, and none is made in its place
      if (!held || o.kind !== "missing" || o.binned) throw e;
      gone = true;
    }
  } }
  else {
    const made = await created(writer, root, SETTINGS, json(doc));
    if (!made) return "gone";
    file = { id: made.id, name: SETTINGS, folder: false }; keepCopy(made, JSON.stringify(doc, null, 1));
    madeBy(writer).set(file.id, true); items.push(file);
  }
  if (gone) return "gone";
  if (owed.size) return "crossed";
  learned.delete(root);
  // the root as the writes left it, read from nothing: its listing, the settings file and the index file as written
  const fileEntry = items.find((f) => f.id === /** @type {{ id: string }} */ (file).id) ?? null;
  forget(root);
  heads.set(root, { value: Promise.resolve({ items, file: fileEntry, doc: JSON.parse(JSON.stringify(doc)) }) });
  const written = { ...reader, held: true, text: async (/** @type {string} */ id) => (id === indexFile && indexBody != null ? indexBody : copies.get(id)?.text ?? reader.text(id)) };
  return readNow(written, root);
}
// The saves of a study's files this device was making as a tab closed, finished where another's came between
/** @param {RootReader} reader @param {Pick<RootWriter, "replace">} writer @returns {Promise<void>} */
export async function finishCutShort(reader, writer) {
  const r = past(reader, true);
  if (!r.revisions || !r.revision) return;
  const wrote = await finishSaves({ versions: /** @type {PastVersions} */ (r), writer, onEdited: MERGED, names: "index_file" });
  for (const id of wrote) { dropCopy(id); for (const [root, k] of known) if (k.value.file === id || k.value.indexFile === id) forget(root); }
}

// The id of a data folder's previews file, or of its model summary, learned where the settings file does not name it: put in
// the settings file by its next ordinary write, whoever makes it (req/shell/study/settings)
/** @param {"previews" | "summaries" | "preview_shas"} key @returns {(root: string, folder: string, id: string) => void} */
const learn = (key) => (root, folder, id) => { const now = learned.get(root) ?? {}; learned.set(root, { ...now, [key]: { ...now[key], [folder]: id } }); };
export const nameSummary = learn("summaries");
// check: what the store says of the previews file's contents (contents_check.js), where known, kept by the file's id, by which a page that lists no folder knows its kept copy
const previewsId = learn("previews"), previewsSha = learn("preview_shas");
/** @type {(root: string, folder: string, id: string, check?: string | null) => void} */
export const namePreviews = (root, folder, id, check) => { previewsId(root, folder, id); if (check) previewsSha(root, id, check); };

// The folders a new study's root must hold, by id, null where it holds none: its Data and Literature, found by name in items, its listing
/** @type {(items: readonly ListedItem[]) => { data: string | null, literature: string | null }} */
export const holds = (items) => ({ data: byName(items, NAMES.data), literature: byName(items, ["literature"]) });

/** @typedef {{ data: string | null, by: string | null, at?: Date, code?: string, title?: string }} StudyStart */
// The study file a new study starts with (req/shell/study/request-form), in a root that has none: every key a study file needs, data
// the Data folder's id, by who asked, at when; code the id of the site's study whose code it runs, and title its name, each written where
// given (req/shell/study/code-entry). A study file already in the root is left as it is. Returns whether it was written.
/**
 * @param {Place & StudyStart} start
 * @returns {Promise<boolean>}
 */
async function startNow({ reader, writer, root, data, by, at = new Date(), code, title }) {
  const named = { ...(code ? { code: { builtin: code } } : {}), ...(title ? { title } : {}) };
  return (await inTurn({ reader, writer, root, change: (d, was) => (was.file ? null : { ...d, data, stage: "Setup", set_by: by, set_at: at.toISOString(), ...named }), guard: false, result: "written" })) === "written";
}

// The settings file's keys in changes written, every other key it holds kept; a new file when the root has none. A settings
// file the page did not make is left alone. writer.ours(id): whether the page made the file. onEdited: refuse(seen), seen what the page
// showed under every key changed, the save refused where the file holds otherwise by now; reapply for a save that changes no key, and
// so only names the files learned of. Returns read()'s answer afresh.
/** @type {(set: Place & SettingsChange) => Promise<StudySettings>} */
const setNow = ({ reader, writer, root, changes, onEdited }) => save({ reader, writer, root, onEdited, change: (d, was) => {
  const seen = onEdited.policy === "refuse" ? onEdited.seen : {}, unseen = Object.keys(changes).filter((k) => onEdited.policy !== "override" && !(k in seen));
  if (unseen.length) throw new Error(`the save does not say what the page showed under ${unseen.join(", ")}`);
  const moved = movedKeys(was, changes, seen);
  if (moved.length) throw edited(moved);
  return { ...d, ...changes };
} });

// Folders added to the listed ones, or taken out of them, whatever others the file lists by now (req/shell/data/folders)
/** @type {(set: Place & FoldersChange) => Promise<StudySettings>} */
const setFoldersNow = ({ reader, writer, root, onEdited, add = [], drop = [] }) => save({ reader, writer, root, onEdited,
  change: (d, was) => ({ ...d, folders: [...new Set([...(Array.isArray(d.folders) ? d.folders : was.folders).filter((id) => !drop.includes(id)), ...add])] }) });

// The marks of the settings file changed (req/shell/extractions/lock), in one write that merges into the marks the root holds now:
// changes [{sha, kind, mark: {file, by, sha256} | null}], each setting the image's mark of that kind or, with null,
// taking it off; a kind holds one mark per image, so a later change replaces an earlier. A settings file the page did not make
// is left alone. Returns read()'s answer afresh.
/**
 * @param {Place & { changes: readonly MarkChange[], onEdited: Reapply }} set
 * @returns {Promise<StudySettings>}
 */
function marksWrite({ reader, writer, root, onEdited, changes }) {
  return save({ reader, writer, root, onEdited, change: (d) => {
    const marks = { ...(d.marks && typeof d.marks === "object" ? d.marks : {}) };
    for (const { sha, kind, mark } of changes) {
      const one = { ...(typeof marks[sha] === "object" && marks[sha] ? marks[sha] : {}) };
      if (mark) one[kind] = { file: mark.file, by: mark.by ?? null, ...(mark.sha256 ? { sha256: mark.sha256 } : {}) }; else delete one[kind];
      if (Object.keys(one).length) marks[sha] = one; else delete marks[sha];
    }
    return { ...d, marks };
  } });
}

// The marks and the stage as the settings file says them now (req/shell/extractions/lock), {marks, stage}: one download of the
// file, by the id the visit read it by, past the visit's copy, which takes them; a root the visit has not read is listed first;
// a file that could not be read fails it, a lock not read being no word that there is none
/**
 * @param {RootReader} reader
 * @param {string} root
 * @returns {Promise<{ marks: Record<string, import("../formats/marks.js").Locked>, stage: string | null }>}
 */
async function marksNow(reader, root) {
  const id = known.get(root)?.value.file;
  const doc = id ? await parsedOrThrow(anew(past(reader, true)), id, SETTINGS) : (await readHead(reader, root, true, true)).doc;
  const now = { marks: locksOf(doc?.marks), stage: typeof doc?.stage === "string" ? doc.stage : null };
  const kept = known.get(root);
  if (kept && id) kept.value = { ...kept.value, ...now };
  return now;
}

// The tags in the index file (req/shell/data/tags): {format, images: {id: {tags, description}}, folders: {id: {tags}}},
// empty while there are none, from the read of the visit
/**
 * @param {RootReader} reader
 * @param {string} root
 * @returns {Promise<TagsDocument>}
 */
async function tagsNow(reader, root) {
  const t = (await readNow(reader, root)).tags;
  return { format: TAGS_FORMAT, images: t.images, folders: t.folders };
}

// the keys of an index entry the page computes from the listing and the tags: every other key is carried through a rebuild
const COMPUTED = new Set(["id", "name", "folder", "path", "size", "sha", "modified", "ets", "tags", "description", ...AREAS, "hidden", "n"]);

// The tags written into the index file from tags ({images, folders}), with the study index too where index is given
// ({folders, images}; by: whose page built it, at: when): one write of each file that changed. "written" when anything differs
// from what is held, "same" when nothing does, "not ours" when the settings file there is not the page's.
// tags may be an edit, tags(now) the tags to write of those the save finds, and index index(tags, look, held) built from the tags as they
// are to be written, held the index and tags the save finds: so a save changes what it was asked to, and keeps what another page wrote since this one read the file.
// look, look(now): the hide rules to write of those the save finds, written in the same save, and handed to index.
// onEdited: refuse(seen), seen what the page showed of each image's record it changes ({id: {description}}), the save refused where the
// record holds otherwise by now, unless as the save would leave it.
// checked: compared first with the visit's copy of the root, "same" with no read where nothing differs from it, and saved,
// reading afresh, only where something does (req/setup/open-reads).
/**
 * @param {Place & { onEdited: Reapply | Rebuild | Refuse<Record<string, ImageRecord>>, tags?: StudyTags | ((now: StudyTags) => StudyTags), look?: (now: Look) => Partial<Look>, index?: BuiltIndex | ((tags: StudyTags, look: Look, held: { index: IndexSection | null, tags: StudyTags }) => BuiltIndex), by?: string | null, at?: Date, checked?: boolean }} set
 * @returns {Promise<Written>}
 */
function dataWrite({ reader, writer, root, onEdited, tags: asked, look: relook, index: built, by, at = new Date(), checked = false }) {
  /** @type {Change} */
  const change = (d, was) => {
    const tags = typeof asked === "function" ? asked(tagsOf(d.tags)) : asked;
    if (onEdited.policy === "refuse") {
      const there = tagsOf(d.tags).images;
      const moved = Object.entries(onEdited.seen).flatMap(([id, seen]) => Object.entries(seen).filter(([k, v]) => {
        const now = settingText(Object(there[id])[k]);
        return now !== settingText(v) && now !== settingText(Object(tags?.images[id])[k]);
      }).map(([k]) => k));
      if (moved.length) throw edited([...new Set(moved)]);
    }
    /** @type {Look} */
    const now = { hide: Array.isArray(d.hide) ? d.hide : [] };
    const look = relook ? { ...now, ...relook(now) } : null;
    const computed = typeof built === "function" ? built(tags ?? tagsOf(d.tags), look ?? now, { index: d.index ?? null, tags: tagsOf(d.tags) }) : built;
    // what an entry carries beside what the page computes for it (`requested`, and what a later page adds) stays with it
    const extras = new Map((d.index?.images ?? []).map((i) => [i.id, Object.fromEntries(Object.entries(i).filter(([k]) => !COMPUTED.has(k)))]));
    const index = computed && { ...computed, images: computed.images.map((i) => ({ ...i, ...extras.get(i.id) })) };
    /** @param {BuiltIndex} x */
    const held = (x) => JSON.stringify({ folders: x.folders, images: x.images.map(({ n, ...i }) => i), hide: x.hide ?? [] });
    const sameIndex = !index || (d.index && d.index.images.every((i) => Number.isInteger(i.n)) && held({ ...d.index, hide: d.hide }) === held(index));
    const sameTags = !tags || (d.tags && JSON.stringify(tagsOf(d.tags)) === JSON.stringify(tagsOf(tags)));
    const sameLook = !look || JSON.stringify(look.hide) === JSON.stringify(now.hide);
    if (sameIndex && sameTags && sameLook && was.doc?.format === FORMAT) return null;
    return { ...d,
      ...(tags ? { tags: { images: tags.images, folders: tags.folders } } : {}),
      ...(look && !sameLook ? { hide: look.hide } : {}),
      ...(index ? { index: { built_by: by, built_at: at.toISOString(), folders: index.folders, images: index.images } } : {}) };
  };
  const held = checked && !running.has(root) && !waiting.has(root) ? known.get(root)?.value : null;
  if (held && change(structuredClone(whole(held)), held) === null) return Promise.resolve("same");
  return /** @type {Promise<Written>} */ (inTurn({ reader, writer, root, onEdited, change, guard: false, result: "written" }));
}

// The tags written from doc, or doc(now) of those the save finds, the index file replaced or made; a settings file the page did
// not make is left alone
/**
 * @param {Place & { doc: StudyTags | ((now: StudyTags) => StudyTags), onEdited: Reapply }} set
 * @returns {Promise<void>}
 */
async function tagsWrite({ reader, writer, root, doc, onEdited }) {
  if (await dataWrite({ reader, writer, root, tags: doc, onEdited }) === "not ours") throw notOurs();
}

// One image's own record in the index file changed (req/shell/data/annotations): its tags and description as the tags keep
// them, and its entry in the study index where the index holds one, in one write, every other key kept.
// own(record): the image's record in the tags ({tags, description}, each key there only while it holds
// something) as it is to be, from the one there now; entry(entry, was, now): its index entry as it is to be, from the one
// there now and the record before and after. A settings file the page did not make is left alone. Returns read()'s answer afresh.
/**
 * @param {Place & { onEdited: Reapply, id: string, own: (record: ImageRecord) => ImageRecord, entry: (entry: IndexImage, was: ImageRecord, now: ImageRecord) => IndexImage }} set
 * @returns {Promise<StudySettings>}
 */
function imageWrite({ reader, writer, root, onEdited, id, own, entry }) {
  return save({ reader, writer, root, onEdited, change: (d) => {
    const tags = tagsOf(d.tags), images = { ...tags.images }, was = images[id] || {}, now = { ...own({ ...was }) };
    if (!now.tags?.length) delete now.tags;
    if (!now.description) delete now.description;
    if (Object.keys(now).length) images[id] = now; else delete images[id];
    const out = { ...d, tags: { images, folders: tags.folders } };
    if (d.index?.images?.some((i) => i.id === id)) out.index = { ...d.index, images: d.index.images.map((i) => (i.id === id ? entry({ ...i }, was, now) : i)) };
    return out;
  } });
}

// A model asked for each of the images with an id in ids (req/setup/batch): their index entries given `requested: true`, or with on false
// the request taken back, the key dropped, in one write that leaves every other key of the entry as it is. Returns read()'s answer afresh.
/**
 * @param {Place & { ids: Iterable<string>, on?: boolean, onEdited: Reapply }} set
 * @returns {Promise<StudySettings>}
 */
function requestedWrite({ reader, writer, root, onEdited, ids, on = true }) {
  const asked = new Set(ids);
  /** @param {IndexImage} i @returns {IndexImage} */
  const flagged = (i) => (on ? { ...i, requested: true } : /** @type {IndexImage} */ (Object.fromEntries(Object.entries(i).filter(([k]) => k !== "requested"))));
  return save({ reader, writer, root, onEdited, change: (d) => (d.index ? { ...d, index: { ...d.index, images: d.index.images.map((i) => (asked.has(i.id) ? flagged(i) : i)) } } : d) });
}

// The study index in the index file (req/shell/data/index), {folders, images, hide}, or null while there is none. fresh: the
// index file read again by the id the settings file gave, where the visit's copy would otherwise answer, and the settings file
// with it where that copy names none (req/shell/drive/dialog); an index file that cannot be read leaves the copy
/**
 * @param {RootReader} reader
 * @param {string} root
 * @param {{ fresh?: boolean }} [options]
 * @returns {Promise<ReadIndex | null>}
 */
async function indexNow(reader, root, { fresh = false } = {}) {
  const kept = known.get(root), cached = !!kept;
  // a settings file naming no index file may have been given one since: it is read again with the index
  const s = await readNow(reader, root, { fresh: fresh && cached && !kept.value.indexFile });
  if (fresh && cached && kept.value.indexFile) {
    const held = await parsed(anew(past(reader, true)), /** @type {string} */ (s.indexFile)), index = indexOf(held);
    if (index) {
      kept.value = { ...kept.value, index, ...(held.tags ? { tags: tagsOf(held.tags), tagsHeld: true } : {}) };
      return { ...index, hide: s.hide };
    }
  }
  return s.index ? { ...s.index, hide: s.hide } : null;
}

// The study index written from index ({folders, images}): "written" when it differs from the one there, "same" when it
// does not, "not ours" when the settings file there is not the page's. by: whose page built it; at: when.
/** @type {(set: Place & { index: BuiltIndex, by: string | null, at?: Date, onEdited: Rebuild | Reapply }) => Promise<Written>} */
const indexWrite = ({ reader, writer, root, index, by, at, onEdited }) => dataWrite({ reader, writer, root, index, by, at, onEdited });

// The study's reads and saves, each answering an outcome (req/shell/drive/outcomes)
/** @type {(reader: RootReader, root: string, options?: { fresh?: boolean }) => Pending<ReadOutcome<{ data: string | null, folders: string[] }>>} */
export const readFolders = (reader, root, options) => readAnswer(foldersNow(reader, root, options));
/** @type {(reader: RootReader, root: string, options?: ReadOptions) => Pending<ReadOutcome<StudySettings>>} */
export const read = (reader, root, options) => readAnswer(readNow(reader, root, options));
/** @type {(reader: RootReader, root: string) => Pending<ReadOutcome<{ marks: Record<string, import("../formats/marks.js").Locked>, stage: string | null }>>} */
export const readMarksNow = (reader, root) => readAnswer(marksNow(reader, root));
/** @type {(reader: RootReader, root: string) => Pending<ReadOutcome<TagsDocument>>} */
export const readTags = (reader, root) => readAnswer(tagsNow(reader, root));
/** @type {(reader: RootReader, root: string, options?: { fresh?: boolean }) => Pending<ReadOutcome<ReadIndex | null>>} */
export const readIndex = (reader, root, options) => readAnswer(indexNow(reader, root, options));
/** @type {(start: Place & StudyStart) => Pending<SaveOutcome<boolean>>} */
export const startStudy = (start) => answered(startNow(start));
/** @type {(set: Place & SettingsChange) => Pending<SaveOutcome<StudySettings>>} */
export const setStudy = (set) => answered(setNow(set));
/** @type {(set: Place & FoldersChange) => Pending<SaveOutcome<StudySettings>>} */
export const setFolders = (set) => answered(setFoldersNow(set));
/** @type {(set: Place & { changes: readonly MarkChange[], onEdited: Reapply }) => Pending<SaveOutcome<StudySettings>>} */
export const writeMarks = (set) => answered(marksWrite(set));
/** @type {(set: Parameters<typeof dataWrite>[0]) => Pending<SaveOutcome<"written" | "same">>} */
export const writeStudyData = (set) => answered(dataWrite(set).then((w) => { if (w === "not ours") throw notOurs(); return w; }));
/** @type {(set: Parameters<typeof tagsWrite>[0]) => Pending<SaveOutcome<void>>} */
export const writeTags = (set) => answered(tagsWrite(set));
/** @type {(set: Parameters<typeof imageWrite>[0]) => Pending<SaveOutcome<StudySettings>>} */
export const writeImage = (set) => answered(imageWrite(set));
/** @type {(set: Parameters<typeof requestedWrite>[0]) => Pending<SaveOutcome<StudySettings>>} */
export const writeRequested = (set) => answered(requestedWrite(set));
/** @type {(set: Parameters<typeof indexWrite>[0]) => Pending<SaveOutcome<"written" | "same">>} */
export const writeIndex = (set) => answered(indexWrite(set).then((w) => { if (w === "not ours") throw notOurs(); return w; }));

// What reads a study's root in the remote store, as the signed-in user where anyone is (req/shell/drive/credentials)
// (req/shell/drive/storage): fresh, the same reads past what the storage layer keeps, for a write that merges into what is there now
/** @param {ReadingStore} r @returns {RootReads} */
const readsOf = (r) => ({ all: (id) => r.all(id).orThrow(), named: (folder, names) => r.named(folder, names).orThrow(), text: async (id) => new TextDecoder().decode((await r.file(id, SETTINGS).orThrow()).bytes),
  bytes: async (id) => (await r.file(id, PREVIEWS).orThrow()).bytes, publicly: (id) => r.publicly(id).orThrow(),
  guess: async (id) => { await (r.guess ?? r.file)(id, SETTINGS).orThrow(); },
  ...(r.revisions && r.revision ? { kind: r.kind, revisions: (id) => /** @type {NonNullable<ReadingStore["revisions"]>} */ (r.revisions)(id).orThrow(),
    revision: async (id, rev) => new TextDecoder().decode(await /** @type {NonNullable<ReadingStore["revision"]>} */ (r.revision)(id, rev).orThrow()) } : {}),
  ...(r.name ? { exists: (id) => /** @type {NonNullable<ReadingStore["name"]>} */ (r.name)(id).answer().then((a) => { const o = a.peek(); if (o.kind === "ok" || o.kind === "missing") return o.kind === "ok"; a.orThrow(); return false; }) } : {}) });
/** @type {(remote: ReadingStore & { fresh?: ReadingStore }) => RootReader} */
export const rootReader = (remote) => ({ ...readsOf(remote), ...(remote.fresh ? { fresh: readsOf(remote.fresh) } : {}) });

// An index's entries with no hidden tags key, which the page never writes there and a file edited by hand may hold
/** @template {{ images: IndexImage[] }} I @param {I} ix @returns {I} */
const entriesWithoutHidden = (ix) => ({ ...ix, images: ix.images.map((i) => ("hidden_tags" in i ? Object.fromEntries(Object.entries(i).filter(([k]) => k !== "hidden_tags")) : i)) });
// The study as the study page may hold it (req/shell/data/hidden-tags): no hidden tag in its tags or its index, no hide rule naming
// what hidden tags alone carry, and no group key of before, which nothing reads; tags, the study's raw tags, hidden tags and all
/** @param {Look} look @param {StudyTags} tags @param {IndexImage[] | undefined} images @returns {Look} */
const lookWithoutHidden = (look, tags, images) => rulesWithoutHidden(look, tags, (images ?? []).map((i) => i.tags ?? []));
/** @param {StudySettings} s @returns {StudySettings} */
function settingsWithoutHidden(s) {
  const look = lookWithoutHidden({ hide: s.hide }, s.tags, s.index?.images);
  /** @type {SettingsDoc | null} */
  let doc = s.doc;
  if (doc) {
    doc = { ...doc };
    delete doc.group;
    if ("hide" in doc) doc.hide = look.hide;
    if (doc.tags) doc.tags = withoutHidden(doc.tags);
    if (doc.index) doc.index = entriesWithoutHidden(doc.index);
  }
  return { ...s, ...look, doc, tags: withoutHidden(s.tags), index: s.index && entriesWithoutHidden(s.index) };
}

// The study on show's place in the remote store, for the page: remote the store, manifest() the study.
// Its reads are the store's own, as the signed-in user where anyone is (req/shell/drive/credentials).
// hiddenTags: whether it answers the study's hidden tags (req/shell/data/hidden-tags), as Study Setup's alone does; without, what it
// answers holds none, and the saves made through its reader keep every one the files hold.
/**
 * @param {PlaceStore} remote
 * @param {() => StoreManifest | null} manifest
 * @param {{ hiddenTags?: boolean }} [options]
 */
export function studyPlace(remote, manifest, { hiddenTags = false } = {}) {
  const reader = rootReader(remote);
  const root = () => remote.study(manifest()).root;
  /** @param {ReadOptions} [options] */
  const settings = async (options = {}) => {
    if (!root()) return null;
    const s = await readNow(reader, /** @type {string} */ (root()), options);
    return hiddenTags ? s : settingsWithoutHidden(s);
  };
  /** @param {{ fresh?: boolean }} [options] */
  const folders = async (options = {}) => (root() ? foldersNow(reader, /** @type {string} */ (root()), options) : null);
  return {
    reader, root, settings,
    // the saves a tab closed under, finished where another's came between, for a user the store lets save (req/shell/drive/save-check)
    finishCutShort: (/** @type {Pick<RootWriter, "replace">} */ writer) => finishCutShort(reader, writer),
    // the root's Literature folder (req/setup/literature), by id, null for none: from the root's listing the page last made, read only
    // where it has made none
    async literature() {
      if (!root()) return null;
      if (!literatureIn.has(/** @type {string} */ (root()))) await settings();
      return literatureIn.get(/** @type {string} */ (root())) ?? null;
    },
    // the store's entry for a data folder's previews file, null for none, undefined when the store could not say: the file
    // the settings file names, with no listing (req/shell/drive/previews); where it names none, the one in listed, a listing
    // of the folder the page made anyway, which the next ordinary write of the settings file then names; with neither, none.
    // fresh: read past the visit's copy
    /**
     * @param {string} folder
     * @param {{ fresh?: boolean, listed?: readonly ListedPreviews[] }} [options]
     * @returns {Promise<ListedPreviews | null | undefined>}
     */
    async previewsOf(folder, { fresh = false, listed } = {}) {
      try {
        const s = await settings({ fresh }), id = s?.previewFiles?.[folder];
        if (id) return listed?.find((f) => f.id === id) ?? { id, name: PREVIEWS, folder: false, check: s.previewShas?.[id] ?? null };
        const found = listed?.find((f) => !f.folder && f.name.toLowerCase() === PREVIEWS.toLowerCase()) ?? null;
        if (found) namePreviews(/** @type {string} */ (root()), folder, found.id, checkOf(found));
        return found;
      } catch (e) { console.warn("the study's previews could not be found:", e); return undefined; }
    },
    // the ids of a data folder's previews file and model summary, for the next ordinary write of the settings file to name
    namePreviews: (/** @type {string} */ folder, /** @type {string} */ id, /** @type {string | null | undefined} */ check) => namePreviews(/** @type {string} */ (root()), folder, id, check),
    nameSummary: (/** @type {string} */ folder, /** @type {string} */ id) => nameSummary(/** @type {string} */ (root()), folder, id),
    // what was written into the root or beside its images, read afresh next time
    forgetPreviews() { if (root()) forget(/** @type {string} */ (root())); },
    // the folders Load browses: the listed folders (req/shell/data/folders); [] for a study with no root
    async dataFolders() {
      if (!root()) return [];
      try { return /** @type {StudySettings} */ (await settings()).folders; } catch { return [/** @type {string} */ (root())]; }
    },
    // the study index (req/shell/data/index), from the index file's read of the visit, or read again where fresh; null for none
    // or a study with no root
    async index({ fresh = false } = {}) {
      if (!root()) return null;
      const held = await indexNow(reader, /** @type {string} */ (root()), { fresh });
      const tags = known.get(/** @type {string} */ (root()))?.value.tags ?? tagsOf(null);
      const ix = held && !hiddenTags ? { ...entriesWithoutHidden(held), ...lookWithoutHidden(held, tags, held.images) } : held;
      remote.indexed(ix?.images);
      return ix;
    },
    // the marks and the stage as the settings file says them now (readMarksNow); null for a study with no root
    marksNow: async () => (root() ? marksNow(reader, /** @type {string} */ (root())) : null),
    // what was written into the settings or index file, read afresh next time
    forgetIndex() { if (root()) forget(/** @type {string} */ (root())); },
    // {manager, tagger}: whether the store lets the signed-in user write to the root and to every listed folder, all asked in one
    // request (req/shell/data/roles); both false for nobody signed in or a study with no root; unknown where the store did not
    // say, which is never a no (req/shell/drive/outcomes)
    /** @returns {Pending<Ok<{ manager: boolean, tagger: boolean }> | Unknown>} */
    roles() {
      if (!root() || !remote.signedIn()) return now(ok({ manager: false, tagger: false }));
      /** @param {unknown} e @returns {Unknown} */
      const unsaid = (e) => { const r = refusalOf(e); return r.kind === "unknown" ? r : { kind: "unknown", why: "failed", message: r.message, error: r.error }; };
      /** @typedef {Ok<{ manager: boolean, tagger: boolean }> | Unknown} RolesOutcome */
      return new Pending(/** @type {Promise<Answer<RolesOutcome>>} */ ((async () => {
        /** @type {string[]} */
        let listed;
        try { listed = (await folders())?.folders ?? []; } catch (e) { return new Answer(unsaid(e)); }
        const asked = [...new Set([/** @type {string} */ (root()), ...listed])];
        let answers;
        try { answers = await remote.canWrite(asked).orThrow(); } catch (e) { return new Answer(unsaid(e)); }
        if (answers.some((a) => a === null)) return new Answer(unsaid(new Error(`${remote.label ?? "The store"} did not say who may write this study`)));
        const may = new Map(asked.map((id, k) => [id, !!answers[k]]));
        return new Answer(ok({ manager: /** @type {boolean} */ (may.get(/** @type {string} */ (root()))), tagger: listed.length > 0 && listed.every((id) => may.get(id)) }));
      })()));
    },
  };
}
