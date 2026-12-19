// The Analysis box's ways to an analysis in the left bar (req/shell/annotate/choice): once an image is open, Resume work where
// the device keeps a draft of it, Start New, Load Common Model where the store holds the image's model, and Load from File, icons
// in one line. It draws what the shell hands it and tells the shell what was chosen; the shell owns the mode.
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
 * @property {string} say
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
  $("#annotate-load").onclick = () => common();
  $("#annotate-clear").onclick = () => clear();
  // a title an offline hold may be keeping in its place
  /** @type {(el: HTMLElement, t: string) => void} */
  const title = (el, t) => put(el, { attrs: { [el.dataset.onlineTitle === undefined ? "data-help" : "data-online-title"]: t } });
  return {
    // v: {shown, annotating, loads: whether the stage lets an analysis be loaded, draft: {saved, count, common} | null, common: the
    // store's model of the image, {sha, locked}, or null where there is none or it is not known, viewing: the
    // line saying which analysis is shown read-only, or null, say: a line of the mode, or "", model: a model on view}
    /** @param {ChoiceView} v */
    draw(v) {
      // a model on the image: the choices give way, Unload analysis bringing them back (req/shell/analysis/modes)
      put($("#annotate-choices"), { hidden: v.annotating || v.model });
      const local = $("#annotate-local");
      put(local, { hidden: !v.draft, attrs: { "data-help": v.draft ? `Resume work · saved ${savedAt(v.draft.saved)} · ${v.draft.count} edit${v.draft.count === 1 ? "" : "s"}` : "Resume work" } });
      const load = $("#annotate-load"), badge = /** @type {HTMLElement} */ (load.querySelector(".badge"));
      put(load, { hidden: !v.loads || !v.common });
      // the one to press leads, primary and the one the step shines on: the device's draft where it differs from the common
      // model, else the common model, else Start New; Load from File never (req/shell/annotate/choice)
      const differs = !!v.draft && (!v.common?.sha || v.draft.common !== v.common.sha);
      const lead = differs ? local : !load.hidden ? load : v.draft ? local : $("#annotate-scratch");
      for (const b of [local, load, $("#annotate-scratch")]) put(b, { classes: { primary: b === lead }, attrs: { "data-lead": b === lead } });
      put(badge, { hidden: !v.common?.locked }); redrawHTML(badge, v.common?.locked ? lockIcon(html) : html``);
      title(load, `Load Common Model: the image's model on ${remote.short}${v.common?.locked ? ", locked by the study's owner" : ""}`);
      put($("#annotate-file"), { hidden: !v.loads });
      const say = v.annotating ? v.say : v.viewing;
      // a model on the image with nothing to say of where it came from, the part has nothing to show
      put($("#annotate-box"), { hidden: !v.shown || ((v.annotating || v.model) && !say) });
      put($("#annotate-say"), { hidden: !say, textContent: say || "" });
      put($("#annotate-clear"), { hidden: !v.annotating && !v.model });
    },
  };
}
