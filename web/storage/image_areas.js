// An image's areas file (req/shell/data/areas-file): its damaged areas and area of interest, kept in `<stem>_areas.json` in the
// image's own folder, each area its outline with who marked it and when. Reading goes through `reader` (named(folder, names) as
// the entries of those names, text(id), fresh: the same past the storage layer's cache); writing through the signed-in user's
// writer, the layer's own. A kind with every area taken off is written empty, never trashed: the store lets only a file's
// owner trash it.
"use strict";
import { areasName, repeated } from "../formats/image_names.js";
import { Answer, Pending, ok, refusalOf } from "./outcomes.js";
import { checkOf } from "./contents_check.js";
import { TRIES, beginSave, copyFrom, copyOf, countingCopy, dropCopy, keepCopy, putOver, setCopy } from "./chained_saves.js";

export const AREAS_FORMAT = "rauntruth-areas/1";
const KINDS = /** @type {const} */ (["damaged", "interest"]);

/** @typedef {"damaged" | "interest"} AreaKind */
/** @typedef {number[][]} Outline */
/** @typedef {{outline: Outline, by?: string, at?: string, [key: string]: unknown}} Area */
/** @typedef {{format: string, image?: {name: string, sha256?: string}, damaged: Area[], interest: Area[], [key: string]: unknown}} AreasDoc */
/** @typedef {{id: string, name: string, folder?: boolean, modified?: string | null, sha?: string | null, check?: string | null, version?: number | null, head?: string | null}} AreasEntry */
/** @typedef {{named(folder: string, names: string[]): Promise<AreasEntry[]>, text(id: string): Promise<string>, revisions?(id: string): Promise<string[]>, revision?(id: string, revision: string): Promise<string>, fresh?: AreasReader}} AreasReader */
/** @typedef {Pick<import("./study_root.js").RootWriter, "create" | "replace">} AreasWriter */
/** @typedef {{file: AreasFile | null, doc: AreasDoc} | {refused: "repeated"}} AreasSaved */
/** @typedef {import("./study_root.js").SaveOutcome<AreasSaved>} AreasOutcome */
/** @typedef {{name: string, sha256?: string | null}} AreasImage */
/** @typedef {{id: string, sha: string | null, modified: string | null}} AreasFile */
/** @typedef {(doc: AreasDoc) => AreasDoc} AreasChange */

/** @param {unknown} p */
const point = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "number" && Number.isFinite(v));
/** @param {unknown} a @returns {a is Area} */
const usable = (a) => !!a && typeof a === "object" && Array.isArray(/** @type {Area} */ (a).outline)
  && /** @type {Area} */ (a).outline.length >= 3 && /** @type {Area} */ (a).outline.every(point);

/** @returns {AreasDoc} */
const empty = () => ({ format: AREAS_FORMAT, damaged: [], interest: [] });

// the file's text as a document: one that is not JSON is no areas, and an area without an outline of three [x, y] points is left out
/**
 * @param {string} text
 * @returns {AreasDoc}
 */
export function parseAreas(text) {
  let got;
  try { got = JSON.parse(text); } catch { console.warn("An image's areas file is not JSON: it is read as no areas."); return empty(); }
  if (!got || typeof got !== "object" || Array.isArray(got)) return empty();
  const doc = { ...got, format: typeof got.format === "string" ? got.format : AREAS_FORMAT };
  for (const k of KINDS) doc[k] = Array.isArray(got[k]) ? got[k].filter(usable) : [];
  return /** @type {AreasDoc} */ (doc);
}

// the outlines alone, by kind: what the page, the study's Python and the summary are handed
/**
 * @param {AreasDoc} doc
 * @returns {{damaged: Outline[], interest: Outline[]}}
 */
export const outlinesOf = (doc) => ({ damaged: doc.damaged.map((a) => a.outline), interest: doc.interest.map((a) => a.outline) });

/** @param {AreasDoc} doc */
export const areasText = (doc) => JSON.stringify(doc);

