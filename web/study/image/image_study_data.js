// What the study keeps of the image open from its store, in the Image box under the image picked (req/shell/data/annotations):
// its tags (req/shell/data/tags), its damaged areas (req/shell/data/damaged) and area of interest
// (req/shell/data/area-of-interest), each kind it has counted and shown or hidden on the image by whoever views it. The study's
// owner, while the stage lets the study's data change, also adds and removes the image's own tags and marks and clears its
// areas, these on the image itself, never on its preview; every removal is asked first.
// shell: $, st, page, remote, place, account, owner() (the store lets the signed-in user write the study's root), editable()
// (the stage lets the study's data change), mask (the summary's mask, which draws the areas), calls, work, status, log, ask(text)
// (whether the user agrees).
"use strict";
import { writeImage } from "../../storage/study_root.js";
import { parseTag, addTag, effective } from "../../formats/tags.js";
import { put, redraw } from "../../base/redrawn.js";
/** @import { Area, ImageRecord, IndexImage, studyPlace } from "../../storage/study_root.js" */
/** @import { NetworkCalls } from "../../shell/network_calls.js" */
/** @import { Query } from "../../shell/page.js" */
/** @import { work as Work } from "../../base/pending.js" */
/** @import { PageState, RemoteStore } from "../study_contract.js" */

/** @typedef {"damaged" | "interest"} AreaKind */
/** @typedef {Record<AreaKind, Area[]>} ImageAreas */
// what the Image box needs of the shell
/**
 * @typedef {{
 *   $: Query,
 *   st: { source: { kind: string, id?: string } | null },
 *   page: Pick<PageState, "get" | "set" | "watch">,
 *   remote: Pick<RemoteStore, "writer" | "owns">,
 *   place: Pick<ReturnType<typeof studyPlace>, "reader" | "root" | "settings" | "forgetIndex">,
 *   account: Parameters<RemoteStore["writer"]>[0],
 *   owner: () => boolean,
 *   editable: () => boolean,
 *   mask: { show(kind: AreaKind, on: boolean): void, areas(areas: Partial<ImageAreas>): void, lassoFor(done: (points: Area) => void, hint: string): void },
 *   calls: Pick<NetworkCalls, "saving">,
 *   work: Pick<typeof Work, "counting">,
 *   status: (text: string, err?: boolean) => void,
 *   log: { add(line: string): void },
 *   ask?: (text: string) => boolean,
 * }} StudyDataShell
 */
/**
 * one change of the image's record
 * @typedef {{ id: string, line: string, said?: string, show: () => void, undo: () => void,
 *   change: (record: ImageRecord) => ImageRecord, entry: (entry: IndexImage, was: ImageRecord, now: ImageRecord) => IndexImage }} RecordChange
 */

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

