// What the study keeps of the image open from its store, in the Image box (req/shell/data/annotations): its tags
// (req/shell/data/tags), shown to all, and its Owner's Annotations, the study owner's damaged areas (req/shell/data/damaged) and area
// of interest (req/shell/data/area-of-interest), there only for the study's owner while the stage lets the study's data change:
// each kind counted, shown or hidden on the image, marked on the image itself, never on its preview, and cleared; and the image's
// own tags added and removed; every removal is asked first.
// shell: $, st, page, remote, place, account, owner() (the store lets the signed-in user write the study's root), editable()
// (the stage lets the study's data change), mask (the summary's mask, which draws the areas), calls, work, status, log, ask(text)
// (whether the user agrees).
"use strict";
import { writeImage } from "../shared/study_root.js";
import { parseTag, addTag, effective } from "../shared/tags.js";

const KINDS = ["damaged", "interest"];
const SAVED = { damaged: "Saved the damaged area to the study.", interest: "Saved the area of interest to the study." };
const MARKED = { damaged: "Damaged area marked.", interest: "Area of interest marked." };
const REMOVED = { damaged: "Removed the damaged areas from the study.", interest: "Removed the area of interest from the study." };
const ASK = { damaged: "Remove the damaged areas of this image?", interest: "Remove the area of interest of this image?" };
const LASSO = { damaged: "Drag around the damaged area", interest: "Drag around the area of interest" };
const ONE = { damaged: "damaged area", interest: "area" };
const NAMED = { damaged: "damaged areas", interest: "area of interest" };
// what each kind's eye says it does: it only hides the areas from view, never from what is counted
const HIDE = { damaged: "Hide the damaged areas on the image; the summary and analysis still leave them out",
  interest: "Hide the area of interest on the image; the summary still counts inside it" };
const CLEAR = { damaged: "Remove the damaged areas", interest: "Remove the area of interest" };
const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_SHUT = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 5.6A10.4 10.4 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17.6 17.6 0 0 1-3.2 3.9M6.6 6.7C3.7 8.5 2 12 2 12s3.6 6.5 10 6.5c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