// a change adding an area of that kind, marked by `by` at `at`
/**
 * @param {AreaKind} kind
 * @param {Outline} outline
 * @param {string} by
 * @param {string} at
 * @returns {AreasChange}
 */
export const withArea = (kind, outline, by, at) => (doc) => ({ ...doc, [kind]: [...doc[kind], { outline, by, at }] });
// a change taking off the areas of that kind with these outlines, those the person saw; any other marked since stays
/**
 * @param {AreaKind} kind
 * @param {readonly Outline[]} seen
 * @returns {AreasChange}
 */
export const without = (kind, seen) => {
  const gone = new Set(seen.map((o) => JSON.stringify(o)));
  return (doc) => ({ ...doc, [kind]: doc[kind].filter((a) => !gone.has(JSON.stringify(a.outline))) });
};

// the file's text as the document a save changes: one that is not JSON is never taken for one with no areas, as the save would
// write over what it holds
/** @param {string} text @param {string} name @returns {AreasDoc} */
function areasToChange(text, name) {
  try { JSON.parse(text); } catch { throw Object.assign(new Error(`${name}, in the image's folder, is damaged and could not be read, so nothing was saved. Restore an earlier version of it`), { status: 400 }); }
  return parseAreas(text);
}

// what this visit last read or wrote of each areas file, by its id: the store's word on its contents (contents_check.js) and its document
/** @type {Map<string, {check: string, doc: AreasDoc}>} */
const held = new Map();
// the id of the areas file this visit last found or wrote for each image, by its folder and the file's name
/** @type {Map<string, string>} */
const found = new Map();
/** @param {string} folder @param {AreasImage} image */
const at = (folder, image) => `${folder}/${areasName(image.name)}`;

// the image's areas file in its folder, or null: the one modified last where several have its name
/** @type {(reader: AreasReader, folder: string, image: AreasImage) => Promise<AreasEntry | null>} */
async function fileOf(reader, folder, image) {
  const name = areasName(image.name), got = (await reader.named(folder, [name])).filter((f) => !f.folder && f.name === name);
  got.sort((a, b) => (a.modified ?? "").localeCompare(b.modified ?? "") || a.id.localeCompare(b.id));
  const f = got.at(-1) ?? null;
  if (f) found.set(at(folder, image), f.id); else found.delete(at(folder, image));
  return f;
}
/** @type {(f: AreasEntry) => AreasFile} */
const fileEntry = (f) => ({ id: f.id, sha: f.sha ?? null, modified: f.modified ?? null });

// The image's areas as its folder holds them now, {file, doc}: one request looking the file up by name, and a download only
// where there is one this visit does not already hold unchanged. names: the file names of the image's folder; an image another
// of them shares its name with has no areas file, and nothing is asked.
/**
 * @param {object} read
 * @param {AreasReader} read.reader
 * @param {string} read.folder
 * @param {AreasImage} read.image
 * @param {string[]} read.names
 * @returns {Promise<{file: AreasFile | null, doc: AreasDoc}>}
 */
export async function readAreas({ reader, folder, image, names }) {
  if (repeated(names).includes(image.name)) return { file: null, doc: empty() };
  reader = reader.fresh ?? reader;
  const f = await fileOf(reader, folder, image);
  if (!f) return { file: null, doc: empty() };
  const had = held.get(f.id), check = checkOf(f);
  if (had && check && had.check === check) {
    const copy = await copyOf(f.id);
    if (copy) keepCopy(f, copy.text);
    return { file: fileEntry(f), doc: had.doc };
  }
  const text = await reader.text(f.id), doc = parseAreas(text);
  keepCopy(f, text);
  if (check) held.set(f.id, { check, doc });
  return { file: fileEntry(f), doc };
}

