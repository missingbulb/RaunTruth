// A study's models (req/shell/extractions/model, req/shell/extractions/layout, req/shell/extractions/save, req/shell/extractions/unique-names):
// each image's one model is `<stem>_model.json` in the image's own folder, which everyone's saves add to. The functions of a model take
// the image's folder. Reading goes through `reader` (the public folders, no sign-in: all(folder) as [{id, name, folder, modified,
// properties}], named(folder, names) as the entries of those names, text(id)); writing through `writer` (the signed-in user's:
// folder(parent, name), create(parent, name, blob), replace(id, blob, {keepForever})).
"use strict";
import { refuse, override } from "../formats/save_policy.js";
import { canonical, extendsHistory } from "./truth_actions.js";
import { modelText, parseModel } from "./model_file.js";
import { modelName, repeated } from "../formats/image_names.js";
/** @import { ModelDoc } from "./model_file.js" */
/** @import { Columns } from "./truth_actions.js" */
/** @import { ImageMarks, Marks } from "./lock.js" */
/** @import { Pending } from "../storage/outcomes.js" */
/** @import { ReadOutcome } from "../storage/drive.js" */

/** @typedef {{id: string, name: string, folder?: boolean, modified?: string | null, sha?: string | null, version?: number | null, head?: string | null}} FolderEntry */
/** @typedef {{named(folder: string, names: string[]): Promise<FolderEntry[]>, text(id: string): Promise<string>, fresh?: ModelReader}} ModelReader */
/** @typedef {{id: string, sha256Checksum?: string | null, between?: boolean}} Written */
/** @typedef {{create(parent: string, name: string, blob: Blob): Pending<ReadOutcome<Written>>, replace(id: string, blob: Blob, options: {onEdited: import("../formats/save_policy.js").SavePolicy, keepForever?: boolean, since?: {version?: number | null, head?: string | null}}): Pending<ReadOutcome<Written>>}} ModelWriter */
/** @typedef {{name: string, [key: string]: unknown}} NamedImage */
/** @typedef {{id: string, name: string, modified: string | null | undefined, sha: string | null, by: null, run: null, model: true}} ModelEntry */
/** @typedef {{refused: "repeated"}} Refused */
/** @typedef {{moved: {doc: ModelDoc | null, id: string | null, modified: string | null | undefined}}} Moved */

/** @param {string} name */
const stem = (name) => name.replace(/\.[^.]*$/, "");

// what the image's files are named for: its stem and the first 8 hex of its SHA-256
/**
 * @param {string} name
 * @param {string} sha
 * @returns {string}
 */
export const analysisName = (name, sha) => `${stem(name)}__${sha.slice(0, 8)}`;
// the image's model, beside it
/**
 * @param {NamedImage} image
 * @returns {string}
 */
export const modelFile = (image) => modelName(image.name);
// What the image's own folder holds of its model, {model}: one request asking for its name alone; model {id, name, modified, sha, by,
// run, model: true} as files() gives it, or null where there is none
/**
 * @param {ModelReader} reader
 * @param {string} folder
 * @param {NamedImage} image
 * @returns {Promise<{model: ModelEntry | null}>}
 */
export async function lookup(reader, folder, image) {
  const got = await reader.named(folder, [modelFile(image)]), model = got.find((f) => !f.folder && f.name === modelFile(image));
  return { model: model ? { id: model.id, name: model.name, modified: model.modified, sha: model.sha ?? null, by: null, run: null, model: true } : null };
}
// the study file's marks for one image, by its SHA-256, {locked: {file, by}} where it is locked (lock.js)
/**
 * @param {Marks | null | undefined} marks
 * @param {string | null | undefined} sha
 * @returns {ImageMarks}
 */
export const marksOf = (marks, sha) => (sha && marks && typeof marks[sha] === "object" ? marks[sha] : {});

/** @param {ModelDoc} doc */
const json = async (doc) => new Blob([await modelText(doc)], { type: "application/json" });
// the entry of that name in folder, or null: one request
/** @type {(reader: ModelReader, folder: string, name: string, isFolder?: boolean) => Promise<FolderEntry | null>} */
const one = async (reader, folder, name, isFolder = false) => (await reader.named(folder, [name])).find((f) => f.name === name && !!f.folder === isFolder) || null;
/** @type {(reader: ModelReader, folder: string, image: NamedImage) => Promise<FolderEntry | null>} */
const modelIn = (reader, folder, image) => one(reader, folder, modelFile(image));
// whether another image among names, those of the image's folder, shares its name once the extension is dropped (req/shell/extractions/unique-names)
/**
 * @param {string[]} names
 * @param {NamedImage} image
 * @returns {boolean}
 */
