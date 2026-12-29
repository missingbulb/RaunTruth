// The fixed name a control has in the page's log (req/shell/report/control-names): where it is, a dot, and which it is
// there, as account.open-settings or resources.tab.memory. Read from what the page's code gave the control and never from
// what it shows, which changes with the data and may be the user's own.
"use strict";

// where a control may be: the closest of these says it, by its data-log-in or its id
const PLACES = "[data-log-in], dialog[id], [popover][id], details.menu[id], section[id], aside[id], main[id], footer[id], [role=menu][id], .float[id]";
// the ends of those ids that say what kind of element it is, not where
const KIND = /-(dlg|box|pop|menu|pane)$/;

/** @param {Element} el */
function placeOf(el) {
  const at = /** @type {HTMLElement | null} */ (el.closest(PLACES));
  return at ? at.dataset.logIn || at.id.replace(KIND, "") : "";
}
// which control: its own mark or that of the list it is in, where each row is the user's (data-log), its id, the setting it
// holds, or which of its row it is
/** @param {HTMLElement & Partial<Pick<HTMLInputElement, "name" | "value">>} el */
function ownName(el) {
  const marked = /** @type {HTMLElement | null} */ (el.closest("[data-log]"));
  if (marked) return marked.dataset.log;
  if (el.id) return el.id;
  if (el.getAttribute("name")) return el.getAttribute("name");
  for (const k of ["tab", "chip", "section"]) if (el.dataset[k]) return `${k}.${el.dataset[k]}`;
  // a dialog's own closing buttons
  if (el.tagName === "BUTTON" && el.getAttribute("value")) return el.getAttribute("value");
  return el.tagName === "A" ? "link" : null;
}

// a control no one named is a mistake in the page's code: warned of, and logged by its place alone
/** @param {HTMLElement} el @returns {string} */
export function controlName(el) {
  const place = placeOf(el);
  let own = ownName(el);
  if (!own) {
    console.warn(`a control with no name for the log: ${place || "the page"} ${el.tagName.toLowerCase()}.${el.className}`);
    own = "unnamed";
  }
  if (!place) return own;
  return `${place}.${own.startsWith(place + "-") ? own.slice(place.length + 1) : own}`;
}
