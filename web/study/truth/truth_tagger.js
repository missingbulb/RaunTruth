// The annotator's side of a study's models (truth_folders.js), each beside its image: the line in the study's ground-truth box
// (every `.gt-access` its panels hold) saying when the user may not save to the image's folder and how to get there
// (req/shell/annotate/no-save), Save (req/shell/extractions/save) and the look for an image's model (req/shell/extractions/list).
"use strict";
import { analysisName, saveModel, lookup, marksOf, sharesName } from "../../models/truth_folders.js";
import { asLoaded } from "../../base/as_loaded.js";
import { writeMarks } from "../../storage/study_root.js";
import { LOCKED, lockedFile } from "../../models/lock.js";
import { parseModel } from "../../models/model_file.js";
import { redraw } from "../../base/redrawn.js";
/** @import { ModelDoc } from "../../models/model_file.js" */
/** @import { Columns } from "../../models/truth_actions.js" */
/** @import { Moved, Refused } from "../../models/truth_folders.js" */
/** @import { StoreSource } from "../../storage/drive.js" */
/** @import { store } from "../../storage/storage.js" */
/** @import { studyPlace } from "../../storage/study_root.js" */
/** @import { Account } from "../../shell/account.js" */
/** @typedef {StoreSource | {kind: "local", id?: undefined, folder?: undefined}} SeenSource */
/** @typedef {{name: string, sha256: string, source: SeenSource | null}} TaggedImage */
/** @typedef {"write" | "view" | "unpermitted" | "unset" | "none" | "offline" | "failed" | "signedout" | "nosave" | "unanswered"} Access */
/**
 * @typedef {({locked: true, refused?: undefined, moved?: undefined, doc?: undefined}
 *   | {refused: "repeated", locked?: undefined, moved?: undefined, doc?: undefined}
 *   | {moved: Moved["moved"], locked?: undefined, refused?: undefined, doc?: undefined}
 *   | {doc: ModelDoc, key: string, sha: string | null, id: string, locked?: undefined, refused?: undefined, moved?: undefined}) & {stage: string | null}} SaveResult
 */

const SAY = {
  signedout: "You are not signed in, so nothing here can be saved to the study. Sign in to save; you can download your work meanwhile.",
  nosave: "You may not save to this study. Ask the study owner for access; you can download your work meanwhile.",
  unset: "The folder of this image is not known, so nothing can be uploaded beside it.",
  view: "View only: the store lets you only view this image's folder. Ask the study owner for edit access.",
  unpermitted: "No permission: you did not let this site add files for you. Sign out, then sign in again and tick that box.",
  offline: "You are offline: your work stays on this device, and an upload waits here until your next click online.",
  unanswered: "The store did not answer whether you may save to this study. Reload the page to ask again.",
};
// the access not read for an error, why its message
/** @type {(remote: {label: string}, why: string) => string} */
const FAILED = (remote, why) => `${remote.label} did not say whether you may save beside this image${why ? ": " + why.replace(/\.$/, "") : ""}.`;
/** @param {{label: string}} remote */
export const LOCAL_GT = (remote) => `Only an image from ${remote.label} can be saved, not local files.`;

// what the study's models are read through, from its place in the store: by analysis name, the images the study index says were
// requested for ground truth (req/shell/extractions/marks-shown); and the study file's marks, {<image's SHA-256>: {locked}}, as read
// in the minute
/** @param {Pick<ReturnType<typeof studyPlace>, "index" | "settings">} place */
export function truthReader(place) {
  return {
    async status() {
      const index = await place.index().catch(() => null), out = /** @type {Map<string, {needed: true}>} */ (new Map());
      for (const im of index?.images ?? []) if (im.requested && im.sha) out.set(analysisName(im.name, im.sha), { needed: true });
      return out;
    },
    async marks() { return (await place.settings().catch(() => null))?.marks || {}; },
  };
}

// account: the sign-in; remote: the remote store; place: the study's place in it (study_root.js studyPlace); image() the image open, {name, sha256, source} or null; on() whether the user makes ground truth now;
// may() whether the store lets this user save to the study's data folders, as far as last read: true, false, null while that
// waits for the user to sign back in (req/shell/account/sign-in-again), undefined where the store did not answer
/**
 * @param {object} deps
 * @param {Account} deps.account
 * @param {typeof store} deps.remote
 * @param {ReturnType<typeof studyPlace>} deps.place
 * @param {() => TaggedImage | null} deps.image
 * @param {() => boolean} deps.on
 * @param {() => boolean | null | undefined} deps.may
 */
