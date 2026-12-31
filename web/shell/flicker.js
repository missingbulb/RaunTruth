// "Why the flicker?" (req/shell/account/flicker): once the sign-in's window has renewed it, a button slides open in the
// status bar for a few seconds; it opens the dialog saying why, in the lines why() gives of the company signed in with, whose box keeps it from coming
// back. readJSON and writeJSON: the page's settings, under the key that follows the user.
"use strict";
import { TIPS } from "../base/follows.js";
import { after } from "../base/pacing.js";
import { redraw } from "../base/redrawn.js";
/** @import { Query } from "./page.js" */

const TIP = "renewal-flicker";
const OPEN_MS = 3000;

/**
 * @param {{ $: Query, why: () => string[], readJSON: (key: string, fallback: string[]) => unknown, writeJSON: (key: string, value: unknown) => void }} deps
 * @returns {{ renewed: () => void }}
 */
export function flicker({ $, why, readJSON, writeJSON }) {
  const button = $("#why-flicker"), dlg = /** @type {HTMLDialogElement} */ ($("#flicker-dlg")), off = /** @type {HTMLInputElement} */ ($("#flicker-off"));
  const closed = () => /** @type {string[]} */ (readJSON(TIPS, [])).includes(TIP);
  let cancel = () => {};
  // shut, it slides away and is hidden once it has, or at once where nothing slides (animations off)
  const still = () => getComputedStyle(button).transitionDuration.split(",").every((d) => !parseFloat(d));
  const gone = () => { if (!button.classList.contains("open")) button.hidden = true; };
  for (const end of ["transitionend", "transitioncancel"]) button.addEventListener(end, (e) => { if (/** @type {TransitionEvent} */ (e).propertyName === "max-width") gone(); }); // ends with animations off: shut() hides it at once where no transition runs
  const shut = () => { cancel(); button.inert = true; button.classList.remove("open"); if (still()) gone(); };
  button.onclick = () => {
    shut(); off.checked = false;
    redraw($("#flicker-why"), ...why().map((line) => Object.assign(document.createElement("li"), { textContent: line })));
    dlg.showModal();
  };
  dlg.addEventListener("close", () => { if (off.checked && !closed()) writeJSON(TIPS, [.../** @type {string[]} */ (readJSON(TIPS, [])), TIP]); });
  return {
    renewed() {
      if (closed()) return;
      // shown shut first, for the slide to start from there
      button.hidden = false; button.inert = false; button.getBoundingClientRect(); button.classList.add("open");
      cancel(); cancel = after(OPEN_MS, shut);
    },
  };
}
