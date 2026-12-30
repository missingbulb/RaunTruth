// What the study keeps of the image open from its store, in the Image box under the image picked (req/shell/data/annotations):
// its tags (req/shell/data/tags), kept in the study's index file, and its damaged areas (req/shell/data/damaged) and area of
// interest (req/shell/data/area-of-interest), kept in the image's areas file beside it (req/shell/data/areas-file), each kind it
// has counted and shown or hidden on the image by whoever views it. While the stage lets the study's data change, the study's
// owner also adds and removes the image's own tags, and whoever the study lets mark its areas marks and clears them, these on
// the image itself, never on its preview; every removal is asked first.
// shell: $, st, page, remote, place, account, owner() (the store lets the signed-in user write the study's root), tagger() (the
// store lets them save to every data folder), areasBy() (who the study's setting says marks the areas), editable()
// (the stage lets the study's data change), offline() (the page cannot reach the store), keep(id, areas) (the outlines of the
// image's areas as last read or written, kept on this device), mask (the summary's mask, which draws the areas), calls, work,
// status, log, ask(text) (whether the user agrees).
"use strict";
import { writeImage } from "../../storage/study_root.js";
import { readAreas, saveAreas, outlinesOf, withArea, without } from "../../storage/image_areas.js";
import { reapply } from "../../formats/save_policy.js";
import { repeated } from "../../formats/image_names.js";
import { parseTag, addTag, effective } from "../../formats/tags.js";
import { put, redraw } from "../../base/redrawn.js";
import { addTips } from "../../base/tips.js";
/** @import { ImageRecord, IndexImage, StudySettings, studyPlace } from "../../storage/study_root.js" */
/** @import { AreasChange, AreasDoc } from "../../storage/image_areas.js" */
/** @import { Account } from "../../shell/account.js" */
/** @import { NetworkCalls } from "../../shell/network_calls.js" */
/** @import { Query } from "../../shell/page.js" */
/** @import { work as Work } from "../../base/pending.js" */
/** @import { PageState, RemoteStore } from "../study_contract.js" */

/** @typedef {"damaged" | "interest"} AreaKind */
/** @typedef {[x: number, y: number][]} Area */
/** @typedef {Record<AreaKind, Area[]>} ImageAreas */
// where the image open is: its folder in the store (null where not known), name and SHA-256, the file names of its folder, and
// the outlines of its areas this device kept, or null
/** @typedef {{ folder: string | null, name: string, sha: string | null, names: string[], kept: ImageAreas | null }} ImagePlace */
// what the Image box needs of the shell
/**
 * @typedef {{
 *   $: Query,
 *   st: { source: { kind: string, id?: string } | null },
 *   page: Pick<PageState, "get" | "set" | "watch">,
 *   remote: Pick<RemoteStore, "writer" | "owns" | "short">,
 *   place: Pick<ReturnType<typeof studyPlace>, "reader" | "root" | "settings" | "forgetIndex">,
 *   account: Account,
 *   owner: () => boolean,
 *   tagger: () => boolean,
 *   areasBy: () => "owner" | "taggers",
 *   editable: () => boolean,
 *   offline: () => boolean,
 *   keep: (id: string, areas: ImageAreas) => void,
 *   mask: { show(kind: AreaKind, on: boolean): void, areas(areas: Partial<ImageAreas>): void, lassoFor(done: (points: Area) => void, hint: string): void },
 *   calls: Pick<NetworkCalls, "saving">,
 *   work: Pick<typeof Work, "counting">,
 *   status: (text: string, err?: boolean, more?: import("../../shell/status_line.js").More) => void,
 *   log: { add(code: string, value?: string | number): void },
 *   ask?: (text: string) => boolean,
 * }} StudyDataShell
 */
/**
 * one change of the image's record
 * @typedef {{ id: string, line: string, said?: string, show: () => void, undo: () => void, saved: (now: StudySettings) => void,
 *   change: (record: ImageRecord) => ImageRecord, entry: (entry: IndexImage, was: ImageRecord, now: ImageRecord) => IndexImage }} RecordChange
 */
