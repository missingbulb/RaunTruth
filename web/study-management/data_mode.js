// Data Management (req/shell/data/mode, req/shell/data/drive-access, req/setup/images-models, req/shell/data/update-previews,
// req/shell/extractions/summary, req/shell/data/preview-images): the engine of Study Setup's Images & Models (setup.js,
// req/setup/aspects), for a signed-in user the store lets write the study's root. It lists the study's folders (req/shell/data/folders)
// with every file in them, reads each folder's previews and model summary, writes the study index from them (req/shell/data/index),
// and keeps the tags, the hide rules, the grouping and what is done to the images selected; images_list.js draws it. It writes only
// files it creates.
"use strict";
import { PREVIEWS } from "../storage/previews.js";
import { AT_ONCE, limiter } from "../storage/in_flight.js";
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
import { SETTINGS as SETTINGS_NAME, setStudy, writeStudyData, writeRequested, readTags, writeTags } from "../storage/study_root.js";
import { parseTag, addTag, effective, isHidden, multiNames, FOLDER } from "../formats/tags.js";
import { imagesList, lockState } from "./images_list.js";
import { SUMMARY, SUMMARY_FORMAT, entriesOf, currentEntry, entryOf, studyDrawing } from "./model_summary.js";
import { redraw } from "../base/redrawn.js";
/** @import { Lent, SetupStudy } from "./setup_parts.js" */
/** @import { Picked } from "./setup_batch.js" */
/** @import { Chip, ImageRow, FolderSection, TagTarget, Said, GivenTag, RowModel } from "./images_list.js" */
/** @import { SummaryEntry, SummaryFile, StudyDraw } from "./model_summary.js" */
/** @import { MadePreview } from "./previews_writer.js" */
/** @import { OpenedImage } from "../formats/image_open.js" */
/** @import { PreviewEntry, PreviewPage, Previews } from "../storage/previews.js" */
/** @import { StoreItem, Access, StoreError } from "../storage/drive.js" */
/** @import { StudyTags, ImageRecord, IndexImage, BuiltIndex, StudyIndex, StudySettings, SettingsDoc, Spacing, Written } from "../storage/study_root.js" */

/**
 * What Study Setup does with what Data Management lists and chooses
 * @typedef {{ listed(info: { images: Picked[] }): void, folderChosen(id: string): void, indexed(): void, leave(): void }} SetupHooks
 */
