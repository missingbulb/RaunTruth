// Log & usage (req/shell/report/log-view): the page's own log on this device, seen from the avatar's menu, in three tabs:
// the counts of what was done, every visit's records and the errors kept, whole; with the whole log to copy or download.
"use strict";
import { html } from "../base/dom.js";
import { redrawHTML } from "../base/redrawn.js";
import { logFile } from "./problem_report.js";
/** @import { PageLog } from "../base/action_log.js" */
/** @import { Query } from "./page.js" */

const TABS = /** @type {const} */ (["usage", "timeline", "errors"]);
/** @typedef {typeof TABS[number]} LogTab */
const NOTHING = html`<p class="empty">Nothing yet</p>`;
// the buttons' words, and once they did their work or could not
const WORDS = { copy: ["Copy log", "Copied!", "Not copied"], download: ["Download log", "Downloaded!"] };

/** @param {{ $: Query, log: PageLog, page: string }} deps */
export function logView({ $, log, page }) {
  const dialog = /** @type {HTMLDialogElement} */ ($("#log-dlg"));
  const panel = (/** @type {LogTab} */ t) => /** @type {HTMLElement} */ (dialog.querySelector(`[role=tabpanel][data-tab="${t}"]`));
  const file = logFile(log, page);
  const when = (/** @type {number} */ ms, /** @type {Intl.DateTimeFormatOptions} */ o) => new Date(ms).toLocaleString(undefined, o);

  /** @type {{ [t in LogTab]: () => Promise<import("../base/dom.js").Markup> }} */
  const draw = {
    async usage() {
      const rows = log.usageRows();
      return rows.length ? html`<table><thead><tr><th></th><th>This week</th><th>8 weeks</th><th>All time</th></tr></thead><tbody>${rows.map((r) =>
        html`<tr><td>${r.label}</td><td>${r.week}</td><td>${r.weeks}</td><td>${r.life}</td></tr>`)}</tbody></table>` : NOTHING;
    },
    async timeline() {
      const visits = (await log.visits()).filter((v) => v.lines.length);
      return visits.length ? html`${visits.map((v) => html`<p class="visit">${v.head.session === log.head.session ? "This visit" : "A visit"}, ${when(v.head.at,
        { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, version ${v.head.version || "unknown"}</p><ol>${v.lines.map((l) => html`<li>${l.text}</li>`)}</ol>`)}` : NOTHING;
    },
    async errors() {
      const errors = log.errors().reverse();
      return errors.length ? html`${errors.map((e) => html`<details><summary>${e.type}: ${e.msg.split("\n")[0].slice(0, 160)} (×${e.n}, last ${when(e.last,
        { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})</summary><pre>${log.errorText(e)}</pre></details>`)}` : NOTHING;
    },
  };
  /** @param {LogTab} t */
  async function show(t) {
    for (const b of dialog.querySelectorAll("[role=tab]")) b.setAttribute("aria-selected", String(/** @type {HTMLElement} */ (b).dataset.tab === t));
    for (const x of TABS) panel(x).hidden = x !== t;
    redrawHTML(panel(t), await draw[t]());
  }
  /** @type {HTMLElement} */ (dialog.querySelector(".tab-row")).onclick = (e) => {
    const t = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[role=tab]"));
    if (t) show(/** @type {LogTab} */ (t.dataset.tab));
  };
  $("#log-copy").onclick = async () => {
    try { await file.copy(); $("#log-copy").textContent = WORDS.copy[1]; } catch (e) { console.warn("the log could not be copied:", e); $("#log-copy").textContent = WORDS.copy[2]; }
  };
  $("#log-download").onclick = async () => { await file.download(); $("#log-download").textContent = WORDS.download[1]; };
  $("#log-close").onclick = () => dialog.close();
  $("#open-log").onclick = async () => {
    /** @type {HTMLDetailsElement} */ ($("#user-menu")).open = false;
    $("#log-copy").textContent = WORDS.copy[0]; $("#log-download").textContent = WORDS.download[0];
    await show("usage");
    dialog.showModal();
  };
}
