// What the page keeps on this device of the images it opened from the remote store: each one's thumbnail and what its file holds
// (req/shell/drive/dialog), and the images the offline download keeps (req/shell/drive/kept-images), as the storage layer keeps them
// (storage.js). It needs of the shell its settings' storage, the viewer's
// picture of the image open and the study on show.
"use strict";
import { holds, shape, stackPicture, drawVolume, TURN } from "../../formats/stack.js";
import { IMAGES, IMAGE_NAME, IMAGE_AT, imageUrl, keepImage } from "../../storage/kept_images.js";
/** @import { TiffShape, Volume } from "../../formats/stack.js" */
/** @import { KeptWhere } from "../../storage/kept_images.js" */
/** @import { Json, ShellState, StudyManifest } from "../study_contract.js" */

// what the keeping needs of the shell
/**
 * @typedef {{
 *   st: Pick<ShellState, "W" | "H" | "pictured">,
 *   diskBar: () => unknown,
 *   readJSON: <T = Json>(key: string, fallback?: T) => Json | T,
 *   writeJSON: (key: string, value: unknown) => void,
 *   view: { picture(): HTMLCanvasElement } | null,
 *   manifest?: Pick<StudyManifest, "spacing"> | null,
 * }} KeepingShell
 */

// the keys a page before 2026-11-17 kept thumbnails under in the settings' storage, dropped (req/shell/storage/manage)
const OLD_THUMB = "nor-drive-thumb:";
const OLD_THUMBS = "nor-drive-thumbs-saved";
const OLD_THUMB_NAMES = "nor-drive-thumb-names";
// {remote id: what the file holds, "3D · 8 slices" or "" when it cannot tell}, oldest first
export const HOLDS = "nor-drive-holds";
// the path its thumbnails are kept under, + remote id
const THUMB_PATH = "drive-thumb/";
// Cache Storage, + remote id: a JPEG of an image opened from the remote store, its file name (URI-encoded) and when it was saved in the headers
export const THUMBS_CACHE = "nor-thumbs-v1";