/** @type {() => ImageAreas} */
const none = () => ({ damaged: [], interest: [] });
// the outlines of a document's areas, as the page draws and counts them
/** @type {(doc: AreasDoc) => ImageAreas} */
const outlines = (doc) => /** @type {ImageAreas} */ (outlinesOf(doc));

/** @type {AreaKind[]} */
const KINDS = ["damaged", "interest"];
/** @type {Record<AreaKind, string>} */
const SAVED = { damaged: "Saved the damaged area to the study.", interest: "Saved the area of interest to the study." };
/** @type {Record<AreaKind, string>} */
const MARKED = { damaged: "Damaged area marked.", interest: "Area of interest marked." };
/** @type {Record<AreaKind, string>} */
const REMOVED = { damaged: "Removed the damaged areas from the study.", interest: "Removed the area of interest from the study." };
/** @type {Record<AreaKind, string>} */
const ASK = { damaged: "Remove the damaged areas of this image?", interest: "Remove the area of interest of this image?" };
/** @type {Record<AreaKind, string>} */
const LASSO = { damaged: "Drag around the damaged area", interest: "Drag around the area of interest" };
/** @type {Record<AreaKind, string>} */
const NAMED = { damaged: "damaged areas", interest: "area of interest" };
// what each kind's eye says it does: it only hides the areas from view, never from what is counted
/** @type {Record<AreaKind, string>} */
const HIDE = { damaged: "Hide the damaged areas on the image; the summary and analysis still leave them out",
  interest: "Hide the area of interest on the image; the summary still counts inside it" };
/** @type {Record<AreaKind, string>} */
const CLEAR = { damaged: "Remove the damaged areas", interest: "Remove the area of interest" };
// what Add Area says where the image's name is another's in its folder, so that it can have no areas file of its own
/** @param {string} short */
const REPEATED = (short) => `Another image in this folder has this name. Rename one in ${short} so each can have its own areas.`;