/** @param {StudyDataShell} shell */
export function imageStudyData({ $, st, page, remote, place, account, owner, editable, mask, calls, work, status, log, ask = (t) => confirm(t) }) {
  // the image the study's data is of, by its store id; its areas as the study index gave them; its own tags as the study file
  // holds them, null until read (and for one who may not change them)
  let /** @type {string | null} */ of = null, /** @type {ImageAreas} */ areas = { damaged: [], interest: [] }, /** @type {string[] | null} */ own = null;
  // whether each kind's areas show on the image
  const shown = { damaged: true, interest: true };
  const sd = remote.writer(account);
  const stored = () => !!st.source?.id && remote.owns(st.source) && !!page.get("image") && st.source.id === of;
  const open = () => stored() && /** @type {{ kind: string }} */ (st.source).kind !== "preview";
  const may = () => stored() && owner() && editable();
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
    const ours = may(), orig = open();
    let rows = 0;
    for (const k of KINDS) {
      const n = stored() ? areas[k].length : 0, row = /** @type {HTMLElement} */ ($(`#areas-${k}-show`).closest(".areas-row"));
      put(row, { hidden: !ours && !n }); if (!row.hidden) rows++;
      put($(`#areas-${k}-count`), { textContent: `(${n})` });
      const eye = /** @type {HTMLInputElement} */ ($(`#areas-${k}-show`)), says = shown[k] ? HIDE[k] : HIDE[k].replace(/^Hide/, "Show");
      put(eye, { disabled: !n, checked: shown[k], attrs: { "data-help": says, "aria-label": says } });
      const mark = /** @type {HTMLButtonElement} */ ($(`#areas-${k}-mark`));
      put(mark, { hidden: !ours, disabled: !orig, attrs: { "data-help": orig ? HELP[k] ?? null : "Load Original first: areas are marked on the image itself, not its preview" } });
      const clear = $(`#areas-${k}-clear`);
      put(clear, { hidden: !ours || !n, attrs: { "data-help": CLEAR[k], "aria-label": CLEAR[k] } });
    }
    put($("#areas"), { hidden: !rows && !(ours && own != null) });
    put($("#areas-hint"), { hidden: !ours || orig });
  }
  function draw() { drawTags(); drawAreas(); }
  page.watch(["image", "opening", "tags"], draw);
  for (const k of KINDS) $(`#areas-${k}-show`).onchange = (e) => {
    shown[k] = /** @type {HTMLInputElement} */ (e.target).checked; mask.show(k, shown[k]); drawAreas(); log.add(`${shown[k] ? "Showed" : "Hid"} the ${NAMED[k]}`);
  };

  // one change of the image's record written to the study file and its index: change(record) as it is to be, entry(entry, was,
  // now) its index entry; shown at once, put back where the write fails
  const save = work.counting("the image's study data saved", async (/** @type {RecordChange} */ { id, change, entry, show, undo, line, said }) => {
    show();
    try {
      // a refusal fails the save, as said below and on the status bar
      // kept away: missing: a save makes the study's settings file anew where it is gone
      await calls.saving("store", line, () => writeImage({ reader: place.reader, writer: sd, root: /** @type {string} */ (place.root()), id, own: change, entry }).settle("images.save", {
        ok: () => {},
        missing: ({ error }) => { throw error; },
        denied: ({ error }) => { throw error; },
        changed: ({ error }) => { throw error; },
        unknown: ({ error }) => { throw error; },
      }));
      place.forgetIndex();
    } catch (e) {
      if (of === id) undo();
      return status(/** @type {Error} */ (e).message || String(e), true);
    }
    if (said) status(said);
  });

  // ---------- the areas ----------
  /** @param {ImageAreas} next */
  function setAreas(next) { areas = next; if (open()) mask.areas(next); drawAreas(); }
  /**
   * @param {string} id
   * @param {ImageAreas} next
   * @param {string} line
   * @param {string} [said]
   */
  function writeAreas(id, next, line, said) {
    const was = areas;
    save({ id, line, said, show: () => setAreas(next), undo: () => setAreas(was),
      change: (r) => ({ ...r, damaged: next.damaged, interest: next.interest }),
      entry: (e, _, now) => { for (const k of KINDS) if (now[k]) e[k] = now[k]; else delete e[k]; return e; } });
  }
  /** @param {AreaKind} k */
  function markArea(k) {
    const id = /** @type {string} */ (of);
    if (!open() || !may()) return;
    mask.lassoFor((pts) => {
      if (of !== id) return;
      log.add(MARKED[k]);
      writeAreas(id, { ...areas, [k]: [...areas[k], pts] }, SAVED[k], MARKED[k]);
    }, LASSO[k]);
  }
  /** @param {AreaKind} k */
  function clearAreas(k) {
    if (!may() || !areas[k].length || !ask(ASK[k])) return;
    log.add(REMOVED[k]);
    writeAreas(/** @type {string} */ (of), { ...areas, [k]: [] }, REMOVED[k]);
  }
  for (const k of KINDS) {
    $(`#areas-${k}-mark`).onclick = () => markArea(k);
    $(`#areas-${k}-clear`).onclick = () => clearAreas(k);
  }

  // ---------- the tags ----------
  // the image's tags in the study once its own are next: those its folders give it kept, its own over them
  /** @type {(tags: readonly string[], was: readonly string[], now: string[]) => string[]} */
  const retag = (tags, was, now) => effective(now, [tags.filter((t) => !was.includes(t))]);
  /**
   * @param {string[]} next
   * @param {string} line
   */
  function writeTags(next, line) {
    const id = /** @type {string} */ (of), was = /** @type {string[]} */ (own), shown = page.get("tags"), before = shown?.of === id ? shown.tags : [];
    save({ id, line,
      show: () => { own = next; page.set({ tags: { of: id, tags: retag(before, was, next) } }); },
      undo: () => { own = was; page.set({ tags: { of: id, tags: before } }); },
      change: (r) => ({ ...r, tags: next }),
      entry: (e, w, now) => ({ ...e, tags: retag(e.tags || [], w.tags || [], now.tags || []) }) });
  }
  function tag() {
    if (!may() || own == null) return;
    const got = parseTag(/** @type {HTMLInputElement} */ ($("#file-tags-add")).value);
    if (got.error) return status(got.error, true);
    /** @type {HTMLInputElement} */ ($("#file-tags-add")).value = "";
    log.add(`Tagged the image ${got.tag}`);
    writeTags(addTag(own, /** @type {string} */ (got.tag)), `Saved the tag ${got.tag} to the study.`);
  }
  /** @param {string} t */
  function untag(t) {
    if (!may() || !own?.includes(t) || !ask(`Remove the tag ${t} from this image?`)) return;
    log.add(`Removed the tag ${t} from the image`);
    writeTags(own.filter((x) => x !== t), "Removed the tag from the study.");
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
    // the image open's study data, as the study index gives it ({tags, damaged, interest}): none for an image it does not hold
    /**
     * @param {string} id
     * @param {Partial<ImageAreas>} [entry]
     */
    of(id, { damaged = [], interest = [] } = {}) {
      const again = id === of;
      of = id; areas = { damaged, interest };
      // a new image opens with both kinds shown, whatever was hidden on the one before
      if (!again) { own = null; for (const k of KINDS) { shown[k] = true; mask.show(k, true); } }
      draw();
      if (own == null) readOwn(id);
    },
    // whoever is signed in, or the stage, changed
    draw() { if (of && own == null) readOwn(of); draw(); },
    left() { of = null; own = null; areas = { damaged: [], interest: [] }; draw(); },
  };
}