export const sharesName = (names, image) => repeated(names).includes(image.name);
// remote: the store, named in the line
/**
 * @param {{short: string}} remote
 * @returns {string}
 */
export const REPEATED = (remote) => `Another image in this folder has this name. Rename one in ${remote.short} so each can have its own model.`;
// what a document's history is, to tell whether the model on the store is still the one a page last loaded or saved
/**
 * @param {ModelDoc | null | undefined} doc
 * @returns {string}
 */
export const historyKey = (doc) => canonical(doc?.history ?? null);
// how many times the model's listing may move between the read and the write before the save gives way to it
const TRIES = 3;

// The document written as the image's model in its folder (req/shell/extractions/save-safe), never over newer work: the model
// there is read first, and written over only where it is the one this page last loaded or saved (known, its historyKey, or null)
// or where doc's history holds every session of its; it is asked for again just before the write, and a model that moved
// meanwhile is judged again. The store offers no write conditional on a file's content, so what was saved between that and the write
// is looked for after it (req/shell/drive/save-check): clashed, true where someone else's was, now a past version under this one,
// which nothing merges or takes back. {id, key, sha, clashed} once written, key the historyKey of doc, sha the written file's SHA-256 where the store gave it, else
// null; {moved: {doc, id, modified}}, the model there, where it is not; {refused: "repeated"}, with nothing asked or written, where
// another of names, the file names of the image's folder, shares the image's name. columns: those the study writes its actions by.
// over: the person chose to replace the model there, whatever it holds; the store keeps the one replaced as a past version.
/**
 * @param {object} save
 * @param {ModelReader} save.reader
 * @param {ModelWriter} save.writer
 * @param {string} save.folder
 * @param {NamedImage} save.image
 * @param {string[]} save.names
 * @param {ModelDoc} save.doc
 * @param {string | null} [save.known]
 * @param {Columns} [save.columns]
 * @param {boolean} [save.over]
 * @returns {Promise<Refused | Moved | {id: string, key: string, sha: string | null, clashed: boolean}>}
 */
export async function saveModel({ reader, writer, folder, image, names, doc, known = null, columns, over = false }) {
  if (sharesName(names, image)) return { refused: "repeated" };
  const file = await json(doc);
  // what is there now, past what the storage layer keeps (req/shell/drive/storage)
  reader = reader.fresh ?? reader;
  let there = await modelIn(reader, folder, image);
  for (let k = 0; !over; k++) {
    if (there) {
      const theirs = parseModel(await reader.text(there.id));
      if (historyKey(theirs) !== known && !(await extendsHistory(theirs?.history, doc.history, { columns }))) return { moved: { doc: theirs, id: there.id, modified: there.modified } };
    }
    const now = await modelIn(reader, folder, image);
    if (now?.id === there?.id && now?.modified === there?.modified) { there = now; break; }
    if (k + 1 >= TRIES) return { moved: { doc: now ? parseModel(await reader.text(now.id)) : null, id: now?.id ?? null, modified: now?.modified ?? null } };
    there = now;
  }
  const onEdited = over ? override("the person was shown the other model and chose to save over it") : refuse({ history: known });
  const r = there ? await writer.replace(there.id, file, { onEdited, keepForever: true, ...(over ? {} : { since: { version: there.version, head: there.head } }) }).orThrow() : await writer.create(folder, modelFile(image), file).orThrow();
  return { id: r?.id ?? r, key: historyKey(doc), sha: r?.sha256Checksum ?? null, clashed: !!r?.between };
}

// A batch run's document written as the image's model in its folder where it has none, or over the one there where over is set
// (req/setup/batch), keeping the store's old revision: {id, kept}, kept true where a model was there and left alone; {refused:
// "repeated"}, with nothing asked or written, as saveModel says it.
/**
 * @param {object} put
 * @param {ModelReader} put.reader
 * @param {ModelWriter} put.writer
 * @param {string} put.folder
 * @param {NamedImage} put.image
 * @param {string[]} put.names
 * @param {ModelDoc} put.doc
 * @param {boolean} [put.over]
 * @returns {Promise<Refused | {id: string, kept: boolean}>}
 */
export async function putModel({ reader, writer, folder, image, names, doc, over = false }) {
  if (sharesName(names, image)) return { refused: "repeated" };
  const there = (await lookup(reader.fresh ?? reader, folder, image)).model?.id ?? null;
  if (there && !over) return { id: there, kept: true };
  const file = await json(doc);
  const r = there ? await writer.replace(there, file, { onEdited: override("the owner asked the run to save over the models there"), keepForever: true }).orThrow() : await writer.create(folder, modelFile(image), file).orThrow();
  return { id: r?.id ?? r, kept: false };
}
