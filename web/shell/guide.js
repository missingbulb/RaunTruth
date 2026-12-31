// The guide to an outside window (req/shell/account/consent-guide): before the page opens a window of the identity
// provider's or the remote store's that will ask the user something, the screens that window will show, one after the
// other, what to click framed in each; or a single step in words. Its go button lets the asking go on in that click; the
// guide then waits until told the window answered. The steps are the caller's, a screen's shot its picture's URL and alt
// what it says to do; why: what the question at the guide's foot answers, in its hover help.
"use strict";
import { redrawHTML } from "../base/redrawn.js";
import { html } from "../base/dom.js";

/** @typedef {{ text: import("../base/dom.js").Markup | string } | { shot: string, alt: string }} GuideStep */
/** @typedef {{ title: string, logo?: ReturnType<typeof html>, go: string, wait: string, why?: string, steps: GuideStep[] }} Guide */
/** @typedef {ReturnType<typeof guide>} GuideDialog */

// the arrow from one screen to the next
const NEXT = html`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`;

/** @param {HTMLDialogElement} dialog */
export function guide(dialog) {
  /** @param {string} s */
  const $ = (s) => /** @type {HTMLElement} */ (dialog.querySelector(s));
  // waiting: {ok, fail} of the guide waiting for its go button
  /** @type {{ ok: () => void, fail: () => void } | null} */
  let waiting = null;
  /** @param {"ok" | "fail"} how */
  const settle = (how) => { const w = waiting; waiting = null; w?.[how](); };

  /** @param {Guide} g */
  const draw = (g) => {
    $("#guide-title").textContent = g.title;
    redrawHTML($("#guide-go"), html`${g.logo ?? ""}<span>${g.go}</span>`);
    $("#guide-wait").textContent = g.wait;
    redrawHTML($("#guide-steps"), html`${g.steps.map((s, k) => ("text" in s ? html`<li><p>${s.text}</p></li>`
      : html`<li>${k ? NEXT : ""}<img src="${s.shot}" alt="${s.alt}"></li>`))}`);
    const why = $("#guide-why");
    why.hidden = !g.why;
    why.textContent = "Why do I need to do this?";
    why.dataset.help = g.why ?? "";
    // a step in words is a plain question, asked in a small dialog
    dialog.classList.toggle("brief", "text" in g.steps[0]);
    dialog.classList.remove("waiting");
  };

  $("#guide-go").addEventListener("click", () => { dialog.classList.add("waiting"); settle("ok"); });
  $("#guide-cancel").addEventListener("click", () => dialog.close());
  // the browser tells of a close a moment after it: by then the guide may be open again, for another asking
  dialog.addEventListener("close", () => { if (!dialog.open) settle("fail"); });

  return {
    // in the user's click: the guide g; resolves in the click on its go button, so the window can be asked for
    // there; rejects, with cancelled set, when closed before
    /**
     * @param {Guide} g
     * @returns {Promise<void>}
     */
    open(g) {
      settle("fail");
      draw(g);
      if (dialog.open) dialog.close();
      dialog.showModal();
      return new Promise((ok, fail) => { waiting = { ok, fail: () => fail(Object.assign(new Error("the guide was closed"), { cancelled: true })) }; });
    },
    // the window answered
    done() { if (dialog.open) dialog.close(); },
  };
}