export function truthTagger({ account, remote, place, image, on, may }) {
  const sd = remote.writer(account);
  const reader = place.reader;
  const writer = { folder: sd.folder, create: sd.create, replace: sd.replace };
  // the access last read to the open image's folder: "write" | "view" | "unpermitted" | "unset", "none" with no image, "offline" or
  // "failed" where it could not be read (why: the error), or "signedout" | "nosave" for who may not save at all; epoch: the draw a late
  // answer belongs to
  let access = /** @type {Access | null} */ (null), why = "", epoch = 0;
  // the access lines as the page loaded, put back when the study leaves
  const asStarted = asLoaded([...document.querySelectorAll("#left .gt-access")]);
  // the folder an image is in, from the study index's entry for it or else its source's own word; null where neither says
  /** @type {(im: TaggedImage | null) => Promise<string | null>} */
  const folderOfImage = async (im) => {
    if (!im?.source?.id) return null;
    const index = await place.index().catch(() => null);
    return index?.images.find((x) => x.id === /** @type {SeenSource} */ (im.source).id)?.folder ?? im.source.folder ?? null;
  };
  // the file names of the image's folder, from the study index: those the page knows of, so the image's own where it is not there
  /** @type {(folder: string, im: TaggedImage) => Promise<string[]>} */
  const namesIn = async (folder, im) => {
    const index = await place.index().catch(() => null);
    return index ? index.images.filter((x) => x.folder === folder).map((x) => x.name) : [im.name];
  };

  /** @returns {Promise<[Access, string?]>} */
  async function read() {
    const im = image();
    if (!im) return ["none"];
    if (!remote.owns(im.source)) return ["write"];
    const id = await folderOfImage(im);
    if (!id) return ["unset"];
    const unread = () => (!navigator.onLine || document.documentElement.classList.contains("offline") ? "offline" : "failed");
    /** @param {string} message @returns {[Access, string]} */
    const unsaid = (message) => [unread(), message];
    return sd.access(id).settle("tagger.access", {
      ok: ({ value }) => [value ?? unread()],
      missing: ({ message }) => unsaid(message),
      denied: ({ message }) => unsaid(message),
      unknown: ({ message }) => unsaid(message),
    });
  }
  /** @returns {string | undefined} */
  const says = () => (access === "failed" ? FAILED(remote, why) : SAY[/** @type {keyof typeof SAY} */ (access)]);
  function paint() {
    for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("#left .gt-access"))) {
      el.dataset.access = access || "";
      // a tagger who may write, or whose access is still being read, is told nothing
      el.hidden = !on() || !says();
      // while the access is read again the line is only hidden, so the same line said again is not drawn anew (req/shell/rendering/no-rebuild)
      if (el.hidden) { if (access !== null || !on()) el.replaceChildren(); continue; }
      redraw(el, Object.assign(document.createElement("span"), { className: "gt-say", textContent: says() }));
    }
  }
  // the line drawn again, its access read afresh
  async function draw() {
    const mine = ++epoch;
    access = null; paint();
    if (!on()) return;
    // no verdict but the store's: a sign-in run out says nothing until the user signs back in, a store that did not answer is said to have not
    const m = may();
    if (m === null) return;
    if (m !== true) { access = m === undefined ? "unanswered" : account.signedIn() ? "nosave" : "signedout"; return paint(); }
    const [got, error = ""] = await read();
    if (mine === epoch) { access = got; why = error; paint(); }
  }

  return {
    draw, paint,
    leave() { access = null; epoch++; asStarted(); },
    ...truthReader(place),
    // the image's model locked by its owner, file its id and sha256 its SHA-256 as locked where known, or the lock taken off with
    // null: one write to the study file (req/shell/extractions/lock)
    /**
     * @param {string} sha
     * @param {string | null} file
     * @param {string | null} [sha256]
     */
    lock(sha, file, sha256 = null) {
      // a refusal fails the lock, which its caller says
      // kept away: missing: a save makes the study's settings file anew where it is gone
      return writeMarks({ reader, writer: sd, root: /** @type {string} */ (place.root()), changes: [{ sha, kind: LOCKED, mark: file ? { file, by: account.email(), sha256 } : null }] }).settle("tagger.lock", {
        ok: () => {},
        missing: ({ error }) => { throw error; },
        denied: ({ error }) => { throw error; },
        changed: ({ error }) => { throw error; },
        unknown: ({ error }) => { throw error; },
      });
    },
    // what the image's folder holds of its model (truth_folders.js lookup), null where it has none, where the image's folder is not
    // known or where another image in it shares its name: one request
    /** @param {TaggedImage} img */
    async holds(img) {
      const folder = await folderOfImage(img);
      if (!folder || sharesName(await namesIn(folder, img), img)) return null;
      const found = await lookup(reader.fresh ?? reader, folder, img);
      return found.model ? found : null;
    },
    // an extraction's file, read now and parsed: the one download
    /** @param {string} id */
    async read(id) { return parseModel(await reader.text(id)); },
    // why Save is off for the image open, "" when it is on. Being offline, or a store that did not answer, is no reason: the
    // save is tried and, failing, waits for the next click (req/shell/annotate/survives)
    blocked() {
      const im = image();
      if (!im || !remote.owns(im.source)) return LOCAL_GT(remote);
      if (access && !["write", "none", "offline", "failed"].includes(access)) return SAY[/** @type {keyof typeof SAY} */ (access)];
      return "";
    },
    // the study's document written beside the image as its model, the image open or im, an image {name, sha256, source} a save waiting
    // on this device is for; known the historyKey of the model as last loaded or saved here, or null. {doc, key, sha, id} once
    // written, doc as written, sha the file's SHA-256 or null, id the model's file; {moved} where the store holds newer work, which is left as it is
    // unless over, the person's choice to replace it (truth_folders.js saveModel);
    // {locked: true} where the study file, read afresh first, says its owner locked the image's model (req/shell/extractions/lock);
    // {refused: "repeated"} where another image in its folder shares its name (req/shell/extractions/unique-names); each with
    // stage, the study's stage as that read found it, or null where the file names none
    /**
     * @overload
     * @param {ModelDoc} doc
     * @param {TaggedImage | undefined} im
     * @param {string | null | undefined} _base
     * @param {string | null | undefined} known
     * @param {{columns?: Columns, over: true}} options
     * @returns {Promise<Exclude<SaveResult, {moved: Moved["moved"]}>>}
     */
    /**
     * @overload
     * @param {ModelDoc} doc
     * @param {TaggedImage} [im]
     * @param {string | null} [_base]
     * @param {string | null} [known]
     * @param {{columns?: Columns, over?: boolean}} [options]
     * @returns {Promise<SaveResult>}
     */
    /**
     * @param {ModelDoc} doc
     * @param {TaggedImage} [im]
     * @param {string | null} [_base]
     * @param {string | null} [known]
     * @param {{columns?: Columns, over?: boolean}} [options]
     * @returns {Promise<SaveResult>}
     */
    async save(doc, im = /** @type {TaggedImage} */ (image()), _base = null, known = null, { columns, over = false } = {}) {
      const now = await place.marksNow(), stage = now?.stage ?? null;
      if (lockedFile(marksOf(now?.marks, im.sha256))) return { locked: true, stage };
      // a document with no history of its own says who made it and when, which the file keeps as its history
      const full = { ...doc, ...(doc.history ? {} : { created: new Date().toISOString(), tagger: /** @type {string} */ (account.email()) }),
        image: { ...(doc.image && typeof doc.image === "object" ? doc.image : {}), name: im.name, sha256: im.sha256, ...remote.cite(/** @type {StoreSource} */ (im.source)) } };
      const folder = await folderOfImage(im);
      if (!folder) throw Object.assign(new Error("the image's folder is not known"), { status: 400 });
      /** @type {(Refused & {moved?: undefined}) | (Moved & {refused?: undefined}) | {id: string, key: string, sha: string | null, refused?: undefined, moved?: undefined}} */
      const r = await saveModel({ reader, writer, folder, image: { name: im.name, sha256: im.sha256 }, names: await namesIn(folder, im), doc: full, known, columns, over });
      if (r.refused) return { refused: r.refused, stage };
      return r.moved ? { moved: r.moved, stage } : { doc: full, key: r.key, sha: r.sha, id: r.id, stage };
    },
  };
}