// The change applied to the image's areas file and written, {file, doc}: to the copy this visit holds, nothing read first, and again to
// what another device saved meanwhile where the check after the write finds one (req/shell/drive/save-check); to the file as it is now
// where the visit holds none. The file is made only where the change leaves an area in it, else nothing is written and file is null. {refused: "repeated"}, nothing asked or written, where another of names shares the image's name.
// Answers an outcome (req/shell/drive/outcomes), the read's or the write's that failed.
/**
 * @param {object} save
 * @param {AreasReader} save.reader
 * @param {AreasWriter} save.writer
 * @param {string} save.folder
 * @param {AreasImage} save.image
 * @param {string[]} save.names
 * @param {AreasChange} save.change
 * @param {import("../formats/save_policy.js").Reapply} save.onEdited
 * @returns {Pending<AreasOutcome>}
 */
export const saveAreas = (save) => new Pending(areasWrite(save).then((v) => new Answer(/** @type {AreasOutcome} */ (ok(v))),
  (e) => new Answer(/** @type {AreasOutcome} */ (refusalOf(e)))));
/** @type {(save: Parameters<typeof saveAreas>[0]) => Promise<AreasSaved>} */
async function areasWrite({ reader, writer, folder, image, names, change, onEdited }) {
  if (repeated(names).includes(image.name)) return { refused: "repeated" };
  reader = reader.fresh ?? reader;
  const name = areasName(image.name), place = at(folder, image), about = { image: { name: image.name, ...(image.sha256 ? { sha256: image.sha256 } : {}) } };
  const saving = beginSave();
  try {
    let id = found.get(place), copy = id && reader.revisions ? await copyOf(id) : null, written = false;
    for (let k = 0; k < TRIES; k++) {
      let was = empty();
      if (copy) was = areasToChange(copy.text, name);
      else {
        // the file this visit last found there is read at once with the look for it, and used where that finds the same one
        const text = id ? reader.text(id) : null;
        text?.catch(() => {});
        const f = await fileOf(reader, folder, image), now = f ? await (text && f.id === id ? text : reader.text(f.id)) : null;
        if (f && now != null) { was = areasToChange(now, f.name); keepCopy(f, now); }
        id = f?.id; copy = f && now != null && reader.revisions ? await copyFrom(f, now) : null;
        // answered at another moment than its listing: read again
        if (f?.head && checkOf(f) && reader.revisions && !copy) continue;
      }
      if (copy && !copy.sound) {
        copy = await countingCopy(/** @type {import("./chained_saves.js").PastVersions} */ (reader), copy);
        was = areasToChange(copy.text, name);
      }
      const doc = { ...change(was), ...about };
      if (!id && !doc.damaged.length && !doc.interest.length) return { file: null, doc };
      const text = areasText(doc), blob = new Blob([text], { type: "application/json" });
      if (!id || !copy) {
        let w;
        try { w = await (id ? writer.replace(id, blob, { onEdited }) : writer.create(folder, name, blob, { again: true })).orThrow(); } catch (e) {
          // someone else's marks came first: the change is made again on them
          if (id || refusalOf(e).kind !== "changed") throw e;
          continue;
        }
        const sha = w.sha ?? null, check = checkOf(w);
        found.set(place, w.id); keepCopy(w, text);
        if (check) held.set(w.id, { check, doc });
        return { file: { id: w.id, sha, modified: null }, doc };
      }
      let put;
      try { put = await putOver({ versions: /** @type {import("./chained_saves.js").PastVersions} */ (reader), writer, copy, doc, saving, onEdited, at: { name, folder } }); } catch (e) {
        // a copy of a file since deleted: what is there now is read
        if (written || refusalOf(e).kind !== "missing") throw e;
        put = null;
      }
      if (!put || "elsewhere" in put) { dropCopy(id); held.delete(id); found.delete(place); id = undefined; copy = null; continue; }
      written = true; setCopy(id, put.copy);
      if (put.counts) { if (put.check) held.set(id, { check: put.check, doc }); else held.delete(id); return { file: { id, sha: put.sha, modified: null }, doc }; }
      copy = put.copy;
    }
    throw new Error("Others were marking the image at the same moment, again and again. Try again.");
  } finally { saving.end(); }
}
