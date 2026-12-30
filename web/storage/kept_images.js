// What the storage layer (storage.js) keeps on this device of the images and previews files the page reads from the remote store:
// the images themselves, kept while Auto-save images is on (req/shell/drive/kept-images), and a folder's previews file
// (req/shell/drive/previews). Both pages read them through the layer, so neither downloads what this device holds.
"use strict";
import { readPreviews } from "./previews.js";
import { checkOf } from "./contents_check.js";
/** @import { Previews, StudyLook } from "./previews.js" */
/** @import { StoreError, StoreFile, StoreFolderLink, ReadOutcome } from "./store_contract.js" */
/** @import { Pending } from "./outcomes.js" */

/**
 * An image kept on this device
 * @typedef {{ name: string, bytes: ArrayBuffer }} KeptImage
 */
/**
 * Where an image kept is: its folders under the study's link, and the study it was kept in
 * @typedef {{ path?: string[], study?: string, kind?: string }} KeptWhere
 */
/**
 * A folder in the remote store, as its previews are kept by
 * @typedef {{ id: string }} PreviewsFolder
 */
/**
 * A folder's previews file, as a listing or the settings file gives it
 * @typedef {{ id: string, name: string, sha?: string | null, check?: string | null }} PreviewsFile
 */
/**
 * from: the store the file is read from
 * @typedef {{ from: { wait: { on(): boolean }, file(id: string, name: string): Pending<ReadOutcome<StoreFile | StoreFolderLink>> }, spacing?: number | null, look?: StudyLook, study?: string, throttle?: () => void, stored?: () => void }} PreviewsOptions
 */

// Cache Storage, + remote id: an image downloaded from the remote store, its file name (URI-encoded) and when it was saved
// in the headers
export const IMAGES = "rauntruth-images-v1", IMAGE_NAME = "x-rauntruth-name", IMAGE_AT = "x-rauntruth-saved-at";
// and, for one kept since offline came, its folders under the study's link (a JSON list, URI-encoded) and the study
export const IMAGE_PATH = "x-rauntruth-path", IMAGE_STUDY = "x-rauntruth-study";
// and, where it is of a store named to it, that store's kind
export const IMAGE_STORE = "x-rauntruth-store";
// each entry the page keeps records its body's size, so what this device keeps is sized without reading it
export const KEPT_SIZE = "content-length";
// a kept entry's size: the one it records, else, kept before entries recorded it, its body's
/** @param {Response} r */
export const keptSize = async (r) => { const said = r.headers.get(KEPT_SIZE); return said && /^\d+$/.test(said) ? Number(said) : (await r.blob()).size; };
// Cache Storage, + remote folder id: the folder's RaunTruth-previews.tiff, the store's word on its contents (contents_check.js), the folder's name and the study it was read in in the headers
export const FOLDER_PREVIEWS = "rauntruth-previews-v1", PREVIEWS_SHA = "x-rauntruth-sha256";
// the paths each of those caches keeps its entries under, + remote id
const PREVIEWS_PATH = "drive-previews/";
const CACHED_IMAGE_PATH = "drive-image/";

// images downloaded from the remote store, kept on this device while Auto-save images is on
/** @param {string} id */
export const imageUrl = (id) => new URL(CACHED_IMAGE_PATH + encodeURIComponent(id), location.href).href;
/**
 * @param {string} id
 * @returns {Promise<KeptImage | null>}
 */
export async function savedImage(id) {
  try {
    const r = await (await caches.open(IMAGES)).match(imageUrl(id));
    return r ? { name: decodeURIComponent(/** @type {string} */ (r.headers.get(IMAGE_NAME))), bytes: await r.arrayBuffer() } : null;
  } catch { return null; }
}

// an image downloaded, kept: its bytes copied at once, before the caller hands them on; where: {path, study}, the folders it is in under
// the study's link and the study it was kept in
/**
 * @param {string} id
 * @param {string} name
 * @param {ArrayBuffer} bytes
 * @param {KeptWhere} [where]
 * @returns {Promise<void>}
 */
export function keepImage(id, name, bytes, where = {}) {
  const body = new Blob([bytes]);
  const headers = { [IMAGE_NAME]: encodeURIComponent(name), [IMAGE_AT]: String(Date.now()), [IMAGE_PATH]: encodeURIComponent(JSON.stringify(where.path || [])), [IMAGE_STUDY]: where.study || "", ...(where.kind ? { [IMAGE_STORE]: where.kind } : {}), [KEPT_SIZE]: String(body.size) };
  return caches.open(IMAGES).then((c) => c.put(imageUrl(id), new Response(body, { headers }))).catch((e) => console.warn("image not saved:", e));
}

/** @param {{ id: string }} folder */
const keptPreviewsUrl = (folder) => new URL(PREVIEWS_PATH + encodeURIComponent(folder.id), location.href).href;
// a folder's previews file, read: the copy kept on this device while the store says the same of the file's contents, else downloaded and
// kept; null when there is none to read. spacing: the µm between a stack's slices the study states; study: the study it is read in;
// throttle() and stored(): told the store throttled the download, and that the device keeps more
// the same file asked for again while it is read shares the one read
/** @type {Map<string, Promise<Previews | null>>} */
const reading = new Map();
/**
 * @param {PreviewsFolder} folder
 * @param {PreviewsFile} f
 * @param {PreviewsOptions} options
 * @returns {Promise<Previews | null>}
 */
export function folderPreviews(folder, f, options) {
  const k = `${folder.id}\0${f.id}\0${checkOf(f) || ""}`;
  if (!reading.has(k)) reading.set(k, readFolderPreviews(folder, f, options).finally(() => reading.delete(k)));
  return /** @type {Promise<Previews | null>} */ (reading.get(k));
}
/**
 * @param {PreviewsFolder} folder
 * @param {PreviewsFile} f
 * @param {PreviewsOptions} options
 * @returns {Promise<Previews | null>}
 */
async function readFolderPreviews(folder, f, { from, spacing = null, look, study = "", throttle = () => {}, stored = () => {} }) {
  const url = keptPreviewsUrl(folder), check = checkOf(f);
  try {
    const cache = await caches.open(FOLDER_PREVIEWS), kept = await cache.match(url);
    if (kept && check && kept.headers.get(PREVIEWS_SHA) === check) return readPreviews(await kept.arrayBuffer(), spacing, look);
    if (from.wait.on()) return null;
    const got = /** @type {StoreFile} */ (await from.file(f.id, f.name).orThrow());
    const body = new Blob([got.bytes]);
    await cache.put(url, new Response(body, { headers: { [PREVIEWS_SHA]: check || "", [IMAGE_STUDY]: study || "", [KEPT_SIZE]: String(body.size) } }));
    stored();
    return readPreviews(got.bytes, spacing, look);
  } catch (e) {
    if (/** @type {StoreError} */ (e).throttled) throttle();
    // a file the settings file names and the store holds no longer is no previews, not a failure
    else if (/** @type {StoreError} */ (e).status !== 404) console.warn("no previews for this folder:", e);
    return null;
  }
}
// the copy of a folder's previews kept on this device, while the store cannot say which file is current (offline)
/**
 * @param {{ id: string }} folder
 * @param {number | null} [spacing]
 * @param {StudyLook} [look]
 * @returns {Promise<Previews | null>}
 */
export async function keptPreviews(folder, spacing = null, look) {
  try { const kept = await (await caches.open(FOLDER_PREVIEWS)).match(keptPreviewsUrl(folder)); return kept ? readPreviews(await kept.arrayBuffer(), spacing, look) : null; } catch { return null; }
}
