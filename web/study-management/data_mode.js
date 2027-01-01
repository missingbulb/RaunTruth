// Data Management (req/shell/data/mode, req/shell/data/drive-access, req/setup/images-models, req/shell/data/update-previews,
// req/shell/extractions/summary, req/shell/data/preview-images): the engine of Study Setup's Images & Models (setup.js,
// req/setup/aspects), for a signed-in user the store lets write the study's root. It lists the study's folders (req/shell/data/folders)
// with every file in them, reads each folder's previews and model summary, writes the study index from them (req/shell/data/index),
// and keeps the tags and hidden tags (req/shell/data/hidden-tags), the hide rules and what is done to the images selected
// (req/setup/batch, req/setup/tags-panel); images_list.js, tags_panel.js and detail_pane.js draw it. It writes only files it creates.
"use strict";
import { PREVIEWS } from "../storage/previews.js";
import { AT_ONCE, limiter } from "../storage/in_flight.js";
import { checkOf } from "../storage/contents_check.js";
import { refusalKnown, refusalOf } from "../storage/outcomes.js";
import { refuse, reapply, rebuild } from "../formats/save_policy.js";
import { makePreview, buildPreviews } from "./previews_writer.js";
import { writeTiff } from "../formats/tiff_file.js";
import { openImage, inOrder } from "../formats/image_open.js";
import { CONNECTION } from "../base/connection.js";
import { asLoaded } from "../base/as_loaded.js";
import { holdOwns } from "../base/connection.js";
import { work } from "../base/pending.js";
import { accepts, previewedHere, keptByPage } from "../formats/accepts.js";
import { etsPath, isVsi, isVsiAlone, storedPart } from "../formats/vsi.js";
import { lockedFile } from "../models/lock.js";
import { modelName, repeated, stemOf } from "../formats/image_names.js";
import * as tf from "../models/truth_folders.js";
import { SETTINGS as SETTINGS_NAME, afterNextSave, setStudy, writeStudyData, writeRequested, readTags } from "../storage/study_root.js";
import { parseTag, effective, isHidden, tagCounts, renameTag, removeTag, setKind, studyKind, HIDDEN_TAGS } from "../formats/tags.js";
import { withTag, withoutTag, describedAs, hid, recordOf, retagged } from "../formats/tag_edits.js";
import { imagesList, lockState, nameFilter } from "./images_list.js";
import { tagsPanel } from "./tags_panel.js";
import { detailPane } from "./detail_pane.js";
import { tagDialog } from "./tag_dialog.js";
import { setupBatch } from "./setup_batch.js";
import { SUMMARY, SUMMARY_FORMAT, entriesOf, currentEntry, entryOf, studyReading } from "./model_summary.js";
import { parseModel } from "../models/model_file.js";
/** @import { Lent, SetupStudy } from "./setup_parts.js" */
/** @import { Chip, ImageRow, FolderSection, TagTarget, Said, GivenTag, RowModel } from "./images_list.js" */
/** @import { TagKind } from "../formats/tags.js" */
/** @import { SummaryEntry, SummaryFile, StudyRead } from "./model_summary.js" */
/** @import { MadePreview } from "./previews_writer.js" */
/** @import { OpenedImage } from "../formats/image_open.js" */
/** @import { PreviewEntry, PreviewPage, Previews } from "../storage/previews.js" */
/** @import { StoreItem, Access } from "../storage/store_contract.js" */
/** @import { StudyTags, ImageRecord, IndexImage, BuiltIndex, StudyIndex, StudySettings, SettingsDoc, Spacing, Written } from "../storage/study_root.js" */

/**
 * What Study Setup does with what Data Management does: the index or marks written, the images' previews read, the study left, a folder of the rail chosen
 * @typedef {{ indexed(): void, imagesRead(): void, leave(): void, viewChosen(): void }} SetupHooks
 */
/**
 * What the page lends Data Management
 * @typedef {Lent & { setup?: SetupHooks, menus(root: ParentNode): void, modeChanged(open: boolean): void, relabel(): void }} DataContext
 */
/**
 * A file of a folder's listing; a cellSens image's carries its .ets and the pair's size
 * @typedef {StoreItem & { ets?: string }} FolderFile
 */
/**
 * A folder of the study: its parent, its files, its subfolders' ids, the access the store gives this site ("offline" or "failed" where it
 * was not read, unread then the error, if any), why it was not listed
 * @typedef {{ id: string, name: string, parent: string | null, error: string | null, files: FolderFile[], folders: string[], access: Access | "offline" | "failed" | null, unread?: string }} FolderNode
 */
/**
 * What the study file says of the images it hides, and its z-step
 * @typedef {{ hide: string[], spacing: Spacing | null }} Look
 */
/**
 * Where something said goes: an image's facts, a folder by its target or its id, or the folders' rows at large
 * @typedef {TagTarget | (string & { kind?: undefined, id?: undefined }) | null} SaidAt
 */
/**
 * A name a folder's images share, and the files holding it
 * @typedef {{ name: string, count: number, files: string[] }} SharedName
 */
/**
 * A folder waiting to be listed, and why it could not be
 * @typedef {{ id: string, parent: string | null, name: string | null, error?: string }} QueuedFolder
 */
/**
 * An image of a folder with what its row shows: its preview's entry, whether something pictures it, whether its preview is out of
 * date, its model, and the model summary's entry that counts for it
 * @typedef {{ f: FolderFile, entry: PreviewEntry | null, shown: boolean, stale: boolean, model: RowModel | null, made: SummaryEntry | null }} ImageState
 */
/**
 * What a press has to do for the summary: the models to read, and the ids of images whose entries go
 * @typedef {{ read: (ImageState & { model: RowModel })[], orphans: string[] }} SummaryWork
 */

const MAX_FOLDERS = 200;
// how often a file made of a folder is made again where someone else keeps saving it at the same moment
const REMAKES = 3;
// the tag the Hide of before gave the images selected, with a hide rule naming it, which the rules' end takes off (req/shell/data/hidden)
const HIDDEN = "hidden";
// what each access means beside a folder, by the store's label; why: the error that kept a "failed" one from being read
/** @type {(access: FolderNode["access"], label: string, why?: string) => [string, string]} */
function accessSays(access, label, why = "") {
  /** @type {Record<string, [string, string]>} */
  const says = {
    write: ["Writable", "This site may add files here for you."],
    view: ["View only", "The store lets you only view this folder: ask its owner for edit access."],
    unpermitted: ["No permission", "You did not let this site add files for you: sign out, then sign in again and tick that box."],
    offline: ["Offline", `You are offline, so ${label} was not asked whether this site may add files here.`],
  };
  return says[access ?? ""] ?? ["Not known", `${label} did not say whether this site may add files here${why ? ": " + why.replace(/\.$/, "") : ""}.`];
}

// a preview as an ImageJ TIFF a study's Python opens: a flat image's channels, a stack's slices
/**
 * @param {PreviewEntry} e
 * @param {PreviewPage[]} pages
 * @returns {ArrayBuffer}
 */
export function previewTiff(e, pages) {
  const { W, H } = pages[0], planes = pages.map((p) => p.data);
  if (e.kind !== "stack") return writeTiff({ w: W, h: H, bps: 1, planes, description: `ImageJ=1.11a\nimages=${e.channels}\nchannels=${e.channels}\nmode=composite\n` }).buffer;
  const [Z, C] = e.volume, spacing = e.spacing ? (e.spacing * e.slices) / Z : null;
  return writeTiff({ w: W, h: H, bps: 1, planes,
    description: `ImageJ=1.11a\nimages=${Z * C}\nchannels=${C}\nslices=${Z}\nhyperstack=true\nmode=composite\n${spacing ? `spacing=${spacing}\nunit=micron\n` : ""}` }).buffer;
}

// the rule that puts an image's channels in a study's order (req/shell/image/open), from its page module's channel display; null
// for a study with none, or whose rule could not be loaded
/**
 * @param {string} base the study's folder, its page module's URL relative to it
 * @param {string | undefined} page
 * @returns {Promise<((im: OpenedImage) => number[] | null | undefined) | null>}
 */
export async function studyOrder(base, page) {
  if (!page) return null;
  try {
    const part = (await import(new URL(page, base).href)).parts?.["channel-display"];
    return (await part?.mount?.())?.order || null;
  } catch (e) {
    console.warn("the study's channel order could not be loaded:", e);
    return null;
  }
}

