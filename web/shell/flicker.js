// "Why the flicker?" (req/shell/account/flicker): once the sign-in's window has renewed it, a button slides open in the
// status bar for a few seconds; it opens the dialog saying why, in the lines why gives, whose box keeps it from coming
// back. readJSON and writeJSON: the page's settings, under the key that follows the user.
"use strict";
import { TIPS } from "../base/follows.js";
import { after } from "../base/pacing.js";
/** @import { Query } from "./page.js" */

const TIP = "renewal-flicker";
const OPEN_MS = 3000;

/**
 * @param {{ $: Query, why: string[], readJSON: (key: string, fallback: string[]) => unknown, writeJSON: (key: string, value: unknown) => void }} deps
 * @returns {{ renewed: () => void }}
 */
export function flicker({ $, why, readJSON, writeJSON }) {
  const button = $("#why-flicker"), dlg = /** @type {HTMLDialogElement} */ ($("#flicker-dlg")), off = /** @type {HTMLInputElement} */ ($("#flicker-off"));
  const closed = () => /** @type {string[]} */ (readJSON(TIPS, [])).includes(TIP);
  $("#flicker-why").replaceChildren(...why.map((line) => Object.assign(document.createElement("li"), { textContent: line })));
  let cancel = () => {};
  const shut = () => { cancel(); button.classList.remove("open"); button.inert = true; };
  button.onclick = () => { shut(); off.checked = false; dlg.showModal(); };
  dlg.addEventListener("close", () => { if (off.checked && !closed()) writeJSON(TIPS, [.../** @type {string[]} */ (readJSON(TIPS, [])), TIP]); });
  return {
    renewed() {
      if (closed()) return;
      button.inert = false; button.classList.add("open");
      cancel(); cancel = after(OPEN_MS, shut);
    },
  };
}
