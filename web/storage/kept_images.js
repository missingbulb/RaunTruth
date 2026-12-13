// What the storage layer (storage.js) keeps on this device of the images and previews files the page reads from the remote store:
// the images themselves, kept while Auto-save images is on (req/shell/drive/kept-images), and a folder's previews file
// (req/shell/drive/previews). Both pages read them through the layer, so neither downloads what this device holds.
"use strict";
import { readPreviews } from "./previews.js";
import { store as remote } from "./storage.js";
import { throttled } from "./drive_throttle.js";

// Cache Storage, + remote id: an image downloaded from the remote store, its file name (URI-encoded) and when it was saved
// in the headers
export const IMAGES = "nor-images-v1", IMAGE_NAME = "x-nor-name", IMAGE_AT = "x-nor-saved-at";
// and, for one kept since offline came, its folders under the study's link (a JSON list, URI-encoded) and the study
export const IMAGE_PATH = "x-nor-path", IMAGE_STUDY = "x-nor-study";
// Cache Storage, + remote folder id: the folder's RaunTruth-previews.tiff, its SHA-256, the folder's name and the study it was read in in the headers
export const FOLDER_PREVIEWS = "nor-previews-v1", PREVIEWS_SHA = "x-nor-sha256";
// the paths each of those caches keeps its entries under, + remote id
const PREVIEWS_PATH = "drive-previews/";
const CACHED_IMAGE_PATH = "drive-image/";

// images downloaded from the remote store, kept on this device while Auto-save images is on
export const imageUrl = (id) => new URL(CACHED_IMAGE_PATH + encodeURIComponent(id), location.href).href;
export async function savedImage(id) {
  try {
    const r = await (await caches.open(IMAGES)).match(imageUrl(id));
    return r ? { name: decodeURIComponent(r.headers.get(IMAGE_NAME)), bytes: await r.arrayBuffer() } : null;
  } catch { return null; }
}

// an image downloaded, kept: its bytes copied at once, before the caller hands them on; where: {path, study}, the folders it is in under
// the study's link and the study it was kept in
export function keepImage(id, name, bytes, where = {}) {
  const body = new Blob([bytes]);
  const headers = { [IMAGE_NAME]: encodeURIComponent(name), [IMAGE_AT]: String(Date.now()), [IMAGE_PATH]: encodeURIComponent(JSON.stringify(where.path || [])), [IMAGE_STUDY]: where.study || "" };
  return caches.open(IMAGES).then((c) => c.put(imageUrl(id), new Response(body, { headers }))).catch((e) => console.warn("image not saved:", e));
}

const keptPreviewsUrl = (folder) => new URL(PREVIEWS_PATH + encodeURIComponent(folder.id), location.href).href;
// a folder's previews file, read: the copy kept on this device while the store gives the file the same SHA-256, else downloaded and
// kept; null when there is none to read. spacing: the µm between a stack's slices the study states; study: the study it is read in;
// throttle() and stored(): told the store throttled the download, and that the device keeps more
// the same file asked for again while it is read shares the one read
const reading = new Map();
export function folderPreviews(folder, f, options = {}) {
  const k = `${folder.id}\0${f.id}\0${f.sha || ""}`;
  if (!reading.has(k)) reading.set(k, readFolderPreviews(folder, f, options).finally(() => reading.delete(k)));
  return reading.get(k);
}
async function readFolderPreviews(folder, f, { spacing = null, study = "", throttle = () => {}, stored = () => {} } = {}) {
  const url = keptPreviewsUrl(folder);
  try {
    const cache = await caches.open(FOLDER_PREVIEWS), kept = await cache.match(url);
    if (kept && f.sha && kept.headers.get(PREVIEWS_SHA) === f.sha) return readPreviews(await kept.arrayBuffer(), spacing);
    if (throttled()) return null;
    const got = await remote.file(f.id, f.name);
    await cache.put(url, new Response(new Blob([got.bytes]), { headers: { [PREVIEWS_SHA]: f.sha || "", [IMAGE_NAME]: encodeURIComponent(folder.name), [IMAGE_STUDY]: study || "" } }));
    stored();
    return readPreviews(got.bytes, spacing);
  } catch (e) {
    if (e.throttled) throttle();
    // a file the settings file names and the store holds no longer is no previews, not a failure
    else if (e.status !== 404) console.warn("no previews for this folder:", e);
    return null;
  }
}
// the copy of a folder's previews kept on this device, while the store cannot say which file is current (offline)
export async function keptPreviews(folder, spacing = null) {
  try { const kept = await (await caches.open(FOLDER_PREVIEWS)).match(keptPreviewsUrl(folder)); return kept ? readPreviews(await kept.arrayBuffer(), spacing) : null; } catch { return null; }
}
