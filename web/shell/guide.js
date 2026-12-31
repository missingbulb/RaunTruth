// The guide to an outside window (req/shell/account/consent-guide): before the page opens a window of the identity
// provider's or the remote store's that will ask the user something, the steps that window will show, each with a
// screenshot and what to click framed. Its go button lets the asking go on in that click; the guide then waits until
// told the window answered. The steps and their words are the caller's: {title, go, wait, steps: [{text (Markup), shot
// (an image's URL), from (where the screenshot was published)}]}.
"use strict";
import { redrawHTML } from "../base/redrawn.js";
import { html } from "../base/dom.js";

/** @typedef {{ text: import("../base/dom.js").Markup | string, shot?: string, from?: string }} GuideStep */
/** @typedef {{ title: string, logo?: ReturnType<typeof html>, go: string, wait: string, steps: GuideStep[] }} Guide */
/** @typedef {ReturnType<typeof guide>} GuideDialog */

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
    redrawHTML($("#guide-steps"), html`${g.steps.map((s) => {
      const pic = s.shot ? html`<figure><img src="${s.shot}" alt=""><figcaption>${s.from}</figcaption></figure>` : "";
      return html`<li><p>${s.text}</p>${pic}</li>`;
    })}`);
    // one step with no screenshot is a plain question, asked in a small dialog with no number
    dialog.classList.toggle("brief", g.steps.length === 1 && !g.steps[0].shot);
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