export function imageStudyData({ $, st, page, remote, place, account, owner, editable, mask, calls, work, status, log, ask = (t) => confirm(t) }) {
  // the image the study's data is of, by its store id; its areas as the study index gave them; its own tags as the study file
  // holds them, null until read (and for one who may not change them)
  let of = null, areas = { damaged: [], interest: [] }, own = null;
  // whether each kind's areas show on the image
  const shown = { damaged: true, interest: true };
  const sd = remote.writer(account);
  const stored = () => !!st.source?.id && remote.owns(st.source) && !!page.get("image") && st.source.id === of;
  const open = () => stored() && st.source.kind !== "preview";
  const may = () => stored() && owner() && editable();
  // what Mark says once the image itself is open, as the page has it
  const HELP = Object.fromEntries(KINDS.map((k) => [k, $(`#areas-${k}-mark`).dataset.help]));

  // the image's tags in the study: all of them under its name, read only; for its owner, again in Owner's Annotations, its own
  // with a way to remove each, those its folders give it dimmed, and a field to add one
  function drawTags() {
    const opening = page.get("opening"), im = page.get("image"), tagged = page.get("tags");
    const tags = !opening && im && tagged && tagged.of === st.source?.id ? tagged.tags : [];
    const edits = may() && own != null;
    const chip = (t) => Object.assign(document.createElement("span"), { className: "tag-chip", textContent: t });
    $("#file-tags").replaceChildren(...tags.map(chip));
    $("#file-tags").hidden = !tags.length;
    $("#areas-tags").replaceChildren(...(edits ? tags : []).map((t) => {
      const c = chip(t);
      if (!own.includes(t)) { c.classList.add("inherited"); return c; }
      const x = Object.assign(document.createElement("button"), { type: "button", className: "untag", textContent: "×" });
      x.dataset.help = `Remove the tag ${t}`; x.setAttribute("aria-label", `Remove the tag ${t}`); x.dataset.needsNetwork = "";
      x.onclick = () => untag(t);
      c.append(x);
      return c;
    }));
    $("#file-tags-add-row").hidden = !edits;
  }
  // Owner's Annotations, there only for one who may change them
  function drawAreas() {
    $("#areas").hidden = !may();
    if (!may()) return;
    const orig = open();
    for (const k of KINDS) {
      const n = areas[k].length;
      $(`#areas-${k}-count`).textContent = !n ? "none" : n === 1 ? `1 ${ONE[k]}` : `${n} ${ONE[k]}s`;
      const eye = $(`#areas-${k}-show`), says = shown[k] ? HIDE[k] : HIDE[k].replace(/^Hide/, "Show");
      eye.disabled = !n; eye.dataset.shown = String(shown[k]); eye.innerHTML = shown[k] ? EYE : EYE_SHUT;
      eye.dataset.help = says; eye.setAttribute("aria-label", says);
      const mark = $(`#areas-${k}-mark`);
      mark.disabled = !orig;
      mark.dataset.help = orig ? HELP[k] : "Load Original first: areas are marked on the image itself, not its preview";
      const clear = $(`#areas-${k}-clear`);
      clear.hidden = !n; clear.dataset.help = CLEAR[k]; clear.setAttribute("aria-label", CLEAR[k]);
    }
    $("#areas-hint").hidden = orig;
  }
  function draw() { drawTags(); drawAreas(); }
  page.watch("image", draw); page.watch("opening", draw); page.watch("tags", draw);
  function show(k, on) { shown[k] = on; mask.show(k, on); drawAreas(); }
  for (const k of KINDS) $(`#areas-${k}-show`).onclick = () => { show(k, !shown[k]); log.add(`${shown[k] ? "Showed" : "Hid"} the ${NAMED[k]}`); };

  // one change of the image's record written to the study file and its index: change(record) as it is to be, entry(entry, was,
  // now) its index entry; shown at once, put back where the write fails
  const save = work.counting("the image's study data saved", async ({ id, change, entry, show, undo, line, said }) => {
    show();
    try {
      await calls.saving("store", line, () => writeImage({ reader: place.reader, writer: sd, root: place.root(), id, own: change, entry }));
      place.forgetIndex();
    } catch (e) {
      if (of === id) undo();
      return status(e.message || String(e), true);
    }
    if (said) status(said);
  });

  // ---------- the areas ----------
  function setAreas(next) { areas = next; if (open()) mask.areas(next); drawAreas(); }
  function writeAreas(id, next, line, said) {
    const was = areas;
    save({ id, line, said, show: () => setAreas(next), undo: () => setAreas(was),
      change: (r) => ({ ...r, damaged: next.damaged, interest: next.interest }),
      entry: (e, _, now) => { for (const k of KINDS) if (now[k]) e[k] = now[k]; else delete e[k]; return e; } });
  }
  function markArea(k) {
    const id = of;
    if (!open() || !may()) return;
    mask.lassoFor((pts) => {
      if (of !== id) return;
      log.add(MARKED[k]);
      writeAreas(id, { ...areas, [k]: [...areas[k], pts] }, SAVED[k], MARKED[k]);
    }, LASSO[k]);
  }
  function clearAreas(k) {
    if (!may() || !areas[k].length || !ask(ASK[k])) return;
    log.add(REMOVED[k]);
    writeAreas(of, { ...areas, [k]: [] }, REMOVED[k]);
  }
  for (const k of KINDS) {
    $(`#areas-${k}-mark`).onclick = () => markArea(k);
    $(`#areas-${k}-clear`).onclick = () => clearAreas(k);
  }

  // ---------- the tags ----------
  // the image's tags in the study once its own are next: those its folders give it kept, its own over them
  const retag = (tags, was, now) => effective(now, [tags.filter((t) => !was.includes(t))]);
  function writeTags(next, line) {
    const id = of, was = own, shown = page.get("tags"), before = shown?.of === id ? shown.tags : [];
    save({ id, line,
      show: () => { own = next; page.set({ tags: { of: id, tags: retag(before, was, next) } }); },
      undo: () => { own = was; page.set({ tags: { of: id, tags: before } }); },
      change: (r) => ({ ...r, tags: next }),
      entry: (e, w, now) => ({ ...e, tags: retag(e.tags || [], w.tags || [], now.tags || []) }) });
  }
  function tag() {
    if (!may() || own == null) return;
    const got = parseTag($("#file-tags-add").value);
    if (got.error) return status(got.error, true);
    $("#file-tags-add").value = "";
    log.add(`Tagged the image ${got.tag}`);
    writeTags(addTag(own, got.tag), `Saved the tag ${got.tag} to the study.`);
  }
  function untag(t) {
    if (!may() || !own?.includes(t) || !ask(`Remove the tag ${t} from this image?`)) return;
    log.add(`Removed the tag ${t} from the image`);
    writeTags(own.filter((x) => x !== t), "Removed the tag from the study.");
  }
  $("#file-tags-go").onclick = tag;
  // the tag field reads as one input: a click on it anywhere but a chip's × goes to its text
  $("#file-tags-add-row").onclick = (e) => { if (!e.target.closest("button")) $("#file-tags-add").focus(); };
  $("#file-tags-add").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); tag(); } };

  // the image's own tags, read from the study file for one who may change them
  const readOwn = work.counting("the image's own tags read", async (id) => {
    if (!owner()) return;
    const s = await place.settings().catch(() => null);
    if (of !== id || !s) return;
    own = s.tags.images[id]?.tags || []; drawTags();
  });

  return {
    // the image open's study data, as the study index gives it ({tags, damaged, interest}): none for an image it does not hold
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
