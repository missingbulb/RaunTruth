// The images selected (req/setup/batch): on Study Setup's Images & Models a click selects a card alone, Ctrl/Cmd-click or its checkbox
// toggles one, Shift-click selects a range, a folder's checkbox and Select all select what they list, a tag in the tags pane its images, and
// the keys move and extend the selection; the detail pane shows what is selected and what can be done to it. The selection holds only
// images listed: one a filter takes out of the list leaves it, so what is acted on is what is shown.
"use strict";
import { asLoaded } from "../base/as_loaded.js";
import { holdOwns } from "../base/connection.js";
import { listSelection } from "../base/list_selection.js";
/** @import { Query } from "../shell/page.js" */

// $: the page's selector; order(): the ids listed, in order; changed(): the selection changed, to draw it; focus(id): the keyboard to a card
/**
 * @param {{ $: Query, order: () => readonly string[], changed: () => void, focus: (id: string) => void }} deps
 */
export function setupBatch({ $, order, changed, focus }) {
  const all = /** @type {HTMLInputElement} */ ($("#batch-all")), items = $("#images-rows");
  // Select all as the page loaded, put back when the study leaves
  const asStarted = asLoaded([$("#batch-select")], holdOwns);
  const sel = listSelection({ order, changed: () => changed() });

  // Select all, from the images listed
  /** @param {string[]} ids */
  function draw(ids) {
    sel.keep(ids);
    const on = ids.filter((id) => sel.has(id)).length;
    all.checked = !!ids.length && on === ids.length; all.indeterminate = on > 0 && on < ids.length; all.disabled = !ids.length;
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
    // a tag's images: those alone, or with add beside the selection
    /** @param {string[]} ids @param {boolean} add */
    pick(ids, add) { if (add) sel.all(ids); else sel.only(ids); },
    /** @param {string} id */
    has: (id) => sel.has(id),
    ids: () => sel.ids(),
    // the images that still exist: any other leaves the selection
    /** @param {string[]} ids */
    keep: (ids) => sel.keep(ids),
    none: () => sel.none(),
    draw,
    leave() { sel.none(); asStarted(); },
  };
}