// ctx: what the shell lends it, named below where it is used
/** @param {DataContext} ctx */
export function dataMode(ctx) {
  const { $, remote, account, place, sizeText, calls } = ctx;
  const sd = remote.writer(account);
  const reader = place.reader;
  // owed: the files of someone else's the page would have written as it opened, asked for with the study's own at the first save
  const owed = /** @type {Set<string>} */ (new Set());
  const writer = { folder: sd.folder, create: sd.create, replace: sd.replace, share: sd.share, ours: sd.ours, trash: sd.trash, together: (/** @type {(string | null)[]} */ ids) => sd.together([...ids, ...owed]) };
  // for what the page writes by itself as it opens: a file of someone else's that the person would be asked about waits for their
  // first save, which asks (req/shell/data/index)
  const unasked = /** @type {typeof sd.replace} */ ((id, blob, o) => sd.replace(id, blob, { ...o, asks: false })), byItself = { ...writer, replace: unasked, unasked: true };
  const notAsked = (/** @type {{ kind: string, why?: string } | null | undefined} */ r) => r?.kind === "denied" && r.why === "not-picked";
  const onceSaved = () => afterNextSave(/** @type {string} */ (place.root()), () => {
    const of = epoch;
    work.during(index(of).then(() => (of === epoch ? catchUp(of) : undefined)), "the study's files written, as they now may be");
  });
  // the study file's marks, by image SHA-256
  /** @type {Record<string, Record<string, { file: string, by: string | null }>>} */
  let marks = {};
  const root = document.documentElement;
  // the study's folders, by id: {id, name, parent, files, folders (ids), access, error}; roots their ids
  let /** @type {Map<string, FolderNode>} */ nodes = new Map(), /** @type {string[]} */ roots = [], /** @type {SetupStudy | null} */ manifest = null,
    /** @type {string | null} */ who = null, epoch = 0, /** @type {Promise<void> | null} */ loaded = null;
  // each image's SHA-256 in the study index, which its address names (req/shell/image/address), by its id in the store; only an
  // index written gives it
  /** @type {Map<string, string>} */
  let indexed = new Map();
  // the images whose model was asked for, as the index the page last read or wrote holds them, and those asked for since
  /** @type {Set<string>} */
  let requestedIds = new Set();
  // the images whose model the index says was asked for
  const askedOf = (/** @type {{ images?: IndexImage[] } | null | undefined} */ ix) => new Set((ix?.images ?? []).filter((i) => i.requested).map((i) => i.id));
  /** @type {(ix: { images?: IndexImage[] } | null | undefined) => Map<string, string>} */
  const shasOf = (ix) => new Map(/** @type {(IndexImage & { sha: string })[]} */ ((ix?.images ?? []).filter((i) => i.sha)).map((i) => [i.id, i.sha]));
  // the tags and hidden tags (req/shell/data/tags, req/shell/data/hidden-tags) and the study file's hiding (req/shell/data/hidden), as
  // last read
  let /** @type {StudyTags & { unread?: boolean }} */ tagsDoc = { images: {}, folders: {} }, /** @type {Look} */ look = { hide: [], spacing: null };
  // per folder: its previews as the page reads them, its model summary's entries, what it last said, and its Update previews under way
  let /** @type {Map<string, Previews | null>} */ previews = new Map(), /** @type {Map<string, Record<string, SummaryEntry | undefined>>} */ summaries = new Map(),
    /** @type {Map<string, Said | null>} */ says = new Map(), /** @type {Set<string>} */ pressing = new Set();
  // the listed folders' own names as the store gave them, by id, which no listing gives
  /** @type {Map<string, string>} */
  let folderNames = new Map();
  // the previews files asked for as the study came in, by folder: {id, sha, read}
  /** @type {Map<string, { id: string, check: string, read: Promise<Previews | null> }>} */
  let early = new Map();
  // what the list shows: the chip, and what was said of the images selected
  let /** @type {Chip} */ chip = "all", /** @type {(Said & { ids: string }) | null} */ imageSays = null;
  // the study's reading of a model, once its module is loaded: undefined before, null for a study giving none
  /** @type {StudyRead | null | undefined} */
  let reading;
  const on = () => root.dataset.mode === "data";
  // whether the stage still lets the owner change the study's data (req/shell/study/stage): closed in Review and Public, where every
  // control that writes is gone and nothing here writes the study
  const editable = () => ctx.stageAllows("setup-data");
  const showFrozen = () => root.toggleAttribute("data-frozen", !!manifest && !editable());
  const offline = () => root.classList.contains("offline");
  /** @param {HTMLElement} el @param {string} text @param {boolean} [err] */
  const msg = (el, text, err) => { el.textContent = text; el.classList.toggle("err", !!err); };
  // what a study's folders change on the page, as it loaded: put back when another study comes in
  const asStarted = asLoaded(["#data-msg", "#data-index", "#images-rows", "#sharing-box"].map((s) => $(s)), holdOwns);

  // ---------- the folders and their access ----------
  // the SHA-256 of files whose store gives none, by id, as the study index holds it or as this page found it reading them; it holds
  // while the file is unchanged (req/shell/dropbox/checksums)
  /** @type {Map<string, { sha: string, modified: string | null }>} */
  const contents = new Map();
  let found = false, cutShort = false;
  // the epoch whose folders are all listed
  let listedOf = -1;
  /** @param {FolderFile[]} files */
  const known = (files) => { for (const f of files) { const c = f.sha ? null : contents.get(f.id); if (c && c.modified === f.modified) f.sha = c.sha; } return files; };
  /** @param {FolderFile} f @param {unknown} sha */
  const learnSha = (f, sha) => {
    if (f.sha || typeof sha !== "string") return;
    f.sha = sha; contents.set(f.id, { sha, modified: f.modified }); found = true;
  };
  // the index written again with what was found of the images since it was last written
  /** @param {number} of */
  const indexFound = async (of) => { if (!found || of !== epoch) return; found = false; await index(of, cutShort); await learnShas(of); };
  // every folder under the study's own, listed with every file in it; once per study
  function load() {
    if (loaded) return loaded;
    if (offline()) { msg($("#data-msg"), "You are offline: the study's folders can be read once you are back online."); return Promise.resolve(); }
    msg($("#data-msg"), "");
    const of = epoch, slot = calls.fill($("#images-rows"), "store", "the study's folders");
    return (loaded = work.during((async () => { try {
      // the root's study file names the data folder, the model summaries and the rest, which are read in one go
      const s = await place.settings({ summaries: true }).catch((e) => { msg($("#data-msg"), e.message || String(e), true); return null; });
      if (of !== epoch) return;
      const top = place.root();
      roots = top ? (s?.folders || [s?.data || top]) : [];
      look = { hide: s?.hide || [], spacing: s?.spacing || null };
      /** @param {unknown} error @returns {StudyTags & { unread: true }} */
      const unreadTags = (error) => { console.warn("the tags file was not read:", error); return { images: {}, folders: {}, unread: true }; };
      // holds: listing, id, sign-in
      // kept away: missing: the tags come from the study this load has just read, kept for the visit
      // kept away: unknown: the tags come from the study this load has just read, kept for the visit
      if (top) tagsDoc = await readTags(reader, top).settle("data.tags-read", {
        ok: ({ value }) => value,
        missing: ({ error }) => unreadTags(error), denied: ({ error }) => unreadTags(error), unknown: ({ error }) => unreadTags(error) });
      if (of !== epoch) return;
      marks = s?.marks || {};
      indexed = shasOf(s?.index); requestedIds = askedOf(s?.index);
      summaries = new Map(Object.entries(s?.summaryData || {}).map(([folder, doc]) => [folder, entriesOf(/** @type {SummaryFile | null | undefined} */ (doc))]));
      // the folders listed and their previews read at most AT_ONCE at once: the listed folders and every folder an image of the
      // index is in asked for at once, a subfolder the index does not name as soon as its parent's listing names it, then read
      // in the walk's own order (req/setup/folder-walk)
      /** @type {Map<string, Promise<{ all: FolderFile[], error?: string }>>} */
      const listing = new Map(), limit = limiter(AT_ONCE);
      /** @param {string} id @param {boolean} [walked] */
      const ask = (id, walked = false) => {
        // holds: listing, id, sign-in
        if (!listing.has(id) && (walked || listing.size < MAX_FOLDERS)) listing.set(id, limit(() => remote.all(id, { pictures: true }).settle("data.listing", {
          ok: ({ value }) => ({ all: /** @type {FolderFile[]} */ (value) }),
          missing: ({ message }) => ({ all: [], error: message }), denied: ({ message }) => ({ all: [], error: message }), unknown: ({ message }) => ({ all: [], error: message }) })));
        return listing.get(id);
      };
      const held = new Map((s?.index?.images || []).map((i) => [i.id, i]));
      for (const i of held.values()) if (i.sha) contents.set(i.id, { sha: i.sha, modified: i.modified });
      for (const id of roots) ask(id);
      for (const i of held.values()) if (i.folder) ask(i.folder);
      // each listed folder's previews file the settings file names with its SHA-256 is asked for now, beside the listings, after
      // the folders the index names
      const names = new Map((s?.index?.folders || []).map((f) => [f.id, f.name]));
      early = new Map(Object.entries(s?.previewFiles || {}).filter(([folder, id]) => names.has(folder) && /** @type {StudySettings} */ (s).previewShas?.[id])
        .map(([folder, id]) => {
          const f = { id, name: PREVIEWS, check: /** @type {StudySettings} */ (s).previewShas[id] };
          return [folder, { id, check: f.check, read: limit(() => ctx.folderPreviews({ id: folder }, f)) }];
        }));
      /** @type {QueuedFolder[]} */
      const queue = roots.map((id) => ({ id, parent: null, name: null }));
      while (queue.length && nodes.size < MAX_FOLDERS) {
        const at = /** @type {QueuedFolder} */ (queue.shift());
        if (nodes.has(at.id)) continue;
        const { all, error } = await /** @type {Promise<{ all: FolderFile[], error?: string }>} */ (ask(at.id, true));
        if (of !== epoch) return;
        const pairs = described(at.id, known(all), held);
        /** @type {FolderNode} */
        const node = { id: at.id, name: at.name || "Study folder", parent: at.parent, error: error || null, files: all.filter((f) => !f.folder),
          folders: all.filter((f) => f.folder && !pairs.has(f.id)).map((f) => f.id), access: null };
        nodes.set(at.id, node);
        for (const f of all) if (f.folder && !pairs.has(f.id)) { queue.push({ id: f.id, parent: at.id, name: f.name }); ask(f.id); }
      }
      // whether the walk stopped at the cap with folders still unlisted, taken before the cellSens pairs leave nodes
      const cut = cutShort = queue.some((q) => !nodes.has(q.id));
      // a listing asked for a folder the walk did not reach ends before the page goes on
      await Promise.all(listing.values());
      if (of !== epoch) return;
      cellsensPairs();
      listedOf = of;
      // a study folder's own name, which its listing does not give
      const unnamed = roots.filter((id) => nodes.has(id) && !folderNames.has(id));
      /** @param {unknown} error */
      const unnamedStill = (error) => console.warn("the folders' names were not read:", error);
      // holds: id, sign-in
      await remote.names(unnamed).settle("data.folder-names", {
        ok: ({ value }) => value.forEach((r, k) => { if (r) folderNames.set(unnamed[k], r); }),
        missing: ({ error }) => unnamedStill(error), denied: ({ error }) => unnamedStill(error), unknown: ({ error }) => unnamedStill(error) });
      for (const id of roots) if (nodes.has(id) && folderNames.has(id)) /** @type {FolderNode} */ (nodes.get(id)).name = /** @type {string} */ (folderNames.get(id));
      await Promise.all([checkAccess(), ...[...nodes.values()].map(async (n) => { previews.set(n.id, await previewsOf(n, false, limit).catch((e) => { console.warn(`${n.name}'s previews were not read:`, e); return null; })); })]);
      if (of !== epoch) return;
      slot.done();
      draw();
      ctx.setup?.imagesRead();
      await index(of, cut);
      await catchUp(of);
      await indexFound(of);
    } finally { slot.done(); } })(), "the study's folders listed"));
  }
  // how many images are in the study by the listed folder id alone: those under it and under no other listed folder; null where
  // the folders are not all listed
  /** @param {string} id @returns {number | null} */
  function imagesOnlyBy(id) {
    /** @param {string[]} from */
    const under = (from) => { const all = new Set(from); for (const at of all) for (const f of nodes.get(at)?.folders ?? []) all.add(f); return all; };
    if (listedOf !== epoch || cutShort) return null;
    const others = under(roots.filter((r) => r !== id)), leaving = [...under([id])].filter((f) => !others.has(f)).map((f) => nodes.get(f));
    return leaving.some((n) => !n || n.error) ? null : leaving.reduce((sum, n) => sum + imagesOf(/** @type {FolderNode} */ (n)).length, 0);
  }
  // a cellSens image's _<name>_ folder is part of the image, not a folder of the study (req/shell/image/cellsens): it
  // leaves the list, and its .vsi carries the .ets in it and the pair's size
  function cellsensPairs() {
    /** @param {FolderNode | undefined} n @param {string} name */
    const sub = (n, name) => n?.folders.map((id) => nodes.get(id)).find((c) => c?.name === name);
    /** @param {string} id */
    const drop = (id) => { const c = nodes.get(id); if (!c) return; nodes.delete(id); c.folders.forEach(drop); };
    for (const n of [...nodes.values()]) for (const f of n.files) {
      if (!isVsi(f.name) || !nodes.has(n.id)) continue;
      const [folderName, stackName, etsName] = etsPath(f.name).split("/"), folder = sub(n, folderName);
      if (!folder) continue;
      const ets = sub(folder, stackName)?.files.find((g) => g.name === etsName);
      if (ets) { Object.assign(f, { ets: ets.id, size: f.size != null && ets.size != null ? f.size + ets.size : null }); remote.indexed([{ id: f.id, name: f.name, folder: n.id, ets: ets.id }]); }
      n.folders = n.folders.filter((id) => id !== folder.id);
      drop(folder.id);
    }
  }
  // a cellSens image's folder in a listing whose image the index holds with its .ets, its .vsi unchanged since: the .vsi given
  // the .ets and the pair's size from the index, and the folder, which need not be listed, by id
  /** @param {string} folder @param {FolderFile[]} all @param {Map<string, IndexImage>} held @returns {Set<string>} */
  function described(folder, all, held) {
    const out = new Set();
    for (const f of all) {
      const was = isVsi(f.name) ? held.get(f.id) : null, pair = was && all.find((g) => g.folder && g.name === etsPath(f.name).split("/")[0]);
      if (!was?.ets || !pair || was.sha !== f.sha || was.modified !== f.modified) continue;
      Object.assign(f, { ets: was.ets, size: was.size ?? null });
      remote.indexed([{ id: f.id, name: f.name, folder, ets: was.ets }]);
      out.add(pair.id);
    }
    return out;
  }
  // every folder's access, in one request
  async function checkAccess() {
    const all = [...nodes.values()];
    let why = "";
    /** @param {unknown} error @param {string} message @returns {Access[]} */
    const unread = (error, message) => { console.warn("access not read:", error); why = message; return []; };
    // holds: verdict, sign-in
    const got = await sd.accessOf(all.map((n) => n.id)).settle("data.access", {
      ok: ({ value }) => value,
      missing: ({ error, message }) => unread(error, message), denied: ({ error, message }) => unread(error, message), unknown: ({ error, message }) => unread(error, message) });
    const notRead = offline() ? "offline" : "failed";
    all.forEach((n, k) => { n.access = got[k] || notRead; n.unread = got[k] ? undefined : why; });
  }

  // ---------- the study's listed folders and its index (req/shell/data/folders, req/shell/data/index) ----------
  // every image of the listed folders, in their order, each folder's images then its subfolders', with its path
  // of the tags and the look given: a write's, those of the study file as it finds it, which another device's save may have
  // changed since this page read it; the study's as this page last read them where none is
  /** @param {StudyTags} [tags] @param {{ hide: string[] }} [l] @returns {BuiltIndex & { hide: string[] }} */
  function indexOf(tags = tagsDoc, l = look) {
    /** @type {IndexImage[]} */
    const images = [];
    // inherited: the tags of the folders holding the image, nearest first; an entry never carries a hidden tag
    /** @param {string} id @param {string[]} path @param {string[][]} inherited */
    const walk = (id, path, inherited) => {
      const n = nodes.get(id);
      if (!n) return;
      const here = [...path, n.name], held = [tags.folders[id]?.tags || [], ...inherited];
      for (const f of imagesOf(n)) {
        const own = tags.images[f.id] || {};
        images.push({ id: f.id, name: f.name, folder: n.id, path: here, size: f.size, sha: f.sha, modified: f.modified, ...(f.ets ? { ets: f.ets } : {}),
          tags: effective(own.tags || [], held), ...(own.description ? { description: own.description } : {}),
          ...(own.hidden ? { hidden: true } : {}) });
      }
      for (const c of n.folders) walk(c, here, held);
    };
    for (const id of roots) walk(id, [], []);
    return { folders: roots.map((id) => ({ id, name: nodes.get(id)?.name || "Folder" })), images, hide: l.hide };
  }
  // the tags a folder of the page's listing gives its images, for the index a tag save writes; null for one it has not listed
  /** @param {string} folder @param {StudyTags} now */
  const inheritedIn = (folder, now) => (nodes.has(folder) ? inheritedOf(folder, false, "tags", now).map((l) => l.tags) : null);
  // the tags with the hide rules ended (req/shell/data/hidden): each image a rule hides marked hidden, and the tag the Hide of before gave it
  // taken off where a rule named it
  /** @param {StudyTags} t @param {string[]} hide @returns {StudyTags} */
  function rulesEnded(t, hide) {
    let next = t;
    for (const i of indexOf(t, { hide }).images) if (isHidden(i.tags, hide)) next = hid([i.id], true)(next);
    return hide.includes(HIDDEN) ? { ...next, images: Object.fromEntries(Object.entries(next.images).flatMap(([id, r]) => {
      const kept = recordOf(r, { tags: (r.tags || []).filter((x) => x !== HIDDEN) });
      return kept ? [[id, kept]] : [];
    })) } : next;
  }
  // why the index cannot be written now, or null; never from a listing cut short or one a folder failed in
  /** @param {boolean} [cut] */
  const indexBlocked = (cut) => {
    if (cut || [...nodes.values()].some((n) => n.error)) return "Study index: not written, as not every folder could be listed.";
    if (tagsDoc.unread) return "Study index: not written, as the tags could not be read.";
    if (/** @type {(FolderNode["access"] | undefined)[]} */ (["view", "unpermitted"]).includes(nodes.get(/** @type {string} */ (place.root()))?.access)) return "Study index: not written, as this site may not add files to the study's root for you.";
    return null;
  };
  // what the index came to: a failure is a line of its own; while all is well the line keeps its words and is not shown
  /** @param {string} text @param {boolean} [err] */
  function indexLine(text, err) {
    const line = $("#data-index");
    msg(line, text, !!err); line.hidden = !err || !text;
  }
  // what writing the index came to, as the Study index line says it
  /** @param {Written} done @param {BuiltIndex} ix */
  function indexSaid(done, ix) {
    ctx.setup?.indexed();
    if (done === "written" && ix.images.some((i) => !indexed.has(i.id))) work.during(learnShas(epoch), "the images' addresses");
    const n = ix.images.length === 1 ? "1 image" : `${ix.images.length} images`;
    if (done === "not ours") indexLine(`Study index: ${SETTINGS_NAME} in the study's root was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page manage it.`, true);
    else indexLine(`Study index: ${n}, ${done === "same" ? "up to date" : "written now"}.`);
  }
  // the images a written index holds, which the rows then take their addresses from
  /** @param {number} of */
  async function learnShas(of) {
    const ix = await place.index().catch(() => null);
    if (of !== epoch || !ix) return;
    indexed = shasOf(ix); requestedIds = askedOf(ix);
    draw();
  }
  // the index written when it differs from the one the open read, which is then read afresh to merge into (req/setup/open-reads)
  /** @param {number} of @param {boolean} [cut] */
  async function index(of, cut) {
    const top = place.root(), say = indexLine;
    if (!top || of !== epoch || !editable()) return;
    const why = indexBlocked(cut);
    if (why) return say(why, true);
    let /** @type {BuiltIndex | null} */ ix = null;
    // hide rules of before end here: each image one hides is hidden itself, the tag the Hide of before gave it taken off, in this write
    const hide = look.hide, rules = hide.length ? { tags: (/** @type {StudyTags} */ t) => rulesEnded(t, hide), look: () => ({ hide: [] }) } : {};
    if (rules.look) { tagsDoc = rulesEnded(tagsDoc, hide); look = { ...look, hide: [] }; draw(); }
    try {
      const done = await writeStudyData({ onEdited: rebuild("the folders' listings, with the tags the save finds"), reader, writer: byItself, root: top, ...rules, index: (t, l) => (ix = indexOf(t, l)), by: account.email(), checked: !rules.look }).settle("data.index", {
        ok: ({ value }) => /** @type {Written} */ (value),
        denied: ({ why, error }) => { if (why === "not-ours") return /** @type {Written} */ ("not ours"); if (why === "not-picked") return null; throw error; },
        missing: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
      if (!done) return onceSaved();
      if (of === epoch) indexSaid(done, ix ?? indexOf());
    } catch (e) { if (of === epoch) say("Study index: not written: " + (/** @type {Error} */ (e).message || e), true); }
  }

  // ---------- tags, hidden tags, descriptions and hiding (req/shell/data/tags, req/shell/data/hidden-tags, req/shell/data/hidden) ----------
  /** @type {(id: string, kind?: TagKind, doc?: StudyTags) => string[]} */
  const folderTags = (id, kind = "tags", doc = tagsDoc) => doc.folders[id]?.[kind] || [];
  // [{tags, from}] the tags of a kind the folders holding the chosen folder or image give it, nearest first
  /** @param {string} folderId @param {boolean} self @param {TagKind} kind @param {StudyTags} [doc] */
  const inheritedOf = (folderId, self, kind, doc = tagsDoc) => {
    /** @type {{ tags: string[], from: string }[]} */
    const out = [];
    for (let n = nodes.get(folderId), first = true; n; n = nodes.get(/** @type {string} */ (n.parent)), first = false) {
      if (!(self && first)) out.push({ tags: folderTags(n.id, kind, doc), from: n.name });
      if (roots.includes(n.id)) break;
    }
    return out;
  };
  // the tags of a kind the folders give, as [{tag, from}], those the image or folder holds itself left out
  /** @param {string} folderId @param {boolean} self @param {string[]} own @param {TagKind} [kind] */
  const givenTo = (folderId, self, own, kind = "tags") => {
    const seen = new Set(own), /** @type {GivenTag[]} */ out = [];
    for (const l of inheritedOf(folderId, self, kind)) for (const t of l.tags) if (!seen.has(t)) { seen.add(t); out.push({ tag: t, from: l.from }); }
    return out;
  };
  // what is said beside a folder or an image's facts, or of the selection: where the person is looking
  /** @param {SaidAt} target @param {string} text */
  const say = (target, text, err = false) => {
    if (target?.kind === "image" || !target) { imageSays = { ids: target?.kind === "image" ? target.id : batch.ids().join(","), text, err }; const p = $("#detail-pane .tags-msg"); if (p) msg(p, text, err); return; }
    const id = /** @type {string} */ (target?.id ?? target);
    says.set(id, text ? { text, err } : null);
    list.said(id, text ? { text, err } : null);
  };
  // the saves of the images' tags and requests under way, for what reads the study's files afresh to wait on
  const /** @type {Set<Promise<unknown>>} */ saves = new Set();
  /** @template T @param {Promise<T>} save @returns {Promise<T>} */
  const underway = (save) => { saves.add(save); const over = () => saves.delete(save); save.then(over, over); return save; };
  // the tags, as edit makes them of what the save finds, with the index built from
  // them: one save of the index file (req/shell/study/one-file). Null once saved (or with nothing to save), else why it was not saved,
  // said at target too unless quiet: the caller says it where the person typed.
  // line: the status line's sentence once it is saved; drawn: false leaves the list as it is while it is written, for a field the
  // pane already shows as typed, whose leaving may be the press on another control; seen: what the person saw of the records whose
  // description edit replaces, which is saved over that alone
  const saveTags = work.counting("tags saved", (/** @type {Parameters<typeof tagsSaved>} */ ...of) => underway(tagsSaved(...of)));
  const tagsSaved = async (/** @type {(now: StudyTags) => StudyTags} */ edit, /** @type {string} */ line, /** @type {string} */ said, /** @type {SaidAt} */ target,
    /** @type {{ drawn?: boolean, quiet?: boolean, seen?: Record<string, ImageRecord> | null }} */ { drawn = true, quiet = false, seen = null } = {}) => {
    const top = place.root(), was = tagsDoc;
    if (!top || offline() || !editable()) return null;
    tagsDoc = edit(tagsDoc);
    if (drawn) draw();
    const of = epoch, why = indexBlocked(false);
    let /** @type {BuiltIndex | null} */ ix = null, /** @type {Written} */ done, /** @type {StudyTags | null} */ found = null;
    try {
      done = await calls.saving("store", line, async () => {
        return writeStudyData({ onEdited: seen ? refuse(seen) : reapply("the one tag or mark, on what the person picked"), reader, writer, root: top, tags: (now) => { found = now; return edit(now); }, index: why ? undefined : (t, l, held) => (ix = held.index ? { folders: held.index.folders, images: retagged(held.index.images, held.tags, t, inheritedIn), hide: l.hide } : indexOf(t, l)), by: account.email() }).settle("data.tags", {
          ok: ({ value }) => /** @type {Written} */ (value),
          denied: ({ why, error }) => { throw why === "not-ours" ? new Error(`${SETTINGS_NAME} in the study's root was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page manage it.`) : error; },
          missing: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
      });
    } catch (e) {
      const why = refusalKnown(e), theirs = seen && found && why?.kind === "changed" && why.edited ? /** @type {StudyTags} */ (found) : null;
      tagsDoc = theirs ?? was; draw();
      const failed = theirs ? describedElsewhere(Object.keys(seen ?? {}).map((id) => theirs.images[id]?.description ?? "").join(" ")) : `Not saved to ${remote.label}: ${/** @type {Error} */ (e).message || String(e)}`;
      if (!quiet) say(target, failed, true);
      return failed;
    }
    say(target, said || "");
    if (of !== epoch) return null;
    if (!drawn) draw();
    if (why) indexLine(why, true); else indexSaid(done, ix ?? indexOf());
    return null;
  };
  // a tag added to an image: why it was refused or not saved, or null, said beside its facts too
  /** @param {TagTarget} target @param {string} text @returns {Promise<string | null>} */
  async function tag(target, text) {
    const why = await (async () => {
      const got = parseTag(text);
      if (got.error) return got.error;
      const t = /** @type {string} */ (got.tag), line = `Saved the tag ${t} to the study.`;
      return saveTags(withTag([target], t), line, "", target, { quiet: true });
    })();
    if (why && target.kind === "image") say(target, why, true);
    return why;
  }
  /** @param {TagTarget} target @param {string} t @param {{ hidden?: boolean }} [o] */
  function untag(target, t, { hidden } = {}) {
    const line = "Removed the tag from the study.", kind = hidden ? HIDDEN_TAGS : "tags";
    saveTags(withoutTag([target], t, kind), line, "", target);
  }
  /** @param {string[]} ids */
  const imagesAt = (ids) => ids.map((id) => ({ kind: /** @type {const} */ ("image"), id }));
  const images = (/** @type {number} */ n) => (n === 1 ? "1 image" : `${n} images`);
  // a tag given to each of the images, of the kind the study holds it as, or one of a kind taken off their own records: one save
  // (req/setup/batch); why it was not saved, or null
  /** @param {string[]} ids @param {string} t @returns {Promise<string | null>} */
  const tagMany = (ids, t) => saveTags(withTag(imagesAt(ids), t),
    `Saved the tag ${t} to ${images(ids.length)}.`, "", null, { quiet: true });
  /** @param {string[]} ids @param {string} t @param {TagKind} kind */
  const untagMany = (ids, t, kind) => saveTags(withoutTag(imagesAt(ids), t, kind),
    `Took the tag ${t} off ${images(ids.length)}.`, "", null, { quiet: true });
  // a tag renamed on every image and folder, whichever kind holds it: one save (req/setup/tags-panel)
  /** @param {string} from @param {string} to */
  const rename = (from, to) => saveTags((d) => renameTag(d, from, to), `Renamed ${from} to ${to}.`, "", null, { quiet: true });
  // a tag taken off every image and folder, whichever kind holds it
  /** @param {string} t */
  const takeOffAll = (t) => saveTags((d) => removeTag(d, t), `Took ${t} off every image.`, "", null, { quiet: true });
  // a tag made a hidden tag on every image and folder holding it, or a hidden tag a tag (req/setup/tags-panel): one save
  /** @param {string} t @param {boolean} hide */
  const makeKind = (t, hide) => saveTags((d) => setKind(d, t, hide ? HIDDEN_TAGS : "tags"), hide ? `Made ${t} a hidden tag.` : `Made ${t} a tag members see.`, "", null);
  /** @param {string} id @param {string} text */
  function describe(id, text) {
    if (text === (tagsDoc.images[id]?.description || "")) return;
    saveTags(describedAs(id, text), "Saved the description to the study.", "Description saved.", { kind: "image", id }, { drawn: false, seen: { [id]: { description: tagsDoc.images[id]?.description ?? "" } } });
  }
  // a description someone else changed since this page read it, told beside what was typed, which stays in its field
  /** @param {string} theirs */
  const describedElsewhere = (theirs) => `Not saved: this description was changed elsewhere${theirs ? ` to “${theirs}”` : ", and is empty now"}. Yours is still in the field: change it again to save it instead.`;

  // ---------- a folder's images, previews and models ----------
  // a folder's images, the kinds the study opens
  /** @param {FolderNode} n */
  const imagesOf = (n) => {
    const opens = accepts(/** @type {SetupStudy} */ (manifest).files.accept);
    return n.files.filter((f) => opens(f.name) && !keptByPage(f.name));
  };
  // the folder's previews file, beside its images (req/shell/drive/previews), null for none, undefined unknown
  // fresh: read past the minute's copy; one the settings file names and the folder no longer holds is none
  /** @param {FolderNode} n */
  const previewsFile = async (n, fresh = false) => { const f = await place.previewsOf(n.id, { fresh, listed: n.files }); return f && !n.files.some((x) => x.id === f.id) ? null : f; };
  // run: what the read is sent through, the open's cap on what is in flight where it is part of the open
  /** @param {FolderNode} n @param {boolean} [fresh] @param {(read: () => Promise<Previews | null>) => Promise<Previews | null>} [run] @returns {Promise<Previews | null>} */
  const previewsOf = async (n, fresh = false, run = (read) => read()) => {
    const f = await previewsFile(n, fresh), asked = fresh ? null : early.get(n.id);
    if (!f) return null;
    return asked && asked.id === f.id && asked.check === checkOf(f) ? asked.read : run(() => ctx.folderPreviews(n, f));
  };
  // the study's channel order, loaded once per study
  let /** @type {ReturnType<typeof studyOrder> | null} */ order = null;
  const channelOrder = () => (order ||= studyOrder(new URL(`../studies/${/** @type {SetupStudy} */ (manifest).code}/`, location.href).href, /** @type {SetupStudy} */ (manifest).page));
  // a TIFF's picture from the previews file, a photo's the store's own
  /** @param {Previews | null} pv @param {FolderFile} f @returns {Promise<string | null>} */
  function pictureOf(pv, f) {
    const e = pv?.entry(f.name, f.sha);
    if (e) return /** @type {Previews} */ (pv).picture(e).catch((err) => { console.warn(`${f.name}'s preview could not be read:`, err); return null; });
    return !previewedHere(f.name) && f.preview ? remote.picture(f.preview) : Promise.resolve(null);
  }
  // an image's model as its folder lists it, {id, modified, lock, by}, or null; lock is the owner's (req/shell/extractions/lock)
  /** @param {FolderNode} n @param {FolderFile} f @returns {RowModel | null} */
  function modelOf(n, f) {
    const file = n.files.find((x) => x.name === modelName(f.name));
    if (!file) return null;
    const mark = tf.marksOf(marks, f.sha), locked = !!lockedFile(mark);
    return { id: file.id, modified: file.modified, lock: locked ? "locked" : "unlocked", by: locked ? /** @type {{ by: string | null }} */ (mark.locked).by ?? null : null };
  }
  const firstMeasure = () => manifest?.results?.measures?.find((m) => m?.key && m.title) ?? null;
  // each image of the folder with what its row shows: {f, entry, shown, stale, model}
  /** @param {FolderNode} n @param {Previews | null} pv @returns {ImageState[]} */
  function states(n, pv) {
    const kept = summaries.get(n.id) || {};
    return imagesOf(n).map((f) => {
      const entry = pv?.entry(f.name, f.sha) || null, model = modelOf(n, f);
      return { f, entry, shown: !!entry || (!previewedHere(f.name) && !!f.preview), stale: !entry && previewedHere(f.name) && !!pv?.index.images.some((e) => e.name === f.name),
        model, made: currentEntry(kept[f.id], model) };
    });
  }
  // an image Update previews makes a preview for: one the store does not picture, with none up to date
  const unpreviewed = (/** @type {ImageState} */ s) => previewedHere(s.f.name) && !s.entry;
  // what a press has to do for the summary: the models with no entry that counts, and the entries of images with no model
  /** @param {FolderNode} n @param {ImageState[]} all @returns {SummaryWork} */
  function summaryWork(n, all) {
    const kept = summaries.get(n.id) || {}, had = new Set(all.filter((s) => s.model).map((s) => s.f.id));
    return { read: /** @type {SummaryWork["read"]} */ (all.filter((s) => s.model && !s.made)), orphans: Object.keys(kept).filter((id) => !had.has(id)) };
  }

  // ---------- the list ----------
  // the folders in the order they list, each then its subfolders, with the path of names from the study's folder down to it
  function ordered() {
    const /** @type {{ n: FolderNode, path: string[] }[]} */ out = [];
    const walk = (/** @type {string} */ id, /** @type {string[]} */ above) => { const n = nodes.get(id); if (!n) return; const path = [...above, n.name]; out.push({ n, path }); n.folders.forEach((c) => walk(c, path)); };
    roots.forEach((id) => walk(id, []));
    return out;
  }
  /** @type {(n: FolderNode, s: ImageState, pv: Previews | null, shared: SharedName[]) => ImageRow} */
  const rowOf = (n, s, pv, shared) => {
    const { f } = s, own = tagsDoc.images[f.id] || {}, first = firstMeasure(), value = s.made?.measures?.[/** @type {string} */ (first?.key)];
    const tags = own.tags || [], hidden = own.hidden_tags || [], inherited = givenTo(n.id, false, tags), hiddenInherited = givenTo(n.id, false, hidden, HIDDEN_TAGS);
    return { id: f.id, name: f.name, sha: f.sha, folder: n.id, folderName: n.name, repeated: shared.some((g) => g.files.includes(f.name)), size: f.size, preview: s.shown ? "ok" : s.stale ? "stale" : "none", pictureKey: `${f.id}:${f.sha}:${s.entry ? `p:${JSON.stringify(manifest?.channels ?? null)}` : "d"}`,
      picture: () => pictureOf(pv, f), pictureCalls: !s.entry && remote.picturesCall, model: s.model, entry: s.made, count: value, address: ctx.imageAddress({ sha: indexed.get(f.id) }), modelAddress: ctx.imageAddress({ sha: indexed.get(f.id) }, { model: true }),
      storeLink: remote.sharing.link("file", f.id), tags, inherited, hidden, hiddenInherited,
      visible: effective(tags, inheritedOf(n.id, false, "tags").map((l) => l.tags)), hiddenAll: effective(hidden, inheritedOf(n.id, false, HIDDEN_TAGS).map((l) => l.tags)),
      description: own.description || "", locked: s.model?.lock === "locked", hiddenFromMembers: !!own.hidden, requested: requestedIds.has(f.id) };
  };
  const kinds = (/** @type {ImageRow} */ row) => lockState(row);
  // the names a folder's images share (req/setup/images-models/repeated-names): one per name held twice or more
  /** @param {FolderNode} n @returns {SharedName[]} */
  function sharedNames(n) {
    /** @type {Map<string, string[]>} */
    const groups = new Map();
    for (const name of repeated(imagesOf(n).map((f) => f.name))) groups.set(modelName(name), [...(groups.get(modelName(name)) || []), name]);
    return [...groups.values()].map((files) => ({ name: stemOf(files[0]), count: files.length, files }));
  }
  // every image of the study, by id, as last drawn
  /** @type {Map<string, ImageRow>} */
  let rowsById = new Map();
  function draw() {
    if (!on() || !manifest) return;
    const writable = (/** @type {FolderNode} */ n) => n.access === "write", typed = list.typed(), named = nameFilter(typed), filtering = chip !== "all" || !!typed;
    const built = ordered().map(/** @returns {{ n: FolderNode, rows: ImageRow[], section: FolderSection }} */ ({ n, path }) => {
      const pv = previews.get(n.id) ?? null, st = states(n, pv), shared = sharedNames(n), rows = st.map((s) => rowOf(n, s, pv, shared)), models = summaryWork(n, st);
      const stale = st.filter(unpreviewed).length, a = accessSays(n.access, remote.label, n.unread);
      return { n, rows, section: { id: n.id, name: n.name, path: path.join(" / "), shared: shared.map(({ name, count }) => ({ name, count })), storeLink: remote.sharing.link("folder", n.id), storeName: remote.short, repeatHelp: tf.REPEATED(remote),
        access: { key: n.access ?? "failed", text: a[0], help: n.error ? "The store did not list it: " + n.error : a[1] }, rows,
        stale: stale && writable(n) ? stale : 0, updating: pressing.has(n.id),
        updateHelp: !stale ? `Every image has an up-to-date preview; ${remote.label} pictures the photos` : !writable(n) ? a[1] : `Make the missing or out-of-date previews`,
        tags: folderTags(n.id), hidden: folderTags(n.id, HIDDEN_TAGS), inherited: givenTo(n.id, true, folderTags(n.id)), hiddenInherited: givenTo(n.id, true, folderTags(n.id, HIDDEN_TAGS), HIDDEN_TAGS),
        msg: says.get(n.id) || null, headed: !filtering || n.folders.length > 0 } };
    });
    const all = built.flatMap((b) => b.rows);
    rowsById = new Map(all.map((r) => [r.id, r]));
    /** @type {Record<Chip, number>} */
    const counts = { all: 0, locked: 0, unlocked: 0, none: 0 };
    for (const r of all) if (named(r.name)) { counts.all++; counts[kinds(r)]++; }
    // each string listed once, under the kind the study holds it as (req/shell/data/hidden-tags)
    const either = tagCounts(all.map((r) => ({ tags: [...r.visible, ...r.hiddenAll] }))), untagged = all.filter((r) => !r.visible.length).length;
    const visible = new Map([...either].filter(([t]) => studyKind(tagsDoc, t) !== HIDDEN_TAGS)), hidden = new Map([...either].filter(([t]) => studyKind(tagsDoc, t) === HIDDEN_TAGS));
    const pass = (/** @type {ImageRow} */ r) => named(r.name) && (chip === "all" || kinds(r) === chip);
    const groups = built.map((b) => ({ key: b.n.id, label: b.section.path, flat: false, rows: b.rows, folder: b.section }));
    list.draw({ groups, pass, chip, counts });
    $("#images-count").textContent = images(all.length); $("#rail-count").textContent = String(all.length);
    listedIds = list.order();
    batch.keep([...rowsById.keys()]);
    paint();
    list.drawRail(built.map((b) => ({ id: b.n.id, name: b.n.name, images: b.rows.length, locked: b.rows.filter((r) => r.locked).length, repeated: !!b.section.shared.length, repeatHelp: tf.REPEATED(remote) })));
    tags.draw({ tags: visible, hidden, either, untagged, editable: editable() });
  }
  // the ids listed now, in order, which the selection ranges over
  /** @type {string[]} */
  let listedIds = [];
  // the selection drawn: on the cards, the folders' checkboxes, the bar and the detail pane
  function paint() {
    list.select((id) => batch.has(id));
    batch.draw(listedIds);
    const picked = batch.ids().map((id) => rowsById.get(id)).filter(/** @returns {r is ImageRow} */ (r) => !!r);
    detail.draw(picked, { editable: editable(), said: imageSays?.ids === picked.map((r) => r.id).join(",") ? imageSays : null });
  }
  const list = imagesList({ $, store: remote, menus: ctx.menus, selected: (id) => batch.has(id), pictured: (id) => { if (batch.has(id)) paint(); }, on: {
    choose(id, e) { batch.click(id, e); },
    check(id, e) { batch.check(id, e); },
    folderCheck(id) { batch.some(listedIds.filter((x) => rowsById.get(x)?.folder === id)); },
    untag, update: (id, btn) => update(id, btn),
    rail(id) { ctx.setup?.viewChosen(); scrollTo(id); },
    chip(name) { chip = name; draw(); },
    filter() { draw(); },
  } });
  list.wire();
  const tags = tagsPanel({ $, on: {
    // a tag's images selected, those listed; with add, beside the selection
    select(kind, t, add) {
      const ids = listedIds.filter((id) => { const r = rowsById.get(id); return !!r && (kind === "none" ? !r.visible.length : (kind === HIDDEN_TAGS ? r.hiddenAll : r.visible).includes(/** @type {string} */ (t))); });
      batch.pick(ids, add);
      if (ids[0]) list.focus(ids[0]);
    },
    rename(kind, t) { dialog.open({ mode: "rename", tag: t, hidden: kind === HIDDEN_TAGS, go: ({ tag: to }) => rename(t, to) }); },
    takeOff(kind, t, n) { dialog.open({ mode: "takeoff", tag: t, n, hidden: kind === HIDDEN_TAGS, go: () => takeOffAll(t) }); },
    kind: (t, hide) => { makeKind(t, hide); },
  } });
  const detail = detailPane({ $, sizeText, status: ctx.status, store: remote, picture: (id) => list.picture(id), on: {
    tag: (id, text) => tag({ kind: "image", id }, text), untag: (id, t, o) => untag({ kind: "image", id }, t, o), describe,
    tagMany: async (ids, text) => { const got = parseTag(text); const why = got.error ?? (await tagMany(ids, /** @type {string} */ (got.tag))); if (why) say(null, why, true); return why; },
    untagMany, hide: (ids, on) => setHidden(ids, on), request: (ids, on) => requestModels(ids, on),
  } });
  const dialog = tagDialog({ $ });
  const batch = setupBatch({ $, order: () => listedIds, changed: () => { imageSays = null; paint(); }, focus: (id) => list.focus(id) });
  // the list scrolled to a folder's heading, or to its top
  /** @param {string | null} id */
  function scrollTo(id) {
    const head = id ? list.headOf(id) : null, rows = $("#images-rows");
    if (head?.hidden) return;
    if (!head) { rows.scrollTo({ top: 0, behavior: ctx.still() ? "instant" : "smooth" }); return; }
    // a heading held at the list's top by the scroll is measured where it stands in the list
    head.style.position = "static";
    const top = rows.scrollTop + head.getBoundingClientRect().top - rows.getBoundingClientRect().top;
    head.style.position = "";
    rows.scrollTo({ top, behavior: ctx.still() ? "instant" : "smooth" });
  }

  // ---------- the folder's actions ----------
  // the images given hidden from members, or shown to them again (req/shell/data/hidden): a property of each image's record, in one save;
  // why it was not saved, or null
  /** @param {string[]} ids @param {boolean} on @returns {Promise<string | null>} */
  async function setHidden(ids, on) {
    if (!place.root() || offline() || !editable() || !ids.length) return null;
    return saveTags(hid(ids, on), on ? `Hid ${images(ids.length)} from members.` : `Showed ${images(ids.length)} to members again.`, "", null, { quiet: true });
  }
  // a model asked for each of the images given, or with on false the request taken back: each index entry's `requested` flag, in one
  // write; a locked model is not asked for again; why it was not done, or null
  /** @param {string[]} ids @param {boolean} on @returns {Promise<string | null>} */
  async function requestModels(ids, on) {
    const top = place.root(), ask = on ? ids.filter((id) => !rowsById.get(id)?.locked) : ids;
    if (!top || offline() || !editable() || !ask.length) return null;
    const line = on ? `Asked for a model of ${images(ask.length)}.` : `Took back the request for a model of ${images(ask.length)}.`;
    try {
      await underway(calls.saving("store", line, () => writeRequested({ onEdited: reapply("the one request, on each image picked"), reader, writer, root: top, ids: ask, on }).settle("data.request", {
        ok: () => undefined,
        missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } })));
    } catch (e) { return `Not saved to ${remote.label}: ${/** @type {Error} */ (e).message || String(e)}`; }
    requestedIds = on ? new Set([...requestedIds, ...ask]) : new Set([...requestedIds].filter((id) => !ask.includes(id)));
    draw();
    return null;
  }
  // each writable folder's model summary brought up to date as the study opens, unasked (req/shell/extractions/summary): the models saved
  // since their entries read, the entries of models gone dropped, the summary written once; what fails is said at the folder
  /** @type {Map<string, Promise<void>>} */
  let catching = new Map();
  /** @param {number} of */
  function catchUp(of) {
    if (!place.root() || offline() || !editable()) return Promise.resolve();
    for (const n of nodes.values()) {
      if (n.access !== "write" || catching.has(n.id)) continue;
      const wanted = summaryWork(n, states(n, previews.get(n.id) ?? null));
      if (!wanted.read.length && !wanted.orphans.length) continue;
      catching.set(n.id, (async () => {
        try {
          const filed = await updateSummary(n, wanted, (t, err) => { if (err) say(n.id, t, true); }, { quiet: true });
          if (!filed || of !== epoch) return;
          const held = await place.settings();
          if (filed.created && held?.summaryFiles?.[n.id] !== filed.id) {
            // kept away: missing: a save makes the study's settings file anew where it is gone
            await setStudy({ reader, writer, root: /** @type {string} */ (place.root()), changes: {}, onEdited: reapply("the ids of the files just made, named beside what is there") }).settle("data.catch-up-files", {
              ok: () => undefined,
              missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
          }
          if (of !== epoch) return;
          summaries.set(n.id, filed.entries);
          draw();
        } catch (e) {
          if (of === epoch) say(n.id, `The models saved since were not read: ${/** @type {Error} */ (e).message || String(e)}`, true);
        }
      })());
    }
    return Promise.all(catching.values()).then(() => {});
  }
  // a folder's listing read again, what the page knows of each file the listing does not give kept
  /** @param {FolderNode} n */
  async function relist(n) {
    const was = new Map(n.files.map((f) => [f.id, f]));
    // holds: listing, id, sign-in
    const all = /** @type {FolderFile[]} */ (await remote.all(n.id, { pictures: true }).settle("data.relist", {
      ok: ({ value }) => value,
      missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } }));
    n.files = known(all).filter((f) => !f.folder).map((f) => (was.get(f.id)?.ets ? { ...f, ets: /** @type {FolderFile} */ (was.get(f.id)).ets, size: /** @type {FolderFile} */ (was.get(f.id)).size } : f));
  }
  // Update previews: the previews of the images with none up to date, and the model summary brought up to date with the models saved since
  // (req/shell/data/update-previews, req/shell/extractions/summary)
  /** @param {string} id @param {HTMLButtonElement} btn */
  function update(id, btn) {
    const n = nodes.get(id);
    if (!n || !editable() || pressing.has(id)) return;
    // the list keeps the button its redraw finds, and the hold lets it go enabled: drawn once more, it is as the folder now allows
    let named = /** @type {{ id: string, check: string | null } | null} */ (null);
    const count = { made: 0, kept: 0 };
    // again: how often the previews were made again, from the folder as it is, someone else having saved them meanwhile (req/shell/drive/save-check)
    const run = async (again = 0) => {
      pressing.add(id);
      /** @param {string} t @param {boolean} [err] */
      const tell = (t, err) => say(id, t, err);
      try {
        await relist(n);
        const f = await previewsFile(n, true);
        if (f === undefined) return tell(`The study's previews could not be read from ${remote.label}. Try again.`, true);
        // holds: verdict, sign-in
        const ours = !f || await sd.ours(f.id).settle("data.previews-ours", {
          ok: ({ value }) => value,
          missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
        if (!ours) return tell(`This folder's previews file, ${/** @type {{ name: string }} */ (f).name}, was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page make and update it.`, true);
        const pv = f ? await ctx.folderPreviews(n, f) : null, all = (await catching.get(n.id), states(n, pv)), /** @type {{ entry: PreviewEntry, pages: PreviewPage[] }[]} */ kept = [], /** @type {(MadePreview & { name: string, sha256: string })[]} */ made = [];
        const todo = all.filter(unpreviewed), wanted = summaryWork(n, all);
        const since = f ? n.files.find((x) => x.id === f.id) : null;
        let between = false;
        if (todo.length) {
          for (const s of all) if (s.entry) kept.push({ entry: s.entry, pages: await /** @type {Previews} */ (pv).pages(s.entry) });
          for (const [k, s] of todo.entries()) {
            tell(`Making previews: ${k + 1} of ${todo.length}, ${s.f.name}…`);
            const saved = await ctx.savedImage(s.f.id);
            /** @type {{ bytes: ArrayBuffer }} */
            const got = (saved && !isVsiAlone(new Uint8Array(saved.bytes)) ? saved : null)
              // holds: id, sign-in
              || await remote.file(s.f.id, s.f.name).settle("data.preview-image", {
                ok: ({ value }) => value,
                missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
            const im = inOrder(await openImage(got.bytes, /** @type {SetupStudy} */ (manifest).view || {}), await channelOrder());
            const sha256 = await ctx.sha256(storedPart(got.bytes));
            learnSha(s.f, sha256);
            made.push({ name: s.f.name, sha256, ...makePreview(im) });
          }
          tell(`Saving the previews to ${remote.label}…`);
          const blob = new Blob([await buildPreviews(kept, made)], { type: "image/tiff" });
          await calls.saving("store", `Saved ${n.name}'s previews to ${remote.label}.`, async () => {
            const saved = f
              ? await sd.replace(f.id, blob, { onEdited: rebuild("the folder's images"), since }).settle("data.previews-replace", {
                ok: ({ value }) => value,
                missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } })
              : await sd.create(n.id, PREVIEWS, blob).settle("data.previews-create", {
                ok: ({ value }) => value,
                missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
            const fid = f ? f.id : saved.id, check = checkOf(saved);
            named = { id: fid, check }; between = "between" in saved && !!saved.between;
            place.namePreviews(n.id, fid, check);
          });
          count.made += made.length; count.kept = kept.length;
          if (between && again < REMAKES) return run(again + 1);
        }
        const tried = wanted.read.length || wanted.orphans.length ? await updateSummary(n, wanted, tell) : null, filed = tried || null;
        // what the settings file does not name yet is named in one ordinary write
        const held = await place.settings();
        if ((named && (held?.previewFiles?.[n.id] !== named.id || (named.check && held?.previewShas?.[named.id] !== named.check))) || (filed?.created && held?.summaryFiles?.[n.id] !== filed.id)) {
          // kept away: missing: a save makes the study's settings file anew where it is gone
          await setStudy({ reader, writer, root: /** @type {string} */ (place.root()), changes: {}, onEdited: reapply("the ids of the files just made, named beside what is there") }).settle("data.name-files", {
            ok: () => undefined,
            missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
        }
        place.forgetPreviews();
        await relist(n);
        previews.set(n.id, await previewsOf(n, true));
        if (filed) summaries.set(n.id, filed.entries);
        list.forget();
        ctx.setup?.imagesRead();
        const parts = [];
        if (named || !wanted.read.length) parts.push(`${count.made} preview${count.made === 1 ? "" : "s"} made, ${count.kept} kept`);
        if (wanted.read.length) parts.push(`${wanted.read.length} model${wanted.read.length === 1 ? "" : "s"} read`);
        pressing.delete(id);
        draw();
        await indexFound(epoch);
        if (tried !== false) tell(parts.join(", ") + ".");
      } catch (e) {
        tell(/** @type {Error} */ (e).message || String(e), true);
      } finally { if (pressing.delete(id)) draw(); }
    };
    return ctx.working(btn, () => run())?.then(draw);
  }
  // the folder's model summary written from the entries that still count and those read now: {id, created, entries}, or false where
  // the file there is not the page's; made again from the folder as it is where someone else saved it meanwhile (req/shell/drive/save-check)
  /**
   * @param {FolderNode} n
   * @param {SummaryWork} wanted
   * @param {(t: string, err?: boolean) => void} tell
   * @param {{ quiet?: boolean, again?: number }} [o] quiet: written with nothing said once it is in, as no one asked for it; again: how often it was made again
   * @returns {Promise<{ id: string, created: boolean, entries: Record<string, SummaryEntry | undefined> } | false>}
   */
  async function updateSummary(n, wanted, tell, { quiet = false, again = 0 } = {}) {
    // the summary known to this visit is written over with no read first: it is made of the models alone, and an entry another device
    // wrote since for a newer model is found missing and read again as the study next opens; one not known is looked for afresh, not
    // to make a second beside it
    const visit = await place.settings(), s = visit?.summaryFiles?.[n.id] ? visit : await place.settings({ fresh: true });
    let file = s?.summaryFiles?.[n.id] ? { id: s.summaryFiles[n.id] } : n.files.find((x) => x.name.toLowerCase() === SUMMARY.toLowerCase()) || null;
    // holds: verdict, sign-in
    const ours = !file || await sd.ours(file.id).settle("data.summary-ours", {
      ok: ({ value }) => value,
      missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
    if (!ours) { tell(`This folder's model summary, ${SUMMARY}, was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page make and update it.`, true); return false; }
    // those this visit read or wrote, from which wanted was worked out
    const entries = { ...summaries.get(n.id) };
    if (reading === undefined) reading = await studyReading(manifest);
    const measures = (/** @type {SetupStudy} */ (manifest).results?.measures || []).filter((m) => m?.key && m.title && (m.path || Array.isArray(m.count)));
    for (const id of wanted.orphans) delete entries[id];
    for (const [k, s2] of wanted.read.entries()) {
      tell(`Reading models: ${k + 1} of ${wanted.read.length}, ${s2.f.name}…`);
      // holds: id, sign-in
      const got = await remote.file(s2.model.id, modelName(s2.f.name)).settle("data.model", {
        ok: ({ value }) => value,
        missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
      const text = new TextDecoder().decode(got.bytes);
      try {
        entries[s2.f.id] = await entryOf({ text, modified: s2.model.modified, measures, read: reading });
        // the model says which image it was made on, the one there now unless that changed since
        if ((s2.f.modified ?? "") <= (s2.model.modified ?? "")) learnSha(s2.f, parseModel(text)?.image?.sha256);
      }
      catch (e) { console.warn(`the model of ${s2.f.name} was not read:`, e); delete entries[s2.f.id]; }
    }
    const blob = new Blob([JSON.stringify({ format: SUMMARY_FORMAT, images: entries }, null, 1)], { type: "application/json" });
    /** @type {<T>(run: () => Promise<T>) => Promise<T>} */
    const write = (run) => (quiet ? calls.during("store", "", run, { sending: true }) : calls.saving("store", `Saved ${n.name}'s model summary to ${remote.label}.`, run));
    const listed = file && n.files.find((x) => x.id === file.id), since = listed ? { version: listed.version, head: listed.head } : null;
    const made = await write(async () => {
      const saved = file
        ? await sd.replace(file.id, blob, { onEdited: rebuild("the folder's models"), asks: !quiet, since }).settle("data.summary-replace", {
          ok: ({ value }) => value,
          missing: ({ error }) => { throw error; }, denied: (r) => { if (quiet && notAsked(r)) { owed.add(/** @type {{ id: string }} */ (file).id); catching.delete(n.id); onceSaved(); return null; } throw r.error; }, unknown: ({ error }) => { throw error; } })
        : await sd.create(n.id, SUMMARY, blob).settle("data.summary-create", {
          ok: ({ value }) => value,
          missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; } });
      const id = file ? file.id : /** @type {{ id: string }} */ (saved).id;
      if (saved) owed.delete(id);
      place.nameSummary(n.id, id);
      if (listed && saved) Object.assign(listed, { version: saved.version, head: saved.head, sha: saved.sha ?? listed.sha, check: saved.check });
      return { id, created: !s?.summaryFiles?.[n.id], entries, between: !!saved && "between" in saved && !!saved.between };
    });
    if (!made.between || again >= REMAKES) return made;
    await relist(n);
    summaries.set(n.id, entries);
    const more = summaryWork(n, states(n, previews.get(n.id) ?? null));
    const next = more.read.length || more.orphans.length ? await updateSummary(n, more, tell, { quiet, again: again + 1 }) : null;
    return next ? { ...next, created: made.created || next.created } : made;
  }
  // ---------- entering and leaving ----------
  /** @param {boolean} open */
  function enter(open) {
    if (open === on()) return;
    if (open) root.dataset.mode = "data"; else { delete root.dataset.mode; batch.none(); list.clear(); }
    ctx.modeChanged(open);
    if (open) { draw(); load(); }
  }
  // the network back: the folders read afresh, if they could not be read before
  addEventListener(CONNECTION, (e) => {
    if (!e.detail.online || !on() || nodes.size) return;
    loaded = null; load();
  });

  return {
    // a study comes in (or the user signs in or out): who may do what in it
    /** @param {SetupStudy} m */
    mount(m) {
      // the same study again, for the same person (Unload): the mode and the list stay as they were
      if (manifest && m.id === manifest.id && account.email() === who) { manifest = m; return; }
      epoch++; manifest = m; who = account.email(); nodes = new Map(); folderNames = new Map(); loaded = null; reading = undefined; order = null;
      previews = new Map(); early = new Map(); summaries = new Map(); says = new Map(); pressing = new Set(); catching = new Map(); imageSays = null; chip = "all"; requestedIds = new Set();
      rowsById = new Map(); listedIds = []; batch.leave(); detail.clear(); tags.clear();
      showFrozen();
      ctx.setup?.leave();
      if (on()) enter(false);
      asStarted();
      list.clear(); list.forget();
      roots = []; tagsDoc = { images: {}, folders: {} }; look = { hide: [], spacing: null }; marks = {};
      msg($("#data-msg"), ""); indexLine(""); $("#images-count").textContent = ""; $("#rail-count").textContent = "";
    },
    // the study's folders changed elsewhere on the page: they are listed again; known: the names already read, by id
    /** @param {ReadonlyMap<string, string> | null} [known] */
    foldersChanged(known) {
      if (!manifest) return;
      for (const [id, name] of known || []) folderNames.set(id, name);
      epoch++; nodes = new Map(); loaded = null; previews = new Map(); early = new Map(); catching = new Map();
      if (on()) return load();
    },
    // the list scrolled to a folder's heading, or to its top for none
    scrollTo,
    // the images' saves under way, over whether they went in or not; null with none
    saving: () => (saves.size ? Promise.allSettled([...saves]) : null),
    // the listings the walk starts with, asked before it once allowed settles true, the walk then taking them as it goes
    // (req/setup/open-reads)
    /** @param {Promise<boolean>} allowed */
    async ahead(allowed) {
      const s = await place.settings({ summaries: true }).catch(() => null), top = place.root();
      if (!s || !top || offline() || !(await allowed.catch(() => false))) return;
      const limit = limiter(AT_ONCE);
      const first = [...new Set([...(s.folders || [s.data || top]), ...(s.index?.images || []).map((i) => i.folder).filter((f) => !!f)])].slice(0, MAX_FOLDERS);
      // holds: listing, id, sign-in
      await Promise.all(first.map((id) => limit(() => remote.all(id, { pictures: true }).settle("data.ahead", {
        ok: () => null, missing: () => null, denied: () => null, unknown: () => null }))));
    },
    // the stage changed, by a promotion or a move back: what it opens and closes of the data shows at once
    stageChanged() { showFrozen(); draw(); },
    onlyBy: imagesOnlyBy,
    // the study's TIFFs, once its folders are listed
    async tiffs() { await load(); return [...nodes.values()].flatMap(imagesOf).filter((f) => /\.tiff?$/i.test(f.name)).map(({ id, name }) => ({ id, name })); },
    // whether the previews know of a stack
    stacks: () => [...nodes.values()].some((n) => states(n, previews.get(n.id) ?? null).some(({ entry }) => entry?.kind === "stack")),
    // these images selected in the list, which shows
    /** @param {string[]} ids */
    pick(ids) { ctx.setup?.viewChosen(); chip = "all"; draw(); batch.pick(ids, false); if (ids[0]) list.focus(ids[0]); },
    // Images & Models shown again: drawn as the study now stands, the channels it draws the previews in included
    shown() { draw(); },
    // whoever is signed in may have changed: the study's roles again, if so
    signedIn() { if (manifest && account.email() !== who) this.mount(manifest); },
    // Study Setup's page opened for someone the store lets write the root, or not
    /** @param {boolean} on */
    open(on) { $("#data-col").hidden = !on; enter(on); },
    get on() { return on(); },
  };
}