/** @param {StudyDataShell} shell */
export function imageStudyData({ $, st, page, remote, place, account, owner, tagger, areasBy, editable, offline, keep, mask, calls, work, status, log, ask = (t) => confirm(t) }) {
  // the image the study's data is of, by its store id, and where it is; its areas as last read or written; its own tags as the
  // study file holds them, null until read (and for one who may not change them)
  let /** @type {string | null} */ of = null, /** @type {ImagePlace | null} */ at = null, /** @type {ImageAreas} */ areas = none(), /** @type {string[] | null} */ own = null;
  // the read of the open image's areas, settled once it has ended, whether or not it found them
  let /** @type {Promise<void>} */ reading = Promise.resolve();
  // per image, the last of its area saves asked for: each waits for the one before
  /** @type {Map<string, Promise<void>>} */
  const saving = new Map();
  // whether each kind's areas show on the image
  const shown = { damaged: true, interest: true };
  const sd = remote.writer(account);
  const stored = () => !!st.source?.id && remote.owns(st.source) && !!page.get("image") && st.source.id === of;
  const open = () => stored() && /** @type {{ kind: string }} */ (st.source).kind !== "preview";
  // who may change the image's tags: the study's owner; and its areas: also its taggers, where the study's setting says they mark them
  const may = () => stored() && owner() && editable();
  const mayMark = () => stored() && editable() && (owner() || (areasBy() === "taggers" && tagger()));
  // the image shares its name with another in its folder, so that it has no areas file
  const shared = () => !!at && repeated(at.names).includes(at.name);
  // what Mark says once the image itself is open, as the page has it
  const HELP = Object.fromEntries(KINDS.map((k) => [k, $(`#areas-${k}-mark`).dataset.help]));

  // the image's tags in the study: all of them under the image picked, read only; for its owner, in their field instead, its own
  // with a way to remove each, those its folders give it dimmed, and a field to add one
  function drawTags() {
    const opening = page.get("opening"), im = page.get("image"), tagged = page.get("tags");
    const tags = !opening && im && tagged && tagged.of === st.source?.id ? tagged.tags : [];
    const edits = may() && own != null;
    /** @param {string} t */
    const chip = (t) => Object.assign(document.createElement("span"), { className: "tag-chip", textContent: t });
    redraw($("#file-tags"), ...tags.map(chip));
    // the owner's tags show in their field alone
    put($("#file-tags"), { hidden: !tags.length || edits });
    redraw($("#areas-tags"), ...(edits ? tags : []).map((t) => {
      const c = chip(t);
      if (!/** @type {string[]} */ (own).includes(t)) { c.classList.add("inherited"); return c; }
      const x = Object.assign(document.createElement("button"), { type: "button", className: "untag", textContent: "×" });
      x.dataset.help = `Remove the tag ${t}`; x.setAttribute("aria-label", `Remove the tag ${t}`); x.dataset.needsNetwork = "";
      x.onclick = () => untag(t);
      c.append(x);
      return c;
    }));
    put($("#file-tags-add-row"), { hidden: !edits });
  }
  // the image's areas: for one who may change them, a row per kind with its eye, Add Area and bin; for anyone else, a row per kind
  // the image has, with its eye alone, and nothing for an image with none
  function drawAreas() {
    const ours = mayMark(), orig = open();
    let rows = 0;
    for (const k of KINDS) {
      const n = stored() ? areas[k].length : 0, row = /** @type {HTMLElement} */ ($(`#areas-${k}-show`).closest(".areas-row"));
      put(row, { hidden: !ours && !n }); if (!row.hidden) rows++;
      put($(`#areas-${k}-count`), { textContent: `(${n})` });
      const eye = /** @type {HTMLInputElement} */ ($(`#areas-${k}-show`)), says = shown[k] ? HIDE[k] : HIDE[k].replace(/^Hide/, "Show");
      put(eye, { disabled: !n, checked: shown[k], attrs: { "data-help": says, "aria-label": says } });
      const mark = /** @type {HTMLButtonElement} */ ($(`#areas-${k}-mark`));
      const help = !orig ? "Load Original first: areas are marked on the image itself, not its preview" : shared() ? REPEATED(remote.short) : HELP[k] ?? null;
      put(mark, { hidden: !ours, disabled: !orig || shared(), attrs: { "data-help": help } });
      const clear = $(`#areas-${k}-clear`);
      put(clear, { hidden: !ours || !n, attrs: { "data-help": CLEAR[k], "aria-label": CLEAR[k] } });
    }
    put($("#areas"), { hidden: !rows && !(may() && own != null) });
    put($("#areas-hint"), { hidden: !ours || orig });
  }
  function draw() { drawTags(); drawAreas(); }
  page.watch(["image", "opening", "tags"], draw);
  for (const k of KINDS) $(`#areas-${k}-show`).onchange = (e) => {
    shown[k] = /** @type {HTMLInputElement} */ (e.target).checked; mask.show(k, shown[k]); drawAreas(); log.add(shown[k] ? "areas.show" : "areas.hide", k);
  };

  // one change of the image's tags written to the study file and its index: change(record) as it is to be, entry(entry, was,
  // now) its index entry; shown at once, put back where the write fails, and as the
  // file then holds it once it is in
  const save = work.counting("the image's study data saved", async (/** @type {RecordChange} */ { id, change, entry, show, undo, saved, line, said }) => {
    show();
    try {
      // a refusal fails the save, as said below and on the status bar
      // kept away: missing: a save makes the study's settings file anew where it is gone
      const now = await calls.saving("store", line, () => writeImage({ onEdited: reapply("the one tag put on or taken off"), reader: place.reader, writer: sd, root: /** @type {string} */ (place.root()), id, own: change, entry }).settle("images.save", {
        ok: ({ value }) => value,
        missing: ({ error }) => { throw error; },
        denied: ({ error }) => { throw error; },
        changed: ({ error }) => { throw error; },
        unknown: ({ error }) => { throw error; },
      }));
      place.forgetIndex();
      if (of === id) saved(now);
    } catch (e) {
      // why is on the status line already
      if (of === id) undo();
      return console.info("the image's study data was not saved:", e);
    }
    if (said) status(said);
  });

  // ---------- the areas ----------
  /** @param {ImageAreas} next */
  function setAreas(next) { areas = next; if (open()) mask.areas(next); drawAreas(); }
  // the image's areas as its areas file holds them now, or, where it cannot be read (offline, or the read failed), as this
  // device kept them
  const readStored = work.counting("the image's areas read", async (/** @type {string} */ id, /** @type {ImagePlace} */ where) => {
    if (!where.folder || offline()) return;
    try {
      const got = outlines((await readAreas({ reader: place.reader, folder: where.folder, image: { name: where.name, sha256: where.sha }, names: where.names })).doc);
      if (of !== id) return;
      keep(id, got);
      if (JSON.stringify(got) !== JSON.stringify(areas)) setAreas(got);
    } catch (e) { console.warn("the image's areas were not read:", e); }
  });
  // one change of the image's areas, written to its areas file as it is now: shown at once, put back where the write fails, and
  // shown as written once it is in; each save of an image waits for the one before
  /**
   * @param {string} id
   * @param {ImageAreas} next what the page shows until the save is in
   * @param {AreasChange} change
   * @param {string} line
   * @param {string} [said]
   */
  function writeAreas(id, next, change, line, said) {
    const was = areas, where = /** @type {ImagePlace} */ (at);
    setAreas(next);
    const run = work.counting("the image's areas saved", async () => {
      try {
        // a refusal fails the save, as said below and on the status bar
        const r = await calls.saving("store", line, () => saveAreas({ onEdited: reapply("the one area marked, or those the person saw taken off"), reader: place.reader, writer: sd, folder: /** @type {string} */ (where.folder),
          image: { name: where.name, sha256: where.sha }, names: where.names, change }).settle("areas.save", {
          ok: ({ value }) => value,
          missing: ({ error }) => { throw error; },
          denied: ({ error }) => { throw error; },
          changed: ({ error }) => { throw error; },
          unknown: ({ error }) => { throw error; },
        }));
        if ("refused" in r) {
          if (of === id) setAreas(was);
          return status("Not saved: another image has the same name", true, { full: REPEATED(remote.short) });
        }
        const now = outlines(r.doc);
        keep(id, now);
        if (of === id) setAreas(now);
      } catch (e) {
        // why is on the status line already
        if (of === id) setAreas(was);
        return console.info("the image's areas were not saved:", e);
      }
      if (said) status(said);
    });
    const after = (saving.get(id) ?? Promise.resolve()).then(run);
    saving.set(id, after);
    after.then(() => { if (saving.get(id) === after) saving.delete(id); });
  }
  /** @param {AreaKind} k */
  function markArea(k) {
    const id = /** @type {string} */ (of);
    if (!open() || !mayMark() || shared()) return;
    mask.lassoFor((pts) => {
      if (of !== id) return;
      log.add("areas.mark", k);
      writeAreas(id, { ...areas, [k]: [...areas[k], pts] }, withArea(k, pts, account.email() ?? "", new Date().toISOString()), SAVED[k], MARKED[k]);
    }, LASSO[k]);
  }
  /** @param {AreaKind} k */
  function clearAreas(k) {
    if (!mayMark() || !areas[k].length || !ask(ASK[k])) return;
    log.add("areas.remove", k);
    writeAreas(/** @type {string} */ (of), { ...areas, [k]: [] }, without(k, areas[k]), REMOVED[k]);
  }
  for (const k of KINDS) {
    $(`#areas-${k}-mark`).onclick = () => markArea(k);
    $(`#areas-${k}-clear`).onclick = () => clearAreas(k);
  }

  // ---------- the tags ----------
  // the image's tags in the study once its own are next: those its folders give it kept, its own over them
  /** @type {(tags: readonly string[], was: readonly string[], now: string[]) => string[]} */
  const retag = (tags, was, now) => effective(now, [tags.filter((t) => !was.includes(t))]);
  // edit: the one tag put on or taken off, made of the tags shown and again of those the save finds, which another device may have changed
  /**
   * @param {(tags: string[]) => string[]} edit
   * @param {string} line
   */
  function writeTags(edit, line) {
    const id = /** @type {string} */ (of), was = /** @type {string[]} */ (own), next = edit(was), shown = page.get("tags"), before = shown?.of === id ? shown.tags : [];
    save({ id, line,
      show: () => { own = next; page.set({ tags: { of: id, tags: retag(before, was, next) } }); },
      undo: () => { own = was; page.set({ tags: { of: id, tags: before } }); },
      saved: (now) => {
        // a later change shows already
        if (own !== next) return;
        own = now.tags.images[id]?.tags ?? [];
        page.set({ tags: { of: id, tags: now.index?.images.find((i) => i.id === id)?.tags ?? retag(before, was, own) } });
      },
      change: (r) => ({ ...r, tags: edit(r.tags || []) }),
      entry: (e, w, now) => ({ ...e, tags: retag(e.tags || [], w.tags || [], now.tags || []) }) });
  }
  function tag() {
    if (!may() || own == null) return;
    const got = parseTag(/** @type {HTMLInputElement} */ ($("#file-tags-add")).value);
    if (got.error) return status(got.error, true);
    /** @type {HTMLInputElement} */ ($("#file-tags-add")).value = "";
    log.add("tag.add");
    writeTags((tags) => addTag(tags, /** @type {string} */ (got.tag)), `Saved the tag ${got.tag} to the study.`);
  }
  /** @param {string} t */
  function untag(t) {
    if (!may() || !own?.includes(t) || !ask(`Remove the tag ${t} from this image?`)) return;
    log.add("tag.remove");
    writeTags((tags) => tags.filter((x) => x !== t), "Removed the tag from the study.");
  }
  $("#file-tags-go").onclick = tag;
  // the tag field reads as one input: a click on it anywhere but a chip's × goes to its text
  $("#file-tags-add-row").onclick = (e) => { if (!/** @type {HTMLElement} */ (e.target).closest("button")) $("#file-tags-add").focus(); };
  $("#file-tags-add").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); tag(); } };

  // the image's own tags, read from the study file for one who may change them
  const readOwn = work.counting("the image's own tags read", async (/** @type {string} */ id) => {
    if (!owner()) return;
    const s = await place.settings().catch(() => null);
    if (of !== id || !s) return;
    own = s.tags.images[id]?.tags || []; drawTags();
  });

  return {
    // the image open, and where it is (null for one the study's store does not hold): its areas as this device kept them shown
    // at once, then read from its areas file; returns the read, settled once it has ended
    /**
     * @param {string} id
     * @param {ImagePlace | null} where
     */
    of(id, where) {
      const again = id === of;
      of = id; at = where;
      // a new image opens with both kinds shown, whatever was hidden on the one before
      if (!again) { own = null; for (const k of KINDS) { shown[k] = true; mask.show(k, true); } }
      setAreas(where?.kept ?? none());
      draw();
      if (own == null) readOwn(id);
      reading = where ? readStored(id, where) : Promise.resolve();
      return reading;
    },
    // settled once the open image's areas are read, or could not be
    ready: () => reading,
    // whoever is signed in, or the stage, changed
    draw() { if (of && own == null) readOwn(of); draw(); },
    left() { of = null; at = null; own = null; areas = none(); reading = Promise.resolve(); draw(); },
  };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 19, for: "taggers", title: "Torn or out of focus?", text: "Where the study lets you, mark a torn or blurred part with the + beside Damaged areas in the Image box: no algorithm reads it, and everyone sees it marked.", needs: ["store"], demo: "damaged" },
]);
