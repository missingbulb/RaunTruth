// The Analysis box's ways to an analysis in the left bar (req/shell/annotate/choice): once an image is open, Resume where
// the device keeps a draft of it, Start New, and Load, which loads the image's model of the store, or opens a file where the
// store holds none, its menu offering both; icons in one line. It draws what the shell hands it and tells the shell what was chosen; the shell owns the mode.
"use strict";
import { lockIcon } from "../../models/lock.js";
import { put, redrawHTML } from "../../base/redrawn.js";
import { html } from "../../base/dom.js";
/** @import { Query } from "../../shell/page.js" */
/**
 * @typedef {object} ChoiceView
 * @property {boolean} shown
 * @property {boolean} annotating
 * @property {boolean} loads
 * @property {{saved: string, count: number, common: string | null} | null} draft
 * @property {{id?: string, sha?: string | null, locked: boolean, ask?: boolean} | null} common
 * @property {string | null} viewing
 * @property {boolean} model
 */

// a moment as the Analysis box says it: the time alone for one of today, else the date too
/**
 * @param {string | number | Date} when
 * @returns {string}
 */
export function savedAt(when) {
  const d = new Date(when), time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  return d.toDateString() === new Date().toDateString() ? `today ${time}` : `${d.toLocaleDateString()} ${time}`;
}

// $: the page's selector; the handlers: start(), local(), common() the image's model loaded, clear()
/**
 * @param {object} deps
 * @param {Query} deps.$
 * @param {{short: string}} deps.remote
 * @param {() => void} deps.start
 * @param {() => void} deps.local
 * @param {() => void} deps.common
 * @param {() => void} deps.clear
 */
export function annotateChoice({ $, remote, start, local, common, clear }) {
  $("#annotate-scratch").onclick = () => start();
  $("#annotate-local").onclick = () => local();
  const menu = /** @type {HTMLDetailsElement} */ ($("#annotate-load-menu")), noModel = $("#annotate-load-common").dataset.help ?? null;
  $("#annotate-load").onclick = () => ($("#annotate-load").dataset.loads === "common" ? common() : $("#annotate-file").click());
  // a choice of the menu closes it
  $("#annotate-load-common").onclick = () => { menu.open = false; common(); };
  $("#annotate-file").addEventListener("click", () => { menu.open = false; });
  $("#annotate-clear").onclick = () => clear();
  // a title an offline hold may be keeping in its place
  /** @type {(el: HTMLElement, t: string) => void} */
  const title = (el, t) => put(el, { attrs: { [el.dataset.onlineTitle === undefined ? "data-help" : "data-online-title"]: t } });
  return {
    // v: {shown, annotating, loads: whether the stage lets an analysis be loaded, draft: {saved, count, common} | null, common: the
    // store's model of the image, {sha, locked}, or null where there is none or it is not known, viewing: the
    // line saying which analysis is shown read-only, or null, model: a model on view}
    /** @param {ChoiceView} v */
    draw(v) {
      // a model on the image: the choices give way, Unload analysis bringing them back (req/shell/analysis/modes)
      put($("#annotate-choices"), { hidden: v.annotating || v.model });
      const local = $("#annotate-local");
      put(local, { hidden: !v.draft, attrs: { "data-help": v.draft ? `Resume · saved ${savedAt(v.draft.saved)} · ${v.draft.count} edit${v.draft.count === 1 ? "" : "s"}` : "Resume" } });
      const load = $("#annotate-load"), badge = /** @type {HTMLElement} */ (load.querySelector(".badge"));
      const has = !!v.common;
      put(load, { hidden: !v.loads, attrs: { "data-loads": has ? "common" : "file", "aria-label": has ? "Load Common Model" : "Load from File" } });
      put(/** @type {HTMLElement} */ (load.querySelector(".label")), { textContent: has ? "Load" : "Load File..." });
      put($("#annotate-load-menu"), { hidden: !v.loads });
      put($("#annotate-load-common"), { disabled: !has, attrs: { "data-help": has ? null : noModel } });
      // the one to press leads, primary and the one the step shines on: the device's draft where it differs from the common
      // model, else the common model, else Start New; Load from File never (req/shell/annotate/choice)
      const differs = !!v.draft && (!v.common?.sha || v.draft.common !== v.common.sha);
      const lead = differs ? local : v.loads && has ? load : v.draft ? local : $("#annotate-scratch");
      for (const b of [local, load, $("#annotate-scratch")]) put(b, { classes: { primary: b === lead }, attrs: { "data-lead": b === lead } });
      put(badge, { hidden: !v.common?.locked }); redrawHTML(badge, v.common?.locked ? lockIcon(html) : html``);
      title(load, has ? `Load Common Model: the image's model on ${remote.short}${v.common?.locked ? ", locked by the study's owner" : ""}`
        : "Load from File: an analysis file of this image from this computer");
      const say = v.annotating ? null : v.viewing;
      // a model on the image with nothing to say of where it came from, the part has nothing to show
      put($("#annotate-box"), { hidden: !v.shown || ((v.annotating || v.model) && !say) });
      put($("#annotate-say"), { hidden: !say, textContent: say || "" });
      put($("#annotate-clear"), { hidden: !v.annotating && !v.model });
    },
  };
}