/** @param {KeepingShell} shell */
export function imageKeeping(shell) {
  const { st, diskBar, readJSON, writeJSON } = shell;
  // the open image's thumbnail, every colour on show, for the remote files dialog to show next time without a download;
  // shrunk and brightened as the studies' ready-made ones are, and only the latest few hundred are kept
  /**
   * @param {string} id
   * @param {string} name
   */
  function saveThumb(id, name) {
    const SIDE = 96, GAIN = 2;
    const full = /** @type {{ picture(): HTMLCanvasElement }} */ (shell.view).picture();
    const k = SIDE / Math.max(st.W, st.H), c = document.createElement("canvas");
    c.width = Math.round(st.W * k); c.height = Math.round(st.H * k);
    const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")); x.imageSmoothingQuality = "high"; x.drawImage(full, 0, 0, c.width, c.height);
    const small = x.getImageData(0, 0, c.width, c.height), p = small.data, v = [];
    for (let j = 0; j < p.length; j += 4) v.push(p[j], p[j + 1], p[j + 2]);
    v.sort((a, b) => a - b);
    const gain = Math.min(GAIN, 255 / Math.max(1, v[Math.floor(0.995 * (v.length - 1))]));
    for (let j = 0; j < p.length; j += 4) { p[j] *= gain; p[j + 1] *= gain; p[j + 2] *= gain; }
    x.putImageData(small, 0, 0);
    return keepThumb(id, name, c.toDataURL("image/jpeg", 0.85));
  }
  /** @param {string} id */
  const thumbUrlOf = (id) => new URL(THUMB_PATH + encodeURIComponent(id), location.href).href;
  // the thumbnail kept for a remote image, as an object URL to revoke once shown; "" when none is kept
  /**
   * @param {string} id
   * @returns {Promise<string>}
   */
  async function thumbUrl(id) {
    try {
      const kept = await (await caches.open(THUMBS_CACHE)).match(thumbUrlOf(id));
      return kept ? URL.createObjectURL(await kept.blob()) : "";
    } catch { return ""; }
  }
  // when each thumbnail was saved: strictly increasing, so the latest are told apart within one millisecond
  let thumbClock = 0;
  // a thumbnail for the remote files dialog to show from now on; only the latest KEEP are kept. Returns whether it was kept.
  /**
   * @param {string} id
   * @param {string} name
   * @param {string} url
   * @returns {Promise<boolean>}
   */
  async function keepThumb(id, name, url) {
    const KEEP = 100;
    let kept = false;
    try {
      const cache = await caches.open(THUMBS_CACHE), blob = await (await fetch(url)).blob();
      thumbClock = Math.max(Date.now(), thumbClock + 1);
      await cache.put(thumbUrlOf(id), new Response(blob, { headers: { "content-type": "image/jpeg", [IMAGE_NAME]: encodeURIComponent(name), [IMAGE_AT]: String(thumbClock) } }));
      kept = true;
      const all = await Promise.all((await cache.keys()).map(async (q) => ({ q, at: Number((await cache.match(q))?.headers.get(IMAGE_AT)) || 0 })));
      all.sort((x, y) => x.at - y.at);
      for (const old of all.slice(0, Math.max(0, all.length - KEEP))) await cache.delete(old.q);
    } catch (e) { console.warn("the thumbnail could not be kept:", e); }
    diskBar();
    return kept;
  }
  // what a page before 2026-11-17 kept of the thumbnails in the settings' storage, a few MB a browser may still hold
  function dropOldThumbs() {
    try {
      for (const k of [...Object.keys(localStorage).filter((k) => k.startsWith(OLD_THUMB)), OLD_THUMBS, OLD_THUMB_NAMES]) localStorage.removeItem(k);
    } catch { /* nothing kept */ }
  }

  // what each remote file holds, remembered so it is read once; the latest KEEP. Returns its words for the row.
  /**
   * @param {string} id
   * @param {TiffShape | null} s
   * @returns {string}
   */
  function know(id, s) {
    const KEEP = 1000, said = holds(s), all = /** @type {Record<string, string>} */ (readJSON(HOLDS));
    delete all[id]; all[id] = said;
    const ids = Object.keys(all);
    for (const old of ids.slice(0, Math.max(0, ids.length - KEEP))) delete all[old];
    writeJSON(HOLDS, all);
    return said;
  }
  // a remote image about to open: what it holds is remembered, and a stack's 3D thumbnail is saved at once, drawn
  // from the bytes in hand; a flat image's waits until it shows
  // the µm between a stack's slices the study states, for a file that does not record it
  const studySpacing = () => shell.manifest?.spacing?.um || null;
  /**
   * @param {string} id
   * @param {string} name
   * @param {ArrayBuffer} bytes
   */
  function picture(id, name, bytes) {
    const s = shape(bytes);
    know(id, s); st.pictured = null;
    const url = s && /** @type {number} */ (s.slices) > 1 && stackPicture(bytes, s, studySpacing());
    if (url) { keepThumb(id, name, url); st.pictured = id; }
  }

  // a stack's row turns its volume while the pointer is over it, and shows its still again after
  /**
   * @param {HTMLElement} row
   * @param {HTMLElement} pic
   * @param {Promise<Volume>} volume
   */
  function turning(row, pic, volume) {
    let frame = 0, /** @type {ChildNode | null} */ still = null;
    row.addEventListener("mouseenter", async () => {
      const v = await volume, start = performance.now();
      still = still || pic.firstChild;
      /** @param {number} now */
      const spin = (now) => {
        const cv = drawVolume(v, TURN + ((now - start) / 1000) * (Math.PI / 2)), on = pic.firstChild;
        // each turn is drawn into the canvas that shows, which stays
        if (on instanceof HTMLCanvasElement && on.className === "turning" && on.width === cv.width && on.height === cv.height) {
          const g = /** @type {CanvasRenderingContext2D} */ (on.getContext("2d"));
          g.clearRect(0, 0, on.width, on.height); g.drawImage(cv, 0, 0);
        } else { cv.className = "turning"; pic.replaceChildren(cv); }
        frame = requestAnimationFrame(spin);
      };
      cancelAnimationFrame(frame); frame = requestAnimationFrame(spin);
    });
    row.addEventListener("mouseleave", () => { cancelAnimationFrame(frame); if (still) pic.replaceChildren(still); });
  }

  /** @param {string} url */
  const idOf = (url) => decodeURIComponent(/** @type {string} */ (new URL(url).pathname.split("/").pop()));
  // the remote ids of the images kept here
  /** @returns {Promise<Set<string>>} */
  async function keptIds() {
    try { return new Set((await (await caches.open(IMAGES)).keys()).map((q) => idOf(q.url))); } catch { return new Set(); }
  }
  // copies the bytes at once, before the caller hands them to Python
  // where: {path, study}, the folders it is in under the study's link and the study it was kept in
  /**
   * @param {string} id
   * @param {string} name
   * @param {ArrayBuffer} bytes
   * @param {KeptWhere} [where]
   */
  async function saveImage(id, name, bytes, where = {}) {
    await keepImage(id, name, bytes, where);
    diskBar();
  }
  return { dropOldThumbs, saveThumb, keptIds, picture, saveImage, idOf, thumbUrl, know, turning, imageUrl };
}