/**
 * What the page lends Data Management
 * @typedef {Lent & { setup?: SetupHooks, modeChanged(open: boolean): void, relabel(): void }} DataContext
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
 * What the study file says of how its images are grouped and hidden, and its z-step
 * @typedef {{ group: string | null, hide: string[], spacing: Spacing | null }} Look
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
// the tag Hide gives the images selected, and the hide rule that goes with it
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
  const { $, esc, remote, account, place, sizeText, calls } = ctx;
  const sd = remote.writer(account);
  const reader = place.reader;
  const writer = { folder: sd.folder, create: sd.create, replace: sd.replace, share: sd.share, ours: sd.ours, trash: sd.trash };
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
  /** @type {(ix: { images?: IndexImage[] } | null | undefined) => Map<string, string>} */
  const shasOf = (ix) => new Map(/** @type {(IndexImage & { sha: string })[]} */ ((ix?.images ?? []).filter((i) => i.sha)).map((i) => [i.id, i.sha]));
  // the tags file (req/shell/data/tags) and the study file's grouping and hiding (req/shell/data/hidden), as last read
  let /** @type {StudyTags & { unread?: boolean }} */ tagsDoc = { images: {}, folders: {} }, /** @type {Look} */ look = { group: null, hide: [], spacing: null };
  // per folder: its previews as the page reads them, its model summary's entries, what it last said, and its Update previews under way
  let /** @type {Map<string, Previews | null>} */ previews = new Map(), /** @type {Map<string, Record<string, SummaryEntry | undefined>>} */ summaries = new Map(),
    /** @type {Map<string, Said | null>} */ says = new Map(), /** @type {Set<string>} */ pressing = new Set();
  // the listed folders' own names as the store gave them, by id, which no listing gives
  /** @type {Map<string, string>} */
  let folderNames = new Map();
  // the previews files asked for as the study came in, by folder: {id, sha, read}
  /** @type {Map<string, { id: string, sha: string, read: Promise<Previews | null> }>} */
  let early = new Map();
  // what the list shows: the folder chosen in the rail (null for all), the chip, the image opened, and the image's own words
  let /** @type {string | null} */ folderChosen = null, /** @type {Chip} */ chip = "all", /** @type {string | null} */ opened = null, /** @type {(Said & { id: string }) | null} */ imageSays = null;
  // the study's drawing of a model, once its module is loaded: undefined before, null for a study giving none
  /** @type {StudyDraw | null | undefined} */
  let drawing;
  const on = () => root.dataset.mode === "data";
  // whether the stage still lets the owner change the study's data (req/shell/study/stage): closed in Review and Public, where every
  // control that writes is gone and nothing here writes the study
  const editable = () => ctx.stageAllows("setup-data");
  const showFrozen = () => root.toggleAttribute("data-frozen", !!manifest && !editable());
  const offline = () => root.classList.contains("offline");
  /** @param {HTMLElement} el @param {string} text @param {boolean} [err] */
  const msg = (el, text, err) => { el.textContent = text; el.classList.toggle("err", !!err); };
  // what a study's folders change on the page, as it loaded: put back when another study comes in
  const asStarted = asLoaded(["#data-msg", "#data-index", "#study-set", "#images-rows", "#sharing-box"].map((s) => $(s)), holdOwns);

  // ---------- the folders and their access ----------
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
      look = { group: s?.group || null, hide: s?.hide || [], spacing: s?.spacing || null };
      drawStudySet(s?.index);
      if (top) try { tagsDoc = await readTags(reader, top); } catch (e) { console.warn("the tags file was not read:", e); tagsDoc = { images: {}, folders: {}, unread: true }; }
      if (of !== epoch) return;
      marks = s?.marks || {};
      indexed = shasOf(s?.index);
      summaries = new Map(Object.entries(s?.summaryData || {}).map(([folder, doc]) => [folder, entriesOf(/** @type {SummaryFile | null | undefined} */ (doc))]));
      // the folders listed and their previews read at most AT_ONCE at once: the listed folders and every folder an image of the
      // index is in asked for at once, a subfolder the index does not name as soon as its parent's listing names it, then read
      // in the walk's own order (req/setup/folder-walk)
      /** @type {Map<string, Promise<{ all: FolderFile[], error?: string }>>} */
      const listing = new Map(), limit = limiter(AT_ONCE);
      /** @param {string} id @param {boolean} [walked] */
      const ask = (id, walked = false) => {
        if (!listing.has(id) && (walked || listing.size < MAX_FOLDERS)) listing.set(id, limit(() => remote.all(id, { pictures: true }))
          .then((all) => ({ all }), (e) => ({ all: [], error: /** @type {Error} */ (e).message || String(e) })));
        return listing.get(id);
      };
      const held = new Map((s?.index?.images || []).map((i) => [i.id, i]));
      for (const id of roots) ask(id);
      for (const i of held.values()) if (i.folder) ask(i.folder);
      // each listed folder's previews file the settings file names with its SHA-256 is asked for now, beside the listings, after
      // the folders the index names
      const names = new Map((s?.index?.folders || []).map((f) => [f.id, f.name]));
      early = new Map(Object.entries(s?.previewFiles || {}).filter(([folder, id]) => names.has(folder) && /** @type {StudySettings} */ (s).previewShas?.[id])
        .map(([folder, id]) => {
          const f = { id, name: PREVIEWS, sha: /** @type {StudySettings} */ (s).previewShas[id] };
          return [folder, { id, sha: f.sha, read: limit(() => ctx.folderPreviews({ id: folder }, f)) }];
        }));
      /** @type {QueuedFolder[]} */
      const queue = roots.map((id) => ({ id, parent: null, name: null }));
      while (queue.length && nodes.size < MAX_FOLDERS) {
        const at = /** @type {QueuedFolder} */ (queue.shift());
        if (nodes.has(at.id)) continue;
        const { all, error } = await /** @type {Promise<{ all: FolderFile[], error?: string }>} */ (ask(at.id, true));
        if (of !== epoch) return;
        const pairs = described(at.id, all, held);
        /** @type {FolderNode} */
        const node = { id: at.id, name: at.name || "Study folder", parent: at.parent, error: error || null, files: all.filter((f) => !f.folder),
          folders: all.filter((f) => f.folder && !pairs.has(f.id)).map((f) => f.id), access: null };
        nodes.set(at.id, node);
        for (const f of all) if (f.folder && !pairs.has(f.id)) { queue.push({ id: f.id, parent: at.id, name: f.name }); ask(f.id); }
      }
      // whether the walk stopped at the cap with folders still unlisted, taken before the cellSens pairs leave nodes
      const cut = queue.some((q) => !nodes.has(q.id));
      // a listing asked for a folder the walk did not reach ends before the page goes on
      await Promise.all(listing.values());
      if (of !== epoch) return;
      cellsensPairs();
      // a study folder's own name, which its listing does not give
      const unnamed = roots.filter((id) => nodes.has(id) && !folderNames.has(id));
      try { (await remote.names(unnamed)).forEach((r, k) => { if (r) folderNames.set(unnamed[k], r); }); } catch (e) { console.warn("the folders' names were not read:", e); }
      for (const id of roots) if (nodes.has(id) && folderNames.has(id)) /** @type {FolderNode} */ (nodes.get(id)).name = /** @type {string} */ (folderNames.get(id));
      await Promise.all([checkAccess(), ...[...nodes.values()].map(async (n) => { previews.set(n.id, await previewsOf(n, false, limit).catch((e) => { console.warn(`${n.name}'s previews were not read:`, e); return null; })); })]);
      if (of !== epoch) return;
      slot.done();
      draw();
      await index(of, cut);
    } finally { slot.done(); } })(), "the study's folders listed"));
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
    /** @type {Access[]} */
    let got, why = "";
    try { got = await sd.accessOf(all.map((n) => n.id)); } catch (e) { console.warn("access not read:", e); got = []; why = /** @type {Error} */ (e).message || String(e); }
    const unread = offline() ? "offline" : "failed";
    all.forEach((n, k) => { n.access = got[k] || unread; n.unread = got[k] ? undefined : why; });
  }

  // ---------- the study's listed folders and its index (req/shell/data/folders, req/shell/data/index) ----------
  // every image of the listed folders, in their order, each folder's images then its subfolders', with its path, and what the
  // tags give each: those of the study file as a write finds it, never the page's copy, which another device's save may have outdated
  /** @param {StudyTags} tags @returns {BuiltIndex & { group: string | null, hide: string[] }} */
  function indexOf(tags) {
    /** @type {IndexImage[]} */
    const images = [];
    // inherited: the tags of the folders holding the image, nearest first
    /** @param {string} id @param {string[]} path @param {string[][]} inherited */
    const walk = (id, path, inherited) => {
      const n = nodes.get(id);
      if (!n) return;
      const here = [...path, n.name], held = [tags.folders[id]?.tags || [], ...inherited];
      for (const f of imagesOf(n)) {
        const own = tags.images[f.id] || {};
        images.push({ id: f.id, name: f.name, folder: n.id, path: here, size: f.size, sha: f.sha, modified: f.modified, ...(f.ets ? { ets: f.ets } : {}),
          tags: effective(own.tags || [], held), ...(own.description ? { description: own.description } : {}),
          ...(own.damaged?.length ? { damaged: own.damaged } : {}), ...(own.interest?.length ? { interest: own.interest } : {}) });
      }
      for (const c of n.folders) walk(c, here, held);
    };
    for (const id of roots) walk(id, [], []);
    return { folders: roots.map((id) => ({ id, name: nodes.get(id)?.name || "Folder" })), images, group: look.group, hide: look.hide };
  }
  // why the index cannot be written now, or null; never from a listing cut short or one a folder failed in
  /** @param {boolean} [cut] */
  const indexBlocked = (cut) => {
    if (cut || [...nodes.values()].some((n) => n.error)) return "Study index: not written, as not every folder could be listed.";
    if (tagsDoc.unread) return "Study index: not written, as the tags could not be read.";
    if (/** @type {(FolderNode["access"] | undefined)[]} */ (["view", "unpermitted"]).includes(nodes.get(/** @type {string} */ (place.root()))?.access)) return "Study index: not written, as this site may not add files to the study's root for you.";
    return null;
  };
  // what writing the index came to, as the Study index line says it
  /** @param {Written} done @param {BuiltIndex} ix */
  function indexSaid(done, ix) {
    drawStudySet(ix); ctx.setup?.indexed();
    if (done === "written" && ix.images.some((i) => !indexed.has(i.id))) work.during(learnShas(epoch), "the images' addresses");
    const n = ix.images.length === 1 ? "1 image" : `${ix.images.length} images`;
    msg($("#data-index"), done === "not ours" ? `Study index: ${SETTINGS_NAME} in the study's root was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page manage it.`
      : `Study index: ${n}, ${done === "same" ? "up to date" : "written now"}.`, done === "not ours");
  }
  // the images a written index holds, which the rows then take their addresses from
  /** @param {number} of */
  async function learnShas(of) {
    const ix = await place.index().catch(() => null);
    if (of !== epoch || !ix) return;
    indexed = shasOf(ix);
    draw();
  }
  // the index written when it differs from the one the open read, which is then read afresh to merge into (req/setup/open-reads)
  /** @param {number} of @param {boolean} [cut] */
  async function index(of, cut) {
    const top = place.root(), say = (/** @type {string} */ t, /** @type {boolean} */ err) => msg($("#data-index"), t, err);
    if (!top || of !== epoch || !editable()) return;
    const why = indexBlocked(cut);
    if (why) return say(why, true);
    let ix = null;
    try {
      const done = await writeStudyData({ reader, writer, root: top, index: (/** @type {StudyTags} */ t) => (ix = indexOf(t)), by: account.email(), checked: true });
      if (of === epoch) indexSaid(done, ix ?? indexOf(tagsDoc));
    } catch (e) { if (of === epoch) say("Study index: not written: " + (/** @type {Error} */ (e).message || e), true); }
  }

  // ---------- tags, descriptions, grouping and hiding (req/shell/data/tags, req/shell/data/hidden) ----------
  /** @type {(id: string) => string[]} */
  const folderTags = (id) => tagsDoc.folders[id]?.tags || [];
  // [{tags, from}] the tags the folders holding the chosen folder or image give it, nearest first
  /** @param {string} folderId @param {boolean} self */
  const inheritedOf = (folderId, self) => {
    /** @type {{ tags: string[], from: string }[]} */
    const out = [];
    for (let n = nodes.get(folderId), first = true; n; n = nodes.get(/** @type {string} */ (n.parent)), first = false) {
      if (!(self && first)) out.push({ tags: folderTags(n.id), from: n.name });
      if (roots.includes(n.id)) break;
    }
    return out;
  };
  // the tags the folders give, as [{tag, from}], those the image or folder holds itself left out
  /** @param {string} folderId @param {boolean} self @param {string[]} own */
  const givenTo = (folderId, self, own) => {
    const seen = new Set(own), /** @type {GivenTag[]} */ out = [];
    for (const l of inheritedOf(folderId, self)) for (const t of l.tags) if (!seen.has(t)) { seen.add(t); out.push({ tag: t, from: l.from }); }
    return out;
  };
  // what is said beside a folder or an image's facts: where the person is looking
  /** @param {SaidAt} target @param {string} text */
  const say = (target, text, err = false) => {
    if (target?.kind === "image") { imageSays = { id: target.id, text, err }; const p = $("#images-rows .img-open .tags-msg"); if (p) msg(p, text, err); return; }
    const id = /** @type {string} */ (target?.id ?? target);
    says.set(id, text ? { text, err } : null);
    const p = $(`#images-rows section[data-id="${CSS.escape(id)}"] .folder-msg`);
    if (p) msg(p, text, err);
  };
  // the tags and the index written after an edit; what the edit said, or why it was not saved
  // edit(tags): the tags as the edit leaves them, of those given, applied to the study file's as the write finds them, so that what
  // another device saved since the page read them stays (req/shell/study/one-file)
  // line: the status line's sentence once the change is in the study file; drawn: false leaves the rows as they are while it is written,
  // for a field the row already shows as typed, whose leaving may be the press on a control of the row
  const saveTags = work.counting("tags saved", async (/** @type {(tags: StudyTags) => StudyTags} */ edit, /** @type {string} */ line, /** @type {string} */ said, /** @type {SaidAt} */ target, /** @type {{ drawn?: boolean }} */ { drawn = true } = {}) => {
    const top = place.root(), was = tagsDoc;
    if (!top || offline() || !editable()) return;
    tagsDoc = edit(tagsDoc); if (drawn) draw();
    // the tags and the index are one write of the study file
    const of = epoch, why = indexBlocked(false);
    let done, /** @type {BuiltIndex | null} */ ix = null;
    try {
      done = await calls.saving("store", line, async () => {
        const r = why ? void (await writeTags({ reader, writer, root: top, doc: edit })) : await writeStudyData({ reader, writer, root: top, tags: edit, index: (/** @type {StudyTags} */ t) => (ix = indexOf(t)), by: account.email() });
        if (r === "not ours") throw new Error(`${SETTINGS_NAME} in the study's root was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page manage it.`);
        return r;
      });
    } catch (e) { tagsDoc = was; draw(); return say(target, /** @type {Error} */ (e).message || String(e), true); }
    say(target, said || "");
    if (of !== epoch) return;
    if (why) msg($("#data-index"), why, true); else indexSaid(/** @type {Written} */ (done), ix ?? indexOf(tagsDoc));
  });
  /** @type {(doc: StudyTags, id: string, change: ImageRecord) => StudyTags} */
  const withImage = (doc, id, change) => {
    const was = doc.images[id] || {}, next = { ...was, ...change };
    for (const k of /** @type {("tags" | "damaged" | "interest")[]} */ (["tags", "damaged", "interest"])) if (!next[k]?.length) delete next[k];
    if (!next.description) delete next.description;
    const images = { ...doc.images };
    if (Object.keys(next).length) images[id] = next; else delete images[id];
    return { ...doc, images };
  };
  /** @type {(doc: StudyTags, id: string, tags: string[]) => StudyTags} */
  const withFolder = (doc, id, tags) => {
    const folders = { ...doc.folders };
    if (tags.length) folders[id] = { tags }; else delete folders[id];
    return { ...doc, folders };
  };
  /** @param {TagTarget} target @param {string} text @param {HTMLInputElement} [input] */
  function tag(target, text, input) {
    const got = parseTag(text);
    if (got.error) return say(target, got.error, true);
    if (input) input.value = "";
    const line = `Saved the tag ${got.tag} to the study.`;
    if (target.kind === "image") saveTags((d) => withImage(d, target.id, { tags: addTag(d.images[target.id]?.tags || [], /** @type {string} */ (got.tag)) }), line, "", target);
    else saveTags((d) => withFolder(d, target.id, addTag(d.folders[target.id]?.tags || [], /** @type {string} */ (got.tag))), line, "", target);
  }
  /** @param {TagTarget} target @param {string} t */
  function untag(target, t) {
    const line = "Removed the tag from the study.";
    if (target.kind === "image") saveTags((d) => withImage(d, target.id, { tags: (d.images[target.id]?.tags || []).filter((x) => x !== t) }), line, "", target);
    else saveTags((d) => withFolder(d, target.id, (d.folders[target.id]?.tags || []).filter((x) => x !== t)), line, "", target);
  }
  /** @param {string} id @param {string} text */
  function describe(id, text) {
    if (text === (tagsDoc.images[id]?.description || "")) return;
    saveTags((d) => withImage(d, id, { description: text }), "Saved the description to the study.", "Description saved.", { kind: "image", id }, { drawn: false });
  }
  // Study images: how Load groups the study's images, and which tags hide one
  /** @param {{ images?: IndexImage[] } | null | undefined} ix */
  function drawStudySet(ix) {
    $("#study-set").hidden = !place.root(); $("#study-set").removeAttribute("data-waiting");
    const names = multiNames(ix?.images || []), sel = /** @type {HTMLSelectElement} */ ($("#study-group"));
    // no grouping tag lists the images flat (req/shell/load/study-images)
    const want = ["", ...new Set([...names, ...(look.group && look.group !== FOLDER ? [look.group] : [])])];
    redraw(sel, ...want.map((v) => Object.assign(document.createElement("option"), { value: v, textContent: v || "No grouping" })));
    sel.value = look.group && look.group !== FOLDER ? look.group : "";
    redraw($("#study-hide-list"), ...look.hide.map((t) => {
      const b = Object.assign(document.createElement("span"), { className: "tag-chip" }); b.textContent = t; b.dataset.tag = t;
      const x = Object.assign(document.createElement("button"), { type: "button", className: "untag", textContent: "×" }); x.dataset.help = `Stop hiding images tagged ${t}`;
      x.dataset.needsNetwork = ""; x.onclick = () => setLook({ hide: look.hide.filter((h) => h !== t) }); b.append(x);
      return b;
    }));
    const hidden = (ix?.images || []).filter((i) => isHidden(i.tags || [], look.hide)).length;
    $("#study-hide-count").textContent = look.hide.length ? `${hidden === 1 ? "1 image" : hidden + " images"} hidden from viewers and taggers.` : "";
  }
  const setLook = work.counting("the study set saved", async (/** @type {{ group?: string | null, hide?: string[] }} */ change) => {
    const top = place.root();
    if (!top || offline() || !editable()) return;
    try {
      const said = "group" in change ? "Saved the grouping to the study." : "Saved the hide rule to the study.";
      const s = await calls.saving("store", said, () => setStudy({ reader, writer, root: top, changes: change }));
      look = { group: s.group, hide: s.hide, spacing: s.spacing };
    }
    catch (e) { return msg($("#study-msg"), /** @type {Error} */ (e).message || String(e), true); }
    msg($("#study-msg"), "");
    await index(epoch);
  });
  $("#study-group").onchange = () => setLook({ group: /** @type {HTMLSelectElement} */ ($("#study-group")).value || null });
  const hideAdd = () => {
    const got = parseTag(/** @type {HTMLInputElement} */ ($("#study-hide-add")).value);
    if (got.error) return msg($("#study-msg"), got.error, true);
    /** @type {HTMLInputElement} */ ($("#study-hide-add")).value = "";
    if (!look.hide.includes(/** @type {string} */ (got.tag))) setLook({ hide: [...look.hide, /** @type {string} */ (got.tag)] });
  };
  $("#study-hide-go").onclick = hideAdd;
  $("#study-hide-add").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); hideAdd(); } };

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
    return asked && asked.id === f.id && asked.sha === f.sha ? asked.read : run(() => ctx.folderPreviews(n, f));
  };
  // the study's channel order, loaded once per study
  let /** @type {ReturnType<typeof studyOrder> | null} */ order = null;
  const channelOrder = () => (order ||= studyOrder(new URL(`../studies/${/** @type {SetupStudy} */ (manifest).id}/`, location.href).href, /** @type {SetupStudy} */ (manifest).page));
  // a TIFF's picture from the previews file, a photo's the store's own
  /** @param {Previews | null} pv @param {FolderFile} f */
  async function pictureOf(pv, f) {
    const e = pv?.entry(f.name, f.sha);
    let src = previewedHere(f.name) ? null : f.preview;
    if (e) try { src = await /** @type {Previews} */ (pv).picture(e); } catch (err) { console.warn(`${f.name}'s preview could not be read:`, err); }
    return src || null;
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
  // the folders in the order they list: each, then its subfolders
  function ordered() {
    const /** @type {FolderNode[]} */ out = [], walk = (/** @type {string} */ id) => { const n = nodes.get(id); if (!n) return; out.push(n); n.folders.forEach(walk); };
    roots.forEach(walk);
    return out;
  }
  /** @type {(n: FolderNode, s: ImageState, pv: Previews | null, shared: SharedName[]) => ImageRow} */
  const rowOf = (n, s, pv, shared) => {
    const { f } = s, own = tagsDoc.images[f.id] || {}, first = firstMeasure(), value = s.made?.measures?.[/** @type {string} */ (first?.key)];
    return { id: f.id, name: f.name, sha: f.sha, repeated: shared.some((g) => g.files.includes(f.name)), size: f.size, preview: s.shown ? "ok" : s.stale ? "stale" : "none", pictureKey: `${f.id}:${f.sha}:${s.entry ? `p:${JSON.stringify(manifest?.channels ?? null)}` : "d"}`,
      picture: () => pictureOf(pv, f), model: s.model, entry: s.made, count: value, address: ctx.imageAddress({ sha: indexed.get(f.id) }), modelAddress: ctx.imageAddress({ sha: indexed.get(f.id) }, { model: true }),
      tags: own.tags || [], inherited: givenTo(n.id, false, own.tags || []), description: own.description || "", msg: imageSays?.id === f.id ? imageSays : null, locked: s.model?.lock === "locked" };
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
  function draw() {
    if (!on() || !manifest) return;
    const all = ordered(), writable = (/** @type {FolderNode} */ n) => n.access === "write";
    const built = all.map(/** @returns {{ n: FolderNode, rows: ImageRow[], st: ImageState[], todo: number, shared: SharedName[], section: FolderSection }} */ (n) => {
      const pv = previews.get(n.id) ?? null, st = states(n, pv), shared = sharedNames(n), rows = st.map((s) => rowOf(n, s, pv, shared)), models = summaryWork(n, st);
      const todo = st.filter(unpreviewed).length + models.read.length + models.orphans.length, a = accessSays(n.access, remote.label, n.unread);
      return { n, rows, st, todo, shared, section: { id: n.id, name: n.name, shared: shared.map(({ name, count }) => ({ name, count })), storeLink: remote.sharing.link("folder", n.id), storeName: remote.short, repeatHelp: tf.REPEATED(remote), access: { key: n.access ?? "failed", text: a[0], help: n.error ? "The store did not list it: " + n.error : a[1] }, rows: [],
        updatable: !!todo && writable(n) && !pressing.has(n.id),
        updateHelp: !todo ? `Every image has an up-to-date preview and model summary; ${remote.label} pictures the photos` : !writable(n) ? a[1] : `Make the missing or out-of-date previews and read the models saved since`,
        tags: folderTags(n.id), inherited: givenTo(n.id, true, folderTags(n.id)), msg: says.get(n.id) || null } };
    });
    const inScope = built.filter((b) => !folderChosen || b.n.id === folderChosen);
    /** @type {Record<Chip, number>} */
    const counts = { all: 0, locked: 0, unlocked: 0, none: 0 };
    for (const b of inScope) for (const r of b.rows) { counts.all++; counts[kinds(r)]++; }
    /** @type {Picked[]} */
    const listed = [];
    const sections = inScope.map((b) => {
      b.section.rows = b.rows.filter((r) => chip === "all" || kinds(r) === chip);
      for (const r of b.section.rows) listed.push({ id: r.id, name: r.name, sha: r.sha, folder: b.n.id, locked: r.locked });
      return b.section;
    });
    if (opened && !listed.some((r) => r.id === opened)) opened = null;
    list.draw({ sections, opened, chip, counts });
    list.drawRail(built.map((b) => ({ id: b.n.id, name: b.n.name, images: b.rows.length, locked: b.rows.filter((r) => r.locked).length, repeated: !!b.shared.length, repeatHelp: tf.REPEATED(remote) })), folderChosen);
    ctx.setup?.listed({ images: listed });
  }
  const list = imagesList({ $, esc, sizeText, status: ctx.status, on: {
    open(id) { opened = opened === id ? null : id; imageSays = null; draw(); },
    tag, untag, describe, update: (id, btn) => update(id, btn),
    folder(id) { choose(id); ctx.setup?.folderChosen(id); },
    chip(name) { chip = name; draw(); },
  } });
  list.wire();
  // a folder chosen in the rail, or none: lists its images alone, and reads nothing
  /** @param {string | null} id */
  function choose(id) { folderChosen = id && nodes.has(id) ? id : null; opened = null; draw(); }

  // ---------- the folder's actions ----------
  // the images given taken out of what the study shows: each tagged with the tag that hides, made one of the hide rules first
  /** @param {Picked[]} images */
  async function hideImages(images) {
    const top = place.root();
    if (!top || offline() || !editable() || !images.length) return;
    if (!look.hide.includes(HIDDEN)) {
      const s = await setStudy({ reader, writer, root: top, changes: { hide: [...look.hide, HIDDEN] } });
      look = { group: s.group, hide: s.hide, spacing: s.spacing };
    }
    /** @param {StudyTags} d */
    const hide = (d) => images.reduce((next, i) => withImage(next, i.id, { tags: addTag(next.images[i.id]?.tags || [], HIDDEN) }), d);
    await saveTags(hide, `Hid ${images.length} image${images.length === 1 ? "" : "s"} from the study.`, "", null);
  }
  // a model asked for each of the images given: its index entry flagged `requested`, in one write; a locked model is not asked for again
  /** @param {Picked[]} images */
  async function requestModels(images) {
    const top = place.root(), ask = images.filter((i) => !i.locked);
    if (!top || offline() || !editable() || !ask.length) return;
    const line = `Asked for a model of ${ask.length} image${ask.length === 1 ? "" : "s"}.`;
    await calls.saving("store", line, () => writeRequested({ reader, writer, root: top, ids: ask.map((i) => i.id) }));
  }
  // a folder's listing read again, what the page knows of each file the listing does not give kept
  /** @param {FolderNode} n */
  async function relist(n) {
    const was = new Map(n.files.map((f) => [f.id, f]));
    n.files = (await remote.all(n.id, { pictures: true })).filter((f) => !f.folder).map((f) => (was.get(f.id)?.ets ? { ...f, ets: /** @type {FolderFile} */ (was.get(f.id)).ets, size: /** @type {FolderFile} */ (was.get(f.id)).size } : f));
  }
  // Update previews: the previews of the images with none up to date, and the model summary brought up to date with the models saved since
  // (req/shell/data/update-previews, req/shell/extractions/summary)
  /** @param {string} id @param {HTMLButtonElement} btn */
  function update(id, btn) {
    const n = nodes.get(id);
    if (!n || !editable() || pressing.has(id)) return;
    // the list keeps the button its redraw finds, and the hold lets it go enabled: drawn once more, it is as the folder now allows
    return ctx.working(btn, async () => {
      pressing.add(id);
      /** @param {string} t @param {boolean} [err] */
      const tell = (t, err) => say(id, t, err);
      try {
        await relist(n);
        const f = await previewsFile(n, true);
        if (f === undefined) return tell(`The study's previews could not be read from ${remote.label}. Try again.`, true);
        if (f && !(await sd.ours(f.id))) return tell(`This folder's previews file, ${f.name}, was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page make and update it.`, true);
        const pv = f ? await ctx.folderPreviews(n, f) : null, all = states(n, pv), /** @type {{ entry: PreviewEntry, pages: PreviewPage[] }[]} */ kept = [], /** @type {(MadePreview & { name: string, sha256: string })[]} */ made = [];
        const todo = all.filter(unpreviewed), wanted = summaryWork(n, all);
        let named = /** @type {{ id: string, sha: string | null } | null} */ (null);
        if (todo.length) {
          for (const s of all) if (s.entry) kept.push({ entry: s.entry, pages: await /** @type {Previews} */ (pv).pages(s.entry) });
          for (const [k, s] of todo.entries()) {
            tell(`Making previews: ${k + 1} of ${todo.length}, ${s.f.name}…`);
            const saved = await ctx.savedImage(s.f.id), got = (saved && !isVsiAlone(new Uint8Array(saved.bytes)) ? saved : null) || (await remote.file(s.f.id, s.f.name));
            const im = inOrder(await openImage(got.bytes, /** @type {SetupStudy} */ (manifest).view || {}), await channelOrder());
            made.push({ name: s.f.name, sha256: await ctx.sha256(storedPart(got.bytes)), ...makePreview(im) });
          }
          tell(`Saving the previews to ${remote.label}…`);
          const blob = new Blob([await buildPreviews(kept, made)], { type: "image/tiff" });
          await calls.saving("store", `Saved ${n.name}'s previews to ${remote.label}.`, async () => {
            const saved = f ? await sd.replace(f.id, blob) : await sd.create(n.id, PREVIEWS, blob), fid = f ? f.id : saved.id, sha = saved?.sha256Checksum || null;
            named = { id: fid, sha };
            place.namePreviews(n.id, fid, sha);
          });
        }
        const tried = wanted.read.length || wanted.orphans.length ? await updateSummary(n, wanted, tell) : null, filed = tried || null;
        // what the settings file does not name yet is named in one ordinary write
        const held = await place.settings();
        if ((named && (held?.previewFiles?.[n.id] !== named.id || (named.sha && held?.previewShas?.[named.id] !== named.sha))) || (filed?.created && held?.summaryFiles?.[n.id] !== filed.id)) await setStudy({ reader, writer, root: /** @type {string} */ (place.root()), changes: {} });
        place.forgetPreviews();
        await relist(n);
        previews.set(n.id, await previewsOf(n, true));
        if (filed) summaries.set(n.id, filed.entries);
        list.forget();
        const parts = [];
        if (todo.length || !wanted.read.length) parts.push(`${made.length} preview${made.length === 1 ? "" : "s"} made, ${kept.length} kept`);
        if (wanted.read.length) parts.push(`${wanted.read.length} model${wanted.read.length === 1 ? "" : "s"} read`);
        pressing.delete(id);
        draw();
        if (tried !== false) tell(parts.join(", ") + ".");
      } catch (e) {
        if (/** @type {StoreError} */ (e).throttled) ctx.throttle();
        tell(/** @type {StoreError} */ (e).message || String(e), true);
      } finally { if (pressing.delete(id)) draw(); }
    })?.then(draw);
  }
  // the folder's model summary written from the entries that still count and those read now: {id, created, entries}, or false where
  // the file there is not the page's
  /**
   * @param {FolderNode} n
   * @param {SummaryWork} wanted
   * @param {(t: string, err?: boolean) => void} tell
   * @returns {Promise<{ id: string, created: boolean, entries: Record<string, SummaryEntry | undefined> } | false>}
   */
  async function updateSummary(n, wanted, tell) {
    const s = await place.settings({ fresh: true });
    let file = s?.summaryFiles?.[n.id] ? { id: s.summaryFiles[n.id] } : n.files.find((x) => x.name.toLowerCase() === SUMMARY.toLowerCase()) || null;
    if (file && !(await sd.ours(file.id))) { tell(`This folder's model summary, ${SUMMARY}, was not made by this page, so the page leaves it alone. Delete it in ${remote.label} to let the page make and update it.`, true); return false; }
    /** @type {Record<string, SummaryEntry | undefined>} */
    let entries = {};
    if (file) try { entries = entriesOf(JSON.parse(await reader.text(file.id))); } catch { entries = {}; }
    if (drawing === undefined) drawing = await studyDrawing(manifest);
    const measures = (/** @type {SetupStudy} */ (manifest).results?.measures || []).filter((m) => m?.key && m.title && (m.path || Array.isArray(m.count)));
    for (const id of wanted.orphans) delete entries[id];
    for (const [k, s2] of wanted.read.entries()) {
      tell(`Reading models: ${k + 1} of ${wanted.read.length}, ${s2.f.name}…`);
      const got = await remote.file(s2.model.id, modelName(s2.f.name));
      try { entries[s2.f.id] = await entryOf({ text: new TextDecoder().decode(got.bytes), modified: s2.model.modified, measures, draw: drawing }); }
      catch (e) { console.warn(`the model of ${s2.f.name} was not read:`, e); delete entries[s2.f.id]; }
    }
    const blob = new Blob([JSON.stringify({ format: SUMMARY_FORMAT, images: entries }, null, 1)], { type: "application/json" });
    return calls.saving("store", `Saved ${n.name}'s model summary to ${remote.label}.`, async () => {
      const saved = file ? await sd.replace(file.id, blob) : await sd.create(n.id, SUMMARY, blob), id = file ? file.id : saved.id;
      place.nameSummary(n.id, id);
      return { id, created: !s?.summaryFiles?.[n.id], entries };
    });
  }
  // ---------- entering and leaving ----------
  /** @param {boolean} open */
  function enter(open) {
    if (open === on()) return;
    if (open) root.dataset.mode = "data"; else { delete root.dataset.mode; folderChosen = null; opened = null; list.clear(); }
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
      epoch++; manifest = m; who = account.email(); nodes = new Map(); folderNames = new Map(); loaded = null; folderChosen = null; opened = null; drawing = undefined; order = null;
      previews = new Map(); early = new Map(); summaries = new Map(); says = new Map(); pressing = new Set(); imageSays = null; chip = "all";
      showFrozen();
      ctx.setup?.leave();
      if (on()) enter(false);
      asStarted();
      list.clear(); list.forget();
      if ($("#setup-aspect").dataset.aspect === "images") $('#setup-rail [data-aspect="images"]')?.setAttribute("aria-pressed", "true");
      roots = []; tagsDoc = { images: {}, folders: {} }; look = { group: null, hide: [], spacing: null }; marks = {};
      msg($("#data-msg"), ""); msg($("#data-index"), ""); $("#study-set").hidden = false; $("#study-set").setAttribute("data-waiting", "");
    },
    // the study's folders changed elsewhere on the page: they are listed again; known: the names already read, by id
    /** @param {ReadonlyMap<string, string> | null} [known] */
    foldersChanged(known) {
      if (!manifest) return;
      for (const [id, name] of known || []) folderNames.set(id, name);
      epoch++; nodes = new Map(); loaded = null; previews = new Map(); early = new Map(); folderChosen = null; opened = null;
      if (on()) return load();
    },
    // the listings the walk starts with, asked before it once allowed settles true, the walk then taking them as it goes
    // (req/setup/open-reads)
    /** @param {Promise<boolean>} allowed */
    async ahead(allowed) {
      const s = await place.settings({ summaries: true }).catch(() => null), top = place.root();
      if (!s || !top || offline() || !(await allowed.catch(() => false))) return;
      const limit = limiter(AT_ONCE);
      const first = [...new Set([...(s.folders || [s.data || top]), ...(s.index?.images || []).map((i) => i.folder).filter((f) => !!f)])].slice(0, MAX_FOLDERS);
      await Promise.all(first.map((id) => limit(() => remote.all(id, { pictures: true })).catch(() => null)));
    },
    // the selection's own writes (req/setup/batch)
    hideImages, requestModels,
    // a folder chosen in the rail, or none
    choose,
    get folder() { return folderChosen; },
    // the stage changed, by a promotion or a move back: what it opens and closes of the data shows at once
    stageChanged() { showFrozen(); draw(); },
    // whoever is signed in may have changed: the study's roles again, if so
    signedIn() { if (manifest && account.email() !== who) this.mount(manifest); },
    // Study Setup's page opened for someone the store lets write the root, or not
    /** @param {boolean} on */
    open(on) { $("#data-col").hidden = !on; enter(on); },
    get on() { return on(); },
  };
}
