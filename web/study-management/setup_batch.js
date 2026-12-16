// The images selected and what is done to them together (req/setup/batch): on Study Setup's Images & Models a click selects a card alone,
// Ctrl/Cmd-click or its checkbox toggles one, Shift-click selects a range, a folder's checkbox and Select all select what they list, and the
// keys move and extend the selection; while something is selected a bar at the list's foot offers Add a tag…, Take a tag off…, Request a
// model and Hide, the last two Data Management's own writes asked of it for the selection. The selection holds only images listed: one a
// filter takes out of the list leaves it, so what the bar counts is what is shown and what is acted on.
"use strict";
import { work } from "../base/pending.js";
import { asLoaded } from "../base/as_loaded.js";
import { holdOwns } from "../base/connection.js";
import { listSelection } from "../base/list_selection.js";
/** @import { Query } from "../shell/page.js" */
/** @import { Action } from "../shell/stages.js" */

/**
 * An image listed, as Data Management hands it: locked whether its model is; tags and hidden the tags it holds of its own
 * @typedef {{ id: string, name: string, locked: boolean, tags: string[], hidden: string[] }} Picked
 */
/**
 * Data Management's own writes for the selection, each answering why it was not done, or nothing, or throwing
 * @typedef {{ hide(images: Picked[]): Promise<string | null>, request(images: Picked[]): Promise<void> }} BatchWrites
 */

// $: the page's selector; order(): the ids listed, in order; changed(): the selection changed, to draw it; focus(id): the keyboard to a
// card; writes: Data Management's own writes for the selection; ask(mode, images): the tag dialog asked to add a tag to them or take
// one off; allows(action): what the study's stage opens
/**
 * @template {Picked} I
 * @param {{ $: Query, order: () => readonly string[], changed: () => void, focus: (id: string) => void, writes: BatchWrites,
 *   ask: (mode: "add" | "untag", images: I[]) => void, allows: (action: Action) => boolean }} deps
 */
export function setupBatch({ $, order, changed, focus, writes, ask, allows }) {
  const bar = $("#batch-bar"), all = /** @type {HTMLInputElement} */ ($("#batch-all")), msg = $("#batch-msg"), items = $("#images-rows");
  const hide = /** @type {HTMLButtonElement} */ ($("#batch-hide")), request = /** @type {HTMLButtonElement} */ ($("#batch-request"));
  const add = /** @type {HTMLButtonElement} */ ($("#batch-tag")), untag = /** @type {HTMLButtonElement} */ ($("#batch-untag"));
  // the bar as the page loaded, put back when the study leaves
  const asStarted = asLoaded([bar, $("#batch-select"), msg], holdOwns);
  const sel = listSelection({ order, changed: () => changed() });
  // the images listed as last drawn, and whether a write is under way
  let /** @type {I[]} */ listed = [], acting = false;
  /** @param {string} t @param {boolean} [err] */
  const say = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  const byId = () => new Map(listed.map((i) => [i.id, i]));
  const selection = () => { const m = byId(); return sel.ids().map((id) => m.get(id)).filter(/** @returns {i is I} */ (i) => !!i); };

  // the bar and Select all, from the images listed
  /** @param {I[]} images */
  function draw(images) {
    listed = images;
    sel.keep(listed.map((i) => i.id));
    const n = sel.size, ids = listed.map((i) => i.id), on = ids.filter((id) => sel.has(id)).length, open = allows("setup-data");
    $("#batch-for").textContent = n ? `${n} selected` : "";
    all.checked = !!ids.length && on === ids.length; all.indeterminate = on > 0 && on < ids.length; all.disabled = acting || !ids.length;
    bar.hidden = !n;
    for (const b of [hide, request, add, untag]) b.hidden = !open;
    hide.disabled = add.disabled = acting || !n;
    untag.disabled = acting || !selection().some((i) => i.tags.length || i.hidden.length);
    // a locked model is not asked for again: the button waits until the selection holds none
    const locked = selection().some((i) => i.locked);
    request.disabled = acting || !n || locked;
    request.dataset.help = locked ? "A selected image has a locked model: take it off the selection" : "Ask for a model of each selected image";
  }

  // the cards' keys: the arrows move, with Shift they extend; Space toggles; Ctrl/Cmd+A selects every image listed; Escape none
  items.addEventListener("keydown", (e) => {
    if (/** @type {Element} */ (e.target).closest?.("input, a, button, textarea, select, details")) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const to = sel.move(e.key === "ArrowDown" ? 1 : -1, { extend: e.shiftKey });
      if (to) focus(to);
    } else if (e.key === " " && sel.current) { e.preventDefault(); sel.toggle(sel.current); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); sel.all(order()); }
    else if (e.key === "Escape" && sel.size) { e.preventDefault(); sel.none(); }
  });
  // Select all: every image listed, or, with every one of them selected, none of them
  all.onclick = () => {
    const ids = order(), every = ids.length > 0 && ids.every((id) => sel.has(id));
    if (every) { const out = new Set(ids); sel.keep(sel.ids().filter((id) => !out.has(id))); } else sel.all(ids);
  };
  $("#batch-clear").onclick = () => sel.none();

  // Data Management's own write for the selection, which is then let go; one that fails keeps it, saying why
  /** @param {(images: I[]) => Promise<string | null | void>} what @param {string} name */
  const act = (what, name) => work.during((async () => {
    if (!sel.size || acting) return;
    acting = true; draw(listed);
    try {
      const why = await what(selection());
      if (why) say(why, true); else { sel.none(); say(""); }
    } catch (e) { say(/** @type {Error} */ (e).message || String(e), true); }
    acting = false; draw(listed);
  })(), name);
  hide.onclick = () => act(writes.hide, "the selected images hidden");
  request.onclick = () => act(writes.request, "a model asked for the selected images");
  add.onclick = () => ask("add", selection());
  untag.onclick = () => ask("untag", selection());

  return {
    // a card clicked: alone, toggled with Ctrl/Cmd, a range with Shift
    /** @param {string} id @param {MouseEvent} e */
    click: (id, e) => sel.click(id, { toggle: e.ctrlKey || e.metaKey, range: e.shiftKey }),
    // a card's checkbox clicked: toggled, or a range with Shift
    /** @param {string} id @param {MouseEvent} e */
    check: (id, e) => (e.shiftKey ? sel.click(id, { range: true }) : sel.toggle(id)),
    // a folder's checkbox: its images listed selected, or, with all of them selected, none of them
    /** @param {string[]} ids */
    some(ids) {
      if (ids.length && ids.every((id) => sel.has(id))) { const out = new Set(ids); sel.keep(sel.ids().filter((id) => !out.has(id))); } else sel.all(ids);
    },
    /** @param {string} id */
    has: (id) => sel.has(id),
    ids: () => sel.ids(),
    // the images that still exist: any other leaves the selection
    /** @param {string[]} ids */
    keep: (ids) => sel.keep(ids),
    none: () => sel.none(),
    draw,
    leave() { sel.none(); listed = []; acting = false; asStarted(); },
  };
}
